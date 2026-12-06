# Tank 4：出生保护与鱼类移除关联实验候选

## 1. 基线与范围

从 `d357432`（Bilaterus 实验候选）继续。新增独立标识 `native-mt-tank4-protection-experiment`，通过 `makeNativeProtectionRandom(seed,globalSeed,order)` 启用，继承之前 Bilaterus/Ground/Swimmer/Gus 等实验机制。普通 Adventure 4-3/4-4，限既有 Prego、Blip、Amp、Gash 宠物范围。正式稳定版 v0.25.43 不变；旧模式保留历史行为及快照字段，PopLib 未修改。未合并、未发布、未远程推送，无需本机测试。

本轮不是普遍增加保护时间，而是重新核对原版 mCanBeEatenDelay 的**来源、计数、筛选和移除关联**，纠正历史 Ground/Bilaterus 中误用于 Adventure 的保护规则。只对新模式启用修正，以便此前证据仍可复现。

## 2. 源码核对：三个独立计数

- `GameObject.cpp:60`：mCanBeEatenDelay 默认0；`UpdateCounters` 202–241 在计数非0时递减1；`Sync` 按byte保存。
- `Breeder.cpp:860–899`：普通DropCoin达到繁殖条件时SpawnGuppy(mX+5,mY+10)，**仅在GAMEMODE_VIRTUAL_TANK** 下设mCanBeEatenDelay，普通食谱150、特殊食谱40。此前实验分支将150错误用于普通Adventure，必须撤回。VT中还有GiveBirth、容量/食谱需求等分支，本轮只验证进入相关出生赋值路径时的规则，不声称VT全部繁殖一致。
- `FishTypePet.cpp:503–537`：Prego出生使用旧Widget坐标mX+7/mY+25，**仅VT**设40。普通Adventure为0。
- `Board::SpawnVirtualTankFood` 472–506 对所生成特殊食物/鱼设置40，属于VT机制，不修改本轮普通食物。普通投食的 `Food::mCantEatTimer` 在Food::Update单独递减，仍沿用此前原版Food专项。购买时mBoughtTimer也独立，不视为捕食保护。普通SpawnGuppy/SpawnGuppyBought等构造与购买路径没有该40/150赋值。
- 完整搜索结果与准确源码上下文见证据 `source-protection-audit.json`。普通Tank4内实际需要消费该字段的原版路径：Oscar::FindNearestFood/CollideWithFood、Ultra相同两方法、Alien::FindNearestFood/CheckCollision/FindObjectToShoot、BilaterusHead::FindNearestTarget/CheckCollision、BilaterusBone::CheckCollision。其他调用（Grubber、SylvesterFish、BiFish、BallFish、特殊食谱、VT）本轮不迁移。
- `Missle::CheckCollision` 已建立关联的直接命中及反射友伤不使用mCanBeEatenDelay；`FishTypePet::CollideWithFood` 的普通饥饿Gash也不检查该计数。因此本轮不把通用保护错误扩张成全局无敌。

## 3. 实际游戏接入

新增 `NativeProtection.ts`，提供经过源码核对的出生规则和独立计数函数。新模式以 `nativeCanBeEatenDelay` 为通用可捕食计数；缺省即0，实际母鱼/Prego出生明确写0；购买不从boughtTimer推导保护。每个活动鱼类更新开头执行一次递减，paused/dead不减；存档允许0..255整数，四种普通鱼均支持。历史 `nativeMissileProtection` 保留在Ground/Bilaterus兼容模式，新模式不使用且拒绝该旧字段，防止旧错误迁移进来。旧模式快照继续不含新字段。

Oscar/Ultra使用既有源代码精确的捕食内核，传递实际猎物保护值，保护中的猎物不参与最近目标及碰撞。Gus/Balrog/Psychosquid的普通猎物列表使用同一计数；Bilaterus活动头与骨节、Destructor/Ulysees目标选择亦从统一字段读取。已建立的直接导弹命中、反射球碰撞及Gash保留各自源码特例，不检查此保护。未修改这些内核已经验证的运动参数或自动玩家策略。

### 鱼类移除与导弹关系

`Tank1Model.nativeRemoveFish` 集中普通四种鱼的已映射RemoveFromGame和Die副作用：
1. 普通捕食调用源OnFoodAte的声音/粒子等副作用，再解绑并移除关联导弹，随即从活鱼列表移除猎物。不会生成尸体或额外DIE音。Oscar/Ultra从实际生产Context传递回调，Gus/Swimmer/Bilaterus实际捕食回调使用同一方法。Gash特殊路径先RemoveFromGame，再PlayChompSound，不生成额外chomp视觉对象。
2. 饥饿死亡及反射碰撞对应Die(true)：先请求DIE资源（共用原版3tick冷却），再解除关联导弹、移除鱼，最后创建现有DeadFish投影。普通guppy/Oscar/Ultra原生饥饿回调和Breeder饥饿分支均使用此顺序。仍只映射尸体初始位置/朝向及既有图像字段，没有完整移植DeadFish运动。
3. 自身目标命中对应 `Missle::OnFoodAte`：源先置空目标反向mMisslePtr，再Die(true)，最后自身Remove。Web在鱼类移除回调显式排除正在消费自身目标的导弹，保持它在活动导弹列表直到尸体生成之后；不再通过临时将removed设true/false来排除。
4. 其他导弹移除在新模式立即从活动列表splice，再检查是否完成战斗和产生36tick投食延迟，再执行已有EXPLOSION4/EXPLODE/随机粒子。清理阶段不重复设置36。旧模式保持旧逻辑。实际Scheduler仍为回调后统一reconcile的投影。
5. 原版反射球扫描各物种时可能移除自己的目标，间接移除球；CheckCollision仍返回false。本轮允许这次已进入Update的被移除JS记录在界内完成最后积分、保护递减和动画，不再安排后续更新。源可能在已移除且界外时再次调用Remove；本轮仍保持幂等移除，未证明真实原版重复SafeDeleteWidget的行为。活动导弹列表与对象身份表示关联；已分离JS对象可能保留target字段引用，但不是活动关联，禁止存档和再次更新。并非真实C++指针置空/内存释放的完整复刻。
6. 普通Amp放电仍用现有Die(false)投影及其既有奖励/声音近似，本轮没有完整复核Amp点击、电击产币或所有尸体副作用。其他特殊鱼种、真实影子解绑/转移、原版死亡统计计数和VT虚拟ID回收未迁移。

## 4. 真实 C++ 专项对照

`tools/qa/native-protection-oracle.py` 固定35份真实源码 normalized SHA-256，复用此前原版编译外壳。新增实际提取的Breeder::DropCoin、Prego出生分支、GameObject::UpdateCounters、Fish::RemoveFromGame/Die及Oscar/Ultra/Breeder各自RemoveFromGame、Breeder::Die、Oscar/Ultra::FindNearestFood/CollideWithFood/OnFoodAte、Gash饥饿碰撞分支；继续编译真实Missle构造、Update/ChaseTarget/CheckCollision/OnFoodAte/Remove、Board::SpawnMissle/SpawnShot/Unk12/PlayDieSound/PlayChompSound/PlaySample、Shot构造及MTRand。C++外壳用一个固定鱼fixture与按物种分派的方法代替完整C++继承图，原函数机制表达式不改；所有权/列表移除、声音设备、尸体生成和VT需求/出生条件为明确最小投影。初始Shot类型读前赋值仍采用零存储约定。固定猎物不独立游动，粒子初始占用0/17/19/20。Compiler probe实测GCC RTL、Clang LTR。Windows真实MSVC参数求值顺序尚未新增验证。

每种编译器744/744条专项记录：
- 96组出生规则和父计数递减（普通/VT、母鱼/Prego、食谱、暂停、0/1/2/40/150/255）。
- 96组普通Remove、96组Die(true)，四种鱼、classic/energy关联、其他活动对象、粒子容量。
- 192组普通目标命中，96组反射自身目标、96组反射多物种/关联场景（包含有其它目标的分支）。
- 24组Oscar捕食、24组Ultra捕食、24组Gash饥饿碰撞。
- 每种编译器Board seed原始输出7,369项、映射鱼类/导弹移除及尸体生成事件1,808项全部匹配，最大映射浮点绝对误差0。fixture构造后的测量阶段global Rand为0，不能据此证明全部出生/购买构造的随机数顺序。foundPrey只记录是否找到合格目标，不是指针身份。
- Web出生规则与计数对照调用同一生产helper，另有实际母鱼/Prego/购买专项测试。Oscar/Ultra通过生产Context调用实际捕食函数，移除/死亡/导弹/Gash调用实际Tank1Model方法。未在本轮744组中再次运行完整Gus/Swimmer/Bilaterus/Destructor原版运动函数的新保护场景，相关新接入通过本轮模型专项测试；此前各内核的原版专项证据仍保持独立。不是完整native Board。
- 初始输入换行生成错误使第一次工具运行只执行第一例，修正后全量执行；下一次728/744，16组差异源于Web测试fixture在开始测量后构造Oscar/Ultra猎手，错误消耗了随机数。改成无抽取的明确固定猎手状态，最终重新用GCC/Clang各执行完整744组，全匹配。没有删除失败用例或调整游戏行为来匹配该fixture错误。保留该次差异报告以供复核。

实际游戏新增17/17专项测试：源码出生规则、母鱼/Prego实际出生与旧模式隔离、购买、计数与暂停、Oscar/Ultra、Gus/Balrog/Psychosquid、Bilaterus、Destructor、直接导弹自身目标、反射自移除后完成当前更新、Gash、四种鱼饥饿死亡与声音冷却、存档完整性。选定历史及新增模型测试198/201，原3个失败断言未修改，无新增失败。PopLib6/6。模型TypeScript编译执行，10条既有传递UI诊断，无gameplay诊断；未完成完整PixiJS客户端构建或浏览器测试。

## 5. 关卡矩阵

固定开局48/48重放，新旧314,620条已记录投影一致（仅排除experiment元数据），没有证明首轮战斗后全部状态一致。

同一自动玩家、四种子、两关、两投食策略。旧Bilaterus32场、新Protection32场，最终源码各再重复32场，共128场完整关卡。旧模式32/32完整结果对象与上轮完全一致（含traceHash）；最终源码新旧各32/32与本轮首轮结果完全一致。新旧32/32胜负不变，29/32结束tick不变。所有16个above胜局均购买Ultra、完成捕食及珍宝拾取。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43历史稳定数据 | 7/8 | 8/8 | 15/16 |
| Bilaterus RTL | 0/8 | 8/8 | 8/16 |
| Bilaterus LTR | 0/8 | 8/8 | 8/16 |
| Protection RTL | 0/8 | 8/8 | 8/16 |
| Protection LTR | 0/8 | 8/8 | 8/16 |

三场结束tick变化均在4-4 above：RTL101 28202→27811，LTR101 28966→29855，LTR65537 30855→30820。平均above胜局tick RTL27948.6→27899.8，LTR29279.8→29386.5。未修改玩家策略或验收规则。仍未解决legacy回归，不合并稳定版。

## 6. 限制与下一步

完整Windows原版Board连续运行数仍为0；真实MSVC顺序未确认。原版指针集合的真实分配顺序、Draw副作用执行节拍、影子容量、Fish正向mVX及Shot读前赋值的零存储约定、完整对象延迟删除与实时排序仍存在前轮限制。新模式统一的是普通Tank4的保护/移除关联，不是所有VT/特殊鱼/宠物规则。死亡统计、真实DeadFish运动和声音音高/音量仍未完整映射；幂等清理与原版重复Remove边缘行为未证实等价。未做完整客户端构建、资源渲染或真实浏览器验收，不发布正式版本。

下一轮建议优先处理 `Coin::MouseDown`：精确核对原版金币覆盖战斗对象时转发的局部坐标、guard防重入、金币收取的顺序；再分离验证 `Board::MouseDown` 普通冒险的输入分支（Bilaterus、普通Alien、Gus、List1导弹、投食与激光）。随后统一Shot真实插入顺序和实时对象调度。继续以独立源码对照+实际模型验证为准，不随意修改已验证运动参数。

## 7. 复现

- `python -S tools/qa/native-protection-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang同理）
- `node --test tests/native-protection-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --protection-only`；父模式 `--bilaterus-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --protection`
- `python -S tools/qa/native-protection-replay-check.py --old <上轮fixed-bilaterus> --new <本轮fixed-protection> --out compare.json`

证据ZIP保留最终双编译器抽取C++、输入、逐条输出、源码哈希、历史失败fixture报告、4次完整矩阵、48次固定重放和源码审计/测试日志/复现源码。独立复核上一轮轨迹需上一轮Bilaterus evidence.zip的fixed-bilaterus。编译产物和临时失败输入不作为发行文件。
