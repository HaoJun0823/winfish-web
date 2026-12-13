# Tank 4：物理输入驱动关卡验收与商店重叠命中修正

## 1. 基线与范围

从 WinFish `ae8f3770fffa7e37146a1c1d431731413f0be29f`、PopLib `413d7ad8ba998cfb9f3efeadad1a9bfc21eda135`（Modal 候选）继续。正式稳定版 v0.25.43 不动，不发布、不推送远程。仍使用 `native-mt-tank4-modal-experiment`，没有增加 RNG 算法或 JSON 存档字段；本轮修正仅启用于该实验的 Board UI 接收路径。实验范围为普通 Adventure 4-3/4-4，既有宠物组合、legacy/above 投食策略、RTL/LTR 随机参数求值实验，四个既有种子。

本轮重点是现有 Web 运行时的端到端输入验收，而不是再建立一个可替换真实游戏的独立内核。完整 Windows 原版 Board 连续运行次数仍为 0；没有完整 PixiJS 构建、真实浏览器、真实商业素材或像素验收。不需要用户本机运行。

## 2. 同一自动玩家，两种执行路径

`tools/compare-level-matrix.mjs` 只增加可选 `makeDriver` 和 `randomFactory` 接口。默认路径仍是原 model；策略谓词、目标选择、坐标、购买阈值、事件处理顺序、关卡上限、种子、既有 checkpoint 及 coverage 统计没有替换。新 `native-physical-driver.mjs` 的 diagnostic 路径仍调用原方法；physical 路径使用真实 ClassicGame、Board、ShopButton、AppBase.BindInput、WidgetManager、NativePointerCapture 及实际模型 receiver。合成 canvas 只提供事件监听、固定640×480坐标变换及 pointer capture API；不运行渲染。每个普通动作实际经过 pointermove/pointerdown/pointerup，购买点击实际存在的 slot 中心。警告/借贷/救援如触发可通过测试对话框确认；本轮普通关卡未触发这些特殊场景。终局由相同模型 won/paused 状态判断，不模拟完整过场。另有真实 pause menu、hover、drag、release 专项。

QA 探针只包装原实际函数并保留真实返回值，记录命中接收者、局部/全局坐标、实际 food/shot/purchase/pickup/Amp 结果、游戏事件、每动作 seed/global 的 site/index/raw 以及前后紧凑游戏投影。不依据音效猜测购买或命中成功；不直接注入生产动作。RNG 计数从 Board 构造后开始。完整关卡的每600迭代 checkpoint 序列仍由原 runner 检查；每次操作不保存所有实体和完整随机字数组。每动作 semanticHash 仅剔除 UI/捕获瞬态、BUTTONCLICK 等明确的路径差异，保留映射游戏效果；它不是完整原版状态等价的证明。首次分歧专项另外重新执行相同输入前缀，保存分歧前后完整 Web checkpoint 并核对完整对象相等。终局 QA hash 为紧凑状态+完整 RNG，不冒充不可存储的 terminal RunSnapshot。

## 3. 首轮物理输入验收定位的差异

诊断32场完整结果对象与上一轮 Modal 矩阵32/32完全相等；说明增加 QA 驱动/探针没有改变原诊断策略轨迹。初始物理输入32场20胜，与诊断17胜不同。两条路径首次映射分歧共17场，分歧前完整 Web checkpoint 17/17 相同；10场首先由 Amp 拦截，6场首先由商店按钮误接收，1场首先由金币接收。

### 3.1 Amp 与 Coin

Tank4-3 RTL above seed17，第4896 tick，前83个映射动作一致。诊断投食(190.47222222222618,104.90518683876812)成功在(190,94)放食，消耗一次 seed 抽取；物理按下的实际接收者为 Amp，局部(82,10)，完成第一次点击，EEL3，无食物、无该随机抽取。`FishTypePet.cpp:436–444` 的 MouseDown 先尝试 HandleMouseDown；`1688–1777` 充电 Amp 分支消费按下，前三次点击有独立行为；`635–644` 就绪后 mouse visible。故不能为让两个 QA 路径相同而绕过该真实物理接收机制。

金币同理：`Coin.cpp:547–599` 命中金币后只在重叠敌人时转发局部坐标 Board::MouseDown，随后仍执行拾取，`618–650` 关闭鼠标可见性并播放相应音效。修正后的 LTR legacy 4-4 seed2026，第6299 tick 首个差异为攻击(586.2105924372086,331.3468516886768)被钻石接收，局部(71,25)；物理拾取成功、未生成激光。这里是 Web 现有 source-backed 机制与诊断接口的差异，不是完整原版该局的实测证明。

### 3.2 实际生产 UI 层级问题及修正

六个首次分歧都是 y=61 的投食命中已存在的商店按钮；原诊断选择可点击母鱼，实际嵌套控件树却先返回 ShopButton。完整分歧前快照显示母鱼已购买并进入顶部、槽位均已存在数千 tick。

原版 `Board.cpp:4520–4588` 的槽位 X 数组为18、87、144、217、290、363、436；y=3，58×60；普通 Tank4 槽位 id 1/2/3/4/9/10/11。原 `Board::SortGameObjects`（1894–2138附近）把覆盖层、普通鱼、母鱼、皇冠鱼、宠物、金币等移动到前景，不把已存在菜单按钮再移到它们之前。购买母鱼 `SpawnBreederBought`（5264–5276）添加对象和影子后排序；购买 Oscar/Ultra（5278–5308）同样排序。`Board::Update`（877附近）活动路径也排序。新槽位可以在当前排序之后添加，不能将新旧槽位视为完全相同。实际原版对象平级；当前 Web 游戏对象投影在 Board 内、商店是嵌套真实 Widget，故需修正跨层命中。

- PopLib 在既有可选 Modal 命中查找加入默认 false 的 `NativeChildHitOverride` 扩展点，只有实际子对象命中且父本身可接收时才允许改选父代理；不改变旧 Capture/默认命中路径或其它 Widget。
- 实际 `Board` 只对 `nativeModalEnabled`、已越过排序边界的普通 ShopButton 且真实 `nativeTankReceiver` 能命中前景对象时，选择 Board 代理并由原模型接收者处理。保留鱼/母鱼/皇冠/Amp/Coin 各自可见性、命中优先级和 Modal flags。空白位置与不可点击鱼不会拦截实际购买。
- 在普通活动 Board 更新边界与成功购买 breeder/Oscar/Ultra 的已有 spawn-sort 边界标记已经附加的 slot；新添加的 slot 不立即标记，避免错误压在前景下。此为保守宿主投影，并非重建每次原版中途排序。恢复已有 Web checkpoint 时，至少两次 widgetUpdates 的 slot 视为已排序；旧 snapshot 无原版完整平级列表，因此此处是显式确定性恢复约定。新模式没有引入不同随机算法或存档版本，仍是 Modal 实验的 UI 修正。
- 六个历史误接收 checkpoint 全部重新 restoreRun，实际物理点击后均由 Breeder 接收，6/6 生成原诊断食物；点击后完整 Web checkpoint 与原诊断的历史 after 完全相同。并非只比较 food 坐标或钱。

## 4. 原版源码专项

`native-physical-sort-oracle.py` / `native-physical-sort-web.mjs` 锁定18份参考源文件 SHA-256。实际编译 `Board::SortGameObjects`、WidgetContainer 增删/置前/置后/相对顺序、WidgetManager/WidgetContainer 命中查找、Widget::GetInsetRect/IsPointVisible、Rect::Contains 等源函数。槽位数组从实际 MakeAndUnlockMenuButton 提取，核对原58×60 Resize。C++ 是平级对象的静态便携 fixture；Web 使用实际 Board/ShopButton/WidgetManager/模型投影。7个槽位×3位置偏移×64可见性组合=1344个已排序场景，另49个排序后重新添加单一槽位场景。每场240次整数命中查询，包含边界、重叠、普通鱼/母鱼/皇冠/Amp/金币/商店。GCC 与 Clang 每种均1393/1393场、334320/334320次接收者ID和局部坐标全匹配。初始1386/1393，91个查询差异均来自新槽位fixture没有像 C++ 一样重新移到最前，尤其槽位87与144的1像素重叠；调整测试 fixture 的附加顺序后全匹配，未为该fixture修改生产逻辑。此 oracle 验证指定排序边界及静态可见性，不代表任意动态全游戏平级序列、完整 C++ 游戏过程或真实 GUI。

新增12/12实际输入专项：已排序槽重叠、隐藏鱼、金币、Amp、新槽/暂停/活动排序、购买排序、Modal、Tooltip、旧模式隔离、恢复、购买/RNG probe、持有拖动。恢复测试首次构造了违反 soundTick 范围的 synthetic widgetUpdates，改为实际执行两帧后通过，未放松 RunSnapshot 校验。历史与新增测试394/397通过，保留原3个 Breeder 失败，无新增失败。PopLib便携48/48；非Pixi实际 Board、ClassicGame 及依赖严格 TypeScript 编译0错误。未执行完整客户端、实际渲染、系统浏览器输入或原版 GUI 验收。

## 5. 全关卡矩阵与首分歧复核

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| 历史稳定版 v0.25.43（单模式） | 7/8 | 8/8 | 15/16 |
| 原诊断 RTL | 0/8 | 8/8 | 8/16 |
| 原诊断 LTR | 1/8 | 8/8 | 9/16 |
| 初始物理 RTL | 1/8 | 8/8 | 9/16 |
| 初始物理 LTR | 3/8 | 8/8 | 11/16 |
| 修正物理 RTL | 0/8 | 8/8 | 8/16 |
| 修正物理 LTR | 3/8 | 8/8 | 11/16 |

四组完整32场矩阵，共128场（不含4场烟雾测试与首分歧前缀重放）。修正物理19/32胜，13/32失败，19胜局全部保留 Ultra购买/捕食/珍宝覆盖。修正后胜局比错误层级版本少1，未以提高胜率作为修正准则。所有32场完整结果与独立重复32场相等；32份逐动作JSONL.gz逐字节相等。单次修正物理矩阵共105095次合成完整鼠标点击、806211个游戏帧；诊断120810次动作、770338帧；初始物理107127次点击、830659帧。动作及随机抽取证据见各case日志。修正物理与原诊断19/32完整结果对象相同，30/32胜负相同；2场不同胜负均为 LTR legacy（4-3 seed101、4-4 seed2026）诊断失败而物理获胜。不能拿双编译器19/32与稳定单模式15/16直接相减作提升率。

修正后的首分歧共13场，12场 Amp、1场 Coin，0场已排序商店误接收；其余19场映射动作序列及完整结果均一致。首分歧前完整 checkpoint 13/13相等。原17场及修正13场分别存有完整 before/after 检查点及精确输入前缀证据。6个历史商店错误 checkpoint 直接复核6/6。修正没有强迫真实输入模拟诊断绕过的点击优先级，也没有更换 legacy/above 策略、阈值、种子或检查点。原版完整持续游戏的真实等价仍未建立，MSVC参数求值仍未实测确定。

## 6. 复现

先使用既有便携生产构建脚本：
`python -S tools/qa/native-capture-portable-build.py --winfish <repo> --poplib <poplib>`

- `node --test tests/native-physical-tank4.test.mjs`
- `python -S tools/qa/native-physical-sort-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `node tools/qa/native-physical-matrix.mjs <out>/diagnostic diagnostic`
- `node tools/qa/native-physical-matrix.mjs <out>/physical-fixed physical`
- `node tools/qa/native-physical-first-diff.mjs <out> <diff-out> physical-fixed`
- `node tools/qa/native-physical-shop-recheck.mjs <initial-first-diff> <report.json>`

初始错误层级物理矩阵在本轮修改 Board/PopLib 之前运行，QA harness相同；可使用父提交加本轮纯QA脚本复核其原始结果。固定首差复核需要相应压缩checkpoint与逐动作文件。完整证据含旧诊断矩阵、原始/修正/重复四矩阵、全部逐动作压缩日志、首次分歧报告/存档、双编译器抽取源码与哈希、初始失败报告、专项日志与复现脚本。不含编译二进制、商业游戏素材。

## 7. 下一阶段

先把已建立的真实输入驱动扩展为固定物理输入逐事件重放（包括真实持有投食/激光、组合按键、coin转发与暂停菜单）并补足实际绘制路径的可移植检查。当前普通自动玩家全部操作为单次完整点击；真实持有与拖动仅专项测试，不冒充关卡全覆盖。进一步迁移完整 Widget 平级排序及恢复需要 source-backed 证据，特别是同帧新增slot与新增对象的精确边界。优先保留真实输入与诊断双矩阵，不为改善旧通过率回退源机制。之后再扩大原版连续事件/渲染证据及其它关卡，不要求用户本机测试。正式稳定版保持 v0.25.43。
