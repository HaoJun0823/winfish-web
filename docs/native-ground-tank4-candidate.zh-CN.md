# Tank 4：Destructor / Ulysees 与普通导弹实验候选

## 1. 基线与适用范围

从 `2911fd8`（Swimmer 实验候选）继续。新增独立标识 `native-mt-tank4-ground-experiment`，显式调用 `makeNativeGroundRandom(seed,globalSeed,order)` 启用，继承之前 Swimmer、Gus、Invasion、Coin 等实验路径。仍限普通 Adventure 4-3/4-4 及既有 Prego、Blip、Amp、Gash 宠物组合。正式稳定版 v0.25.43 不变；旧实验模式保留旧行为，PopLib 未修改。未合并、未发布、未远程推送，不要求本机测试。

本轮为两种地面敌人普通运动、攻击目标、发射计时、普通追踪导弹和能量球、受击、关联移除与地面敌人残骸生命周期的专项迁移。不是所有导弹子类或完整原版 Board 的移植。

## 2. 实际源码机制及接入

- 新增 `NativeGround.ts`。Destructor 初始生命150、速度除数1.2；Ulysees 生命220、速度除数3.5；初始装填75、后续 seed%50+150，沿用原版出生计时15、追踪计数100。`Tank1Model.spawnNativeInvader` 保存真实构造运动状态和 Widget 坐标。地面敌人每次更新不搜索普通鱼类来追赶；采用原版四个目标横向速度状态（0、2=-1，1、3=+1），按两个独立比较±.1调整；特殊计数为0时运动状态计数超过20抽取 seed%10，成功再抽 seed%4。保留初始运动状态4..9不改变目标速度的行为。不强行把x边界改成旧 Web 的10/480反弹。Ulysees 额外按当前动画 cel%5 调整横向速度，特殊动画期间限制到±.1；保留原版80计数游动、20计数转身、40计数蓄力动画。
- `Alien::FindObjectToShoot` 从整数 Widget 中心找最大平方距离，合格目标须非 VT、无保护计数、无已关联导弹，距离严格大于已知最大值（同距保持第一，零距离不选）。Web 目前使用既有 livestock 顺序投影 native std::set<GameObject*> 指针顺序；真实 Windows 堆对象顺序尚未还原。新增 `nativeMissileProtection` 保存普通母鱼所生幼鱼150、Prego所生幼鱼40的保护计数，在实际鱼更新阶段递减；**本轮只让地面敌人的目标选择使用该计数**，此前普通捕食、Oscar/Ultra 等尚未统一此字段。特殊虚拟鱼缸食谱和其他宠物出生不在范围。
- Destructor 在装填计数严格大于 reload 时，以旧 Widget 坐标和当前横向速度符号发射，右向偏移(90,-35),(105,-30),(120,-25)，左向(-10,-35),(-25,-30),(-40,-25)；每次新建导弹后重新寻找未锁定目标，最多三枚。发射时 `missleLaunched` 内层变量遮蔽外层变量，故实际不设置外层10 tick特殊动画；保留原样，即使没有合格目标也重置计数和抽下一装填阈值。
- Ulysees 在 reload-15 检查目标：若正在转身，计数减2；否则无目标时清零，有目标时设特殊计数40；超过 reload 后发射最多两枚能量球，右向(70,-24),(78,-16)，左向(10,-24),(2,-16)，发射后抽取新 reload。两个敌人的发射位置都使用本次 Move 前旧 Widget 坐标，而不是积分后的坐标。
- 地面敌人 `Alien::Shot` 使用严格连续160×160命中与10 tick受击计数；伤害=weapon*2+2，普通受击请求type2粒子和HIT，只有非特殊动画时按射击X的60/100阈值施加横向±3*speedMod冲量。保持源代码返回值为致死与Web公开API accepted的区分。普通击杀产生钻石、普通死亡粒子、残骸；残骸按原版地面种类在y>280时先截回280再积分，新增残骸种类与渲染映射。未引入额外“死后攻击”近似。
- `Board::SpawnMissle` / `Missle::Missle`：每枚有目标的导弹/能量球初始vx=vy=0、动画1、保护15、速度除数.8；全局 Rand()%4 生成 variant。保留整数 Widget 与连续位置、实际目标引用。目标是否附着以模型活动导弹列表和对象身份表示，而不是存储冗余反向引用。保存时拒绝重复锁定、已死或不属于活鱼列表的目标。
- `Missle::Update`：先检查目标关联、追踪和碰撞，再限制普通飞行区域x=10..550/y=95..370，再积分、递减保护、Move；速度调整使用源代码有序分区与速度上限，Ultra 的中心偏移80及不同区域阈值。经典导弹在正常运动后每次 seed%3 判定烟雾，成功以整数位置、当前速度和两次seed%5计算type8粒子位置（按RTL/LTR参数顺序）；实际纳入共用20 Shot容量和粒子生命周期。经典导弹按16方向动画，能量球cel=(cel+1)%5。
- 普通命中鱼类以导弹连续中心+40测试原版严格内点：普通鱼x/y+10..70，Ultra x+8..140/y+4..140。经典导弹点击须在严格+10..70且保护归零才移除；移除先消耗爆炸副作用，再请求type2击中粒子。能量球即使保护尚在也接受命中并请求type2，只有保护归零才按原版公式设反射速度（含最小1或-1的两次有序比较），支持反复击打。反射仍保留原目标关联。
- 反射能量球先查普通 AlienList，排除恢复态 Psychosquid，使用整数敌人坐标与严格+30..140/+10..150边界，扣30生命、设hitFlash10，若致死先执行敌人死亡，再移除球。接着检查 Bilaterus 活动头，源代码使用球+25中心，扣30；当前只映射现有近似双头怪的活动头/伤害结算，**完整 Bilaterus::Die 不在本轮证明范围**。未撞中敌人时，原版按 guppy、Oscar、Penta、Ultra、Grubber、Gekko、Breeder 各列表最多杀一条碰撞鱼，保持球的运动直到移除条件发生。Web 映射普通鱼死亡和关联清理；原目标死亡引起球移除后停止后续该球的运动，避免已删除对象再次更新；原版延迟删除后继续执行的边缘副作用未承诺完全等价。普通反射球越出[-20,580]×[45,380]时移除。
- `Missle::Remove` 清除关联，移除后检查战斗结束；有剩余导弹时入侵计数保持冻结。能量球额外EXPLOSION4，再请求EXPLODE；2..4个爆炸粒子请求按原版参数顺序抽取，拒绝创建仍消耗调用参数随机数。新模式保存MISSLE/UNLEASH/EXPLOSION4/DIE的3 tick资源冷却，复用已存在EXPLODE、HIT和其他普通运行声音路径。鱼类死亡音效仅映射资源名和冷却，未迁移物种动态音高；鱼类残骸完整native DeadFish运动仍为既有近似实现。
- Ground实验路径的地面敌人、导弹、残骸和type8粒子接入已有实时widget顺序投影。普通鱼的关联导弹在已映射死亡路径释放；其他此前捕食/移除路径的遗留关联在导弹Update/clearMissiles兜底清理，不宣称每个真实RemoveFromGame调用点及原版对象安全删除顺序都已恢复。渲染源码添加地面残骸图像和整数敌人位置、type8烟雾图像；未做完整客户端或浏览器测试。沿用旧投影激光生命周期和粒子池，不宣称统一原版所有Shot对象的插入/排序。
- 新存档字段 nativeGround、nativeMissile、nativeGroundSoundAt、nativeMissileProtection，以及地面残骸类型、Ulysees swim计数，只在新模式启用。旧Ulysees快照继续省略旧模式不保存的swim字段，保持此前快照/轨迹哈希不变。

## 3. 真实原版函数专项对照

`tools/qa/native-ground-oracle.py` 锁定20份源文件 normalized SHA-256，实际编译提取 Alien::Update / Shot / FindObjectToShoot / TankHasFish / AlienUnk01 / UpdateAnimations / Remove 及相关辅助方法；Missle ctor / Update / ChaseTarget / CheckCollision / Shot / Remove / OnFoodAte / IsTargetless / UpdateAnimations；Board::SpawnMissle、SpawnShot、声音、Unk12、气泡及DeadAlien相关方法；真实MTRand、Shot ctor/Update、Fish::RemoveFromGame和Fish::Die等。WinFishApp非Relax分支仍为明确投影。编译器探针确认本环境GCC RTL、Clang LTR，Windows unsigned long便携适配uint32_t。源代码不修改机制表达式。沿用固定native指针顺序的连续fixture分配、普通鱼类同结构代理与未迁移OS/声音设备/对象容器/coin drop/DeadFish生成的最小外壳；不执行真实Windows完整Board。测试固定猎物坐标和保护值，初始对象由独立fixture提供；部分测试从独立导弹状态开始。原版和Web分别执行确定性点击、实际ground phase、导弹、残骸及新粒子更新；该fixture相位顺序不是完整原版实时widget调度证明。初始其他Shot占用固定，气泡只对照生成而非全池更新。

GCC / Clang 每种584场景，88,160/88,160逐步记录一致，60,323次Board seed原始输出、2,108次全局随机输出、705个映射鱼类移除和产币事件一致，最大浮点绝对误差0。对照实际 Web Tank1Model.tickBoardAlien / shootNativeBoardGround / spawnNativeMissile / tickBoardMissile / removeNativeMissile 等路径，以及实际粒子更新；导弹点击调用实际shoot路径所用共用函数。初始GCC对照有一条事件列表次序差异：原版同tick按执行顺序移除两个目标，旧测试适配器却按fixture索引倒推事件顺序；改成实际Web回调调用顺序记录，最终双方全匹配。保留初始差异报告，不混入最终统计。此处明确不包含全部反射球/Bilaterus组合及原版未映射的延迟删除边界，也不是完整独立原版关卡。

新增 `tests/native-ground-tank4.test.mjs` 16/16，覆盖最远目标与严格同距、三导弹不同目标/旧坐标、蓄力和转身、目标全锁定、地面受击、两种保护规则、原版烟雾RNG、Ultra边界、反射伤害/友伤、关联释放和倒计时、Prego出生保护、实际live widget同帧更新、存档引用/非法状态及旧模式隔离。选定历史及新增模型测试165/168，原3个历史失败未修改断言，无新增失败。PopLib 6/6。实际模型TypeScript编译执行，既有10条传递UI诊断、无gameplay诊断；未完成完整PixiJS构建或浏览器验收。

## 4. 关卡回归

48次固定开局Web重放与上一轮Swimmer的314,620条已映射记录逐项一致，仅排除experiment元数据。固定开局结束在首轮入侵前，不证明整个战斗一致。

同一自动玩家、固定四种子、两关和两种投食策略。完成父模式32场、新Ground初始32场、最终模型32场及新增存档关联校验后的32场，共128场完整关卡。父模式32/32完整结果对象与上轮证据相同（包括traceHash）。三次Ground矩阵各32/32完整结果对象完全一致。新旧31/32胜负一致、19/32结束tick一致。一场原先失败的4-4 seed101 legacy LTR变为胜利，其他没有新增败局；未改变自动玩家或放宽通关条件。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43（历史稳定数据） | 7/8 | 8/8 | 15/16 |
| 复核 Swimmer RTL | 0/8 | 8/8 | 8/16 |
| 复核 Swimmer LTR | 0/8 | 8/8 | 8/16 |
| 新 Ground RTL | 0/8 | 8/8 | 8/16 |
| 新 Ground LTR | 1/8 | 8/8 | 9/16 |

4-4 seed101 legacy LTR：11,988 tick gameover→60,563 tick win，最终余额1090，36次Ultra摄食、62次珍宝拾取。17场胜局都覆盖Ultra购买、捕食和珍宝拾取。above平均胜局tick：RTL 27432.0→28000.2，LTR 27695.9→28358.9。4-3结束tick均保持之前结果，4-4有变化。上述为Web-to-Web证据，未因个别改善就宣称原版难度或legacy问题解决。正式稳定版仍不合并。

## 5. 限制和后续

完整Windows原版Board连续运行验收仍为0；MSVC参数求值顺序尚未新确认；此前鱼类正向mVX、Shot mShotType零存储假设、可用影子槽、Blip Draw副作用每active tick投影、对象指针顺序及完整对象管理边界仍保留。导弹类型仅普通classic/energy，不含其他MISSLE_BALL/骨节/头部投射物；Bilaterus反射命中仍使用近似头部模型；部分鱼类新生保护只用于地面敌人目标选择；鱼类死亡附着清理、DeadFish完整运动、资源音量/音高、统一Shot插入顺序和native完整输入优先级未彻底移植。完整客户端未构建、浏览器未验收，不进行正式发布。

下一阶段优先 Tank4-4 的 Bilaterus：先核对真实 `Bilaterus::Update`、`BilaterusHead::Update` 与六节 `BilaterusBone::Update` 的运动、目标、头部交换、受击与死亡顺序，建立独立真实源码对照；再处理与本轮反射能量球的组合碰撞。后续仍需统一新生保护、全部死亡附着管理和 Coin::MouseDown 的战斗局部坐标转发，不为了旧自动玩家通过率修改已验证参数。

## 6. 复现

- `python -S tools/qa/native-ground-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `node --test tests/native-ground-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --grounds-only`；父模式 `--swimmers-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --ground`
- `python -S tools/qa/native-ground-replay-check.py --old <上一轮 fixed-swimmer> --new <本轮 fixed-ground> --out compare.json`

证据包含最终实际提取C++、独立输入、逐步native/Web输出、源码哈希、编译及测试日志、初始适配器差异报告、四次完整关卡矩阵、48次固定重放和复现脚本。独立复核上一轮轨迹需上轮Swimmer evidence.zip中的fixed-swimmer。编译产物不作为发行文件。
