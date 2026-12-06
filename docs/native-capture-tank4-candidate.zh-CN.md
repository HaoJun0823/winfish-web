# Tank 4：鼠标捕获、物理按钮与普通商店 Tooltip 实验候选

## 1. 基线与范围

从 `6b6a87dbafca30b4e49f069a67cbfed2eed4a141`（Visibility）继续，新增显式 `native-mt-tank4-capture-experiment` / `makeNativeCaptureRandom(seed,globalSeed,order)`，继承普通Adventure 4-3/4-4既有专项。范围仍为Prego/Blip/Amp/Gash受支持组合。PopLib增加可选捕获控制器及浏览器桥接，默认关闭；旧游戏模式和正式稳定v0.25.43保持原行为。没有远程推送或正式发布。部分早期附件已过期，本轮实际恢复Visibility双仓库Git bundle、证据ZIP及原版WinFish源码ZIP，不要求本机测试。

## 2. 原版源码核对与实际接入

### 2.1 真实按钮状态与捕获状态独立

- `SexyAppFramework/WidgetManager.cpp:606–671`：MouseDown先设置mActualDownButtons（left=1/right=2/middle=4），调用MousePosition，再查询命中对象和局部坐标。如果mLastDownWidget非空，接收者覆盖为原捕获对象，但局部坐标仍取**当前新命中对象**。mDownButtons记录捕获的按键集合；mLastDownButtonId分别1/-1/2；设置mIsDown后发送原clickCount。原版在无新命中、已有捕获时未初始化局部坐标；新控制器采用当前捕获对象局部坐标的确定性fallback，不声称复现未定义行为。
- `MouseUp`（571–604）先清除物理按钮位，再检查对应捕获位，清除该位；最后一个捕获位解除捕获。每次有效up都将接收者mIsDown=false，即使其它按钮仍捕获；先发送up再MousePosition。原版平级Widget up及DoMouseUps用自身mX/mY，拖动用GetAbsPos。Web宿主嵌套控件使用绝对位置转换；平级源fixture匹配，嵌套源所有坐标差异未完全迁移。
- `MousePosition`（516–549）先leave旧对象、enter新对象，再move；同对象坐标不变不重复move。`MouseMove/Drag`（673–731）捕获时拖动仍发送原接收者，不进入其他hover对象；拖回原对象时重新enter。`MouseExit`（733–746）仅清除hover及mouse-in，不解除捕获。`RehupMouse`（551–569）已有捕获时只在必要时leave，无捕获且mouse-in时按最后位置重新命中。
- `DisableWidget`（54–80）、`DoMouseUps`（116–124、181–192）及`Widget::WidgetRemovedHelper`（34–63）：移除或禁用Widget时补发捕获的各按钮up，顺序左/右/中，清除捕获及hover，但不清除物理按钮状态。新模式中鱼、金币从实际模型列表移除时释放其捕获。PopLib实际控件移除递归调用捕获释放和RemovedFromManager，支持提示框清理。
- `WidgetContainer::GetWidgetAtHelper`（101–151）先按可见性递归子对象，后按自身mouseVisible/inset/IsPointVisible判断；普通disabled前景命中由`WidgetManager::GetWidgetAt`（93–99）置空，不继续查找下面对象。新可选PopLib查找路径匹配无modal的这部分规则；旧GetWidgetAt保留。
- `Board.cpp:803–850` 检查持续投食m0x4ec及连续激光m0x4ed时读取IsLeftButtonDown和manager最后鼠标坐标；物理左键已放开时清除对应标记，不再继续操作。`Board::MouseUp`（1605–1610）及Fish/Breeder的MouseUp直接清两标记；FishTypePet继承Fish。`Coin::MouseDown`（547–650）可转发局部坐标给Board，但Coin无专门清两标记的MouseUp。因此Coin转发攻击后，物理up仍送给Coin，Board到下一次有效更新才清除持续标记；若Coin在左键仍按住时移除，捕获丢失但真实左键仍为true，原已启动持续动作可继续。新模式采用同一区分，保留已验证NativeInput的持有时间/周期、攻击和投食坐标计算。

PopLib新增 `src/pointer-capture.ts` 的共享 `NativePointerCapture<T>`，同时用于真实WidgetManager可选路径与Tank1Model中的普通游戏对象投影。物理按钮、捕获位、接收对象、hover、最后坐标为独立运行态；未写入JSON存档（既有Web策略为恢复时释放物理输入）。实际Board/ShopButton仍为嵌套Web控件树；Board宿主代理向内部分发原对象事件，保留新命中商店的局部坐标；内部被捕获鱼/金币在Board Update中被移除时，外层代理捕获同时丢弃，不重复发送up。不是重建原版整个全局兄弟Widget树。普通Board/模型与新旧模式分离，诊断shoot/dropFood接口及自动玩家不改。

真实 `AppBase.BindInput` 在启用模式时依据PointerEvent.buttons位差处理物理按键，包含pointermove中出现的鼠标组合按键变化；pointercancel/lostpointercapture/blur以浏览器安全策略释放全部物理按钮/捕获。ClassicGame仅在新实验Board进入时开启该manager模式，离开后关闭；示例客户端contextmenu避免重复转发原生右键，触摸模拟右键仍可用。真实浏览器焦点丢失后的完整原版modal/OS输入重放未验证；暂停/取消时保留Web安全清理，不宣称原版平台事件流完全一致。

### 2.2 普通商店 Tooltip

- `MenuButtonWidget.cpp:12–26` 每个按钮构造一个ToolTipWidget，位置偏移(15,60)。`MouseEnter`（100–105）先基类hover，再调整位置并AddWidget；`MouseLeave`（107–111）移除；`MouseDown`（113–117）先处理按钮按下再移除；`RemovedFromManager`（34–39）移除所属提示框。
- `ToolTipWidget.cpp:7–16` 字体FONT_TINYBOLD，mouseVisible=false，尺寸StringWidth(text)+10与fontHeight+12。`Update`（22–26）每次更新BringToFront。`Draw`（28–37）背景RGB(255,255,200)，黑色边框0,0,width-1,height-1，文字x=5，y=ascent+(height-fontHeight)/2。提示框本身不截获鼠标。
- `Board::MakeAndUnlockMenuButton`（4520–4588）普通Tank4七个slot原英文标签：buy breeder / upgrade food quality / upgrade food quantity / buy carnivore / buy ultravore / upgrade weapon / buy egg piece。新增到en/zh-CN/zh-TW原有键值JSON，按既有繁殖鱼/食肉鱼/超级食肉鱼译名翻译。build-locales实际生成872键×3语言，保留源英文键。
- `NativeTooltip.ts` 真实Widget类复用已加载字体、实际Graphics绘制；实际ShopButton只在新模式构造持久化tooltip，并在enter/leave/down/removal入口管理它。MAX状态不接收鼠标；实际已解锁/升级仍由旧NativeMenu模型状态决定。Tooltip不另建游戏时钟、不持久化，复用真实UI对象。与原版全局兄弟列表不同，此Web Tooltip是Board内兄弟Widget；完整菜单、dialog层次、真实像素、字体资源及系统光标未做原版客户端验收。

## 3. 真实原版 C++ 对照

`tools/qa/native-capture-oracle.py` 锁定16份源文件raw与normalized SHA-256。编译实际WidgetManager::MousePosition/RehupMouse/MouseDown/MouseUp/MouseMove/MouseDrag/MouseExit/MouseEnter/MouseLeave/DisableWidget/DoMouseUps/IsLeftButtonDown/GetAnyWidgetAt/GetWidgetAt，WidgetContainer增删、插入、置前、绝对位置、命中，Widget::WidgetRemovedHelper/GetInsetRect/IsPointVisible/Update及Rect::Contains。编译真实MyLabelWidget、MenuButtonWidget构造/enter/leave/down/RemovedFromManager/SetMaxedOut及Tooltip构造/Update/Draw。原版基类按钮业务回调、焦点/OS、字体/绘制backend是最小fixture，modal/popups不激活。Web对照使用实际PopLib WidgetManager和实际NativeTooltip（通用Receiver/Menu外壳），真实ShopButton与Board另外由下述测试覆盖。无新命中但仍捕获的未定义坐标分支不纳入C++精确对照。

GCC/Clang各35个场景×45阶段，1,575/1,575完整记录匹配；每种编译器2,310条接收事件及840条映射Tooltip绘制调用。比较actual/buttons/lastButton/left/capture/hover/last coords/mouse-in、兄弟顺序、down标记、Tooltip存活/位置/尺寸及事件顺序和绘制请求。场景覆盖多键组合、跨对象第二次按下、拖动、禁用/移除、合成释放、disabled前景阻挡、Tooltip重复进入/按下/离开/MAX/owner移除。最终源代码在两次宿主代理桥接修正后重新执行两种编译器仍全部匹配。模型物理左键清理与实际Coin转发另有真实模型测试；未执行完整原版Board的长程输入重放。

## 4. 实际 Web 与 PopLib 验证

新增20/20真实模型/Board/UI/浏览器事件适配专项。涵盖实际Coin转发激光、立即与延迟释放、组合按键、鱼/金币移除时捕获解除及物理左键保持、边界fallback、取消与活动存档、真实ShopButton提示框单实例/真实Graphics/购买/升级MAX/翻译、实际Board外层代理与内层捕获、disabled阻挡及AppBase.BindInput的合成PointerEvent序列。不是实际浏览器或OS验收。旧模型测试与新增共361/364通过，历史3项Breeder失败断言未修改，无新增失败。

PopLib实际非Pixi模块编译成功；扩大的8个便携测试文件共48/48通过（core、classic、live widget order、resources、font/box、Unicode、audio、OpenMPT生命周期），未执行Pixi适配器及嵌入WASM资产专项。新增显式 `native-capture-portable-build.py` 用实际生产非Pixi模块编译，构建忽略目录内的测试barrel和依赖链接；真实Board.ts及ClassicGame.ts及其传递模块严格TypeScript编译0错误。由此发现之前BoardUI两处泛型推断错误，补明确Image/Font/Color泛型参数后通过，无运行行为变化。首次生成便携脚本的转义错误导致中止，修复脚本后实际复现成功。完整客户端npm build/真实Pixi资源/浏览器渲染仍未完成。

最终固定开局重放48/48，原有映射314,620/314,620条全部匹配（只排除experiment标签），48个summary一致。既有固定重放不记录物理捕获及Tooltip所有新字段，由专项测试补足；未改原自动玩家策略和测试条件。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定版 | 7/8 | 8/8 | 15/16 |
| Visibility RTL | 0/8 | 8/8 | 8/16 |
| Visibility LTR | 1/8 | 8/8 | 9/16 |
| Capture RTL | 0/8 | 8/8 | 8/16 |
| Capture LTR | 1/8 | 8/8 | 9/16 |

父模式32场完整结果与上轮一致。最终新模式32场胜负、结束tick、最终余额及行为覆盖与父模式一致，仅新增RNG模式标识导致traceHash变化；最终重复32场结果对象完全一致。累计96场完整Web关卡测试，17个胜局均保留Ultra购买、捕食和珍宝覆盖。矩阵采用既有诊断自动玩家，不是完整原版物理输入测试。未恢复历史稳定legacy通过率。

## 5. 限制及下一阶段

完整原版Windows Board连续运行仍0次。完整Pixi客户端构建、真实浏览器输入、原版美术字体像素、原版系统鼠标光标、焦点与modal flags分发仍未验收。现有Web模型内层普通对象及外层UI控件树为双层投影；本轮已解决专项验证范围内跨菜单局部坐标与被移除的捕获对象释放，未声称还原所有原版WidgetManager树和重入行为。原版无新命中的捕获第二次按下读取未初始化坐标；此处采用明确fallback。Web宿主取消/失焦及暂停策略主动清理输入，活动存档不恢复物理按下状态。保留三个历史失败断言，不为恢复自动玩家旧通过率而回退已验证机制；仍不发布v0.25.44。

下一阶段重点 **WidgetManager modal flags、焦点及暂停期间的实际更新分发**。核对SetBaseModal/AddBaseModal/RemoveBaseModal、DisableWidget/DoMouseUps、InitModalFlags、WidgetContainer::UpdateAll、Board::PauseGame与原版菜单对话框进入/退出。先验证允许mouse/update/draw的独立flags和捕获释放，尤其是普通Board被暂停时基础时钟、各兄弟Widget、Tooltip与对话框自己的计时。复用本轮共享捕获和之前LiveWidgetList，而非另写平行近似调度。继续在可移植C++ fixture及真实Web类范围内核对，不要求本机测试。

## 6. 复现

- `python -S tools/qa/native-capture-portable-build.py --winfish <winfish-web> --poplib <poplib-web>`（隔离便携编译；正常完整客户端仍使用项目既有构建）
- `python -S tools/qa/native-capture-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `node --test tests/native-capture-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --capture-only`；父模式`--visibility-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --capture`
- `python -S tools/qa/native-capture-replay-check.py --old <上轮fixed-visibility> --new <本轮fixed-capture-final> --out compare.json`

证据ZIP保存最终双编译器提取源码、输入、逐记录输出、参考文件哈希、编译/测试日志、完整三次矩阵、固定重放和复现代码。独立复核旧固定轨迹需上轮Visibility evidence.zip中的fixed-visibility。无编译二进制。
