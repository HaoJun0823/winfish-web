# Tank 4：统一 Shot 队列及原版生命周期实验候选

## 1. 基线、范围和交付性质

从 Input 候选 `38aaeda` 继续。新增 `native-mt-tank4-shot-experiment`，由 `makeNativeShotRandom(seed,globalSeed,order)` 显式启用；继承此前 Input/Protection/Bilaterus/Ground 等实验。仍限普通 Adventure 4-3、4-4 和既有 Prego/Blip/Amp/Gash 宠物组合。正式稳定版 v0.25.43 不变，PopLib 提交未改，未合并、未发布、未推送。无需本机测试。

统一原版 `Board::mShotList` 的生成、容量、生命周期、绘制次序及相应存档。此次不改动已验证鱼类、敌人运动参数，不修改自动玩家。早期附件有过期，本轮从上次交付 bundle 及原版源码压缩包恢复两个仓库并完成 fsck。

## 2. 原版源码规则

- `Board.cpp:1802–1805` 将 TYPE_SHOT 加入同一个 `mShotList`；415–418 从同一列表 erase；2097–2102 按列表顺序 BringToFront。`SpawnShot` 5458–5468 容量>=20直接返回；`SpawnLaserShot` 5470–5479 不受此限制、立即 Add/BringToFront/Sort，更新末次激光坐标为构造原点+40。普通粒子受全部 Shot 数量影响，而非仅受同类粒子数量影响。
- `Shot.cpp:15–28` 激光构造：80×80、type0、计数0、frame0、delay0、alpha255，无随机数。30–56 普通构造：按类型设置尺寸，alpha=seed%200+50。原版构造先读未赋值的 mShotType 再赋新类型；沿用明确的零存储假设（初始 delay0）。这并非证明真实 MSVC 堆分配一定为零。
- `Shot::Update` 58–103：无 Board/暂停直接返回，先 UpdateCounters，delay!=0时仅减一并返回。否则计数+1；类型6/7再 y-=2，最大计数39；type0上限14、type2上限29、type1上限10；type3/4/5/8上限19，alpha>150时计数额外+1。超过上限调用 Remove，随后即使已脱离列表的本次对象仍写最终 frame。frame=(type0?计数:计数/2整数除法)-1。构造 frame=0 不等同第一次更新后的 frame=-1。
- `Shot::Draw` 105–189、`SetRespectiveColor` 208–231：delay非零不绘制，type2无实际图像，type3/4加法混合，其他普通类型正常混合。激光三次资源绘制，普通底层alpha100、同色加法层alpha255、加法核心层按武器等级着色；资源行随武器 2..6/7..9/10..12 对应0/2/4及下一行。当前武器等级改变会影响已存活激光的绘制。`Graphics.cpp:1047–1057` 拒绝负或越界 cel。Web 不把 frame=-1 强行钳到0。
- `Shot::Remove` 191–196：移除 Widget、SafeDelete、从 Board 列表删除。实际内存释放被延后。本轮仍使用 JS 对象脱离活动列表而非 C++ 内存生命周期。
- `FishTypePet.cpp:1703–1777` 普通 Amp 就绪点击：前两次 EEL3，第三次先 Die(false) 每条 guppy、按钻石上限产 penta-diamond、抽 seed%3+3 并调用普通 SpawnShot。即使容量已满，type 表达式的随机数也要抽取；构造 alpha 则不抽。最后若无任何鱼 SpawnGuppyBought、EEL1、若有受害者 PlayDieSound(-1)，chargeInterval+200、计数-20、clicks0。普通特殊converted Nostradamus分支不是本轮原版对照范围。

完整生产者扫描与 SHA-256 见 evidence/source-shot-audit.json（16份cpp、75个调用或列表相关位置）。

## 3. 实际 Web 代码

`NativeShot.ts`：单一队列存储 x/y/type/age/frame/delay/alpha，派生尺寸；源构造、容量检查、更新及渲染描述。整数坐标向零取整并规范化 -0（C++ int 没有负零）。`Tank1Model.nativeShotList` 为新模式唯一活动 Shot 列表，旧的必需 `shots` 字段保持空数组以维持Web快照结构，`nativeOscarShots`/`nativeGusShots` 在新模式不创建。旧模式仍使用各自原有数组。新模式 `nativeGusShot` 作为既有调用入口重定向到 spawnUnifiedShot；实际 Board 输入激光、Oscar/Ultra 捕食、Gus、Balrog、Psychosquid、Destructor/Ulysees、Bilaterus、Missle 轨迹与移除及 DeadAlien 粒子均使用同一队列。Oscar/Ultra 的坐标表达式和随机顺序因式分解为共同 forNativeOscarBurst，旧版本保持原结果。所有这些源生产者已映射的伤害、坐标、随机表达式和语音不重新设计。

`tickProjectedWidgets` 使用统一队列的插入顺序；每次成功生成 Shot，立即在当前 NativeTank4WidgetSchedule 上 reconcile；移除时通过 removeUnifiedShot 立即删除及 reconcile，再完成原 Update 最后一条frame赋值。已经离开列表的对象不会再更新。SpawnLaserShot 立即更新末次激光坐标。保持原有 PopLib live cursor 的每帧去重 stamp。前后生产者都可能让新对象在当帧更新；不是固定在下一帧。未将所有非 Shot 副作用重做成原版逐指令 WidgetManager：其它对象仍保留既有映射，实际 Board 还存在未迁移的 Shadow/Note/Warp/sibling 顺序。

Amp 在新模式 `nativeClickAmp` 复用现有普通点击接收和就绪状态，第三次使用 `nativeDischargeAmp`，真实 guppy 移除、关联导弹、尸体、钻石和类型随机数按源顺序，普通粒子容量20；EEL1/EEL3各有3tick资源冷却，EEL1后才请求共用DIE冷却。无任何活鱼时仍调用既有原生购买 guppy 路径。对于converted Nostradamus仅把旧近似激光换成同队列typed爆炸，该非普通Tank4路径不算真实C++已验证。未迁移Amp真实Widget全部鼠标可见性、指示手形和所有音量/音高。

`Board.ts` 调用 drawNativeShotQueue，以统一创建顺序绘制，原版激光颜色和核心层改正，正常/加法模式显式设置，Push/PopState隔离。NativeShotDraw 提供纯绘制请求，实际 Graphics 负责资源 cel 范围和裁剪。本轮通过真实 PopLib Graphics/Image/Color 的绘制指令及独立TS签名测试，但未运行真实资源渲染、Pixi完整客户端或浏览器。

`RunSnapshot` 新增队列及Amp音效冷却字段；保存插入顺序、各粒子字段，检查整数、类型0..8、对应有效计数、frame与计数关系、alpha/延迟、模式一致性。拒绝新旧粒子容器混存，允许>20激光对象。沿用Web防止过大存档的2048对象schema上限，不等同原版队列运行上限。原版正常Adventure不请求普通typed构造的type0；本轮type0存档语义按专用激光构造。真实native Sync不直接兼容。瞬时调度器不持久化。

## 4. 真实源码对照

### 4.1 Shot + 实时 Widget 调度

`tools/qa/native-shot-oracle.py` 固定11份源码 normalized SHA-256，直接提取编译真实Shot两个构造、Update/Draw/Remove/SetRespectiveColor、GameObject::UpdateCounters/UpdateFishSongMgr、Board::SpawnShot/SpawnLaserShot/SortGameObjects及Shot类型case的push/erase；真实WidgetContainer的Add/Remove/Insert/BringToFront/Back/PutBehind/Infront/UpdateAll、WidgetManager::UpdateFrame、Widget::Update计数。C++固定Food、Breeder、Coin生产者脚本，在不同阶段调用实际原版函数；Web使用实际Tank1Model.tickProjectedWidgets和生产spawnUnifiedShot/removeUnifiedShot/tickUnifiedShot，固定生产者回调只用于隔离调度（不比较自主鱼类行为）。源C++使用实际flat sibling list，最小OS通知/安全删除/绘制设备投影。绘制记录真实Shot::Draw发出的资源名、局部坐标+Widget原点、帧、行、RGBA和混合模式；按已核对Graphics规则忽略负frame。资源原始像素/完整资产元数据未提供，不能称为像素比较。

最终325场景，各编译器6,932/6,932条记录、4,465次seed输出、7,561个生成/移除事件、37,287条绘制请求、52,295个映射对象更新记录完全一致。覆盖9种type、所有武器2..12、alpha150/151边界、延迟0/1/2、暂停、混合初始数量0/1/18/19/20/23、多个同帧生产者、移除当前及其它对象、超cap激光及后段coin生产者。初次6,924条生命周期/队列/更新/随机数等非绘制字段均一致，绘制字段因参考外壳遗漏Widget平移而不同；补上明确的局部→世界坐标投影后全匹配。追加4组精确late-coin场景，最后重新执行双编译器全量。无删减用例或改变生产规则去匹配外壳错误。

### 4.2 已有原版生产者重跑

给此前 `native-input-oracle.py` / `native-protection-oracle.py` 添加 `--shot-queue`，使用同一固定 native 源和同一场景，仅Web适配器换成统一队列模式。GCC RTL与Clang LTR实测的参数求值顺序继续按此前probe。每种编译器：
- Input 1,048场景3,712/3,712，2,839 seed及194 global，60映射事件，0浮点误差。
- Protection 744/744，7,369 seed，1,808映射事件，0浮点误差；包括Oscar/Ultra真实捕食、鱼类移除和Missle运行。
- 额外用旧模式默认适配器对同一GCC原始输出再验证3,712和744条，全部一致。Windows MSVC参数求值顺序仍未确认。

### 4.3 Amp 真实源分支

`native-amp-shot-oracle.py` 沿用41份固定源码的实际native combat fixture，提取真实 `FishTypePet::HandleMouseDown` 就绪Amp条件分支，执行真实 Fish::Die(false)、相关Missle::Remove、Board::SpawnShot、Coin产出/音效逻辑。固定0/1/2/5/20/22/40/46条guppy、初始cap0/18/19/20/23、不同点击间隔和关联导弹；保留一条存活母鱼隔离紧急补鱼构造。关联导弹场景是显式receiver fixture，不表示普通战斗中Amp实际可点。GCC/Clang各180场景540/540条，4,526 seed输出、8,898映射事件、0浮点误差。比较3次点击状态、声效冷却、死亡/尸体/解绑/钻石/粒子顺序。紧急补鱼由Web专项覆盖，未在此次C++ oracle比较构造、converted Nostradamus或完整UI。

合计各编译器11,928条记录（6,932+3,712+744+540），这是不同专项的累计记录数，不是11,928个独立完整关卡。

## 5. 游戏测试与回归

新增18/18专项，选定历史+新增模型237/240，既有3失败断言未改，无新增失败。PopLib6/6。真实Graphics指令测试含激光三层色彩、资源顺序、混合和状态恢复；TS独立绘制签名测试通过。早期专项测试发现JS负零坐标，已修正；另一个测试原先错误假定late-coin粒子延至下一帧，追加真实C++同形场景后以实际原版行为纠正该新测试。完整model TS执行有10条既有传递UI诊断，无gameplay诊断；PopLib graphics/widget子集编译成功。未完成完整前端build或真实浏览器画面验收。

固定开局48/48、314,620/314,620投影记录除experiment标签外一致，summary一致。不是全关卡native对照。

原Input32场与上一轮完整结果对象一致（含traceHash）。新Shot32场与Input相比，32/32胜负、结束tick、覆盖率、现金及所有结果字段一致，唯traceHash因快照结构不同变化。最终源码新旧各重复32场完全复现首次结果，合计128场。新模式17胜局都覆盖Ultra购买、捕食和珍宝收取。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定数据 | 7/8 | 8/8 | 15/16 |
| Input RTL | 0/8 | 8/8 | 8/16 |
| Input LTR | 1/8 | 8/8 | 9/16 |
| Shot RTL | 0/8 | 8/8 | 8/16 |
| Shot LTR | 1/8 | 8/8 | 9/16 |

上一轮改善的 LTR 4-3 seed65537 legacy 81914 tick胜局仍保持相同结果。legacy未恢复历史稳定版通过率；不发布v0.25.44。本轮测试没有更改自动玩家；矩阵一致不证明真实原版完整行为，也不说明所有新Amp分支均在矩阵中执行。

## 6. 限制及下一步

完整真实Windows原版Board连续运行数仍为0。各专项采用固定源码和固定状态、普通无歌曲/特殊隐形等对象属性的投影，`Shot::UpdateCounters` 通用计数器非普通分支未迁移；Draw的FishSongMgr副作用未全映射；平台OS、安全延迟删除、真实指针集合及完整对象实时排序仍不完全等价。真实MSVC未确认读前赋值和参数顺序。完整PixiJS构建和实际像素验收未完成。保留此前全部范围限制，包括物理按住存档释放、完整WidgetManager输入、真实暂停时钟、死亡统计和死亡/影子完整副作用。

下一轮建议直接核对 `DeadFish.cpp`、`Shadow.cpp`、`Board::SpawnDeadFish` 与 Fish/Breeder/Oscar/Ultra::Die、RemoveFromGame 的真实关系，迁移尸体构造、运动、fade、剩余时间、Angie之外的普通回收及影子移交（实际Shadow容量/随机消耗和对象顺序）。按普通Tank4范围继续独立实验，不直接改变稳定版。之后再处理完整Board与Widget对象顺序的剩余差异。

## 7. 复现命令

- `python -S tools/qa/native-shot-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `python -S tools/qa/native-input-oracle.py --native-source <source> --out <new-dir> --compiler g++ --shot-queue`
- `python -S tools/qa/native-protection-oracle.py --native-source <source> --out <new-dir> --compiler g++ --shot-queue`
- `python -S tools/qa/native-amp-shot-oracle.py --native-source <source> --out <new-dir> --compiler g++`
- `node --test tests/native-shot-tank4.test.mjs`（需已编译的真实PopLib graphics/math/image/widget-order以及实际Web model）
- `node tools/qa/native-rng-matrix.mjs . report.json --shot-only`；父模式 `--input-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --shot`
- `python -S tools/qa/native-shot-replay-check.py --old <上一轮fixed-input> --new <本轮fixed-shot> --out compare.json`

证据ZIP保留最终双编译器真实提取C++、源哈希、输入和逐记录输出、前次坐标投影差异报告、矩阵及固定重放、测试与编译日志、生产者源码审计和复现脚本。独立比较上一轮固定重放需Input evidence.zip的fixed-input。未附编译二进制。
