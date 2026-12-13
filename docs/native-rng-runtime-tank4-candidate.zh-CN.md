# Tank 4 原版运行时随机流实验候选（中文开发报告）

状态：独立实验，未发布、未合并。正式 v0.25.43 (`362c6a4`) 保持不变，父候选 `055b4dc`，PopLib `7caea61` 不变。

## 实际改动

新增 `NativeTank4Runtime.ts` 并接入实际 `Tank1Model.ts`。
- 原版 Board 在构造阶段把 BubbleMgr 的自动生成配置设置成 `(0,0)`，鱼类气泡装饰列表为空，边界顶部 82。每 active tick 先更新已有气泡：每只消费一次全局 Rand，采用 float32 减法，低于 82 才移除。随后在 Board 的持键输入之后、入侵计时之前执行 mSeed `%1000` 环境气泡概率判断；命中时生成 2–4 只，先检查 50 只容量才抽坐标，Bubble 构造额外消耗 4–5 次全局 Rand。普通 `SpawnBubble` 容量为 30，包括母鱼购买入水时生成的气泡；达到容量则不再执行构造抽取。
- 在 `NativeRandom.ts` 添加可选逐次 draw 观察器，记录流、调用标签、原始 31 位数值、游标前后位置，不额外消费 RNG。未迁移调用使用通用标签 `model.rand` / `model.globalRand`，并非完整原版调用点追踪。
- `nativeSound` 实现真实 Board 五种随机音效选择及 3 tick 节流：slurp/chomp/points/splash/zap。实际模型仅按确认路径接入普通母鱼及古比鱼的 slurp、金币/普通 snot 收集的 points、古比鱼及 Oscar 购买的 splash、普通战斗 shoot 的 zap。Oscar 已补充已知影子随机消耗，其完整构造及其他随机副作用尚未对照。chomp 暂为已验证的隔离函数，未全面接入攻击/猎食。非随机声音、音量、特殊音高和完整音效生命周期尚未迁移。购买母鱼原版 `SpawnBreederBought` 没有 Grow/Splash 调用，因此仅新实验模式移除 Web 的这两个表现事件，不添加虚构的随机 Splash 消耗。
- 实验数据记录真实气泡状态（不是更改 Web 的渲染层）；目前仅迁移 Board 的环境气泡与 Breeder 已映射购买气泡，Fish / Alien / FishTypePet 等其他生成路径未全面迁移。
- 新入口 `makeNativeRuntimeRandom(boardSeed,globalSeed,order)`，独立 RNG 标记 `native-mt-tank4-runtime-experiment`；继续限制普通 Adventure 4-3/4-4、Prego/Blip/Amp/Gash 子集，无作弊/屏保/虚拟鱼缸/bubbulator。`makeRunRandom` LCG 及 `makeNativeRunRandom` 上轮双 MT 模式均保留原行为。新模式的气泡和音效节流字段必须与新 RNG 标记同时出现，严格校验，旧实验存档继续按旧模式恢复，不伪造缺失气泡。旧版无法识别新实验存档。
- 原版音效使用 Board `mUpdateCnt`，Web 本轮用 active tickCount 投影；暂停期 Widget 时钟、持键输入真实时间约束、Board::Unk13、入侵和宠物完整状态机、动态 Widget 调度均未迁移。气泡/音效的局部匹配不能推出原版真实 session 完整匹配。默认 RTL 仍是显式实验假设，Windows MSVC 未实测。

## 双编译器真实源码验证

`tools/qa/native-runtime-oracle.py` 锁定五份原版源码 SHA-256（MTRand.cpp/h、Board.cpp、BubbleMgr.cpp、Res.h）。执行真实提取的 Bubble::Bubble/Update、BubbleMgr::Update/SpawnBubble/SpawnRandomBubble、Board::SpawnBubble/SpawnRandomBubble、Board::Update 的环境气泡条件块、PlaySlurpSound/PlayChompSound/PlayPointsSound/PlaySplashSound/PlayZapSound、CanPlaySound/PlaySample。采用实际原版随机内核，Linux LP64 上将 unsigned long 替换为 uint32_t 模拟 Windows ABI；音频后端用符号名称记录替代，空 BubbleFish 列表，非完整 Board 对象。真实多参数表达式由各编译器执行，通过探针选择 Web 对应求值顺序。

每编译器 65 组场景，每组包含初始化和 240 active tick；初始气泡 0/5/29/30/49/50，含强制首次环境概率命中的种子，覆盖容量满和仅剩一位的分支、82 像素边界、重复音效节流、普通/bonus points 选择。每行比较有序气泡状态（含 float32 y / vy）、音效符号名、七个声音计时字段、跨两流按顺序记录的原始随机数与游标。两编译器不是相同原生轨迹，而是各自与指定 Web 顺序比较。

| 编译器 | 实测顺序 | 匹配/总行数 | 原始随机抽取 | 环境气泡声音事件 |
|---|---|---:|---:|---:|
| GCC | RTL | 15665/15665 | 329321 | 15 |
| Clang | LTR | 15665/15665 | 328802 | 15 |
| 合计 | 两种 | 31330/31330 | 658123 | 30 |

状态 `matched-scoped`。16 种声音符号全部被命中（含 BUBBLES、CHOMP2、SLURP2/3、POINTS2/3/4、SPLASH2/3、ZZAM、RICOCHET）。不是 31,330 个独立完整关卡，不能将这些数据与旧专项用例简单累加为游戏复刻百分比。

新增 8 项实际模型接入测试全部通过。上轮选定 48 项旧测试仍 45/48，失败名称、断言保持不变；合计 53/56。重新执行旧原版 MTRand/开局 oracle 260/260，Food/Board/Breeder oracle 2311/2311（旧 API/默认路径）。构建环境缺少完整 poplib-web/PixiJS 依赖，模型依赖图使用 tsc 严格模式并允许输出 JS；10 条既有 UI 类型诊断，模型无新增诊断。临时 dist/index.js 是仅供本轮 QA 使用的模型导出，不提交，不代表真实前端构建。没有完整客户端测试、MSVC 实测或全量测试。

## 第一 tick 证据

`tools/qa/trace-native-runtime-first-tick.mjs` 记录 4 个种子 × 2 种顺序 × 2 关卡，每组比较上轮和本轮真实 Web 模型。Tank4-3 / seed2026 / RTL：
- 两模式初始化后 mSeed cursor=28, global cursor=30。
- 上轮首 tick 两流均无抽取。
- 新模式：global Bubble::Update 三次，raw 1911550963 / 1365988976 / 265832252；mSeed 环境气泡概率判断一次，raw 206910489。结束 cursor 分别为 29/33。
- 这是实际 Web 的首 tick 差异，相关原版函数已隔离对照；并非捕获完整原版 Board 首 tick 或完整 session。

## 原自动玩家矩阵

固定原有 driver、投食策略、两个关卡、四种子及成功判定。上轮三个模式与此次 48 场结果逐字段（含 checkpoint traceHash）完全一致。额外两个新模式 32 场。

| 模式 | 4-3 legacy | 4-3 above | 4-4 legacy | 4-4 above | 总计 |
|---|---:|---:|---:|---:|---:|
| v0.25.43 稳定版（历史数据，未重跑） | 3/4 | 4/4 | 4/4 | 4/4 | 15/16 |
| 默认 LCG | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 上轮双MT RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 上轮双MT LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 本轮 runtime RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| 本轮 runtime LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |

未通过关卡兼容验收。不能为了旧自动玩家成功率调整已经有真实源码依据的母鱼参数，也不能通过改变 driver 掩盖退化。继续保留稳定版，不发布 v0.25.44。

## 下一阶段

先解决原版 `WidgetContainer::UpdateAll` 的 live iterator 与 Board::SortGameObjects/RemoveWidgetHelper 的跨对象调度，特别是当前迭代节点移动、移除与新生成对象何时更新。再定位 FishTypePet/Prego/Blip/Amp/Gash 的首次随机调用偏差。要获得完整关卡一致性的独立判定，最终需编译并执行完整原版 Board 的同输入轨迹、独立记录各随机调用位置与 tick、对象更新序列。未尝试用本轮隔离 harness 替代完整原版运行。

## 复现

准备正确的完整 npm 依赖并执行 `npm run build`，然后：
```
python tools/qa/native-runtime-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/gcc-evidence --compiler g++
python tools/qa/native-runtime-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/clang-evidence --compiler clang++
node --test tests/native-runtime-tank4.test.mjs tests/native-rng-tank4.test.mjs
node tools/qa/trace-native-runtime-first-tick.mjs > first-tick.json
node tools/qa/native-rng-matrix.mjs . matrix.json --runtime
```
MSVC Developer Command Prompt 可尝试 `--compiler cl.exe`，本轮未执行。实验随机模式需要显式入口，未作为正式游戏默认。
