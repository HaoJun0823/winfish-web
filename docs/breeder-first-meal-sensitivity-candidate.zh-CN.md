# Breeder 首餐分歧的固定输入交叉变量审计

父候选 aa910630ef99b31a9886b1d5cb1f7ad3fafdc88a，PopLib 4af616b1ede4076aa360927b2c1e1b540edeaaaa。
历史稳定 Web v0.25.43: 362c6a4f74f8402fbdf316b0a36e059af17feeb8，使用自身 gitlink
7caea613bad54483b212e101df6923251771d078。生产 src、自动玩家、原测试断言、种子、
依赖、存档及正式版本不变。此轮是证据定位候选，不是首餐修复或新原版算法。

## 依据与控制变量

公开重建参考（静态阅读，不是完整锁定原版执行）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Breeder.cpp
  Init 649–704、HungryLogic、HungryBehavior、CollideWithFood 945起。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
  构造、Update、Sync；m0x18c 影响初速/横向运动，构造没有明确赋值。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp
  DropFood 4667–4723 传入方向/上浮/延迟等，不提供上述未知字段赋值证据。

先以原 traceFirstMeal 对照 tracePhase，4个原种子×两策略×两版本，
16条自适应记录。冻结稳定版和当前各自实际尝试点击（包含拒绝），形成16组
tape，重复验证自身冻结回放。每组 current 真实 Board 的32个交叉单元：
- initial: current / stable。只替换单母鱼明确记录的构造字段；stable没有swimSpeed
  则保留当前已有的旧字段桥接。不是移植整个历史Board。
- cursor: current / stable。真实构造仍执行；随后独立重置QA LCG游标。
  保留原构造抽取记录与重置后的游标，不声称这是原版PRNG。
- order: food-first / breeder-first。实际当前 Food callback 暂存至母鱼callback后
  执行，已经吃掉的食物不更新。只适用于原单母鱼、无入侵、无活体幼鱼的前缀。
  不改变生产Board顺序，不主张临时变体是完整历史调度。
- launch: default / 0 / 1 / 2。实际已接受的普通pellet使用已有显式
  configureReferenceLaunch(0,mode)，方向0与mode独立。0保持发布轨迹，
  1/2只作为未知m0x18c的敏感性假设，不推断原版初始化。

不更改冻结坐标、不强制接受点击或强制饥饿、不额外执行Update、不根据结果选种子。
所有512组使用真实当前Web模型，记录实际Food、Breeder、meal、Board回调、原始LCG、
初始构造、尝试/接受点击、完整逐tick投影及每组干预标记。
16组默认单元与无probe冻结轨迹完整一致；128组显式0与默认发布轨迹一致
（不要求内部vx/launch字段一致）。正式门槛仍由原工具执行。
严格接触检查从实际breeder-begin观察、预计数饥饿值、食物delay及整数坐标计算
首个符合范围的接触；512/512与真实首次摄食tick（含null）一致。
只证明该Web前缀内无观察到的首餐漏碰撞，不是独立C++算法/全Board验证。

## 新结果

seed2026 legacy：32组稳定tape全部未摄食；32组当前tape有27组未摄食，
4组tick167、1组tick194；64组没有恢复66。
Above有12/64组达到旧tick9，多种因素组合可达到同一时间，不能反向选择生产参数。
seed2026 稳定版实际第66次Update的meal：母鱼(353.65625,372.1875)，
Food(369,411)，fade14；旧口部中心(393,412)，严格原版投影(393,407)。
旧dx/dy=(24,1)，新投影(24,-4)，所以旧餐不是严格碰撞证据。
当前稳定冻结tape默认单元在tick26首次可食时dy=-20，整个窗口53次候选观察，
最接近tick65，dy=-4，进入严格整数区域至少还差5单位。
结论：目前证据不支持改回旧mouth offset、重置随机流或调换生产调度来恢复66。
当前无法确定完整原版在同等输入下的首餐；五项旧门槛继续失败。
下一步从锁定原版Windows Board取得连续startup/food creation/Move/meal记录，
包括Seed/Global游标、m0x18c实值、发布整数坐标与真实输入；再进行首次分歧对照。

## 复现

先独立构建上述两个版本及各自精确PopLib（TypeScript5.8.3）。
```
node --test tests/breeder-first-meal-sensitivity.test.mjs tests/breeder-phase-audit.test.mjs
node tools/qa/breeder-first-meal-sensitivity.mjs /new/output /built-stable /built-current
node tools/qa/breeder-first-meal-gate.mjs /new/first-meal
```
新审计退出0表示诊断/配对完整性，不表示旧门槛通过；旧gate仍退出1。
