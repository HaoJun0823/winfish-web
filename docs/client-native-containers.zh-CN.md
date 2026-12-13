# 原生安装包内嵌 ASAR 只读验证实验门槛

本实验继承 desktop-asar 的独立源码、编译输出、锁定 PixiJS 与宿主入口验证。稳定 v0.25.43 不变。本文件更新先前文档所述 EXE/AppImage/DMG 仅绑定外层字节的可选验收范围。

## 支持子集与工具

`tools/qa/native_container.py` 是独立只读解码适配器。必须由调用者提供可信完整 7-Zip 程序路径以及从可信外部记录取得的 SHA256。不是 7za 的有限格式承诺；不能仅凭同名程序认定可信。每次启动前、验证后核对工具文件身份；动态库/运行环境仍须调用者信任。本机没有真实 7-Zip，不能将测试替身当作实际解码器。

- Windows x64 portable：要求 MZ 容器、7-Zip NSIS decoder、唯一 app-64.7z（根或 $PLUGINSDIR），验证嵌套 7z 魔数；只接受唯一 resources/app.asar。
- Linux x64/arm64 AppImage：仅 type 2、64位小端 ELF、对应机器架构。根据 section-table end 与最后 section end 计算 runtime 使用的文件系统偏移，并检查其他 file-backed sections/segments 不跨界。检查 SquashFS v4 superblock、bytes_used 与有界零填充尾部；不扫描魔数、不执行 --appimage-offset/--appimage-extract。将精确文件系统区间复制到固定临时文件，再使用 SquashFS decoder。
- macOS DMG：要求 UDIF koly 尾部；7-Zip Dmg decoder 必须列出唯一 .hfs/.hfsx 卷，经 HFS/HFSX magic 检查后使用 HFS decoder。只接受 .app/Contents/Resources/app.asar。不支持 APFS、多卷或无法解析的镜像，不挂载。
- 保留上一阶段 Linux tar.gz/macOS ZIP 的 Python 标准库只读验证。

参考格式与工具文档：
- https://www.7-zip.org/ （完整 7-Zip 解包格式）
- https://github.com/AppImage/type2-runtime/blob/main/src/runtime/runtime.c （ELF 边界计算）
- https://github.com/AppImage/AppImageSpec/blob/master/draft.md （type2 格式）
- https://github.com/electron-userland/electron-builder/blob/master/packages/app-builder-lib/templates/nsis/portable.nsi （portable NSIS；当前上游说明不是本项目锁定版本的实际产物证据）

只解析明确的 UTF-8 7-Zip technical listing；禁止重复属性、大小写路径冲突、路径穿越、歧义 ASAR、外置 unpacked、链接/加密的选定成员或祖先。使用显式 -t 格式、单一精确成员选择、禁用 wildcard、-- 停止参数解析、-so 输出数据，不将 archive 内路径用作文件系统输出路径。临时文件名固定，退出清理。stdout/stderr 并发读取、大小有界、非零退出或诊断均拒绝、单次命令180秒（调用者内部可配置1–600）。外层4GiB、嵌套1GiB、ASAR128MiB、listing16MiB/100000条限制。核对所有内层的精确字节及最终 ASAR SHA256、外层文件验证前后不变。

严格子集并非通用归档解析器或安全沙箱。实际 7-Zip 版本、各格式 listing/成员名、压缩器及元数据差异仍需真实 runner 验证；遇到未支持结构 fail closed。技术文本 listing 依赖可信 decoder 的准确转义/分类，不能代替完整文件系统结构的安全证明；本工具不声明 native 文件、原生 launcher 实际选择的 payload、签名或运行行为已证明。要求稳定离线输入，非对抗并发恶意替换。

## 可选严格验收

在实际 `verify-desktop-asar.py` 命令上加：
```
--native-reader /trusted/7zz --native-reader-sha256 <trusted-reader-sha256>
```
原有完整 proof、commit、manifest pin、真实 npm tarball 输入仍必需；缺真实读取器或锁定依赖返回 blocked/exit2，错误格式/身份/内容/解码返回失败，不自动获取工具、不降级成外层哈希通过。每项 artifact 记录外层 hash、真实嵌入成员名、decoder 身份及两阶段 containerChain。`allContainerAsarsVerified` 仅在该目标全部发行格式都有嵌入 ASAR 证据时为 true。此前默认 scope 仍允许部分覆盖，报告如实区分，不自动升级 CI 默认门槛。

`release-transfer.py seal ... --require-native-containers` 要求该 desktop target 完整覆盖；`assemble ... --require-native-containers` 要求所有成功的 desktop jobs 完整覆盖。原有 trusted needs/output pins 不变。receipt 记录 per-artifact reader 与 containerChain，核对格式、ASAR identity、文件集合及完整覆盖布尔值。Web/Android 验收不变；strict seal option 仅用于桌面。严格 assemble 不改变原 source-only/部分平台成功策略。CI 增加离线合同测试，但**未启用真实 native decoder 的默认强制门槛**，待实际各平台解码验收后再决定。

## 测试与复现

```
python3 -B tools/qa/native-container-test.py
python3 -B tools/qa/desktop-asar-test.py
python3 -B tools/qa/release-transfer-test.py
```
测试 subprocess 是明确标注 SYNTHETIC 的协议替身，不是 7-Zip。真实执行了生产 bounded_command、路径/类型/偏移量检查、内层/外层哈希、来源 verifier、seal 和 inspect/assemble。真实系统 ELF header 配合合成 SquashFS superblock 的测试不等于实际 AppImage 解码。测试不执行待验 EXE/AppImage/DMG，也不将伪造依赖带入真实仓库。真实部署必须提供可信真实工具、锁定原始 PixiJS tarball、实际 Electron-builder 产物和完整 proof；详细原始参数见 docs/client-desktop-asar.zh-CN.md。未验收真实宿主、GPU、原版 C++、CI 或发布。
