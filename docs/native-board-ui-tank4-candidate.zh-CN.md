# Tank 4：原版 MessageWidget 与商店 Slot 生命周期实验候选

## 1. 基线及范围

从 `c0cd823`（BoardClock）继续，新增显式 `native-mt-tank4-board-ui-experiment` / `makeNativeBoardUIRandom(seed,globalSeed,order)`，继承此前普通Tank4全部实验机制。范围仍为普通 Adventure 4-3/4-4、Prego/Blip/Amp/Gash 组合；非Bonus、Challenge、VT、Sandbox及其他特殊模式。正式稳定 v0.25.43 `362c6a4` 不修改，PopLib `6e7778c` 不修改。无远程推送、合并或发布。部分早期上传附件已过期，本轮所需上轮Git bundle、证据及原版源码已实际恢复；无需本机测试。

## 2. 原版源码依据

### 2.1 持久化的消息 Widget

- `Board.cpp:206` Board构造一个空文字MessageWidget；`InitLevel:2743–2747` 把其注册到WidgetManager并清除54个一次性标记。普通Tank4-3/4-4的StartGame没有欢迎提示；原MessageWidget构造timer185，初始文字为空。不是每条消息重新创建Widget。
- `MessageWidget.cpp:10–26` 原位置(90,445)，宽460，高outline字体高度+6，普通前景RGB(180,250,90)、轮廓RGB(0,75,0)，鼠标不可见，ID=-1、非闪烁。
- `Board::ShowText:287–311`：ID=-1时无条件替换、非闪烁100/闪烁500；编号0..53只显示一次，尽管flag分支写500，末尾无条件覆盖185。已经显示过的编号保留文字、ID、timer和闪烁，但函数末尾仍恢复普通颜色。
- `Board::ResetMessageWidget:5008–5012` 仅比较当前数字ID，匹配则timer=0，不清空字符串或销毁对象。
- `MessageWidget::Update:32–37` Board存在且非暂停、timer>0时递减；没有基类Widget::Update。`Draw:39–64` timer<=0不绘制，闪烁时timer%32>=27隐藏；局部x=(460-outline.StringWidth(text))/2+2，局部y=ascent+(height-fontHeight)/2，均整数除法；同位置先outline轮廓再body前景，颜色来自存储状态。
- `Board::SortGameObjects:2126–2128` 在普通金币、珍珠之后、Overlay2之前移动消息Widget。Board生成入侵提示后，该消息本帧还会经历独立MessageWidget Update；因此正常生成274后可见状态是273。原版游戏结束暂停时该递减冻结。
- `Board.cpp:968–996` 入侵预警直接改文字、计数274、非闪烁、红色前景及深红轮廓，不改变消息ID；1099–1104的组合入侵玩笑只替换文字并置shown[46]，保留计数/颜色/ID。
- `Alien.cpp:526–537` Psychosquid回血被击时调用ShowText(true,-1)；227–241切回攻击形态时ResetMessageWidget(-1)，不比较英文内容。源Tank4普通路径无Tank1新手第一枚蛋提示（Board::HandleBuyEgg:3270–3271）。

### 2.2 普通菜单 Slot

- `Board::InitLevel:2678–2684` 初始化槽位为不可用、未解锁；`DeterminePricesAndSlots:3973–4007` 普通Tank4七个实际位置为 breeder、food quality、food limit、Oscar、Ultra、weapon、egg，编号[1,2,3,4,9,10,11]。x=[18,87,144,217,290,363,436]，y=3，58×60。价格[200,200,300,1000,10000,5000,50000或75000]。现有Web配置一致，本轮保留价格及购买可用性。
- `MakeAndUnlockMenuButton:4520–4589` 负槽位拒绝；只有物理槽尚无按钮才构造、AddWidget、设置贴图和配置，标记unlocked，计数+1。重复调用不会重启hatch。按钮不参与Board Sort的BringToFront列表，因此在当前更新中加入的按钮通常位于当前列表末尾，之后下一次完整Sort把其他映射对象移到其前方（显示顺序上的后面）；既有按钮自身相对顺序不变。
- `MenuButtonWidget.cpp:12–26` 独立动画计数m0x138=0、m0x13c=0；`Update:41–51` 先WidgetContainer::Update（基础计数），非暂停时m0x138++及正hatch--。`MenuButtonSetupNoVT:4741–4742` flag为true置hatch=8，购买升级会调用重新配置。
- `Draw:53–98` mouseVisible && hatch<7才绘制主体、图标和数量文字；可动画图标用(gameUpdateCnt/2)%mNumCols，不是硬编码10帧。价格始终绘制；hatch为1..6时绘制HATCHANIMATION的(6-hatch)/2；主体显示时全幅reflection，否则clip到局部(0,40,58,20)后绘制reflection。
- `SetMaxedOut:139–146` 关闭mDoFinger/mMouseVisible、清空数量文字、价格MAX。普通最大food type=2、food limit=9、weapon=12；武器达到12且flag为true的配置触发非闪烁可重复Rapid Fire提示。源菜单图标配置包括Breeder(8,2)、Oscar(8,3)、Ultra(10,2)、food(9,3,row1或2,col0)、laser(7,3,col=weapon-2)、egg(7,3,col=m0x43c-1)。Web eggPieces从0起，映射对应。
- `Breeder.cpp:579–599` 成为中型后创建Breeder槽；`Fish.cpp:1738–1743` Tank4古比鱼大型时创建food level/limit/Oscar；`Board::HandleBuySlotPressed:4152–4165` Oscar购买依次创建Ultra/weapon/egg；4213–4221 Ultra购买确保weapon/egg。`FishTypePet.cpp:145–152` Blip在游戏tick>200且未全部解锁时先PlaySample SONAR，再遍历所有slot编号，原不适用的槽位被拒绝；本轮调用新slot创建入口并使用既有SONAR共享冷却。
- `Board.cpp:4121–4149,4222–4228,3287–3288` 普通食品升级、武器及蛋购买均重新配置按钮并PlaySample(BUY,3,1.0)，本轮对应这些路径使用Board基础时钟共享BUY冷却。

## 3. 实际 Web 接入

新增 `NativeBoardUI.ts`。消息元数据 `nativeMessage` 保存id/blinking/foreground/background/seen，复用原Board公开 `message`/`messageTicks` 字段作为同一个映射消息对象的文本和timer，避免复制两套会漂移的计时器。真实 `Tank1Model` 的消息创建、重复ID、直接入侵写入、回血及reset入口均接入。过期消息保留对象身份。`nativeMenu` 按实际解锁创建顺序保存七类slot身份、hatch、activeUpdates、widgetUpdates。原有公开unlocked flags仍为游戏可用性依据，新增slot state与其严格一致。Blip实际入口、Breeder摄食、古比鱼成长、Oscar/Ultra购买及所有可升级普通槽实际入口已连接，重复解锁不改旧state。保留原购买接口不把hatch作为额外限制（源mouseVisible与hatch绘制条件不同）。原BoardClock mode及以前模式继续走旧表现层计时，不改变其快照和模型轨迹。

`NativeTank4WidgetSchedule` 将message纳入源顺序，新增stationary members投影表示MenuButtonWidget并非SortGameObjects移动项。每帧初始顺序为已有菜单（保持创建顺序）及其他排序对象；新菜单加入活动列表尾部，不以其创建单独触发完整sort。之后确有sort触发时其他映射对象BringToFront；继续使用真实PopLib LiveWidgetList cursor/stamp。跨多个不同生产者副作用仍以现有回调为边界，未还原每个OS/GUI指针及Board sort调用；实际Board UI为Web父子控件，非原版每一控件独立的全局兄弟结构。暂停model tick增加菜单基础计数，不推进active/hatch及消息timer；真实modal时钟仍不属于本轮完整验证。

`Board.ts` 使用实际 `drawNativeMenuSlot` / `drawNativeMessage` 生产绘制helper；原图像偏移、帧、两种文字颜色、显示门、反光clip，继续用实际资源和本地化字体度量。`ShopButton` 在新模式只读取持久化计数，不再独立消耗旧unlockTicks，按nativeMenu创建顺序生成真实Web按钮，升级/解锁购买后同步可见性，MAX关闭鼠标。当前按钮事件仍走已有Web UI按下逻辑；tooltip、原版所有控件点击/hover/focus/捕获及完整真实兄弟绘制层序未迁移。

`RunSnapshot` 新增三个字段nativeMessage/nativeMenu/nativeBuyAt，严格验证模式、消息ID与shown集合、颜色组合、timer、slot唯一及允许编号、unlocked标记一致、hatch 0..8、Widget和active计数域、Board基础声音戳。旧实验拒绝混入新字段。普通手动暂停加载仍沿用旧策略；本轮非原版二进制存档兼容。

## 4. 原版专项对照

`tools/qa/native-board-ui-oracle.py` 锁定13份参考文件raw/normalized SHA-256；直接编译真实Board::ShowText/ResetMessageWidget/SortGameObjects/MakeAndUnlockMenuButton/MenuButtonSetupNoVT/GetMenuButtonById、Tank4价格位置分支、MessageWidget constructor/Update/Draw、MenuButtonWidget constructor（含基类初始化）/Update/Draw/Configure/SetSlotPrice/SetMaxedOut、真实WidgetContainer列表操作、Widget::Update、WidgetManager::UpdateFrame。以固定非运动fish/coin callback模拟当帧产生消息或slot，测试正常/暂停/同成员重排/重复unlock/升级/MAX/消息直接替换、编号重复及计时终点；不执行完整原版Board及真实全部购买逻辑。字体宽度/高度/资源列数为相同明确合成fixture，native Graphics stub记录原调用，Web使用实际模型tickProjectedWidgets及生产renderer helper记录同一绘制命令。基础按钮画面记为body调用，不比较底层ButtonWidget图片像素或真实font glyph。实际生产绘制API另外用真实PopLib Graphics/Image/Color/Font声明检查及指令测试。

GCC、Clang各24场景×210帧，5,040/5,040条记录精确一致；每种编译器34,344条slot状态、138,126条映射绘制请求。对照实际物理队列顺序、消息text/timer/id/blink/colors/seen、菜单hatch/active/base counts/mouseVisible、绘制操作及坐标。初始C++ fixture编译遗漏了未执行的TimeTrial分支声明，修正外壳后通过；未改参考函数。首次Web回归严格存档检查暴露Blip批量解锁未同步新slot对象，修复实际生产入口，未放宽验证。首次renderer generic签名校验有TS类型推断问题，使用NoInfer修正后通过；不改变运行行为。

## 5. 实际游戏回归

新增18项实际模型专项18/18通过（真实Board初始化、消息生命周期、重复编号、入侵帧、真实Psychosquid击中与reset、Breeder/古比鱼实际成长、Blip、Oscar购买、升级/BUY/rapid fire/egg、暂停、存档、真实Graphics指令与旧模式）。选取历史+新模型303/306，原三项失败保留无新增，PopLib6/6。原模型TS仍有10条既有传递UI诊断，无gameplay诊断；实际PopLib graphics/widgets子集编译通过，生产renderer helper独立TS签名通过。完整PixiJS客户端、真实资源及浏览器测试未完成。固定开局48/48，既有映射轨迹314,620/314,620匹配（仅排除experiment标签），summary一致；旧映射并未包含新增UI全部字段，UI由新专项覆盖。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定版 | 7/8 | 8/8 | 15/16 |
| BoardClock RTL | 0/8 | 8/8 | 8/16 |
| BoardClock LTR | 1/8 | 8/8 | 9/16 |
| BoardUI RTL | 0/8 | 8/8 | 8/16 |
| BoardUI LTR | 1/8 | 8/8 | 9/16 |

完整父模式32场与上一轮完整结果对象一致。最终新模式32场与父模式全部胜负、结束tick、最终余额、行为覆盖等字段一致，仅traceHash因新增持久化UI状态变化。全部17胜局保留Ultra购买、捕食及珍宝覆盖，legacy LTR 4-3 seed65537仍81244 tick胜局。不更改自动玩家及测试阈值。本轮完成96场完整Web矩阵（父32、早期已修复新候选32、最终新候选32，另有最初因Blip存档验证漏接而中止的日志）。早期新候选与最终版在所有非hash字段上32/32一致；4场全结果一致、28场traceHash因最终SONAR共享冷却戳变化。没有把这两版的运行称为最终代码的完全相同重复运行。

## 6. 限制及下一阶段

本轮原版完整Windows Board连续运行仍0次；不把提取的C++函数对照、固定回调和Web回归视为完整原版运行。未实现全部真实PopLib sibling tree、动态sort的每个中间副作用、原版Tooltip和全局输入捕获、所有音效共享槽位及完整音频后端、原版字体与资源真实画面、modal暂停和系统时钟。普通消息与槽位的持久化映射为工程选择，不保证native二进制存档布局。历史稳定通过率仍未恢复，因此仍保留实验分支，不发布v0.25.44。

下一阶段优先核对 **Board 收尾和界面金额状态**：已定位`Board::Unk02/Unk04`、`UpdateMoneyLabelText`、`Buy`、`Unk13`及原版Tooltip/菜单输入的剩余映射。先检查真实金额标签刷新、pending coin结算、最终买蛋/死亡边界的逐事件顺序和普通Board结束生命周期，再考虑统一剩余真实Widget调度。已有金币和游戏结束专项应保留作为对照，不能只重新实现一个金额公式就宣称整套Board已一致。无需本机测试。

## 7. 复现

- `python -S tools/qa/native-board-ui-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `node --test tests/native-board-ui-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --board-ui-only`；父模式`--board-clock-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --board-ui`
- `python -S tools/qa/native-board-ui-replay-check.py --old <上轮fixed-clock> --new <本轮fixed-ui> --out compare.json`

证据ZIP保留最终双编译器实际提取源码及输入、逐记录输出、源码hash、模型及编译日志、全部完成的矩阵与最初中止日志、固定开局及复现代码。独立比较旧固定轨迹需上一轮BoardClock evidence.zip中的fixed-clock。无编译二进制。
