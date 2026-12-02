# WinFish Web v0.25.12 — 跨模式战斗规则与 Blip 提示

## 基线与范围

- WinFish Web `6542e551e5a43b440023aa4e7e8cc7ce01d006f2`（v0.25.11），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 使用用户提供的 WinFish C++ 源码与原版游戏资源。逐步抽取跨模式共用的纯计算与绘制函数；不重写关卡、游戏经济、客户端发行工作流或原版资源分发规则。

## 本轮修改及原版依据

| 编号 | 原版依据 | 实现 |
| --- | --- | --- |
| CM-01 | `Alien.cpp::Shot`、`BilaterusHead.cpp::TakeHit`、`Board.cpp` 武器等级 | 公共 `alienLaserDamage`：普通怪物 3× 武器等级，地面怪物及双头怪 2× 等级+2，Gus 在普通战斗免疫激光，治疗 Psychosquid 普通战斗增加 3× 等级 HP、Boss 战治疗射击不加血。各适配器保留武器等级与特殊模式入口。 |
| CM-02 | `Alien.cpp::Shot`、`ChaseBehavior` | 抽取 `applyAlienHitImpulse`、`chaseAlien` 供现有 Adventure 实体及 VT 普通怪物使用。地面怪物发射时抑制横向击退，普通怪物使用原版命中区域。冒险 Psychosquid 保留旧击退和治疗速度适配，详见下文。 |
| CM-03 | `Missle.cpp::ChaseTarget` | Adventure 的大型 Ultra 目标使用已有公共大型目标追踪阈值；继续使用各模式自己的目标对象、保护及碰撞生命周期。 |
| CM-04 | `GameObject.cpp::IsHungryBlipPointer` 与各鱼种 Draw 函数 | 公共饥饿提示规则，只有 Grubber 使用 900 阈值，Penta 等其余鱼种使用 500；按精灵位置使用原版偏移。VT 临时鱼也可获得提示；永久鱼保留每日喂食次数与始终显示饥饿的条件。隐藏/已被鲸鱼收纳的鱼不绘制提示。 |
| CM-05 | `GameObject.cpp::DrawCrosshair`、`Missle.cpp::Shot` / `Remove` | 锁定准星使用原版五帧加色图集，独立于 Blip；80 与 160 像素鱼的准星均居中。反射能量球在原版仍拥有目标指针，准星保持到该球移除。Web 使用对应弹体年龄推进四 tick 一帧的动画。 |
| CM-06 | `Board.cpp::DrawOverlay` 的 225 tick 条件、`DetermineAlienSpawnCoordsVT` | 非 Boss 的冒险、挑战及计时模式带 Blip 时显示预定入侵位置；双怪物第二准星相位偏移 2。SONAR 在更新计时跨过 225 时播放一次，不从 Draw 触发，也不通过 Draw 改写出生坐标。 |
| CM-07 | `FishTypePet.cpp::Update`、`Board.cpp::MakeAndUnlockMenuButton` | Blip 只补齐当前关卡存在且尚未解锁的商店项，确有新项时才播放 SONAR；保留 Presto 已有延迟与单次解锁标记，Boss 模式不触发菜单揭示。 |
| CM-08 | `Alien.cpp::DrawAlien`、`BilaterusHead.cpp::DrawHead` | 公共精灵绘制和血条绘制：生成前六 tick 隐藏、中心缩放、出场完成后显示血条、普通受击白色加色叠层、Gus 吞食行、治疗 Psychosquid 免白闪、Destructor 发射闪光、MiniSylv 不白闪。原有 Boss 始终显示血条条件保留。 |
| CM-09 | `Fish.cpp::Draw` 的 Wadsworth 收纳 | Adventure 绘制取当前激活的鲸鱼（包括 Presto 变形），避免只取实体 Wadsworth 时的空引用；永久鱼/临时鱼已进入鲸鱼时隐藏其提示。 |

## 取舍与尚未迁移的行为

- 没有新增存档字段，也没有改变现有 checkpoint 版本。使用已有的入侵坐标、弹体年龄、鱼类状态、Blip 标记及原有随机源。
- 原版有每个目标的独立 CrosshairAnimationTimer，其计数可跨多次锁定；当前使用弹体 age 作为锁定动画相位近似，因此重新锁定时可能从不同相位开始，未声明逐帧一致。
- 原版 Board::DrawOverlay 中直接赋值 mCrosshair1Y=280，部分双怪物也直接改第二坐标，可能影响实际生成位置。本轮不把 gameplay 修改放进 renderer：预告使用现有实际出生坐标，地面怪物以 y=280 为准，其他怪物保留原有保存的 y。挑战模式额外随机波次不预告尚未抽取的坐标。
- VT 原版 Blip 入侵预告分支被排除；保留已有 Web 怪物吸引器无 Blip 也显示预警的产品特性，仅修正居中与加色绘制。该行为不是原版一致性结论。
- 尝试把虚拟鱼缸原版 Psychosquid 专门击退系数迁入 Adventure 后，既有 Tank 4-3 seed 2026 正常操作通关测试在 tick 13778 Game over。分别恢复旧速度除数、旧击退进行定位：仅恢复低血量速度仍失败，恢复旧击退则通过。最终保留 Adventure 两项旧适配；VT 使用 v0.25.11 的原版 3.5/4 系数及首次低血量保持旧除数规则。原测试的种子、操作策略与通过断言未修改。此结果不是原版平衡错误证据，表明现有简化 Adventure 积分与原版完整状态机不可直接混用。
- Adventure 普通怪物仍保有自己的积分、转身计时、出生阶段、寻敌顺序等；本轮共享纯规则与绘制不是全面状态机统一。后续应结合原版实际操作轨迹迁移，不能仅以通过自动玩家测试作为原版逐帧一致的证明。
- 没有实际浏览器 GPU、原版程序对拍、音频试听、客户端安装包构建、远程推送或远程 CI。

## 验证

- WinFish 408/408 通过，本轮新增 11 项；PopLib 44/44 通过。
- 新增测试包含武器等级与模式例外、保留的 Psychosquid 差异、击退区域、各鱼种饥饿阈值与坐标、加色准星、组合预告、三种模式预告与 SONAR 计时、真实存档恢复、菜单解锁条件、血条与怪物出场绘制。
- 新增原版图集探针：11 项提示（无 Blip 锁定、反射球、Presto、隐藏鱼、双预告、三种模式、Draw 无存档副作用），5 项 Adventure 怪物绘制。原版资源定义 326/326 加载成功。
- 单文件 HTML 成功构建，100 个内嵌模块；三种语言各 865 键；保留 WASM 及许可证。
- 累计玩法和存档恢复审计结果见文末。

## 后续建议

保留 Classic First，下一轮优先对照 `Alien.cpp` 的 Adventure 完整积分顺序与独立随机流，先建立可控的双版本行为对照测试，再迁移 Psychosquid 等真正会影响通关的运动物理。继续复查 Stanley/Wadsworth/Presto 跨模式技能生命周期，并推动真实原版与 Web 客户端的截图、录屏及音频验收。

## 最终累计回归

退出码 0，运行存档恢复探针 1277 次通过；原版资源加载 326/326。新增提示及共用怪物绘制检查 16 次通过。与 v0.25.11 共用审计字段相比，变化字段：`visualFeedback`。虚拟鱼缸累计收益 60 贝壳，最终余额 8284。完整记录见 `verification/v0.25.12-resource-audit.json`。
