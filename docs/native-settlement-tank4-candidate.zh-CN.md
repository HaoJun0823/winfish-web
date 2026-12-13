# Tank 4：Board 金额状态与终局结算实验候选

## 1. 基线、范围与目标

从 `1b635f15c7cc3986711b834958da9eb56c07f76b`（BoardUI）继续。新增显式 `native-mt-tank4-settlement-experiment` / `makeNativeSettlementRandom(seed,globalSeed,order)`，继承此前的普通Tank4实验路径。范围仍为普通Adventure 4-3/4-4与既有受支持宠物组合；不包含Bonus、Challenge、Time Trial、VT、Sandbox、Relax或新手贷款。正式稳定v0.25.43不修改；PopLib `6e7778c` 不修改；不合并、发布或推送。部分早期附件已过期，本轮实际从可读的BoardUI Git bundle、证据ZIP及原版源码ZIP恢复工作区，不要求本机测试。

## 2. 源码依据及实际改动

### 2.1 现金、购买能力及金额标签

- `Board::Unk10`（Board.cpp 3064–3088）累加已拾取但仍在活动列表的普通金币、Niko珍珠及Larva价值。普通Tank4受支持范围实际采用普通金币，不额外引入未覆盖对象。Web继续使用实际`pendingMoney` getter，排除已移除对象。`Coin::GetValue`（Coin.cpp 705–762）普通值为silver15、gold35、star40、diamond/penta-diamond200、普通pearl500、treasure2000。
- `Board::Buy`（4845–4879）在现金不足时才检查待到账金额；购买成功扣现金，不消费、移除或提前结算pending，也不把负数夹到0。已有现金计算大体正确，此次新增统一的`nativeBoardBuy`实际入口及金额标签刷新，不把旧逻辑误称全部错误。
- `UpdateMoneyLabelText`（4836–4843）设置实际现金的十进制字符串（非pending总额）。`Board`构造（189–204）标签x535、y40、width80、右对齐、FONT_CONTINUUMBOLD12、RGB(180,255,90)。`MyLabelWidget::Draw/SetLabel`（20–46）按字体宽度右对齐，刷新文字并MarkDirty。生产Web保存独立`label`并调用真实字体度量、颜色与坐标；与旧颜色近似区分。标签及闪烁绘制位于背景/HUD阶段，仍是Web控件树投影，不声称完整原版兄弟绘制层序。
- `Coin::Update`到账分支（Coin.cpp 330–344）：基于旧Widget y<40，先Remove再ReceiveMoney。`Coin::ReceiveMoney`（764–768）置mShouldSave=true，调用`Board::Unk07`（2925–2946）增加现金和m0x460实际收入，现金仅上限9999999。新模式在真实Coin更新后立即从Web活动列表移除，随后记录收入、存档资格、标签；未拾取金币过期移除不刷新金额或增加收入。实际积分不因上限夹值而截断。保留既有连续坐标与整数旧Widget坐标规则。
- `DropFood`普通容量拒绝分支（4881–4907）在无potion且无ordinary/bilaterus敌人时加回食物价格，再做现金上限和标签刷新。即使不退款也刷新标签；不属于Coin收入。新模式复用实际Board输入与容量检查；不引入未覆盖的外来食物、歌曲或其它特殊对象逻辑。

### 2.2 购买失败反馈与暂停时钟

`Board::Buy`手动失败调用PlaySample(BUZZER,3,1.0)后设置m0x450=70，无论声音是否被冷却抑制；静默购买失败只在计数为0时设70。`Board::Update`（603–615、852–854）先经过暂停返回，普通活动路径在held输入之后递减正计数。`Board::Draw`（1178–1179）当计数>0且%20<10时在(545,39)绘制IMAGE_MONEYFLASH。`nativeEconomy.flash`是真实持久化状态，不再从声音事件猜测显示；普通手动投食、自动held-input和实际商店购买均调用同一经济路径。暂停期间游戏时钟/flash冻结，仍收到Board基础更新时声音冷却按独立Widget时钟推进。恢复暂停刷新金额标签（源PauseGame 2141–2164）；完整modal系统调度、原版捕获状态仍未迁移。

### 2.3 存档资格与普通关卡结束

原Board构造mShouldSave=false。`GameObject::Unk02`（463–483）在真实摄食时置true；实际Breeder、guppy、Oscar、Ultra摄食入口加入对应标记，保持既有饥饿/随机机制。Coin到账置true；单纯投食、购买或容量退款不置true。该状态名`saveEligible`是对原mShouldSave的限定映射；**并未修改Web已有自动JSON checkpoint策略**。原版LoadGame会重新置true（Board.cpp 2647），Web JSON恢复为保持确定性保存/恢复，保留已存映射值，不声称原版二进制存档语义完全相同。

`Board::HandleBuyEgg`（3223–3361）普通Adventure的最终购买：成功扣款/标签刷新→m0x43c++及MenuButtonSetup→BUY→Unk02记分→mShouldSave=false→Unk04结算→记录Adventure成绩→NextLevel/解锁宠物及切换Hatch界面。源m0x43c从1开始，Web eggPieces从0开始。`Unk02`（2842–2850）是(28*mGameUpdateCnt-m0x3b8)/1000整数截断；普通StartGame将游戏计数/时间起点归零。`NativeBoardEnd.scoreSeconds`固定于最终购买时，实际ClassicGame成绩入口读取此值，旧模式仍沿用现有elapsedSeconds。完整Profile、真实高分文件及Hatch界面切换未在原版程序中运行。

`Unk04`（2882–2891）仅把Unk10加到现金并夹在0..9999999，刷新标签；不是ReceiveMoney，不增加m0x460，也没有逐个删除pending金币。新模式保留终局pending对象状态，记录cashBefore/pendingAtEnd/cashAfter/arrivedEarned/scoreSeconds/reason/tick，终局只结算一次。Web继续用won/paused或gameover等待状态冻结模型；原版胜利直接切换界面而不是给旧Board设置mPause，这里为显式投影差异。游戏失败（Board::Update 1111–1125）在普通Board回调检查HasAnyFish，PauseGame(true)，mShouldSave=false，Unk04，再触发game-over；实际Web在兄弟对象更新之前执行，避免刚好到达金额栏的金币重复计入收入。终局状态不允许作为活动存档恢复。

`Board::Unk13`（3120–3131）调用每个GameObject::Unk03（GameObject.cpp 485–512）；后者对mVirtualTankId<0立即返回。普通对象构造的该ID为-1。本轮编译真实函数并检查普通对象每日状态不变，未把VT日期、心情/喂养统计或墙钟引入普通Tank4。

## 3. 接入和兼容

`NativeSettlement.ts`集中源金额/标签、容量退款、flash、到账、终局与绘制函数。`Tank1Model`真实购买、输入、Coin更新、食物摄食、暂停及终局调用这些函数。`Board.ts`实际使用MONEYFLASH和native标签绘制helper，`ClassicGame.ts`实际Adventure成绩入口接收冻结成绩。`RunSnapshot`追加nativeEconomy字段并按显式新模式验证label等于当前现金、flash整数0..70及saveEligible布尔值；旧模式不保存此字段。nativeEnd仅存在终局运行态，活动存档仍按此前规则拒绝胜利/失败状态。其它早期候选模式和稳定版不改。源极端int计数溢出、未覆盖货币类型及所有其它模式不属于本轮范围。

## 4. 原版专项证据

`tools/qa/native-settlement-oracle.py` 锁定17份参考文件raw/normalized SHA-256。直接编译真实Board::Buy/Unk10/Unk07/Unk04/Unk01/Unk02/Unk13/UpdateMoneyLabelText/PlaySample/HandleBuyEgg/AliensInTank/HasAnyFish/PauseGame、Coin::GetValue/IsShell/ReceiveMoney、MyLabelWidget ctor/Draw/SetLabel、MenuButtonWidget::Update、GameObject::Unk02/Unk03、Widget和WidgetContainer基础Update、原版flash绘制条件、普通容量拒绝、时钟和失败分支。固定fixture包含原版方法所需的最小结构；声音实例、图像、字体、Profile切换等以记录/桩映射；省略无关运动及OS。原版Coin收到金额的fixture显式先erase后ReceiveMoney，Web实际调用Coin.tick/真实tickBoardCoin；并非重跑完整原版Coin::Update（此前Coin专项另有覆盖）。购买按钮重新配置在原版外壳中记录已有的hatch=8回调，前一轮已有完整菜单专项。Web adapter调用实际Tank1Model的Buy、nativeInput、Coin、pause、tick、buyEgg、gameover及生产绘制helper；隔离无关鱼类、Coin自主移动和入侵，仅脚本控制到账。原版完成界面回调映射为terminal事件；不宣称原版高分数据库/OS和Web Profile后台完全对照。合成字体宽度/高度相同；绘制对照为指令/数值而非真实像素。Web胜利时主动冻结模型，fixture对照的paused位映射原版终局Board值，明确排除此投影差异。

每种编译器196场固定脚本，涵盖两关、7类普通金币、负现金/零现金/价格边界/接近和达到上限、静默与有声失败、暂停、正常收入/重复到账、容量退款、源存档标记、周期普通对象不变、最后一枚蛋、失败结算。GCC与Clang各29,939/29,939条完整映射记录精确匹配；各98胜利终局、98失败终局。比较实际现金、label、flash、saveEligible、收入、pending、时钟、蛋计数/hatch、终局成绩、活动金币身份/价值、标签/声音/终局事件顺序和绘制请求。初始C++ fixture缺少未执行VT/挑战分支声明，修正外壳编译成功；未改原版提取函数。首个新增存档测试因合成picked币只写collected、没有正确pickupPhase失败，修正fixture改用已验证pickupNativeCoin后通过，未放宽生产校验。

## 5. Web实际验证

新增20/20专项通过，覆盖真实输入失败及held-input时序、暂停冷却、实际点击与负现金购买、真实Coin到账顺序/过期/重复、金额夹值、真实容量退款、四鱼种摄食资格、最终买蛋/终局失败、活动存档负债和非法状态拒绝、真实PopLib Graphics指令。选取的历史+新增模型测试323/326通过；旧3项Breeder断言保留，无新增失败。PopLib 6/6通过，graphics/widgets子集编译成功；模型TS仍有10条既有前端传递依赖诊断，无gameplay诊断。真实PopLib Graphics/Font/Image/Color声明的两个新绘制helper签名通过。未进行完整前端客户端构建或浏览器/美术验收。

固定开局48/48，原有映射记录314,620/314,620匹配（只排除experiment标签）；48个summary一致。旧固定投影未记录全部新增经济字段；新字段由上述专项覆盖。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定版 | 7/8 | 8/8 | 15/16 |
| BoardUI RTL | 0/8 | 8/8 | 8/16 |
| BoardUI LTR | 1/8 | 8/8 | 9/16 |
| Settlement RTL | 0/8 | 8/8 | 8/16 |
| Settlement LTR | 1/8 | 8/8 | 9/16 |

父模式32场完整结果对象与上一轮一致。最终新模式32场与父模式全部胜负、结束tick、最终余额、行为覆盖等结果字段一致，仅新增经济状态导致traceHash变化。新模式最终复跑32场完整结果对象与第一次新模式矩阵一致；本轮合计96场完整Web关卡测试。全部17个胜局保留Ultra购买、捕食及珍宝覆盖，legacy LTR seed65537仍保持上一轮结果。不更改自动玩家或测试阈值。历史稳定版legacy通过率仍未恢复，不能据此发布新稳定版。

## 6. 限制及下一阶段

完整原版Board连续运行次数仍0；原版源码片段与真实Web模型的限定对照不等同于原版客户端整体一致性。本轮源保存资格映射不驱动Web自动JSON存档政策；胜利后冻结的Web模型与原版直接切换界面不同。未验证完整原版Profile/OS高分文件、真实声音/资源画面、极端32位计数溢出或其它模式。保留所有历史失败断言，继续不发布v0.25.44。

下一阶段优先收束 **普通Tank4的真实Widget输入可见性和调度边界**：核对Board::Unk14、购入/出生对象的mMouseVisible与入侵期间变化，普通Fish/Breeder与Coin实际接收点击的先后顺序、Amp可点击状态、MenuButtonWidget/ToolTipWidget的鼠标进入和离开，以及WidgetManager的modal flags/暂停分发。已迁移的NativeInput与BoardClock仍保留相应明确范围；先做source audit及可移植专项，只有证据支持才更改模型，不能为了旧自动投食通过率恢复近似逻辑。无需本机测试。

## 7. 复现

- `python -S tools/qa/native-settlement-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（clang++同理）
- `node --test tests/native-settlement-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --settlement-only`；父模式`--board-ui-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --settlement`
- `python -S tools/qa/native-settlement-replay-check.py --old <上轮fixed-ui> --new <本轮fixed-settlement> --out compare.json`

证据ZIP保存双编译器提取源码、输入、逐记录输出、参考文件哈希、编译/测试日志、完整三次矩阵、固定重放及复现代码。独立复核旧固定轨迹需上一轮BoardUI evidence.zip中的fixed-ui。无编译二进制。
