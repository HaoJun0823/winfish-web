# Tank 4：Bilaterus 双头、六节骨节与残片实验候选

## 1. 基线与范围

从 `cd8c3af`（Ground 实验候选）继续。新增独立随机模式 `native-mt-tank4-bilaterus-experiment`，显式调用 `makeNativeBilaterusRandom(seed,globalSeed,order)` 启用，继承 Ground、Swimmer、Gus、Invasion、Coin 等实验机制。普通 Adventure 4-3/4-4，限既有 Prego、Blip、Amp、Gash 宠物范围。正式稳定版 v0.25.43 不变；旧模式保留旧行为和旧快照字段，PopLib 未修改。未合并、未发布、未远程推送，无需本机测试。

本轮迁移普通 Bilaterus 的构造、父对象更新、两个独立头部、六节身体、捕食、定时换头、射击、头部死亡、最终移除和无目标残片生命周期，以及普通反射能量球和 Gash 攻击接入。不包括 Cyrax、Virtual Tank、Relax、其他特殊宠物和完整原版 Board 运行。

## 2. 原版差异与实现

- `NativeBilaterus.ts` 实现实际 `Bilaterus` / `BilaterusHead` / `BilaterusBone` 运动。原版构造两颗头各消耗 seed%2 和 seed%10，两颗头初始独立vx=0或-.1、vy=-.5、prev=±1、生命100、捕食保护100；六节骨节各消耗一次seed%2，独立初始速度及跟随状态；最后seed%2判定换头。总计11个Board随机数，无全局Rand。`Board::MakeShadowForGameObject` 的 TYPE_BILATERUS 不创建普通影子，保留之前已核对的无shadow抽取行为。父对象原生 Widget 初始mX=mY=0，活动头位置另存；Web对外仍将x/y投影为活动头连续位置，新nativeBilaterus.ix/iy用于原版父坐标语义。构造请求一次RATTLE，真实资源3tick冷却。
- `Bilaterus::Update` 先增加父UpdateCounters；spawn=15时仅递减，不更新头或骨节。归零后的下一帧进入有效运动计数；switchTicks>999且尚有双头时交换并归零。第一颗头死亡导致的换头不会重置该计数；失去一颗头后仍继续计数但不定时换头。有效更新顺序严格为活动头、骨节0..5、被动头，最后检查活动头血量。未把每节骨节当成独立Board运动回调重复执行。
- 活动头通过整数Widget中心寻找最近合格鱼类（严格小于距离；VT或出生保护、Wadsworth保护排除）；追踪目标连续位置使用鱼的整数原点+40，包括Ultra。捕食前使用旧Widget中心、普通严格x/y±30、Ultra±70。先找最近目标再检查所有合格鱼的碰撞，最多移除一条；出生保护100只阻止捕食、不阻止追踪。使用既有nativeMissileProtection作为普通幼鱼保护投影，上一轮母鱼150/Prego40已保存计数；本轮同时让头部和骨节使用该计数。其他此前捕食者尚未统一保护字段。无目标时保留初始状态4..9、四个方向目标速度及两个独立比较调整；计数超过20先抽seed%5再可能seed%4。活动头速度步长.1。
- 头部动画在边界处理前更新，保留20计数转身/游泳和两种头部不同cel函数；边界越出x10..540时截断并清vx、更新目标横向速度，y95..370截断并清vy，随后按速度除数.8积分，再递减hitFlash和captureDelay并Move，活动头Move同时更新父Widget坐标。同步Web父x/y/health/vx/vy/frame/hitFlash供旧API消费，父真实整数坐标独立保存。
- 六节身体并非旧Web欧氏距离约束。每节保存连续及整数位置、独立vx/vy、prev、跟随目标位置和速度、12tick速度采样计数、捕食保护100。先采样前一节速度（首节为活动头），每帧刷新位置，按原版独立比较顺序±.02趋近目标速度；首节水平±40、其余±30、垂直±20约束，接着水箱边界，最后积分。Move后保护计数归零的骨节独立检查碰撞、每节最多吃一条鱼。被动头跟随最后一节，水平±40、垂直±20，同样速度采样和调整，不执行捕食。头和骨节吃鱼走Fish::Remove而非Die：Chomp、2..4个type1碎片请求（按本次编译器参数求值顺序抽取X/Y，与之前普通Alien单独语句X再Y不同）、关联导弹清除、移除鱼；不生成鱼尸或DIE声音。实际Web各鱼种列表映射源指针集合遍历，真实Windows分配顺序未还原。
- `ChangeHead` 交换头部对象身份，反转两个turn计数、清两头vx、逆序骨节身份；BHUnk01按旧m0x15c设置±1.5、采样尾节并重置朝向/临时禁止转身。只刷新前五节骨节的跟随状态、turn取反、vx=0，末节不重置；再设置被动头跟随状态、请求RATTLE。父原生坐标在交换时保持之前值，直到活动头下一次Move。保留原版被动头 `DrawHead` 读取骨节#0（不是#5）并在-30<dx<36时改变m0x15c的绘制副作用。Web采用每个active model frame结束后执行一次副作用的确定性约定，不把实际浏览器绘制频率当游戏随机输入；参考fixture明确选择是否执行真实DrawHead。未宣称真实Windows Update/Draw比例已经确认。
- `TakeHit` 严格连续80×80内点、hitFlash<1，整数点击、八向冲量使用.8×3.5/.8×4，weapon×2+2伤害，HIT资源3tick冷却，hitFlash=10，允许出生保护期间受击。命中即返回true（不同于普通Alien::Shot的致死返回）；若生命<=0先Die，再由Bilaterus::Shoot请求type2受击粒子。本轮实际Board shoot为新Bilaterus单独分支生成native 15-update laser，若只有Bilaterus和追踪导弹，不遍历导弹点击；同时普通敌人存在时保持独立的普通分支和第二激光。这里只映射普通目标组合，尚未完整验证Board::MouseDown/Gus混合/高级按住输入的全部分支。
- 第一颗头死亡生成MISSLE_HEAD1/HEAD2（依据原始kind），执行ChangeHead、移除旧头、firstHeadDefeated=true、被动头null，播放EXPLODE/EXPLOSION1。**不产币，不移除身体**。第二颗头死亡，按父真实Widget位置+25产生钻石，再按顺序生成六个MISSLE_BONE及最后头部，移除父对象和更新战斗结束，2..3轮成对气泡、4..6轮成对爆炸粒子、两种爆炸声音；不同于普通Gus Remove的偏移和烟雾循环。保持死亡前后 RNG 调用顺序。普通Adventure无Cyrax、无附着宠物球或影子，非该范围的影子/附着物真实释放未迁移。
- `nativeBilFragments` 单独映射mMissleList2，目标为null，构造每枚Rand()%4和两次seed%6，vx候选[-6,-5,-4,4,5,6]、vy候选[-6,-5,-4,4,4,4]（保留源不对称分支），初始frame1/cycle1/shield15。无目标追踪、不捕食、不接受普通射击。每次Update先判断连续位置是否越出[-20,580]×[45,380]，未越出则按.8积分、保护递减、Move、frame=(frame+1)%10，frame0增加cycle。移除调用原版2..4爆炸粒子请求及EXPLODE，不执行战斗结束Unk12，不阻塞入侵。实际实时Widget投影在新模式按源List1插入顺序处理普通导弹（不再人为按classic/energy分组），List2跟随其后；每个回调后统一reconcile仍不等同原版每次AddWidget/SortGameObjects，粒子统一队列及不同副作用的精确游标更新仍未完成。
- 反射能量球用其连续坐标+25中心与活动头整数内点+10..70对照，扣30、hitFlash10，致死触发本轮真实换头/移除，再移除球。Gash用父Widget坐标（换头后可能暂时仍为旧坐标），扣活动头3、不设置受击计数，立即处理头死亡并保持既有PUNCH冷却。保留此前Missle死亡附着处理投影、Gash音量与完整原版宠物分支的限制。
- 存档持久化nativeBilaterus父整数坐标、头部native运动/跟随/计时、六节native运动和nativeBilFragments。验证六节长度、不同头身份、死亡状态与passive一致、父投影字段一致、头/骨节整数坐标和计时、残片帧及cycle/shield与age一致。旧Ground快照仍省略全部新字段。新增渲染映射：两种头部原始行、被动头cel、转身朝向、出生缩放、整数坐标、命中叠加、骨节及残片图像；真实浏览器、图像像素和资源构建尚未验收。

## 3. 真实C++专项

`tools/qa/native-bilaterus-oracle.py` 固定27份真实源码normalized SHA-256（包含父、头、骨节cpp/h以及此前使用的Missle、Board、GameObject、MTRand、Widget等）。编译实际提取的Bilaterus ctor/Update/ChangeHead/Shoot/Remove，Head ctor/UpdateHead/UpdateAnimation/TakeHit/ShouldChaseTarget/FindNearestTarget/ChaseTarget/Die/BHUnk01/CheckCollision/OnFoodAte/DrawHead，Bone ctor/UpdateBone/UpdateFollowPosAndVel/CheckCollision/OnFoodAte，真实Missle构造及Update/Shot/ChaseTarget/CheckCollision/Remove、Board::SpawnMissle/SpawnShot/PlaySample/Unk12/气泡、Fish::Remove、MTRand等。使用与上一轮相同最小OS、声音、所有权、粒子和Coin回调外壳；DrawHeadHelper不绘图，只实际执行DrawHead的朝向分支。父Widget初始尺寸/位置依据WidgetContainer构造。固定顺序连续数组投影指针集合，鱼不游动且fixture保护计数固定，按明确脚本阶段施加射击或反射球，再执行父相位、List1、List2、粒子、可选DrawHead。初始其它Shot占用固定，气泡只验证生成。未将此相位顺序冒充完整原版实时Widget顺序；未执行真实原版客户端。

GCC RTL和Clang LTR各276场景、102,996条记录（含276条构造后初始状态）全匹配；每种编译器30,806次Board seed、2,826次global Rand、393次映射鱼类移除和钻石事件匹配；全部映射浮点最大绝对误差0。测试包括长时间空目标/保护猎物、1,000次有效更新换头、不同绘制副作用约定、各种受击位置和血量、两阶段死亡、完整残片更新及越界爆炸、反射能量球、多个鱼种的头/骨节捕食、粒子容量、暂停、真实构造抽取。与实际Web Tank1Model.spawnNativeInvader/tickBoardAlien/shootNativeBoardBilaterus/tickBoardMissile/tickBoardBilFragment及实际粒子函数对照。第一次工具生成输入文本时换行转义错误导致参考只执行第一例，已修正生成脚本，重新执行；最终双编译器为独立完整运行，未删减不匹配用例。

新增16/16实际游戏专项测试：构造RNG、出生保护、骨节速度采样与clamp、交换身份及末节保留、定时换头、DrawHead状态、命中边界及冷却、多节捕食、Ultra碰撞、两阶段死亡与父坐标产币、残片生命周期与入侵独立、反射球、Gash、Board点击分支、实时Widget+存档与旧模式隔离。选定历史及新增模型测试181/184，3个历史失败未改断言，无新增失败。PopLib6/6。实际模型TS编译执行，既有10条传递UI编译诊断，无gameplay诊断；完整PixiJS构建及浏览器验收未执行。

## 4. 关卡矩阵与回归诊断

48次固定开局重放与Ground的314,620条已记录投影逐项一致（仅忽略experiment元数据）。固定开局未进入首轮实际战斗，不证明战斗一致。

同一自动玩家、四种子、两关和两种投食策略；父Ground32场、新Bilaterus32场、最终重复32场，共96场完整矩阵。父32/32完整对象与上轮结果（含traceHash）相同，新模式最终32/32完整对象与首次完整矩阵相同。新旧31/32胜负一致、19/32结束tick一致。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43（历史稳定数据） | 7/8 | 8/8 | 15/16 |
| Ground RTL | 0/8 | 8/8 | 8/16 |
| Ground LTR | 1/8 | 8/8 | 9/16 |
| Bilaterus RTL | 0/8 | 8/8 | 8/16 |
| Bilaterus LTR | 0/8 | 8/8 | 8/16 |

上一轮4-4 seed101 legacy LTR从60563tick胜利变为24404tick gameover，最终余额235；未购买Ultra。above 16/16胜局全部覆盖Ultra购买/捕食/珍宝拾取；平均结束tick RTL 28000.2→27948.6，LTR 28358.9→29279.8。未修改自动玩家或通关规则，不宣称legacy问题解决，不合并。

用只读`runLevelMatrix` observe接口额外重跑该种子的新旧模式，两次结果与各自矩阵完整行完全一致。诊断投影包括普通鱼、活体/头部/骨节坐标、食物、币、导弹、seed/global原始输出。前3000tick已记录投影相同，首次差异在3001tick（Bilaterus生成后的首次受击）。双方活动头vx=2.8000000000000003、vy=-2.8000000000000003、生命94；旧父vx=0/vy=-.5仍为旧同步值，新父已同步活动头。该tick Board原始输出旧3次、新4次，前3值一致、额外输出1401495280，与新增原版type2受击粒子构造抽取相符。该诊断定位首次差异，不能证明最终失败只由这一个字段或随机调用引起。附带全量诊断轨迹（较大文件按行分卷）和首差异窗口。

## 5. 限制与下一步

原版未初始化Fish正向mVX、Shot mShotType零存储假设、可用影子槽、指针遍历顺序、绘制副作用节拍仍保留。真实MSVC参数求值顺序未新增确认；完整Windows原版Board连续运行数仍为0。未迁移Relax、VT、Cyrax、全部鱼/宠物捕食与附着、完整DeadFish生命周期、原版声音音高/音量、完整Shot统一插入顺序、实际Coin战斗重叠点击转发。新模式的Board分支和Widget顺序有源码依据，但完整Board相位和跨对象多重输入尚不能等同原版。Snapshot新字段及list512安全上限属于Web存储方案，而非原版存档格式。未进行完整客户端构建及浏览器验收。

下一轮不再优先逐个迁移普通敌人的运动，改为跨对象专项：先核对GameObject::mCanBeEatenDelay所有普通出生/购买/计数/捕食者使用点，统一食物、Oscar/Ultra/Gus/Swimmer/Bilaterus等保护检查与真实Fish::RemoveFromGame的导弹解绑顺序；随后核对Coin::MouseDown原版局部坐标转发和Board::MouseDown完整普通战斗输入、统一Shot真实顺序。每项独立原版对照与实际模型回归，不为了legacy通过率更改已证明的参数。

## 6. 复现

- `python -S tools/qa/native-bilaterus-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `node --test tests/native-bilaterus-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --bilaterus-only`；父模式 `--grounds-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --bilaterus`
- `python -S tools/qa/native-bilaterus-replay-check.py --old <上一轮 fixed-ground> --new <本轮 fixed-bilaterus> --out compare.json`
- `node tools/qa/native-bilaterus-regression-trace.mjs . <new-dir>`

交付Git仓库含完整历史和累计/增量补丁。主证据ZIP含矩阵、48次固定重放、首差异诊断、测试日志及复现源码；两份编译器证据ZIP分别含真实抽取C++、输入、全部native/Web逐记录输出、报告、源码哈希与编译日志。对超过90MB的原始JSONL以记录为边界切为45MB以下成员，按各ZIP的split-traces.json顺序二进制拼接即可还原原始SHA-256。独立复核上一轮固定轨迹需Ground evidence.zip中的fixed-ground。临时失败输入生成产物不作为最终验证证据，完整模型回归历史三项失败保留日志。
