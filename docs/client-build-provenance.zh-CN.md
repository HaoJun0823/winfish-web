# 源码身份与可复现便携版构建

本实验工具不发布正式版本，不改变游戏源码、存档或宿主权限。

## 源码包

`scripts/archive-client-source.py` 从 WinFish HEAD 和 PopLib HEAD 的实际 Git blob 生成源码 ZIP，验证 PopLib 与提交中的 gitlink 一致。版本取自提交中的 package.json，不取工作树；保留所有 regular tracked blobs，不受 export-ignore/export-subst 影响。拒绝额外 gitlink、非普通文件、路径大小写冲突及超限输入。source-identity.json 记录双提交、树对象、Git blob 和 SHA256；固定 ZIP 顺序、时间、权限，使用固定压缩级别。不同 Python/zlib 实现可能产生不同压缩字节，不承诺跨工具链压缩一致。已有不同输出拒绝覆盖。

```
python3 scripts/archive-client-source.py /new/source --expect-commit <winfish-sha> --expect-poplib <poplib-sha>
python3 scripts/archive-client-source.py --verify /new/source/WinFish-Web-0.25.43-source.zip --expect-commit <winfish-sha>
```

验证器直接与可信本地仓库中选定提交的实际内容核对，不是只检查 ZIP 内自称的身份。SHA 不等同于签名。

## 双重干净构建

先初始化精确 submodule；使用可信已安装且版本与两个提交的 package.json/package-lock.json 一致的 TypeScript（默认 node_modules/typescript，亦可显式提供目录）。Node 与该 TypeScript 安装必须由调用方信任。

```
python3 tools/qa/verify-reproducible-build.py --out /new/proof --typescript /trusted/typescript --expect-commit <winfish-sha> --expect-poplib <poplib-sha>
python3 tools/qa/verify-build-receipt.py /new/proof --expect-commit <winfish-sha> --receipt-sha256 <trusted-receipt-sha>
```

工具从提交的 blobs 写入两个独立临时目录；编译框架、复制框架自带资产、重新生成本地化及版本模块并核对提交内容、编译游戏、生成 portable HTML。没有读取旧 dist 或执行 npm 网络安装。比较两个 dist 全部文件路径、长度与 SHA256，并精确比较 HTML 字节。可选 `--compare-existing /path/to/portable.html` 同时核对工作树内两个 dist 和指定 HTML，拒绝陈旧或额外输出。报告记录实际 Node 可执行文件 SHA256、TypeScript 包文件清单 SHA256、Python/zlib 版本、源码包身份与输出哈希。临时构建目录在结束时清理，不改原仓库源码或 dist。输出目录必须为新目录。

独立 receipt 校验可验证源码 ZIP 与选定 Git 对象、HTML 字节、编译器清单及报告字段；不能证明报告的执行声明真实发生，不能替代实际双重构建或可信签名。编译器清单不是 npm registry 签名验证。当前只针对便携版（Canvas2D）及 TypeScript 输出，不是实际 Pixi、APK、Electron 二进制、跨 OS 可复现或设备验收。

CI web job 对实际待上传 portable HTML 和两个 dist 进行 clean rebuild compare；proof 单独作为 workflow artifact 上传，原发布步骤不变。静态站/APK 的前一阶段完整性清单检查保留，不宣称完成它们与所有依赖的源码构建证明。现有游戏历史失败门槛不放宽。
