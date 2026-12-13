# Classic 存档配额边界与恢复顺序实验候选

## 基线与范围

- WinFish-Web 父提交 `95ce08f01b89f3ccd1d9ee672ec75fa0175662d8`；PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`（不变）。
- 正式稳定版 v0.25.43、稳定源码 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`。不发布、不合并、不推送。
- 本轮生产修改限 `examples/classic/storage-coordination.mjs`、`main.mjs`、`src/gameplay/StorageTransaction.ts` 和两条三语错误文案。原 ProfileManager/Profile/SaveBackup/ClassicGame、游戏机制、存档/备份格式、自动玩家、渲染器及框架保持原样。
- 原 native Windows Board/C++、PixiJS、商业资源及目标宿主独立验收仍待闭环，未改变相关宿主策略。

## 1. 持久存储选择

父版本在启动阶段写入并删除一个 storage-probe key。若持久存储读权限正常、但没有多余配额或写权限，该探针仍会抛错，导致客户端选择空的临时 Map。已有档案未被实际删除，但 UI 显示为没有玩家，容易诱发误操作。持久恢复日志也被隐藏。
本轮 `openClientStorage` 改为只读检测，读取 length 与 probe key，不写入、不删除。可读存储即使已满/拒绝写入仍留在原存储中；正常保存操作报告自己的写入错误。只有获取 storage 或只读探针失败时继续使用原显式 transient fallback（不声称可读取的个别键一定被探针覆盖）。
原有 Web Locks 选择与协调契约不变：支持接口则排队、请求拒绝则 fail closed；无接口则显式兼容模式；transient 不占共享锁、不写持久日志。

## 2. 日志空间开销与无效写入

- `StorageTransactionJournal.begin` 可选接口返回 boolean。false 表示已验证且没有变化，无需 finish/abandon。此接口为当前浏览器可选 journal 所有，未包装的普通 storage caller 保留原写入/回滚顺序。
- 写前仍检查全部目标键及原始值；写入锁、未完成日志或外部冲突不能通过 no-op 绕过。验证之后只把 before != after 的键纳入日志与执行列表；回滚仅针对实际尝试的 changed keys。没有改变真实变化键的原有提交顺序。
- 选中同一玩家、导入序列化值完全相同的备份，可在容量恰好用尽时不写入；不宣称语义相同但不同 JSON 序列化也一定省略。备份的 shared records 只在实际数据变化时进入日志。
- v1 recovery journal 格式不变，允许读取上一版本含有 no-op 行的日志。新日志序列化字符串的 4*1024*1024 UTF-16 code unit 上限保持不变。超限或未产生 marker 的 QuotaExceededError/NS_ERROR_DOM_QUOTA_REACHED 明确提示空间不足；保留底层 cause，原通用非 quota 错误仍保留原始异常。
- 日志已写入后抛错仍保持 fail closed，不将其误报为无记录的空间拒绝。原 journal readback、第三值拒绝及 uncertain rollback 保留规则继续生效。
- 原始存档较大时，可能没有空间持久化完整 before/after 日志，此时拒绝事务（包括删除/重命名）。本轮不擅自删除日志、其他档案、目录偏好或全站数据，不提供非日志的危险删除绕行。仍需备份并由用户/宿主释放足够存储空间。

## 3. 恢复顺序与配额

父版 restore 固定逆序，rename 的旧档案可能在移除新档案之前被重新创建。在总最终数据可装入配额的情况下，仍可能因为中间占用而失败。
本轮在确认整个 journal 的所有当前值均属于 before/after 后，按 estimated entry size delta 从小到大恢复；同一 delta 保留逆序 tie break。先执行本事务本来就应删除/缩小的键，再进行增长恢复。每个实际恢复操作再次核对日志和目标原始值、写后读回；全部成功才清理日志。
尺寸估计按 JS 字符串 key/value 长度计算，不是浏览器实际 quota 公式或精确字节数。不同宿主的计费、压缩、并发非协作写入、磁盘故障可能导致恢复依旧失败。若 quota 错误后读回并非 before，则提示日志已保留，可释放空间后重试；已成功恢复的部分可由新尝试继续识别。若外部数据不在事务 before/after 集合中，恢复前拒绝所有写入。未新增强制清理或日志自动放弃。
页级锁与日志机制仍不是跨进程/非协作客户端的数据库 ACID 或断电耐久保证。原生同源 gate 未闭环时不把受控锁调度认定为真锁通过。

## 4. 验收

- 新增配额测试10/10，相关存档/档案 UI 综合69/69。
- 独立精确父源码运行八项不依赖新导出的断言：2通过、6实际失败（同一玩家 no-op、相同备份、紧凑日志、具体 quota 诊断、满额 rename 恢复、quota 恢复提示/重试）。新 openClientStorage 测试验证新增 helper，不将父缺失 API 当作独立运行时缺陷。实际父客户端浏览器三项反向场景均失败。
- 最终 WinFish 1187/1192，PopLib 425/425；父全量计数来自上一轮实际验收证据1177/1182及425/425，本轮重新构建独立父并执行新增反向控制。原五项历史 gameplay 失败名称完全一致，新失败0；8条首餐诊断 SHA256 完全一致。
- 真实 VM fixture 增加 openClientStorage 注入，旧断言不放宽。
- 复跑实际生产写入序列的中断模拟工具：create/select/rename/delete/transfer/import 六类操作18/18精确恢复，12个完整状态允许保留，6个半完成状态拒绝保留。上一轮19个中断点中的一个在 import 场景因跳过相同 leaderboard 值而消失，不是移除测试场景。
- 新 `storage-journal-cap.mjs` 测试序列化上限 4,194,303/4,194,304/4,194,305 code units，前两项完成写入且清理日志，超限一项0写入；超过 cap 的相同值 no-op 也为0写入。使用合成 raw storage payload，不宣称该大小的商业玩家存档可正常加载，也不是浏览器磁盘配额测量。

## 5. 实际 Chromium

Chromium 144.0.7559.96，最终 portable 161模块、4,319,348 bytes，SHA256 `4098541dd7b7d01f286ac6770c41dc91d65d798530d407df0f9bfc8872699e7a`。
新增 `classic-save-quota-browser.py` 在实际 standalone UI 内安装受控 Storage，按 key/value 字符长度限制容量：
1. 已满启动：保留原 Alice（642 shells），读取导出实际 JSON Blob 证实数据正确。启动0次 storage mutation，rename 所需 journal 被拒绝，原档案不变、无新档案或 journal。
2. 已满恢复：合成已完成 rename 但仍有 marker 的状态，容量恰好为现有占用；恢复先删除目标 Carol，随后精确恢复 Alice，完成并清理日志。
3. 恢复失败重试：旧值需要更多容量，第一次提示空间不足并保持保护；测试释放一项非存档 fixture 数据后再次点击恢复，旧值精确一致，日志清除。
最终3/3；页面脚本错误0、外部网络请求0。精确父 standalone 三场景都因只读可用但写探针失败而错误切换 transient，实际失败。首次候选两场通过、满额启动场景的 rename fixture 未展开 Manage players/未经过真实选择，断言未得到预期状态；保留中间日志与 traceback，修正浏览器操作并实际点击，生产代码不变，最终通过。
本轮复验上一轮受控存档协调4/4、storage-retirement3/3、portable smoke1/1。最终报告均绑定同一 HTML SHA。未在本轮重新运行其他非存档专项（完整音频所有权/会话切换 GPU 验证）；未宣称新 GPU/原版结果。
原生同源锁 gate 再次执行，http://127.0.0.1:43191/winfish.html 被 Chromium 环境 ERR_BLOCKED_BY_ADMINISTRATOR 拒绝，exit2，未执行 native lock handoff。未放宽环境策略、CSP 或宿主安全限制。实际 Android WebView/Electron 存储容量及持久化仍未验收。

## 6. 软件回放

两条固定短轨迹实际872 Update，Packed/RGBA各292/292，6轮 CPU 恢复，4/4共享图集释放，缓存0，严格验证退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `d4f5e978c222cb72afb4934415d55d5d20869aeeb48379841f76b8e5fb028d65`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 7. 未完成及后续

五项历史 Breeder 失败保持原样：seed2026 Legacy 首餐历史66实际未发生，Above历史9实际7（201 tick 观察窗）；Tank4-3/4-4/4-5 Legacy 自动玩家原通关验收仍失败。未修改断言、玩法、输入策略或算法。
可用本地归档没有匹配25个锁定原版源路径，真实 PixiJS 8.23.0 不可用；本轮未执行原版 Board/C++、真实 GPU、商业资源、目标宿主或真实磁盘耐久验收。部分历史附件已过期，如需重新读取相应资料请重新上传原文件。
自主选择保持 v1 日志格式、可读持久存储与原保护门槛，省略完全相同写入和优先释放本事务内应释放的容量。未实现真实浏览器剩余 quota 估算、未知日志独立导出/修复工具，无法保证所有配额约束下都能完成恢复。
下一阶段优先审计恢复日志导出和明确只读故障诊断；原生同源/目标宿主必须在允许访问同源服务的环境中独立复验。若取得完整原版工程，优先恢复原版 Board 五项历史差异对照。

## 8. 复现

精确恢复双 bundle 及 gitlink，裸模块导入与显式 framework 路径应解析至同一实际 checkout；分别构建框架与游戏。Node v22.16.0，TypeScript Version 5.8.3。
```
npm run build
node --test tests/storage-quota.test.mjs tests/storage-coordination.test.mjs tests/backup-ui.test.mjs tests/storage-rollback.test.mjs tests/save-backup.test.mjs tests/live-runs-profiles.test.mjs
node tools/qa/storage-journal-cutpoints.mjs
node tools/qa/storage-journal-cap.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-save-quota-browser.py --html /new/portable.html --out /new/quota
python tools/qa/classic-save-coordination-browser.py --html /new/portable.html --out /new/native-lock
```
浏览器工具需 Playwright 与 Chromium。证据包包含实际日志、父反向控制、中间失败、最终报告、固定轨迹与 SHA256 清单。
