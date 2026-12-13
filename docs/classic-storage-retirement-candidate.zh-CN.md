# Classic 存档回滚与会话关闭状态实验候选

## 基线与范围

- WinFish-Web 父提交 `27fbfff518365e1ca29c1dd00fda488f64ad9eb3`。
- PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`（本轮不修改框架）。
- 正式稳定版 v0.25.43、稳定源码 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`。不发布、不合并、不推送。
- 修改范围限 ProfileManager / SaveBackup 存储事务、ClassicGame 退休后写入保护、Classic 浏览器会话/音频清理状态及本地化。游戏机制、原玩家策略、存档格式、版本及依赖锁、CPU/Pixi 渲染器和框架保持不变。

## 存档一致性

父实现遇到写入失败会对全部预先记录的键执行回滚，包括未尝试写入、实际内容未变化的键。持续拒绝某键写入时，会造成回滚失败的错误诊断；相同的已恢复数据也可能因 API 在写入完成后抛异常而被误判。真正无法确认回滚结果时，父客户端只显示操作异常，仍保留可继续写入旧档案的运行游戏。

新增 `src/gameplay/StorageTransaction.ts`：
- 事务开始前读取全部目标键的原始字符串或 null，拒绝重复键。预读失败时不执行写入。
- 按原有顺序提交；失败时逆序恢复已尝试键，包括抛异常的该次操作。不写入尚未尝试的键。
- 优先读取确认当前值是否等于原值，避免对已经恢复的键再次写入；恢复后再次读回，比较原始字符串或 null。
- 若所有已尝试键均得到原值，重新抛出原始操作异常；否则抛出 `StorageRollbackError`，保留 cause 和不能确认的键名数组。保留原回滚失败错误文案。
- ProfileManager 的 create/select/rename/delete/transferShells 和 importBackup 共用该同步实现。备份数据与排行榜仍按原有格式提交；导入后的选中玩家偏好仍是单独的、已有 best-effort 操作，不新增跨步骤原子性保证。
- 此实现是同一 JS 调用内的本地存储补偿和读回验证，不是跨标签页互斥、跨进程事务、持久化日志或崩溃恢复。成功的 Storage API 调用依旧按正常本地存储契约处理。不能保证在外部存储 API 不可用时修复已经损坏的数据。

## 主客户端保护边界

- 保存检查点是已有切换前置操作；无法保存时仍保持旧会话。
- 明确失败且回滚验证成功：原存档保留，原活动游戏不退休。
- 捕获 StorageRollbackError：在页面内锁定档案创建、选择、重命名、删除、转移、导入、游戏加载及玩家设置保存入口；同步撤下旧会话，不再主动保存不确定的旧档案。正常的备份导出仍可用于读取现有有效档案；保护状态下缺失档案不能导出成虚构的初始档案。
- 锁定在本页面有效。重新加载并不是自动修复或恢复已经缺失的数据；建议先导出仍可读取的备份。未实现持久化隔离标记，未覆盖所有独立的显示偏好或目录记忆写入。
- ClassicGame 已进入 closing 或 mShutdown 时，SaveCurrentCheckpoint/saveCheckpoint 拒绝写入，ApplySettings/tankEvent 不再处理；fish-name 完成回调仅允许一次，已退休或屏幕/模型不匹配时忽略。
- 退休 UI 关闭鱼类命名对话框时直接丢弃旧完成回调。普通用户取消命名仍保留原回调语义。
- 以上 guard 是已知宿主回调及保存入口的保护，不宣称任意外部持有的 model/widget 引用都成为不可变或所有并发写入均被隔离。

## 关闭状态

SessionRetirement 增加 slowTasks、lastErrors 与每个退休任务的10秒提示定时器。定时器仅报告耗时过长，仍需等任务结算；任务完成时清理 timer，旧 timer 回调不影响新状态。ClassicAudioSession 在保持 Dispose 返回 resolving promise 的兼容契约下，记录 adapter/context close 异常；退休器纳入实际清理结果并在设置页显示提示。
关闭明确失败后依旧允许新一次可信用户点击；警告提示并非已经完全释放的保证。永不完成的外部 Promise 仍阻止重新加载游戏；没有危险的强制释放、自动重新启动或超时后并发新游戏。终结 pagehide 不保证浏览器在真实进程结束前运行完异步清理。
新增三语本地化及两个独立的状态区域，存储保护提示不会被普通关闭完成消息覆盖。

## 实际测试

- 新增14项：存档回滚7项、旧会话及鱼名回调3项、退休状态2项、音频关闭异常1项、档案界面1项。相关综合专项71/71。
- 精确独立父候选的存档回滚新测试2/7（两个原保护通过、五项失败）；三个旧会话断言、两个退休状态断言、一个音频状态断言均实际失败。typed error 相关断言同时验证新增 API 契约，不视作各自独立的运行时缺陷。
- 父 WinFish 1147/1152，最终1161/1166；父/最终 PopLib 425/425；两个仓库构建通过。原五项历史失败名称一致、新增失败0。原有 UI VM fixture 只补入真实新增导出，原测试断言未放宽。
- 8条首餐诊断记录哈希完全一致。未改变旧游戏自动玩家与测试阈值。

## 真实 Chromium 验收

Chromium 144.0.7559.96；最终单文件 HTML 160模块，4,287,933 bytes，SHA256 `bd406fa22fd0928d53bd258b09f58e3612ef546564757578ebfda3ae71985cb5`。
`classic-storage-retirement-browser.py` 使用真实 portable 客户端、真实本地合成 PNG/DOM/Canvas2D/AudioContext。仅控制特定故障边界：
1. 用可控 Storage 实现注入持续 selected-key 写入拒绝及回滚恢复拒绝。在活动游戏中合成档案重命名事件。回滚可验证时原画布、档案与选中玩家保留；不可验证时旧 canvas 实际退休、禁止启动和新建，警告持久存在，后续合成 create/boot/save 额外写入0。缺失档案的导出被拒绝。被拒绝的恢复并未恢复丢失的合成 Alice 档案，不宣称已经修好真实损坏数据。
2. 持有真实 AudioContext.close 的完成边界，实际浏览器计时 10.011s 后显示慢关闭提示，启动保持禁用；释放 gate 后实际 native close，renderer 释放，启动恢复且提示清除。
3. 实际 native close 完成后注入 reject，界面显示清理异常提示；context closeCalls=1，canvas 已销毁。此测试不是实际音频设备拒绝关闭。
三项通过，页面脚本错误0、外部网络请求0。首次浏览器测试慢关闭分支错误地在 DOM 退休之后查找旧画布，实际失败；只修正 QA fixture 为保留旧 canvas 引用，最终3/3；中间报告保留。
重新执行上一轮 actual retirement 3/3、boot-close 2/2、audio-owner 4/4、portable smoke 1/1，全部通过，均绑定最终 HTML SHA。真实退出事件/存储和音频故障的注入不等同于浏览器进程崩溃、实际磁盘或硬件异常。未加载商业资源。

## 软件渲染回归

最终核心编译后运行固定轨迹。两条短轨迹实际872 Update，Packed/RGBA各292/292，6轮CPU恢复，4/4图集释放，缓存0，严格验证退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `eb5b3fa6cce31f863ae293b86e202c7465fdd6a1e1edfb380e01ca01446bb146`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 已知限制及后续

原五项 Breeder 验收失败保留：seed2026 Legacy 首餐期望66实际未发生、Above期望9实际7（201 tick观察窗），Tank4-3/4-4/4-5 原Legacy玩家通关未过。未修改这些断言、玩法、随机数、关卡或输入策略。
当前可用归档未匹配25个锁定原版源码路径，真实 PixiJS 8.23.0 仍不可用；本轮未执行原版 Windows Board/C++、真实 GPU、HTTP/Electron/WebView 部署或商业资源验证。部分历史附件已过期，如需读取对应资料请重新上传。
自主选择同页面保护锁、同步补偿事务和10秒只提示不强制结束机制。后续宜优先完成持久化存档恢复提示、跨标签页冲突预防，或取得原版工程后回到五项 gameplay 独立原版对照；不要通过降低验收标准消除红色测试。

## 复现

恢复两个精确 Git bundle 及 gitlink，按说明分别构建框架/游戏；Node22.16.0、TypeScript5.8.3。裸模块导入和显式路径必须指向同一个实际框架 checkout。
```
npm run build
node --test tests/storage-rollback.test.mjs tests/classic-boot-close.test.mjs tests/session-retirement.test.mjs tests/classic-audio-session.test.mjs tests/backup-ui.test.mjs tests/save-backup.test.mjs tests/live-runs-profiles.test.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-storage-retirement-browser.py --html /new/portable.html --out /new/storage-retirement
```
浏览器测试需 Playwright 与 Chromium。固定轨迹由既有 native-font-shared-replay.mjs 执行，再用 native-font-shared-verify.mjs 与归档 Web 软件帧比较。证据包内含实际日志、父反向控制、中间失败、最终报告、原输入及 SHA256。
