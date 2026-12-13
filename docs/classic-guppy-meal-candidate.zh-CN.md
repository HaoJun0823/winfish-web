# Classic Guppy 摄食适配与 Tank 1/2 回归定位实验候选

## 基线及范围

WinFish-Web 父提交 `b7263bf6a93a62cb7e16846df8a31b11138c8fc5`；PopLib-Web `0783191e72fe3dbccbea80ce18942894f77f7b74` 不变。
正式 v0.25.43 不发布、不合并。此次只修改普通 Classic Guppy 的摄食入口和相应测试、诊断工具。
不修改 Food/Board 已迁移的更新顺序和投食规则，不修改专用 Native Tank4 Guppy 内核、Breeder 内核、VT、RNG、存档格式、历史自动玩家及胜利条件。
普通路径适用当前 Board 的 Adventure/Challenge/Time Trial 共享模型；不宣称全模式原版完整等价。

## 历史五项通关回归定位

从四个分别编译的历史版本运行两个原测试文件中的五项 normal-action 测试；文件 SHA256 一致。
四个历史版本的精确提交和 PopLib gitlink 见 stage-pins.json。

| 版本/隔离候选 | 通过 |
|---|---:|
| 稳定版 362c6a4 | 5/5 |
| Breeder 内核 cbad202 | 5/5 |
| Food/Board 联合迁移 37c46e0 | 0/5 |
| 父候选 b7263bf | 0/5 |
| 联合迁移仅保留投食坐标 | 4/5 |
| 联合迁移仅保留更新顺序 | 4/5 |
| 联合迁移两项均回滚 | 5/5 |
| 本候选仅保留餐前适配 | 1/5 |
| 本候选仅保留追踪/移除适配 | 0/5 |
| 本候选两项适配 | 1/5 |

共50次实际原测试执行（10组各5项）。回滚/单因素只发生于临时编译产物副本，不作为正式修复。
首次共同回归在37c46e0出现，单独改变其中任一阶段仍使 Tank2-3 失败，故不是一个简单的单因素缺陷。
工具 `tools/qa/classic-feeding-regression.py` 固定历史编译文件和原测试文件哈希，保留各自 TAP 日志；返回0只表示完成诊断，不等于全部兼容门槛通过。

## 生产代码修复

公开 Vindirect/WinFish master 中 Fish.cpp 的 HungryBehavior、FindNearestFood、CollideWithFood、
CanEatFood、OnFoodAte 以及 GameObject.cpp 的 Unk02 和 Food.cpp 的 Update/Remove 支持本轮局部修复。
这些公开网页只作静态规则参考；编译环境下载仍因 DNS 失败，未获得与先前锁定哈希一致的完整 C++ 文件，
未执行任何独立 C++ oracle，不把网页内容转录为原版编译证据。

- `Tank1Model.chase` 使用现有 `pelletPursuitDelta`、`pelletFeedingContact`，对食物世界坐标先取整，
  再进行距离、追踪与严格碰撞；保留原活动列表平局先后、距离初始上限、每次一餐。
- 摄食后立即从活动 Food 列表移除，保留 removed 标志供已有引用检查；准备动画和实际进食动画保留原优先关系。
- 对普通 Guppy 的非 snot 餐，先把饥饿值提升到至少300、清除 speedyTimer，再计算正常食物营养或星星药剂。
  保留新手 +200 营养、各品质上限、成长计数及药剂分支；snot 转化不增加营养。
- 普通 Food 仍通过 trunc(x/y) 投影其整数坐标，不声称新增独立的 mX/mY 持久化或完整 Widget 调度迁移。
  专用 NativeGuppy.ts、VT 和 BreederKernel.ts 未修改，其他物种的营养计算未更改。

新增9项专项：整数追踪、12组严格边界、平局/距离阈值、资格和单餐、真实 Board 延迟/移除及两鱼/JSON、
72组餐前营养（四关卡、六个饥饿值、三品质）、beginner、星星药剂、snot。
9/9 在独立父候选中断言失败、9/9 在候选通过。历史 native-breeder-pellet 中一项显式保留 Guppy 小数适配的断言按新契约修订；
旧测试完整副本和修改前全量日志均在证据中，未删覆盖、未改通关测试或两项首餐门槛。

## 实际连续轨迹

`tools/qa/classic-feeding-trace.mjs` 通过 Node --import 观察实际原测试，不额外执行游戏步骤、不消耗 RNG、不改输入。
稳定/父/候选三版本、1-4/1-5/2-1 三关共9条1200 tick 以内的前缀，另有父/候选1-5两条4000 tick 前缀，
所有实际通关/失败结果与无观察器原测试一致。
三个观察关卡的 stable->parent 首次状态差异均为 tick64 的首次食物落点（原小数约343.667,265.222 -> 343,265）；
首次餐148 ->145；父候选和本候选在1200 tick 内的观测状态完全相同。
1-4与2-1两条鱼分别于564、945 tick 饥饿死亡；本轮未修复这一早期轨迹。
1-5 的 Prego 在930附近产生的后代继续存活，父/候选扩展轨迹的首个观测差异在1571 tick：
同一餐后 hunger 771 ->800，其余记录状态相同。
原1-5测试父候选3177 tick gameover，本候选27779 tick赢、10次击杀、23次出生、4次升级。
单因素餐前适配保留时也赢，单独追踪适配不赢。不能据此宣称全部旧策略或原版关卡通过。

## 本轮全量验证

- WinFish 父候选 1069/1079（10失败），最终 1079/1088（9失败），新增失败0；1-5原正常通关恢复。
- PopLib 384/384；新增9/9；合并 Guppy/Breeder 专项17/17；两个仓库构建通过（TypeScript 5.8.3）。
- Breeder 首餐独立 gate 实跑8条各两次，确定性及首次落点投影均通过；8条记录 SHA256 与上一轮归档相同。
  seed2026 Legacy仍无首餐（201 tick），Above仍7，历史66/9门槛均保留，exit1。
- 仍失败：2项母鱼首餐；Tank1-4、Tank2-1/2-2/2-3、Tank4-3/4-4/4-5 七项原正常通关。
- 两条 Tank4 短轨迹实际重新软件光栅化，872 Update、6轮 CPU 恢复注入，Packed/RGBA各292/292，
  共享图集释放4/4、残留0，两个严格 verifier exit0。

- 本轮实际重新执行完整 Tank4-4 RGB565 胜利回放：28,422 Update、29,238 输入、9,474 记录 Draw 加最终 Draw，
  Packed/RGBA 各9,475/9,475帧，47/47完整存档检查点，最终 won=true，严格 verifier exit0。
  第1、50、100次 Draw前注入 CPU 恢复，图集释放2/2、共享缓存0，释放记录绑定报告。
  完整回放从已构建的本候选生产代码执行，之后仅提交测试、诊断和文档，不将之前轮次的胜利记录冒充本轮执行。
  对照报告 SHA256 `8a28a62683372f19d266bab6927d176fc6aceaddfefd28b2e92984142f3ae215`。

## 复现

从双 bundle 恢复准确 WinFish 和 PopLib 仓库，按锁定版本构建。
历史阶段分别使用各自 gitlink 指向的框架，前三阶段7caea613，父候选和本候选0783191。
使用 TypeScript 5.8.3，历史编译文件和测试文件必须匹配脚本哈希（LF）。
本轮未安装真实 PixiJS，不以测试替身或 CPU 回放代替 GPU 验收。

```sh
node --test tests/classic-guppy-pellet.test.mjs tests/native-breeder-pellet.test.mjs
node --test tests/*.test.mjs
python tools/qa/classic-feeding-regression.py --stable /stable --breeder /breeder --coupled /coupled --parent /parent --candidate /candidate --out /new-output
node tools/qa/breeder-first-meal-gate.mjs /new-first-meal
```

运行 trace 时设置 WINFISH_TRACE_REPO 为相应已构建目录，WINFISH_TRACE_OUT 为不存在的 gzip 路径，
WINFISH_TRACE_LIMIT 为1200或4000；执行 `node --import /candidate/tools/qa/classic-feeding-trace.mjs --test --test-name-pattern='^Tank 1-5 normal-action run with Prego$' tests/tank1-final.test.mjs`。
软件回放输入、严格对照报告、实际日志均在证据。参考为以前 Web 像素记录及合成资源，不是商业资源或原版 C++ GPU 输出。

## 未完成及后续

本轮选择修复有源码规则和实际反向测试支持的普通古比鱼局部契约，而非回退 Food/Board 排序或替换旧自动玩家。
精确原版 Food/Fish/Board/Breeder/GameObject C++ 独立连续验证仍阻塞，部分旧附件过期，若需精确参考需要提供相应源码。
真实 PixiJS/WebGL、物理 GPU context loss、原版 SWTri 与商业资源验收仍未关闭。本轮不重新声称真实浏览器验收。
后续优先调查 tick145 至945 之间第二餐失败的完整连续轨迹、原版 RNG 调用时序及 Gus 食物路径，继续保留稳定版 v0.25.43。
