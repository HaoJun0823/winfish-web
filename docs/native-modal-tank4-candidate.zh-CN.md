# Tank 4：Modal flags、焦点及普通暂停分发实验候选

## 1. 基线与范围

从 `a473970a00a96b341e69ce43bf8bdfa399635781`（Capture）继续，PopLib从`0e9cbbe33514bcecb32504a533374da0b4344a2a`继续。新增显式`native-mt-tank4-modal-experiment` / `makeNativeModalRandom(seed,globalSeed,order)`，继承普通Adventure 4-3/4-4既有专项。适用既有Prego/Blip/Amp/Gash支持范围。PopLib新增可选native modal路径，默认关闭；旧模式和正式稳定v0.25.43不动。不推送、合并或正式发布。早期部分附件已过期，本轮实际恢复Capture Git bundle、验证ZIP及原WinFish源码ZIP，不需要本机测试。

## 2. 源码规则及真实接入

### 2.1 Flags.h及Widget遍历

- `SexyAppFramework/WidgetManager.h:19–27` 六个原权限位UPDATE=1、MARK_DIRTY=2、DRAW=4、CLIP=8、ALLOW_MOUSE=16、ALLOW_FOCUS=32。`Flags.h`的ModFlags/GetModFlags定义(flags|add)&~remove，remove优先。默认manager flags=61；默认below-modal移除16|32（48），得到13，仍允许UPDATE/DRAW/CLIP。默认窗口失焦modifier为零，可独立配置。
- `InitModalFlags`（WidgetManager.cpp:365–370）over由当前manager focus及lost-focus modifier决定；under再应用below-modal modifier；mIsOver初始为base modal为空。`AutoModalFlags`在进入每个Widget时同时修改over/under，离开时恢复这两组bits，但不恢复mIsOver。`UpdateAll`（WidgetContainer.cpp:479–517）遍历实际兄弟列表，遇到base modal即将共享mIsOver设true；子树跨越modal后后续祖先兄弟也处于over。父Widget缺少UPDATE仍遍历孩子，子Widget可通过自己的modifier重新加入UPDATE。UPDATE独立于mVisible；MARK_DIRTY独立于UPDATE。原版每个Widget每个manager frame最多一次自身Update，允许移动后再次遍历子树。
- `UpdateFrame`（474–487）先初始化flags、递增manager计数并设置其last frame，防止重复manager Update。`UpdateFAll`（523–549）按权限执行分数更新，仍共享modal边界，不递增普通frame计数。实际PopLib复用LiveWidgetList，新增modal context；未改变旧模式快照遍历。
- `DrawAll`（555–597）权限分别控制裁剪和本Widget Draw；禁止父Draw不意味着禁止子Draw。原版`DrawScreen`（398–470）top-level遇到modal时先设over，再检查visible/dirty。Web是full repaint，采用该top-level latch和实际Graphics调用，未移植DDImage、dirty-region呈现及deferred overlay。原版`DrawWidgetsTo`另有独立实现，本轮不宣称两者完全相同。
- `GetWidgetAtHelper`（101–151）使用当前container modifier，逆向遍历兄弟，应用对象modifier及below-modal modifier；从可接收鼠标的visible对象递归子树，再判断本身inset/point。`GetWidgetAt`最终拒绝disabled命中，不穿透该前景对象。输入路径的逆向below局部状态与更新/绘制的正向共享mIsOver不同，未混用。保留原有未启用模式行为。`IsBelowHelper`（153–185）preorder查找两个对象，先出现的身份决定结果。

新增PopLib `modal-flags.ts`与实际WidgetManager可选modal路径，真实UpdateFrame/UpdateFrameF/DrawWidgetsTo/GetWidgetAt接入。父子flags与live-order/捕获机制复用，不另建独立游戏调度器。原版源flags支持比普通游戏实际使用更广的组合；生产普通游戏默认使用48屏蔽，非默认UPDATE/DRAW/CLIP组合通过真实PopLib测试验证，而非声称实际WinFish普通Board会主动配置这些组合。

### 2.2 Modal栈、焦点及捕获

- `SetBaseModal`（218–248）先设base与modifier；若remove ALLOW_MOUSE，则分别清除位于其下的hover和capture，释放捕获时先将buttons置0、captured置null，再按左/右/中发送合成MouseUp；**actual物理位不清**。若remove ALLOW_FOCUS且当前焦点在modal下，先清引用再LostFocus。不对上层/无关对象做同样限制。新增NativePointerCapture.restrict复用原捕获对象及真实释放路径。
- `AddBaseModal`（250–265）压入自身、上一个base/focus/modifier；`RemoveBaseModal`（267–307）仅顶层匹配时恢复，非顶层先返回；Widget移除通过`WidgetRemovedHelper`（Widget.cpp:34–63）置空历史prevBase/prevFocus引用，后续弹栈自动跳过无效历史层。保留source的focus恢复调用顺序与nullptr分支，不把modal关闭次数直接等同于有效栈深度。`DisableWidget`（54–80）清当前hover/capture/focus/base的身份匹配状态。
- `SetFocus`（317–334）原焦点LostFocus，新对象必须属于manager，manager有focus才GotFocus。`GotFocus/LostFocus`（336–363）失焦时清actual并释放记录的键位，保留focus引用；不直接等同于DoMouseUps。`KeyDown/Up/Char`（756–806）使用原有0..254键位，Ctrl+Tab发送defaultTab，Ctrl+Tab的KeyUp过滤。新模式接入实际Widget focus钩子及按钮按下的WantsFocus。`ButtonWidget::MouseUp`（249–257）采用mIsOver且manager有focus才Depress；新模式不额外要求release hit或disabled状态。宿主键盘事件/原版cheat及系统窗口消息没有全面接入，manager键盘API由专项调用验证。
- AppBase实际浏览器window blur/focus通知新manager焦点状态，同时保留此前浏览器取消输入释放物理捕获的安全策略。这一宿主策略与原版LostFocus本身的纯状态处理明确区分；未加入新的浏览器键盘快捷键。平台背景暂停、host settings和触摸策略继续沿用既有Web行为。

### 2.3 实际普通游戏暂停与对话框

`SexyAppBase::AddDialog`（981–1001）先AddWidget，模态时AddBaseModal再ModalOpen；KillDialog（925–960）先移除dialog Widget，再ModalClose与RemoveBaseModal。`WinFishApp::ModalOpen`（714–719）按ShouldKillDialog调用Board PauseGame(true)；KillDialog（675–690）无剩余dialog时恢复Board等焦点，再按ShouldKillDialog恢复暂停。`ShouldKillDialog`（1426–1441）普通顶层dialog除31/32外暂停Board，额外Store/Pets/SimSetup/SimFish屏幕也参与。本轮只接入普通现有TankMenu、OptionsDialog、NoticeDialog，不迁移VT特殊dialog id、完整原版app对话框系统及LostFocus专属暂停窗口。

ClassicGame在进入新实验Board时启用manager modal模式、设Board焦点；离开时清理现有modal、焦点并恢复旧manager行为。所有既有modal加入路径统一调用addModal，在新模式注册base；closeModal先移除Widget再按栈恢复。普通generic notice若自己暂停了active Board，关闭时仅恢复其拥有的暂停；已暂停的菜单/Options仍由现有明确回调维持暂停/返回/恢复。保留Web实际全屏dialog嵌套布局与视觉效果，不重建原版全局兄弟树；标准普通dialog权限与捕获行为通过生产类测试核对。

`Board::PauseGame`（2141–2165）仅在状态变化时运行；进入pause只设置mPause；恢复时清m0x4ec/m0x4ed、刷新金额标签，调用VT/日期/歌曲相关辅助函数，再mPause=false。普通新模式`Tank1Model.setPaused`严格按暂停转换处理已映射latch/label，不再对每次pause调用都取消物理捕获。原版平台/VT/鱼歌相关调用仍不在普通范围。实际Board的MouseUp代理保留manager actual按钮位；正常与合成release坐标均保留，不重复伪造物理up。原Board::Update（603–615）Widget基计数、非零feedDelay递减在pause早退之前；活动GameUpdateCnt只在非暂停路径递增（879–887）；普通Fish/Breeder更新早退，MenuButtonWidget::Update（41–51）每次base update但active/hatch只非暂停，MessageWidget::Update（32–36）只非暂停减timer。新模式复用已验证BoardClock、NativeMenu、NativeMessage及Bilaterus部件base更新。默认modal不禁止这些基础回调，游戏暂停与权限层独立。物理捕获和UI modal栈是瞬态状态，活动JSON checkpoint不恢复按住按钮或dialog层级。

## 3. 双编译器源码验证

### 3.1 Modal flags与真实框架遍历

新增`native-modal-oracle.py`与`native-modal-web.mjs`，18份源码锁定raw/normalized SHA-256。直接包含实际Flags.h；提取编译真实WidgetManager的Set/Add/RemoveBaseModal、GetWidgetFlags、InitModalFlags、SetFocus/Got/LostFocus、KeyDown/Up/Char、鼠标事件、DisableWidget/DoMouseUps、命中及UpdateFrame/UpdateFrameF；真实WidgetContainer::IsBelowHelper/IsBelow、UpdateAll/UpdateFAll/DrawAll、GetWidgetAtHelper、增删/置前/坐标，真实Widget::WidgetRemovedHelper/Update/焦点、Rect::Contains。DrawScreen top-level实际loop改为所有可见对象full repaint，移除后端专用调用/计数；Graphics、平台/焦点/业务回调为最小fixture。对照实际PopLib WidgetManager，真实flags上下文与live遍历，合成固定控件几何，包含受控更新时reorder。不是原版完整DrawScreen/DDImage/dirty-region、OS窗口/输入、popup或全游戏。

60场×54步每种编译器3,240/3,240条精确匹配；每种编译器4,744条回调、5,062条draw/clip请求。覆盖不同below及本地add/remove组合、默认权限、层叠modal、下层先移除、焦点恢复、按键与物理捕获、失焦modifier、nested base、隐藏base、fractional update、重排。首次比对3180/3240，60条均为实际实现错误的Tab字符串转义；修复后GCC与Clang全匹配。保持初次报告供审计。

### 3.2 普通Board暂停转换及基础时钟

新增`native-modal-pause-oracle.py`与adapter，锁定5份（均为上述18份子集）。实际编译完整`Board::PauseGame`、`MenuButtonWidget::Update`、`MessageWidget::Update`、Widget/WidgetContainer基础Update；从实际Board::Update提取pause/clock前缀、物理左键释放语句及active tick增量。无关source motion、VT/日期/歌曲/图像回调最小桩；held interval刻意低于repeat触发阈值（该专项不重复验证激光/投食循环）。Web使用实际Tank1Model.setPaused/tick，固定普通4-4场景、初始feedDelay/hatch/message、受控物理位/现金修改。48场×21步，各1,008/1,008条GCC及Clang精确匹配，核对暂停、active/base tick、feedDelay、feed/laser latch、左键、menuActive/menuWidget/hatch/message及金额标签。最初C++外壳缺少mWidgetManager指针，随后Web fixture遗漏解锁slot；两处仅修复fixture，最终两种编译器匹配。并非原版全Board或app完整回放。

## 4. 实际Web与PopLib验证

新增21/21真实模型/UI/manager测试，包括各权限独立性、nested latch、fractional update、live reorder、捕获合成release顺序、out-of-order modal、focus/key、实际pause/menu/Options/notice、Tooltip移除、实际Board代理物理位、Bilaterus部件计数、快照兼容、screen切换清理。实际ClassicGame、Board、TankMenu、OptionsDialog、NoticeDialog、ResourceManager、Graphics等执行；合成资源不是真实商业素材。历史及新增模型/UI测试382/385通过，原3项Breeder失败断言保留，无新增失败。PopLib便携8个测试文件48/48；真实非Pixi生产模块和Board/ClassicGame传递依赖TypeScript专项编译0错误，复用`native-capture-portable-build.py`。没有完整npm/Pixi/实际浏览器像素验收。固定重放48/48，原有314,620/314,620条映射记录匹配（仅排除experiment标签），48个summary一致；旧固定轨迹不记录新增modal/焦点字段，专项另覆盖。未改自动玩家或测试阈值。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定版 | 7/8 | 8/8 | 15/16 |
| Capture RTL | 0/8 | 8/8 | 8/16 |
| Capture LTR | 1/8 | 8/8 | 9/16 |
| Modal RTL | 0/8 | 8/8 | 8/16 |
| Modal LTR | 1/8 | 8/8 | 9/16 |

父模式32场结果对象与上轮一致；新模式32场所有胜负、结束tick、最终余额及行为覆盖结果字段一致，仅RNG模式标识导致traceHash变化。最终重复32场完整结果对象完全一致。本轮累计96场完整Web关卡测试，全部17个胜局保留Ultra购买、捕食和珍宝覆盖。诊断矩阵不能充分覆盖新增真实modal/物理输入；历史legacy通过率仍未恢复。

## 5. 限制与下一阶段

原版完整Windows Board连续运行仍0次；完整Pixi/npm客户端构建、实际浏览器和原版商业素材像素验收未完成。Modal权限/更新/焦点的便携fixture证据不等于原版DDImage、dirty-rectangle、deferred overlays、通用OS焦点、完整dialog系统或真实键盘输入完全一致。原版普通Board默认使用mouse/focus屏蔽；生产游戏仍采用Web嵌套控件与对象模型投影，不声称所有非默认flags已传播到每个原版游戏兄弟对象。普通PauseGame恢复的VT/日期、歌曲后台及ID31/32等特殊对话框不在本轮范围。浏览器blur/cancel、host setting和存档恢复保留显式安全释放策略。保留三个历史失败断言，不为旧自动玩家通过率而回退已验证的源机制；不发布v0.25.44。

下一阶段优先转向**真实输入驱动的完整Web关卡验收**：保留现有legacy/above诊断矩阵，另增物理WidgetManager→Board→普通对象的完整点击/拖动/释放/购买/模态暂停自动玩家及逐事件轨迹。先在4-3/4-4对比同一策略经诊断与物理输入执行的第一处差异，记录捕获、命中对象、局部/全局坐标、latch、seed/global消耗及真正购买/食物/攻击结果。不把新测试策略替换旧矩阵，不把Web-to-Web结果称作原版连续对照。若定位到真实源差异再改生产逻辑。可继续建立原版可移植专项，不要求用户本机运行。

## 6. 复现

- `python -S tools/qa/native-capture-portable-build.py --winfish <winfish-web> --poplib <poplib-web>`
- `python -S tools/qa/native-modal-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `python -S tools/qa/native-modal-pause-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `node --test tests/native-modal-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --modal-only`；父模式`--capture-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --modal`
- `python -S tools/qa/native-modal-replay-check.py --old <上轮fixed-capture-final> --new <本轮fixed-modal> --out compare.json`

证据ZIP包含最终两种编译器的两项source oracle、源码哈希、实际提取源码和Flags.h、输入输出、测试日志、三次完整矩阵、固定重放、初次不一致报告和复现代码。独立复核旧固定轨迹需要上轮Capture evidence.zip中的fixed-capture-final。无编译二进制。
