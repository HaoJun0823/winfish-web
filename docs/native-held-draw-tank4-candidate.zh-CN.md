# Tank 4 连续输入、固定事件重放及实际绘制阶段实验

## 结论和适用范围

本轮在 Physical 候选 a0132ec95c0e76087391e2a848f34312aa88a9a4 上继续开发。稳定版本仍是 v0.25.43 / 362c6a4f74f8402fbdf316b0a36e059af17feeb8。PopLib 沿用 b4ee4dea77b01dfb9c75929f0f3f2f16bf823203，本轮没有修改 PopLib 源码。不合并稳定分支、不发布、不要求用户本机测试。

适用范围为普通 Adventure Tank 4-3/4-4。原版完整 Windows Board 连续运行次数为 0。本轮没有执行真实 Windows 客户端、真实浏览器或完整 Pixi 构建，也没有使用原版素材进行像素级验证。以下匹配均指明确列出的专项状态、事件或绘制命令，不等于整个游戏完全复刻。

## 1. 原版连续输入联合 oracle

使用原版源码归档中的 24 份哈希固定源文件（含 Windows 32-bit unsigned long 语义转换的 MTRand 移植编译）。分别以 GCC 14.2 和 Clang 17 编译提取出的实际 WidgetManager、鼠标捕获、Modal、Board 输入、长按、购买、食物/激光构造、Coin/Fish/Breeder 输入等源码函数。
每种编译器：384 场、61,536/61,536 状态行匹配、1,240 次 seed 随机数、12,164 条效果请求。源哈希、提取源码、输入、两端逐行输出及报告均随证据归档保存。

这里是静止目标的受控事件 fixture：敌人命中处理只记录调用，音效只核对映射后的请求，Web Board 更新函数仅执行输入阶段。并未把这些 fixture 当作原版完整关卡。另有实际模型/实际控件更新测试，以及完整关卡的 Web 固定事件重放。

覆盖容量 1/3/9、武器 11/12、多个初始时钟及余额、普通敌人/Gus/Bilaterus/导弹组合、Board/母鱼/金币接收、连续拖动、左/右/中键组合、取消、暂停、释放及捕获对象移除。
自动投食条件沿用已迁移的原版逻辑，活动时钟周期为 (16-foodLimit) tick，首次重复等待严格超过 200ms。满级激光周期为 5 tick，首次重复等待严格超过 100ms；每 tick 28ms。暂停不推进游戏逻辑时钟，但基础 Widget 时钟继续前进。金币移除后，捕获对象释放与真实左键仍按下是不同状态。

## 2. 实际绘制阶段

新增显式 opt-in 模式 `native-mt-tank4-held-draw-experiment` / `makeNativeHeldDrawRandom`。沿用 Modal 的其余功能。Board 实际更新/绘制时绑定绘制宿主，移除后解除绑定。宿主绑定状态仅为瞬态，不写入 RunSnapshot；未绑定的纯模型仍沿用每 tick 绘制投影，旧模式行为不变。

绑定后的 Board::Draw 负责入侵标记相关位置副作用和 SONAR 请求；Bilaterus 被动头部朝向副作用也改由真实绘制分发。禁止 Draw 时不能产生相应副作用；两次 Update 后只 Draw 一次时，不会补发被跨过的 timer225 SONAR。暂停时有实际 Draw 则仍按源码处理基础时钟冷却。被动头部在 spawn>=7 尚未显示图片时仍需更新朝向。

源码 oracle：实际 Board::Draw 预警尾部和 BilaterusHead::DrawHead/DrawHeadHelper，5 份固定源码，两个编译器各 600 场、2,400/2,400 行、4,896 条指定绘制请求。Web 执行实际 ClassicGame.DrawFrame、WidgetManager、Board、Graphics。其他图像采用合成资源；不是完整原版绘制源码的执行，更不是实际像素验证。

## 3. 完整关卡长按策略与历史回归

新增 QA 长按策略（不是生产自动玩家）：复用已有决策，根据目标尝试长按及拖动，最长 32 活动 tick，购买武器上限提高到 12；达到 tick1000 后执行一次菜单暂停 8 帧和恢复；收币与买道具前释放长按。正常初始资源、正常经济与游戏机制，不注入钱/鱼/升级。短命失败关卡可能尚未覆盖这些动作。原诊断策略默认武器上限仍为 8，32 个历史诊断结果对象逐项完全一致。

长按矩阵和固定重放仍使用上一轮 Modal 模式的逐 tick 绘制投影，真实 Draw opt-in 模式在本轮仅有专项源码与实际宿主测试，尚未完成带实际 Draw 帧调度的整局矩阵。两种模式不能混称。

| 求值 | 投食 | 胜/总 | 重复投食 | 重复激光 |
|---|---|---:|---:|---:|
| RTL | legacy | 0/8 | 25 | 0 |
| RTL | above | 8/8 | 4667 | 287 |
| LTR | legacy | 5/8 | 4733 | 257 |
| LTR | above | 8/8 | 4814 | 313 |
| 总计 | | 21/32 | 14239 | 857 |

共 957882 次宿主 UpdateFrame，其中活动推进 957653、暂停帧 229。522539 次合成指针事件（119356 down、119356 up、283827 move）。成功立即投食 40093，重复投食 14239；立即激光请求 4585，重复激光请求 857，重复命中回调 436。26 场产生重复投食；21 场达到满级武器并产生重复激光及命中；26 场有暂停帧。21 个胜局均覆盖超级食肉鱼购买、捕食及珍宝产出。原 coverage 中 food/shots 只保留原策略即时成功计数，连续重复动作另由 held 字段记录。长按策略与上一轮单次点击策略不同，因此不能把 21/32 vs 19/32 视作修复提升。

固定事件重放从正常初始状态独立执行已记录的 778661 条压缩事件/帧推进指令，不重新执行策略决策。32/32 完全匹配（957882 帧、1579 个每600帧检查点）；比较完整报告、逐随机数调用的流式 SHA256、事件流式 SHA256、存档检查点、终局状态投影。终局不生成正常可继续存档。

## 4. 回归及仍存在的问题

新实际宿主测试 10/10；模型与 UI 所选回归 404/407；PopLib 所选回归 48/48。TypeScript 便携生产子集编译 0 错误。原有三个失败断言完整保留：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

没有新增失败；未宣称已解决历史断言。初次绘制宿主测试的两处失败来自 fixture 初始化商店解锁 SONAR 未清除；清除初始化事件后重新通过，不改变生产音效逻辑。

下一阶段：把记录的输入与明确 DrawFrame 调度一起保存/独立重放，运行新的实际绘制模式完整矩阵，并向原版连续 Board 执行、实际资源/绘制验证推进。完整原版环境不可用是当前阻塞；不要求用户本机安装或测试。

## 5. 复现入口

从 Git bundle 恢复两仓库后（源码归档用于 C++ oracle）：
- `python -S tools/qa/native-capture-portable-build.py --winfish <winfish> --poplib <poplib>`
- `python -S tools/qa/native-held-event-oracle.py --native-source <WinFish-master/source> --out <new-output-dir> --compiler g++`（亦可 clang++）
- `python -S tools/qa/native-host-draw-oracle.py --native-source <WinFish-master/source> --out <new-output-dir> --compiler g++`（亦可 clang++）
- `node tools/qa/native-held-level-matrix.mjs <new-output-dir>`（具体 CLI 以源码为准）
- `node tools/qa/native-held-level-replay.mjs <recorded-matrix-dir> <report.json>`
- `node --test tests/native-held-draw-tank4.test.mjs`

证据归档的报告包含编译器、范围、固定源哈希及实际输出；不包含编译产物或原版完整游戏资源。
