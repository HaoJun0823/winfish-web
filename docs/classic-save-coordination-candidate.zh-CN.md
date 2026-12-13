# Classic 跨页面存档协调与持久化恢复实验候选

## 基线与范围

- WinFish-Web 父提交 `d97275c7b5acc70a48c6eeaba4a375da18f577eb`。
- PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`，本轮不修改框架。
- 稳定版 v0.25.43、稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，不发布、不合并、不推送。
- 承接上一轮未提交的存档协调工作树；补齐锁交接、写入前存档原始值比对、日志终态验证、真实 UI 接入测试及交付。除 StorageTransaction 可选日志契约外，原 ProfileManager、Profile、SaveBackup、ClassicGame、游戏机制、渲染器、音频适配器、版本及依赖锁保持原样。

## 写入协调契约

新增 `examples/classic/storage-coordination.mjs`。在支持 Web Locks 的持久存储环境中，使用同源、同名 `winfish-web:save-writer:v1` exclusive lock。页面生命周期内持有锁，不轮询、不抢占、不通过租约超时驱逐其他页面；等待方无活动游戏，禁止 protected writes。锁授予时重新读取恢复日志及实际存档快照，再刷新选中档案。
非持久化 pagehide 先停止当前游戏/宿主消费者，再使旧 coordinator 进入终态并释放/取消锁；旧 wrapper 即使被异步对象继续引用也拒绝 protected writes。持久化 pagehide 保留原 suspension 与页面级锁语义，不宣称实际 BFCache 命中或隐身页面自动让渡锁。闲置设置页也持有写入锁，需要关闭/离开拥有者页面才能正常让渡；这是一项自主选择的保守限制。

保护范围为 canonical player keys、selected profile、time-trial/challenge/adventure shared scores 及 reserved recovery key；普通显示偏好、目录记忆不纳入同一事务。原有所有 ProfileManager 操作和游戏保存均经 browser wrapper，但框架 standalone caller 可继续使用未包装 storage。
- 取得锁时捕获 protected-key bytes；正常写入前读取目标 key 与基准比较，写入后读取确认结果，只有等于请求值时接受为新基准。抛错但实际写入了请求值的情况也登记该状态，以便原补偿事务回滚。
- 处理 storage event 时比较当下实际存储与已知基准，不单凭事件存在就终止；忽略等待阶段事件、旧写入者延迟事件及与当前状态一致的事件。外部内容确实不同则同步阻止写入，主客户端排队关闭旧游戏、不做最终 checkpoint，旧进度不能再覆盖已经检测到的更新。
- 锁请求拒绝不自动降级为可写 fallback；保持读限制。浏览器完全无锁接口时保留兼容模式，明确提示仅使用一个页面。fallback 的事件监听与读前检查不是原子 compare-and-swap；不保证同时发生的非协作写入完全隔离。其他版本、跨 origin/独立存储、操作系统进程不受同一锁保护。
- localStorage 不可用时仍采用原 session memory fallback，不写持久日志，也不占用共享锁。

## 持久化日志与恢复

`StorageTransaction` 增加可选 begin/finish(committed)/abandon 接口，未提供 journal 的 caller 保持上一轮同步补偿契约。
1. 读取全体 preimage，验证 key 唯一；写入并读回 `winfish-web:save-recovery:v1`，版本1，保存每项 [key,before,after] 原始字符串或 null。日志仅允许 canonical protected keys、1..205项、长度至多4 Mi字符；不允许覆盖 recovery key 或显示偏好。
2. 日志持久化成功后才尝试普通存档变更。日志 quota denial（未产生记录）不修改存档；write-then-throw 保留已产生的记录并阻止后续写入。
3. 全部写入成功验证 after；失败按原顺序的逆序恢复已尝试 key 并验证 before。只有完整终态得到验证才清除日志；无法确认结果时 abandon，保留日志并进入 recovery-required。日志清除失败仍进入恢复保护。
4. 重新打开页面后检测持久日志；只有当前拥有写权限且没有活动游戏/退休任务时允许用户确认恢复。`restore` 精确恢复 before，按项读回；允许在恢复本身中断后再次尝试。`keep` 只接受全部 before 或全部 after 的完整状态。任何目标 key 出现既非 before 亦非 after 的第三种值，拒绝覆盖。损坏、超限或未知日志保持只读，不自动删除。
5. 显式确认成功后清理日志、刷新基准和 UI，仍要求新的用户操作才启动游戏。等待、冲突、恢复期间禁止创建、选中、重命名、删除、转移、导入、游戏启动以及玩家设置保存；可以读取已有可解析档案进行备份导出，不制造不存在的玩家。
6. 持久日志针对 ProfileManager/backup 多键事务。普通单键 checkpoint 沿用原 storage write，增加写前/写后比对；并非每帧全量磁盘日志。导入后的选中玩家偏好仍是单独事务，不改变原备份 schema。额外日志有存储空间开销，配额不足时可能拒绝本可单独写入的操作。读到的数据不等于跨非协作页面的一致性快照。

这不是数据库 ACID、系统崩溃/断电持久化保证，也不是跨标签页锁缺失时的原子互斥。不会自动覆盖更新的档案或清空所有存档。未知日志无法直接使用本 UI 修复时保留数据，先导出可读取备份；重新加载本身不等于修复。

## 自动化验收

- 新增存档协调专项16/16，涵盖模拟排队、取消、失败、锁交接与延迟事件、外部直接改写、日志先写后清理、quota、write-then-throw、verified rollback、uncertain rollback 后新 coordinator 恢复、恢复重试、完整提交保留、第三种值拒绝、坏日志、transient、备份多键覆盖。
- 相关存档/档案 UI 综合59/59。原 VM fixture 使用真实 SaveCoordinator，并通过其 wrapper 注入同客户端测试预置数据；故障注入在 raw storage 边界执行，原有断言不修改。
- 独立父 WinFish 1161/1166，最终1177/1182；父/最终 PopLib 425/425。两仓库 TypeScript 构建通过；新增失败0，原五项 gameplay 失败名称一致。8条首餐轨迹哈希不变。
- 父 portable 的两个实际 UI 反向场景失败（等待锁时仍可写、持久日志不阻止写入），非缺少模块导入的伪反向测试。

补充独立 `storage-journal-cutpoints.mjs`：捕获真实成功 create/select/rename/delete/transfer/import 的 storage write 序列，分别在日志创建之后、日志删除之前的每一个写入边界重建存储。六类操作共19个中断点，19/19精确恢复 preimage；12个完整状态可保留、7个半完成状态拒绝保留。此为可重放的合成中断，不是真实进程终止/磁盘耐久实验。

## 真实 Chromium 与部署边界

Chromium 144.0.7559.96，最终 portable 161模块、4,315,897 bytes，SHA256 `c4520703003094a7d06c1281fa46026db249e1e29cd829120d8771794ab03c19`。
`classic-save-recovery-browser.py` 在真实 standalone 客户端中注入受控持久 Storage 和锁等待 gate，运行实际界面、Canvas2D/AudioContext 启动清理：
- waiting：未取得锁时禁止创建（合成事件也被拒绝）；释放 gate 后真实创建按钮操作成功，日志清理。
- recovery：持有合成中断状态；拒绝保留半完成事务，显式 restore 精确恢复原始 bytes，解除保护。
- newer-data：注入第三种值，拒绝恢复且原更新保留，仍禁止写入。
- active-conflict：运行游戏时注入外部存档更新及合成 storage event，旧 canvas 释放、启动/保存事件拒绝，新数据保留，额外写入0。
4/4，页面脚本错误0、外部网络请求0。首次 waiting harness 未展开 Manage players disclosure，点击不可见按钮超时；仅修正测试操作，最终通过。父版本2/2反向失败。实际并非原生浏览器跨标签页协调、真实磁盘损坏或进程崩溃测试。

新增 `classic-save-coordination-browser.py` 用于 loopback 同源两页面、真实 localStorage 与 native Web Locks 的独立 gate。当前 Chromium 导航 http://127.0.0.1:43191/winfish.html 被环境策略 `ERR_BLOCKED_BY_ADMINISTRATOR` 阻止，退出2，未进入同源测试；保留证据，不将受控锁测试宣称为通过原生 gate。
最终 HTML 重新通过 storage-retirement 3/3、session-retirement 3/3、boot-close 2/2、audio-owner 4/4、portable smoke 1/1。全部报告绑定最终 HTML SHA。
未放宽 CSP、URL 策略或正式宿主限制；没有重新执行实际 Electron/Android WebView、GPU、商业资源或原版 C++ gate。

## Web 软件回放

两条固定短轨迹实际872 Update、Packed/RGBA各292/292、6轮CPU恢复、4/4共享图集释放、缓存0，严格验证退出0。核心游戏、渲染器与输入未改变。回放对照归档 Web 软件帧，不是原版 GPU oracle。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `a5c79eef78a49bef2a1211b5c311331a4c097324681c185485c7cb5d9b245952`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 已知限制及后续

五项原历史失败保留：seed2026 Legacy 首餐期望66实际未发生、Above期望9实际7（201 tick观察窗）；Tank4-3/4-4/4-5 Legacy 自动玩家通关仍未过。没有放宽断言、改变输入策略或游戏机制。
当前可用压缩包未发现25个锁定原版源码路径，PixiJS 8.23.0 仍不可用；未执行原版 Windows Board、真实 WebGL、商业资源或原生同源/部署验收。部分历史附件已过期，需要重新读取时请上传原文件。
下一阶段优先将本轮原生同源 gate 放在允许 loopback 的真实浏览器/目标宿主中闭环，再审计日志恢复边界与持久配额；取得完整原版工程后重新进入五项 gameplay 独立 oracle，而非继续调整历史期望。

## 复现

精确恢复双 Git bundle 及 gitlink，保持模块导入解析到同一框架 checkout。分别构建框架和游戏；Node22.16.0、TypeScript5.8.3。
```
npm run build
node --test tests/storage-coordination.test.mjs tests/backup-ui.test.mjs tests/storage-rollback.test.mjs tests/save-backup.test.mjs tests/live-runs-profiles.test.mjs
node tools/qa/storage-journal-cutpoints.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-save-recovery-browser.py --html /new/portable.html --out /new/recovery
python tools/qa/classic-save-coordination-browser.py --html /new/portable.html --out /new/native-lock
```
浏览器工具需 Playwright、Chromium。native-lock gate 若环境阻止 loopback 导航则报告 blocked，不计通过。证据含实际运行日志、父反向报告、中间失败、最终报告、固定轨迹及 SHA256。
