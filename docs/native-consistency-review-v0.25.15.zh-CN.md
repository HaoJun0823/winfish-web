# WinFish Web v0.25.15 — Sylv/Balrog 双坐标与高速游泳积分

## 基线与范围

- WinFish Web `fc3eb6254fd4a04f29c9253ef44128123a377dc3`（v0.25.14），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 重新读取用户提供的 WinFish C++ 参考源码及游戏资源。对 Adventure、Challenge、Time Trial 及使用同一普通 Sylv 实体的 Boss 增援，迁移弱/强 Sylv 与 Balrog 的位置积分。保持 Classic First；框架、价格规则、三语字典、发行流程和商业资源分发政策不变。

## 原版依据与实现

| 编号 | 参考源码 | 修改 |
| --- | --- | --- |
| CM-24 | `Alien.cpp::Update` 247–298、403–404，`UpdateAnimations` 1193–1227 | 在 `AlienMotion.ts` 提取 `integrateSwimmerPosition`、`correctSwimmerPosition`。浮点位置裁剪在基础积分之前；Move 对外公布向零截断后的整数位置；动画产生的额外位移只更新浮点状态，影响下一次更新。保留原版单 tick 的有限越界，不在 Move 后额外截断物理坐标。 |
| CM-25 | `Alien.cpp::Update` 163–176、299–302 | 普通 Sylv/Balrog 出场时先根据当前 vx 确定 ±3 横向推移；前六 tick 不进入普通积分和命中闪光递减，出场第七 tick 开始处理。原版 chase delay 在这些隐藏 tick 不递减；普通捕食门槛 age>=107。 |
| CM-26 | `Alien.cpp::FindNearestFood` 853–863、`ChaseBehavior` 899–914、`CheckCollision` 916–1010 | 寻敌以实际目标半宽和整数位置进行距离排序，普通追踪点使用 +40 固定偏移；普通碰撞以更新前公布的中心为准，普通鱼严格 45×65 半径，Ultra 严格 70×85。保留 Web 已有活鱼筛选、Wadsworth 保护入口及有序数组。 |
| CM-27 | `Alien.cpp::Shot` 520 起 | 普通激光命中范围和冲量区域使用浮点物理坐标；没有迁移浮点状态的实体沿用旧位置。 |
| CM-28 | `Alien.cpp::Sync` | Sylv 标签新增可选 worldX/worldY；支持旧档首次更新初始化，严格拒绝单边字段、不合理偏差、非有限值和越界世界位置。 |
| CM-29 | `tools/compare-alien-motion.mjs` | 固定 40 tick 静止猎物轨迹比较追加浮点位置，保留整数位置、帧和转身结果。Sylv 显示位置最大差异从 26.540105 降至 1.964591 px，浮点位置比较为 0；Psychosquid 该普通移动场景依然为 0。两类场景的动画帧及转身不一致计数均为 0。 |

## 兼容性及明确取舍

- 此次仅迁移普通 Sylv 类的弱/强 Sylv 和 Balrog。Gus、Psychosquid、Destructor、Ulysees、Bilaterus、Cyrax、MiniSylv 仍使用旧物理适配，虚拟鱼缸也仍使用同 tick 合并积分。没有宣称全模式物理已统一。
- 未移植普通 Sylv 无猎物时的完整随机游荡状态；现有 Adventure 随机调用本轮没有额外增加。参考原版的 `mSeed->Next`、指针集合遍历顺序、怪物碰撞后的立即移除与 Web 的实体数组/事件顺序尚未逐项统一。原版浮点转整数通过当前 Math.trunc 模拟；未执行原版程序。
- 旧档 worldX/worldY 不存在时，以原有位置开始首次积分。旧档先前未保存的额外位移无法反推。新版备份仍是 checkpoint 1，旧客户端不保证兼容新增字段。当前验证允许有限越界并对坐标差值做约束。
- 高速修正按原版 1–6 tick -.25、7–10 tick +.75、11–50 tick +.5、51 tick 归零。用于对照的虚拟鱼缸轨迹未拆分其显示与浮点坐标，报告中的浮点比较是 Adventure worldX/worldY 与 VT 既有积分位置的比较；固定场景不代表所有速度、边界、随机状态或猎物类型均一致。
- 初次运行旧单元测试有 3 项失败：旧首战测试假设出场隐藏期也递减受击冷却，两项旧姿态测试显式断言原有未迁移位移。依据 `Alien.cpp` 更新顺序，分别改为严格验证隐藏期计时不变、十次实际更新后冷却归零、整数 Move 与浮点修正分离；保留原九次有效射击、击杀、奖励、动画和存档断言。新增独立 51 tick 数值轨迹测试，不以相同生产函数自我验证代替预期数值。
- 本轮完整累计审计通过，但不再保证与上一版固定种子通关轨迹相同。Tank 4-4 从首次通过变为第三次通过（前两次失败分别为 5350/411 tick），其他场景的时间、收益、宠物购买、怪物组合、分数等也变化。没有修改累计审计种子、玩家策略、重试上限或通关断言。此处明确保留原版依据支持的物理变化，而非为保持旧模拟结果退回旧积分。需要玩家实测难度和平衡。
- 当前环境未运行原版可执行程序、真实浏览器 GPU/音频、平台安装包及远程 CI；未向 GitHub 推送。

## 验证记录

- WinFish 441/441 通过（新增 8 项）；PopLib 44/44 通过。
- 新增用例：前两 tick 固定坐标与关键相位、51 tick 三类普通怪物数值轨迹、边界前裁剪及负坐标向零截断、出场隐藏/横移、移动前严格碰撞和大型鱼阈值、Ultra 追踪偏移、浮点激光边界、存档图连续恢复与非法字段检查。
- 单文件 HTML 成功构建（102 个内嵌模块，865 Key × 3 语言，保留 WASM 及许可证）。
- 原版资源 326/326；完整累计审计退出码 0；连续恢复探针 1299 次全部通过（上一版 1277）。既有真实图集绘制检查统计全部一致。本轮未新增实际 GPU 检查。
- 变化的累计字段共 24 项：`adventureRecordResult, backupResult, bonus, bonus2, bonus3, bossResult, challengePurchase, challengeResults, level2Ticks, level3Ticks, level4, level5, pearls, postgameResult, retries, runProbes, tank2Results, tank3Results, tank4FinalResults, tank4FinalRetries, tank4Results, thirdBattles, trialResults, virtualResult`。完整结果见 `verification/v0.25.15-resource-audit.json`；逐字段原值和新值见 `verification/v0.25.15-cumulative-delta.json`；固定运动轨迹见 `verification/v0.25.15-motion-comparison.json`。
- 例如 Tank 1-2 用时 6557 → 7155 tick，Tank 1-3 用时 12767 → 11206 tick。VT 测试收益仍为 60 贝壳；继承自前置关卡的初始余额从 28249 变为 29216，最终余额从 8284 变为 9251。实际 VT 养护脚本的其他计数保持一致；备份字节数随累计档案变化。

## 下一阶段

优先把剩余 VT 普通怪物的双坐标积分统一到同一模块并补充边界/存档对照，再处理 Gus 的食物竞争和碰撞、Psychosquid 治疗状态机、Ulysees 步态以及完整游荡随机流。同步加强多种子、普通操作通关测试与实机对拍，避免把单一固定玩家的通过误当作所有原版行为已被复刻。
