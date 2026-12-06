# Tank 4：原版 Warp 与 Bilaterus 独立 Widget 实验候选

## 1. 基线与范围

从上轮 DeadFish/Shadow 候选 `0e5b15e` 继续，新增显式 `native-mt-tank4-warp-experiment` / `makeNativeWarpRandom(seed,globalSeed,order)`，继承此前全部实验模式。普通 Adventure 4-3/4-4 和 Prego/Blip/Amp/Gash 宠物选择范围不变。正式稳定 v0.25.43 `362c6a4`、PopLib 原实验提交 `6e7778c` 均不修改；没有发布、合并或远程推送。无需本机测试。部分早期附件已过期，所需上一轮Git bundle及原版源码压缩包均实际恢复，Git fsck通过。

## 2. 原版源码依据

### 2.1 Warp 独立对象

`Warp.cpp:13–22` 构造接收整数X/Y，100×220，mExistenceCounter=36，MouseVisible=false；不消耗随机数。`Update:24–37` 无Board/暂停立即返回，先UpdateCounters；旧剩余计数<1时RemoveWidget、SafeDelete、从Board列表删除，随后仍执行--。故timer=0仍为活动对象；第37次非暂停更新执行移除并把已脱离对象的timer设为-1。不能按36个经过tick直接删掉。

`Draw:39–46` 调UpdateFishSongMgr，WARPHOLE局部(20,0)，WARPGLOW局部(0,0)加法混合，最后恢复正常混合。frame=17-int(timer/2)。初始36时为-1，由真实Graphics::DrawImageCel拒绝非法cell。timer0对应frame17请求；真实资源上界由Graphics及资源元数据决定，并不人为把17钳成16。未取得真实WARPHOLE/WARPGLOW像素及完整资产参数，本轮比较绘制请求，并以明确的合成18帧资源验证真实PopLib指令。`Sync:48–52` 持久化剩余计数；Web使用既有JSON快照格式，不直接兼容原版二进制。

实际入口不是名为`Board::SpawnWarp`的函数，而是`Alien::SpawnWarp`（Alien.cpp:1361–1370）及`Bilaterus::SpawnWarp`（Bilaterus.cpp:281–287）。普通Alien以其构造后的整数Widget坐标+30,-40生成，Mini Sylv不生成；普通Destructor/Ulysees构造已将Y置280，不能直接用预警crosshairY。Bilaterus取主动头整数Widget坐标-10,-70。Board::SpawnAlien 5390–5455在递归组合入侵中依次创建两只敌人。每只普通敌人先构造、SpawnWarp（Board列表加入/Widget Add/BringToFront），然后将Alien加入Board和Widget列表，再MakeShadowForGameObject及最终Sort；Bilaterus构造先注册自身两个头和六个骨节，SpawnWarp后注册父对象，不创建普通Shadow。Unk14(false)为输入可见性副作用；现有Web普通战斗门控不等同完整native Widget可见性。

Board::SortGameObjects 1923–1935将Note、Warp排在Shadow/DeadFish/DeadAlien之后、Penta/Grubber/Food/活鱼之前。Warp生命周期与生成它的敌人独立，不因其死亡被删掉。Board::Update 877在每帧进入非暂停分支之前调用SortGameObjects；开局/生成/射击等其它路径也可触发排序。

### 2.2 Bilaterus 的兄弟 Widget

`Bilaterus.cpp:23–52` ctor独立注册两个头部和六个骨节。这八个是WidgetManager兄弟项，并不是普通child Widget树。`Bilaterus::Update:89–142` 负责全部运动：主动头UpdateHead，逻辑编号0..5依次UpdateBone，再被动头UpdateHead；头/骨的独立常规Update继承`GameObject::Update`（GameObject.cpp:75–78），只调用Widget::Update增加基础计数，不独立执行运动。head swap改变逻辑骨节顺序，不改变物理对象身份。

`OrderInManagerChanged:144–154` 是WidgetContainer::BringToFront/Back等的回调；父对象移动到前面后再BringToFront被动头、逻辑骨6→1、主动头。`ChangeHead:225–267` 交换主动/被动头和骨节逻辑索引、刷新已有运动状态及RATTLE；本身不调用排序。故同帧换头后但未发生下一次完整sort时，实际物理绘制顺序仍保留上次排序的对象顺序。`BilaterusHead::Die:519–540` 第一头死亡先SpawnMissle，ChangeHead，移除死亡头Widget，再将被动头指针清空；最终父对象Remove触发`RemovedFromManager:76–87`，移除仍附属的主动头、六骨和被动头。实际C++析构与SafeDelete的内存释放属于平台层，本轮映射其活动成员关系而非真实地址/析构时机。

## 3. 实际 Web 接入

新增 `NativeWarp.ts`：持久化有序 `nativeWarps`，整数位置及remaining（尺寸、鼠标不可见由普通固定类型语义表达，无独立可点击原版Widget对象实例）。Warp在实际model的spawnNativeInvader/warp入口创建，不再写ClassicEffects表现层状态。新模式保持源的Board入队先Warp再Alien再Shadow；普通Bilaterus不建Shadow。既有影子40上限与随机流规则仍执行。新模式tickBoardWarp实际加入实时调度、在生命周期到期立即删除和reconcile，完成最后--，独立于敌人存活及当前入侵。原有mode及其他游戏模式继续走ClassicEffects，不改变其快照或随机轨迹。

`NativeBilaterus.ts` 和 `Bilaterus.ts`：以头部原有kind=0/1作为稳定身份，骨节新增widgetId=2..7，构造完成时按原版逻辑反转后保持固定ID；每个part的widgetTicks独立计数。父对象持久化nativeBilOrder，表示上一次实际sort确定的物理顺序。新模式原本的`tickNativeBilaterus`仍负责运动与死亡，新增兄弟项只执行基础Update计数。父对象/头移除后从实际调度收集集合移除相应part，第一次死亡保留7项，最后死亡全部移除；不增加新的RNG调用。Board绘制按保留的物理顺序选择头/骨，普通Alien组在Bilaterus组之前；新模式补上骨节受击加法混合，以及主动头在Blip存在时的spawn期血条。上述Bilaterus视觉修正源自已核对DrawHead/DrawBone/Draw，未做此次逐像素或完整绘制请求oracle。

`NativeTank4WidgetSchedule` 新增可选warps排序段与restack回调，保持先尸体后Warp再活鱼；在完整sort时执行父对象原版OrderInManagerChanged语义。`reconcile(forceSort)`可表达成员不变但确实有sort请求的场景；既有非导弹对象加入触发完整sort时也刷新part顺序，只有移除则不强制重排。生产model在原有每帧排序阶段按当前角色restack，普通同帧ChangeHead本身不改变保存的顺序。新增可选遍历观察回调和实际最终队列读取用于QA。保留原有非Shot生产者跨回调的批量投影、每帧stamp去重及完整sort触发近似，不宣称所有Board/Widget副作用的逐指令严格一致。普通入侵在Board阶段创建，未验证Boss/VT的中途生成场景。

`Board.ts` 通过真实`drawNativeWarpQueue`按顺序绘制两层图像；Push/PopState隔离、混合明确。实际PopLib Graphics指令测试及独立TS签名验证成功。未运行完整Pixi客户端或真实资源画面。Bilaterus保留此前每active model tick投影DrawHead被动头朝向副作用，而不是按实际浏览器绘制次数改变模拟。

`RunSnapshot` 新增Warp有序列表及各part ID、计数和物理排序。校验模式一致性、整数位置、remaining0..36、唯一part身份、骨节2..7全集、活动part和排序集合一致、计数非负有界；拒绝混入旧模式字段。2048 Warp是Web通用存档安全上限，并非原版运行时上限。暂停期间若直接调用projected scheduler，part基础计数继续、Warp和父运动冻结；整个Web暂停仍由原有游戏时钟控制，不代表完整原版暂停期间WidgetManager基础时钟已迁移。

## 4. 原版专项证据

### 4.1 Warp + 兄弟 Widget实时调度

`tools/qa/native-warp-oracle.py` 固定21份原版源码normalized SHA-256，直接提取实际Alien/Bilaterus/Head/Bone/Shadow/Warp构造、Board::SpawnAlien递归组合、MakeShadowForGameObject/SpawnShadow、Alien/Bilaterus::SpawnWarp、Warp::Update/Draw、Bilaterus::ChangeHead及其跟随状态刷新、OrderInManagerChanged/RemovedFromManager、Board::SortGameObjects、PlaySample及真实WidgetContainer/WidgetManager的flat sibling traversal方法。使用原版MTRand 32位映射。平台安全删除、Board类型分支列表push/erase及非运动活鱼/敌人基础回调使用最小fixture。实际Web调用生产spawnNativeInvader与tickProjectedWidgets，以固定敌人动作触发换头、单头脱离/父对象移除、同一帧成员不变的显式sort。脚本头移除场景使用真实ChangeHead和native manager remove（不是在这个fixture内再调用全部原版Missle/Die粒子逻辑）。既有完整运动和战斗专项并未改为固定脚本；实际Web死亡方法另测试。比较实际queue物理排序、访问（含重复访问）、fresh update计数、part基础计数、Warp生命周期/位置、Board加入顺序、随机输出和声音。绘制为源Warp::Draw调用的资源/局部+Widget原点/帧/混合请求，按Graphics负cell规则忽略负帧；非像素验证。

128场景、每种编译器GCC/Clang各5,504/5,504条记录完全一致；784次seed输出、6,864条Warp活动状态、13,728条绘制请求、45,464次映射Update、46,276次映射访问。普通单体/组合入侵、地面怪强制Y、两种头身份、暂停、换头后未重排、后段coin触发显式重排、移除一头和最终父对象均覆盖。早期fixture OtherTypePetList类型和全局歌曲标志声明缺失，已修正外壳后重新执行，无修改原版函数。每种编译器496个Board列表插入事件也记录并完整比较。该组未比较自主敌人运动/完整Widget输入/真实画面。

### 4.2 入侵机制重跑

此前`native-invasion-oracle.py`新增可选`--warp-queue`，保持旧适配器默认不变。新Web实际Board phase和spawn factory改用新Warp队列，源参考不改。GCC/Clang各352场景41,568/41,568条，2,656次seed输出、480次敌人生成、480个Warp创建、604个声音请求一致。覆盖实际预警、crosshair、Draw预警Y副作用、阻塞和暂停、递归入侵、构造与新Warp队列。固定输入，不比较自主敌人Update。额外重跑旧模式默认Web适配器对同一GCC输出，41,568条一致。两个不同专项每种编译器合计47,072条映射记录，并不是47,072个完整关卡。

## 5. 实际Web模型与回归

新增17/17：普通/地面/Bilaterus构造坐标，实际入队顺序及RNG不增加，剩余36→0仍活动，删除后-1且不再更新，暂停、敌人死亡后独立存在、Warp前置及stamp、实际双入侵同帧生成并更新、8个part稳定身份、实际父运动与旧模式40帧字段一致、直接调度暂停基础计数、换头不重排/显式sort重排、真实死亡方法及同帧脱离、存档严格性、旧模式隔离、真实PopLib Graphics合成资源双层绘制。选定历史及新增模型271/274，原3失败保留无新增。PopLib 6/6。实际model TS仍有10条既有传递UI诊断，无gameplay诊断；PopLib graphics/widgets子集编译成功，实际绘制helper签名通过。完整客户端构建、浏览器运行及真实原版资源像素验收未完成。

固定开局48/48、314,620/314,620条映射记录除experiment标签外一致，summary一致。不是完整native连续运行。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定数据 | 7/8 | 8/8 | 15/16 |
| DeadFish RTL | 0/8 | 8/8 | 8/16 |
| DeadFish LTR | 1/8 | 8/8 | 9/16 |
| Warp RTL | 0/8 | 8/8 | 8/16 |
| Warp LTR | 1/8 | 8/8 | 9/16 |

父模式32场与上一轮完整结果对象一致（含traceHash）。最终源码重复执行新模式32场，全部结果对象一致；本轮合计96场完整Web关卡矩阵。新模式32场与父模式全部胜负、结束tick、余额、行为覆盖等结果字段一致，仅traceHash因新存档字段变化。全部17胜局仍覆盖Ultra购买/捕食/珍宝；legacy LTR 4-3 seed65537仍81244 tick胜局。未改变自动玩家和测试阈值。保留正式稳定版v0.25.43，不发布v0.25.44。

## 6. 限制及下一阶段

真实完整Windows Board连续运行仍0次。范围限普通Tank4及既有宠物，真实MSVC未初始化字段/参数求值、native内存地址与Set顺序、完整输入捕获、OS调度、实际资源/浏览器、非普通鱼种/宠物/模式仍不完全迁移。此次warp与part采用模型独立活动对象及稳定ID而非真正创建每个PopLib Widget实例，新增sort hook并不能等同全局WidgetManager所有动态顺序。原版Board::Update的暂停期间独立时钟仍未完整表示。旧实验全部可继续使用。

下一轮建议优先迁移 **Board 本身的时钟、灯光与 Overlay 绘制状态**。原版Board ctor三次抽取灯光初始位置已消耗RNG但Web主要按tick计算视觉效果；Board::Update 859–869逐帧分别-1.6/+1.8/+2.2并在0/640边界重置，包含暂停阶段；BoardOverlay实际在Board.cpp:5944–5961转发DrawOverlay(priority)，而非独立文件。需要核对Board::Draw、DrawOverlay0/1、BubbleMgr及入侵预警的Draw副作用和原版Update/Draw时钟关系，再逐步消除overlay sentinel与表现层近似。Note和mLastCoinTypeClicked的额外排序主要需另查BonusRound及歌曲场景；不要把奖金关卡规则误加到普通Tank4。仍不请求本机测试。

## 7. 复现

- `python -S tools/qa/native-warp-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `python -S tools/qa/native-invasion-oracle.py --native-source <source> --out <new-dir> --compiler g++ --warp-queue`
- `node --test tests/native-warp-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --warp-only`；父模式`--deadfish-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --warp`
- `python -S tools/qa/native-warp-replay-check.py --old <上一轮fixed-deadfish> --new <本轮fixed-warp> --out compare.json`

证据ZIP含最终双编译器真实提取源、源哈希、全部输入及逐记录输出、矩阵及固定重放、模型与编译日志、源码审计、复现脚本。固定旧轨迹独立对照需上一轮DeadFish evidence.zip的fixed-deadfish。未附编译二进制。
