# Classic Guppy 普通运动与 Gus 摄食限制实验候选

## 基线

- WinFish 父提交 `74e27266d5256780488137c20d9d72496a83a77f`。
- PopLib `0783191e72fe3dbccbea80ce18942894f77f7b74` 不变。
- 正式 v0.25.43 不变，不发布 v0.25.44，不远程推送。

## 缺陷定位与生产修改

1. Classic `wander` 将速度钳制到目标值，而原版 Fish.cpp 的普通状态采用固定步长并保留小数跨越目标值的行为。
   `FishMotion.ts::advanceOrdinarySwimState` 提取既有 NativeGuppy 的普通状态0–9/123（原候选已归档的局部原版 C++ 对照）。
   NativeGuppy 通过同一函数保留独立 VXAbs、bounds 和 global RNG 回调接收者。Classic 不启用 VXAbs 字段，
   保留既有快照 schema、初始化和 LCG；其他鱼种及特殊宠物逻辑不改变。
2. 普通 Adventure 的 Guppy 复用运动函数。首次不限制模式的实验虽恢复1-4、2-1、2-2，却引入 Challenge4 和 TimeTrial4 失败。
   最终自主选择仅普通 Adventure 启用这部分迁移；Challenge、Time Trial、Bonus Adventure 保留父候选旧适配，不以测试结果宣称其原版等价。
   这一范围保护有专项测试及全量测试，不修改旧通关断言。
3. `Fish::Hungry`：有入侵时，普通非 Gus 的 Alien 首位可继续吃已有食物；Gus 首位、仅 Bilaterus 则不可。
   C++ Alien 与 Bilaterus 是不同列表，Web 用 `this.aliens.find(a => !(a instanceof Bilaterus))` 投影普通列表首位。
   在同一普通 Adventure 范围内补上 Classic Guppy 的 gate，防止被 Gus 攻击食物诱导。无入侵恢复正常摄食。
   原有 NativeGuppy 已有同样 gate，此次未修改其摄食规则；不改变 Gus AI、药剂威力、攻击食物投放、RNG、存档格式或经济数值。

公开参考：Vindirect/WinFish master `source/WinFish/Fish.cpp` 的 Update、Hungry、Init、FindNearestFood；
Food.cpp Update 的延迟期间仍下落、底部阈值410和15帧淡出。本轮静态查阅网页，不保存为哈希锁定源码，不声称新编译 C++。
原版正向初始 vx 的零存储假设、独立动画 rate、死亡延迟尾部、真实原版完整 Board RNG 时序不在 Classic 本轮迁移范围。

## 原历史玩家连续轨迹

五项 normal-action 测试文件（Tank1/2）及 Tank4 原测试文件哈希不变。稳定 seed2026、原玩家和胜利断言不变。

| 关卡 | 父候选 | 仅运动修复 | 最终候选 |
|---|---|---|---|
| 1-4 | 945 死亡 | 30867 通关 | 30867 通关 |
| 1-5 | 27779 通关 | 15354 通关 | 15354 通关 |
| 2-1 | 945 死亡 | 15436 通关 | 15436 通关 |
| 2-2 | 945 死亡 | 31461 通关 | 31461 通关 |
| 2-3 | 945 死亡 | 3395 死亡 | 26795 通关 |

`classic-feeding-trace.mjs` 新增 WINFISH_TRACE_MOTION=1 可选观察器：记录实际 wander 输入/输出、有限 RNG 返回、外部食物投放、餐后状态、Gus 伤害和捕食；原观察模式不改。
四个关卡父/运动候选共8条前缀、最终2-3一条4000 tick前缀，共9条。
第一差异均在 tick1，状态1的另一条初始鱼 vx 从1变为1.1（初始0.1，固定+1而非钳制）。
1-4/2-1/2-2 第一餐均145，父候选564和945死亡；运动候选的第二餐在666，hunger 279->800，第三餐1184。
这并非说第一条鱼的首餐更早，亦未修复564死亡的初始另一条鱼；连续模拟能活过旧945终点，最终按原玩家通关。
2-3 在3001出现 Gus。仅运动修复第一波 Gus 13颗普通食物、4个鱼类受害者（包括1个Penta），3395最后一只Penta被吃、Gus同时死亡，gameover。
最终第一波 Gus 18颗普通食物、2个鱼类受害者（Penta和Fish），3448被击败且鱼群未灭绝；最终26795赢，8次击杀、142次原驱动记账的Gus投食，星鱼/Penta/diamond门槛通过。
Gus gate 独立临时编译副本探针在合入源码前同样通过2-3（26795）；不是改自动玩家，也不宣称所有seed/原版完整关卡等价。

## 全量回归与反向控制

父候选实际复测1079/1088（9失败）；最终1097/1102（5失败），无新失败。
PopLib 全量384/384、两个仓库 TypeScript 构建通过。新增9项运动、5项入侵测试14/14，相关四份文件33/33。
新增14项在独立父候选上10项失败、4项保护性断言通过；最终14/14。
未修改原普通通关、首餐、Challenge 或 Time Trial 的历史测试。

共享运动提取的 Native 回归：复用 `native-guppy-oracle.py::cases()` 现有672组输入，对父候选和最终候选分别实际执行：
- 纯 NativeGuppy kernel，RTL、LTR 各26325行，全部相同；
- 实际 Tank1Model native adapter，RTL、LTR 各26325行，全部相同。
总105300行比较、45304个 bounded MT raw RNG记录、3864个语义事件、1432个新气泡记录匹配，比较完整 JSON 字段，无浮点容差。
这是本轮 Web 父/子重构回归，不是本轮重新编译 C++。历史原版 oracle 的测试范围与假设见 docs/native-guppy-tank4-candidate.zh-CN.md。
`classic-motion-native-regression.py` 锁定父 compiled kernel 哈希、输入生成器及两个历史驱动一致性，保存完整 gzip 输出和报告。

## 4-4 胜利轨迹与短轨迹（明确区分两次候选）

A. 共享运动迁移、限制范围后，**合入 Classic Gus gate 之前**的编译产物：
完整实际 RGB565 软件回放，28,422 Update、29,238 输入、9,474记录Draw及最终Draw，
9,475/9,475 Packed 和 RGBA帧，47/47完整检查点，成功通关，3次CPU设备注入、2/2共享图集释放、残留0。
严格 verifier exit0；报告 SHA256 `ca1606d2c6ae1b003aeaefb6fb4897acaa27b2b15f9e7c9d1083ede8d1dfc097`。编译身份见 motion-only-compiled.json。
此运行中途追加了独立的 Classic Gus gate，不将A误称最终源码全帧复验。

B. 最终候选（含 Gus gate）：实际完整输入/Update/Draw 轨迹，28,422 Update、9,474记录Draw、47/47完整存档检查点，
最终状态与原记录完全一致，成功通关。实际采样光栅化29/29 Packed/RGBA，与原 all 帧记录匹配，释放2/2、残留0；
此采样运行不注入设备丢失。新增 `native-font-shared-sample-verify.mjs` 校验选中像素、周期采样、全部存档、
输入/Draw/命令计数、最终状态和 release 报告绑定。三项反向检查（像素、缺少1800帧、错误release哈希）全部拒绝。
最终两条短轨迹实际全帧注入恢复，872 Update、6轮、Packed/RGBA各292/292、图集释放4/4、残留0。
最终候选未重新执行第A项完整9475帧带恢复注入，不将采样结果扩大为完整光栅验收。

## 仍未完成

- 两项 Breeder 首餐：旧 seed2026 门槛 Legacy66/Above9，实测截至201 Legacy无/Above7，保持失败。
  最终首餐工具8条各两遍，所有8份记录 SHA256 与上一轮一致。
- Tank4-3/4-4/4-5 三项原 Legacy 自动玩家通关均仍在408失败。
- 原版锁定 C++ 独立连续 Board oracle、独立 Windows 原版、真实 GPU/PixiJS/WebGL context loss、商业资源端到端未闭环。
  本轮公开源码静态查阅，不提供未经验证的源码哈希，不新增 GPU 验收结论。
- 未来优先 Breeder 原版构造、双 RNG、首餐和完整 Board 调度；不要通过修改 Legacy 输入策略或历史预期来制造通过。
  稳定版继续保持 v0.25.43。

## 复现

准确恢复双 Git bundle，先构建 PopLib，再构建 WinFish。Node22、TypeScript5.8.3。
```
node --test tests/classic-guppy-motion.test.mjs tests/classic-guppy-invasion.test.mjs
node --test tests/*.test.mjs
python tools/qa/classic-motion-native-regression.py --parent /exact-built-parent --out /new-result
node tools/qa/breeder-first-meal-gate.mjs /new-first-meal
```
按以前的 `native-font-shared-replay.mjs` 输入、格式、框架路径执行 all 或 sample，
最终 sample 对照命令 `node tools/qa/native-font-shared-sample-verify.mjs /sample-prefix /archived-all.json /trace.json.gz`。
完整输入/原报告/新报告/日志见 evidence。所有对照使用合成资源及既有 Web 帧，不代表真实原版商业素材。
