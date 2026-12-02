# WinFish Web v0.25.25 — Food 生命周期与 Breeder 首餐诊断

## 基线

WinFish `6dfed2fd0791f53ec1515f5ce7b241f17cb38b1f`（v0.25.24），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。读取用户提供的 C++ 参考源码及游戏资源。框架、三语字典、WASM、商业资源分发与平台发行 CI 保持不变。

## 正式实现

| 编号 | 参考源码 | 本轮实施范围 |
| --- | --- | --- |
| CM-67 | `Food.cpp::Update` | 提取 `advanceFoodRise`：反弹上升时 y>=150 每tick减8；120<=y<150 减2.5。源码先判断 y<150，遮蔽了之后的 y<135/130/125 分支，本轮按实际分支执行而非猜测作者意图。已经低于120时只切换状态、不移动，下一tick开始下落。保留 Web 对 Nimbus 单次反弹与既有 snot 上升的适配，不重建完整原版对象生成/随机图像间隔。 |
| CM-68 | `Food.cpp::Update` 的 mPickedUp 分支 | `advanceSnotPickup` 按旧显示 y<40 判断移除，仍以1/7插值向(550,30)移动。年龄及可食用延迟先更新。普通 Adventure 到账只处理一次，并限制余额9999999。没有改变 VT 的收集适配器。 |
| CM-69 | `Food.cpp::Update` 的药水落底分支 | 星形药水在严格 y>400 时发出一次 `EXPLODE` 事件，再移除；普通食物仍严格 y>410 开始15 tick淡出。保留既有1.5 px/tick下落。没有增加原版2–4团随机烟雾或改变玩法随机流。 |
| CM-70 | `Food.cpp::Draw` | `classicFoodPose` 供 Adventure Board 使用：普通食物(-5,-4)，星形药水(0,-3)，snot(0,0)、row4、alpha200；淡出 alpha=floor(fade*255/15)。使用既有整数绘制原点，未修改 VT 食物图像适配器。 |

没有新增存档字段；Food.tick 保留既有对象状态，仅新增可选返回事件。旧版反弹中的食物仍可读取，恢复后遵循新版上升规则。保留 Zorf 水平运动的近似、原点击生成坐标、食物列表容量、碰撞及出生规则；不宣称整个 Food 状态机已经与原版一致。

## Breeder 首餐复现

在独立 checkout 对 v0.25.23 的精确父提交 `9d2fa8ecc8565d09f9c0ddae8102ab25ecd8a033` 应用先前归档 `WinFish-Web-v0.25.24-pellet-birth-candidate.patch`（SHA256 `dc14e6a7bfe0837802b17e50989d99f2edea4682ad70d3d473af4cd9703ab6a0`）。重新执行原 `tests/tank4-final.test.mjs` 的 Tank4-3 玩家、种子2026；仅在独立副本增加采样日志，不修改正式测试。原实现通过，完整实验于408 tick失败。初始只有一条 Breeder，hunger408。

第一份食物：点击(369,325)，生成(369,315)，delay26。用 `Board::MouseDown`、`Fish::MouseDown`、`Breeder::MouseDown` 和 `Board::DropFood` 的原版整数 Widget 局部坐标公式核对，两种 Web 实现此次的实际初值一致。

第65 tick结束时，两者母鱼世界位置均为 (353.65625,372.1875)，食物位于(369,411)，delay0。相对于整数鱼中心的食物中心差为(-4,19)。普通 Guppy 兼容矩形 y<20 能吞食，而 Breeder 专属矩形要求 y<15；完整候选在此只触发准备。第66 tick 原实现 hunger800、timesFed1；完整候选 hunger342、timesFed0。之后完整候选未成功进食，直到408 tick饥饿死亡。说明第一个失配发生于碰撞边界，不是第一份食物的生成坐标或延迟。

新增 `tools/trace-breeder-first-meal.mjs` 复现原测试的前期投食前缀，默认上限408 tick，实际在201 tick 首次出现怪物时提前停止；两个版本的全部21个原日志重叠采样点均完全相等。CLI 不模拟后续怪物战斗，不将201 tick后的死亡归因于该简化玩家。完整原测试的采样轨迹（含408 tick死亡）与逐tick前缀一并保存在 `docs/verification/v0.25.25-breeder-first-meal-trace.json`。`nativeWidgetFoodPlacement` 是诊断公式，未接入正式点击逻辑。

运行：

\`\`\`bash
npm run verify:first-meal
node tools/trace-breeder-first-meal.mjs /path/to/compiled/baseline /path/to/compiled/candidate
\`\`\`

这次定位的是 Web 两实现之间的可重复差异，不是原版可执行程序的逐帧对照。需要继续核对鱼类初始随机状态、Widget 调度与食物落底的相互影响。没有合并之前的两份摄食候选和地面怪物实验。

## 正式版验证

- WinFish 518/518（新增8项）：上升与状态切换边界、普通下落/延迟/淡出、收集顺序与计时、金钱上限与真实存档恢复、星形药水一次性爆炸事件及随机状态不变、图集偏移/透明度、点击公式、诊断确定性。
- PopLib 44/44；原版资源326/326；完整累计审计退出码0，1435次存档恢复探针通过；既有资源图集绘制命令探针统计一致。
- 正式版与基线各24场独立关卡，均23/24通关：普通15/16、Ultra经营4/4、地面怪物4/4。仅共同的 Bonus1-1 seed2026 @1810 失败。普通及地面怪物矩阵所有结果字段一致；Ultra经营轨迹改变。共1192次checkpoint恢复相等性检查。完整标准/弱武器战斗矩阵本轮未重跑。
- 累计审计在更新版本文字前执行，最终版本玩法源码相同；最后重新执行全部单测和单文件HTML构建（105模块、865键×3语言）。原累计种子、自动玩家、重试上限和断言保持不变。

| 累计项目 | v0.25.24 | v0.25.25 |
| --- | ---: | ---: |
| Tank4-1 tick | 13738 | 13738 |
| Tank4-2 tick | 24550 | 23029 |
| Tank4-3 尝试次数 | 5 | 1 |
| Tank4-3 成功尝试用时 | 35203 | 162664 |
| Tank4-4 尝试次数 | 2 | 1 |
| Tank4-4 tick | 38373 | 29591 |
| Tank4-5 tick | 37962 | 35189 |
| Tank4 Time Trial | 46325 | 46325 |
| Tank4 Challenge | 973 | 973 |
| 累计最终贝壳 | 9013 | 9050 |

全部12个变化字段：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, postgameResult, runProbes, tank4FinalResults, tank4FinalRetries, tank4Results, trialResults, virtualResult。VT实际养护收益仍60。Tank4-3首次通过但成功尝试时间大幅增长，仍是需要进一步分析的负面信号；不能将累计审计通过等同于所有关卡性能改善。所有原始数据均保留。

## 下一阶段及限制

首先建立 Breeder 首餐对照的原版随机/Widget 更新顺序验证，复查食物生成后第一次更新、普通/专属碰撞的可达性，再尝试整数点击与出生位置迁移。继续推进跨关卡随机状态重放。原版药水随机烟雾、Nimbus 重建食物/反复反弹、Zorf 运动、完整鱼类双坐标、Speedy/Voracious、Psychosquid 激光和地面怪物实验尚未完成。没有执行原版程序逐帧对拍、真实GPU/音频、平台安装包构建或远程CI；无远程推送。继续 Classic First。
