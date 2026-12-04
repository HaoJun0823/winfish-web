# 原版双 MTRand / Tank 4 初始化候选

状态：独立实验，不发布、不合并。稳定 v0.25.43（362c6a4）不变；父候选 37c46e0，PopLib 7caea61 不变。默认 `makeRunRandom` 仍采用旧 LCG；新候选需显式 `makeNativeRunRandom(boardSeed,globalSeed,argumentOrder)`，范围为普通 Adventure 4-3/4-4、Prego/Blip/Amp/Gash 的合法子集。不得把实验存档交给旧版恢复。

## 实际源码修改

- `NativeRandom.ts`：Win32 MTRand 31 位输出、整数取模、float 参数和结果的单精度舍入；零种子回退 4357。原 `StoreRandom` 复用同一算法并保留原 API/种子转换。
- `NativeTank4Start.ts`：按 Board 构造、StartGame、SpawnRandomBubble、SpawnPet、Fish::Init、Shadow 的顺序消费随机流。灯光三次 app seed；起始气泡 3–6 个，坐标取 app seed，气泡构造取全局 Rand；宠物按编号生成，SpawnPet 实际为 x=Next()%265+105、y=Next()%520+20，Fish 基类六次全局抽取，影子一次 app seed；首只母鱼坐标、六次初始化和影子取 app seed。灯光、气泡、影子只迁移初始化消耗，不替换渲染。Fish::Init 非负分支未显式设置 mVX，本 harness 将其初值设为 0，Web 投影采用该假设，不声称复刻原程序未初始化内存。Pet state 仅在投影输出；Web SwimmingPet 只映射坐标、速度修正和方向，尚非原版状态机。
- `Tank1Model.ts`：启用实验随机源时使用取模；分开母鱼和已识别的古比鱼构造随机流，补充已识别的购买/出生影子以及购买母鱼气泡构造消耗。购买完整路径的音效、气泡容量等仍不完整；其他未迁移随机调用默认走 app seed。未更改默认司机、投食策略、关卡参数或旧测试断言。
- `RunSnapshot.ts`：旧数字 rng 字段及 LCG 完全保留；实验 rng 保存两组 624 words 与独立 cursor、明确算法/参数顺序标记，校验篡改及范围。原版 `Serialize()` 只存储2496字节 words，不保存 cursor，不能直接当作精确 Web 存档。这里只验证原版字节序列，并未迁移原版字符串构造/反序列化的游标语义。
- 双流 seed 均是 Board 构造入口的可控实验种子，不是实际原版启动时种子状态。原版 `WinFishApp` 用 `Rand()` 的输出构造 mSeed，SexyAppBase 也存在 SRand 调用；完整 session 初始化、demo seed 和所有对象生命周期待采集。C++ 多参数求值顺序不由源代码唯一规定。两种顺序都实现与测试；本次 GCC -O2 直接调用探针 10/10 为 rtl，默认候选选 rtl，真实 Windows 原版编译环境未确认。

## 验证

- 9 个原版文件归一化 SHA-256 锁定，原始哈希记录在 report.json。
- 真实 `MTRand.cpp` 在隔离 harness 执行（Linux LP64 将 unsigned long 改成 uint32_t 模拟 Windows ABI，移除 Windows-only include 并提供断言 shim）。60 组原始/整数/浮点混合序列，81,210 次输出及原版 Serialize 字节全部相同。
- 200 组 Tank4 开局投影：真实提取的 Bubble::Bubble、Fish::Init、Breeder::Init/ctor、Shadow::Shadow，Board 关键表达式静态核对并在 harness 内执行，宠物 override 仅为 scoped Amp；实际 TS Tank1Model 首只母鱼字段和随机状态、宠物可映射字段与投影一致，并验证后续 20 次/流输出。不运行完整 Board/Widget，不覆盖原版音频及完整宠物状态。
- 合计 260/260，`matched-scoped`。上一轮 Food/Breeder oracle 重跑 2311/2311（仍是默认 LCG 路径与逐 tick 捕获输入的局部对照）。
- 新增 9 项测试全部通过。所选 39 项旧模型测试 36/39 通过，父候选相同；新增后 45/48。3 项历史断言仍失败：饥饿值699/800、浮点食物近似、旧单餐/出生预期。另有 classic-breeder-pose.test.mjs 因缺失 UI/PopLib 构建产物未运行（父候选同样阻塞），不计入模型通过率。

## 原司机关卡回归

同一 `compare-level-matrix.mjs`、同一用例/种子/动作与成功判定。对新候选通过临时 ESM barrel 注入实验随机源，两个流的 seed 均为用例 seed。比较默认 LCG、rtl 双 MT、ltr 双 MT 各16场；另重跑父候选16场。上一轮稳定版结果为15/16（本轮未重跑稳定版）。

| 模式 | 4-3 legacy | 4-3 above | 4-4 legacy | 4-4 above | 总计 |
|---|---:|---:|---:|---:|---:|
| 父候选 | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 本候选默认LCG | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 双MT rtl | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 双MT ltr | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |

父候选与上轮完整结果逐字段相同；本候选默认 LCG 的全部16条结果（含 checkpoint traceHash）与父候选完全一致。双 MT 轨迹明显变化但通关率未恢复。不能选择某个求值顺序以迁就测试结果；不能从相同种子值推出原版 session 一致。

## 下一阶段：首次 tick 的随机轨迹

当前关键剩余差异已经从初始化转移到运行调度：`Board::Update` 普通未暂停且未显示 bubbulator 时，每 tick 先抽 `%1000`，命中后抽数量和气泡坐标；`Bubble` 还使用全局 Rand，受容量和生命周期约束。`Board::PlaySlurpSound` 受 3 tick 音效节流控制，可能消耗 1 或 2 次 mSeed；`PlaySplashSound`、`PlayPointsSound`、`PlayChompSound`、`PlayZapSound` 等也有独立抽取。现 Web `sound` 多数只派发事件。`FishTypePet` 的原版 movement state、鱼类更新、WidgetContainer 动态迭代器和全部原版 sound timing 都尚未迁移；原版 RNG 不同调用顺序会累积放大，不能把局部通过宣称为完整一致。优先记录 Board 首个 active tick 每条流的调用位置、原始值及调用前后 cursor，再按首次差异迁移实际逻辑。不要继续调母鱼参数。

## 复现

准备正确的 WinFish/PopLib npm 依赖，运行 `npm run build`，然后：

```sh
python tools/qa/native-rng-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/new-rng-evidence --compiler g++
node --test tests/native-rng-tank4.test.mjs
node tools/qa/native-rng-matrix.mjs . /path/to/matrix.json
python tools/qa/food-breeder-coupling.py --native-source /path/to/WinFish-master/source/WinFish --out /path/to/new-coupling --compiler g++
```

本机 Visual Studio Developer Command Prompt 可使用 `--compiler cl.exe`，脚本支持该命令但本轮未实测 MSVC。当前环境只有模型的 TS 编译执行；父候选和本候选均有相同10条 transitive UI 类型诊断（缺少 poplib-web），模型源文件无新增类型诊断。临时 dist/index.js 仅导出真实模型，不提交，不替代真实 UI 构建。未执行完整客户端打包、全量测试或原版可执行程序。

便携复现工具已实跑，三种模式的48条记录与此前独立运行逐字段相同。
