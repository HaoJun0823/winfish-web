# Native Widget 动态调度 / Tank 4 实验候选

状态：独立实验，未发布、未合并。稳定 WinFish Web v0.25.43 (`362c6a4`) 不变；父候选 `8a55a0c`，稳定 PopLib `7caea61` 不变。本轮新增两个协调提交；WinFish Git 子模块指向新 PopLib 候选，构建必须使用对应的 PopLib，而不是此前子模块提交。

## PopLib 实际源码

`src/widget-order.ts` 新增不依赖 Pixi 的 LiveWidgetList。通过 API 增删移动列表成员，使用对象身份模拟 native std::list 当前节点与 end sentinel。Remove/BringToFront/BringToBack/PutBehind/PutInfront 移动当前节点时将游标改到原后继，保留 modified flag；移除最后当前节点后添加新节点，游标保持 end。InsertWidgetHelper 保留原版实际前向/后向 ZOrder 比较分支（不擅自修复源码的可疑前驱比较）。即使对象已位于目标位置也执行移动。

`src/widgets.ts` 的实际 WidgetContainer/WidgetManager 可通过 manager.mNativeLiveOrder=true 显式启用；默认仍采用原来的数组快照。每个正常 manager frame 使用共享 stamp set，已更新对象重访时跳过自身 Update、继续遍历子树；跨显式 detach/attach 同一 manager 帧仍不重复更新。新增 PutBehind/PutInfront，并通过共享 cursor-aware API 实现移除。直接替换/修改公开 mWidgets 数组、递归触发新 manager frame、modal flag、mLastWMUpdateCount 的跨 manager 原生时钟语义、Native SafeDelete、OrderInManagerChanged/AddedToManager/RemovedFromManager 的完整通知、UpdateFAll、绘制和输入焦点均未完成迁移；保留现有 Web 安全自动 reparent 行为，而不是模拟 C++ 非法重复挂载。新的 `poplib-web/widget-order` package export 提供同一生产内核给 WinFish。PopLib 未改版本号。

## WinFish 实际模型

`NativeTank4WidgetSchedule.ts` 复用 PopLib 新内核，并将普通 Tank 4 中已映射实体投影为 Board 的层序列。Board 每个 active tick 结束自己的前置操作后重新构造已排序投影；普通 Food、鱼、皇冠古比鱼、Alien/Bilaterus、按编号顺序的 Prego/Blip/Amp/Gash、投射物、Shot、Coin 等通过现有真实更新回调运行。皇冠鱼在 sortMoves 中移动两次（先普通 FishList，再到 Breeder 之后），不能仅用最终顺序替代 mid-frame move 序列。

每次现有 Web 回调结束后按对象身份核对 active 成员，移除失活者、添加新生对象；普通新增请求投影 full sort，只有 Missile 新增时模拟 SpawnMissle 把 projectile 和 overlay2 移到前方。已有 stamp 防止重复自身 Update。优化后的 identity membership 快速检查与全量 reconcile 在 240 tick 真实模型轨迹完全相同；没有通过省略或改写更新来加快。真实回调抽为共用 helper，旧模式的调用位置和效果保留。

入口 `makeNativeWidgetRandom(boardSeed,globalSeed,order)`，独立算法标识 `native-mt-tank4-widget-experiment`，仍启用上一轮的双 MT/气泡/音效实验，范围仅为普通 Adventure 4-3/4-4 及 Prego/Blip/Amp/Gash 子集。旧 LCG、启动双 MT、运行时双 MT 存档模式均保留。新存档沿用 runtime state 并按独立标识恢复；投影每帧重新构造，无需序列化临时 cursor。旧版不会识别新标记。

重要限制：这是 actual Web model + projected native scheduling，不是完整原版 WidgetManager 游戏对象执行。两个 overlay 是无副作用排序哨兵，非实际渲染 Widget。未映射 Shadow、Note、Warp、DeadAlien、special fish 等完整原版对象及动画更新；未迁移最后点击金币类型的原版额外排序；Larva / NikoPearl 等特殊对象不作为本轮 scope。原版 SpawnGuppy 的 MakeShadow/SpawnShadow 与最终 SortGameObjects 可能导致多次重排；当前 Web 以回调结束后的集合变化协调，不能声称逐操作一致。一次回调中多种出生/移除的顺序、原版真实动态排序触发点、Widget modal/暂停时钟及真实 FishTypePet、Fish、Alien、Coin 等原版行为仍需核对。未修改正式 UI 默认调度，未全面迁移其他游戏模式。

## 双编译器对照

`tools/qa/native-widget-oracle.py` 锁定四份原版文件：WidgetContainer.cpp、WidgetManager.cpp、Widget.cpp、Board.cpp，直接提取并编译实际 AddWidget/RemoveWidget/InsertWidgetHelper/BringToFront/BringToBack/PutBehind/PutInfront/Update/UpdateAll、WidgetManager::UpdateFrame、Widget::Update 的计数体，以及 Board::SortGameObjects 完整函数。C++ harness 替换真实 GUI/渲染/通知，仅非模态启用更新、单 manager、明确定义的合法 attach/detach；Board 用已映射类别、固定输入的对象列表，其他列表为空。Web harness 使用真实 PopLib WidgetManager、Widget 和 WinFish projectedSortMoves，而非旧诊断 NativeFlatOrder，也不是完整模型 reconciler 的 C++ 对照。

每编译器 936 组场景 × 2 帧，包括平级与不同 ZOrder、相对参照缺失/自参照、移除当前/未来节点、移走当前再访问、最后节点移除后新增、明确 reparent、嵌套子树及100组 Board 排序场景。每帧比较访问顺序、实际更新顺序、所有列表最终顺序和更新计数。
| 编译器 | 场景 | 匹配帧 | 访问 | 实际更新 |
|---|---:|---:|---:|---:|
| GCC | 936 | 1872/1872 | 14274 | 13059 |
| Clang | 936 | 1872/1872 | 14274 | 13059 |

状态 matched-scoped。合计3744帧，没有差异。两种编译器执行同一场景，不是3744独立完整游戏关卡。

## 实际模型与回归

PopLib 新增6项测试全部通过；WinFish 新增7项测试全部通过（母鱼出生、Prego 出生、双母鱼重排、Food 自移除、皇冠排序、存档恢复、优化等价）。此前56项模型测试与8项诊断调度测试合计64项，61/64；本轮全部所选 WinFish 68/71，3项失败与历史名称及断言一致。重新执行旧 startup oracle 260/260、Food/Breeder coupling 2311/2311，均未改旧断言。PopLib 的真实 widget 模块及依赖在 tsc strict 模式无诊断；WinFish 模型依赖图仍有10条 transitive UI 诊断，未出现 gameplay 新诊断。当前缺少完整 PopLib/PixiJS 前端构建依赖，未执行完整客户端构建、全量测试或 Windows 原版。临时 dist/index.js 模型导出仅用于本轮 QA，不提交。

实际 Web trace（seed2026, RTL，正常首 tick）：
- 父候选：Blip -> Breeder -> Prego -> Amp。
- 新候选：Breeder -> Prego -> Blip -> Amp。
- 人为设置测试繁殖计时到边界的母鱼场景：父候选出生 age=0，新候选 age=1、当帧坐标和饥饿值发生真实更新；Prego 同理。这些是专项 fixture，不是修改自动玩家的正常关卡输入。
- `model-widget-trace.json` 记录真实方法调用顺序、原始 RNG、出生状态。不是完整原版运行轨迹。

## 关卡矩阵

固定原 driver、两个关卡、4种子、两种投食策略及成功判定。前五模式80条结果含 checkpoint traceHash 与父候选完全一致；新模式32场使用最终优化后的实际模型。旧80场为本轮优化前跑完的旧模式结果，优化仅涉及新 widget 分支。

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

4-4/101 widget LTR legacy 胜利 tick=73411；不据此判断 LTR 为真实 Windows 编译器参数顺序。仍低于稳定基线，不发布 v0.25.44。优化前聚合测试因逐场结果无法输出且性能较慢中断；最终矩阵按场调用同一 driver，按完整完成的单场记录，不计中断试跑。逐场输出可避免把未完成的测试记为通过。

## 下一阶段：FishTypePet 状态机

已在真实 `FishTypePet.cpp::Update` 330–342 行定位明确差异：普通宠物 movement state timer 自增并在 >20 后消费 mSeed%10，条件命中再消费 %9；`Fish::Init` 初始化 movement timer=0 和 Rand()%10 的 movement state。当前 Web `SwimmingPet.wander` 使用 age%40 后两次 roll 来修改 vx/vy，且上轮初始化未存储全部 movement state。仅比较 timer 尚不足以复刻宠物运动（原版另有状态重选条件与边界逻辑）。建议优先迁移 Tank4 支持的四只宠物的普通无入侵运动和 RNG 消耗，建立真实 C++ 对照，再补入侵、宠物繁殖及死亡等状态，继续使用本轮真实调度追踪。完整游戏一致性必须取得独立原版 Board 连续运行轨迹，不能以局部 harness 代替。

## 复现

使用本包的协调 PopLib/WinFish 候选，安装正确依赖并分别构建。先 PopLib，再 WinFish。两仓库 patch 分开应用，主项目 gitlink 需要匹配 PopLib 候选提交。测试：
```
# 在 PopLib 根目录
node --test tests/native-live-widget-order.test.mjs
# 在 WinFish 根目录
python tools/qa/native-widget-oracle.py --native-source /path/to/WinFish-master/source --poplib-root /path/to/poplib-web --out /path/to/gcc-widget-evidence --compiler g++
python tools/qa/native-widget-oracle.py --native-source /path/to/WinFish-master/source --poplib-root /path/to/poplib-web --out /path/to/clang-widget-evidence --compiler clang++
node --test tests/native-widget-tank4.test.mjs tests/native-widget-order.test.mjs
node tools/qa/trace-native-widget-tank4.mjs > widget-trace.json
node tools/qa/native-rng-matrix.mjs . matrix.json --widgets
# 独立运行两个新模式，或分别用 --widget-rtl-only / --widget-ltr-only
node tools/qa/native-rng-matrix.mjs . widget-matrix.json --widgets-only
```
MSVC 未实测。正式构建默认仍为旧模式。
