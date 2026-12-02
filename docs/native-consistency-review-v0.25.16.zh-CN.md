# WinFish Web v0.25.16 — 虚拟鱼缸双坐标与 Gus 寻食

## 基线与范围

- WinFish Web `a743ae49759684bc4776b04e0065b7a7b9afa996`（v0.25.15），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 重新读取用户提供的 WinFish C++ 参考源码及原版游戏资源。重点迁移 Virtual Tank 六类普通怪物的积分、寻敌坐标与 Gus 食物选择。保留现有 Adventure 的弱/强 Sylv 与 Balrog 积分；未改造 Adventure 其他怪物类、框架、游戏经济、资产分发、语言键或 CI。

## 原版依据与本轮实现

| 编号 | 原版依据 | 实现 |
| --- | --- | --- |
| CM-30 | `Alien.cpp::Update`、`UpdateAnimations`、`Sync` | VT 的 Sylv、Balrog、Gus、Destructor、Ulysees、Psychosquid 接入上一版 `integrateSwimmerPosition`、`correctSwimmerPosition`。先裁剪浮点位置，再积分，再公布向零截断整数显示位置，最后把高速游泳修正留在浮点位置供下一 tick 使用。移除原先 VT 同 tick 合并和二次裁剪。Bilaterus 独立头部/骨节模型不变。 |
| CM-31 | `Alien.cpp::Update` 的 VT 地面重力与生成位移 | 地面怪物根据浮点 y 决定是否回到 280，正常下沉每 tick 增加 speedMod × .4；当次积分可略微越过 280，下次重力更新修正。出场位移的方向于寻敌前确定。保留已有 Ulysees 步态、±12 原始速度保护范围及出生期隐藏判定。 |
| CM-32 | `Alien.cpp::FindNearestFood`、`ChaseBehavior` | 新增公共纯函数 `AlienTargets.ts`。目标中心按整数精灵左上角和半宽计算；VT 的食物/临时鱼存储为中心坐标，先转换为对应左上角。食物列表按原有顺序比较距离平方，选中食物后阈值减 2500；活鱼须严格小于当前阈值才替换，平局保留原候选。普通追踪点为目标左上角 +40；Gus 食物追踪点为 +20。 |
| CM-33 | `Alien.cpp::FindNearestFood` 797–863、`ChaseBehavior` 875–886 | 保留参考源码中 `mGusFoundFood` 在食物候选被鱼替换后没有清零的行为：当次追踪仍使用食物的 +20 偏移与向下 .3 加速度、3.0 向下速度阈值。该标志只用于本次搜索，不新增持久化字段。并不声称该异常已经在原版二进制中复现。 |
| CM-34 | `Alien.cpp::CheckCollision`、`OnFoodAte`、`Update` 末尾健康检查 | Gus 食物碰撞使用浮点中心和原版严格 -25/+65 边界；活鱼用整数显示位置，普通鱼 45×65、Ultra 70×85 的严格半径；保留最初 100 次有效更新禁止 Gus 追逐活鱼、已购买永久鱼与受鲸鱼保护临时鱼的筛选。允许同 tick 吃食物与一条活鱼；扣血、受击计时、运动、动画后统一处理 Gus 死亡，避免致死零食提前跳过活鱼碰撞。 |
| CM-35 | `Alien.cpp::Shot` 与 `Sync` | VT 普通激光检测与击退使用浮点坐标。新增可选 worldX/worldY 成对字段；旧档首次有效运动懒迁移。验证成对、有限、整数显示坐标、有界位置及最大 9px 的坐标差；不允许 Bilaterus 使用该状态。 |
| CM-36 | 既有 `tools/compare-alien-motion.mjs` | 对照工具现在记录双方浮点坐标。上一版固定 40 tick Sylv 显示差异 1.964591px、浮点差异 0；本版两者均为 0，姿态差异为 0。Psychosquid 的 Adventure 旧适配保留连续显示坐标；同一场景本版整数显示与连续坐标最大差异 1.414214px，浮点差异为 0。低血量治疗/击退仍保留之前记录的 Adventure 与 VT 差异。新增 Sylv/Balrog 各 80 tick 的两适配器逐 tick 断言。 |

## 兼容性、保留差异与验证边界

- 存档仍为 version 1。新版读取缺少 worldX/worldY 的旧存档，以原保存坐标开始积分；无法恢复旧版本未记录的原始浮点相位。旧客户端不保证能保留新增字段或接受新的有限越界位置。VT 旧档仍接受原有位置范围；新坐标对严格验证。世界坐标仍受 Web 原始速度上限保护，不保证原版所有异常或极端位置轨迹。
- Gus 寻食迁移仅用于 VT，Adventure `Gus.tickWithFood` 尚未迁移。VT 仍保留此前明确的食物集合：pellet、chicken、pizza、ice-cream，排除 snot、已拾取食物和星/幼虫类对象。参考 `CheckCollision` 对原版 Food 列表的碰撞分支并未再次排除 snot，本轮没有照搬该边缘行为，避免改变收藏贝壳与鱼类照料流程。原版食物保护使用独立 cant-eat timer，VT 仍用现有 age/entry/delay 表示。尚未恢复 RelaxMode 的特殊血量/伤害/随机流、原版指针集合遍历顺序或全部特殊食物对象生命周期。
- 仍有未统一的更新顺序：原版地面怪物在 Move 之前按已公布坐标发射导弹；当前 VT 保留之前在积分后发射的顺序与现有目标 ID、冷却和弹体模型。超时移除仍在 VT 更新前部检查；未将全部原版对象删除时机、碰撞回调、Battle 结束的投食延迟及鼠标可见性一并迁移。
- 虚拟鱼缸已使用同一普通怪物浮点积分函数，但各模式的全部运动状态机并未统一。Psychosquid 低血量击退/速度差异、Adventure Gus 与 Ulysees 的运动、普通怪物随机初始化与完整随机流、Bilaterus 双头骨节状态仍需逐项复查。
- 旧重力单测原先直接断言连续 y=200.4，现改为同时断言整数 y=200、浮点 worldY=200.4。这是对新增双坐标语义的更新，未放宽原有下沉幅度断言。
- 固定追逐测试和长运行 checkpoint 验证仅证明这些受控 Web 场景，不是原版程序逐帧一致的证据。没有运行真实原版可执行程序、浏览器 GPU/音频、Windows/Android/Linux/macOS 安装包或远程 CI，也没有推送远程仓库。

## 自动化验证

- WinFish 451/451 通过（新增 10 项）；PopLib 44/44，框架不变。
- 新测试覆盖 Sylv/Balrog 跨模式轨迹、六类普通怪物两坐标、地面越界与后续恢复、出场推移方向、距离偏置/平局/原版标志、Gus 浮点碰撞及双吞食致死、保护筛选、激光边界、真实备份导入及连续恢复/旧档迁移/非法字段拒绝。上一版六类怪物长时间模拟 checkpoint 测试仍通过。
- 单文件 HTML 构建成功（103 内嵌模块，865 键 × 3 语言，WASM/许可证保留）。
- 完整累计审计退出码 0，加载原版资源 326/326，存档恢复探针 1299 次通过；既有真实图集绘制检查统计与上一版一致。未新增 GPU 截图验证。
- 与 v0.25.15 的所有共有审计字段相同（变化字段 0）。累计脚本保持原种子、操作策略、重试限制与通关断言。VT 养护脚本收益 60 贝壳、最终余额 9251。此结论仅针对记录的累计场景；新增 Gus 和运动状态确实改变其他输入下的行为。
- 审计在更新版本文字之前启动，使用最终相同的玩法源码；其后重新完成新版本的全部单元测试及 HTML 构建。完整记录：`verification/v0.25.16-resource-audit.json`、`verification/v0.25.16-motion-comparison.json`、`verification/v0.25.16-native-consistency.json`。

## 后续

下一轮优先迁移 Adventure Gus 的食品与浮点积分，恢复地面怪物在 Move 前的发射顺序及 Ulysees 步态/冷却；再处理 Psychosquid 完整治疗积分、普通怪物空闲游荡与独立随机流。增加针对模式和种子的独立通关场景，安排原版和 Web 的实机对拍。继续 Classic First，不提前引入 Overhaul 玩法。
