# Tank 4 原版 Oscar 实验候选

## 范围与基线
从 `6f61e42`（Board 终止结算实验）继续开发。新增 `native-mt-tank4-oscar-experiment`，限定普通 Adventure 4-3/4-4 与既有 Prego/Blip/Amp/Gash 宠物范围。稳定版 v0.25.43 与之前实验模式保持原样，PopLib 不变。不要求本机执行任务。

## 源码迁移
- `Fish::Init` 六次全局 Rand；`Oscar::Init` 在 Board mSeed 上额外抽取饥饿值；`Board::SpawnOscarBought` 坐标使用显式 RTL/LTR 参数求值、下落速度 23–27、入水 y=40、BoughtTimer 45–54、影子抽取；购入后的 Grow/Splash 及栏位解锁保留。
- 普通 Oscar 继承 Fish::Update，通过独立虚函数规则处理饥饿与捕食。共享已迁移的运动、动画、随机状态变化、购买入水气泡、死亡后 deferred update tail。Oscar 下边界 360；Web size 仍为 0，参考侧映射 native TYPE_OSCAR=5。
- `Oscar::FindNearestFood` 按列表顺序、整数距离与严格小于选最近小古比鱼；正常冒险猎物 mVirtualTankId=-1、mCanBeEatenDelay=0（VT 例外不迁移）。捕食用连续 Oscar 中心与整数 Widget 猎物位置；内外碰撞分开，最多吃一条。入侵期间可捕食，不扣饥饿，不产币。进食 `max(hunger,300)+900` 上限 1300，重置 speedy，饥饿淡入淡出、即时从活鱼列表移除，不产生死鱼。
- `Oscar::DropCoin` 使用基类初始化的产币间隔，钻石生成坐标为先前 Widget mX+5,mY+10。
- `Oscar::OnFoodAte` 的默认 `m0x882=true` 捕食碎片：Board seed 产生数量 2–4，逐个抽取坐标，在 20 个 Shot 上限以内生成透明度 50–249；满额仍抽取尝试坐标。普通 Oscar 碎片使用模拟状态与 live widget 投影，寿命 11 次更新，保存/恢复以及渲染接入。其他 Shot 类型仍映射原有 Web 表示，不是完整 native ShotList。
- 原版 `Fish::Init` 正向 mVX 未显式赋值，`Shot::Shot(int,int,int)` 先读取 mShotType 再赋值。两处明确采用零初始存储的实验假设；尤其 Shot 的实际未初始化值可能触发额外的 Board 抽取及延迟。原版完整运行仍待证实。未把该假设当成 MSVC 事实。
- 非普通/VT、异食、命名鱼、特殊属性、Relax、鱼歌、精确原生音效与阴影/碎片/所有对象调度仍超出范围。C++ oracle 采用真实函数体加最小对象外壳；Chomp 音频、Coin/Death/Widget callbacks 以 scoped 对应模拟，不执行完整游戏。Board 渲染接入未做浏览器验收。

## 验证
`python -S tools/qa/native-oscar-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang 同理）。实际源码锁定 12 份 SHA-256。GCC RTL 与 Clang LTR 各 580 个隔离场景，24,441/24,441 行、12,238 个双流随机原始输出、486 个回调事件、312 个入水气泡一致，最大浮点绝对误差 0。每个场景调用真实提取的 Fish::Update 及 Oscar 虚函数、Shot 构造和更新、GameObject 和 Bubble 相关函数，和实际 Web Tank1Model.createNativeOscar/updateFish 对照；猎物位置及战斗标志由相同测试输入提供；Shot 更新固定在 Oscar 后，完整动态 Widget 顺序并未原生实跑。C++ `Fish::Init` 和 `Oscar::Init` 依原构造调用顺序执行，非完整构造函数及原始对象分配环境。

`node --test tests/native-oscar-tank4.test.mjs` 7/7。包括 14 组实际购买双流抽取专项、严格捕食、入侵期、Shot cap、死亡尾部及钻石位置、实际 live 调度寿命、快照恢复和模式隔离。历史选定模型测试 99/102（三个原有失败断言保留，无新增失败）；PopLib 6/6。模型实际编译执行，既有 10 条传递 UI 诊断，无 gameplay 诊断，完整 PixiJS 前端构建和浏览器验证未执行。

固定输入：重放新模式 48 次；与上一轮的真实 Web 轨迹 314,620 条记录逐项相等（仅移除新 experiment 元数据标识），全部早期首次进食、出生、母鱼死亡、点击及终止边界不变。该证据为 Web-to-Web；固定输入范围不覆盖 Oscar 购买。
完整自动玩家矩阵：同一既有自动玩家、两关、四种子、两投食策略。
旧 guppy RTL/LTR 各 16 场重跑，32/32 结果对象与上一轮完全一致（含 traceHash）。
新 Oscar RTL/LTR 各 16 场，共 32 场，32/32 胜负保持一致。16 场 above 胜局均购买 Oscar 与 Ultra，16 场 legacy 失败局均未购买 Oscar；legacy 的结果、时间、覆盖统计不变，仅 traceHash 变化（新算法标识和新增空 Shot 快照字段使存档哈希不同）。胜局轨迹发生变化，不证明原版通关率改善。

|模式|legacy|above|合计|
|---|---:|---:|---:|
|v0.25.43 历史稳定数据|7/8|8/8|15/16|
|本轮复核 guppy RTL|0/8|8/8|8/16|
|本轮复核 guppy LTR|0/8|8/8|8/16|
|新 Oscar RTL|0/8|8/8|8/16|
|新 Oscar LTR|0/8|8/8|8/16|

旧投食策略退化未解决；不得据此宣称完整原版一致。真实 native Board 连续运行轨迹仍为 0。正式稳定版不合并、不发布、不远程推送。

## 复现
- 专项：上面的 oracle 命令及 node test。
- 矩阵：`node tools/qa/native-rng-matrix.mjs . report.json --oscars-only`；父模式 `--guppies-only`。
- 固定输入：`node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --oscar`；`python -S tools/qa/native-oscar-replay-check.py --old <上一轮 web-traces> --new <本轮目录> --out compare.json`。
- 新模式通过 `makeNativeOscarRandom(seed,globalSeed,order)` 选择，不默认启用。旧实验快照仍按其算法标识恢复；本模式快照要求 Oscar 动画速率和粒子状态字段。

下一阶段迁移 Ultra 的独立捕食与体型相关边界、碎片共享上限、珍宝产出机制，再检查硬币与其他经济对象。保持本机验证为可选，不在缺失完整 native Board 证据时调整自动玩家以恢复历史通过率。
