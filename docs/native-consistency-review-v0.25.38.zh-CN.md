# WinFish Web v0.25.38 — Tank 4-2 入口重放与随机分歧定位

## 基线和范围

WinFish `568098c046eb4bcec20f3ba58eadc186fa6255ed`（v0.25.37），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）；比较版本 WinFish `41270d2f819a7987cb3ba0bb5f54d21261b2251e`（v0.25.35）。使用已有原版参考源码、原游戏资源及完整 Git 仓库。正式运行时、存档 codec、Ultra/Breeder 相对顺序均保持不变；仅更新版本元数据、诊断工具、专项测试及验证记录。未合并新的游戏物理候选。

## 共用 Tank 4-1/4-2 驱动

从 `tools/check-game-resources.mjs` 提取原 48 行操作循环至 `tools/breeder-tank-replay.mjs`，保留输入坐标、操作顺序、经营策略、计时、绘制检查及调用方的原有断言与重试规则。可选观察器记录真实输入及更新边界。未启用追踪时不产生观测数据。累计 trace 增加 `breederTankEntries`，原 `finalTankEntries`（4-3）及既有入口选择兼容。选择 4-2 时须有对应捕获记录。

- 每个 tick 记录输入后/更新后状态投影哈希、随机状态、相对抽样次数、资金、对象数等。投影包含指定板状态和按数组顺序排列的对象可枚举标量字段，不等于全量存档图。
- 每600 tick 保存有效存档哈希；详细窗口为指定 tick 前后各一 tick，保存完整合法快照（终局为null）、标量状态、真实指针调用前后状态及 `updateFish` 内实际 `rand(n)` 抽样。详细观察临时包装方法并在每次更新后恢复其原属性描述符。不新增随机调用。
- `compare-breeder-traces.mjs` 报告首个投影差异、首个 RNG 差异、配对边界差异及未配对尾部长度；不是任意版本行为等价证明。测试用 LCG 闭包仍为 Web 审计随机流，非原版随机流。

## 真实累计入口及定位结果

完整当前累计捕获的 4-2 第一次入口 picker seed = 4105479299；两版本 board.entry RNG = 3684917764，初始有效快照哈希完全相同。使用捕获的合成测试档案，运行旧版一次普通重放，再运行两版详细重放，共三场独立 4-2 重放。详细重放的初始、所有投影行、600 tick 检查点及终末观测均与各自原始记录相同。

| 项目 | v0.25.35 | v0.25.37/38 |
| --- | ---: | ---: |
| 通关 tick | 23029 | 23247 |
| 宝箱 | 31 | 28 |
| 双头怪阶段覆盖 | 7 | 7 |
| 入口后随机抽样 | 55540 | 56822 |
| 观测行 | 46059 | 46495 |
| 通关 seed | 481841704 | 4073293466 |
| 孵化后 seed | 2589249766 | 1287688712 |
| 下一关 picker seed | 2589249766 | 1287688712 |

两个重放均满足原 4-2 经营和绘制覆盖要求；孵化过程各350次 LCG 抽样，点击进入下一个 picker 未再改变随机状态。总差1282次来自4-2运行过程，恰与历史累计4-3入口前的抽样差一致。

### 首次投影差异：20483 tick 的 step 边界

20483 tick 输入前详细存档相同。更新后，指定标量投影仅观察到 Breeder index2（第三条）的 state 0→9 和 Ultra index1（第二条）的 state 9→5 在两版本间不同。两版资金2075、87条普通鱼、6条母鱼、6条Oscar、2条Ultra、8食物、8金币、随机状态3944403898、相对抽样40854均相同。

`Tank1Model.updateFish` 984行在 stateTimer>20 时抽样 rand(10)，若为0再抽 rand(9)+1。该 tick 的普通鱼抽样相同；余下抽样分配如下：

- 旧顺序 Breeder index2：rand(10)=6，state保持0；Ultra index1：rand(10)=0，rand(9)=8，state由5变9。
- 新顺序 Ultra index1：rand(10)=6，state保持5；Breeder index2：rand(10)=0，rand(9)=8，state由0变9。

原始随机序列没有在这一 tick 发生偏离，消费对象变了。`Board.cpp::SortGameObjects` 1986–1997行确实先置前 Ultra，再置前 Breeder；保留这一已迁移的相对分组顺序，不人为重置 RNG 或为满足人工通关条件更改游动规则。注意这不是原版完整活动 Widget 调度证明。

### 首次随机差异：20704 tick 的 input 边界

旧版该轮仅执行一处(293,283.5)点击，食物8颗、余额6070；新版第一处点击相同，食物7颗、余额6070，因此额外执行(349.4722222222254,352.55555555555566)投食。余额6065、食物8颗、RNG由3325094588变3066939115、相对抽样42072→42073。两版该边界前的首餐累计计数（当前存活鱼的 timesFed 合计）不同；不将该聚合量解释为历史全部进食次数。详细追踪支持首次状态分配变化、后续食品数量变化及真实额外抽样之间的时间顺序，但没有逐个证明中间221 tick 的所有因果步骤。

此前 v0.25.37 已证明使用相同的四个 4-3 入口时，两版本前三次失败完全一致。本轮真实 4-2 捕获及重放解释了入口状态如何产生，不再依赖人为猜测入口 seed。不能据此声称原版游戏或任意正常玩家也会出现这些失败。

## 复现

已构建仓库，使用自己的原版资源：

```bash
python3 tools/check_game_resources.py original.zip --campaign-trace campaign.json
python3 tools/check_game_resources.py original.zip --replay-final-tank campaign.json --final-tank-level 2 --final-tank-attempt 1 --breeder-detail-tick 20483 --breeder-detail-tick 20704 --campaign-trace replay42.json
node tools/compare-breeder-traces.mjs old-replay42.json replay42.json
```

旧版比较在准确 v0.25.35 checkout 使用本版四个相关诊断脚本及已构建运行时，保持匹配框架。不能把旧版本的运行时混作新版本。直接比较随包完整记录：

```bash
npm run verify:breeder-trace -- docs/verification/v0.25.38-prior-breeder-replay.json docs/verification/v0.25.38-campaign.json
```

当前详细重放 JSON 将重复的 per-tick rows 引用至 campaign 文件（其余字段完整保留），不作为完整比较 CLI 的单独输入。详细数据及结论见 `v0.25.38-breeder-difference.json` 和 `v0.25.38-current-breeder-details.json`。

## 正式验证与限制

- WinFish 602/602（新增8项）、PopLib 44/44。原版资源326/326，完整累计审计退出0，1293次恢复探针通过，所有共有累计结果字段与 v0.25.37 完全一致。累计审计执行于详细窗口功能扩展及版本文字更新之前；正式运行时未变，随后实际详细重放验证了扩展前后全部观测行一致。最终发布 checkout 完整单测及单文件HTML构建成功（108模块，865键×3语言）。
- 三场独立 4-2 重放全部完成并通关；完整累计4-2捕获及两场详细重放的初始/行/检查点/终末对照通过。没有把历史独立六组矩阵当作本轮重跑；正式运行时未变，未再次执行全矩阵。
- 诊断观察仅覆盖 Tank4-2/4-3 的指定入口及指定窗口，不是任意关卡实时录制或完整 native 对拍。未迁移 Food/Larva 更新顺序、整数出生、动态 Widget 调度。未验证实际 GPU/音频、原版可执行程序逐帧对照、平台安装包及远程 CI；未推送远程。
- 后续重点：依据已经定位的状态切换窗口，分别核对原版 Breeder/Guppy 的首次摄食判定、食物更新位置和母鱼特殊运动；独立验证 Larva 先行候选的 Bonus 入口差异，避免仅为改变累计随机轨迹而修改原版机制。Classic First。
