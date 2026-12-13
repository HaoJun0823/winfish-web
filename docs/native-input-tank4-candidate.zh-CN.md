# Tank 4：原版战斗输入与金币重叠转发实验候选

## 1. 基线与范围

从 `48898c9`（Protection 候选）继续。新增独立模式 `native-mt-tank4-input-experiment`，通过 `makeNativeInputRandom(seed,globalSeed,order)` 显式启用，继承 Protection/Bilaterus/Ground 等既有专项机制。范围为普通 Adventure 4-3/4-4，限既有 Prego、Blip、Amp、Gash 宠物组合。稳定版 v0.25.43 不变。旧模式保留其输入行为和旧快照字段；PopLib 未修改。未合并、未发布、未远程推送，无需本机测试。

本轮实际迁移普通 Board 单击、Coin 重叠转发、普通鱼体点击、按住投食/射击、相关食物/激光构造时序和持久化输入状态。不是完整原版 Windows WidgetManager 输入分发、所有特殊宠物/游戏模式或完整原版 Board 的移植。

## 2. 原版源码核对

准确源码位置及归一化 SHA-256 见 `source-input-audit.json` 和双编译器报告。

### Coin::MouseDown

`Coin.cpp:547–650`：
- 负点击数先调用 `Board::CheckMouseDown(mX+x,mY+y)`，不收取金币。
- 正点击先拒绝特殊未成熟花生、note 或已拾取对象（普通 Tank4 不产生前两者）。
- 若存在普通敌人、Bilaterus 或 List1 导弹，先用金币整数 Widget 原点加局部点击坐标进行 `Contains`，依次检查 List1、普通敌人、Bilaterus 活动头。`Widget::Contains` 是左上闭、右下开的整数矩形；不是敌人精确受击判定。
- 命中重叠且 `gUnkBool04` 未置位，设置 guard，调用 **`Board::MouseDown(x,y,1)`（金币局部坐标，不是全局坐标）**，返回后清 guard，然后开始实际金币拾取及音效。这不是按常规交互预期“同时击中后面的敌人”。本轮保留该差异，不擅自改为世界坐标。
- `nativeInputCoin` 以生产整数坐标和真实敌人/导弹状态实现该路径，使用 try/finally 保持 Web 重入 guard 的清理；实际 pickupNativeCoin 和 deferred-credit 机制继续沿用 Coin 专项。
- 右键普通范围不含 Presto，源 `CheckMouseDown` 在 Unk08 未被宠物拦截时播放 TAPGLASS。金币和鱼体接收者可以直接转发负点击；Board 背景则仅 y>40。本轮在模型接收者层实现；平台顶栏及浏览器右键路由仍沿用现有 UI。

### Board::MouseDown

`Board.cpp:1469–1603`。普通 Adventure 分支保留整数坐标和源判断顺序：
1. 正点击首先比较上次激光坐标的平方距离；feedDelay>0 且距离平方>2500 时清零。等于2500 不清。负点击不进入此分支。
2. 获取三个活动列表是否非空，Bilaterus 与普通 Alien 分开。Bilaterus 且 y>40：逐个 Shoot，首次 true 停止，随后生成一枚激光并设置激光 latch / 起始计数。
3. 若普通 Alien 非空且第一只为 Gus：仅 x=31..586、y=61..379 投食，初始不扣钱；通过原版 `FoodDroppedAtAlien` 判定 20 tick 延迟。Gus 使用整数 Widget 中心，严格 `cx<x+75 && cx>x-35 && cy<y+75 && cy>y-35`，不等于原来整个160×160矩形。混合 Bilaterus/Gus 可同时触发激光和投食 latch。
4. 普通非 Gus 敌人且 y>40：先遍历普通 Alien::Shot，再遍历 List1 Missle::Shot，生成激光、设置 latch、请求 Zap 并返回。普通 Alien::Shot 只在致死时返回true；非致死命中仍继续遍历，所以重叠敌人可能同一次点击均受伤。Bilaterus::Shoot 和 Missle::Shot 按各自已验证的返回语义停止。
5. 只有 Bilaterus+List1 时，直接点击只处理 Bilaterus，不遍历导弹；只有 List1 时 y>40 执行导弹扫描和激光。
6. 无敌人且无导弹的背景投食要求 x>30,x<587,y>60,y<400，feedDelay<=0；普通扣5或已购药剂免费。扣款可使用已经点击但尚未完成飞行到账的金币。调用 DropFood 后即设置投食 latch，即使容量拒绝了本次生成。
7. 普通粒子 SpawnShot 有总数20限制；SpawnLaserShot 是独立入口，不检查容量。两类激光和受击粒子生成顺序在 oracle 输出中实际比较。没有在此轮把所有 Shot 列表合并成单一队列。

### Fish/Breeder 点击、食物和连续输入

`Fish.cpp:583–625` / `Breeder.cpp:461–503`：
- 普通 guppy/Breeder 可接收正点击。无敌人和 List1 时，局部整数点加鱼连续坐标；符合边界则先检查特殊 snot 拾取再 Buy。普通范围无该特殊食物，既有 snot 接收者继续保留在模型投影层。投食 x=int(absX)，y=int(absY-10)；局部 x/y 均在10..70含边界时 delay=(70-y)/2 向零取整，否则0。
- 此路径没有 Board 背景的 feedDelay 检查，也不会先重置该延迟；即使有药剂仍执行 Buy。保留原版这两条路径的不同。
- `Board::DropFood` 先检查容量；普通非药剂、无敌人时将5退回并限制余额9999999，拒绝时不构造食物、不抽随机数。Gus 直接投食免费，容量拒绝不退款。实际 Food 构造抽 seed%2+3 作为帧周期。普通非药剂 DROPFOOD 资源3 tick冷却；药剂分支不播放该普通音效。源普通食物mVX初始-3但普通下降分支不应用横向移动，Web继续用已验证的普通Food运动投影，不引入新横向漂移。
- `Board::Update:803–849` 使用尚未递增的 `mGameUpdateCnt`；`Unk01=mFrameTime*mGameUpdateCnt`，`WinFishApp.cpp` 固定frameTime=28ms。两条独立 latch：左键保持时，投食须经过严格>200ms，计数可整除16-foodLimit、坐标在31..586/61..399并Buy(false)，使用固定20 tick延迟；武器>11、严格>100ms、计数可整除11-weapon/2、y>40时，按 Bilaterus→List1→普通Alien 顺序扫描，生成一枚激光并Zap。两条持续分支均不更新时间戳，不重新根据当前战斗情况分类。连续投食即使Gus也执行Buy，不是单击Gus免费路径。
- `NativeInput.ts` 实现源 receiver-level 状态机，`Tank1Model.nativeInputWorld` 使用已验证实际 hit/remove/food/sound 方法。读取动态列表而不是冻结敌人遍历。`tick()` 的 held阶段传入tickCount-1以投影源未递增game count。资源冷却继续使用现有Board tick投影。`Unk12`、入侵开始、暂停、MouseUp等清 latch；战斗结束在已经进入的点击中只清新模式 feed/laser 标记，保留该物理指针记录，让源后续分支能继续arm。
- `pointerDown` 以既有模型 topmost coin/pet/food/fish 投影选接收者：普通范围 Coin 层在先，和平期间可点Amp、鱼体，战斗时通常以Board为接收者（源SpawnAlien/Unk14(false)会隐藏普通鱼的鼠标可见性）。尚未精确复刻每个新生或新购 Widget 的 mMouseVisible、全部动态 sibling 排序和鼠标捕获。直接 `shoot` 是 Board 正点击的显式战斗入口；直接 `dropFood` 是已有测试/调用者使用的投食入口，和平时映射鱼体或背景点击，Gus时走Board；不凭空制造物理按住。现有矩阵调用顺序和坐标不改。显式 auto 参数保留独立 helper，不声称等同所有平台输入路径。
- Snapshot 新增 nativeInput {lastLaserX,lastLaserY,foodAt,laserAt,dropSoundAt}；数值范围验证，旧模式拒绝新字段。原版 lastLaser 两字段未找到初始显式赋值，本实验按零初始化；正常首次激光后遵循源赋值。物理按住/latch、重入 guard 不存档，恢复后释放物理输入，沿用Web存档安全规则。这是有意的Web约定，非原版二进制存档复刻。

## 3. 真实源码对照

`tools/qa/native-input-oracle.py` 固定41份归一化真实源码 SHA-256，沿用先前实际原版 C++ 提取和最小平台外壳。在真实 native Board::MouseDown/MouseUp、Coin::MouseDown/GetValue/ctor、Fish/Breeder::MouseDown、Board::Buy/Unk10/Unk11/DropFood/SpawnLaserShot、Widget::Contains、Food ctor、Shot 两个 ctor、实际 Board::PlayZapSound/PlayPointsSound/PlaySample/CanPlaySound、Alien::Shot/FoodDroppedAtAlien/Remove、Bilaterus::Shoot/TakeHit/Die/Remove、Missle::Shot/Remove 等函数上执行；held阶段直接提取 `Board::Update` 的两个源分支，不重新手写参考算法。沿用固定原版 MTRand 32位修正（原 Windows unsigned long=32bit）、Shot读前赋值零存储约定。所有这些函数的未覆盖模式分支不被当成已验收功能。

fixture 中目标位置、血量、速度、受击状态等显式固定；实际 native Bilaterus构造和导弹构造初始化相同 fixture seed；开始测量前独立重置两条MT。OS窗口/UI、Shadow、对象容器/安全删除、尸体和声音设备使用最小映射，固定输入接收者而非真实 WidgetManager。Web侧使用真实 `Tank1Model.nativeInputWorld` 及生产路由内核、实际金币、攻击/死亡、导弹、Food构造和资源冷却回调；记录激光与普通粒子的实际插入顺序。没有在测量时模拟自主鱼类运动或完整Board更新。

最终GCC RTL和Clang LTR各1,048场景、3,712/3,712条记录：
- 522组 Board 正点击、260组金币正点击、56组guppy和56组Breeder正点击；
- 100组按住分支（连续20次检查），6组背景负点击，另48组金币/鱼体负点击。
- 每种编译器2,839次Board seed、194次全局Rand、60个映射死亡产币/导弹移除事件、全部映射坐标/血量/速度/计时/食物/粒子/声音及顺序匹配，最大浮点误差0。
- 初次1,000场景有3条导弹发射状态下Ulysees受击速度差异。原因是测试适配器给nativeGround.special赋值却没有同步生产launchFlash（正常模型会同步）。修正fixture使同一个已知原版状态映射完整后，原1,000场景3,664条全部匹配；随后追加48组负点击，最终重新执行两个编译器1,048场景全匹配。未改原版受击内核或删除差异用例；保留初次差异报告。Windows真实MSVC参数求值顺序未新增确认。

新增21/21实际模型专项测试：真实指针入口局部转发、整数边界、guard、负点击、非致死重叠与致死停止、Bilaterus/普通/导弹分支、Gus边界及混合latch、背景/鱼体延迟、容量退款、pending money、冷却、激光超cap、实际tick连续投食/射击、连续扫描顺序、snapshot和旧模式隔离。开发期间存档负测试发现缺少新字段完整验证，加入验证后重跑全部通过。历史及新增模型测试219/222，原三项失败断言未改，无新增失败；PopLib6/6。模型TS编译执行，既有10条传递UI诊断，无gameplay诊断。完整PixiJS客户端构建和浏览器验收未执行。

## 4. 回归矩阵与固定重放

固定输入开局48/48实际重放全部与Protection一致（314,620条记录，除实验标识外完全一致，summary也一致）。这里未进入首轮战斗，不能证明战斗输入已完全一致。

同一个自动玩家、四种子、两关、两种投食策略。Protection 32场与上轮32/32完整结果对象一致（含traceHash），Input 32场；最终源码各再次32场，与首次结果各32/32完全一致。共128场完整矩阵。新旧31/32胜负相同，9/32结束tick相同。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定数据 | 7/8 | 8/8 | 15/16 |
| Protection RTL | 0/8 | 8/8 | 8/16 |
| Protection LTR | 0/8 | 8/8 | 8/16 |
| Input RTL | 0/8 | 8/8 | 8/16 |
| Input LTR | 1/8 | 8/8 | 9/16 |

新增胜局4-3 seed65537 legacy LTR，20398 tick gameover（余额50）→81914 tick win（余额1205），实际购买Ultra、捕食24次、拾取50珍宝。17个新模式胜局全部覆盖Ultra购买/捕食/珍宝收取。above胜局平均结束tick RTL27899.8→28216.5，LTR29386.5→28793.1。未调整玩家策略、验收门槛或已验证运动参数；未定位这一胜局的单一因果变化，不把相关性当作某个输入修正单独解决问题。legacy仍有回归，不发布/合并正式版。

## 5. 限制与后续

完整Windows原版Board连续运行数仍为0，原版完整WidgetManager输入/捕获、逐对象鼠标可见性、真实对象指针遍历、真实Update/Draw节拍、影子和延迟删除仍是此前限制。本轮的模型receiver选择和物理输入恢复约定不是源平台事件的全量复刻。完整Board暂停期间Widget时钟仍未迁移，声音计时使用已存在的model tick投影；lastLaser初始化采用显式零值；未映射余额不足的m0x450界面闪烁、特殊pet鼠标交互、Coin的花生/note/bonus/VT分支、Cyrax/Challenge、普通范围外的snot及药剂的完整食物碰撞。Coin/Board负点击专项只覆盖普通无Presto场景。浏览器的右键入口和鼠标捕获仍需要完整客户端验证。原版绘制、真实内存生命周期、死亡统计和DeadFish等未完全移植。新模式保持独立，不宣称完整关卡一致。

下一轮建议处理 **统一 Shot 队列和实时调度**：原版普通粒子、激光、Oscar/Ultra捕食粒子、导弹轨迹及Amp放电均属于同一 `mShotList`，生成和移除立即影响容量与更新顺序。目前Web仍按三组容器投影，激光超过20虽已保留但真实列表顺序未统一。核对 Shot::Update 各类型帧计数、延迟、Move、渲染及Board::SortGameObjects/实时Widget游标；把创建顺序、容量、同帧创建/移除、snapshot、渲染一起验证。之后再优先迁移DeadFish/Shadow与普通死亡完整副作用。仍以独立C++对照+实际游戏回归作为验收，不为了legacy通过率改已证明的规则。

## 6. 复现

- `python -S tools/qa/native-input-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `node --test tests/native-input-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --input-only`；父模式 `--protection-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --input`
- `python -S tools/qa/native-input-replay-check.py --old <上一轮fixed-protection> --new <本轮fixed-input> --out compare.json`

证据ZIP保留最终双编译器实际提取C++、输入及逐记录输出、源码哈希、初次fixture差异报告、四次关卡矩阵、48次固定重放、源码审计、测试日志及复现脚本。独立复核旧轨迹需要Protection evidence.zip的fixed-protection。编译二进制不作为发行文件。
