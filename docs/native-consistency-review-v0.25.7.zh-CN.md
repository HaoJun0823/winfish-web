# WinFish Web v0.25.7 — 虚拟鱼缸宠物战斗与保护状态

## 基线与范围

- WinFish Web `b4172823e911ec063889a686a580763114fb936c`（v0.25.6），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 对照用户提供的 WinFish C++ 源码和原版资源，修复虚拟鱼缸的宠物接触、追击、保护及技能计时。未修改冒险模式实体类、每日商店、原有客户端发布配置和框架。
- 保留旧档案的版本号及既有字段，新增可选状态；不打包原版商业资源。

## 修改与依据

| 编号 | 原版依据 | 修改 |
| --- | --- | --- |
| VT-P01 | `FishTypePet.cpp::HungryBehavior` / `CollideWithFood` / `DamageAlien`；`OtherTypePet.cpp::ChaseEntity` / `CollideWithObject` | Itchy、Gash 与 Rufus 根据怪物位置追击，采用五 tick 加速度更新、各自速度上限与碰撞矩形，不再每 20 tick 远程扣血。伤害按怪物种类分别计算；Gus 允许宠物的低额接触伤害。治疗中的 Psychosquid 不受伤；Bilaterus 只伤主动头。宠物接触伤害不冒充玩家激光闪白状态。 |
| VT-P02 | `FishTypePet.cpp::Hungry` / `WadsworthTimerResetCheck` / `DrawWadsworth`；`Fish.cpp::Update` / `Draw` / `WadsworthActive`；`Alien.cpp` / `BilaterusHead.cpp` / `BilaterusBone.cpp` / `Missle.cpp` | Wadsworth 在有威胁时激活保护，古比鱼按原版 5/4 远距离、3 近距离的位移逐步靠近，进入 8 像素范围才隐藏鱼及其影子。保护不依赖是否已隐藏。只保护小/中永久古比鱼及临时古比鱼，不保护其他临时鱼；撤下宠物、Presto 变形或威胁消失后释放。保留 120/100/30 tick 开闭嘴计时与图集。 |
| VT-P03 | `FishTypePet.cpp::HungryBehavior` 的 Gumbo 分支；`Fish.cpp::Update` | Gumbo 根据怪物中心和原版 290/330、260/300 分界向反方向加速；非追食古比鱼向实际 Gumbo 位置靠近。保留饥饿追食优先级。 |
| VT-P04 | `OtherTypePet.cpp::GetEntityToChase` / `CollideWithObject` / 动画更新与绘制 | Rhubarb 追逐底部的符合条件鱼种，横向接近才开始 20 tick 夹击动作，在 10 tick 播声、5 tick 施加上弹速度；支持普通和临时鱼，不再定时全缸弹鱼。速度采用适配 Web 存档速度范围的 -5/-6，而非直接复制 C++ 的 -20/-30。 |
| VT-P05 | `FishTypePet.cpp::StanleyFunction` / `DropCoin` / `DrawStanley`；`Missle.cpp::Update` / `DrawHelper` / `CheckCollision` | Stanley 优先选择高优先级能量球和接近各自目标的导弹；记录拦截起点、飞行时长、帧和球种，抵达才移除导弹。采用 30/60/90 tick 冷却，保留一个已锁定怪物的主动球攻击；球体实际接触怪物后扣 15 点。恢复原版 BALLS 图集与展开/发射动作。 |
| VT-P06 | `OtherTypePet.cpp`、`FishTypePet.cpp` 的 Rufus、Rhubarb、Gash、Stanley 绘制 | 恢复停驻、夹击、咬合及发射图集行；Angie 的尸体接触范围区分普通鱼 30 和 Ultra 60 像素。Presto 变为 Gash 首次计时设 1520。 |

## 兼容与剩余差异

- `VirtualPetRuntime` 新增可选追击速度、更新节拍、技能冷却、姿态与保护计时；`VirtualCombatData` 增加可选 Stanley 主动球，导弹可携带拦截记录。旧档无需新增字段也能加载；新状态验证范围、类型、生命周期及图集变体。旧客户端不能保证保留新字段。
- 追击速度的原始轴向加速度和接触范围来自 C++，积分仍采用现有 Web 边界及缩放；未移植全部原版随机游泳、加速器和休息状态。Rhubarb 上弹使用 Web 安全范围，不是完整的 50 tick 原版抛射运动。Gumbo 的追随使用共享 Web 古比鱼追食加速度函数，并非每条原版轴向细分分支。
- Stanley 拦截的球采用线性插值，不复刻原版投影/曲线的全部细节；主动球命中即消失，没有移植命中后弹跳重力动画。仍保持单个怪物的 Web encounter 结构；不是完整的 C++ 多怪物指针图。以原版 15 点普通球为准，不新增不明特殊球种。
- 其他宠物如 Vert/Shrapnel/Nostradamus 的随机产出周期、Meryl/Angie/Nimbus 的全状态、Presto 变形光效和原版剩余鱼类精确运动仍需后续核对。
- 未进行原版可执行程序逐帧对拍、真实浏览器 GPU/音频及各平台安装包构建。没有远程推送或执行远程 CI。

## 验证

- WinFish 348/348 测试通过（新增 12 项）。原两项测试要求 Wadsworth 瞬移和 Stanley 即时删除导弹，已改为检查保护过程中移动、拦截飞行及最终结果。
- 新测试包含伤害表、非接触不伤害、追击、保护类型、Presto 变形、Gumbo 实际追随、Stanley 选取/拦截/主动球、Rhubarb 计时、无效记录拒绝，以及活动拦截状态的真实档案导出导入及连续更新一致性。
- PopLib 44/44 通过，源码未改。
- 原版资源 326/326 加载，13 项新增宠物姿态及球体实际图集绘制探针已通过。完整累计回归见下方记录。
- 单文件 HTML 构建成功，三语言各 856 键，保留 WASM 及原有许可证。

## 最终累计回归

退出码 0，运行存档恢复探针 1277 次通过；原版资源加载 326/326。与 v0.25.6 共用审计字段相比，变化字段：`visualFeedback`。虚拟鱼缸累计测试收益 60 贝壳，最终余额 8284。完整记录见 `verification/v0.25.7-resource-audit.json`。
