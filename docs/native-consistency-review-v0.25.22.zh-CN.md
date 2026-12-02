# WinFish Web v0.25.22 — Ultra 捕食与地面怪物独立关卡验证

## 基线及范围

WinFish Web `6f687be4ca52a0985e2abc10267d984b92a4d544`（v0.25.21），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
使用用户提供的参考 C++ 源码、游戏资源及现有 Git 仓库。本轮迁移 Ultra 的猎物坐标读取、追踪加速度、捕食预备及转身动画；扩展独立关卡验证。未修改框架、语言字典、WASM、商业资源分发与客户端发行工作流。

## 原版依据

| 编号 | 源码 | 实现 |
| --- | --- | --- |
| CM-55 | `Ultra.cpp::FindNearestFood` 330–364 | `ultraPreyDistance` 使用 Ultra 的连续世界中心减去 Oscar 的整数显示中心，再分别向零截断两轴差值计算平方距离；同距保留列表首个目标。没有新增持久化的重复坐标。 |
| CM-56 | `Ultra.cpp::HungryBehavior` 206–328 | `ultraPursuitDelta` 对 Ultra 自身 +80、+100 追踪点取整数；共享 `steerFeedingFish` 的 Ultra 分支恢复水平绝对偏移 >4、>2、>0 三档：1.5、.2、极饿 .05/普通 .1。极饿阈值 hunger<=300，水平速度阈值5/4；垂直极饿上下1.3，普通上行 .8/.3（偏移严格大于3），下行1.3/.5。保留原有每3 tick 转向计时。 |
| CM-57 | `Ultra.cpp::CollideWithFood` 366–416 | `ultraFeedingContact` 共用中心差值的严格吞食矩形（水平 -80/+80，垂直 -30/+50）和预备矩形（-110/+110、-50/+70）。Adventure 使用浮点自身中心和整数 Oscar 中心，按既有列表顺序检查实际碰撞，不局限于最近追踪目标；已有捕食计时不重置。恢复无捕食动画时的20 tick 预备。 |
| CM-58 | `Ultra.cpp::FishUpdateAnimation` 432–483 | Adventure 和 VT Ultra 在有效转身期间清除捕食计时，随后使用转身 cel。保留既有游泳计数及其他物种动画。 |

连续 x/y 仍是 Adventure 的世界位置；`fishDisplayPosition` 在已更新的猎物坐标读取处向零截断。不新增 worldX/worldY 存档字段，不宣称所有原版 widget Move 时序都已恢复。VT 沿用已有半速度近似、中心坐标、最近食物选择及 exotic diet 分支；共用 Ultra 普通碰撞和加速度公式，不代表全套跨模式追踪一致。原版 mVXAbs、Voracious 叫声/Speedy 状态、RelaxMode、完整食物列表遍历与对象调度尚未迁移。旧存档格式不变。

## 独立关卡验证

新 `--ultra` 场景为正常 Tank4-2 开局，Prego/Blip/Nimbus，按实际 API 购买 Breeder、Oscar、Ultra 及升级，满足 Ultra 购买与宝箱条件后购买蛋。记录 Ultra 实际捕食次数、宝箱收集与出生事件；无强制钱、成长、血量或重试。
四个固定种子17、101、2026、65537，两版均4/4通关，累计46次 Ultra 捕食、109个宝箱。
本轮 v0.25.21→v0.25.22 的独立通关 tick：28736→28736，23431→23444，27094→27103，24743→24737。

同时重跑旧四类独立关卡（1-1、1-2、4-1、Bonus1-1），四套版本/候选共64场，均15/16胜利，全部保留 seed2026 的 Bonus1-1 在1810 tick 的既有失败。4-1 的繁殖与母鱼和古比鱼共存覆盖均通过；不过旧矩阵本身不直接覆盖地面怪物，因此不能据这些结果说明地面迁移无风险。

为真正检查该行为，新 `--ground` 场景为正常 Tank4-4 开局，Prego/Blip/Gash，沿用独立 Ultra 经济玩家，记录实际遭遇物种。两份归档补丁在各自准确父版本重新应用和构建，与各自基线、v0.25.21 和 v0.25.22 共六套实现比较。每套4/4通关，每场均遭遇 Bilaterus、Destructor、Ulysees；通关轨迹不同。实验补丁不进入正式版本，之前的累计失败未重新执行或宣布解决。独立4-1不含地面怪物，完整候选此前累计4-1缺失繁殖覆盖提示前序关卡/随机状态可能有关，但尚未证明具体因果。不同基线比较不能归因于单一修改；应看实验与其准确父版本的配对。

| 矩阵 | 场次 | 通关 | checkpoint 恢复 |
| --- | ---: | ---: | ---: |
| levels | 64 | 60 | 772 |
| ultra | 8 | 8 | 352 |
| ground | 24 | 24 | 1277 |

每600次循环检查 checkpoint 反序列化相等；不是战斗矩阵的逐tick镜像验证。脚本正常退出不代表所有关卡通关。保留现有标准与弱武器战斗工具，本轮没有重新执行完整标准/压力矩阵。新命令：

```bash
npm run verify:levels
npm run verify:levels:ultra
npm run verify:levels:ground
node tools/compare-level-matrix.mjs --ground /path/to/baseline /path/to/candidate
```

## 正式版累计验证

- WinFish 497/497（新增8项），PopLib 44/44。
- 新测试覆盖 Ultra 三档水平/两档普通垂直加速度、整数距离与追踪取整、严格碰撞范围、亚像素捕食边界、预备状态、列表扫描、跨模式转身取消及存档恢复后60 tick 对照。保留既有用例及原累计断言。
- 原版资源326/326，累计审计退出码0，存档恢复探针1367次全部通过；既有真实资源图集绘制命令统计一致。累计审计在版本文字更新前运行，使用最终相同玩法源码。最终版本重新完成单测及HTML构建。
- 12个共有累计结果字段变化：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, postgameResult, runProbes, tank4FinalResults, tank4FinalRetries, tank4Results, trialResults, virtualResult。
- Tank4-2 23829→23611 tick，Tank4-3 尝试次数1→3，Tank4-4 2→1，Tank4-5 1→2。Tank4 Time Trial 91835→91265分，Challenge 884→632分。最终贝壳11047→11220，实际 VT 养护收益仍60。固定累计种子与玩家策略、重试上限和覆盖条件均不变。不能由单次累计得分推断难度已经提高或降低。
- 单文件HTML构建成功，104模块、865键×3语言；保留原WASM和许可证。

## 后续与限制

继续逐物种检查 Oscar、Gekko、Breeder 的坐标读取边界、特殊运动及饥饿动画；建立包含地面怪物前序关卡的随机状态重放诊断。完整双坐标迁移、两份地面物理实验和 Psychosquid 射击兼容差异仍未解决。本轮没有真实原版可执行程序逐帧对拍、GPU/音频、平台安装包构建、远程CI或远程推送。继续 Classic First。
