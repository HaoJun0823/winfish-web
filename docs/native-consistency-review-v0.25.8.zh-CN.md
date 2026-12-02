# WinFish Web v0.25.8 — 鱼类运动、寻食与宠物产出周期

## 基线

- WinFish Web `91ff920f4577b93132385ac38d4f58f22ff91e59`（v0.25.7），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 依据用户提供的 WinFish C++ 参考源码和原版游戏资源；不修改冒险模式实体类、框架、每日商店价格、客户端 CI 或商业资源分发政策。

## 本轮修改

| 编号 | 原版依据 | 修改 |
| --- | --- | --- |
| VT-M01 | `Fish.cpp::Update`，`Penta.cpp::Update`，`Grubber.cpp::Update` | 记录各鱼的运动状态和两个独立计时；每 21 tick 尝试随机切换状态，普通游泳采用原版古比鱼的悬停、左右、下潜、巡游子集，底部鱼使用独立的水平速度目标表。永久鱼与临时鱼共用运动辅助模块。 |
| VT-M02 | `Fish.cpp::HungryBehavior`、`Oscar.cpp`、`Ultra.cpp`、`Breeder.cpp`、`Gekko.cpp` 等 | 共享此前移植的加速度公式；普通游鱼每三 tick、Penta/Grubber 每五 tick 更新寻食速度。Breeder、Oscar、Ultra 按各自口部高度修正寻食位置。Gekko、BiFish、BallFish、SylvesterFish 采用其寻食分支的近似公共轴向加速度。 |
| VT-M03 | 各鱼种 `CollideWithFood` 与 `Gekko.cpp::FoodCollided`；`GameObject.cpp::CarnivorousExoticFoodCollision` | 改为鱼种特定矩形吞食/准备范围，严格边界；中心坐标从原版左上角坐标和图集大小换算。原版领养鱼仍不成为食物。特殊饵料使用受限的两侧范围，避免原版参考代码中缺少下界的判定造成远距离吞食。 |
| VT-M04 | `Penta.cpp::Update` / `HungryBehavior`；`Grubber.cpp::Update` / `HungryBehavior` | Starcatcher 沿底部追逐星星，地面为 y=359；Guppycruncher 地面 y=355，接近头顶饵鱼才起跳，并受重力回落。保留现有三份食物产出一次贝壳、护理和产物价值规则。 |
| VT-M05 | `OtherTypePet.cpp::CollideWithObject` | Rhubarb 的上弹冲量在正常游泳状态更新之后恢复，以 0.9 系数衰减，持续最多 50 tick，不被悬停速度立即覆盖；永久鱼和临时鱼都可记录该状态。 |
| VT-M06 | `FishTypePet.cpp` 构造器、`DropCoin`、`DrawShrapnel` | Vert/Shrapnel/Nostradamus 周期由固定值改为每个实例 1080–1279 tick 随机选取一次。重用同一实例不重新随机；重新选择、Presto 变身建立新周期。Walter 的加速读取对应周期减五 tick；Shrapnel 发光使用实际周期，绘制不消耗随机数。 |
| VT-M07 | `Fish.cpp::CanEatFood`，Wadsworth 保护路径 | 虚拟临时古比鱼饥饿时也能吃 snot，不再误用冒险模式 hunger<108 限制。永久小古比鱼避难时先推进现有动画/技能计时，避免计时一直卡住；保护延续到尚有敌方弹体的情形。 |

## 兼容与明确取舍

- 永久鱼及临时鱼运动记录新增可选 motion；新增 state、change、steer、right 及可选 lift。旧档无此字段仍可读，首次运动时初始化。宠物 runtime 新增可选 outputInterval，旧宠物首次使用时抽取周期而不重置正在进行的计数，因此升级后的第一次掉落时机可能变化。
- 不修改现有 version 1 存档结构版本号；新状态有严格类型/范围检查，实际备份导入及连续更新测试通过。旧客户端不能保证保留新增字段。
- 原版速度使用各物种不同的除数；本轮保留 Web 存档中每 tick 位移的速度单位，使用近似的 2:1 转换。底部重力和起跳幅度适配 Web 速度范围。不能称为完全精确逐 tick 运动移植。
- 普通游鱼共享古比鱼运动状态子集，BiFish/BallFish/SylvesterFish 的独立巡游和冲刺状态、部分原版速度修正/随机序列未完整复刻。
- 原版 `GameObject::ExoticFoodCollision` 的食物碰撞参考代码存在缺失下界的比较，未将其造成的异常远程吞食行为移植；保留 Web 底部普通食物的可达范围补偿，避免此前已修正的底部鱼食问题重现。
- 与此前版本相比，随机调用顺序、鱼类轨迹和进食时机预期改变。没有宣称原版的同一随机种子可生成相同逐帧轨迹。
- 未进行原版可执行程序逐帧对拍、真实浏览器 GPU/音频及平台安装包构建。未执行远程 CI 或推送。

## 验证

- WinFish 358/358 单元测试通过（新增 10 项）。测试包括不同鱼种碰撞边界、三/五 tick 寻食节拍、底部重力、Penta 吃星、Grubber 起跳、永久鱼所有权保护、Rhubarb 冲量、随机周期范围/复用/Presto 变形、真实备份恢复和非法状态拒绝。
- PopLib 44/44 通过，框架未修改。
- 原版资源定义 326/326 加载，既有遮罩/帮助/宠物/鱼类/战斗绘制检查通过。
- 单文件 HTML 构建成功；三语言各 856 键，保留 WASM 音乐解码、许可证及既有 CI。

## 后续建议

优先完成虚拟鱼缸独立显示增氧器、关闭贝壳掉落的原版设置，继续核对各专门鱼种独立运动状态（尤其 Ball Fish、Sylvester Fish），并检查原版宠物剩余动画及死亡/消失状态。后续应以可执行程序对拍和真实 WebGL/Canvas 画面为验收重点，而不是把当前源码近似视为已完全一致。

## 最终累计回归

退出码 0，运行存档恢复探针 1277 次通过；原版资源加载 326/326。与 v0.25.7 共用审计字段相比，变化字段：`virtualResult`。旧版虚拟鱼缸累计收益 60 贝壳，本版 60 贝壳；最终余额 8284。运动与喂食时机及随机产出周期变化属于本轮修改范围。完整记录见 `verification/v0.25.8-resource-audit.json`。
