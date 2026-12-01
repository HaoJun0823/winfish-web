# 原版特效、虚拟鱼缸与图层核对

基线：上传的 WinFish Web v0.22.1，Git `b49ea20`；原版参考：上传的 WinFish C++ 源码。
本补丁不依赖桌面封装，不修改 PopLib、WASM、三语言字典、主页面或版本号。
没有拿到 v0.24.0 的完整仓库，因此不能声称已在该版本上完成合并。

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

## 继续核对所得，尚未实现（Web 与原版的差异，不判定为原版 BUG）
| 编号 | 原版依据 | 当前 Web 差异 |
|---|---|---|
| VIS-01 | Board.cpp::MakeShadowForGameObject、SortGameObjects；Shadow.cpp::Draw | 鱼、宠物和怪物投影及其独立后层仍缺少。 |
| VIS-02 | Board.cpp 的 mBubbleMgr 更新、DrawOverlay；BubbleMgr.cpp | 游戏内原版环境气泡、底部光照和叠加层尚未完整移植。 |
| VIS-03 | Board.cpp::SpawnDeadAlien；DeadAlien.cpp；Alien.cpp::Remove | 怪物死亡时的独立死亡对象和爆炸帧并未完整呈现。 |
| VIS-04 | Board.cpp::HandleFeedButton、FoodDialog.cpp、GetExoticFoodsRequiredInTank；Alien.cpp::CountRequiredFood | 原版仅一种食物时每次投一份，多种食物时弹出食物选择框，怪物也影响所需饵料。Web 仍保留按永久鱼需求一次补足的便捷按钮；未擅自重做该 UI。 |
| VIS-05 | FishTypePet.cpp / OtherTypePet.cpp、Board.cpp::SortGameObjects | 虚拟鱼缸宠物依然使用简化状态和统一帧计数（例如 Niko 开合），不是原版全部动画状态机。 |
| VIS-06 | Alien.cpp::OnFoodAte / Board.cpp::SpawnShot、Shot.cpp | 爆炸、烟雾、某些特殊食物和吞食对象的特效细节仍有遗漏；本轮主要覆盖普通活鱼吞食。 |

## 验证
上传的 v0.22.1 基线工程上，使用上传的框架 dist 与全局 TypeScript 编译，
运行 node --test tests/*.test.mjs：253/253 通过（包括新增 8 项专项）。
两个既有喂食测试更新了原先不正确的即时进食假设。
没有运行真实浏览器 WebGL 或用户本地 v0.24.0 分支，没有验证原版随机序列逐帧一致。
