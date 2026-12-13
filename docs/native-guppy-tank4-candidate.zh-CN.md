# Native Guppy — Tank 4 普通古比鱼机制实验候选

## 状态与适用范围

独立实验，未发布、未合并。稳定 WinFish Web v0.25.43 (`362c6a4`) 与正式 PopLib `7caea61` 保持不变。父候选 `15af3b6`；配套 PopLib 实验提交 `6e7778c` 本轮未修改。WinFish 的 gitlink 仍指向该 PopLib 候选。

新入口 `makeNativeGuppyRandom(boardSeed,globalSeed,order)`，存档标识 `native-mt-tank4-guppy-experiment`。显式启用才使用本轮逻辑，同时继承此前双 MT、Food/Breeder、气泡/音效、动态调度、四只宠物状态机实验。普通 Adventure 4-3/4-4，已选宠物限 Prego/Blip/Amp/Gash 子集。默认 LCG 和前面各实验模式不改变。

## 实际源码变更

- `src/gameplay/NativeGuppy.ts` 新增普通古比鱼的原版机制内核。初始化使用 Fish::Init 六次全局 Rand 抽取，状态、速度、饥饿、成长阈值、金币间隔以及独立的 VXAbs（`nativeGuppyRate`）。原版正向初速度未显式赋值，使用与前几轮相同的零初始化存储假设。
- 迁移 Fish::Update 普通运动状态 0–9 及 123 恢复分支，保留大于39的速度调整判断、40 tick 状态调整计数、超过20的状态重选计数及全局 Rand() % 10 / % 9 的随机调用。不再将古比鱼与宠物、母鱼的随机流混用。
- 普通 Fish::Hungry/FindNearestFood/HungryBehavior/CollideWithFood：无入侵才衰减饥饿；有普通 Alien 且首只不是 Gus 时仍可摄食，Gus 首位及 Bilaterus-only 阻止普通追踪；整数中心与整数食物坐标、strict 距离比较、原列表顺序；独立追踪计时和速度阈值；候选最近目标用于转向，碰撞按食物列表扫描，单次进食并立即移除；外矩形可以先触发20帧进食动画。
- 普通食物 0/1/2：按 GameObject::Unk02(false) 将低于300的饥饿提高至300，再增加500/700/1100，分别上限800/1000/1400；成长计数1/2/3；小鱼和中鱼达到阈值后升级并清零；大鱼及星鱼达到15倍阈值转为皇冠。保留原版进食、转向、成长、饥饿淡入淡出顺序。真实模型保留 Web 的 `timesFed` 统计用途，不将其当原版 VT mTimesFedToday。
- Fish::DropCoin：无入侵、中鱼及以上，每到期按旧 Widget 整数位置 +5/+10 生成相应 silver/gold/star/diamond。金币构造/生命周期仍使用现有 Web Coin 模型。
- 购买入水：原版在 bought timer 自减和 vy×0.9 后判断气泡；>40 时仍消费一次取模1的全局 RNG。小鱼条件生成1个，中鱼以上两次生成；第一个大鱼气泡坐标参数顺序依赖 compiler RTL/LTR，第二个明确先X后Y；调用已有经过验证的 nativeRuntime bubble 生成、30个容量及 ctor RNG 逻辑。
- 死亡：真实 Fish::Hungry() 中 Die(true) 不会跳过 Fish::Update 后续尾部，SafeDelete 延迟释放。新模式保留该局部控制流；实际模型先移出活鱼成员（dead flag，经投影 reconcile），生成死鱼，再继续当次 update 的状态重选、金币判断、位置积分；下一帧不再作为活鱼更新。真实死鱼生命周期、native SafeDelete、回调内每一步 Board::SortGameObjects 并未完整迁移。
- `Tank1Model.ts`：真实 `createOrdinaryGuppy` / `spawnOrdinaryGuppy` / `spawn` 构造路径在新模式使用原版投影初始化（六次 global，Shadow 调用沿用此前投影），实际 `updateFish` dispatch 到 native guppy kernel。新生鱼继承上一轮 live widget 投影同帧更新。模型食物/金币/解锁/音效/死亡回调连接实际对象；slurp 接入此前 Board RNG/节流 adapter。保留 x/y 为原来的连续世界坐标，调用入口截断为旧 Widget 坐标；未强制改变 renderer 坐标表示。输入/手工 fixture 若插入未初始化的 Fish，会以现有速度绝对值截断恢复 rate；正常本轮出生/购买不走该恢复分支。
- `RunSnapshot.ts`：仅新模式普通 Fish 要求合法 `nativeGuppyRate`，旧模式禁止该字段；延续宠物 motion 与 punch timer 验证。新模式快照可继续运行，旧快照模式和字段不改。

## 原版 C++ 对照

`tools/qa/native-guppy-oracle.py` 锁定7份原版源码（normalized SHA-256，报告也记录 raw SHA-256）。编译实际提取的 Fish::Init/Update/Hungry/HungryBehavior/FindNearestFood/CollideWithFood/DropCoin/FishUpdateAnimation/CanEatFood/OnFoodAte 完整函数体，以及 GameObject 的普通计时、饥饿、恢复、动画、金币条件和 Widget::Move，Board::AliensInTank/SpawnBubble、BubbleMgr::SpawnBubble、Bubble::Bubble、MTRand.cpp（Windows 32-bit ABI 字宽适配）。未用另一份手写运动公式代替 C++ 参考。

672场景/编译器：
- 32组无目标初始化连续运动，8个常见及边界种子，4组坐标；
- 132组运动状态/计时器/边界/动画/入侵/暂停/死亡；
- 144组食物追踪与碰撞、延迟和 pickedUp；
- 64组购买下落，初始气泡容量0/29/30/50；
- 300组独立组合的5种体型、5种饥饿值、3种普通食物、4种碰撞/资格状态。

每行比较30个状态（含整数显示坐标、连续世界坐标、死亡、姿态和计时器），逐次 global RNG 原始输出、语义事件序列、食物移除标记和实际构造的新气泡数据。浮点阈值1e-9，实际最大绝对误差0。每编译器672行初始化+25,653行 tick，共26,325行；11,326个 raw 全局 RNG 值、966个语义事件、358个新气泡匹配。GCC 实际参数求值 RTL，Clang LTR。

| 路径 | GCC | Clang |
|---|---:|---:|
| 原版 C++ vs 生产 TS guppy 内核 | 26325/26325 | 26325/26325 |
| 原版 C++ vs 实际 Tank1Model adapter | 26325/26325 | 26325/26325 |

两编译器累计52,650行内核对照匹配。`--actual-model` 对所有672组相同输入直接调用真实 `Tank1Model.createOrdinaryGuppy` 和 `updateFish`，比较实际构造、游戏对象、真实气泡列表、Food/Coin 对象和外部回调。对照为同一批场景而非独立新增的另一批关卡。GCC/Clang 的实际模型记录均精确相等，不使用浮点容差。原版构造只抽取实际 Fish::Init，以小鱼/默认基类状态为显式前提；零初始化正向 mVX 假设仍需原版 Windows 实际观察。

### 范围边界、限制及决策

- 隔离原版世界中供给静态食物、alien 列表与暂停标记；不运行完整原版 Board 或真实 GUI。原版 OnFoodAte/Update 的非适用分支存在于编译体内，但特殊行为由不可达 stub 或默认禁用状态隔离。不覆盖 VT、特殊命名鱼、ExoticDiet、snot、星星药剂、Gumbo/Wadsworth/其他非选中宠物、作弊/Relax 等路径。测试体型3/4为指定状态输入，不表示 Tank4 可以直接购买这些体型。
- Die、FishOnGrow、DropCoin、PlaySlurpSound、Grow/Crowned audio 等 C++ 外部回调由语义记录替代。实际模型 adapter 对照中记录 slurp 调用而非比较原版音频实例；真实 Web 仍调用已迁移的 nativeSound（使用独立 Board seed）。本轮直接比较 global RNG，未声称整个 Board RNG / audio / GUI 事件全等。真实完整 Board 的声音时钟、全局排序触发点及死鱼、影子 cap/生命周期未全部复刻。
- x/y 的连续表示维持现有 Web 约定；实际 native Widget 整数化仅在已映射运动、摄食及副作用位置处体现，其他对象的世界坐标投影尚需核对。实际模型死亡仍用 Web corpse 对象生命周期；原版在死亡尾部触发的多次重排由现有回调结束后 reconcile 近似表达。后续对象如 Oscar/Ultra/Alien/Coin 仍是此前实现。未获得独立 Windows 原版连续 Board 运行轨迹。
- 本环境缺少完整 PixiJS/PopLib 前端构建依赖。PopLib headless widget module strict tsc 通过，WinFish 模型编译有10条历史 transitive UI 诊断，无新 gameplay 诊断；未完成客户端完整构建/全量测试/MSVC/发布。

## 测试回归

实际新模型10项测试全部通过：构造随机流、global timer、饥饿下限及单餐增长、延迟/pickedUp/外碰撞、Gus/Bilaterus/普通 alien、旧坐标掉币与同帧更新、购买入水气泡及容量、死亡尾部、VXAbs独立动画、皇冠与快照跨模式校验。

所选90项 WinFish 模型/调度测试87项通过，3项历史断言保留且失败（与上轮相同）：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

PopLib 所选6/6通过。旧 startup RNG oracle 260/260 与 Food/Breeder coupling 2311/2311 重跑通过。未修改旧测试或自动玩家成功判定。

## 关卡回归

固定两个关卡、种子17/101/2026/65537、legacy/above策略。11模式×16场=176场全部完成。旧九模式144条结果（含 checkpoint traceHash）与父候选逐条完全一致，新两模式32场。

| 模式 | 4-3 legacy | 4-3 above | 4-4 legacy | 4-4 above | 合计 |
|---|---:|---:|---:|---:|---:|
| 稳定 v0.25.43（历史数据） | 3/4 | 4/4 | 4/4 | 4/4 | 15/16 |
| default LCG | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| startup RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| startup LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| runtime RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| runtime LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| widget RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| widget LTR | 0/4 | 4/4 | 1/4 | 4/4 | 9/16 |
| pet RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| pet LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| guppy RTL | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |
| guppy LTR | 0/4 | 4/4 | 0/4 | 4/4 | 8/16 |

新内核仍不满足合并条件，不发布 v0.25.44。部分 LTR legacy 生存更久（4-4 seed2026 16657→65418 tick），也有缩短（4-4 seed101 34492→15740），没有恢复胜利，不能把存活延长当关卡通过或原版一致性的证据。

## 第一条古比鱼出生前的失败：下一阶段优先级

`trace-native-guppy-first-birth.mjs` 对 pet/guppy × RTL/LTR × 两种投食策略 × 两关卡 × 四种子运行64个前1200 tick 的真实 driver 前缀。timeout 在此仅表示已到前缀边界，并非完整关卡失败。记录最早投食、母鱼首次进食、首次出生、初始母鱼字段、死亡和古比鱼 RNG 事件。

RTL legacy 两个关卡都得到：
| seed | 首次母鱼进食 tick | 死亡/失败 tick | 首次出生 |
|---|---:|---:|---|
| 17 | 无 | 435 | 无 |
| 101 | 40 | 840 | 无 |
| 2026 | 无 | 503 | 无 |

相同种子 above 的首餐分别在9/9/22 tick，首条鱼出生分别在930/618/680 tick。六场 legacy 的母鱼在第一条古比鱼存在前死亡，新旧候选失败 tick 完全相同。继续迁移古比鱼/Oscar/Ultra 不能直接修复这六场早期失败。并不据此断定 legacy 投食策略在原版会成功或失败：独立原版 Board 证据还缺失。

另外实际 4-4 seed101 LTR legacy 首次出生 tick681，两候选首个新生 guppy 状态相同；新候选在 tick701 真实执行首次 Fish::Update/stateChance 全局 RNG 调用。说明新分流在真实 Board 调度投影中生效。

`early-native-replay-inputs.json`：12个 early prefix（两关卡×三个 RTL 数值种子×legacy/above），118次外部 driver 方法调用，含原始 Web 参数、调用 tick 和观察返回值。属于**固定输入重放准备**而非原版结果。调用原版 GUI/Board 时须按实际入口映射方法与整数鼠标坐标，不能把 Web 返回值、消费次数或输出状态当强制原版输入。原生参数求值顺序需 MSVC 验证；RTL 数值种子在这里仅代表实验构造约定，不代表 Windows 原版进程的实际 session seed。

建议下一轮优先建立真实 native Board 的首900–1200 active tick 连续 trace，特别是原版 `Board::Update` / `Board::MouseDown` / DropFood / Breeder / Food / BubbleMgr / WidgetManager 的真实调用链，先比较 seed17/101/2026 前出生阶段。按相同固定输入重放，独立记录原生两条 RNG 状态/调用位置、Board/Widget 帧号、食品/母鱼创建与删除、坐标、饥饿、首次进食和实际死亡顺序；不可用 Web 的逐 tick 输入状态替代原版状态。若需 Windows MSVC 构建/运行，可使用本机 AI 专项执行，不再重复本轮局部 oracle。确认原版行为后再判断旧 legacy driver 是兼容性问题还是游戏模型差异，避免为了旧胜率回退已验证原版公式。Oscar/Ultra/金币仍是必要的后续对象迁移，但优先级低于这个早期失败定位。

## 复现命令

配套 PopLib 与 WinFish 安装正确依赖并分别构建，先 PopLib。当前 headless 临时 `dist/index.js` 仅用于模型 QA，不提交。

```
# WinFish root, production PopLib dist/widget-order available
tsc --target ES2022 --module NodeNext --moduleResolution NodeNext --lib ES2022,DOM --strict --skipLibCheck --rootDir src --outDir dist --noEmitOnError false src/gameplay/Tank1Model.ts src/gameplay/RunSnapshot.ts src/gameplay/StoreRandom.ts
node --test tests/native-guppy-tank4.test.mjs
python tools/qa/native-guppy-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/gcc-guppy --compiler g++ --actual-model
python tools/qa/native-guppy-oracle.py --native-source /path/to/WinFish-master/source --out /path/to/clang-guppy --compiler clang++ --actual-model
node tools/qa/native-rng-matrix.mjs . matrix.json --guppies
node tools/qa/trace-native-guppy-first-birth.mjs > first-birth-audit.json
```

两个 oracle 的输出目录必须不存在。单独执行新模式 `--guppies-only`，或 `--guppy-rtl-only`/`--guppy-ltr-only`。原版完整运行与 Windows MSVC 未执行。没有远程推送。
