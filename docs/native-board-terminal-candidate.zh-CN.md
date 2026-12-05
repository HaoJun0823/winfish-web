# Tank 4：原版 Board 终止结算边界实验候选

## 1. 本机测试不再是开发前置条件

收到 `WinFish-Native-Board-Replay-Local-QA-verification-004.zip`。根据返回报告和构建日志，v143（MSVC 14.44.35207）Debug|Win32 编译、链接成功，原版程序据报告能够进入标题界面。最终 MSBuild 退出码仍为 1，剩余日志错误为 MSB3073（PostBuildEvent 资源复制），不能写成整个构建命令成功。返回的 27 份源文件哈希与此前交付包逐项匹配；EXE 未回传，其 SHA-256 仅为本机报告值。没有任何真实 native Board JSONL，完整原版运行对照仍未执行。

记录已验证的环境修复：EditWidget.cpp 两个 Latin-1 字面量改写为等价 ASCII 转义；WinFish.vcxproj 的 VCToolsVersion 固定版本修正到已安装的 14.44.35207；产物识别使用 Insaniquarium.exe。以上是本机报告中的兼容性修复，本轮不修改原版源码或工程文件。

后续开发依靠可移植 C++ 原版函数专项对照和实际 Web 模型回归。不再要求用户安装工具、调整权限、人工游玩到指定关卡或执行本机任务。完整原版运行验收保持待验证，不将缺失的原版轨迹替换为 Web 或测试桩。

## 2. 源码证据与修正范围

原版 WinFishApp::CreateBoard 将 Board BringToBack；WidgetManager::UpdateFrame 调用 WidgetContainer::UpdateAll，原版 Board::Update 在对象更新前执行 HasAnyFish 检查。普通 Tank 4 的全灭路径调用 PauseGame(true)、Unk04 和 GAME OVER dialog。HasAnyFish 检查七类活鱼列表，不包括宠物、死鱼。Unk04 通过 Unk10 将已点取但尚未入账的金币、珍珠、Larva 价值结算并把钱限制在 0..9999999。Breeder::RemoveFromGame 从实际列表移除对象，Food/Fish/FishTypePet/DeadFish/Coin 的 Update 检查 Board pause。

此前 Web tick 在整个对象更新完成后立即判定全灭。本轮仅对最新 native guppy 实验模式，将对应检查移动到 Board 阶段、对象调度之前，结算 mapped pendingMoney 并暂停。最后一条鱼死去的帧仍允许该帧之后的宠物更新；下一帧如果仍没有活鱼，则不能通过下一帧 Prego 出生绕过全灭判断。正常模型和较早实验模式保持原状。没有调节摄食策略、母鱼运动或随机数参数。

尚不声称完整 Board 调度一致：原版游戏 UI、对话框、存档清除、全部 Coin/Larva 变体以及完整对象更新顺序并未原生实跑。Web 使用自身等待状态和事件映射；pendingMoney 是已有 Web 表示。实验模式的旧快照结构不变，但恢复到新实验代码后的终止边界行为会更新。稳定版 v0.25.43 不变。

## 3. 专项验证

- `tools/qa/native-board-terminal-oracle.py`：锁定真实 Board.cpp 哈希，原样提取 HasAnyFish、Unk04、Unk10、PauseGame、IsFirstLevel 与 Board::Update 中对应全灭分支，使用最小对象/应用外壳。GCC 和 Clang 各 12,288 组，覆盖两关、128 种七类活鱼存在组合、6 种初始金额、8 种待入账对象组合。
- `tools/qa/native-board-terminal-web.mjs`：调用真实 Tank1Model 的新方法；每个编译器 12,288/12,288 个 mapped paused/money/gameover 字段组一致。不是完整原版 Board 的连续运行。
- `tests/native-board-terminal.test.mjs`：5/5，通过死亡和暂停的帧区分、同帧及下一帧 Prego 出生边界、在途金币及上下界结算、死亡后的临时存档恢复、旧模式隔离。
- 历史选定模型测试：92/95（新增五项通过；三个历史失败断言保持）。PopLib 6/6。当前缺少完整前端依赖；模型实际编译运行，仍有 10 条既有传递 UI 编译诊断，没有 gameplay 编译诊断。不是完整前端构建。

## 4. 固定输入和关卡回归

48 次实际 Web 固定输入重放。新旧轨迹从初始记录到旧终止边界逐条相等（仅原本最后一帧的 paused 由 1 改成 0，28 次额外终止帧）。全部首次摄食、首次出生、母鱼死亡帧和投食记录不变。其余 20 次无终止帧差异。24 对 API/GUI 比较：19,778/19,778 个状态边界与 19,568/19,568 个随机数分组匹配。仅为 Web-to-Web 对照。

RTL legacy 两关 seed17/101/2026：母鱼死亡仍在 435/840/503，暂停从同一帧延至 436/841/504。Above RTL 六个固定前缀仍运行到 1200，不表示通关。

完整 Web 自动玩家回归重新运行最新 RTL/LTR 两种模式，共 32 场：32/32 胜负不变。16 场 above 胜局结果对象（含轨迹哈希）完全相等，16 场 legacy 失败局终止推后一帧。LTR 4-3 seed2026 的最后一帧间隔多收集一次金币，覆盖统计 coins 4→5，最终钱款 150→350；这是本次终止边界变化下的实际 Web 行为观察，未与真实原版轨迹比较。其余失败局仅 iterations、ticks 增加 1。未重跑其他九种模式的完整矩阵。

| 模式 | legacy | above | 合计 |
| --- | ---: | ---: | ---: |
| v0.25.43（历史稳定基线） | 7/8 | 8/8 | 15/16 |
| 上轮 guppy RTL | 0/8 | 8/8 | 8/16 |
| 本轮 guppy RTL | 0/8 | 8/8 | 8/16 |
| 上轮 guppy LTR | 0/8 | 8/8 | 8/16 |
| 本轮 guppy LTR | 0/8 | 8/8 | 8/16 |

终止顺序修正不能解决旧投食策略退化。没有修改测试标准，没有据此宣布原版一致。稳定版不更新，实验候选不合并，不远程推送。

## 5. 后续顺序

继续独立核对未迁移的真实原版对象机制。对当前可重现的早期摄食差异保持开放，不将全部 legacy 失败归因于任何未经原版连续轨迹验证的机制。下一阶段可推进 Oscar/Ultra 与 Board 经济、捕食及出生移除关系的可移植源码对照，同时保留既有固定输入与关卡回归。完整原版连续验收仍是单独证据缺口，但不再要求本机完成。
