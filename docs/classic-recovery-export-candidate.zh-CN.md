# Classic 存档只读诊断、原始恢复导出与离线抢救实验候选

## 1. 基线与范围

WinFish-Web 父提交 `e1670ff3aa8cf07e4eedaf997de8613a57750f59`；PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`（本轮不变）。
正式稳定版 v0.25.43，稳定源码 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，不发布、不合并、不推送。
生产变更限 Classic host `main.mjs`、HTML、`storage-diagnostics.mjs`、三语本地化；`storage-coordination.mjs` 只导出现有 decodeJournal，保护逻辑不变。游戏 gameplay 源码全部逐字节不变，ClassicGame、ProfileManager、StorageTransaction、SaveBackup、原自动玩家、回放驱动、渲染器、音频、依赖锁及 Electron/Android 安全策略不变。

## 2. 新的只读诊断及导出

父候选启动时读取损坏的 selected profile 抛错，导致整个玩家列表初始化/锁授予刷新未执行。新 host 单独捕获该档案的语言读取错误，仍翻译界面并刷新可读取/不可读取玩家列表。未修改损坏数据或把损坏档案初始化为空档。

新增 `examples/classic/storage-diagnostics.mjs`：
- 明确限定读取范围：classic v1 profile namespace（包含 malformed/noncanonical keys，以便抢救），selected profile、Time Trial/Challenge/Adventure records 及 v1 recovery journal。固定键即使缺失也记录；合法 journal 所列的已删除参与键纳入报告。不依据坏 journal 查找任意其他 key。不读取其他站点偏好或无关存储值。
- 原始存储字符串保持 JSON 可逆转义，保留格式错误、空串、特殊字符及孤立 UTF-16 surrogate；区分实际 null 缺失和 getItem 抛错。原始 journal 独立导出无需成功解析。
- profile 使用现有 loadProfile 严格验证；选中档案检查身份与可读性；Adventure 使用现有验证器，其他两类 records 使用对应严格 schema，避免默认榜单掩盖损坏。`valid-journal` 仅指日志结构合法，不保证所有 before/after 都是有效游戏档案。
- 两次采集比较观察到的原始值及键集，报告 observed-stable / changed-during-capture / partial；两次一致不是数据库快照或无并发证明，无法排除 ABA、未观测变化。
- 日志参与项分类 before/after/both/other/unreadable；汇总完整事务前、完整事务后、部分完成、冲突、读取失败或无效。仅诊断，不调用 recovery restore/keep。
- 独立 JSON 格式 `winfish-web-recovery-journal` v1 和 `winfish-web-recovery-diagnostic` v1，不是普通 `winfish-web-checkpoint`，现有普通备份导入拒绝直接应用。导出不触发检查点、锁申请或任何 storage mutation，可在等待、只读、恢复锁状态使用。
- 有界保护：枚举数量上限100000、最多1024个诊断键、原始字符串合计及序列化导出上限16 Mi（字符串 code units / UTF-8 bytes 双检）；过大时明确拒绝，不静默截断。部分读失败和枚举失败可导出明确 partial 的结果。独立 journal 导出也有16 Mi边界，日志过大时本工具仍可能无法导出，需在可信宿主手工抢救。
- UI 通过 textContent 显示 key 与诊断状态；不执行原始数据或显示完整私密内容。导出时重新采集，不使用旧预览作为实时存档；成功恢复后隐藏旧诊断面板。文件含玩家原始信息和 journal，需私下保存。
- 本轮不提供未知或损坏 journal 的一键删除、覆盖或任意 raw storage 导入。原 restore/keep 的锁权限、外部冲突、配额检查仍生效；损坏日志导出后仍保持原保护状态。

## 3. 离线抢救

新增 `tools/qa/salvage-recovery-report.mjs`，仅读取指定诊断文件并输出新的普通备份文件。
```
node tools/qa/salvage-recovery-report.mjs diagnostic.json Alice current recovered-Alice.json
node tools/qa/salvage-recovery-report.mjs diagnostic.json Alice before recovered-before.json
node tools/qa/salvage-recovery-report.mjs diagnostic.json Bob after recovered-after.json
```
需显式 player 和 current/before/after。要求 diagnostic v1 envelope、observed-stable、唯一 scope keys、相关数据可读取。before/after 还要求合法 journal 且所有参与值仍匹配 before/after，不接受第三种值。current 可独立从损坏日志旁抢救有效当前数据，但不替换坏数据。
玩家原身份、版本严格验证，构造普通备份再经现有 parseBackup；无效 JSON/记录拒绝。实际缺失的 Time Trial/Challenge 榜单按游戏原规则采用默认值，并输出 defaultedMissingRecords，不能声称恢复了缺失榜单；缺失 Adventure 保持省略。输出使用 exclusive create（wx），不覆盖已有文件；只生成经过校验的可导入备份，并不自动导入当前存档、清除 journal 或绕过恢复保护。部分/变化中的捕获不直接生成可玩备份，仍可保留原始证据。
实际浏览器导出的中断重命名报告已离线提取 Alice-before/Bob-after，642贝壳保留，已有输出拒绝覆盖，损坏 profile 不生成文件。

## 4. 原生宿主导出边界

浏览器通过 Blob URL/显式用户点击导出，及时请求回收 URL。Android 继续使用既有 `WinFishNative.saveBackup` bridge，沿用其 filename pattern 与 1 MiB 字符/UTF-8 bytes 上限；新文件命名为 winfish-recovery-journal-save.json / winfish-recovery-diagnostic-save.json，但 JSON format 明确不同。主机调用前进行尺寸检查，不放宽 Java bridge、Content URI、CSP 或权限。普通备份继续原命名/原内容；nativeExportKind 记录本次导出类型，拒绝重叠请求，完成/取消/失败事件进入相应状态栏。若原生宿主不发送完成事件，需重载页面后再试；未新增会话 ID 或超时重开机制。超限 native 诊断不能通过该 bridge 导出，本轮未扩展大文件 native 通道；应在适合的可信 Web/桌面环境另行导出（不保证独立 origin 能看到同一数据）。实际 Android chooser/Electron 尚未执行。本轮仅真实 Chromium 中模拟 bridge 回调和尺寸拒绝。

## 5. 自动化验收

新增15项：只读诊断10、离线提取2、主客户端 VM UI 3。综合84/84，WinFish最终1202/1207、PopLib425/425；父计数1187/1192、425/425来自上一轮真实全量证据。本轮精确恢复并构建父候选，实际 Chromium 反向测试复现损坏 selected profile 导致列表空白。其余新增功能属于新增 API，不把父缺少入口计作独立缺陷。两仓库构建通过。
旧 backup-ui fixture 增加真实 diagnostics/helper 依赖，允许在启动前注入存储，不改变原有断言。原五项失败名称及8条首餐 SHA256 均一致，无新增失败。
离线 CLI 对实际浏览器导出报告成功两项、拒绝已有输出文件一项、拒绝坏档案一项；验证输出文件与原输入保持各自独立。

## 6. 实际 Chromium

Chromium 144.0.7559.96，最终 portable 162模块、4,341,623 bytes，SHA256 `1c05d5f6ee649010ea406714deac1fda4e4eb4772779dfcdb6373815741f344c`。
真实 standalone UI 使用受控 Storage/bridge，实际按钮交互、JSON Blob 捕获：
1. corrupt-selected：父版本列表缺失，候选保留不可读档案；坏 journal/profile/records 原始字符串精确导出，排除无关存储；恢复按钮仍锁定。
2. interrupted-transaction：缺失参与项明确记录，partial 事务识别，原始 journal/diagnostic 可导出，原恢复入口仍保留；未执行恢复。
3. native-export：使用 bridge stub，原文件内容保留、重叠选择器请求拒绝、400000个中文字的 UTF-8 超1 MiB明确拒绝，模拟完成事件进入正确状态栏。
3/3通过；每项 storage writes=0、page errors=0、外部网络请求=0。不是物理磁盘损坏或实际 Android/Electron 验收。
最终 HTML 复验 quota3/3、controlled recovery4/4、storage-retirement3/3、portable smoke1/1，报告绑定同一 SHA。
原生同源 Web Locks gate 再次因 http://127.0.0.1:43191/winfish.html 导航 ERR_BLOCKED_BY_ADMINISTRATOR 阻塞，exit2。未尝试规避策略；不将受控测试宣称为 native gate 通过。

## 7. 软件渲染回归

最终生产构建后执行固定回放；离线工具及新增测试不影响运行模块。两条短轨迹实际872 Update，Packed/RGBA各292/292，6轮CPU恢复、4/4共享图集释放、缓存0，严格验证退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `569b4b814e96ed78531b14272f63f53e6e130bc30918a82930830a9d77d36c40`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 8. 已知限制及后续

原五项 Breeder 历史失败保留：seed2026 Legacy 首餐历史66实际未发生，Above历史9实际7（201 tick窗口）；Tank4-3/4-4/4-5 Legacy 自动玩家原通关仍未过。未修改历史断言、游戏玩法或输入策略。
本轮可用归档未匹配25个锁定原版源码路径，真实 PixiJS 8.23.0 不可用；未执行原版 Board/C++、真实 GPU、商业资产、实际 Android/Electron 或原生同源锁验收。部分历史附件已过期，需要重新读取时请重新上传。
自主选择安全离线提取而不是原始数据重新写入工具，明确区分诊断、可玩备份和原恢复流程。无法自动修复未知日志，不扩大 Android 1 MiB 限制；超限、部分捕获或实际 native 写入故障需要进一步独立工具/宿主验收。下一阶段宜优先推进原生宿主大文件诊断导出（需真实宿主验证），审查旧档案覆盖与导入恢复流程；取得完整原版工程后恢复五项 gameplay 独立 oracle。

## 9. 复现

恢复双 Git bundle 及 gitlink，确保裸模块与显式 framework path 解析至同一 checkout。分别构建，Node v22.16.0、TypeScript Version 5.8.3。
```
npm run build
node --test tests/storage-diagnostics.test.mjs tests/backup-ui.test.mjs tests/storage-quota.test.mjs tests/storage-coordination.test.mjs tests/storage-rollback.test.mjs tests/save-backup.test.mjs tests/live-runs-profiles.test.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-recovery-export-browser.py --html /new/portable.html --out /new/diagnostics
node tools/qa/salvage-recovery-report.mjs /new/diagnostics/interrupted-transaction-report.json Alice before /new/recovered.json
python tools/qa/classic-save-coordination-browser.py --html /new/portable.html --out /new/native-lock
```
浏览器工具需 Playwright、Chromium。证据包含合成诊断输入与导出、实际测试日志、父版本反向对照、离线抢救输出、原始回放和 SHA256 清单。
