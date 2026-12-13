# Tank 4：Coin 生命周期与 Board 经济结算实验候选

## 1. 范围与基线

从 `3431a97`（Ultra 实验候选）继续。新增 `native-mt-tank4-coin-experiment`，通过 `makeNativeCoinRandom(seed, globalSeed, order)` 显式启用，继承此前 Ultra 模式。正式稳定版 v0.25.43 和旧实验模式均保持原行为，不合并、不发布、不远程推送；PopLib 无改动。不要求本机验证。

适用范围仍为普通 Adventure 4-3/4-4 与既有 Prego、Blip、Amp、Gash 宠物组合。新 Coin 内核针对七种普通货币：silver、gold、star、diamond、penta-diamond、gekko-pearl（原版 COIN_PEARL）、treasure。不是整个 Coin.cpp 所有分支迁移。

## 2. 真实源码差异和接入

- 原版 `Coin::Coin(int,int,int,...)` 以整数坐标构造 Widget，同时保存 double 连续坐标。新模式所有受支持的货币通过实际 Board 工厂构造，初始参数截断，保留 `nativeMotion` 中整数 ix/iy、原版动画计时、上浮状态和拾取原点。
- `Widget::Contains` 使用半开 72×72 整数矩形；新模式 hit 以整数输入、整数 Widget 坐标判断。绘制使用 displayX/displayY；原有模式保持相同绘制取整。
- 普通货币原版每更新下落 1.5 像素，到 y>370 才限制 y=370 并增加底部计数。普通非新手、非 Relax、无 Seymour 的等待阈值为20，随后消失计时5。达到恰好370时不提前开始累计。Penta 钻石上浮使用原版分段速度，在 y<120 的转换帧只切换状态不继续移动。原版80帧动画计时循环、10帧图集映射独立保存。
- `Coin::MouseDown` 标记 collected、隐藏鼠标命中并记录拾取整数原点；不会立即清除淡出。`Coin::Update` 才取消被拾取货币的淡出。向 (550,30) 飞行采用原版分支表达式；入账在更新连续位置之后检查上一次 Widget 的 mY<40，随后移除、ReceiveMoney，不再 Move。
- `Coin::GetValue` 普通货币值为15、35、40、200、200、500、2000。此前数值已正确，本轮以源码验证。`Board::Buy` 允许使用在途货币；此前 Web 的扣款算术已相近，本轮保留，而不是强制余额非负。`Board::Unk07` 的现金上限9999999与累计已入账收益分开。`nativeCoinEarned` 记录受支持的 Coin 实际到达入账金额，不是完整原版 m0x460 或最终得分。达到余额上限也不减少累计入账金额。
- `Board::HandleBuyEgg` 最终完成蛋时调用 Unk04，原版普通冒险和挑战模式均结算在途货币；旧 Web 普通冒险缺少此步。新模式在胜利时补上 Unk04 对应的 pendingMoney 结算。全灭已有的结算路径继续保留。该终止结算不增加 Coin::ReceiveMoney 收益计数；终止态不再执行 Coin Update，不能重复入账。终止态保留对象列表，与此前游戏结束的模型映射一致。
- `Board::PlaySample` 对钻石、珍珠、珍宝拾取声和余额不足提示声分别使用3 tick 冷却。新模式增加 nativeCoinSoundAt；普通金币的 points 冷却与 Board seed 选择仍使用已有 nativeRuntime。只有真正调用对应购买/拾取路径时更新相关冷却；固定声效本身不额外抽 RNG。未迁移整个游戏所有 Board::PlaySample 调用。
- 存档增加可选的 Coin nativeMotion 和 Board 经济计数/冷却字段，仅新算法标识要求相应字段。校验动画计数、Widget 坐标、拾取状态与原点、计时及收益。旧快照仍按原标识恢复。

## 3. 原版专项对照

`tools/qa/native-coin-oracle.py` 锁定9份原版文件的 normalized SHA-256，编译实际 Coin 构造、Update、MouseDown、Remove、IsShell、GetValue、ReceiveMoney，Board Buy、Unk10、Unk04、Unk07、PlayPointsSound、CanPlaySound、PlaySample，Widget Move、Contains 及 GameObject UpdateCounters。参考 C++ 只使用固定测试场景，Windows/声音实例/对象容器等由明确的最小测试外壳映射。实际 Web 调用 Tank1Model.createBoardCoin、collectPointerCoin、buy、tickBoardCoin、checkNativeBoardGameOver 和 Coin.hit；非战斗路径，暂停由实际 Board 更新门控的对应条件驱动。拾取前不读原版未赋值的拾取原点，记录为无效占位0。

每种编译器 GCC 与 Clang 各804场景，120,596/120,596 条状态记录匹配，213次原始随机数、502次接受点击、394次到达入账与804次终止结算检查。对照覆盖构造、移动、过期、淡出拾取、重复点击、精确边界、暂停、购买、余额上限、累计入账和音效调用，最大浮点绝对误差0。单币场景测试并非完整 Board；没有将 Web 连续状态作为参考输入。

新增 `tests/native-coin-tank4.test.mjs` 10/10；包括实际多币同 tick 拾取和独立冷却、在途负余额和资金上限、最后一块蛋结算、实际 Ultra→treasure 生成与 live widget 调度、存档恢复和拒绝损坏数据、旧模式隔离。已选历史及新增模型测试117/120，三个既有失败断言未更改，没有新增失败；PopLib 6/6。实际模型编译/执行，仍有10条既有传递 UI 编译诊断，无 gameplay 编译诊断；完整 PixiJS 客户端构建及浏览器绘制验证未执行。

## 4. 固定输入与关卡回归

固定开局48次实际 Web 重放，与上一轮 Ultra 的314,620条记录逐项一致（仅排除两个显式 experiment 元数据标签）。仅为映射范围内的 Web-to-Web 对照，不是原版 Board 验证；开局 trace 记录并未覆盖所有新货币字段。

完整矩阵实际执行64场：上一轮 Ultra RTL/LTR 各16场，32/32完整结果对象含 traceHash 与历史证据一致。新 Coin RTL/LTR 各16场，32/32胜负、结束 tick 均与对应 Ultra 模式一致。16场 above 胜局均有 Ultra 购买、捕食、珍宝拾取覆盖；16场 legacy 失败局没有解决此前母鱼阶段的问题。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43（历史稳定数据） | 7/8 | 8/8 | 15/16 |
| 复核 Ultra RTL | 0/8 | 8/8 | 8/16 |
| 复核 Ultra LTR | 0/8 | 8/8 | 8/16 |
| 新 Coin RTL | 0/8 | 8/8 | 8/16 |
| 新 Coin LTR | 0/8 | 8/8 | 8/16 |

16场胜局最终余额增加105..2410游戏币，合计9360；全部32场结束状态除 money 外字段一致。唯一额外覆盖变化：Coin LTR 4-3 seed17 的 coins 从3788到3789，其他 coverage 一致。余额差与此次经济及终止结算修改相符，但矩阵没有单独记录最终 pendingMoney，不能把每场全部差额都独立归因给某一个修改。traceHash 因模式标识及新快照字段改变，不声称所有运行时轨迹相同。自动玩家及测试标准未修改。

## 5. 尚未完成的边界

- `Coin::MouseDown` 战斗分支：原版在绝对坐标与导弹/敌人重叠时，会将 Coin 局部坐标 x/y 转发给 `Board::MouseDown`。当前 Web 保留原先的战斗拾取处理；本轮原版 oracle 明确不执行此分支。应结合真实战斗 Board 调度与输入路径独立验证，而不是把疑似源码问题直接改成常规绝对坐标转发。
- Niko 专用珍珠、Larva、炸弹及其鱼类碰撞、Bonus/VT 壳类、宠物收集、Nimbus 反弹、Relax/Seymour 和新手完整调度不属于本轮原版专项覆盖；未宣称整个 Coin.cpp 完成。Seymour/firstLevel 参数仅为内核留出的边界，实际新模式仍限既有四种宠物与 Tank4-3/4-4。
- 原版未初始化的正向 mVX 和 Shot mShotType 仍采用之前明确记录的零存储实验假设。本轮没有新的原版原生运行轨迹，完整 Board 连续运行验收数仍为0。
- 原版 mShouldSave、原始二进制存档、完整得分及所有经济对象/音效共享计时尚未完整迁移。下一重点是 Board 战斗入侵调度、输入重叠和 Coin::MouseDown 战斗转发，先建立源码驱动的逐 tick 专项对照，仍不改自动玩家或要求本机运行。

## 6. 复现

- `python -S tools/qa/native-coin-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang 同理）
- `node --test tests/native-coin-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --coins-only`；父模式复核 `--ultras-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --coin`
- `python -S tools/qa/native-coin-replay-check.py --old <上一轮 fixed-ultra> --new <本轮 fixed-coin> --out compare.json`

证据包含最终提取的 C++、所有场景与原始记录、对照报告、64场矩阵、48次重放、源码哈希、编译和测试日志。独立复现旧轨迹比较需要上一轮 Ultra evidence.zip 的 fixed-ultra。临时原版编译产物不作为发行物。
