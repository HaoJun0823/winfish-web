# Native Board 独立连续运行验证 — 第一期（采集与固定输入工具）

## 结论

本轮未迁移新的鱼类机制、未修改任何 Web gameplay、未改变正式 v0.25.43 或之前的 `cfe076c` 实验运行逻辑。完成的是面向真实原版程序的诊断采集器、输入转换、实际 Web 固定输入重放和首差异比较器。完整原版 Windows Board 尚未构建/运行：当前环境无 MSVC、MSBuild、Wine 或 MinGW，且原版项目不含合法游戏资产。**真实 native Board 完整 trace 数为0**。下一步需要本机执行本包的 Windows 任务，而非继续堆叠局部 oracle。

原版来源是用户上传的 WinFish-master 逆向工程；不等同于已验证商业二进制。Web 父候选 `cfe076cf146a63b616e5181aa54ccd6fd21372bd`，PopLib `6e7778c5e81358bd04f0c2f0eb37d5b2de606cc4`。正式稳定版 `362c6a4` 及正式 PopLib `7caea61` 保持不变。

## 原版采集补丁

`tools/qa/native-board-trace/prepare-native-trace.py`：对25份关键原版源码建立 normalized SHA-256 校验并记录 raw SHA-256。精确锚点生成隔离工程，实际修改11份源文件并增加两个诊断头/包含文件。源码不符在创建输出目录前拒绝。生成后的 `original-engine-trace.patch` 在独立原版副本 `git apply --check`、实际应用及逐文件原始字节一致性验证通过。

- `MTRand.h/.cpp`：只读 TraceCursor / TraceHash (FNV-1a, 624个32位 words 的小端字节顺序)；真实 `NextNoAssert` 返回原值前记录 stream、before/after cursor、raw、当前 owner。本地 native 指针映射区分 app mSeed、全局 Rand()、other。Common.cpp 暴露只读/初始化时使用的全局生成器引用，不重写 RNG 算法。非游戏主线程随机调用计数，若出现则比较报告标为不充分。
- `WinFishApp.cpp`：普通 Adventure fresh StartGame opt-in；`CreateBoard` 在实际 RemoveBoard 之后、`new Board(this)` 之前设置指定双种子。按 constructed/initialized/started/ready 记录初始化阶段。校验 Tank4-3 或4-4、精确三只宠物、普通非已通关、无作弊、无 Relax、非屏保；不改用户 profile。拒绝 LoadBoardGame/错误档案。一个进程一次采集。关闭/移除 Board 时结束采集。
- `WidgetManager::UpdateFrame` 原函数前/后钩子，实际 native MouseDown/MouseUp 重放，原 WidgetContainer::UpdateAll 调用 Update() 前的 OwnerScope 记录真实对象调用（绝对 manager/widget tick 与指针身份仅本地诊断）。记录实际 WidgetManager::MouseDown 逻辑坐标、命中对象和局部坐标；未脚本化点击标为无效证据。没有替换真实 Board::Update 或其调度。
- Board::AddGameObject / RemoveGameObjectFromLists / SortGameObjects、Board/Fish/Breeder/FishTypePet::MouseDown、Board::DropFood、Breeder::OnFoodAte、Food::Remove 均有只读采集。DropFood 记录请求坐标、延迟、类型，actual before/after-action snapshot 观察是否创建食物。保留原版实际钱款和失败/返回路径，不把 Web 返回值当输入。
- ready/frame/before-action/after-action snapshot：Board 钱、食物等级/数量、投食延迟、入侵计时、暂停及 slots；母鱼、古比鱼、四种宠物中的实际三只、Food、Bubble 的已映射位置/速度/运动计时/动画/饥饿/出生/币计数等；死鱼/金币/alien/Oscar/Ultra 数量。指针 ID 与完整 widgetOrder 保存但不直接跨平台比较。非有限浮点值输出 null，不替换成0。未从源代码补写 native Fish::Init 未赋值的正向 mVX。
- 通过 `WINFISH_TRACE_INPUT`/`WINFISH_TRACE_OUT` 环境变量启动。不提供数据时不主动改变游戏行为；启用后按实际 native active tick 执行固定操作，最多1200，暂停/clock mismatch/Board removed 产生终止原因。采集结束不强制关闭进程或更改游戏暂停状态。

## 输入与 Web 重放

`early-native-replay-inputs.json` 是上轮真实 driver 日志，118个外部调用均为 dropFood(x,y)，无其他操作。`make-cases.py` 转换为12个 case 的 `.txt` 原版输入和 `.json` 同源比较计划，坐标按 trunc 转为640×480 logical pixel 整数，严格保持调用顺序和 tick。只包含配置/双种子/点击序列，不包含 Web 结果或状态；计划最长1200 active tick，若 Web 提前失败，其之后无新增输入，不强制原版同一帧失败。

`replay-web.mjs` 实际运行 `Tank1Model` + `makeNativeGuppyRandom`，12场景×2种参数顺序×2种输入方式=48次重放。没有使用上一轮 Web 状态作为当前运行输入。API 调用 `dropFood`，GUI 调用 `pointerDown`+`pointerUp`，均使用相同固定点击。RTL/API 的12组逐场复现先前日志的 tick、首餐、首出生、母鱼死亡及全部投食返回值。配对 API vs GUI 的24个组合比较：19,764/19,764状态边界记录、19,554/19,554随机调用分组匹配（含启动、每帧与输入组）。全部24组 `matched-scoped`。因此这批开局的 Web 直接投食和 Web GUI 投食路径不会改变这些映射状态/随机流。**不等于原版真实 WidgetManager 路由已一致。**

固定 RTL-derived 点击序列在 LTR 下的12个 Web 轨迹都与 RTL 出现差异。示例 t43-s17-legacy 在 ready tick0 母鱼整数 x 已是 RTL474/LTR475。这不是 MSVC 真实表达式顺序的证据，不能据此选择原版模式。举例 seed101 LTR 上方策略使用固定 RTL 坐标在474 tick 死亡；不应将固定输入的失败同历史自适应 LTR driver 胜负混淆。

## 比较器和验证

`compare-traces.py` 默认 native-web 比较，要求左侧 source=native，右侧 source=web；Web-vs-Web 显式 `--kind web-web`。不接受 fixture 冒充 native。验证 meta/计划/seq 连续/end/实际帧/输入顺序/主线程 RNG，独立按 MT 种子生成两条序列，对每个 raw 值和每个 cursor/hash checkpoint 自审计。按启动/active step/输入序号匹配，比较公共前缀与终止覆盖，不要求提前自然暂停的一方继续执行以后点击。浮点绝对容差1e-9；整数比较精确。状态字段/随机调用顺序/各域首差异分开报告，保留相关 native 输入/生命周期上下文。未映射的对象、other RNG、绝对时钟和本地指针不声称相等。RNG 自审计是检测缺失/错误的证据校验，不是独立认证日志来源。

- GCC/Clang 各使用真实 patched 和 unpatched MTRand.cpp（固定32位 Windows ABI 适配，非 MSVC），3,000次原始随机输出完全相同，跨越624-word边界，记录 raw/stream/cursor/hash。portable fixture 配置非法样本拒绝4/4、跨线程 draw 检出，所有输出标为 fixture。
- GCC/Clang 对准确的 `NativeBoardReplay.inc` 在显式 mock Board/WidgetManager 声明下结构编译并运行3步/2点击的 hook plumbing test，通过；**mock 不包含真实 Board 逻辑，不能替代 MSVC 原版工程编译**。
- 10个比较器负例通过（截断、序列缺口、点击篡改、draw篡改、hash篡改、非有限 JSON、单一状态差异、跨线程、Web 被当成 native、fixture 被当成 native）。没有把人工篡改的测试文件作为原版结果。
- 已重跑原候选90项模型/调度测试：87通过，3项历史断言失败未修改；PopLib 6/6通过。完整前端依赖仍缺失，PopLib headless strict 编译通过，WinFish 模型构建仍有10条旧 UI transitive diagnostics，无 gameplay 诊断。没有重跑176场全关卡矩阵，因为本轮 production gameplay 未改；上轮矩阵仍是历史证据。

## 已知阻塞、范围及决策

原版 WinFish.sln 必须在 Windows 和正确的 MSVC/合法资源下构建，当前工具没有这些条件；native hook 只通过源码 pin、补丁应用、便携 MTRand/core 与 mock adapter 验证，**未经过真实 MSVC 编译/链接/运行**。真实编译可能有工具集/头文件/工程兼容问题。Windows profile 的 exact selection 需要本机准备隔离测试档案；本补丁不接管真实用户档案，也不阻止原版正常保存。运行时只截获 GUI 输入、设置实验双种子和采集；未完整控制 wall-clock、渲染/后台线程、所有 native RNG 调用的语义站点、完整生命周期或所有对象状态。固定输入先覆盖开局前1200 active tick，不是全关卡。原版未初始化字段和实际 compiler evaluation order 仍须本机核对。源工程打包未包含资源、exe 及原始档案中的两个预编译 ImageLib DLL；如需使用，只能从本机合法已有源码/资源恢复。PowerShell 启动脚本在此 Linux 环境未执行。

本轮仅提交 QA 工具分支，不更新发布版本，不合并稳定版，不推送远程。下一步必须收集真实原版 Board trace；如果本机编译失败，先获取失败日志与最小兼容修复，不再用 Web 模拟代替原版。优先运行 4-3 seed17/101/2026 × legacy/above，再扩到4-4。完整本机任务见 `LOCAL-AI-TASK.zh-CN.md`。
