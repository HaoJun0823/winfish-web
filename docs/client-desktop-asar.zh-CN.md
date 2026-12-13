# 桌面 ASAR 来源与归档传输实验门槛

本轮不修改游戏、宿主源码、存档、版本、依赖锁或发布配置中的目标格式。
本文件补充并更新上一阶段 docs/client-release-transfer.zh-CN.md 中桌面 pre-pack-only 的验收范围。

## 严格只读 ASAR

`tools/qa/verify-desktop-asar.py` 按 Electron ASAR 的 Pickle/JSON 结构读取一个有界归档快照（128 MiB，header 16 MiB，8195普通文件，目录深度32），不执行 Electron、第三方代码或安装包。格式依据：
- https://github.com/electron/asar#format
- https://github.com/electron-userland/electron-builder/blob/master/packages/app-builder-lib/src/asar/asar.ts

本应用没有生产 native Node 模块，故只允许 packed regular files；拒绝链接、unpacked entries/sidecar、重复 JSON 键、大小写冲突、不可移植路径、重叠/越界文件区间、未计入的 payload gaps 和尾部数据。此为严格应用专用子集，而非通用 ASAR 解包工具。具有合法去重范围、外置模块或其他格式的应用不一定能通过。存在 SHA256 integrity metadata 时检查文件 hash 和每个 block hash；允许无 metadata 的普通 packed 文件，因为身份由独立预期来源控制，不能当作 Electron 运行时 fuse/签名证明。

实际文件集合必须为 main.cjs、package.json、web/bundle-info.json 和独立投影出的所有 Web 文件。main.cjs 与提交 Git blob 字节一致；package.json 的 runtime entry、版本、名称及保留元数据与提交中的包装器匹配，允许 builder 省略 build/devDependencies/scripts 及将字符串 author 转为等价 name 对象，不允许未知运行时字段。当前严格元数据规则需在真实 builder 运行中验证是否涵盖实际转换。
Web 文件独立从 Git blob、外部固定 clean-build receipt 和锁定 npm tarball 推导；要求与原 staging proof、外部 manifest SHA 及 ASAR 内实际 manifest、文件字节一致。真实 PixiJS 缺失时无成功降级。CLI 可显式传 --asar 或从 builder output 中查找唯一 app.asar；已有文件必须稳定，不是对抗并发恶意替换的文件系统快照。

## 外层归档与发布门槛

Linux tar.gz / macOS ZIP：只读查找唯一普通 app.asar 成员、核对预期资源路径、拒绝链接或别名祖先、重复归档成员与外置 app.asar.unpacked，并计算内嵌 ASAR SHA256 与已验证 builder ASAR 对照。保留 macOS framework 等与 ASAR 路径无关的 native links；不验证这些 native 文件。完整外层归档的大小与 SHA256 在验证前后核对。
EXE、AppImage、DMG：只记录完整外层文件长度与 SHA256。当前不解包这些格式、不声称其内嵌 ASAR 已检查。桌面 target 总体 postPackWebPayloadVerified 仍为 false，因为至少一个外层格式没有内嵌检查；新增 postPackAppAsarVerified=true、appAsar、embeddedAsarVerifiedArtifacts 精确列出覆盖范围。

release-transfer seal 对所有五种 desktop target 要求 desktop-provenance.json，与已验证双 commit、build receipt、pre-pack stage report SHA、manifest、vendor、committed main.cjs 及确切外层文件身份匹配。新 scope desktop-asar-and-package-transfer；旧 pre-pack-only desktop receipt 不通过新严格门槛。assemble 验证同一范围，Linux/macOS 必须有相应 tar/zip 内嵌验证声明，Windows 无内嵌验证声明。依赖可信 build job/独立 CI output hash；不会把 JSON 自述当作第三方签名。Windows/Linux/macOS CI 在封装传输前运行新验证器，相关 report 单独上传；没有改变 tag 或远端发布动作。真实 CI、Electron 包装器与运行环境均须独立验证。

## 复现

```
python3 -B tools/qa/desktop-asar-test.py
python3 -B tools/qa/release-transfer-test.py
python3 -B tools/qa/verify-desktop-asar.py packaging/windows/release --target linux-x64 --proof /trusted/proof --receipt-sha256 <trusted-receipt-sha> --manifest-sha256 <trusted-manifest-sha> --expect-commit <winfish-sha> --expect-poplib <poplib-sha> --npm-cache /trusted/npm/cache
```

最后一项需要实际 staging proof、Electron-builder 产物和真实锁定 PixiJS tarball。测试工具使用独立合成 ASAR Pickle writer、合成锁和 vendor；合成 outer EXE/AppImage/DMG 不是可运行安装包。`desktop-asar-real-input-test.py` 在实际双重干净构建后，将真实编译文件与提交 wrapper 装入合成 ASAR，检查真实 non-vendor 文件并验证篡改拒绝；该测试只产生 partial report，fullProvenanceVerified=false，不能作为发布 proof。没有实际 Electron、Android、真实 GPU、原版 Board 或发布验收声明。
