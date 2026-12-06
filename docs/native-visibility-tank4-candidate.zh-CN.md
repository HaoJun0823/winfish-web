# Tank 4：普通 Widget 鼠标可见性及点击接收实验候选

## 1. 基线与范围

从 `c89465f53605aeb7749a5bf785c592413940ae13`（Settlement）继续。新增显式 `native-mt-tank4-visibility-experiment` / `makeNativeVisibilityRandom(seed,globalSeed,order)`，继承既有普通Tank4实验。范围为Adventure 4-3/4-4、现有支持的Prego/Blip/Amp/Gash；不含VT、Bonus、Challenge、Presto、特殊鱼类、完整原版菜单/模态窗鼠标分发。正式稳定v0.25.43及PopLib不变。无远程推送、合并或正式发布。部分早期上传已过期，本轮实际恢复Settlement Git bundle、证据ZIP与原版WinFish源代码ZIP；不需要本机测试。

## 2. 原版机制和接入

### 2.1 Board可见性状态

- `Board.cpp:80–81` 初始化m0x2a6=true、m0x2a7=false。
- `Board::AddGameObject`（1708–1824）按类型加入活动对象列表和集合；普通鱼/宠物/敌人/金币/Food/死亡对象的加入置m0x2a7=true，Missle、Shadow、Shot、Warp不置该标记。`RemoveGameObjectFromLists`（318–442）对应地删除列表/集合，成功或非强制检查路径下设置同类标记。`Board::Update`（649–655）在活动更新前段检查m0x2a7、清除它，再应用Unk14(m0x2a6)；原版暂停早退不应用。
- `Board::Unk14`（3133–3158）设置Board的m0x2a6，覆盖当前全部古比鱼、母鱼的mMouseVisible；对Amp仅在charge>=interval时覆盖，对Walter另有逻辑。本轮范围无Walter。该函数不修改Amp的mDoFinger。
- `Board::SpawnAlien`（5438–5439）立即调用Unk14(false)后Sort。`Unk12`（3107–3118）只有ordinary aliens、Bilaterus与MissleList1全部为空时清持有的战斗/投食状态、foodDelay=36并Unk14(true)。目标无关的List2碎片不阻止恢复。新模式通过既有真实普通敌人、双头敌人和目标导弹的终局入口设置状态；没有将碎片误作输入封锁对象。
- `Fish::Init`（1548–1555）普通Adventure的古比鱼初始化mMouseVisible=true，只有IsFirstLevel新手分支例外。`Breeder`初始化（728–734）在已有ordinary或Bilaterus敌人时直接置false。因此入侵中产生的普通guppy可能在下一次活动Board刷新以前仍接收点击，而新母鱼不会。mMouseVisible与出生保护、购入动画和饥饿逻辑是独立状态。本轮不改变运动、构造随机数或出生保护。

`NativeVisibility.ts`保存Board enabled/dirty、初始鱼类可见性、Amp状态和普通命中帮助函数。实际Tank1Model构造、普通鱼创建/购买、敌人生成和消灭、食物与货币对象创建/移除、鱼死亡与残骸移除等映射入口调用dirty标记和刷新。已有对象列表仍为唯一游戏状态；未另建完整原版mGameObjectSet。dirty在相应Web生产回调中设置，无法保证覆盖原版每个内部副作用的中间时刻。新模式初始普通鱼与Amp状态独立保存，普通活动tick应用dirty，暂停tick不应用。

### 2.2 Amp的独立鼠标资格

`FishTypePet`构造（53、110–119）普通gUnkBool06=false，Amp初始不可点击；160×80 Widget底部inset=25，因此整数命中区域160×55。`FishTypePet::Update`（137–141、340–342）暂停不推进，普通Amp的DropCoin只在无ordinary/Bilaterus敌人时运行，不检查目标导弹。`DropCoin`（635–644）charge每次++，到达阈值发EEL2，且每次达到或超过阈值都设置mMouseVisible=true和mDoFinger=true。故敌人消灭后、目标导弹仍存在时，Amp可在自身更新重新变为可点击，即使Board的fishEnabled仍false。若此时其他普通对象增删设置dirty，下一次Board刷新还可能再次隐藏就绪Amp，随后Amp自身更新恢复。源`HandleMouseDown`（1703–1715、1772–1776）前两次点击增加计数，第三次先清除普通可见性/手形标记再放电，重置charge=-20、interval增加200、点击数0。本轮真实模型保留原有放电算法和随机消耗，接入对应可见性变化；实际手形标记状态保存，但浏览器光标样式和hover事件不在本轮完整验收范围内。

### 2.3 点击接收、局部坐标与矩形

`WidgetContainer::GetWidgetAtHelper`（101–151）从兄弟列表末尾反向扫描，应用可见性、mouse-visible、inset、IsPointVisible及子对象/模态flags。`WidgetManager::GetAnyWidgetAt/GetWidgetAt`（87–99）从树获取接收者并检查disabled。`Widget::GetInsetRect`（418–423）与Rect::Contains定义左/上包含、右/下排除。普通范围的Fish、Breeder、Coin、Amp均使用整数位置；普通静态接收者没有像素mask。`Board::SortGameObjects`（1940–2128附近）古比鱼→母鱼→皇冠古比鱼→鱼类宠物→目标导弹/碎片/Shot→普通Coin；其它普通对象若mouseVisible=false不接收点击。普通Enemy、Missle、Shot、Shadow、Warp、尸体和普通Food的鼠标不可见性由各源构造函数确定。Oscar、Ultra使用gUnkBool06=false，Prego/Blip/Gash亦不接收普通点击。

新`nativeTankReceiver`以当前映射的普通排序对象构建命中列表，反向查找：普通金币（72×72）→Amp（160×55）→皇冠guppy→Breeder→普通guppy（均80×80）→Board（640×480）。普通Coin已拾取/移除即不可再次命中。该投影不是完整原版全局兄弟Widget树；不会将菜单、对话框、特殊Coin、VT特殊鱼、OS鼠标捕获或鼠标可见性与具体像素mask全部移入此次模型。

实际`pointerDown`和`rightClick`使用选定接收者。Fish/Breeder选中后，即使其战斗/坐标/购买条件不允许投食，也不会再降级为Board直接动作；受控入侵新生鱼测试实际验证这一点。`Fish::MouseDown`（583–618）及Breeder（461–496）普通投食继续使用已迁移的局部+连续坐标规则。Amp沿用源HandleMouseDown成功/未处理后转发Board逻辑；Coin沿用此前已验证的重叠敌人检测及局部坐标转发。右键对象调用CheckMouseDown而Board只在y>40时调用；普通受支持宠物无Unk08特殊交互，使用TAPGLASS映射。保留原有直接`shoot`及诊断`dropFood`的接口定义（非完整物理鼠标事件），peace fish命中加入可见性筛选，不将自动玩家改写成新的策略。`pointerUp`和捕获/多键/drag/hover仍沿用现有Web实现。

### 2.4 存档及兼容

`RunSnapshot`按新RNG模式严格要求nativeVisibility.enabled/dirty与普通guppy/breeder独立nativeMouseVisible、Amp nativeMouseVisible/nativeDoFinger布尔字段；旧模式不应混入这些字段。保留dirty未应用、构造初始状态以及当前可见性，避免恢复时通过当前敌人数量重新计算而丢失中间阶段。旧模式没有新状态。旧实验继续复用已有行为；稳定版未改。未实现原版二进制存档兼容、鼠标光标和物理捕获的恢复。

## 3. 源码专项验证

新增`tools/qa/native-visibility-oracle.py`与`native-visibility-web.mjs`，锁定18份参考文件的raw/normalized SHA-256。直接提取真实Board::AddGameObject/RemoveGameObjectFromLists/Unk12/Unk14/SortGameObjects、活动dirty刷新片段、Fish/Breeder普通初始化可见性片段、Amp的DropCoin和放电可见性片段；编译真实WidgetContainer增删/移动、GetWidgetAtHelper、WidgetManager::GetAnyWidgetAt/GetWidgetAt、Widget::GetInsetRect/IsPointVisible和Rect::Contains。普通初始化片段隔离无关随机运动初始化；编译原版方法使用便携结构体别名与无关回调桩。初次C++外壳的Shadow前置声明与统一Widget别名冲突，修复fixture声明后通过，未改原版提取函数。

每种编译器27场固定脚本、每场18阶段，共486条完整映射状态和373,248次整数边界/重叠命中查询。GCC、Clang各486/486状态、373,248/373,248命中全部精确匹配。比较Board enabled/dirty/feedDelay、Amp charge/finger、鱼类/母鱼/Amp可见性、接收对象ID与局部坐标。C++真实排序及Widget命中函数执行；Web fixture使用实际Tank1Model的nativeTankReceiver及生产可见性函数，脚本固定对象增删/暂停与Amp边界，不运行完整原版Board或实际OS/GUI。普通测试的mVisible=true、disabled=false、modal flag不阻塞；不声称验证通用GetWidgetAtHelper的模态/子树/像素mask全分支。Web fixture的部分生产者回调是受控映射，真实创建/更新/战斗/点击入口另有下述模型测试。

## 4. 实际Web专项与回归

新增18/18真实模型专项通过，覆盖源构造、实际SpawnAlien、入侵期间guppy新生/母鱼购买、暂停延迟刷新、对象增删、目标导弹阻止恢复、Amp充电/dirty/第三次点击、整数矩形、接收优先级、实际投食坐标、右键、Coin重叠转发、活动存档恢复与非法状态拒绝。选取历史+新增模型测试341/344通过，历史3项Breeder失败断言保留，无新增失败。PopLib6/6，graphics/widgets子集编译通过；模型TS有10条既有前端传递依赖诊断，无gameplay诊断。完整客户端、浏览器真实鼠标及像素验收未执行。

固定开局48/48、314,620/314,620条既有映射记录匹配，仅排除experiment标签；48个summary一致。旧固定输入投影未包含全部新可见性字段，由本轮新专项覆盖。完整关卡矩阵仍为Web-to-Web；直接shoot/诊断feed API不等于完整物理输入验收。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定版 | 7/8 | 8/8 | 15/16 |
| Settlement RTL | 0/8 | 8/8 | 8/16 |
| Settlement LTR | 1/8 | 8/8 | 9/16 |
| Visibility RTL | 0/8 | 8/8 | 8/16 |
| Visibility LTR | 1/8 | 8/8 | 9/16 |

父模式32场完整结果对象与上一轮完全一致。新模式32场所有胜负、结束tick、最终余额及行为覆盖结果字段一致，仅新增状态导致traceHash变化。最终重复执行32场完整结果对象与第一次新模式矩阵一致。本轮累计96场完整Web关卡测试。全部17个胜局保留Ultra购买、捕食及珍宝覆盖；未更改自动玩家策略或测试阈值。此矩阵使用原诊断API，并不充分覆盖新增实际物理点击差异。

## 5. 限制及下一阶段

完整原版Windows Board连续运行仍0次，未完成完整客户端构建、真实资源画面与浏览器输入验收。普通点击接收排序依据当前映射对象列表，而非每次OS事件直接遍历原版真实全局Widget树；动态增删的可见性时序仅覆盖实际映射回调边界。Tooltip、完整捕获、多键输入、modal flags、OS焦点及hover/cursor事件留待后续。不以修改已有source-backed鱼类运动或投食策略来掩盖legacy通过率差异，仍保留实验分支，不发布v0.25.44。

下一阶段：收束 **WidgetManager 鼠标捕获与普通商店 Tooltip 生命周期**。已定位MenuButtonWidget::MouseEnter/MouseLeave/RemovedFromManager、ToolTipWidget构造/Update/Draw，以及WidgetManager::MouseDown/MouseUp/MouseDrag/DoMouseUps/RemoveWidget的边界。先验证实际按钮进入/离开、被移除、MAX状态及捕获对象释放，再研究Board保持投食/激光状态和modal暂停；尤其要核对被Coin转发到Board的按下与原接收者MouseUp是否对称。需区分原版同一捕获对象的多按钮处理及其局部坐标细节，不能直接假定浏览器标准行为等于原版。无需本机测试。

## 6. 复现

- `python -S tools/qa/native-visibility-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `node --test tests/native-visibility-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --visibility-only`；父模式`--settlement-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --visibility`
- `python -S tools/qa/native-visibility-replay-check.py --old <上轮fixed-settlement> --new <本轮fixed-visibility> --out compare.json`

证据ZIP保存双编译器提取源码、输入、逐记录输出、参考文件哈希、编译/测试日志、完整三次矩阵、固定重放及复现代码。独立复核旧固定轨迹需上轮Settlement evidence.zip中的fixed-settlement。无编译二进制。
