# Native FishTypePet — Tank 4 宠物运动状态机实验候选

## 状态与范围

独立实验，未发布、未合并。稳定 WinFish Web v0.25.43 (`362c6a4`) 保持不变，父候选 `0873d60`。PopLib 实验提交 `6e7778c` 本轮未改，正式 PopLib `7caea61` 不变。本轮保留此前双 MTRand、气泡/音效、Food/Breeder 及动态调度实验；仅显式启用 `makeNativePetRandom(boardSeed,globalSeed,order)` 才使用新宠物运动。允许普通 Adventure 4-3/4-4 与已解锁的 Prego(3)、Blip(13)、Amp(16)、Gash(17) 子集。

新算法标识 `native-mt-tank4-pet-experiment`。既有 LCG/startup/runtime/widget 标识、默认前端行为和原保存模式保留。未更新版本号。

## 实际源码迁移

- `NativeFishTypePet.ts`：原版 `FishTypePet::Update` 普通运动分支 0/1/2/3/4/5..9、-1，独立 specialTimer/stateTimer、direction、VXAbs、SwimFrameCounter，状态重选使用 Board mSeed `%10` 条件、`%9+1`。与原版一致的非对称垂直漂移、Amp 限速、先边界修正再积分、整数 Widget 坐标。
- `NativeTank4Start.ts`：共享 `nativeFishPetInitialFields`，将原版 Fish::Init 六次全局 Rand 抽取映射到真实开局以及 C++ 对照 runner。以原版的初始运动状态和 40/0 计时器初始化新模式，未额外消耗随机数。
- `Tank1Model.ts`：在真实动态调度回调中，Prego/Blip/Amp/Gash 使用新内核，其他模式仍走原 SwimmingPet 路径。Prego DropCoin 在位置积分前出生，使用上次整数 Widget 坐标；出生后根据已存活鱼数量更新 930/1230/2000 间隔。Blip 在移动前执行解锁检查（菜单条件映射现有 Web slot flags）。Amp 无入侵才充能，普通动画而非转身期间更新 pulse。Gash Hungry 判断在 DropCoin 自增前；有入侵即 Hungry，若全部候选不可追踪仍跳过普通游动。
- Gash 寻找目标采用原版整数差值与截断距离、strict `<` 最优比较及列表次序；追踪计时 >=5，原版 8/9 水平速度门限，1.5 垂直加速度，VXAbs 单独更新。原版的接触检查遍历 Bilaterus、普通 alien 或 guppy 列表，而不是仅检查最近目标；20/30 边界与 break 次序按原版 Gash 分支。真实模型仍使用现有 alien/guppy 对象及 Board 的伤害、移除、掉落、效果回调。Gash 吃鱼接入上一轮已验证的 Board::PlayChompSound 随机消费，PlayPunchSound 新增独立的9 tick 节流计时（使用 Web active tick）。
- `RunSnapshot.ts`：四类宠物新增可选 `nativeMotion`，字段包括 xd/yd/state/direction/specialTimer/stateTimer/vxAbs/swim；新模式要求存在，旧模式禁止；检查计时器、方向、状态、动画帧和整数位置映射。新模式还要求 `nativePunchAt`，旧模式不接受该字段。原版 Windows 存档不在迁移目标内。

## 真实原版源码对照

`tools/qa/native-pet-oracle.py` 对9份源文件锁定 normalized SHA-256 并记录 raw SHA-256；直接编译 MTRand.cpp（32位 Windows ABI 字宽适配）、Fish::Init、FishTypePet 构造函数、GameObject::UpdateCounters、DetermineCoinDropT、FishTypePet::Update、FishUpdateAnimation、DamageAlien、Widget::Move，以及 DropCoin/Hungry/HungryBehavior/FindNearestFood/CollideWithFood 的原版适用分支。实际生产 TypeScript `NativeFishTypePet.ts` 及共同初始化函数用于 Web 对照。未把其他宠物分支重新编写成参考实现。

每编译器460场景：
- 96组原始初始化后180 tick 连续普通运动，覆盖0/常见/32位边界种子以及原版开局可能出现的超边界坐标。
- 176组手工指定运动状态、计时器、边界、速度、动画和暂停/入侵 fixture。
- 28组 Prego 生育边界及人口阈值。
- 160组 Gash 接触、寻敌、仅治疗中的 Psychosquid、整数距离及列表顺序、死亡/移除场景。

每条记录比较21个运动/动画/计数状态字段、逐次原始 RNG 输出、符号事件、供给目标列表状态。每编译器包含460条初始记录与54,720条后续 tick 记录（包括暂停 tick），共55,180条。浮点对照阈值1e-9，实际最大绝对误差0。

| 宠物 | GCC | Clang |
|---|---:|---:|
| Prego | 9984/9984 | 9984/9984 |
| Blip | 8612/8612 | 8612/8612 |
| Amp | 8612/8612 | 8612/8612 |
| Gash | 27972/27972 | 27972/27972 |
| 合计 | 55180/55180 | 55180/55180 |

每编译器5590个 raw RNG 值一致。两编译器执行同一批场景，累计110,360条匹配记录，不是110,360独立关卡或完全独立用例。

`--actual-model` 进一步通过真实 Tank1Model 的 tickPrego/tickBlip/tickAmp/tickGash 调用，独立供给宠物构造处种子与位置，选取96组普通无目标场景，17,376/17,376记录（含初始化）与原版 C++ 精确相等。对照范围包含实际 adapter 与真实 model 的音效事件（Blip），不运行完整 Board.tick；这96组是上述460组的子集，不重复计为独立原版证据。

### 明确的限制及实现决策

1. 原版 Fish::Init 在 Rand(2) 为零的分支未显式赋值 mVX。本轮沿用此前启动 oracle 的零初始化存储假设，不能据此声称 Windows 原版实际堆内存一定为零。完整原版程序运行需验证这一点。
2. C++ harness 使用单个宠物、供给的坐标/目标、无 VT/Presto/Wadsworth/FishSong/GUI 特殊分支。某些 fixture 使用 forcedBattle 模拟外部入侵存在。SpawnGuppy、Alien::Remove、Head::Die、RemoveFromGame、Board 音效/菜单等外部回调被隔离为符号事件和目标变化，不包含真实 Board 所有构造/死亡/音效 RNG、副作用及动态排序。Gash 目标对照采用普通 alien/Bilaterus fixture；实际特殊 alien 伤害路径复用 Web 类型映射，不声称所有头部/死亡行为已迁移。
3. 真实模型使用整数化 Web 对象位置及既有碰撞/伤害/移除适配；普通 alien 死亡与 punch 声音先后顺序仍沿用该适配器的 punch-first，未完整迁移原版 kill-first 链。Amp 点击放电、烟雾/死亡/金币生成完整随机链未迁移；Blip 菜单计数条件和 Board 全局 sound clock 仍为 Web 投影；原版 render、鼠标手势、SafeDelete 等不属于本轮验收。Gash chomp/punch 仅新模式接入，不影响旧模式。
4. 原版 `FishTypePet::Update` 的非适用分支未执行，旧调度仍为每 tick 重新构建已映射列表，回调结束后协调变更，非原版完整 WidgetManager；未迁移全部 Shadow、特殊 GameObject、其他鱼种。完整原版 Board 独立轨迹仍缺失。MSVC 未执行；不能根据 RTL/LTR 自动玩家表现决定 Windows 求值顺序。
5. 当前环境缺完整 PopLib/PixiJS 前端依赖。严格 TypeScript 模型编译的10条旧 transitive UI 诊断与前轮一致，无新 gameplay 诊断；仍未完成完整客户端构建、全量测试或正式发布。PopLib 无源码修改，重跑所选6项测试通过。

## 实际游戏接入测试及回归

新增9项实际模型测试全部通过。包括初始化随机流不增耗、真实 stateChance tick21/42/63、Prego 旧显示坐标生育及同帧更新、临产抑制转向、Amp 入侵与 pulse、Gash 吃鱼 chomp RNG、列表接触先于最近目标、治疗中目标与计时器、快照恢复/拒绝错误跨模式状态。

所选80项 WinFish 模型/调度测试77项通过、3项旧断言失败，未删除或修改：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

旧 RNG/startup oracle 260/260、Food/Breeder coupling 2311/2311 重新执行全部匹配。PopLib 6/6。

## 完整关卡矩阵与首个差异

固定 driver、固定种子(17/101/2026/65537)、两个关卡和两种投食策略，合计9模式 × 16场 =144场。本轮重跑原七模式112场，每条结果（包含 checkpoint traceHash）均与父候选一致。新增32场在最终整理共用初始化函数与直接关系比较后重新执行，与整理前完全一致。未修改正常关卡输入、投食策略、关卡成功判定或旧历史断言。

| 模式 | 4-3 legacy | 4-3 above | 4-4 legacy | 4-4 above | 合计 |
|---|---:|---:|---:|---:|---:|
| 稳定 v0.25.43（历史数据） | 3/4 | 4/4 | 4/4 | 4/4 | 15/16 |
| default LCG | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| startup RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| startup LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| runtime RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| runtime LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| widget RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| widget LTR | 0/4 | 4/4 | 1/4 | 4/4 | 9/16 |
| pet RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| pet LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |

本轮新模式未改善关卡通过率：原 widget LTR seed101 / 4-4 legacy 的胜利在新模式消失。仍保持稳定基线，不发布 v0.25.44。

`trace-native-pet-first-divergence.mjs` 使用同一原有 legacy driver 的80 tick 前缀，比较 widget LTR 与 pet LTR 4-4 seed101。pet 整数坐标首次差异 tick1；Board seed raw draw 序列首次差异 tick21。两模式先消耗 bubbleChance raw=392023139 与 model.rand raw=338398492，父候选 seed index55；新候选三个 pet stateChance 依次消耗1897026367、1008540167、2113192842，seed index58。母鱼位置/速度/饥饿比较首次出现差异 tick43。只能说明两个 Web 候选的差异与共享随机流相关，不能由此断定原版的完整轨迹或最终失败因果。

## 下一阶段

优先 `Fish.cpp::Update()` / `Fish::Hungry` / `HungryBehavior` / `CollideWithFood` / `FishUpdateAnimation`，普通古比鱼的运动、摄食、繁殖后的年龄轨迹与随机流。已核对 Fish.cpp 421–428：古比鱼的普通状态重选实际用全局 `Rand()`，不同于 FishTypePet 使用 mSeed；当前 Web `Tank1Model.updateFish` 的通用状态更新仍使用 `this.rand`（Board 流）。此外 Fish::Init 的正向 vx 当前 Fish adapter 与零存储假设有差异。古比鱼和宠物的 RNG 分流必须通过真实源码验证，不能简单把所有调用换成 global。随后进一步迁移 Oscar/Ultra、Coin 及真实 Board 调度/死亡链。完整验收需要独立原版 Board 运行、同输入 trace，局部匹配数量不能替代这一标准。

## 复现

在协调的 PopLib/WinFish 候选中安装正确依赖并分别构建（先 PopLib）；也可按上一轮模型-only tsc 方法执行。本轮实际命令：

```
# WinFish 根目录，依赖正确的 PopLib dist/widget-order
tsc --target ES2022 --module NodeNext --moduleResolution NodeNext --lib ES2022,DOM --strict --skipLibCheck --rootDir src --outDir dist --noEmitOnError false src/gameplay/Tank1Model.ts src/gameplay/RunSnapshot.ts src/gameplay/StoreRandom.ts
# 完整构建后 dist/index.js 为正常入口；本轮 headless 使用临时模型 barrel，不提交。
node --test tests/native-pet-tank4.test.mjs tests/native-widget-tank4.test.mjs
python tools/qa/native-pet-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/gcc-pet --compiler g++ --actual-model
python tools/qa/native-pet-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/clang-pet --compiler clang++ --actual-model
node tools/qa/trace-native-pet-first-divergence.mjs > first-divergence.json
node tools/qa/native-rng-matrix.mjs . matrix.json --pets
# 或只运行新模式
node tools/qa/native-rng-matrix.mjs . pet-matrix.json --pets-only
```

旧模式可通过 `--widgets` 重跑，`--pet-rtl-only` / `--pet-ltr-only` 分别重跑新模式，输出每场结果。oracle 输出源文件哈希、C++ 参考、输入、逐行原始数据、编译日志与报告。所有产物本轮实际执行产生。没有远程推送。
