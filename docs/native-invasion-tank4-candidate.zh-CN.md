# Tank 4：Board 入侵预警及敌人生成实验候选

## 1. 基线与范围

从 `7372461`（Coin 实验候选）继续。新增独立的 `native-mt-tank4-invasion-experiment`，通过 `makeNativeInvasionRandom(seed, globalSeed, order)` 显式启用，继承之前 Coin、Ultra 等模式。范围仍为普通 Adventure 4-3/4-4 与既有 Prego、Blip、Amp、Gash 宠物组合。

正式稳定版 v0.25.43 不变，旧实验标识和快照保留原行为；PopLib 不改。本轮不合并、不发布、不远程推送。用户不需要进行本机测试。

## 2. 迁移的源代码机制

- `Board::Update` 的普通入侵阶段：只有 AlienList、BilaterusList、MissleList1 都为空才递减倒计时；预警发生在275，生成发生在<1。生成当帧将计时重置为3000，而非敌人死亡时再次重置。原有 Web 清除最后敌人/导弹时的36 tick 喂食延迟与 held-input 清理映射保留；完整原版鼠标捕获和 Widget 输入调度尚未迁移。
- 原版预警无论敌人数均按 Board seed 顺序抽取 crosshair1X、crosshair1Y、crosshair2X、crosshair2Y，范围分别20..469、105..299。此前 Web 单敌人只抽两次。原版初始入侵预期为4-3 Gus、4-4 Bilaterus，后续4-3在 Gus 和 Psychosquid+Balrog 之间、4-4在 Bilaterus 和 Destructor+Ulysees 之间选择。
- `Board::Draw` 尾部不是纯表现层：Blip 存在且计时1..225时，直接令 mCrosshair1Y=280；若预期类型11，还令 mCrosshair2Y=280。将此副作用确定为每个有效 Board tick 一次，作为明确的确定性投影约定，不依据浏览器绘制帧率。保留无 Blip 的坐标；地面 Alien 构造仍强制 y=280。原版实际暂停/重绘频率和时钟关系未验证。本轮不把这一约定宣称为所有 Windows 绘制行为等价。
- 正常预警文本、Bilaterus TYPE-II 文本、消息寿命274，以及4-4双敌人在倒计时100的单次 `JUST KIDDING. ONLY TWO!` 文本；保留 Board 35 tick 的入侵过渡计数 flash 和 wave count。音乐服务、颜色和绘制表现、实际 flash 渲染仍为未迁移/映射范围。
- `Board::SpawnAlien` 的组合类型递归顺序：10 = Psychosquid 后 Balrog；11 = Destructor 后 Ulysees。完成所有生成后才消耗下一轮入侵选择 RNG。普通构造根据 Board seed %2 选择 ±3 的初速度（prev±1），再 %10 选择运动状态，初始动画帧1、出生计数15、对应原版血量和 speedMod；地面种类初始 y=280。普通敌人的传送门使用(x+30,y-40)，影子构造消耗一次 %5。当前影子模型与此前鱼类实验相同，**假设有可用影子槽**；完整原版40个影子上限、影子对象管理及回收尚未移植，本轮 oracle 的生成场景均低于该上限。
- `Bilaterus::Bilaterus` 按顺序初始化两个头，每头抽方向(%2)及初始移动状态(%10)，六个 Bone 各一次方向抽取，最后一次 &1 决定是否 ChangeHead。普通头部初始 vx 为0或-.1，vy=-.5；初始交换走真实 ChangeHead/BHUnk01，映射结果为交换 active/passive 并将两头 vx 置1.5。六节初始位置一致；双头怪传送门为 active head(x-10,y-70)，MakeShadowForGameObject 不产生普通影子。当前 Web 仍使用简化的 Bilaterus 身体跟随和攻击算法；尚未迁移头部及骨节的完整原版运动状态。头部/骨节尚未使用的初始抽取值只按顺序消耗，不宣称完整 native object 字段已经保存。普通敌人的初始移动状态中，Psychosquid 接入现有 idleMotion，其余暂未使用。
- 原版 AWOOGA、SONAR、RATTLE 用 Board::PlaySample 的每资源3 tick 冷却。新模式保存对应计时；正常单敌人及组合敌人的直接生成声效映射为实际源代码声名（Gus GUFFAW，Psychosquid ROAR3，Balrog ROAR，Destructor INTERFER，Ulysees ROAR2）。不宣称整个 Board 全部音效调用点共享计时都已迁移。
- 新增 NativeInvasionState 保存 wave、flash、单次文本标志及三种固定声效计时。复用原有侵略预期和两组生成坐标字段。只在新实验标识要求新状态；旧快照/模式无变化。

## 3. 真实源码专项 oracle

`tools/qa/native-invasion-oracle.py` 锁定15份源文件的 normalized SHA-256。从实际原版源码提取 Board::Update 对应 flash 和入侵分支、Board::Draw 的 Blip 尾部、Board::SpawnAlien、MakeShadowForGameObject、SpawnShadow、PlaySample；Alien 构造与 SpawnWarp；Bilaterus、BilaterusHead、BilaterusBone 构造、ChangeHead、BHUnk01、UpdateFollowPosAndVel、SpawnWarp；Shadow 和 Warp 构造。使用真实 MTRand，便携构建将 Windows unsigned long 明确为 uint32_t。声音设备、Widget 管理、消息显示、音乐及对象容器为明确的最小外壳；固定场景不执行真实 Alien::Update 或完整 Board::Update，采用每个有效 phase 一次 Draw 的约定。与实际 Web Tank1Model.tickNativeInvasionBoard 和 spawnNativeInvader（包括真实现有敌人对象及传送门事件）对照。全局随机流在此范围不应消耗，适配器对此有检查。

GCC / Clang 每种352场景，41,568/41,568条逐步记录一致，2,656次 Board seed 原始输出、480个生成敌人、480个传送门位置、604次映射声音事件一致。记录包括倒计时、两组坐标、预期类型、wave/flash、提示状态、原版对象构造后已映射的字段；双头怪比较头部及六节位置和映射速度，不比较未迁移的内部状态。测试覆盖预警、Blip、组合生成、初始化两种交换分支、暂停、三种列表阻塞、固定冷却边界、若干边界种子。测试中的初始坐标由独立 fixture 提供；从预警前开始的场景由真实源码和 Web 各自抽取。参考抽取结果与对照输入不是 Web 运行中导出的状态。源代码编译成功不等于完整 Windows 程序原生运行。

新增 `tests/native-invasion-tank4.test.mjs` 10/10：4次坐标抽取、Blip 副作用/冷却、单个及双个生成、双头怪独立构造、地面敌人和冻结/重启倒计时、提示/暂停、真实 Web Board 与 sibling 更新顺序、存档还原及旧模式隔离。历史选定模型测试127/130，原3条历史失败断言保持；PopLib 6/6。模型 TypeScript 实际编译并执行，仍有10条既有传递 UI 编译诊断，无 gameplay 诊断。未做完整 PixiJS 构建或浏览器渲染验收。

## 4. 固定开局及完整关卡回归

固定开局48次实际 Web 重放，与上一轮 Coin 的314,620条记录完全一致（仅排除明确的 experiment 元数据标签）。固定输入范围在第一次预警前结束，不覆盖真实入侵阶段；此为 Web-to-Web 验证。

完整自动玩家矩阵实际64场，旧 Coin RTL/LTR 各16场重跑，32/32完整结果对象与前轮一致（包括 traceHash）。新 Invasion RTL/LTR 各16场；32/32胜负保持一致，7场结束 tick 完全相同、25场变化。16场 above 胜局均覆盖 Ultra 购买、捕食、珍宝拾取。未更改自动玩家或测试标准。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43（历史稳定数据） | 7/8 | 8/8 | 15/16 |
| 复核 Coin RTL | 0/8 | 8/8 | 8/16 |
| 复核 Coin LTR | 0/8 | 8/8 | 8/16 |
| 新 Invasion RTL | 0/8 | 8/8 | 8/16 |
| 新 Invasion LTR | 0/8 | 8/8 | 8/16 |

新模式32场 traceHash 都变化（新标识及快照字段也影响哈希），26场覆盖统计变化、25场结束状态变化、23场 checkpointCount 变化。above 胜局平均 ticks：RTL 27753.1→26481.4；LTR 27744.6→27933.1。这是当前 Web 投影的结果，不证明原版难度、用时或胜率。由于原版预警随机流和坐标会影响后续战斗，变化不应被直接当作 regression 已解决。legacy 早期失败问题仍保留，正式稳定版暂不合并。

## 5. 明确未完成的边界与下一步

本轮为入侵与构造的 scoped 迁移，不是完整战斗调度迁移。此前未初始化的正向鱼类 mVX、Shot mShotType 仍采用已记录的零存储实验假设；此轮没有新增完整 native Board 连续运行轨迹，完整原版对照数量仍为0。实际 Windows C++ 参数求值顺序没有新证据，保留 RTL/LTR。

尚未迁移：原版 Alien::Update 连续运动、Gus 摄食与攻击、Psychosquid 变形、双头怪完整头骨更新、Missle 发射和对象销毁、敌人死亡时的气泡/碎片 RNG、完整影子容量、战斗时的 Coin::MouseDown 局部坐标转发、实际输入及音效共享计时。尤其 Coin 战斗重叠分支与 Board::MouseDown 的局部/绝对坐标关系在本轮保持旧逻辑，不声称已解决。下一阶段优先锁定 Gus 普通入侵的连续运动、食物/鱼类碰撞与死亡副作用（4-3首次入侵）；再逐个核对战斗输入和其他敌人，保持隔离试验。

## 6. 复现命令

- `python -S tools/qa/native-invasion-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang 同理）
- `node --test tests/native-invasion-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --invasions-only`；父模式复核 `--coins-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --invasion`
- `python -S tools/qa/native-invasion-replay-check.py --old <上一轮 fixed-coin> --new <本轮 fixed-invasion> --out compare.json`

证据包含最终实际抽取的 C++、所有场景和逐步输出、参考源码哈希、编译/测试日志、64场矩阵、48次重放及复现脚本。独立重复旧轨迹逐条比较需上一轮 Coin evidence.zip 中的 fixed-coin；不提供临时 native 可执行文件。全部最终验证数据与本轮提交对应，不混入中间调试失败的编译数据。
