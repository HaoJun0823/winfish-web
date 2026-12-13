# Breeder 复活构造、死亡尾部与双随机流专项候选

## 基线与范围

WinFish-Web 父提交 `19cf8ddb1e7117a8b7de9e96ddd8407e82b480d9`；PopLib-Web `0783191e72fe3dbccbea80ce18942894f77f7b74` 不变。
正式稳定版 v0.25.43 保持不变，不发布 v0.25.44、不合并、不推送。
本轮生产修改仅 `src/gameplay/Tank1Model.ts`，不改 `BreederKernel.ts` 的运动/摄食公式，
不改原自动玩家、输入策略、历史首餐/通关门槛、PRNG 算法、存档 schema、资源与渲染器。

## 原版规则与实际缺陷

公开 Vindirect/WinFish master 的 `Breeder.cpp` 19–43、649–704，`Board.cpp` RessurectBreeder，
`DeadFish.cpp` 的复活分支，支持指定体型构造的独立入口：
初始化前五次 Board Seed 抽取仍执行，第六次依据实际体型选择400或200上限。
原 Web 大型母鱼复活先构造小鱼，后追加一次200上限抽取，七次而非六次。
新增可选 revival 参数，将真实 `resurrect` 路径连接到已存在的 `initializeBreeder(..., sized=true)`；
用截断的尸体位置、实际体型和朝向，一次确定出生间隔。普通构造及直接小数 fixture 行为保留。

`Breeder::Die` 传给 SpawnDeadFish 的位置是整数，朝向由 mVX>=0 决定，不是当前转身帧的 mirror。
Classic 尸体建立只对 Breeder 采用这两个规则，其他物种不改。
原生保护模式已有相同位置/朝向规则，不重复迁移。

`Breeder::HungryLogic` 调用 Die(true) 后返回 false，`Breeder::Update` 的普通运动、计时、状态重选、
DropCoin、动画、位置积分仍执行。Web 旧死亡早退跳过整个尾部。
普通 Adventure（含既有 Native Tank4 实验模式）的 starvation 分支现在通过内核 shouldDie/emit die，
在正确位置移除并生成一次尸体，继续当前 callback 尾部，不重新加入活鱼列表。
已死亡对象不再推进附着目标标记。成熟母鱼在死亡同 tick 正好达到生育周期时仍能出生。
保留 Challenge/Time Trial/Bonus Adventure 的死亡早退契约（跨模式完整迁移尚未验收）。
复活构造和尸体整数/朝向修正共用普通 Board 路径，不替换 Angie 的整个运动、尸体寿命或 native SafeDelete/WidgetManager。

本轮静态查阅公开 C++ 函数体，但编译环境取原始文件 DNS 仍失败，
没有完成锁定源文件 SHA256 获取或原版 C++ Board 编译。以下标准 C++ MT 对照是独立 PRNG 验证，
不是原版源码执行。

## 专项和全量测试

新增9项 `tests/breeder-lifecycle.test.mjs`，9/9通过，独立父候选运行同测试8项失败、1项保护通过。
覆盖6组指定体型/朝向构造、实际 Board 大型复活六次抽取、尸体朝向、死亡尾部 RNG 与动画、
同时出生、普通 Board 保存恢复、native crown-order 同帧死亡出生、Angie 复活前后存档及模式隔离。
另实际执行 RTL/LTR 两组 Native Board.tick 121 tick 连续死亡/出生恢复探针（证据中附独立脚本），两组完整 JSON 快照与事件一致。
父候选1097/1102，最终1106/1111，仍有完全相同的5项历史失败。PopLib384/384。
两仓库 TypeScript 构建通过；历史 Tank1/2 正常通关没有新失败，原测试驱动文件 SHA256 未改变。

## 双 RNG 固定物理输入前缀

`tools/qa/breeder-dual-rng-audit.mjs` 在实际 Model 构造之前安装 Seed/Global 观察器，
记录 raw、cursor、bound/value、site、构造/host/input/update/draw 阶段，以及实际投食、母鱼 callback 和摄食。
从上传证据包恢复两条RTL Legacy短轨迹和一条LTR Above胜利轨迹，截取前436个实际 Update 调用；
每条原输入保持固定，分别以原 Board seed17、Global seed17/2026、RTL/LTR 执行父和最终候选，3×2×2×2=24场。
不是新自动玩家，不调种子找胜利，不声称同一数值 LCG/MT seed 等价。
真实入口为既有 synthetic PointerEvents → AppBase/WidgetManager → Board；
使用合成命令资源和无光栅 renderer 以记录 Draw 调用，不计入像素验收。

独立 `verify-breeder-dual-rng.py` 实际用 g++ 编译 `std::mt19937` 标准库参考程序，比较31位输出、
624字游标及取模，所有37,268条记录匹配（父/子都计入，非37,268个唯一随机样本）。
另按已公开的限定构造规则独立消费记录的 seed/global bound，检查灯光3次、气泡数量和坐标、Bubble构造、
所选宠物构造与Shadow、母鱼坐标RTL/LTR及六次字段、Shadow；24/24构造检查匹配。
不冒充原版完整构造或连续 Board oracle；在此范围外的真实原版调用点仍未知。
三个负控制在重算 trace hash 后分别破坏 raw、母鱼 hunger 字段、有界结果，实际全部拒绝。

12组父/子固定输入配对：实际投食/首餐、Board可见投影和随机数流全相同；8组 Legacy 在435 tick 死亡时，
仅已经死亡的母鱼内部 callback 尾部状态出现预期差异，未影响活体列表或观察到的随机流。
构造 Board Seed 为32次，Global 因气泡类型额外抽取而分别为41/38次。
两条 Legacy 输入在两种顺序、两种Global seed下均无首餐、435死；Above固定输入RTL首餐37，LTR首餐9，均存活至前缀436。
原 LCG seed2026 的历史门槛仍是 Legacy66、Above9，实际截至201 tick Legacy无首餐、Above7。
8条第一餐独立重复诊断的记录SHA256和上一轮完全一致，首餐工具仍 exit1。
不通过修改输入或以Above成功替代Legacy验收来解决五项失败。
局部构造和 PRNG 检查不能判定完整原版在旧Legacy自动玩家输入下的表现。

## 软件渲染回归

最终生产代码在所有渲染回放开始前已冻结。两条短轨迹实际执行872 Update、6轮CPU恢复，
Packed/RGBA各292/292、共享图集释放4/4、残留0，严格验证器均exit0。
最终生产源码完整 4-4 软件回放：28422 Update，9474 次 Draw，29238 条输入，Packed/RGBA 各 9475/9475 帧均精确一致，47/47 个完整存档检查点一致，最终状态一致且通关。在 Draw 1/50/100 注入三轮 CPU 恢复，均恢复两张索引图集并清理缓存；实际 teardown 释放 2/2、共享缓存 0，报告绑定通过，严格验证器退出码 0。对照归档 Web 像素，非原版商业素材/GPU oracle。

完整回放报告 SHA256：`13e27cb8bf47ca9a35a7c04f6268e7d7c9a6bf35c81c9d0c07bbb7fe9406277d`。

## 未完成与下一步

仍有5项历史失败：首餐两项、Tank4-3/4-4/4-5三个旧Legacy正常玩家测试（均408 tick失败）。
本轮未解决这五项；修复的是可独立复现的生命周期与随机数消费缺陷。
真正闭环需要相同初始原版 Board/Global RNG状态、实际 Windows 版原始输入和逐tick回调记录，
尤其是原版 Board::StartGame / SpawnPet / WidgetManager / Food::Update / Breeder::Update，
不能靠试探 seed 或把旧Web LCG数值等同于原版 MT。
需要完整锁定参考 WinFish-master/source 下 WinFish 与 SexyAppFramework 目录。
未新增真实GPU/PixiJS/WebGL/商业资源端到端结论。

## 复现

精确恢复双Git bundle，先构建PopLib，再构建WinFish；Node22、TypeScript5.8.3。
```
node --test tests/breeder-lifecycle.test.mjs
node --test tests/*.test.mjs
node tools/qa/breeder-dual-rng-audit.mjs /exact-built-parent /new-audit /trace43.json.gz /trace44.json.gz /full44.json.gz
python tools/qa/verify-breeder-dual-rng.py /new-audit --out /new-mt-check
node tools/qa/breeder-first-meal-gate.mjs /new-first-meal
```
带CPU恢复注入的完整软件回放与严格对照使用既有 native-font-shared-replay.mjs / native-font-shared-verify.mjs。
原始输入、父/子完整前缀gzip、独立MT源码及实际报告、测试日志、负控制、回放报告和SHA256清单均在证据包中。
合成资源与归档Web像素比较不等同于原版商业资源或真实GPU输出。
