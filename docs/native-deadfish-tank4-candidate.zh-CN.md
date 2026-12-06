# Tank 4：原版死亡鱼体与 Shadow 生命周期实验候选

## 1. 基线与范围

从上轮统一Shot候选 `f2c49a0` 继续，新增显式 `native-mt-tank4-deadfish-experiment` / `makeNativeDeadFishRandom(seed,globalSeed,order)`，继承此前全部实验模式。普通 Adventure 4-3/4-4、既有 Prego/Blip/Amp/Gash 选择范围不变。正式稳定 v0.25.43 `362c6a4` 不修改；PopLib 未修改。没有发布、合并或远程推送。无需本机测试。部分早期附件已过期，本轮实际恢复了所需两个Git bundle及原版源码。

## 2. 原版源码机制

### 2.1 DeadFish

`DeadFish.cpp:16–49`：构造接收整数位置、原鱼连续速度、speedMod、死亡对象类型、朝向。初始垂直速度为传入值减1（x<115或vy<-3）或减2。普通80×80、Ultra160×160。剩余计数125，动画帧0，透明度1.0，复活计数100，floating=false；构造时已AddWidget，Board::SpawnDeadFish再次AddWidget，由WidgetContainer的重复检测处理。构造不抽随机数。

`DeadFish::Update:51–186`：暂停立即返回；普通死亡动画根据旧timer计算，不是仅用已过去时间。timer>105必减；否则只有达到类型对应的严格深度条件才减（Ultra y>300，Penta/Grubber y>365，其它 y>370）。timer<105逐次透明度减0.02并钳到0，同时写入关联Shadow的opacity。timer<=0回收，优先于复活分支。vx向0减速0.03，普通vy<2时加0.05（不是强制钳2）；按各自速度除speedMod积分；x钳10..540，y最低85，底部Ultra310、地面鱼370、其它380。整数Widget坐标为连续坐标向零截断。

`DeadFish::Draw:188–258`：死亡对象类型0..12映射原版资源矩形、镜像、颜色。冠/星古比鱼行号修正、Oscar SMALLDIE行4、Ultra ULTRA行3、Gekko行5、Penta行2、Grubber行3、Breeder HUNGRYBREEDER每体型3行+2。Ultra/Grubber早期死亡帧特有RGB。timer<90时绘制Y额外偏移整数(90-timer)/2；这不是物理位置移动。Ground鱼死亡图像描述与核心生命周期一并核对，但普通Tank4不创建这些鱼种。

`Board::SpawnDeadFish:444–453`：添加尸体，沿用传入Shadow指针，将Shadow的owner指向尸体，立即Sort；不重新构造影子。`DeadFish::RemoveDeadFish:283–290`：先脱离Widget/Board，再移除关联Shadow。`Fish::Die` 调 `RemoveFromGame(false)` 后生成尸体；Breeder另有自己的Die，死亡对象类型=10+size。Oscar、Ultra继承Fish::Die，其原版mSize为5/6，与Web体型字段不同，映射必须按物种。捕食调用RemoveFromGame(true)，不生成尸体，移除Shadow。普通Alien::Remove也移除影子，DeadAlien不是继承原影子的对象。Fish/Breeder/Oscar/Ultra移除源码同时核对。新增普通guppy/Oscar/Ultra移除计数，分别对应源mGuppiesDeadCount/m0x468/m0x474；死亡与直接捕食均计入，Breeder不增这三项。其它死亡统计和UI提示未迁移。

### 2.2 Shadow

`Board::MakeShadowForGameObject:1826–1892`：已有影子时拒绝重复。普通guppy/Oscar/Breeder影子size0，Ultra size2，Penta/Grubber size1，普通非Amp的本范围FishTypePet size0，Amp size2，普通Alien size2，Bilaterus不创建Shadow。`SpawnShadow:5492–5502`容量>=40直接返回，只有真正创建才调用Shadow构造、加入列表及排序。未创建的影子不会因容量后来释放而自动补发。

`Shadow.cpp:15–34`：双向关联，初始x=-200、y=seed%5+410、shade=(owner整数Y-50)/2截断，opacity1。Update从owner的整数Widget位置采样，size2的x额外+40；size0/2的y=415-int(max(0,370-ownerY)*30/370)，size1保留初始随机Y。Board::SortGameObjects在DeadFish之前依次移动Shadow（1902–1914），故正常一帧影子采样的是活鱼/尸体尚未运动时的位置；不能直接用绘制时鱼的新位置替代。Shadow::Draw中shade钳到0..255，只有size2应用shade*2*opacity，size0/1不乘死亡透明度；加速绘制大小按原版float32 clamp(.9f,1.3f)及size2额外+.4，资源尺寸参与整数矩形扩缩。Tank4背景5源颜色(110,83,72)。Web投影原版3D加速绘制路径，资源实际像素未参与此次对照。

## 3. 实际Web接入

新增 `NativeDeadFish.ts` 实现构造、运动、计时、alpha、影子容量/关联及绘制描述；`Tank1Model` 的 `nativeShadows` 为按插入顺序保存的唯一影子列表。owner通过Web内部可复用整数ID关联（1..40），不代表native内存地址。原游戏只要成功创建影子，已有初始化随机数被用作真实状态：开局宠物直接使用prelude已抽出的shadowY，避免二次消耗；母鱼、幼鱼出生、购买、Oscar/Ultra、普通敌人均使用真实列表容量决定是否抽seed。无影子死亡不补造，原影子移交不会改变列表位置。普通Alien移除时同步释放。旧模式继续使用原先的随机消耗/视觉近似，不会创建新字段。

`nativeRemoveFish` 仍沿用上一轮真实鱼类移除、附着导弹解绑机制；死亡时生成带nativeCorpse字段的真实尸体并移交原影子，捕食则删除。保留源死亡统计数值但在Web函数中统一记录，未复刻所有原版统计更新指令的细粒度顺序。`tickProjectedWidgets` 扩展Shadow组，排列在尸体前。移除及尸体生成触发实际live scheduler reconcile，尸体不再受旧125-age过滤。Shadow生成和其owner加入在现有producer回调边界完成同步；原版逐调用sort仍是投影，不宣称其它所有GameObject的中途副作用已经严格相同。`Board.ts` 用存储的Shadow位置及原版Draw描述，实际尸体资源选择、颜色、帧和sink-offset接入正式渲染路径。独立TS绘制签名使用真实PopLib Graphics/Image/Color/Rect通过。完整PixiJS客户端和真实像素尚未验收。

`RunSnapshot` 新增有序影子列表、owner IDs、死亡状态及三类计数；检查模式、容量、唯一归属、ID范围、数值、尸体物种/类型、计时和透明度，拒绝混入旧模式。允许尸体age>125及timer=0尚待下次Update回收。普通范围无Angie，存档要求heal=100/floating=false，不接受伪造复活状态。新内核保留源复活计数和floating分支数学结构，但实际Angie触发、复活后重新生成完整鱼/影子、VT特殊对象等不在验收范围。新模式存档不兼容原版二进制存档。无异步操作。

## 4. 真实源码专项验证

`tools/qa/native-deadfish-oracle.py` 锁定17份原版源码 normalized SHA-256，实际提取编译Shadow构造/Update/Draw/Remove/VFT74、DeadFish构造/Update/Draw/Remove/RemoveDeadFish、Board::MakeShadowForGameObject/SpawnShadow/SpawnDeadFish/SortGameObjects、Fish::Die和RemoveFromGame、Breeder::Die和RemoveFromGame、Oscar/Ultra::RemoveFromGame、GameObject::UpdateCounters/UpdateFishSongMgr、真实WidgetContainer实时列表/WidgetManager::UpdateFrame。MTRand用原版源码32位Windows unsigned long映射。Board大类型switch映射相关列表push/erase，OS、SafeDelete、声音设备、复活回调及非本范围对象用最小外壳。固定owner位置和初始速度，比较真实源函数的死亡及Shadow行为，不是整个游戏可执行程序。绘制对照采用源资源ID、明确fixture图像尺寸及局部→世界坐标投影；不是原版资源实际像素。

最终GCC和Clang各181组、15,436/15,436条记录精确一致（非近似容差），每种编译器3,923个seed输出，27,602条绘制请求，最大数值差0。涵盖：
- 65组13种死亡对象类型、5组初始速度/位置组合的连续220帧；7..9使用通用尸体构造及生命周期fixture，而非完整地面鱼死亡方法。
- 56组40容量边界死亡/移除，保留无影子尸体和释放名额再创建。
- 18组普通pet/Alien/Bilaterus创建分类；Web固定fixture使用实际shadow创建方法，不比较各物种初始化RNG；实际游戏构造入口由专项测试覆盖。
- 42组真实Widget遍历中触发死亡/移除，验证live cursor、转移、创建/移除及容量。
- 比较实际model对象及队列状态、影子owner、尸体位置/速度/动画/opacity、普通移除计数、绘制请求和seed输出。无真实Angie、完整音频和原版OS内存分配测试。
前期编译外壳FishList类型及地面鱼构造适配错误已修正，未改原版计算；初始最终源码回归曾因新mode缺少nativeCanBeEatenDelay存档白名单而中止，修正后完整32场成功，日志保留。没有删除历史断言。完整客户端编译仍缺Pixi等依赖；实际model TS有10条既有传递UI诊断，无gameplay诊断；PopLib graphics/widget子集编译成功。绘制签名独立验证成功。

## 5. 模型与关卡回归

新增17/17实际模型专项测试：真实开局pet/母鱼影子与原随机状态、40上限/拒绝/重复、原影子身份移交、满容量尸体占位、无影子死亡、构造阈值、125之后仍存活、严格沉底、淡出暂停、实际购买Oscar/Ultra、Alien/Bilaterus、真实调度影子先于鱼、同帧死亡、alpha/资源绘制、存档图和旧模式隔离。选定历史+新增模型254/257，原3项失败保留无新增，PopLib6/6。

固定开局48/48、314,620/314,620条映射记录除experiment标签完全一致；summary一致。未比较完整原版连续关卡。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定数据 | 7/8 | 8/8 | 15/16 |
| Shot RTL | 0/8 | 8/8 | 8/16 |
| Shot LTR | 1/8 | 8/8 | 9/16 |
| DeadFish RTL | 0/8 | 8/8 | 8/16 |
| DeadFish LTR | 1/8 | 8/8 | 9/16 |

父模式32场与上一轮完整结果对象一致（含traceHash）。新模式完整32场重复执行也逐结果对象一致；本轮完成96场完整关卡矩阵（另保留初次因新存档字段验证遗漏而中止的运行日志）。新模式32场与父模式32/32胜负一致，15/32结束tick一致，17场结束时间变化。新增模式全部17个胜局覆盖Ultra购买、捕食及珍宝。above平均结束tick RTL28216.5→27914.6，LTR28793.1→28581.5。上一轮4-3 seed65537 legacy LTR胜局81914→81244 tick。未改变自动玩家或测试阈值。影子容量及排序均可能影响随机轨迹，未对变化做单机制因果归因；legacy仍未恢复历史稳定通过率，保持实验分支，不发布v0.25.44。

## 6. 限制与下一步

原版完整Windows Board连续运行仍为0。局部C++对照和实际Web模型回归不能证明完整native一致。仍存在真实指针遍历、未初始化字段零存储约定、完整Widget输入及独立暂停时钟、非Shadow/DeadFish/Shot对象回调中途排序、游戏资源及浏览器验收、死亡/敌人音频Pitch、特殊宠物、所有游戏模式等未完成范围。Shadow绘制采样当前owner整数位置，沿用既有鱼/宠物Widget坐标映射；实际平台不可见对象、原版2D模式及其它Draw副作用不算已移植。部分早期附件已过期；本轮需要的源码和基线成功恢复。

后续优先处理 **Board剩余对象顺序及入侵Warp生命周期**：目前Shadow和DeadFish已进入真实列表，但Warp仍在表现层，初始排序中Warp/Note、BoardOverlay、真实Bilaterus头/骨的独立Widget、动态sort触发和部分源Draw副作用尚未完整进入实时调度。先核对Warp.cpp、Board::SpawnWarp、Board::SortGameObjects相关阶段及普通入侵对象生成顺序；以真实C++提取和实际model测试核对，不把局部对照等同完整native回放。稳定版维持原提交。

## 7. 复现

- `python -S tools/qa/native-deadfish-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `node --test tests/native-deadfish-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --deadfish-only`；父模式 `--shot-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --deadfish`
- `python -S tools/qa/native-deadfish-replay-check.py --old <上一轮fixed-shot> --new <本轮fixed-deadfish> --out compare.json`

证据ZIP保留最终双编译器提取C++、源码哈希、输入及逐记录输出、矩阵与固定重放、模型测试日志、初始存档失败日志、源码审计和复现脚本。独立比较旧轨迹需上轮Shot evidence.zip的fixed-shot目录。无编译二进制。
