# 部署来源绑定验收

本实验工具在既有 bundle-info.json v2 之外增加独立来源核验。它不改变部署清单格式、游戏机制、宿主权限或正式版本。

## 核验输入及信任边界

- 精确 Git checkout（WinFish 与 PopLib gitlink），调用者提供两个完整预期 commit。
- 已由 `verify-reproducible-build.py` 生成的 proof 目录（源码 ZIP、便携 HTML、receipt.json、TypeScript 清单），提供从可信记录取得的 receipt SHA256。
- PixiJS 的原始 npm tarball（`--pixi-tarball`），或者包含原始 tarball 的 npm cache（`--npm-cache`）。从提交中的 package.json/package-lock.json 取得固定版本与 canonical sha512 SRI，逐字节核对压缩包。不信任安装目录的 version 字符串，不自动下载、不执行 package scripts、不提取 tarball。缓存路径由 SRI 推导，取到内容后仍独立验证哈希。缺失原始锁定包返回 exit2（blocked），内容不符/无效结构返回 exit1。
- 待检查的 staged web tree、static tar、APK web payload、解包后的 desktop web payload。可传原 staging manifest 的外部 SHA256 进一步绑定具体打包结果。

`verify-stage-provenance.py` 从实际 Git blob 与 receipt 记录独立推导每个应部署文件：
1. examples/classic、examples/resources 的合法代码文件及两仓库许可证取自提交对象；CSP 注入后的两个 HTML 入口由独立规则生成。
2. WinFish dist 与 PopLib dist 中实际应部署文件的长度及哈希取自已固定 receipt，排除未部署声明文件等。
3. PixiJS dist 的 JS/MJS/WASM 及 LICENSE 取自通过锁定 SRI 校验的 npm tarball。严格检查 npm package name/version、重复/非法路径、非普通成员及大小限制；拒绝缺失必要文件。

先检查原 v2 清单和归档结构，再比较实际完整文件集合及每一项长度/哈希与上述独立投影。不允许多余文件、遗漏文件或重写本地 manifest 后混入错误源码、过期 dist、错误 vendor、修改 CSP 或许可证。报告列出每个文件的 origin 与来源身份。验收对象应是稳定的离线构建产物；不是对抗并发恶意替换的文件系统快照。没有改变 stage-client 的开发模式；严格来源验收由独立工具和 CI gate 显式执行。

## 使用

```
python3 tools/qa/verify-stage-provenance.py release/static-site --kind stage \
  --proof /trusted/proof --receipt-sha256 <trusted-receipt-sha> \
  --expect-commit <winfish-sha> --expect-poplib <poplib-sha> \
  --pixi-tarball /trusted/pixi.js-8.23.0.tgz
```

同样支持 `--kind static-tar`、`--kind apk`、`--kind desktop`，`--manifest-sha256` 可指定预先固定的清单哈希。CLI 必须验证完整 vendor，不提供忽略真实依赖的成功选项。仅 QA 内部可单独比较真实非 vendor 投影，并明确标为部分证据。

CI web job 在 clean build proof 完成后固定 receipt SHA，使用 npm ci 的本地缓存验证 stage 及静态 tar 两次，生成独立报告并上传完整 proof 输入；不改变 release 发布逻辑。实际 APK/Electron 生成、签名、运行及供应链其他依赖尚不在这一 gate 的证明范围内。外部 receipt SHA 只是绑定记录字节，并非签名或实际执行证明。需要可信工具链或重跑 clean builds；锁文件由可信源码提交提供。本工具仅验证被部署的 Pixi standalone 分发，不验证其源码构建、全部 npm transitive dependencies 或 GPU 行为。

## 测试

`python3 -B tools/qa/stage-provenance-test.py` 使用隔离的合成 Git、receipt 与 npm lock/tarball，经实际 stage-client 构建布局，覆盖原清单自洽但来源错误的情况。合成依赖不代表真实 PixiJS，不得用于正式部署。

在真实依赖尚未获得时，可运行 `python3 -B tools/qa/stage-provenance-real-input-test.py --out /new/partial --proof /trusted/proof --receipt-sha256 <sha> --expect-commit <sha> --expect-poplib <sha>`。先构建当前两仓库 dist 并完成 clean build proof；该 QA 在独立目录复制真实编译输出和提交文件，使用明确合成 vendor 只比较非 vendor 投影，且真实锁拒绝合成 tarball。报告 `fullProvenanceVerified=false`，不是正式部署通过记录。
