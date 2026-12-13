# Food 运动重放覆盖门禁补充

新版 `inspect-food-trace.py` 记录已附着Food实际Widget投递及其配对状态，
并校验实际开放帧/输入事务边界。`compare-food-motion.py` 在报告中区分
`firstCoverageGap` 和 `firstDifference`。即使局部运动全部匹配，只要
仍有未配对投递，完整运动验收也不能通过。对应Food世代在缺口后的连续重放
会跳过；末帧缺口也会报告incomplete。回传原始JSONL及全部报告，勿删除
无状态观察的投递事件，勿手工改step以使比较器通过。可能的原版早退需要
结合实际源码和真实运行判断，不以日志缺口断言生产缺陷。

---

# Food v2 观测重放补充（本轮）

取得真实原版 `.native.jsonl` 后，先执行现有 `inspect-food-trace.py`，
再使用已构建的对应 Web 候选执行：

```powershell
python .\tools\compare-food-motion.py --plan .\cases\fm43-s2026-legacy-stable.json --trace .\native-results\fm43-s2026-legacy-stable.native.jsonl --web C:\QA\WinFish-Web --out .\native-results\fm43-s2026-legacy-stable.motion
python .\tools\compare-food-update-order.py --plan .\cases\fm43-s2026-legacy-stable.json --left .\native-results\fm43-s2026-legacy-stable.native.jsonl --right .\web-traces\fm43-s2026-legacy-stable-rtl-physical.jsonl --out .\native-results\fm43-s2026-legacy-stable.order-rtl.json
```

对LTR也执行相同顺序比较。motion工具需要候选源码包中编译后的Web
项目（含PopLib）；采集包自身不提供完整构建。保留原始trace、report.json
和observations.json。单次重放与连续重放分开，完整v2、固定且可表示的
mode及状态才有资格；different/incomplete是有效差异或证据不足，不自动
修改原版或Web数据。顺序对照只比较初始单母鱼及Food回调角色，不等同于
整个原版Board顺序。--fixture只用于明确手写夹具，绝不可用于真正原版。

---

# 本轮新增：201 tick 首餐专项（优先）

与下文原有1200 tick计划并行保留。新 `fm43-s...` 计划来自上一轮实际
历史Web/当前Web冻结输入，不是新的自动玩家，也不将LCG数值等同于原版MT。
先运行源码门禁：

```powershell
python .\tools\prepare-native-trace.py --source C:\QA\WinFish-master --check-only
python .\tools\prepare-native-trace.py --source C:\QA\WinFish-master --out C:\QA\WinFish-food-trace
```

第一条命令只有25/25精确匹配才退出0；不匹配不要跳过pin或随意改源码。
第二条命令必须输出到新目录。用隔离测试profile及合法原版资源，按照下文
Debug|Win32构建要求真实构建，记录命令、日志、exe哈希及补丁manifest。
本轮提供的采集工具尚未在真实MSVC/完整原版源码环境编译，实际错误请如实回传。

优先运行 `fm43-s2026-legacy-stable`、`fm43-s2026-above-stable` 各两次。
再运行 `fm43-s2026-legacy-current`、`fm43-s2026-above-current`，
其余种子17/101/65537依照 `cases/manifest.json`。全部是普通4-3、
Prego(3)/Blip(13)/Amp(16)，固定201 active tick，输入由原生WidgetManager
接收。不要手动改变任何Board、Food或RNG状态。

```powershell
.\tools\Start-NativeTrace.ps1 -Exe C:\QA\WinFish.exe -GameDir C:\QA\WinFishTest -Case fm43-s2026-legacy-stable
python .\tools\inspect-food-trace.py --plan .\cases\fm43-s2026-legacy-stable.json --trace .\native-results\fm43-s2026-legacy-stable.native.jsonl --out .\native-results\fm43-s2026-legacy-stable.food.json
python .\tools\compare-traces.py --plan .\cases\fm43-s2026-legacy-stable.json --left .\native-results\fm43-s2026-legacy-stable.native.jsonl --right .\web-traces\fm43-s2026-legacy-stable-rtl-physical.jsonl --out .\native-results\fm43-s2026-legacy-stable.vs-rtl.json
```

另与ltr-physical.jsonl比较。真实原版Draw频率未知；Web物理输入路径
每3 Update Draw一次，使用合成资源。普通Food专项审计要求实际观察到
完整生命周期/模式读取，不满足时记为证据不完整，不伪造初始化值。

本次v2 hook观察构造后的已赋值字段，并在原Update三处m0x18c判断、
Board食物数量判断的已有求值位置记录传入值。**没有额外读取构造时未知的
m0x18c，也不能用观测值证明它在未插桩或不同编译的原程序中相同。**
保留任意实际32位值，不得强制0/1/2。v2审计检查短路求值顺序，报告同次Update不一致值；v1仅可检查部分读取。Web研究接口可显式重放固定的32位整数，但不能自动选定初值或模拟未定义行为。重复运行放入
独立OutDir，回传原始jsonl、status、food报告、vs-rtl/ltr、构建日志和
源文件manifest。比较结果different是有效分歧证据，不是要求修到全匹配。

---

# 本机 AI 任务：真实 WinFish Board 独立连续运行采集

## 任务目的

本次只做 Windows 原生工程构建和真实运行采集。不要重复过去已经通过的 Breeder/Food/Pet/Guppy 隔离 C++ oracle，不要修改 Web 模型参数或投食策略，也不要根据 Web 预测去修补 native 输出。参考对象是用户提供的 **WinFish-master 逆向工程源码编译出的程序**，不是声称原商业二进制与逆向源码完全相同。

本地验证包目录：

- `native-source/`：已经应用诊断钩子的原版源代码（无游戏资产/可执行文件）；`native-trace-source-manifest.json` 在该目录内。
- `tools/prepare-native-trace.py`、两个模板及 `original-engine-trace.patch`：从原始源码再生成同一份隔离工程。25份关键源文件锁定 SHA-256；源代码不一致即拒绝。
- `cases/`：12个固定输入计划，每个 `.txt` 给原版程序读取，`.json` 给比较器读取。只包含相同初始双种子、级别、宠物和外部整数点击时间/位置。
- `web-traces/`：已经实际执行的48份 Web trace。每个 case 两种求值顺序及两种输入路径；与原版比较时优先使用 `*-gui.jsonl`。
- `tools/compare-traces.py`：原版 vs Web 的首个差异分析与 RNG 自审计。
- `verification/`：本轮便携采集器测试和 Web 对照结果；所有 fixture 都不是原版 Board 运行结果。

## 1. 环境与安全

请在用户授权的本机开发工作区操作。使用原版源码的独立副本以及**测试档案/隔离用户数据**。游戏本身会正常保存档案，不能把本补丁理解成“禁止保存”；备份真实用户资料并避免使用其日常存档。游戏资源仅来自用户合法持有的本机游戏。不要下载或分发第三方游戏资产。需要 32 位 BASS 1.8 及原版 data、properties、fishsongs 等资源时，沿用本机已有配置。预制 source-only 工程不包含原始源档案中两个 ImageLib 预编译 DLL（如本机构建确需它们，可从用户自己的原始档案恢复）。不要下载不明 DLL。

检查 Visual Studio / MSBuild / MSVC 可用性。该上传版本实际 `.vcxproj` 使用 v143，原 README 描述 v142；以真实工程配置为准。先尝试 `Debug|Win32`（.sln 对 Release|Win32 的映射存在异常，不应只凭配置名推断优化级别）。

可用 Developer PowerShell 示例（实际路径自行发现）：

```powershell
msbuild .\WinFish.sln /m /p:Configuration=Debug /p:Platform=Win32 /bl:native-build.binlog /fl /flp:logfile=native-build.log
```

如果已有可构建的原版工作区，可先备份后在新副本中使用生成器；它只复制源代码/项目/说明，不复制存档、游戏资产和构建产物：

```powershell
python .\tools\prepare-native-trace.py --source C:\QA\WinFish-master --out C:\QA\WinFish-native-trace
```

如果编译失败，保存完整日志、实际命令和准确错误。允许最小化的**构建兼容性**修复（路径/工具集等），每项单独记录补丁；不要更改运动、RNG、碰撞、Board 调度、经济或音效逻辑。若采集钩子本身有 MSVC 编译问题，记录并提供实际修复 diff，不要假装已运行。

## 2. 原版运行准备

每个 case 从新的原版进程和新建关卡开始，不要继续旧的游戏存档。准备普通 Adventure Tank 4-3 或4-4，非 Bonus、非已通关、无作弊、无 Relax，选择恰好三只宠物：

- Tank4-3：Prego(3)、Blip(13)、Amp(16)；
- Tank4-4：Prego(3)、Blip(13)、Gash(17)。

确保 `UserProfile::m0x5a` 实际选中数组匹配这三个 pet ID，正常已解锁。可以在隔离测试档案中准备对应进度（若使用本地 debugger/fixture 准备**关卡开始前**的 profile level/selected/unlocked 字段，完整记录所做配置）。不要修改初始或后续 Board、母鱼、食物、宠物状态。补丁只在 `StartGame→CreateBoard` 的指定 profile 条件满足时设置两条随机流种子；在原版 `new Board(this)` 之前 seed，再正常 `InitLevel`/`StartGame`。如果从已有 save 进入 LoadBoardGame，它不会采集。出现 profile mismatch 时请检查 `.status.txt`，而不是取消门禁。

使用工具启动（示例需替换实际 exe/资源目录；路径请使用 ASCII）：

```powershell
.\tools\Start-NativeTrace.ps1 -Exe C:\QA\WinFish.exe -GameDir C:\QA\WinFishTest -Case t43-s17-legacy
```

或在启动该原生程序的父进程中设置环境变量 `WINFISH_TRACE_INPUT` 为指定 `.txt` 的绝对路径，`WINFISH_TRACE_OUT` 为新的输出 `.jsonl` 绝对路径。程序在进入匹配关卡后自动采集；实际 `WidgetManager::UpdateFrame` 前按固定帧号执行 `MouseDown/MouseUp`，不调用或强制 Web 的 `dropFood` 结果。不手动点击、拖动或按住鼠标，不暂停、不接受救援或推进下一关；观察文件末尾 `type:end`。输入重放最长1200个 active tick；如果原版先自然暂停，记录原样。补丁停止采集而不是主动退出程序，采集结束后可以正常关闭测试程序。不要把没有 `end` 的截断文件当成完整结果。

先完成最关键的六组 4-3（seed17/101/2026 × legacy/above），优先 `t43-s17-legacy` 与 `t43-s17-above`，再执行 4-4 六组。时间有限时，交付已完成的真实记录和明确的未完成列表。建议至少将 `t43-s17-legacy`、`t43-s17-above` 使用同一 exe 再运行一次，放入独立目录，检测真实原生未显式初始化字段是否影响重复性。原版 `Fish::Init` 某一正向初始速度分支未显式写入 mVX；**不要人为初始化它以让数据匹配**，保留原生观察。

## 3. 比较与结果

每个原版结果分别对比两种固定输入的 Web GUI 轨迹，例如：

```powershell
python .\tools\compare-traces.py --plan .\cases\t43-s17-legacy.json --left .\native-results\t43-s17-legacy.native.jsonl --right .\web-traces\t43-s17-legacy-rtl-gui.jsonl --out .\native-results\t43-s17-legacy.vs-rtl.json
python .\tools\compare-traces.py --plan .\cases\t43-s17-legacy.json --left .\native-results\t43-s17-legacy.native.jsonl --right .\web-traces\t43-s17-legacy-ltr-gui.jsonl --out .\native-results\t43-s17-legacy.vs-ltr.json
```

`different` 是正常发现，不代表比较器失败；`invalid-or-incomplete` 或拒绝表示证据缺失/输入或 RNG 自审计失败。两个 Web 轨迹均采用同一固定点击序列（由上轮 RTL driver 产生），并非在 LTR 重新运行自适应玩家；不要用哪一个赢得多来推断 MSVC 求值顺序。`probeOrder` 是简单双参数表达式的原生探针，不证明所有表达式同序。完整 trace 保留 native owner pointer ID、实际 WidgetManager 时钟及调用顺序；这些本地 ID 不作为跨平台相等字段。

**不要重跑局部 oracle 来替代 native trace。** 如果无法启动完整原版，请将状态写为 blocked，交付真实失败证据，不要制作伪造 trace。便携 fixture 的 source 标识为 fixture，不能作为 native。

## 4. 回传文件（ZIP）

请打包以下资料：
- 实际 MSVC/VS/MSBuild 版本、架构/配置、构建命令与完整构建日志；
- 原版源代码输入哈希、采集补丁后的 `native-trace-source-manifest.json`，任何额外兼容修复 diff，编译得到的 exe SHA-256（不需要回传游戏资产或 exe 本体）；
- 每个完成 case 的原始 `.native.jsonl` 与 `.status.txt`、对应 `.txt` 输入，以及 vs-rtl/vs-ltr 比较 JSON；
- 实际使用的测试 profile 起始关卡、所选宠物、无作弊等条件；只需必要配置，不要上传真实用户档案；
- `native-board-run-report.zh-CN.md`：逐 case 说明是否真实构建/运行、首个差异、原版首餐/首出生/死亡（从实际 trace 观察）、重复运行是否稳定、失败/未完成原因。

如果单个归档超过100MB，分成多个小于100MB的文件。回传报告和原始 trace，不要只回传“全通过”摘要。当前目标是获得真实原版 Board 证据，不是要求所有对照都匹配。
