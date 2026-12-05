# Tank 4：Balrog 与 Psychosquid 连续战斗及残骸实验候选

## 1. 基线与适用范围

从 `883ddd5`（Gus 实验候选）继续。新增独立实验标识 `native-mt-tank4-swimmer-experiment`，显式调用 `makeNativeSwimmerRandom(seed,globalSeed,order)` 启用，继承之前 Gus、Invasion、Coin 等实验模式。范围仍为普通 Adventure 4-3/4-4 和此前指定 Prego、Blip、Amp、Gash 宠物组合。正式 v0.25.43、旧模式和旧快照保持原行为；PopLib 不修改。不合并、不发布、不远程推送，不要求本机测试。

本轮迁移 Tank 4-3 的另一组普通入侵 Balrog/Psychosquid，包含连续 Update、追踪、碰撞、Shot、Remove 与 DeadAlien。不是所有 Alien 子类或整个 Board 的移植。

## 2. 源码差异与实际游戏接入

- `Alien::Alien` 普通 Balrog health=130、speedMod=1.2；Psychosquid health=260、speedMod=.5、switchTimer=200、threshold=400、healing=false、wasHealing=false。两者均出生计数15、追踪保护100，保存独立构造 RNG 状态。实际 `spawnNativeInvader` 保存原版运动状态与整数 Widget 坐标。
- 在 NativeGus.ts 抽取共用 nativeSwimmerWander/nativeSwimmerMove，保留原 Gus 浮点表达式与调用顺序；NativeSwimmer.ts 复用普通 Alien Update 的实际源代码规则。普通非 Gus 的最近鱼搜索不受 chaseDelay 限制，只有捕食碰撞受保护计数限制。使用 Widget 中心选目标，连续坐标追踪目标原点+40（即使 Ultra 中心偏移80）。普通碰撞 x±45/y±65，Ultra x±70/y±85，严格边界，每次最多移除一条鱼，普通敌人不因吃鱼扣自身血量。捕食 chomp、2..4 个碎片请求，独立的 X 再 Y 随机调用，继承 Gus 的实际碎片池和 cap。Web 仍以既有物种/对象列表投影 native std::set<GameObject*> 的指针遍历顺序；未还原真实 Windows 堆顺序、新生保护计数和全部附着对象清理。
- 运动先 clamp、积分、Move，再按原版动画额外调整连续坐标。Balrog 快速游泳会影响额外位移；Psychosquid 始终走20计数动画循环，不执行快速泳姿附加位移。模型记录 worldX/worldY，与连续 x/y 分开；绘制使用整数 Widget 位置。真实浏览器显示/完整资源构建未验证。
- 定时 Psychosquid 变形在目标选择之后、Move 之前发生，计数>=400，翻转 healing，special=10，抽一次 seed%100 作为新计数；进入恢复形态时 speedMod=2，进入攻击形态时=.5，并走 ROAR3 冷却。恢复形态不搜鱼、不捕食。恢复形态变形帧为10-special；回到攻击形态时 special>0 的动画分支保留之前帧值；special 归零时重置 swim。
- `Alien::Shot` 使用严格连续坐标160×160内点及 hitFlash==0，输入为整数。普通伤害=weaponLevel*3；恢复形态反而增加同样生命值，没有260上限。首次未曾恢复过的 Psychosquid 在受击后 health<100 强制进入恢复形态，special=10，seed%100 重置计数，**不改变 speedMod**。源代码 Psychosquid 的八向方向冲量使用3.5/4倍率，即便正在恢复也执行；Balrog 使用2.5/3倍率。健康<=0立即 Remove 并返回true，否则 hitFlash=10 返回false。Web 公开 shoot 仍返回 accepted hit，内部拆分 accepted/killed，以保持自动玩家覆盖统计 API；实际 Board 循环按 killed 才停止（同一次射击可能命中多个重叠普通敌人）。
- 原版 `Board::SpawnShot(x-40,y-40,2)` 是受击粒子，不绘制图像，仍消耗 ctor alpha RNG、占用20 Shot 容量，年龄>29移除；恢复形态不生成该粒子、不播放 HIT，而重复 ShowText 提示500 tick。新 mode 下实际 shoot 的已迁移普通敌人路径使用整数输入及15-update 激光寿命，激光仍由已有通用 shots 表示并绕过粒子生成 cap。旧模式保留通用10 tick寿命。HIT 与定时 ROAR3 采用单资源3 tick 冷却；清理恢复提示时仅清理匹配文本，未迁移完整 Board message ID 或其他样本共享音量/计时。
- 普通 Remove 按 Widget 坐标+25产钻石、移除活体及已有战斗结束判定，再生成0..2气泡、0..4爆炸粒子、0..2烟雾粒子请求，按原版三段 RNG 与编译器参数顺序，随后播放 EXPLODE/EXPLOSION1，生成独立残骸（与 Gus 的死亡无残骸分支不同）。共享原先 nativeGusShots 及 nativeOscarShots 容量逻辑，保留 Shot 构造读未初始化 mShotType 的显式零存储假设。与之前 Gus 一样假定原版粒子显示选项启用。
- 新 `nativeDeadSwimmers` 保存 Balrog/Psychosquid 残骸种类、整数构造位置、连续/Widget 坐标、速度、timer125、opacity1、死亡帧、朝向。死亡残骸位置用截断的连续坐标（不同于钻石位置）；原版 DeadAlien::Update 先检查 timer<1 移除，否则递减，timer<105时每tick淡出.02，timer%7==0且>50时再请求2气泡、2爆炸和2烟雾；timer%5==0且>50、当前残骸计时为最大时才请求 EXPLODE。速度 vx 在0与.03交替、vy+=.05直至达到2，x clamp后积分、Move。将实际残骸接入 live widget 的 deadFish 后、其他鱼和 Food 前位置及存档。Native DeadAlien 声音请求次数/冷却已对照，原版 InterpolateInt 音量仅参考侧执行，Web 事件尚未携带动态音量；影子、native Widget 真实每次 AddWidget/Sort 的插入细节和不同类型粒子统一顺序仍是投影。绘制实现死亡固定 cel、淡出、初期加亮；未进行浏览器验收。
- Snapshot 新增 nativeSwimmer、nativeDeadSwimmers、nativeSwimmerSoundAt、nativeLaser 等可选字段，仅新实验标识要求新状态。首次关卡矩阵发现既有 Psychosquid 快照校验错误地要求有 Widget 坐标时连续 x/y 也是整数；对新模式解除这一旧兼容约束，并保留其他形态/计时/整数 Widget 检查。保留首次失败日志，修复后重新跑完整矩阵。

## 3. 源码固定参考与验证结果

`tools/qa/native-swimmer-oracle.py` 锁定17份源文件 normalized SHA-256，实际提取编译 Alien::Update、Shot、AlienUnk01、TankHasFish、FindNearestFood、ChaseBehavior、CheckCollision、OnFoodAte、UpdateAnimations、Remove；DeadAlien ctor、Update、RemoveDeadAlien、DeadAlienUnk01；Board 的消息、SpawnDeadAlien、SpawnShot、SpawnBubble、Unk12、HasAnyFish、声音样本函数；GameObject 计数、Fish/Food 移除、Shot 构造/更新/移除、Bubble 构造/生成、Widget Move、InterpolateInt。实际 MTRand，Windows unsigned long 明确为 uint32_t。WinFishApp::CanAlienChaseAnyFish 仅取源文件普通非 Relax return true 分支。使用明确的最小 OS/声音实例/容器/消息/coin drop 外壳；连续数组固定 native 指针比较顺序并映射 Web fish 顺序，目标本身固定，不执行完整原版 Board。每个 fixture tick 先施加确定性射击（如有），再更新活体、残骸和新粒子；已有其他 Shot 占用槽固定，气泡只验证生成，不更新整池；与实际 Web Tank1Model.shootNativeBoardSwimmer、tickBoardAlien、tickNativeDeadSwimmer 和新粒子更新对照。此处实际 Board 输入优先级及两敌人循环由单独 Web 测试验证，而不是声称整段 Board::MouseDown 已由 C++ oracle 完整对照。

GCC RTL 与 Clang LTR 各1,012场景，107,404/107,404逐步记录全一致；每种43,711次 Board seed、4,320次全局随机输出、601次映射捕食/产币事件一致，最大浮点绝对误差0。覆盖初始保护、无目标运动、普通/Ultra碰撞边界、不同定时切换、首次低血量切换、恢复超260、八方向受击、死亡前后顺序、粒子 cap、残骸后续随机消耗/淡出及暂停。源代码函数级匹配不是完整原版 Board 匹配。重新运行 GCC Gus 专项22,572/22,572，旧内核共用函数抽取未破坏此前范围。

新增 `tests/native-swimmer-tank4.test.mjs` 12/12，覆盖真实生成、保护、强制/定时变形、恢复上限、重叠射击及致死停止、严格坐标、type2寿命、残骸双坐标和过期、最新残骸声音优先和 cap、实际 live Board 激光寿命/存档恢复、旧模式隔离。选定历史及新增模型测试149/152，原3项历史失败未改断言、无新增失败；PopLib 6/6。模型实际编译和执行，既有10条传递 UI 编译诊断，无 gameplay 诊断。完整 PixiJS 构建、浏览器验收未执行。

## 4. 关卡矩阵与明确回归

48次固定 Web 重放与上一轮 Gus 的314,620条记录逐项一致（只排除明确 experiment 标签）。固定开局未进入实际联合战斗，不证明完整战斗一致。

既有自动玩家和种子不改，完成父模式32场、新模式32场、最终新模式重复32场（合计96场完整关卡，另有首次失败矩阵和同种子两次观察运行）。父模式32/32完整结果对象含 traceHash 与历史相同；新模式最终32/32完整结果对象与首次完成的矩阵相同。新旧31/32胜负一致、21/32结束tick一致。唯一变化为此前 Gus 模式的4-3 seed101 legacy LTR胜局再次失败。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43（历史稳定数据） | 7/8 | 8/8 | 15/16 |
| 复核 Gus RTL | 0/8 | 8/8 | 8/16 |
| 复核 Gus LTR | 1/8 | 8/8 | 9/16 |
| 新 Swimmer RTL | 0/8 | 8/8 | 8/16 |
| 新 Swimmer LTR | 0/8 | 8/8 | 8/16 |

新模式 above 16/16胜局覆盖 Ultra 购买、捕食和珍宝拾取。above平均tick：RTL 28231.8→27432.0，LTR 26670.8→27695.9。seed101 legacy LTR从44873 tick胜利变为15747 tick gameover（最终余额165）。正式稳定版不合并。

用原有 `runLevelMatrix` 的只读 observe 回调重跑这一具体种子（不改动作或策略），两个观察结果与矩阵对应完整行一致。`native-swimmer-regression-trace.mjs` 输出每tick映射位置/状态/食物/币/随机原始输出；截至6298 tick已记录投影完全相同，首次可见差异在6299 tick（第二次入侵的 Psychosquid+Balrog）。上一轮 Psychosquid vx=vy=1.25，新模式为1.75；双方生命254，Balrog生命124，两者 hitFlash=10。新模式同tick seed输出7次，旧模式5次（前5值一致），与原版 Psychosquid 冲量倍率和普通受击粒子新增消耗相符。此观测定位首次分歧，不证明最终失败只由某一个参数引起，也不是 native Board 证明。保留完整旧/新诊断轨迹（较大旧轨迹按行分卷）及首差异窗口、结果。

## 5. 局限与下一步

此前鱼类正向 mVX、Shot mShotType 零存储假设、影子槽可用、Blip 每 active tick 绘制副作用约定、native 指针集合顺序等仍保留。完整 native Board 连续运行验收仍0；真实 MSVC 参数求值顺序暂无新证据，保持RTL/LTR。原版新生鱼的 mCanBeEatenDelay、附着导弹、完整影子和对象生命周期、粒子/激光统一队列、消息 ID/音量及完整 Coin 战斗重叠点击转发仍未还原。恢复态被宠物攻击、混合其他敌人的输入及完整战斗武器行为尚未进行本轮真实源码联合验证。

下一步优先 Tank4-4 的 Destructor/Ulysees 导弹机制：锁定 Alien::FindObjectToShoot、发射与重装随机数、目标关联、Missle::Update/Shot/Remove、能量球反射，先做真实源代码专项，再接入实际 Board。之后处理 Bilaterus 头部和骨节连续运动。不要为了旧自动玩家通关率修改已验证的普通敌人参数；旧投食/新生鱼保护及跨对象调度缺口后续独立核对。

## 6. 复现

- `python -S tools/qa/native-swimmer-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang 同理）
- `python -S tools/qa/native-gus-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`
- `node --test tests/native-swimmer-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --swimmers-only`；父模式 `--gus-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --swimmer`
- `python -S tools/qa/native-swimmer-replay-check.py --old <上一轮 fixed-gus> --new <本轮 fixed-swimmer> --out compare.json`
- `node tools/qa/native-swimmer-regression-trace.mjs . <new-dir>`

证据包含最后抽取的 C++、独立 fixture 输入、逐步输出、SHA-256、编译和测试日志、矩阵、固定重放、seed101诊断及复现脚本。复核上一轮固定轨迹需上一轮 Gus evidence.zip 内 fixed-gus。临时编译产物不作为发行物。
