# Classic Brinkley 摄食冷却、运动与食物竞争实验候选

父候选 `4b616e26528f01c8787444ab67bae831b78657d6`。正式稳定版 v0.25.43 不变。

## 参考与实现范围

公开 WinFish 重建参考 FishTypePet.cpp 的 Update、Hungry、HungryBehavior、FindNearestFood、
CollideWithFood、FishUpdateAnimation 和 Food.cpp Remove、GameObject.cpp CanDropCoin 支持如下修正：
- 普通 Board 的 Brinkley 进入共享 FishTypePet 运动内核。冷却在 Hungry 检查前递减，
  45 个更新后允许下一餐；入侵期间仍递减但不追食。没有食物或冷却期间使用普通运动。
- 最近目标取发布整数食物位置，距离差取整后求整距离，严格小于保留列表首个平局；
  5 tick 速度调整，水平三段、垂直两段精度及原分支限速判断（并非硬速度钳位）。
- 碰撞遍历所有 live Food，使用自身连续坐标及食物发布整数坐标的严格矩形，
  首个接触对象被立即移除，一次只吃一个。不继承普通鱼的食物种类、拾取状态、
  delay、fade 等筛选；Web removed tombstone 不参与，等同于原参考已经移出列表。
- 摄食发出既有 Web SLURP 事件、立即 splice、fed 增1、45 tick 冷却。
  每3/15/45/135餐的奖励层级及既有金额保留，奖励使用移动前整数宠物位置+5/-10。
- 普通运动额外下沉按 abs(vx) 的双精度数值解释，沿用通用有符号修正、积分前边界；
  非转身游动计数0..39，按 vxAbs 每次加1或2，frame=trunc(counter/4)。
- 与 Zorf 一致，新创建/旧存档的 Web 对象首次更新用中性 state0 桥接，
  保留 Web 初始坐标、速度、speedMod=1.8、fed/chew、无额外构造 RNG。
  之后持久化 nativeMotion。拒绝非法冷却/计数/坐标/运动状态；有效旧存档可读取，
  不保证新存档能够被旧稳定版读取。
- 普通 Board 原固定更新顺序（Food -> livestock -> Zorf -> Brinkley）保持。
  验证同 tick 新食物可见、已移除食物不可重复摄食、Presto 两份宠物分别持有冷却。
  未迁移完整原版 WidgetManager 动态排序、构造双 RNG、音效随机选择、原版 Coin
  的壳运动、Food 发射初始化或 VT 独立逻辑；不改变旧五项 gameplay 门槛。

参考静态源：
https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp
https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/GameObject.cpp
https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Fish.cpp
这些是公开重建源的静态依据，不是实际已编译并执行的锁定 C++ 原版 Board oracle。

## 测试及复验

```
node --test tests/classic-brinkley-motion.test.mjs tests/postgame.test.mjs
node tools/qa/zorf-board-audit.mjs /built-parent /built-current /new-report.json
node tools/qa/zorf-food-trajectory.mjs /built-parent /built-current /new-directory
```
新增14项（独立精确父候选3/14，候选14/14）。旧奖励测试此前连续135 tick注入135次
摄食，违反原参考的45 tick冷却；改为每餐之间实际更新44次、下一次更新接触，保留全部
奖励层级、次数、金额断言，增加冷却断言，不修改历史五项失败。
自然矩阵4种子×2宠物组合，父/子各重复两次；两版单独Zorf行为一致。
双宠物 seed17 从1178 tick死亡变为1200 tick存活，seed2026 保持存活，固定8组
存活由7/8变为8/8。逐帧工具增加真实 Brinkley update 前后状态、摄食间隔、冷却
违规次数与入侵摄食次数；四输入×两版本，各两次观察和一次不带观察器，终态与 RNG
一致。父版本实际44/41 tick间隔各一次，候选无小于45 tick间隔或冷却期违规。
无操作矩阵仅为 Web 观察，不是统计胜率、通关或原版完整一致性结论。
