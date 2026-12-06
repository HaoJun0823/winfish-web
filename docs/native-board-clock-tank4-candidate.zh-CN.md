# Tank 4：原版 Board 双时钟与真实 Overlay 实验候选

## 1. 基线与范围

从 `4f5b7fccba46c6c70a868b0fd25da8bc610fa889`（Warp / Bilaterus sibling）继续；新增显式 `native-mt-tank4-board-clock-experiment` / `makeNativeBoardClockRandom(seed,globalSeed,order)`，继承既有各专项。限普通 Adventure 4-3/4-4、Prego/Blip/Amp/Gash 选择，无作弊、屏保、歌曲宠物、特殊模式。正式稳定 v0.25.43 `362c6a4` 不改；PopLib `6e7778c` 不改。不合并、发布、远程推送，不要求本机测试。之前部分附件已过期，实际读取并恢复了上一轮Warp双Git bundle、原版源码及所需回归证据。

## 2. 原版源码核对及纠正

- `Board.cpp:603–621`：`Widget::Update()`、`mDropFoodDelay != 0` 递减、歌曲状态标记，随后 `if (mPause) return;`；之后才更新 FishSongMgr、StarField、BubbleMgr。**纠正上轮对灯光暂停行为的描述：859–869并不会在暂停返回后继续执行。**
- `Widget.cpp:208–211` 转发 `WidgetContainer::Update()`；`WidgetContainer.cpp:474–477` 增加 `mUpdateCnt`。只有实际收到该Widget更新时才推进；modal flags禁止更新、窗口未运行等情形不能根据墙钟补计数。
- `Board.cpp:803–850` 按旧 `mGameUpdateCnt` 执行held-input分支；859–869更新灯光，877排序，881–895增加游戏计数并执行普通ambient bubble随机判断。非暂停时两时钟正常同时递增，暂停时Board基础计数与投食延迟继续、游戏计数与灯光气泡冻结。普通Web `tickCount`仍表达游戏计数，已有held-input映射使用 `tickCount-1`；不重写全部Board更新控制流。
- `Board.h` 的 `mTankLightingSpeeds[3]` 是float；`Board.cpp:154` 三次 `mSeed->Next()%640` 初始化。每次活动更新使用double常量-1.6/+1.8/+2.2赋回float；严格超过640置0，严格低于0置640，不是连续模640。`DrawTankBackground:5685–5704` 加法混合、颜色alpha 40/100/70、第三层镜像，x及x-640分别转换为整数；TankMask最后绘制。`DrawTankWaves:5708–5718` 使用IMAGE_WAVE动画帧及该资源的GetCelRect给两侧WAVESIDE。
- `Board.cpp:133–134` 普通BubbleMgr边界(0,82,640,398)，自动随机配置(0,0)且BubbleFish数量0；`BubbleMgr.cpp:67–113` 更新列表并删除y<82的气泡，不走自动BubbleFish路径。`Bubble::Update:288–292` 全局Rand()%2摇摆及float y-=vy。`Board::SpawnBubble:1696–1700` 上限30，`SpawnRandomBubble:1702–1706` 上限50；保留此前已验证的双随机流和编译器参数求值模式。
- `Board::DrawOverlay1:5573–5577` 普通非屏保仅BubbleMgr::Draw；`BubbleMgr::Draw:115–143` 虽创建裁剪Graphics副本g1，但实际普通Bubble::Draw传原始g，不能增加未被源调用的clip。`Bubble::Draw:281–286` 加法混合，坐标int(float x+shake), int(y)，图像BUBBLES的type帧。实际Web renderer使用model真实气泡队列，不再额外重建cosmetic bubble。
- `Board::Draw:1283–1296` Blip预警Draw无mPause判断；timer在1..225、存在Blip、非Tank5/VT时，把主Y设置280，primary位置+40/+40；组合9/10/11/12有第二个标记，仅组合11把第二Y也设置280。帧为(gameUpdateCnt/4)%5及+2的相位；225触发SONAR（Board基础时钟冷却）。这是Draw副作用，不是入侵计时器Update的一部分。
- `Board::CanPlaySound:3631–3641` 与 `Board::PlaySample:4753–4767` 使用 `mUpdateCnt`，所以恢复暂停后声音节流和涉及的随机抽取可能不同。保持已有音频变种/事件投影；未实现全部原版声音pitch、volume、歌曲和全局音频后端。

## 3. 实际 Web 接入

新增 `NativeBoardClock.ts` 保存 `updateTick`、三层 `lighting`，直接使用现有prelude已消耗的三次seed值；无额外随机抽取。`beginNativeBoardUpdate` 位于 `Tank1Model.tick()` 的暂停返回之前，消耗feedDelay；活动路径在held-input后推进Float32灯光。已结束胜利的模型不继续推进。`nativeSoundTick` 将现有实际Board音效冷却（runtime、coin、ground、swimmer、Gus、Amp、RATTLE、PUNCH、drop food及invasion）统一到基础更新计数；不把held-input游戏时钟、宠物/鱼运动时钟混入。暂停分支只补入此前已映射的Bilaterus独立head/bone基础Update计数，父运动、Warp、鱼及气泡冻结；未迁移所有原版Widget的独立计数器。

`NativeInvasion.ts` 将 `nativeInvasionDrawSideEffect` 从侵入更新函数中提取；旧实验保留原有active tick投影。新模式在活动对象更新后调用一次确定性Draw投影，暂停期间实际收到model tick也执行一次；不依赖浏览器真实绘制频率，不在渲染器重绘时额外改变状态。新模式Blip预警descriptor使用原版+40坐标、第二标记及相位；不是按敌人精灵宽度调整位置。

`Board.ts` 实际接入Float32灯光及两侧wave源矩形、TankMask、菜单与预警的背景绘制位置，并以 `drawNativeBubbleOverlay` 绘制真实持久化气泡列表。颜色、alpha、镜像、加法混合、位置描述可对照源；合成资源的真实PopLib Graphics指令测试与独立TS API签名检查成功。没有完成完整前端构建、浏览器运行、真实美术资源逐像素比对。普通Overlay0无bubbulator/attractor分支；完整其他模式、UI绘制树和HUD顺序仍是既有投影。

`RunSnapshot` 对新时钟字段实行严格模式及数值域校验：updateTick>=tickCount，整数、范围不超过既有存档安全限制；3个灯光Float32值0..640；声音节流戳上界改为Board基础计数，而输入持续时间的戳仍用游戏计数。保留普通手动暂停在加载时解除的旧JSON存档策略（等待提示的暂停沿用waiting），不是原版二进制存档兼容。旧模式不保存新字段、不改变暂停/音效冷却/Draw行为。

## 4. 原版C++联合验证

`tools/qa/native-board-clock-oracle.py` 固定11份源文件normalized/raw SHA-256，直接提取原版Widget::Update/WidgetContainer::Update、Board::Update的相关前置计数、暂停门、灯光、游戏计数和ambient block；实际BubbleMgr::Update/Draw/SpawnBubble、Bubble ctor/Update/Draw、Board的普通bubble上限、PlaySlurp/Chomp/Points/Splash/Zap、CanPlaySound/PlaySample、DrawTankBackground的加速灯光分支、Board::Draw预警尾部及DrawOverlay1的普通分支。使用原版MTRand、编译器顺序探针、Win32 uint32映射。Board ctor灯光的三次直接抽取按源表达式在fixture初始化；没有执行完整Board ctor。C++外壳映射Graphics绘制请求及声音资源名、固定预警状态、无其它鱼类和Board输入动作；Web adapter使用真实Tank1Model.tick、真实runtimeSound及实际Draw副作用方法，隔离无关生产者/入侵计时器，并在显式Draw边界对照。两边注入相同固定bubble和音效事件。不是整程序运行，也不是源像素、真实UI/OS/音频后端验证。初次生成fixture有Python转义错误，修正后执行；未改参考函数以迎合结果。

| 项目 | GCC RTL | Clang LTR |
|---|---:|---:|
| 场景 | 120 | 120 |
| 精确匹配记录 | 50,520/50,520 | 50,520/50,520 |
| 暂停更新 | 12,930 | 12,930 |
| 双流随机数抽取 | 747,651 | 746,097 |
| 映射绘制请求 | 1,242,605 | 1,240,978 |
| Draw阶段声音事件 | 11,280 | 11,280 |
| 差异记录 | 0 | 0 |

每组包含初始记录及420次delivered tick；五种seed（含0和uint32最大值）、6种初始气泡占用（0/5/29/30/49/50）、四种暂停模式、Blip开关和单体/组合预警。逐字段比较clock、灯光Float32、bubble位置/速度/类型/摇摆、双流抽取及游标、七个音效节流戳、播放事件、预警坐标与SONAR戳、绘制请求。两种编译器随机数数量不同属于其实际参数求值顺序，分别对照，不混算。Draw SONAR事件高频是固定timer225压力fixture，不表示实际关卡会播放11,280次SONAR。

## 5. Web实际回归

新增14/14：真实初始化及双随机流不增抽取、暂停时钟/投食延迟/运动冻结、Float32边界及绘制整数、声音冷却、独立Bilaterus基础计数、暂停与正常Blip Draw副作用、真实Graphics气泡列表、保存恢复与非法时钟/混合模式拒绝、旧Warp兼容。选定历史+新模型285/288，3项既有Breeder断言仍失败，无新增失败；PopLib6/6。模型TS编译发出10条既有UI传递依赖诊断（Localizer/GameSelector缺完整poplib-web入口依赖），无gameplay诊断；PopLib graphics/widgets子集成功。完整客户端未构建。

固定开局48/48、314,620/314,620条既有轨迹映射记录匹配（只排除experiment标签）；48个summary一致。这个固定投影没有覆盖所有新增时钟/绘制字段，新增字段由专项验证。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定版 | 7/8 | 8/8 | 15/16 |
| Warp RTL | 0/8 | 8/8 | 8/16 |
| Warp LTR | 1/8 | 8/8 | 9/16 |
| BoardClock RTL | 0/8 | 8/8 | 8/16 |
| BoardClock LTR | 1/8 | 8/8 | 9/16 |

父模式32场完整结果对象与上一轮一致；最终源码重复执行新模式32场，全部结果对象一致。本轮合计96场完整Web关卡矩阵。新模式32场与父模式胜负、结束tick、余额、行为覆盖等结果字段均一致，仅新增存档状态引起traceHash变化。全部17个胜局保留Ultra购买、捕食及珍宝覆盖；legacy LTR seed65537仍81244 tick胜局。不更改自动玩家/测试阈值。该矩阵以普通活动tick为主，暂停行为另有专项，不能把未暂停回归视为完整暂停UI验收。

## 6. 限制及下一阶段

本轮完整原版Board运行次数仍0，保留局部源对照和模型验证的证据边界。源mUpdateCnt与现实浏览器Widget/modal调度仍需贯通；真实Draw频率、声音冷却的全局共享槽位、源int计数极端溢出、完整资源及窗口、原版2D模式、所有游戏模式及特殊宠物、歌曲/作弊/屏保都未声称完成。Web使用一次确定性Draw投影，是为保持无头QA、存档和浏览器轨迹一致的工程选择。BoardOverlay仍非原版完整独立UI Widget树。部分早期附件已过期，本轮所需源码和候选基线均恢复；无需本机测试。

下一阶段建议收束普通Tank4的Board级生命周期与UI消息：核对 `Board::ShowText` / `MessageWidget` 的创建、替换、计时、闪烁与删除，核对 `Board::SortGameObjects` 的消息位置、普通游戏结束及商店/slot解锁边界，与实际Board调度和输入事件关联；先以源码验证，不把BonusRound的Note或lastCoinType规则误加到普通Tank4。然后继续梳理仍存在的批量sort投影及动态副作用。不要以改善旧自动投食策略掩盖差异，也不要在完整验收前发布v0.25.44。

## 7. 复现

- `python -S tools/qa/native-board-clock-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `node --test tests/native-board-clock-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --board-clock-only`；父模式`--warp-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --board-clock`
- `python -S tools/qa/native-board-clock-replay-check.py --old <上轮fixed-warp> --new <本轮fixed-clock> --out compare.json`

证据ZIP包含双编译器实际提取源、输入、逐条输出、哈希、测试与编译日志、回归矩阵、固定开局记录及复现代码。旧固定轨迹独立对照需上一轮Warp evidence.zip中的fixed-warp。无编译二进制。
