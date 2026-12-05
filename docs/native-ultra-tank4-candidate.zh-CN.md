# Tank 4：原版 Ultra 实验候选

## 1. 范围与基线
本轮从 `1f8f4b0`（原版 Oscar 实验候选）继续。新增 `native-mt-tank4-ultra-experiment`，通过 `makeNativeUltraRandom(seed,globalSeed,order)` 显式启用；限定普通 Adventure 4-3/4-4 和既有 Prego、Blip、Amp、Gash 宠物范围。正式稳定版 v0.25.43 不变，PopLib 不改，旧实验算法标识和既有快照保持原行为。本轮不依赖本机测试。

## 2. 真实源码迁移
- Ultra 和 Oscar 均直接继承 Fish。`Ultra::Ultra(int,int)` 先执行 Fish 基类构造和六次全局 Rand 初始化，然后 `Ultra::Init()` 使用 Board mSeed 重设 hunger=600+Next()%200、coinInterval=200+Next()%250。Web 保留 size=0 用于原有绘制/快照，参考侧 mSize=TYPE_ULTRA=6。
- `Board::SpawnUltraBought` 使用 520/265 范围坐标（分别加 20/105），而不是按较大的体型预先缩小坐标范围；实际水平边界在 Update 才处理。按显式 RTL/LTR 参数求值顺序抽取位置。入水 y=40、vy=25..29、BoughtTimer=45..54；原版影子再消耗一个 mSeed 随机数。购买播放固定 GROW/SPLASHBIG，不进行普通 Splash 音效随机选择。
- `Fish::Update` 的共同运动逻辑按 Ultra 真实边界 x=0..480、y=75..310 执行；在限制位置之前每 tick 附加 y -= .25。state=123 恢复方向判断使用该鱼的 XMin/XMax；右侧减速阈值也与体型匹配。位置限制发生在速度积分之前，并非声明最终位置永不超出边界。
- Ultra 买入下落时，按原版条件发出三次气泡生成请求；前两次坐标按参数求值顺序抽取，第三次明确先 X 后 Y；每个请求独立遵守现有 BubbleMgr 30 粒子限制，拒绝生成时不消耗 Bubble 构造随机数，但仍消耗尝试坐标随机数。
- `Ultra::FindNearestFood` 仅筛选 Oscar 列表，最近距离采用 Ultra 连续中心到整数 Widget 猎物中心的差值截断，严格小于保留先出现的等距离候选。普通冒险无 VT/异食猎物。追踪中心为 (x+80,y+100)，水平阈值 4/2；碰撞中心为连续 (x+80,y+90)，内矩形相对 Oscar 的 x=(-40,120)、y=(0,80)，外矩形 x=(-70,150)、y=(-20,100)，均严格内点。捕食扫描整个列表而不是只检测最近猎物，一次最多移除一条 Oscar，不生成死鱼。
- `Ultra::OnFoodAte` 按源码先记录饥饿显示、重置 speedy 和 hunger floor，再调用 Chomp，然后增加 900，最大 1300；保留饥饿淡出和捕食动画。入侵期仍能捕食，不衰减 hunger，不增加产币计时。`Ultra::DropCoin` 产生 treasure，坐标为旧 Widget (mX+40,mY+90)，价值 2000。
- `Ultra::FishUpdateAnimation` 在转身时将 eat 清零，普通游泳帧根据 mVXAbs 及 swim counter 推进；原版 Ultra 不执行 Fish 基类的 growth timer 递减。
- Oscar 与 Ultra 共享已有 `nativeOscarShots` 状态（保留历史字段名以兼容旧实验快照）。原版两者正常进食均产生 2..4 个捕食碎片，使用相同 Board seed、20 个 Shot 上限、音效冷却及已有 live widget 生命期投影；新增 Ultra 专属诊断站点名称，不改变 Oscar 旧标签。满额仍消费坐标尝试。其他 Shot 类型和完整原版列表仍属映射，不是完整原生对象系统。
- 继承前轮显式零存储假设：Fish 正向分支未初始化 mVX；Shot::Shot(int,int,int) 读取未初始化的 mShotType，再赋值。当前投影将其初值视为 0。真实 Windows 内存内容不一定如此；Shot 可能有额外延迟随机数，不能据 GCC/Clang 一致认定 MSVC 实际分配行为。

## 3. 源码对照
`tools/qa/native-ultra-oracle.py` 锁定 15 份原版文件的 normalized SHA-256。提取实际 Ultra 构造函数、Init、Hungry、HungryBehavior、FindNearestFood、CollideWithFood、OnFoodAte、DropCoin、FishUpdateAnimation、基类 Fish::Update 和相关 GameObject/Bubble 函数，以及 `Board::SpawnUltraBought()`、Shadow 构造、Shot 构造及更新。参考侧 C++ 使用最小对象外壳，Fish 基类构造的颜色等不相关设置省略，实际 Fish::Init 原样执行，购入路径由真实 SpawnUltraBought 进入 Ultra 构造；Shadow ctor 原样执行。Board 对象添加、排序、声效、Coin、死亡、猎物移除、Shot cap 为明确映射回调，固定猎物和战斗输入，碎片在每帧 Ultra 后按固定顺序更新；不是完整 Board 或 WidgetManager 原生运行。

GCC RTL / Clang LTR 每种编译器 749 个场景（含96组真实 Board 购入路径），31,233/31,233 行匹配，23,156 个双流随机原始输出、588 个映射回调事件、774 个入水气泡对照一致，浮点最大绝对误差 0。Web 侧调用实际 Tank1Model.createNativeUltra / buyUltra / updateFish，而非仅独立数学函数。旧 Oscar GCC oracle 重新运行，24,441/24,441 一致。

## 4. 模型和关卡回归
新增 `tests/native-ultra-tank4.test.mjs` 8/8，通过14组实际购买抽取、严格捕食边界、入侵期、体型边界/独立转身、死亡尾部与珍宝价值/位置、三次气泡请求和上限、完整实际 Web tick 中 Oscar→Guppy、Ultra→Oscar 的同帧捕食及共享 Shot cap/Chomp cooldown、存档恢复及旧模式隔离。该同帧测试验证的是实际 Web live 调度投影，并非完整原版调度对照。

选定历史及新增模型测试 107/110；3项历史失败原断言保留；PopLib 6/6。实际模型 TypeScript 编译并执行，有 10 条既有传递 UI 编译诊断，无 gameplay 编译诊断。当前环境缺完整 PixiJS 依赖，完整客户端构建、浏览器绘制验收未执行。

固定开局：48 次实际新模式重放，314,620 条记录和上一轮 Oscar Web 轨迹逐项一致（仅去掉两种 experiment 元数据标签），包括初始与每 tick 的映射状态、raw draws、输入动作及结束记录。此范围没有购入 Ultra，不是原版 Board 比较。

完整自动玩家矩阵：同一既有玩家、两关、四种子、legacy/above 两投食策略，实际运行64场。
- 旧 Oscar RTL/LTR 32/32 个完整结果对象（含 traceHash）与上一轮一致。
- 新 Ultra RTL/LTR 32/32 胜负与对应 Oscar 模式一致；16场 above 胜局均覆盖 Oscar/Ultra 购买、Ultra 捕食、珍宝点击收集路径；16场 legacy 失败局均未购买 Oscar/Ultra，结果、时间、覆盖不变，仅存档轨迹哈希随算法标识改变。
- 新 Ultra 模式部分胜局轨迹变动。RTL 平均胜局 ticks 从27283.6到27753.1，LTR 从27281.6到27744.6；这些是 Web 测试结果，不证明原版速度或难度，也未作为参数调整目标。

|模式|legacy|above|合计|
|---|---:|---:|---:|
|v0.25.43（历史稳定数据）|7/8|8/8|15/16|
|本轮复核 Oscar RTL|0/8|8/8|8/16|
|本轮复核 Oscar LTR|0/8|8/8|8/16|
|新 Ultra RTL|0/8|8/8|8/16|
|新 Ultra LTR|0/8|8/8|8/16|

旧策略退化没有解决，未调整自动玩家和测试标准，不以迁移 Ultra 掩盖母鱼早期问题。真实 native Board 完整连续运行记录仍为0，保留该验收缺口，不再要求用户本机验证。正式稳定版不合并、不发布，不远程推送。

## 5. 复现命令
- `python -S tools/qa/native-ultra-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang 同理）。
- `node --test tests/native-ultra-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --ultras-only`；父模式复核 `--oscars-only`。
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --ultra`
- `python -S tools/qa/native-ultra-replay-check.py --old <上一轮 fixed-oscar> --new <本轮 fixed-ultra> --out compare.json`

本轮证据包含最终原版提取 C++、所有场景及原始逐帧输出、对照报告、64场矩阵、48次重放、源文件哈希、测试日志、脚本及补丁身份。编译出的临时可执行文件不作为发行物。重新执行旧轨迹逐条比较还需要上一轮 evidence.zip 中的 fixed-oscar。

## 6. 下一阶段
普通 Tank 4 的四种鱼类机制已建立专项对照，下一重点应推进 Coin 与 Board 的经济联动。源码初查：Coin::Update 使用 Widget 整数坐标和连续位置、动画80帧循环、原版消失计时及不同收集路径；Coin::MouseDown / ReceiveMoney 仍需核对。特别是原版 collected 状态下更新位置后依据旧 mY<40 判断入账，Web 已有相近处理，但其他拾取、消失、音效、计分及实时对象调度仍需逐项验证。保持明确证据边界。
