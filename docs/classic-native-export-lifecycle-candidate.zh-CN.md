# Classic 原生文件操作生命周期与跨宿主恢复资料实验候选

## 1. 基线与范围

WinFish-Web 父提交 `c61193cb6024a9fbb99749bbaa17635857217538`；PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`（不变）。
正式稳定版 v0.25.43、稳定源码 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；不发布、不合并、不推送。
生产修改仅为 Classic host main.mjs、Android MainActivity 及新的纯 Java FileOperationGate。WinFish 整个 src 树、存档 schema、备份格式、恢复日志、游戏机制、随机数、自动玩家、CPU/Pixi 渲染器、音频、依赖锁、Android Gradle/Manifest 和 Electron 配置均不变。ExportPayload 的容量、编码、文件名校验及输出流关闭契约保持上一轮实现。

## 2. 原生文件操作统一状态

父实现以固定 PICK=10/SAVE=11 和独立 pendingExport/chooserActive 字段管理结果，不能用 request code 区分先后两次同类文件操作；页面切换也未显式隔离旧选择结果和排队的导出工作。普通备份仍使用没有关联 ID 的完成事件。本轮自主选择保守的单操作 gate，而非超时抢占、强制关闭 provider 或自动恢复未完成文件写入。

`FileOperationGate`：
- 主线程拥有活动 request，记录 kind(PICK/EXPORT)、唯一 code、document epoch、payload、channel/id 和 writing。只有 documentEpoch() 的 volatile 读供 bridge 线程捕获文档代次，其余操作由 Activity 主线程执行。
- request code 从1000开始，至65534；每次发起操作消费一个编号，失败或取消也不复用。耗尽时拒绝新请求，不回绕。onSaveInstanceState 保存下一编号，重建 Activity 从该保存值继续，不保存私密 payload、不恢复旧 request、不自动重新打开 chooser。此处保证的是单 Activity 实例和正确恢复的计数快照，不是所有进程死亡/陈旧系统快照情形下全局唯一。
- PICK 与 EXPORT 共用同一活动槽；未知/重复结果不能接管下一请求。选择结束、取消或启动失败仅释放自己的 request。EXPORT 获得合法 content URI 后进入 writing，重复 result 忽略；worker 已结算后释放 gate，才向页面发出结果。
- onPageStarted 推进 document epoch，取消旧文件输入 callback；已开启的系统 chooser 保持占用，等待结果自然返回。旧选择不向新文档交付 URI，也不启动旧 export 写入。旧写入已开始则允许 provider 完成，但不向新文档交付状态。bridge 在编码前捕获 epoch，排队到 UI thread 后拒绝旧 epoch。
- onDestroy 终止 gate，清理 callback，停止接收新的 executor 任务；已运行写入不被强制取消，迟到结果不发送到销毁的 WebView。没有为挂起的系统 chooser/provider Promise 引入抢占式超时；若一直无结果，gate 可能一直阻止新操作。
- 该实现没有改变 WebView 本地 origin 限制、ACTION_OPEN_DOCUMENT/ACTION_CREATE_DOCUMENT、content scheme、既有 URI 授权或 Android 权限。没有新增任意路径、shell、网络桥接。仍依赖系统正确派发主 frame 导航、Activity 生命周期及合法结果；本轮未编译 Activity 或运行真实设备，不能声称已证明真实 WebView、renderer crash、进程重建/恢复或所有回调竞态。

## 3. Web 原生结果关联与导出前置保护

普通备份增加 `saveBackupRequest(id,filename,json)`；上轮 `saveRecoveryData` 保留。新普通接口仍走原1 MiB的 ExportPayload.backup，恢复接口仍为16 MiB、两个固定恢复文件名。旧 `saveBackup` 及 legacy 事件保持兼容；旧宿主无 ID 时仍无法完全区分迟到的同类型 legacy 事件。
新 `winfish-export-result` 用于普通备份，`winfish-recovery-result` 用于恢复资料。页面按当前 channel、id、合法状态判断结果。先设置 chooser 提示再调用 bridge，避免同步返回的结果被后续提示覆盖。取消/失败结束当前关联，过期结果或错误频道不结束新的请求。
普通导出在检查是否已有 native export 之后才执行 flushSession；实际复现父候选重复点击造成两次保存，新候选仅一次。终结 pagehide 后不允许新导出或接受迟到结果；persisted pagehide 保留当前关联（仅合成事件覆盖，不认定真实 BFCache）。游戏和原生宿主仍使用既有保存保护，未新增强制清理、自动覆盖、自动重试文件写入或改变原始格式。输出流失败仍提示目标文件可能不完整；不擅自删除用户选择的文档。

## 4. 自动化测试与反向控制

- 新增纯 Java FileOperationGateTest 14/14：操作互斥、写入期保持占用、重复结果/完成、旧 epoch、导航期间 chooser/worker、销毁、计数恢复、耗尽、错误请求类型、完成后重新进入。
- 原 ExportPayloadTest 17/17 回归。使用 `javac 21.0.12.1` --release 17 编译真实生产 helper/gate，未用 Android SDK，不能替代 MainActivity 编译或 instrumentation。
- 新增 Node host UI 5/5：普通备份关联、同步结果、重叠保存前置门槛、终结 pagehide、persisted pagehide。VM fixture 增加真实 window listener 记录/派发，旧断言未放宽。
- 存档综合102/102，最终 WinFish1220/1225、PopLib425/425，两个仓库构建通过。父全量1215/1220及425/425来自上一轮真实验收；本轮恢复精确父源码并构建，新增重复导出负向实际失败（保存2次、要求1次）。父实际 Chromium 普通备份走 legacy 无 ID 的负向 gate 失败。
- 原五项 Breeder 历史失败名称相同，新增失败0；8条首餐诊断 SHA256 一致。未修改历史期望、自动玩家或运行逻辑。

## 5. 实际 Chromium 与跨宿主数据验证

Chromium 144.0.7559.96，最终便携 HTML 162模块，4,349,912 bytes，SHA256 `f56a0c2c50301424fc07231449cba6f0f59b14a2837a894538bf5c771cfe4258`。
新增 classic-native-export-lifecycle-browser.py 使用实际 standalone UI、受控 Storage、模拟 bridge 及合成 pagehide：
1. correlated-backup：旧 ID、legacy 事件与错误 recovery channel 忽略；取消后可重新导出，新 ID 不同。
2. synchronous-result：bridge 内同步取消不会被后续 chooser prompt 覆盖。
3. persisted-pagehide：保留 pending 关联，随后匹配结果正确结算。
4. terminal-pagehide：终结后忽略旧结果，拒绝新导出。
5. cross-host-wire：真实 UI 生成大型恢复诊断、原始日志，捕获 bridge 的精确 JSON 字符串，非重新序列化后的替代文本。
5/5通过，每项额外 storage writes=0，pageErrors=0，external requests=0。上述为真实 Chromium 中 JS 宿主和替身 bridge，不是真实 Android 文件选择/回调。合成 pagehide 非实际 BFCache 或进程死亡。
最终 HTML 复验上一轮 import/export protection 5/5、diagnostics 3/3（含旧 bridge 兼容）、portable smoke1/1，报告均绑定同一 HTML SHA。

新增 ExportRoundTrip JVM QA 工具从上述实际 bridge JSON 文件读取 UTF-8，使用生产 ExportPayload.writeTo 写入一个新文件（CREATE_NEW）：
- 普通备份 1,404 bytes，journal 500 bytes，大诊断 1,201,508 bytes，3/3 SHA256 与全部原始 bytes 一致。
- 大型诊断包含40万个中文字及补充平面字符、有效的事务参与项和另一损坏档案原始内容。通过原离线 salvage-recovery-report.mjs 从 Java 输出提取 Alice-before(642贝壳)/Alice-after(999贝壳)，经原备份 validator 校验，两项均通过。
- 已存在输出文件拒绝覆盖。恢复资料仍与普通可玩备份格式区分，不直接写入浏览器存储或清除日志。此为 JS/Java 数据格式和写入模块的真实跨运行时测试，不是 installed Android WebView 到其他宿主的实机传输/磁盘耐久实验。

## 6. 软件回放

生产 core 和框架不变，重新执行两条短轨迹：872 Update、Packed/RGBA各292/292、6轮 CPU恢复、4/4共享图集释放、缓存0，严格验证exit0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `b2cc843ead83b6f9dca58ad8a4f2061b28fea15f8ade0ecbb21f93d5d8d33b43`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 7. 未完成及后续

当前 Android SDK/Gradle 不可用，未编译 MainActivity 或 APK；真实 Android SAF、chooser 取消、Activity 重建、renderer crash、实际 provider 关闭及16 MiB WebView bridge 仍须独立验证。旧宿主 legacy 回调无 ID 的边界保留。本轮未重跑原生同源 Web Locks（上一阶段 HTTP 导航策略阻塞）、实际 Electron/HTTP 部署、原版 C++、真实 GPU 或商业资源验收。PixiJS 锁定依赖仍未安装。部分历史附件已过期，需要重读时请重新上传相应原文件。
五项历史 gameplay gate 保留：seed2026 Legacy首餐期望66实际未发生、Above期望9实际7（201 tick窗）；Tank4-3/4-4/4-5 Legacy自动玩家原通关仍未通过。没有通过更改游戏机制或历史断言制造全绿。
下一阶段优先完善目标宿主可独立执行的验收入口，取得 Android SDK/设备后核对 Activity 实际编译和文件选择/生命周期；若得到完整原版工程和参考资料，应优先恢复五项 gameplay 的原版独立对照。

## 8. 复现

精确恢复双 Git bundle 与 gitlink，确保裸模块和显式 sibling framework 路径指向同一实际 checkout。分别构建游戏/框架。Node v22.16.0、TypeScript Version 5.8.3。
```
npm run build
node --test tests/backup-ui.test.mjs tests/backup-import-preview.test.mjs tests/storage-diagnostics.test.mjs tests/storage-quota.test.mjs tests/storage-coordination.test.mjs tests/storage-rollback.test.mjs tests/save-backup.test.mjs tests/live-runs-profiles.test.mjs
javac --release 17 -d /new/java-classes packaging/android/app/src/main/java/io/github/haojun0823/winfishweb/ExportPayload.java packaging/android/app/src/main/java/io/github/haojun0823/winfishweb/FileOperationGate.java tools/qa/android/ExportPayloadTest.java tools/qa/android/FileOperationGateTest.java tools/qa/android/ExportRoundTrip.java
java -Xmx256m -cp /new/java-classes io.github.haojun0823.winfishweb.FileOperationGateTest
java -Xmx256m -cp /new/java-classes io.github.haojun0823.winfishweb.ExportPayloadTest
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-native-export-lifecycle-browser.py --html /new/portable.html --out /new/lifecycle
java -Xmx256m -cp /new/java-classes io.github.haojun0823.winfishweb.ExportRoundTrip diagnostic /new/lifecycle/bridge-diagnostic.json /new/jvm-diagnostic.json
node tools/qa/salvage-recovery-report.mjs /new/jvm-diagnostic.json Alice before /new/recovered.json
```
浏览器测试需 Playwright/Chromium。证据包含实际日志、反向报告、合成数据、精确跨运行时传输文件、回放及 SHA256。
