# Classic Zorf 游动、投食动画与逐帧食物竞争实验候选

## 范围和依据

父候选 bf81ddb7e668edd4e51c431984e9d69d8998c877。正式版 v0.25.43 不变。
依据公开 Vindirect/WinFish 重建参考 `FishTypePet.cpp`（构造、Update、DropCoin、
FishUpdateAnimation、DrawZorf）扩展已存在的 NativeFishTypePet 更新内核：
- 新增 pet ID4 与非入侵 DropCoin callback，普通运动状态及 40 tick 速度调整、
  21 tick 状态重选沿用同一内核；随机状态检查在投食之前。
- 保留 continuous xd/yd、整数 x/y；投食使用上一发布位置，方向取本次速度调整后、
  位置积分前的 vx。正向整数速度的纵向修正、边界约束在积分前执行。
- 普通 Zorf yMax270，Presto Zorf 超过上界时切换到状态2而不是立即截断。
  此项不是完整 Presto 原版迁移。
- Zorf 非转身动画每次只加1，不受 vxAbs 影响；foodTicks=-1 时选取当前 swim
  index 后将 swim counter 置10。Board 采用三行资源中的转身、投食与普通行；
  投食 -10..-1 映射到0..9帧，转身优先，非法旧计时值不生成越界源矩形。
- `RunSnapshot` 的 Zorf 新增可选 nativeMotion。新创建对象与旧 checkpoint 首次更新
  统一用确定性中性 state0、已有速度/连续位置和旧画面重建初始运动状态；不追加
  构造 RNG，初始 specialTimer40、stateTimer0，之后保存真实更新状态。校验状态、
  计时、动画、连续/整数坐标一致性。保留旧存档到新候选的读取路径；不保证新字段
  可被旧稳定版读取。

这里是**更新内核迁移，不是完整原版构造/RNG 迁移**。旧 Web Fish/宠物构造调用
顺序及初始速度保留，迁移后的共享 LCG 随 update 抽取时序而变化。保留 Boss 直接
Zorf.tick 无 classic 参数路径，VT 不变，既有原生 Tank4 Prego/Blip/Amp/Gash 分支
无意改变。现有原生 RNG 实验不支持选择 Zorf，不能将其归入原版双 MT 验收。

`Food.cpp` 公开参考显示抛射速度和衰减分支由 m0x18c 控制，但当前构造函数及
Board::DropFood 未显式写入该字段。尚缺实际锁定源码完整初始化链/运行证据；
故不猜测其值，不更改 Food 的水平抛射、竖直运动或碰撞算法。本轮也不修改
Brinkley 吃食优先级或原来的自动玩家及五项历史通关/首餐断言。

参考（公开重建参考静态阅读，不是已编译运行原版的证据）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp

## 复现及验收

```
node --test tests/classic-zorf-motion.test.mjs tests/classic-zorf-breeder.test.mjs
node tools/qa/zorf-board-audit.mjs /built-parent /built-current /new-report.json
node tools/qa/zorf-food-trajectory.mjs /built-parent /built-current /new-directory
```

专项12项覆盖中性桥接、0-5运动状态、严格反向阈值、40/21 tick 顺序、非对称纵向
修正、积分前约束、变身边界、动画、入侵、实际 Board DrawFrame 的全部10个投食
源矩形、存档迁移及非法状态拒绝、Boss 旧路径隔离。精确父候选同一最终测试
1/12，候选12/12；此前 Zorf 专项10/10保留。

无输入自然矩阵使用相同固定种子与宠物组合；不是赢率统计或真实原版运行。
两版均7/8母鱼存活至1200 tick：seed2026双宠物由432tick死亡变为存活，
seed17双宠物由存活变为1178tick死亡，属于真实的自然观察退化，不应作为稳定版
发布依据。未调参规避。新逐帧工具通过真实 Web 方法观察生成、Food 更新、母鱼
update/ate 与 Brinkley tick 前后，记录每粒食物去向、严格接触几何的最小距离、
状态及 RNG。逐帧几何仅是观察量，不声称等价于真实摄食条件。
四组输入×两个版本，每组两次有观察器和一次无观察器，完整重复轨迹一致且
无观察器初始/最终状态与 RNG/可保存 checkpoint hash 一致。死亡 terminal 不调用
captureRun。原版 Board 对照仍阻塞。
