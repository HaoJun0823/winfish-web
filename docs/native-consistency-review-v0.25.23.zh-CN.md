# WinFish Web v0.25.23 — Oscar 捕食与 Breeder 繁殖计时复查

## 基线

- WinFish Web `6673dbea967522b1f0241a4ab06fa137b185b33b`（v0.25.22），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 使用用户提供的参考 C++ 源码和游戏资源；保留语言字典、WASM、商业资源分发边界、客户端发行工作流与两份尚未合并的地面运动实验。

## 原版依据及实施范围

| 编号 | 参考源码 | 实现 |
| --- | --- | --- |
| CM-59 | `Oscar.cpp::FindNearestFood` 376–406 | 新 `oscarPreyDistance`：自身连续世界坐标减去猎物整数显示坐标，分别向零截断差值，再求平方距离。等距保留列表首项，筛选仍为存活的小型古比鱼；距离平方严格小于10000时保留已有100 tick Speedy计时。 |
| CM-60 | `Oscar.cpp::HungryBehavior` 245–374 | 新 `oscarPursuitDelta`：对自身 +40/+50 追踪点分别取整，再计算猎物整数中心偏移。已有三档水平和垂直加速度参数与参考源码相符，不重复调整。 |
| CM-61 | `Oscar.cpp::CollideWithFood` 408–458 | 共享 `oscarFeedingContact`：吞食矩形水平(-30,30)、垂直(-13,23)；预备矩形水平(-47,47)、垂直(-25,35)，均为严格边界。Adventure 使用自身浮点中心与猎物整数显示中心，保持按列表检查实际碰撞和已有动画不重启；VT 沿用中心坐标及最近食物选择。 |
| CM-62 | `Oscar.cpp::DrawFish` 172–243、`Fish.cpp::GetImageToDraw` | 普通 Adventure Oscar 的图像表选择只使用转身及捕食动画，不再把 Speedy 计时作为 EAT 图像选择条件；原版另有 Voracious 叫声动画分支，当前普通 Oscar 不需要该分支。保留原有计时与物种图集行。 |
| CM-63 | `Breeder.cpp` 构造器、`OnFoodAte` 579–599、`DropCoin` 860–899 | 既有普通 Adventure 繁殖参数与参考源码相符：幼年不推进，首次长至中型设置累计900，普通购买母鱼初始间隔1000–1399，大型成长将间隔设置为500–699并保留累计计时。抽取 `advanceBreederBirth`，保持怪物存在时冻结、达到阈值先重置再生成后代。此项为行为保持重构和专项验证，不改变繁殖经济。 |

仍以 Adventure 连续 x/y 为世界坐标，按需读取整数显示位置，不引入新存档字段。未复制原版 Widget Move 的完整更新顺序、普通 Breeder 出生位置取整、完整 Breeder 专属运动与摄食状态、Speedy 实际速度积分或 Voracious 特殊分支。VT 仍使用既有速度近似、特殊食物和对象调度；不能据共享矩形断言整个捕食状态机一致。原版按 VirtualTankId 和 CanBeEatenDelay 判定临时猎物；Adventure 沿用普通模式活鱼筛选，VT 资格筛选沿用既有逻辑。未新增不同模式的出生保护。其他普通鱼的图像选择暂未改动。

## 专项验证

新增8项：距离/追踪的不同取整顺序、严格捕食矩形、实际亚像素捕食与小鱼资格、等距排序和列表扫描、Oscar 图像选择、共享追踪加速度、繁殖冻结及阈值、实际母鱼成长与出生前后checkpoint恢复。保留旧单测、原有通关脚本和断言。

## 多种子独立比较

本轮在 v0.25.22 和 v0.25.23 各执行64场标准遭遇、64场弱武器遭遇、4场 Tank4-2 Ultra 经营关卡及4场 Tank4-4 地面怪物关卡。共272场，两版均136/136成功。标准和弱武器矩阵的所有记录字段（包括轨迹哈希）完全一致；这些场景不能覆盖完整 Oscar/Ultra 经济过程。战斗恢复对照每版887次checkpoint和49307次恢复后逐tick比较，合计1774次checkpoint、98614次逐tick对照。完整关卡共772次checkpoint反序列化一致性检查，不是逐tick镜像验证。

| Tank4-2 随机种子 | v0.25.22 tick | v0.25.23 tick |
| --- | ---: | ---: |
| 17 | 28736 | 27922 |
| 101 | 23444 | 23359 |
| 2026 | 27103 | 26107 |
| 65537 | 24737 | 25030 |

四个种子均实际购买 Ultra、捕食 Oscar、收集宝箱；累计捕食46→44次，宝箱109→122个。Tank4-4 两版均4/4通关，实际累计轨迹及经济数据变化。没有改变种子、操作策略和通过条件。独立矩阵没有重新运行旧四类关卡，也未重新运行地面运动实验；不能宣布之前的实验累计失败已经解决。各原始结果见 `docs/verification/v0.25.23-*-matrix.json`。

## 正式版累计审计

- WinFish 505/505（新增8项），PopLib 44/44；原版资源326/326。
- 原有完整累计审计退出码0，存档恢复探针1269次全部通过（旧版1367次，随实际关卡运行轨迹改变）。既有真实资源图集命令探针统计完全一致。
- 共有累计结果中21个字段变化：adventureRecordResult, backupResult, bonus, bonus2, bonus3, bossResult, challengePurchase, challengeResults, level3Ticks, level4, level5, postgameResult, retries, runProbes, tank2Results, tank3Results, tank4FinalResults, tank4FinalRetries, tank4Results, trialResults, virtualResult。
- Tank4-1 12443→11598 tick，Tank4-2 23611→28256 tick，均首次通关；Tank4-3 3→2次，Tank4-4 均首次、31919→44939 tick，Tank4-5 2→1次。Tank4 Time Trial 91265→91330分，Challenge 632→917分，最终贝壳11220→11359，VT实际养护收益仍60。
- 上述差异是固定测试玩家在新捕食边界和后续共享随机状态下的结果；不是原版游戏难度变化的证明。累计脚本、种子、重试限制、覆盖要求保持不变。
- 累计审计及独立矩阵使用最终相同的玩法源码，在版本文字更新前启动。最终版本完成完整单测与单文件HTML构建（104模块、865键×3语言）。

## 后续及限制

优先核对 Breeder 独立食物矩形、出生位置和专属运动、Gekko 的幼虫碰撞，以及 Guppy 的显示坐标边界；继续推进跨关卡随机状态重放诊断。完整鱼类双坐标、地面怪物实验、Psychosquid 低血量射击兼容差异未解决。未运行原版可执行程序逐帧对拍、真实GPU/音频、平台安装包构建或远程CI；没有远程推送。继续 Classic First。
