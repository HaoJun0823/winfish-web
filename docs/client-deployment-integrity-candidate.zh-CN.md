# 部署完整性与宿主独立验收实验候选

## 1. 基线与范围

WinFish-Web 父提交 `2369bf7b97e9f5bd4016b69eaea029ff084edd04`；PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`（不变）。正式稳定版 v0.25.43，稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，不发布、不合并、不推送。本轮生产变化仅为打包脚本、完整性清单及 Android/static-site 构建流程的离线验收门槛。整个 WinFish src 树、examples 运行客户端、Android Activity、Electron wrapper、游戏机制、存档格式、原版输入、依赖锁及正式版本均不变。

## 2. 安全部署替换

父 `stage-client.mjs` 先 rm(destination) 再复制模块、许可证，且目标 allowlist 只检查 lexical path。实际反向控制在独立临时目录中复现两项：
- 已有部署在复制期间遇缺失 Pixi license，父代码删除原 manifest 后失败；候选保留原部署，验证仍通过。
- 允许路径的 packaging/windows 是指向外部测试目录的 symlink/junction 时，父代码删除外部 sentinel 并完成复制；候选拒绝路径且 sentinel 保留。测试未涉及用户真实文件。

新实现仅接受原三类 staging destination，canonicalize repo 后逐级检查目标父目录/目标不是 symlink、junction 或非目录。必需输入预检为普通文件；复制树拒绝源符号链接。用同一父目录下 mkdtemp 的 candidate 构建并完整验证，再将旧目录改名保存到 workspace/previous、安装 candidate；安装失败尝试恢复 previous，若回滚失败保留 workspace 并报告旧文件位置。复制阶段失败不触及旧部署。成功安装后清理 workspace。缺少必要 license（含 PopCap notice）、无法注入 CSP、缺失文件、非可移植路径或大小写碰撞时拒绝候选。未放宽原 CSP 或宿主安全策略。
边界：这是单次构建的保守替换与补偿机制，不是文件系统跨目录的崩溃原子事务。未测试进程被强制终止、磁盘损坏、并发恶意路径替换、或第二次 rename/回滚 rename 的故障注入。并发构建同一个目录不在保证范围内。

## 3. v2 清单与独立读取验证

新增 scripts/client-integrity.mjs，bundle-info.json 保留 version/files/originalAssets/sha256Wasm，并增加 manifestVersion=2 与排序的 entries（path、bytes、sha256）。files 不计 manifest 自身。三种 staging target 应产生相同 manifest。要求核心入口、框架、Pixi、WASM、四份许可证存在；验证实际文件集合与记录完全一致、SHA256/长度相同、WASM身份及两个入口 HTML 相同。限制8192文件、单文件512 MiB、文件总量1 GiB、manifest 8 MiB，拒绝非便携路径、链接和旧备份文件名等。文件路径/扩展名过滤不是内容许可证审查，不能证明任意伪装文件不含商业素材。

新增 tools/qa/verify-client-package.py，仅用 Python 标准库，只读检查：
- stage: staged web 文件树。
- desktop: 已解包 Electron application root，检查 package.json 的 version、main.cjs 存在及 web payload。
- apk: ZIP 中 assets/web/，检查 WASM 为 STORED，拒绝重复、危险路径及非普通 web 文件。
- static-tar: 静态站 tar/tar.gz，拒绝链接、路径穿越和重复成员。
不提取或执行 archive 内容。版本显式指定；manifestSha256 可从可信外部记录传入，绑定预期清单。若不传 pin，仅证明文件与当前 manifest 自洽，不证明真实性；测试实际演示重写模块和相应 manifest 后无 pin 可通过、原 pin 拒绝。该工具不校验 APK 签名、dex/AndroidManifest 的版本、Electron 二进制/签名、main.cjs 字节或实际运行行为。CI 仍使用原 apksigner verify，并在 APK 及静态 tar 上传前增加预先取得的 manifest SHA gate。没有修改 release/publish 逻辑；本轮只验证 YAML 和两段 bash -n 语法，未实际运行 GitHub Actions。

## 4. 实际验收

Node 新增10/10（多 target 一致性、旧部署保留、成功替换、目标/父路径链接、缺失/额外/修改文件、版本/pin、伪造清单、license/CSP 及非便携路径）。相关 client-display 共20/20，独立父反向2项均真实复现，最终两项保留行为通过。
WinFish 全量1230/1235（父1220/1225，引用上轮实际证据）；PopLib425/425。两仓库构建通过；原五项 Breeder 失败名称相同，新增失败0，八条首餐轨迹 SHA256 相同。

工具 tools/qa/client-package-audit-test.py 在独立临时 fixture 中使用实际编译后的 WinFish/PopLib dist 和真实许可证、客户端模块；仅缺失的 Pixi vendor 以显式标注 SYNTHETIC QA PLACEHOLDER 的不可运行占位替代，不写入真实仓库 node_modules、不交付伪造 APK 或发行包。
实际三类 staging 清单完全相同，375个文件，manifest SHA256 `6ab820cc98d00668b3c28635133fb5355294788f9f5bf136fe170886efa8962b`（仅合成 fixture 身份，不是正式发行包 pin）。
独立 package verifier 20/20（包括实际 tar -czf 命令产物、静态 tar、APK布局 ZIP、已解包桌面布局；错误版本/pin、模块篡改/缺失/额外、压缩WASM、重复条目、路径穿越、链接、伪造清单及桌面版本错误）。其中8个预期通过，12个预期拒绝。没有构建 Android APK 或 Electron 可执行程序；这些是结构/字节完整性测试。
独立 tools/qa/android/run-file-gates.py 真实 JDK 编译生产 FileOperationGate/ExportPayload 并执行两组测试，14/14、17/17；报告含源码 SHA256。缺少 JDK 时 exit2，编译/测试失败 exit1，不宣称 Android 实机通过。CI Android job 在构建前加入此 JVM gate。

## 5. 运行时回归

本轮重新编译 portable HTML，162 modules，4,349,912 bytes，SHA256 `f56a0c2c50301424fc07231449cba6f0f59b14a2837a894538bf5c771cfe4258` 与父候选逐字节相同；Chromium standalone 启动测试通过（不含原版游戏资产或 GPU）。
两条固定短轨迹实际872 Update，Packed/RGBA 各292/292，6轮CPU恢复、4/4共享图集释放、缓存0，严格验证退出0。原五项历史 gameplay 差异及首餐轨迹未变。
本轮未重新执行整场 9475 帧胜利轨迹：纯打包/验收工具变更，运行客户端、框架及 portable bytes 不变。上轮实际完整轨迹记录（9475/9475 Packed/RGBA，28422 Update、47/47 checkpoints、成功通关）仅作为归档参考，非本轮新结果；报告 SHA `b2cc843ead83b6f9dca58ad8a4f2061b28fea15f8ade0ecbb21f93d5d8d33b43`。证据包 reference/current/full44* 为父候选原始记录。

## 6. 当前阻塞与后续

正式 staging 实际尝试在预检处拒绝，原因是锁定 PixiJS 8.23.0 的 dist/pixi.mjs 缺失。Android SDK、Gradle、Electron runtime 未安装；未运行真实 APK/SAF/WebView、Electron/HTTP 部署、原生同源 Web Locks、GPU 或原版 C++ 对照。未把合成布局 fixture 当成可玩部署包或签名验收。部分历史附件已过期，如需恢复相应原版参考需重新上传。
自主选择只改打包和离线验证边界、不修改运行时；增加 v2 manifest、四份必需 license 与有界文件清单，旧 v1 manifest 不被新严格 verifier 接受。没有新发布、签名或自动删除用户文件。后续优先在具备真实依赖/SDK 环境执行同一 verifier、APK 构建与实际宿主测试；原版 Board 仍需锁定完整 C++ 源码及参考输入。

## 7. 复现命令

恢复精确双 Git bundle 和 gitlink，先构建 poplib-web 与 WinFish（Node v22.16.0，TypeScript Version 5.8.3）。
```
npm run build
node --test tests/client-integrity.test.mjs tests/client-display.test.mjs
python3 tools/qa/android/run-file-gates.py
python3 tools/qa/client-package-audit-test.py --out /new/audit
# 以下需要真实已安装的 Pixi 依赖，禁止以合成 fixture 作为发布输入：
npm run stage:client -- release/static-site
python3 tools/qa/verify-client-package.py release/static-site --kind stage --expect-version 0.25.43
tar -czf /new/site.tar.gz -C release/static-site .
python3 tools/qa/verify-client-package.py /new/site.tar.gz --kind static-tar --expect-version 0.25.43 --manifest-sha256 <trusted-stage-manifest-sha256>
python3 tools/qa/verify-client-package.py /new/app.apk --kind apk --expect-version 0.25.43 --manifest-sha256 <trusted-stage-manifest-sha256>
python3 tools/qa/verify-client-package.py /new/extracted-app --kind desktop --expect-version 0.25.43 --manifest-sha256 <trusted-stage-manifest-sha256>
```
外部 pin 应在打包前从可信 staging 输出取得，不能从待验证归档自己取得后声称已认证。证据含实际测试日志、父反向复现、合成布局审计、JVM验收、Chromium启动、短轨迹、新旧结果与 SHA256。
