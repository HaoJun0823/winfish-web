# WinFish Web v0.25.14 — 普通怪物动画迁移与剩余导弹生命周期

## 基线与范围

- WinFish Web `f413e20b01c65982b0d1cd3df27c2becd2cc63dc`（v0.25.13），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 重新解压用户提供的 WinFish C++ 参考源码及上一版完整 Git 仓库。原版资源使用用户的资源 ZIP。保持 Classic First，不引入 Overhaul 玩法、商业资产或新的客户端发行依赖。

## 源码依据与本轮修改

| 编号 | 原版依据 | 实现 |
| --- | --- | --- |
| CM-17 | `Alien.cpp::UpdateAnimations` | 抽取 `advanceAlienPose`，输入物种、原始横向速度、转身/游泳/帧/朝向状态及特殊动画计时，输出原版位移倍率。公共姿态更新不读取随机源，不修改位置、血量、目标或任何 Board 状态。VT 的 `advanceAlienAnimation` 继续应用原版高速位移修正；Adventure 的位移适配不变。 |
| CM-18 | `Alien.cpp::UpdateAnimations` 的普通转身、高速游泳及特殊动画分支 | Adventure/Challenge/Time Trial 的 Sylv、Balrog、Gus、Psychosquid、Destructor 使用公共姿态逻辑，普通转身 10 tick；高速游泳使用 .75/1.75/1.5 的对应原版帧节拍，但 Adventure 目前不应用倍率位移。Psychosquid 和 Destructor 特殊动画结束时重置游泳相位。Ulysees 的帧直接参与步态物理，暂不迁移；Cyrax、MiniSylv、Bilaterus 保留独立实现。 |
| CM-19 | `Alien.cpp::Sync` 的游泳/转身计时；Web `RunSnapshot.ts` | 四类实体标签（Sylv 含 Balrog、Gus、Psychosquid、Destructor）新增可选 swim 相位。新实例从 0 开始；旧记录无 swim 时从已有年龄与转身信息初始化。恢复检查相位范围及 10 tick 转身范围；旧记录不强制使用新增字段。 |
| CM-20 | `Alien.cpp::Remove`、`Missle.cpp::Update` / `Remove`、`Board.cpp::Unk12` | VT 最后一只怪物被击败或超时离开时，仍保留其已发射且锁定临时鱼的导弹/能量球。抽取 `tickVirtualProjectiles` 独立更新；反射能量球没有当前怪物时继续移动并出界移除，不读取已删除对象。保留正常击杀奖励、逃离计数及目标保护。 |
| CM-21 | `Board.cpp::Update` 的三种敌对列表空置条件 | VT 下一次入侵倒计时仅在怪物与敌对弹体均消失后推进。已有导弹在关闭吸引器后仍更新，不启动新入侵。支持保存仅剩弹体的有效战斗状态。仍保留原 Web 3000 tick 波次间隔。 |
| CM-22 | `Board.cpp::Unk12`、`FishTypePet.cpp::StanleyFunction` / Wadsworth 分支 | 新增共同 VT 战斗威胁判定。无怪物时仍可激光摧毁导弹，拾取贝壳时触发相同射击路径，Stanley 继续拦截，Wadsworth 沿用原有威胁保护。战斗音乐与防御提示维持到剩余导弹移除；不显示下一轮入侵预告覆盖现有目标准星。 |
| CM-23 | 既有运动对照工具 | 增加动画帧/转身不一致 tick 的记录。相同固定 40 tick 输入下 Sylv 与 Psychosquid 的动画不一致次数均为 0；位置最大差异仍分别为 26.540105 与 0 像素。记录见 verification/v0.25.14-motion-comparison.json。 |

## 兼容性及明确取舍

- 存档版本仍为 1。旧档可读取，旧客户端不保证能读取新字段或仅剩导弹的战斗记录。旧动画相位未保存，按年龄及旧转身计时近似迁移。实际新增相位通过 captureRun/restoreRun 严格验证。
- 本轮不是完整 Adventure 怪物运动状态机迁移。仍保留旧位移边界、目标选择、碰撞顺序、随机流、Psychosquid 击退及低血量速度适配。高速动画与 Adventure 位移暂未完全耦合；Ulysees 的步态/发射、Bilaterus 的骨节、Boss 及 MiniSylv 暂不改动。
- 原版对象的完整导弹指针关系未全部移植。VT 仍为单怪物/单普通 Stanley 球、有限弹体列表的 Web 模型；导弹延迟、反射碰撞、600 tick 上限、既有位置范围及旧无 ID 弹体的首次绑定规则保持。未统一原版全部战斗末尾 36 tick 投食延迟、鱼类鼠标可见性和混合对象更新顺序。
- 原版 AliensInTank 与 Board::Unk12 的判定不同；本轮没有把所有只依赖怪物存在的饥饿、产出、宠物姿态和食物需求规则粗略替换为导弹威胁条件。后续需要逐项确认。
- 观察模式明确清除普通 Stanley 球及既有怪物/导弹；原版资源包仍由用户提供。
- 运动对照是两套 Web 实现的可控场景，不是原版可执行程序对拍。没有进行真实 GPU、音频、安装包及远程 CI 验收，也没有远程推送。

## 自动化验证

- WinFish 433/433 通过，新增 12 项：纯姿态更新及倍率、普通转身、相同速度下动画对照、特殊状态重置、可选存档及旧档迁移、剩余导弹/能量球、超时、激光、临时猎物与永久鱼保护、关闭吸引器后恢复、Stanley/Wadsworth 及重复目标校验。
- PopLib 44/44 通过，框架未修改。
- 单文件 HTML 构建成功（102 个内嵌模块）；三语言各 865 个键。保留 libopenmpt WASM 和原有许可证。
- 原版实际资源定义 326/326 加载；新增普通怪物迁移动画 4 项和仅剩弹体绘制 2 项探针均通过，检查真实图集源矩形及 Draw 无存档副作用。
- 完整累计回归结果附在文末。

## 后续

建议以 Sylv 的 26.54px 位移差异作为下一阶段的可复现起点，先分离世界坐标与原版浮点积分/显示坐标，再逐步引入完整碰撞、速度和随机状态，验证通关后再迁移 Psychosquid、Ulysees、鱼类积分及双头骨节。优先安排真实原版与 Web 的实机对拍。不要以动画一致或测试数量替代物理一致结论。

## 最终累计回归

完整审计退出码 0，存档恢复探针 1277 次通过；原版资源加载 326/326；新增怪物动画及剩余弹体绘制检查 6 次通过。与 v0.25.13 共用审计字段相比，变化字段：`visualFeedback`。虚拟鱼缸累计收益 60 贝壳，最终余额 8284。完整记录见 `verification/v0.25.14-resource-audit.json`。
