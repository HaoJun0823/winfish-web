# Classic 导入覆盖保护与 Android 大文件恢复导出实验候选

## 1. 基线与范围

WinFish-Web 父提交 `554cefa7c05fc4acf88a50af38c36ee2fe36eb61`；PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`（框架不变）。
正式稳定版 v0.25.43、稳定源码 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`。不发布、不合并、不推送。
本轮从实际双 Git bundle 恢复两个仓库并通过严格 fsck 和构建。生产变更限定于 SaveBackup 预览契约、Classic host 导入/导出流程、三语提示、Android MainActivity 与独立 ExportPayload。Profile/ClassicGame、其他 gameplay 源、存档和备份格式版本、原回放驱动/输入、CPU/Pixi 渲染器、音频、存档协调/恢复机制、依赖锁及 Electron 配置不变。Android Gradle/Manifest、WebViewAssetLoader、CSP/URL/Content URI 安全约束不放宽。

## 2. 备份导入覆盖保护

父 host 在文件读取后只展示备份内容；同名运行游戏的导入分支跳过 flushSession，直接 importBackup 并退休游戏。即使当前检查点不能保存，也可能丢弃尚未保存的游戏进度。旧 Apply 按钮本身为原有确认，缺少额外覆盖提示与预览时目标数据核对。

新增 `prepareBackupImport`、`assertBackupImportPreview`、`BackupPreviewChangedError`。`backupChanges()` 为导入预览和实际提交共享同一变化集合。
- parseBackup 保持原校验与版本；在内存捕获目标 canonical profile、Time Trial/Challenge records、备份实际包含的 Adventure records，以及独立 selected preference 的原始值（string 或 null）。
- 预览本身只读：新玩家/有效既有玩家/无法读取既有玩家分类；有效玩家展示原 tank-level 与 shells，损坏玩家提示先导出 raw diagnostics；展示备份所含信息及实际发生变化的档案/排行榜键数。损坏 raw 值不被默认档案悄悄替换。
- Apply 前核对当前存储与预览 preimage；增加明确确认覆盖的对话框，取消时不保存、不导入。确认后再核对；所有活动游戏（同名或异名）均先执行既有 flushSession，保存失败不执行导入。保存成功后将原准备对象传给 importBackup，可选参数验证规范化备份文本与预览目标值再执行原事务。
- 如保存当前游戏导致相关值变化，拒绝此次导入并清除过期预览，需要重新选择文件。游戏当前进度可能已经成功保存，不宣称“导入拒绝时绝对没有任何写入”；此时保留的是更新的有效检查点，旧游戏不退休。
- 导入提交失败沿用原事务补偿/uncertain rollback 保护；成功才退休游戏。后续选择玩家仍是原有单独 best-effort preference 事务，不把它宣称为与备份提交同一原子事务。
- 旧普通 importBackup caller 可继续不传 preview，保持原兼容语义。新保护由 Classic 主客户端使用，不宣称所有第三方 caller 被强制纳入。
- 备份本身合法才允许替换损坏档案；不提供 raw journal 直接导入或自动覆盖修复。若恢复协调器处于只读/等待/日志保护状态，原门槛依旧生效；不是跨非协作标签页的数据库 CAS。用户明确确认后仍可用旧备份覆盖合法新进度；不会自动选择最高贝壳或自动合并关卡。自主选择保守的重新预览策略。

## 3. Android 大文件恢复导出

新增专用 `WinFishNative.saveRecoveryData(id,filename,json)`，仅两个固定名称：
- winfish-recovery-journal-save.json
- winfish-recovery-diagnostic-save.json

普通 `saveBackup` 保持原文件名正则和1 MiB限制；新恢复数据通道字符/UTF-8 bytes 上限16 MiB，与上一阶段 browser recoveryExport 一致。旧 Android/bridge 无新接口时仍走1 MiB兼容路径；不尝试通过普通备份接口绕过上限。
`ExportPayload` 是纯 Java 有界数据模块：检查名称、ASCII correlation id（1..80），计算真实 UTF-8 长度再分配 bytes，拒绝不完整 UTF-16 surrogate；JSON 内容为既有受信任本地页面提供的 opaque payload，Java 不额外声称进行语义备份校验。用户仍通过 ACTION_CREATE_DOCUMENT 选择文档，实际写入仅接受 content scheme 的返回 URI，不暴露任意路径/文件访问或任意远程 URL 权限。
- 新 recovery 回调 `winfish-recovery-result` 含 id/status，页面只接受当前请求 ID 与合法状态。ID 用于结果关联，不是授权令牌。忽略旧 legacy 事件或其他 recovery 请求；完成/失败后释放 JS gate，仍不允许重复选择文件。旧普通备份事件保留 legacy 无 ID 契约。
- MainActivity 使用统一 pendingExport/chooserActive gate；文件选择完成后仍保持 pending，独立单线程 executor 执行 openOutputStream 和 writeTo，避免大文件阻塞 Activity UI。重复 result 在 writing 状态下忽略。writeTo try-with-resources 确保 write/flush/close 结算；只有三步均成功才通知 saved。父源码在 try 块内 flush 后、close 前发出 saved，close 出错可能随后又发出 failed。
- 取消不打开文件；RESULT_OK 但无合法 content URI 则 failed。销毁 Activity 后不再向已销毁 WebView 发送结果；已启动 provider 操作可能仍完成，不能宣称硬取消。若 provider 永久挂起，当前 pending gate 保守保持关闭，不自动并发发起另一次写入。
- 失败提示明确目标文档可能不完整。SAF provider 的外部文件写入不是原子替换，未引入读回、fsync、断电保证或自动删除用户选中的目标文件。普通 Web Blob 导出仍仅表示文件已准备/触发下载，并不宣称磁盘持久化成功。
- 新 Java helper 和 Activity 源码已实现，只有 helper 在本环境编译并实际运行；未声称构建 APK 或实际 Android WebView/SAF 验收。

## 4. 自动化与负向验证

新增 Node 13项（备份预览API 7、host UI 6），全通过；存档综合97/97。
- exact preimages、旧玩家进度、排行榜及 selected 变化、可选 Adventure 保护、坏档案分类、不同备份内容拒绝。
- 取消确认不保存；预览后同客户端更新拒绝；同名运行游戏检查点更新及失败均保留游戏；确认中变化再次检查；大恢复数据与过期结果隔离。
- 独立父版本的同名 checkpoint-failure host 断言实际失败（保存调用0，要求1）。首次反向 fixture 无 CloseAsync，产生额外清理诊断，随后用完整 stub 复跑仍因保存调用0失败；两个实际日志均保留。父实际 Chromium 的覆盖确认反向测试也失败。并非仅把父缺失新增 API 当作运行缺陷。
- JVM ExportPayloadTest 17/17：1 MiB及16 MiB边界、超限拒绝、多字节长度、Unicode精确输出、非法UTF-16、路径式文件名和无效ID、null数据/输出、write/flush/close故障；Javac javac 21.0.12.1 --release 17；实际纯 Java 模块和测试 harness，非 Android instrumentation。
- 最终 WinFish 1215/1220，PopLib425/425。父1202/1207及425/425引用上一轮真实全量日志；本轮独立恢复并构建父候选，执行两项反向控制。原五项历史失败名称完全一致，无新增失败；8条首餐诊断SHA256一致。旧 VM 仅增加真实预览函数依赖，原断言未放宽。

## 5. 实际 Chromium

Chromium 144.0.7559.96，最终 portable 162模块、4,348,998 bytes，SHA256 `e6b45e1fddafe53b5f54f8692eeb9baa74a95566c0453cdfa23156f71043bc2c`。
`classic-import-export-protection-browser.py` 实际 standalone UI，使用受控 Storage、真实 file input、确认对话框与模拟 native bridge：
1. cancel-confirm：取消保持旧档案原始字节与0写入；明确确认后正常导入200 shells。
2. stale-profile：预览后直接改变目标，确认前拒绝旧预览，999 shells保留、0写入。
3. stale-leaderboard：预览后排行榜改变，阻止导入，原642 shells保留、0写入。
4. unreadable-target：提示损坏档案的原始诊断，取消保持坏原文，明确确认后导入有效备份。
5. large-recovery：400000中文字原始 journal，实际序列化UTF-8 1,200,101 bytes，完整进入新 bridge stub；旧结果与 legacy 完成事件被忽略，正确 failed 提示不完整，匹配下一请求成功；0 storage writes。
5/5通过，pageErrors=0，外部网络请求=0。父 standalone 未提供额外 confirm，实际覆盖原数据，反向失败。新大文件通道在浏览器中为 stub，Java payload 模块另行实际执行；不是 Android ContentResolver 或 chooser 测试。
最终 HTML 复验 diagnostics 3/3（包括旧 bridge 1 MiB兼容）、quota3/3、controlled recovery4/4、portable smoke1/1；全部绑定同一 HTML SHA。
本轮没有重跑原生同源 Web Locks 测试，上一阶段因 HTTP 导航策略被阻塞；没有尝试绕过策略。未重跑其它非本阶段的完整 GPU、音频、真实宿主部署专项。Android SDK/Gradle 不可用，Activity 未编译为 APK；不能确认具体 WebView 版本的16 MiB bridge传输及 provider 行为。

## 6. Web 软件渲染回归

初次 replay 由于归档 fixture 显式引用 sibling poplib-web/dist，新的恢复目录没有该 sibling，实际 module-not-found；保留失败日志，建立指向同一实际框架 submodule 的 sibling symlink，确保 bare module 与显式 import 不重复加载 Image 类型，重新执行。未修改渲染器或回放驱动来解决环境错误。
两条固定短轨迹实际872 Update、Packed/RGBA各292/292、6轮CPU恢复、4/4共享图集释放、缓存0，严格验证退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `d0bb68b2e95ead39ea905dbc6c55a3c328a60918f11e7658ccec1cb25cf0e371`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 7. 未完成与后续

五项 Breeder 历史失败保持原样：seed2026 Legacy 首餐期望66实际未发生、Above期望9实际7（201 tick窗）；Tank4-3/4-4/4-5 Legacy自动玩家通关仍未过。未放宽断言或改变游戏机制、关卡输入和随机数。
本轮可用归档未匹配25个锁定原版源码路径；PixiJS 8.23.0 不可用；未执行原版 Board/C++、真实 GPU、商业资源或 Android/Electron 实际宿主/原生同源锁验收。部分历史附件已过期，需要重新读取时请上传原文件。
自主选择先保存当前游戏并拒绝过期预览、以单独有限的 native 通道扩大恢复文件导出、在 provider 关闭失败时警告而非自动删除外部文件。未提供全站存储迁移、自动合并档案或无界导出。下一阶段优先验收真实 Android SAF 大文件/取消/close failure 生命周期，审计普通备份导入及恢复资料跨宿主交付；如取得完整原版工程优先恢复五项 gameplay 原版独立对照。

## 8. 复现

精确恢复双 Git bundle 及 gitlink；裸模块和 sibling/显式 framework path 指向同一个实际 checkout。分别构建，Node v22.16.0、TypeScript Version 5.8.3。
```
npm run build
node --test tests/backup-import-preview.test.mjs tests/backup-ui.test.mjs tests/storage-diagnostics.test.mjs tests/storage-quota.test.mjs tests/storage-coordination.test.mjs tests/storage-rollback.test.mjs tests/save-backup.test.mjs tests/live-runs-profiles.test.mjs
javac --release 17 -d /new/java-classes packaging/android/app/src/main/java/io/github/haojun0823/winfishweb/ExportPayload.java tools/qa/android/ExportPayloadTest.java
java -Xmx256m -cp /new/java-classes io.github.haojun0823.winfishweb.ExportPayloadTest
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-import-export-protection-browser.py --html /new/portable.html --out /new/protection
```
实际 Android 需 compileSdk35、Gradle及项目既有构建依赖；测试应在独立合成档案/文档环境执行，检查1/16 MiB边界、取消选择、重复请求、provider write/flush/close失败、Activity销毁与迟到结果。不能把 JVM/Chromium替身证据当成正式宿主验收。
证据包内含真实测试日志、父反向控制、Java输出、合成浏览器报告、初次模块路径失败、固定回放及SHA256。
