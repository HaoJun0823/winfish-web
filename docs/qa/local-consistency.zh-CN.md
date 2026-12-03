# WinFish Web 本机一致性测试工具包（v0.25.43）

## 适用范围

本工具包供维护者或本机 AI 执行固定测试。基准推荐 WinFish v0.25.42
`48894ad444ee63fdfba9d548d929dbc4742c1090`，PopLib v0.6.2
`7caea613bad54483b212e101df6923251771d078`。
项目已经发布，本工具用于持续维护，不是首次发布门槛。

四层验证互不替代：

- L1：两个 Web checkout 各自的完整 Node 单元测试与资源累计审计。
- L2：同一份冻结驱动、同一原版资源 ZIP、同样场景/种子/策略，对照两个 Web 运行时。
- L3：从用户本机提供的参考 C++ 源码提取真实函数体，编译后逐输入比较 Web 实现。
- L4：真实浏览器、手机、安装包和原版程序。完整 native runtime trace 采集器尚未实现；
  本包仅包含有限浏览器冒烟驱动、严格规范化轨迹比较器和原版采集接入说明。

本包不包含原版商业游戏资源、字体、原版可执行程序或原版源码。
仅对自己合法持有且信任的源码/资源运行。不要上传原游戏 ZIP 或真实玩家档案。
两个 checkout 使用隔离目录，所有测试报告放在仓库之外。

## 1. Windows 准备（PowerShell）

推荐 Node.js 22、Python 3.10+、Git。L3 另需 Visual Studio 2022 C++ 工具
（Developer PowerShell/Command Prompt 中的 `cl`），或者 g++/clang++。
L4 可选 Python Playwright 和本机 Chrome/Edge/Chromium。

先将旧版和待测版完整 Git 仓库解压到不同目录。例如：

```
D:\winfish-qa\
  kit\                     本工具包解压目录
  before\winfish-web\       v0.25.42 完整基线
  after\winfish-web\        v0.25.43 或之后的待测提交
  original.zip             自己的原版资源，根目录含 properties/resources.xml
  WinFish-native\          自己的参考 C++ 源码
```

每个 checkout 都应为干净的本地提交，且 `poplib-web` HEAD 与其 gitlink 相同。
若缺子模块，只在测试副本中执行 `git submodule update --init --recursive`。
完整 Git ZIP 已含匹配子模块时无需更新为远程最新版。
在两个 checkout 根目录分别执行：

```powershell
npm ci --prefix poplib-web
npm ci
```

`npm ci` 安装 lockfile 指定版本；不执行 `npm update`。
若本机没有缓存且不能访问依赖源，报告阻塞，不擅自更换版本。
Python 环境可独立安装：

```powershell
py -3 -m venv D:\winfish-qa\.venv
& D:\winfish-qa\.venv\Scripts\python.exe -m pip install Pillow
```

以下用 `$py` 指向该 Python，可根据实际路径调整：

```powershell
$py = "D:\winfish-qa\.venv\Scripts\python.exe"
$kit = "D:\winfish-qa\kit"
$before = "D:\winfish-qa\before\winfish-web"
$after = "D:\winfish-qa\after\winfish-web"
$assets = "D:\winfish-qa\original.zip"
$native = "D:\winfish-qa\WinFish-native\source\WinFish"
```

## 2. 一条命令运行 L1–L3

先在工具包根目录运行工具自身测试（不依赖游戏资源）：

```powershell
& $py "$kit\tools\qa\test-local.py"
& $py "$kit\tools\qa\test-traces.py"
```

在能调用 C++ 编译器的终端执行：

```powershell
& $py "$kit\tools\qa\run-local.py" `
  --before $before --after $after `
  --assets $assets --native-source $native `
  --out "D:\winfish-qa\results\run-001" --jobs 4
```

默认会重新构建两份 PopLib、WinFish、单文件 HTML，并执行各自的 Node 测试。
之后将两份已构建 `dist` 与各自 PopLib `dist` 复制到隔离临时目录，
用工具包内**完全同一份**固定矩阵及累计驱动执行，不修改原 checkout 的测试代码。
报告记录 Git 提交、子模块、驱动文件 SHA-256、dist SHA-256、资产 ZIP SHA-256、
Node/Python 版本、执行命令、退出码及全部结果。清理旧 `WINFISH_*` 环境变量，
防止误用上一轮的种子/重放设置。每次使用新的 `--out`，不可覆盖旧证据。

若只需要 L1/L2 或本机没有编译器，省略 `--native-source`，报告将明确标记 L3 未运行。
`--compiler cl` 可指定 MSVC，`--compiler g++` 可指定 GCC。
默认编译器自动发现。若已独立确认两份 dist 对应各自 clean commit，
可加 `--prepared` 跳过构建（报告会标记 prepared）；不要用它测试来源不明的 dist。
`--campaign-trace` 可额外保存完整累计入口与 RNG 轨迹，文件较大，首轮不必启用。
默认每个命令最长3600秒，超时为 incomplete，不记为成功。

### 结果判定

| 退出码 | report.json 的 status | 行动 |
| --- | --- | --- |
| 0 | matched | 在固定驱动覆盖内两份结果一致；仍可能有共有失败 |
| 1 | regression | 新失败场景、资源数量变化或新增源码 oracle 差异；停止合并并回报 |
| 2 | incomplete | 缺依赖、构建/断言失败、超时、缺失记录、格式不符等；保留日志，不说通过 |
| 3 | review | 结果字段/哈希发生变化，或有原版差异待确认；需要人工审查，不自动判为正确 |

六组矩阵必须分别完整包含 16/16/8/4/64/64 场，共172场。
病例按 `(suite, feedingPolicy, case, seed)` 配对，不按输出行号比较。
所有结果字段都比较，`traceHash` 不自动忽略。动画修改导致哈希变化也报告 review，
由维护者结合代码、专项对照和实际轨迹确认是否预期。
固定累计审计必须真实完成，资源错误列表必须为空，且恢复计数有效。
不应把已有两个特定自动玩家 gameover（Bonus1-1 seed2026、legacy Tank4-3 seed101）
当作新版新增缺陷，也不能从170/172推导整体原版一致性百分比。

## 3. 独立原版方法对照 L3

也可单独运行：

```powershell
& $py "$kit\tools\qa\native-oracle.py" --repo $after `
  --native-source $native --out "D:\winfish-qa\results\oracle-001"
```

要求已构建 Web dist 和正确 PopLib 依赖。
验证器读取具体方法的完整函数体，记录源码文件、方法 SHA-256 和行号，
在临时 C++ 文件中编译执行。不会将源码函数复制进 Web 游戏代码。
使用最小外围 stub 隔离动画、食物和饥饿函数；真实 Web helper、Food.tick、
绘制指令和 getter 为另一端。17,694 组固定输入覆盖：
Penta 720，Grubber 15,120，饥饿计时264，进食状态30，Breeder行72，Food 1,488。
输出 inputs.txt、native.jsonl、web.jsonl、compiler.log、report.json；
逐向量比对，只有 Food 世界坐标允许 1e-9 的绝对浮点误差。
整数、布尔表示、帧、计时、移除、奖励事件等精确比较。
Penta 行为的普通/饥饿行映射来自源码条件；Grubber/Breeder 行选择直接执行 C++ 方法。

不覆盖完整 Board、原版随机消耗、Zorf 抛射、所有特殊鱼/歌曲/屏保分支、
药水烟雾的完整随机事件、实际原版渲染和音频。
参考源码不等同于零售原版二进制；二者都需各自证据。
待测版缺少这些已迁移 helper 时，报告 incomplete，而非偷偷跳过向量。
新增 oracle 应先核对源码、注明适用条件，再新增独立向量组。

## 4. 本机真实浏览器 L4（可选、实验性）

在实际机器安装可选工具：

```powershell
& $py -m pip install playwright
& $py -m playwright install chromium
```

或使用已安装的 Chrome/Edge（`--channel chrome` / `--channel msedge`）。
对已构建的待测 checkout 执行：

```powershell
& $py "$kit\tools\qa\browser-smoke.py" --repo $after --assets $assets `
  --out "D:\winfish-qa\results\browser-portable-001" --channel chrome
```

默认打开单文件 HTML，使用新的临时浏览器 context、合成 QA-Resume 档案，
依次经过实际导入、ZIP 选择、加载原版资产、进入 Adventure、继续存档、真实点击、
退出到启动页、正常 JSON 导出、游戏 codec 解析恢复、刷新后继续存档。
不读取/修改日常使用的真实浏览器档案。输出截图、合成备份、浏览器异常及状态。
本对话环境未实际运行这一 Playwright 驱动（既有 Chromium 启动失败），
它的 Python 语法和备份解析辅助函数已验证；第一次本机失败可能是驱动本身，
请不要直接判断为游戏 BUG。

普通 Web/PixiJS 路径需在 `$after` 目录另开终端 `npm run dev`，然后增加：
`--url http://127.0.0.1:5174/`。脚本只允许本地文件或 loopback 地址；
外部 HTTP(S) 请求阻断。`--mobile` 是触屏/窄视口模拟，不等于真实 Android 设备。
请单独记录真实音频听感、GPU/滤镜、中文字体、实际手机与 EXE/APK；
页面加载及 codec 通过不能证明音频可听、像素完全一致。
`docs/browser-smoke-test.zh-CN.md` 是人工验收说明，适用于已有 v0.25.41 QA 档案。

## 5. 原版完整运行时的下一步

如果本机有 Visual Studio 2022，在**独立参考源码副本**确认 `WinFish.sln` 的 Debug|Win32
能否构建（这是可选探索，并未在当前环境验证）。不要自行升级工程或修改原版算法：

```powershell
msbuild "D:\winfish-qa\WinFish-native\WinFish.sln" /m /p:Configuration=Debug /p:Platform=Win32 /bl:"D:\winfish-qa\results\native-build.binlog"
```

如果失败，把第一处实际编译/链接错误、项目配置和日志带回来。
如果成功，只报告构建结果与可执行文件 SHA-256。之后我们再实现可审计的 native trace 采集。
当前 `compare-traces.py` 只负责比较标准化 JSONL，不包含实际 native collector；
具体字段及接入约定见 `docs/qa/native-runtime-trace.zh-CN.md`。
不要让本机 AI 自行“猜测”源码或制造 native trace 作为原版证据。

## 6. 把结果带回来

提交 `run-001/report.json`、before/after 的六份矩阵 JSON、campaign.json、
native-oracle/report.json 及失败日志。必要时补充首个差异附近的原始向量、
实际截图和可复现操作。不要提交原版 ZIP、零售 exe、真实存档或密钥。
本机 AI 的工作是跑测试和收集数据；源代码修复与差异判断另行讨论。
