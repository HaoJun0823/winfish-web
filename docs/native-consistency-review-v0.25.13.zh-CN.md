# WinFish Web v0.25.13 — Stanley 共用物理、Wadsworth 保护与运动对照

## 基线和范围

- WinFish Web `2eb50c2a29573b65f868326b5dda13f473e15465`（v0.25.12），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 对照用户提供的 WinFish C++ 源码、游戏资源，统一 Adventure/Time Trial/Challenge 与 Virtual Tank 中可共用的宠物物理及保护规则。框架、发行工作流、价格、资源分发政策不变。

## 原版依据与本轮实现

| 编号 | 源码依据 | 实现 |
| --- | --- | --- |
| CM-10 | `Missle.cpp::ChaseTarget`、`CheckCollision`、`Update`、`UpdateAnimations` | 新增 `StanleyMotion.ts`，共享球体追踪、按目标尺寸选择阈值、15 HP 单次伤害、速度反转、重力 .2、速度除数 .4/1.5、滚动帧。Adventure 保留原存档左上角坐标，进入公共物理时转为球心坐标。 |
| CM-11 | `Missle.cpp::CheckCollision`、`Remove` | 命中后释放怪物引用；反弹独立于怪物存亡，不再在最后怪物死亡时消失或把已删除实体留在新存档图中。主动头击败仍交给各模式的 Bilaterus 结算。 |
| CM-12 | `FishTypePet.cpp::StanleyFunction`、`Missle.cpp::DrawHelper` | 共用反射能量球 > 普通能量球 > 经典导弹的优先顺序，同类按弹体与受威胁目标距离选择。持续时间采用距离 /16 的有限计时；拦截动画复用已有前向投影，命中只移除对应弹体。 |
| CM-13 | `FishTypePet.cpp::Update` 的 Stanley 分支 | Adventure 发射成功后保留 50 tick 冷却，剩余导弹在没有怪物时仍可拦截；原有随机冷却 30/60/90 保留。直接球体发射位置恢复至宠物左右边缘及其 y 坐标。 |
| CM-14 | `Fish.cpp::Update` / `WadsworthActive` | 共享小/中型古比鱼保护判定；VT 显式位置修正恢复原版距离大于 50 时 x/y 分别 5/4，接近时 3，±5 内不执行显式纠正，±8 判定已经到达保护者。Adventure 暂留上一版位置修正适配。 |
| CM-15 | `FishTypePet.cpp::Hungry` / `WadsworthTimerResetCheck` / `WadsworthFishesCheck` | Challenge 已经过两次入侵、仅剩小/中古比鱼时释放保护。单个保护者且尚有小鱼在两个轴上均超出 10 时才续接收纳动画。真实 Wadsworth 与 Presto 形态共存时以当前适配器的最后激活项为目标。 |
| CM-16 | v0.25.11 普通怪物状态、v0.25.12 共享击退 | 新增 `tools/compare-alien-motion.mjs` 固定输入对照工具，记录 Sylv 和 Psychosquid 的 40 tick 两种 Web 运动轨迹以及低血量射击后的状态差异。仅用于诊断，不切换现有 Adventure 积分。 |

## 存档、范围及明确取舍

- 原 checkpoint 版本不变。Adventure 的 Stanley 记录增加可选 vx/vy、spin、bounced、duration；旧球体在首次更新时初始化速度，旧拦截以当时保存的位置重新计算剩余飞行时间。反弹球允许不再拥有目标引用；无目标的普通追踪球仍非法。旧版客户端不保证能读取新字段或目标已解除的新记录。
- 公共球体规则复用此前经过验证的 VT 物理（目标对应尺寸、同 tick 反弹积分、600 tick 防悬挂上限、Web 有界出界判定）。不是把原版 C++ 全部指针图与更新顺序直接移植；混合 Bilaterus 波次中原版对球体追踪半宽的全局判定、无目标球体的额外运动分支，以及原版可能不可达的高伤害变体暂未复刻。VT 保留单槽球体实现；Adventure 的反弹球不再占据目标锁定，但仍可能产生多个飞行记录。
- 拦截时长限定 1–60 tick；保留已有独立视觉球种随机选择和模式内事件顺序。原版距离投影参考源码本身有不确定的计算注释，现有前向投影为有限向量适配。Adventure 拦截通过记录关联现有导弹，VT 在导弹上保存拦截字段；并未统一各模式的全部导弹实体生命周期。Stanley 的空闲发射计数仍维持 Web 现有行为。
- Wadsworth 的大/小距离显式移动量一致，VT 恢复 ±5 死区；Adventure 暂留旧 approach 的趋近终点行为及额外速度积分/购买入场等原有状态。原版 global 保护计数和混合宠物列表的顺序以当前 Web 有序保护者列表近似。Boss 战保护威胁入口保留现有规则，未移植所有原版计数、出入嘴部气泡及音效。
- 对照工具使用相同固定坐标、速度、静止目标，不代表真实玩家操作或原版可执行程序。Sylv 最大位置差 26.540105px，Psychosquid 普通移动场景为 0px；低血量射击后两边 HP 均为 91，但 Adventure 击退 (1.25, 1.25) 和速度除数 2，与 VT (1.75, 1.75) 和 .5 不同。完整原始轨迹保存在 `verification/v0.25.13-motion-comparison.json`。尚未进行完整普通怪物状态机迁移，仍遵循上一轮通关回归约束。
- 未执行原版程序对拍、真实浏览器 GPU/音频验收、各平台安装包构建、远程推送或远程 CI。

## 累计审计中的回归定位

首次完整审计的原版资源和所有图集探针通过，但 Tank 4-3 从一次尝试变为三次尝试，随后 Bonus Adventure 1-1 的既有固定操作场景在 `tools/check-game-resources.mjs` 第 1044 行触发 Game over。固定脚本贯穿多个关卡且共享随机流，不能直接证明后期关卡自身存在缺陷。为避免不完整的鱼类积分迁移造成该回归，恢复 Adventure 原有的趋近终点修正；保留 VT 原版 ±5 死区、共同保护规则、Challenge 防拖延条件、双保护者与 Stanley 改动。未修改测试种子、通关策略或原有断言。恢复后 421 项游戏单测再次通过，重新运行完整审计。

## 自动化验证

- WinFish 421/421 单元测试通过（新增 13 项）；PopLib 44/44 通过。
- 新增测试覆盖相同物理在两套坐标适配器的轨迹、反弹与单次伤害、最终击杀后无目标球体存档、旧档迁移、定时拦截/恢复、选择优先级、剩余导弹拦截、非法字段、保护死区、续接条件、Challenge 特例及 Presto 双保护者、运动诊断确定性。
- 单文件 HTML 成功构建（102 个内嵌模块）；三种语言各 865 键；保留 WASM 解码与许可证。实际原版图集 326/326 加载，新增 6 项三模式飞行/拦截绘制探针通过；Draw 不修改存档图。
- 累计审计结果见文末。

## 后续

先完善 Adventure 普通怪物迁移的可控速度/碰撞/随机对照场景，再迁移影响玩法的状态机；继续核对 Pet 与 Presto 状态切换及共用特效。优先安排真实原版与 Web 客户端的实际对拍，不以纯模型测试代替实机验收。Classic First 不变。

## 最终累计回归

恢复 Adventure 旧位置修正后，第二次完整审计退出码 0，运行存档恢复探针 1277 次通过；原版资源加载 326/326；新增 Stanley 跨模式绘制检查 6 次通过。与 v0.25.12 共用审计字段相比，变化字段：`visualFeedback`。虚拟鱼缸累计收益 60 贝壳，最终余额 8284。完整记录见 `verification/v0.25.13-resource-audit.json`。
