# 原版特效、虚拟鱼缸与图层核对

原始审计在 v0.22.1 的工作分支完成。v0.25.0 已将两轮修复移入用户上传的 v0.24.0 CI 基线 `bf77c4b`，保留 v0.24.0 UI 与 PopLib v0.6.0 的修复。原版依据为用户提供的 WinFish C++ 源码。以下为已迁移的行为及尚存差异。

## 已实现
- `Alien.cpp::SpawnWarp` / `Bilaterus.cpp::SpawnWarp` / `Warp.cpp`：
  用原版 WARPHOLE / WARPGLOW 17 列图集，36 tick 生命周期，普通与双头怪采用对应偏移。
  普通、挑战附加波、最终 Boss、Boss 增援和虚拟鱼缸生成路径接入；MiniSylv 不生成传送门。
- `Alien.cpp::OnFoodAte` / `Oscar.cpp::OnFoodAte` / `Ultra.cpp::OnFoodAte` /
  `Grubber.cpp::OnFoodAte` / `Shot.cpp`：吞食用原版 CHOMP 5 列图集，
  2–4 个有透明度和短延迟的动画，鱼的位置使用正确的图集坐标。
  特效随机数独立于经济/玩法 RNG，不引入存档 schema 新字段。
  瞬时视觉事件不随关卡存档保存；重新加载会丢弃未播完的传送门或吞食特效。
  未声称覆盖所有原版 Shot 类型和所有特殊吞食行为。
- `Board.cpp::SpawnVirtualTankFood`、`SpawnGuppyAsFood`、`SpawnGuppyBought`、
  `SpawnOscarBought`、`SpawnUltraBought`：购买的临时饵鱼使用真实大小的普通鱼图集，
  有入水、40 tick 的不可吞食保护、游动、转向边界、饥饿、进食和饥饿死亡逻辑；
  仍不占永久库存、不会增加拥有鱼的数量，永久鱼不能被当作食物。
  使用简化的序列化游动状态（非原版 Fish 完整行为移植）；旧版本没有 prey 字段的饵鱼仍可读取，
  在首次更新时补充游动状态。存档验证会验证并清洗新增字段。
- `Food.cpp::Update`：普通食物下落到对应底部后 15 tick 淡出；
  以前永远追不到的底部目标增加与身体尺寸相符的进食范围。
  该碰撞范围是 Web 模型适配，不是逐条件复刻原版每种鱼的嘴部碰撞。
- `Board.cpp::SortGameObjects`：Niko 真身在鱼之前绘制，Presto 变身 Niko 仍属于普通宠物前层。
  参考原版顺序调整死亡鱼、传送门、底栖鱼、食品、主要鱼类、怪物、宠物、弹道、吞食特效与贝壳/金币。
  原版同类列表的稳定次序及部分叠加层仍未逐像素复刻。

## 继续核对所得的差异（不判定为原版 BUG）
| 编号 | 原版依据 | 当前 Web 差异 |
|---|---|---|
| VIS-01 | Board.cpp::MakeShadowForGameObject、SortGameObjects；Shadow.cpp::Draw | 已恢复投影、原版背景色调和高度相关尺寸/透明度；少数叠加细节待验证。 |
| VIS-02 | Board.cpp 的 mBubbleMgr 更新、DrawOverlay；BubbleMgr.cpp | 已恢复环境气泡、Bubbulator 及三层底部光照，随机时间线与原版不保证逐 tick 一致。 |
| VIS-03 | Board.cpp::SpawnDeadAlien；DeadAlien.cpp；Alien.cpp::Remove | 已增加死亡对象、闪光、下沉、淡出及爆炸/烟雾；特殊怪物分支仍有近似。 |
| VIS-04 | Board.cpp::HandleFeedButton、FoodDialog.cpp、GetExoticFoodsRequiredInTank；Alien.cpp::CountRequiredFood | 原版仅一种食物时每次投一份，多种食物时弹出食物选择框，怪物也影响所需饵料。v0.25.2 已加入原版顺序的单次喂食/多种食物选择栏，并扩大需求统计；详见本轮复查报告。 |
| VIS-05 | FishTypePet.cpp / OtherTypePet.cpp、Board.cpp::SortGameObjects | Niko 已补齐位置、开合和固定珍珠；其他宠物仍有简化状态和统一帧计数。 |
| VIS-06 | Alien.cpp::OnFoodAte / Board.cpp::SpawnShot、Shot.cpp | 已接入普通活鱼吞食、死亡爆炸和烟雾；其余特殊 Shot 分支仍有遗漏。 |

## 验证
两次旧分支上的补丁均重新迁入 v0.24.0 CI 基线；见 [v0.25.0 迁移说明](v0.25.0-migration.md)。
没有将旧分支的 README、主页、ZIP 解析器、旧框架生命周期或版本号覆盖到新基线上。
真实浏览器/桌面客户端验收仍需独立进行。

后续复查：[v0.25.2 原版一致性报告](native-consistency-review-v0.25.2.zh-CN.md)。

宠物动作、自然产物与拾取机制的后续实现见 [v0.25.3 原版一致性报告](native-consistency-review-v0.25.3.zh-CN.md)。

双头怪、导弹锁定及临时饵鱼追踪的后续修复见 [v0.25.4 实体战斗复查](native-consistency-review-v0.25.4.zh-CN.md)。

每日商店、护理、退款和 Starcatcher 的后续修复见 [v0.25.5 每日商店与护理复查](native-consistency-review-v0.25.5.zh-CN.md)。

奖励关连击反馈、特殊掉落及永久鱼动作的后续实现见 [v0.25.6 奖励关与鱼类动作复查](native-consistency-review-v0.25.6.zh-CN.md)。

虚拟鱼缸的宠物接触攻击、保护移动和 Stanley 飞行拦截见 [v0.25.7 宠物战斗与保护复查](native-consistency-review-v0.25.7.zh-CN.md)。

鱼类运动、进食碰撞和宠物随机产出周期见 [v0.25.8 鱼类运动与宠物周期复查](native-consistency-review-v0.25.8.zh-CN.md)。

虚拟鱼缸设置、Ball Fish/Sylvester Fish 专门行为及 Presto 变形见 [v0.25.9 设置与特殊鱼复查](native-consistency-review-v0.25.9.zh-CN.md)。

虚拟战斗骨节跟随、Stanley 反弹、特殊死亡及超时退场见 [v0.25.10 战斗运动与特效复查](native-consistency-review-v0.25.10.zh-CN.md)。

普通怪物运动、Psychosquid 治疗及导弹视觉反馈见 [v0.25.11 普通怪物运动复查](native-consistency-review-v0.25.11.zh-CN.md)。

跨模式武器/怪物绘制、Blip 饥饿提示、入侵预告及导弹锁定见 [v0.25.12 跨模式战斗提示复查](native-consistency-review-v0.25.12.zh-CN.md)。

跨模式 Stanley 球体物理、拦截与 Wadsworth 保护规则见 [v0.25.13 复查](native-consistency-review-v0.25.13.zh-CN.md)。

普通怪物共用姿态、剩余导弹及战斗生命周期见 [v0.25.14 复查](native-consistency-review-v0.25.14.zh-CN.md)。

Sylv/Balrog 双坐标与高速位移、碰撞顺序见 [v0.25.15 复查](native-consistency-review-v0.25.15.zh-CN.md)。

虚拟鱼缸普通怪物双坐标、Gus 寻食与吞食结算见 [v0.25.16 复查](native-consistency-review-v0.25.16.zh-CN.md)。

Adventure Gus 浮点运动、吞食结算与 VT 地面怪物发射顺序见 [v0.25.17 复查](native-consistency-review-v0.25.17.zh-CN.md)。

Psychosquid 定时治疗、游荡、双坐标与保留的射击兼容边界见 [v0.25.18 复查](native-consistency-review-v0.25.18.zh-CN.md)。

新生鱼捕食保护、地面怪物发射与暂缓的完整运动实验见 [v0.25.19 复查](native-consistency-review-v0.25.19.zh-CN.md)。

Gash 捕食预备、特殊宠物资格与独立多种子对照见 [v0.25.20 复查](native-consistency-review-v0.25.20.zh-CN.md)。未合并的地面物理候选见 [实验记录](experiments/ground-motion.zh-CN.md)。

鱼类最终积分、Ultra 边界行为、普通游泳相位与独立多种子验证见 [v0.25.21 复查](native-consistency-review-v0.25.21.zh-CN.md)。

Ultra 捕食坐标、追踪、动画与实际地面怪物关卡对照见 [v0.25.22 复查](native-consistency-review-v0.25.22.zh-CN.md)。

Oscar 捕食坐标、图像选择及 Breeder 繁殖计时见 [v0.25.23 复查](native-consistency-review-v0.25.23.zh-CN.md)。

Breeder 专属追踪中心与两份未合并摄食实验见 [v0.25.24 复查](native-consistency-review-v0.25.24.zh-CN.md)。

Food 上升、snot 收集、药水落底及 Breeder 首餐复现见 [v0.25.25 复查](native-consistency-review-v0.25.25.zh-CN.md)。

Widget 调度实验、Gekko 饥饿图像及独立经营验证见 [v0.25.26 复查](native-consistency-review-v0.25.26.zh-CN.md)。

累计关卡随机状态及 Bonus Adventure 入口交叉重放见 [v0.25.27 复查](native-consistency-review-v0.25.27.zh-CN.md)。

固定 Bonus 入口摄食策略、普通鱼饥饿过渡及星形发光见 [v0.25.28 复查](native-consistency-review-v0.25.28.zh-CN.md)。

Breeder 成长与饥饿图像、首餐策略及独立完整关卡实验见 [v0.25.29 复查](native-consistency-review-v0.25.29.zh-CN.md)。

Breeder 摄食拆分、固定失败轨迹及 Ultra 饥饿颜色过渡见 [v0.25.30 复查](native-consistency-review-v0.25.30.zh-CN.md)。

金币点击层级、Amp误触与整数出生组合实验见 [v0.25.31 复查](native-consistency-review-v0.25.31.zh-CN.md)。

Amp命中矩形、转换型Nostradamus放电与金币局部坐标审计见 [v0.25.32 复查](native-consistency-review-v0.25.32.zh-CN.md)。

累计 Tank4-3 入口重放与整数出生候选见 [v0.25.33 复查](native-consistency-review-v0.25.33.zh-CN.md)。

动态 Widget 活动迭代器、新生鱼更新实验及 Niko 珍珠层级见 [v0.25.34 复查](native-consistency-review-v0.25.34.zh-CN.md)。

局部活动对象更新实验及原版物品收取音效见 [v0.25.35 复查](native-consistency-review-v0.25.35.zh-CN.md)。

更新顺序拆分、Ultra/Breeder 相对顺序和存档零值修复见 [v0.25.36 复查](native-consistency-review-v0.25.36.zh-CN.md)。

累计 Tank4-3 重试重放、Food 延迟先行实验见 [v0.25.37 复查](native-consistency-review-v0.25.37.zh-CN.md)。

Tank 4-2 入口重放及 Ultra/Breeder 首次状态分配差异见 [v0.25.38 复查](native-consistency-review-v0.25.38.zh-CN.md)。

Gekko 饥饿淡入、Breeder 接触及 Larva 调度实验见 [v0.25.39 复查](native-consistency-review-v0.25.39.zh-CN.md)。

食物淡出资格、落点/更新/碰撞联合实验及 Gekko 整数接触见 [v0.25.40 复查](native-consistency-review-v0.25.40.zh-CN.md)。

Penta/Grubber 行走、饥饿与摄食图像见 [v0.25.42 复查](native-consistency-review-v0.25.42.zh-CN.md)。
