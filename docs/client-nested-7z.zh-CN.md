# Windows 嵌套 7z 实际解码与独立交叉验证

本实验在既有原生容器验证之上增加独立的 libarchive 7z 读取路径。稳定版、游戏代码、宿主代码、依赖锁、默认发布工作流不变。

## 真实解码器与适用范围

`tools/qa/verify-nested-7z.py` 只读检查已经取得的 `app-64.7z` 等嵌套 7z，不解码外层 NSIS，也不执行 EXE。显式指定可信 libarchive 动态库的普通文件路径和外部可信 SHA256；加载前后核对库文件身份。动态加载会执行库代码，调用方必须信任该库及动态依赖。不能把从未知库本身计算的 hash 当作可信供应链证明。实际解码 ABI 及其他操作系统需独立验证。

通过 ctypes 调用 libarchive 真实 7z decoder (`archive_read_support_format_7zip`)，验证 archive magic 和实际 format。打开文件描述符，逐成员读取数据到 EOF；检查返回码/声明长度，拒绝 decoder warning/error、已报告的加密、链接、非普通文件、重复或大小写冲突路径、非法路径、外置 ASAR sidecar、多个 ASAR、非目录祖先。只对选定 ASAR 累计 SHA256，但实际读取全部普通成员，使解码器能够检查它们已有的 CRC。若归档没有相应 CRC，则不宣称独立鉴别全部非 ASAR 内容。最后核对唯一 ASAR 的长度、hash、外层归档 hash 与库文件未变化。
限制：压缩输入1GiB、全部声明展开数据2GiB、100000成员、ASAR128MiB；读取缓冲1MiB。只允许当前 Windows packed-file 应用布局。不是通用 7z 解包器或安全沙箱；不证明原生 launcher 实际选择该 payload、原生文件来源或签名。要求稳定的离线输入，非对抗文件系统竞态。

独立使用：
```
python3 -B tools/qa/verify-nested-7z.py /trusted/app-64.7z \
  --library /trusted/libarchive.so --library-sha256 <trusted-library-sha256> \
  --asar-bytes <verified-asar-length> --asar-sha256 <verified-asar-sha256>
```
ASAR 长度和 hash 必须来自独立可信的上一阶段来源验收。独立命令不读取/证明 pre-pack receipt。库不存在返回 blocked/exit2；内容、格式、身份错误失败。直接 CLI 有尺寸限制但不提供进程总时限；组合调用经 bounded_command 设置时限与输出上限。

## 与现有 NSIS 路径结合

在真实 `verify-desktop-asar.py --target windows` 的完整参数上追加：
```
--native-reader /trusted/7zz --native-reader-sha256 <trusted-reader-sha256> \
--nested-7z-library /trusted/libarchive.so --nested-7z-library-sha256 <trusted-library-sha256>
```
仍须真实锁定 PixiJS、来源 proof、实际 builder ASAR 和实际 EXE。主读取器按既有逻辑读取 NSIS 和嵌套 7z，然后使用独立 libarchive worker 对相同真实嵌套文件解码。两者的成员路径、嵌套文件身份、ASAR bytes/hash 均须匹配；独立验证失败时不允许回退为单 decoder 成功。该选项仅适用于 Windows，必须与 native-reader 同时使用。原默认路径、AppImage/DMG 规则未修改。
报告 `containerChain[0].independent7z` 保存真实 decoder library hash/version、嵌套归档、选定 ASAR 身份、成员数及展开总量。release-transfer 的 seal/assemble 共用证据校验，拒绝与原链条或 ASAR 不一致的附加记录。双 decoder 仍是可选增强，不新增默认 CI 强制依赖。

## 实际测试

```
python3 -B tools/qa/nested-7z-test.py --library /trusted/libarchive.so --library-sha256 <trusted-library-sha256>
```
测试 writer 使用同一系统 libarchive 生成实际压缩归档，再由生产 reader 实际解码 LZMA2、LZMA1、Deflate、Copy。包含同长度 ASAR 篡改重压缩、非 ASAR 数据修改后 CRC 拒绝、截断、Unicode、非法路径、重复、链接、外置模块、错误 pin 和独立 worker 合同。合成 NSIS 协议替身可以返回真实嵌套压缩文件，但外层不是真实 EXE、主读取器不是真实 7-Zip；独立解码能够拒绝该替身误报正确 ASAR 的情况。

`desktop-asar-real-input-test.py` 可额外指定上述两个 libarchive 参数，使用实际 WinFish/PopLib 编译模块、已提交 wrapper 和真实非 vendor staging 文件，构造明确合成 ASAR/vendor，再对它执行实际 7z 压缩/解码及重压缩篡改检查。仅保存标注 QA 的真实压缩归档及部分报告，`fullProvenanceVerified=false`；不是可运行或发布安装包。
真实 libarchive 3.7.4 本机执行通过。缺少完整 7-Zip、真实锁定 PixiJS 8.23.0 原始包和 Electron-builder 产物，真实 NSIS 外层、AppImage/DMG、原生宿主、真实 GPU、Android/CI/原版 C++ 验收仍未完成。
