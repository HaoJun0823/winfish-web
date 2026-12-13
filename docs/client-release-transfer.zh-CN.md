# 原生部署来源与发布传输门槛

本实验不发布新版本，不修改游戏、存档、原生权限、依赖锁或原有各平台打包配置。

## 原生打包

`tools/qa/prepare-native-client-proof.py` 对已经正常编译、staging 的 Android/桌面 Web tree 运行上一阶段的两次干净构建与实际部署来源核验。必须提供完整 WinFish/PopLib commit、真实锁定 PixiJS tarball 或 npm cache、可信已安装 TypeScript。缺失实际锁定 tarball 返回 blocked/exit2，在昂贵构建前停止；其他失败 exit1。输出为新的 proof 目录及 stage-provenance.json。没有自动联网安装或忽略 vendor 的成功路径。

`verify-stage-provenance.py` 对 APK 和 static-tar 增加完整外部归档 bytes/SHA256 记录，检查验证前后外部文件身份相同。它仍然只验证 Web payload；APK 的其他原生内容没有源码等价证明，签名验证仍由原 apksigner 执行。
Android CI 在 Gradle 前获得同一 staging proof，构建后保持原 apksigner 和 manifest gate，再核验 APK Web payload 来源及完整归档 bytes。复制到上传目录后必须仍与 post-pack report 相符。
Windows/Linux/macOS CI 在 packager 前增加严格 web staging proof，并对生成的原生文件记录精确字节身份。当前不声称从最终安装包解出并验证 ASAR/原生二进制，也不声称实际宿主运行通过。桌面 scope 固定为 `desktop-prepack-web-and-package-transfer`，`postPackWebPayloadVerified=false`。独立桌面 unpacked payload verifier 仍可另行使用。

## 两阶段传输

`tools/qa/release-transfer.py seal` 从预期 build output directory 选择**准确的版本和目标文件名**，不再上传通配符匹配到的所有任意 build output。Android debug/release 二选一，两者同时出现拒绝。其他 builder 附属文件（日志、unpacked tree、blockmap 等）不纳入传输目录。拒绝缺失、空文件、非普通文件；复制前后重新计算 SHA256，独立新目录中写入 `transfer-<target>.json`。已有目标不覆盖。

- source job: 重新读取精确 committed Git objects 验证实际源码 ZIP。
- web job: 校验已固定 clean build receipt、stage/static reports，要求打包前后 Web 内容与 manifest/来源记录一致，实际静态 tar bytes 匹配 post-pack report，HTML bytes 匹配 clean build。
- Android: 同样要求 stage/apk report 一致，实际最终 APK bytes 匹配已验证外部 APK。
- desktop: 校验真实 pre-pack Web proof 和包文件字节，不冒充 post-pack payload 验收。

job seal 通过 `GITHUB_OUTPUT` 将 transfer_sha 输出给上层 workflow，上传目录包含实际选定产物及对应 transfer JSON；构建 proof 单独上传。reusable desktop workflow 明确转发 job output。发布任务按每个成功 job 的独立目录下载，不混合文件。`assemble` 从 `WINFISH_RELEASE_NEEDS`（CI 的 toJSON(needs)）取得预期完整 job set、成功状态和各自 receipt pin；成功必须有正确 receipt SHA，失败、取消、跳过的 job 不得混入产物。要求成功的 source job，允许 source-only 或部分平台成功（保持原有独立平台发布策略）。
核对 transfer identity（双 commit/tree、version、target/scope）、准确文件集合及每项长度/hash；再独立验证实际 source ZIP 与当前可信 Git 对象。拒绝多余 job、跨 job 产物冲突、错误 scope 和自洽篡改。先构建新的临时 release tree 并重新验证复制字节，成功才改名为 release；失败不覆盖旧目录。生成 release-index.json，保留每个 job receipt，原最终 SHA256SUMS 同时覆盖发行产物、transfer receipts 和 index。

CI 的汇总门槛位于任何 gh release 操作之前。没有改变原 tag 条件、上传/发布动作或各平台的签名策略。本工具不执行发布，亦不是远端 release API 的原子更新协议；现有 gh 更新流程仍可能因网络故障发生部分发布。要求稳定离线输入和非并发修改的输出目录；不是对抗恶意文件系统竞态的快照。

## 信任边界

独立 job output SHA 防止仅篡改上传文件与其随附 JSON 就通过传输门槛；依赖可信 CI 调度及 build job，不能对抗已被攻陷、能够同时篡改受信任 job outputs 的构建者。构建 receipt 与来源 report 的字节/身份一致性并非签名或执行证明。原始 npm SHA512 绑定真实锁定分发包，不证明完整供应链可信。不同工具链压缩出来的源码 ZIP 可能不同，source ZIP 必须与同一 Git objects 精确核对，不要求不同平台的 ZIP 压缩字节一致。
不证明 APK dex、AndroidManifest、Electron 二进制、实际 ASAR 内容、签名身份、原版游戏资产、WebGL 或原生宿主可运行性。真实 Android APK 需要实际 Gradle/SDK，桌面安装包需实际 Electron-builder。

## 复现

先恢复精确双仓库及 gitlink。离线合同测试（明确合成的 Git/receipt/vendor 与 native layout，非真实发行包）：
```
python3 -B tools/qa/stage-provenance-test.py
python3 -B tools/qa/release-transfer-test.py
```

真实依赖可用、编译与 staging 完成后：
```
python3 -B tools/qa/prepare-native-client-proof.py packaging/android/app/src/main/assets/web --out /new/proof --expect-commit <winfish-sha> --expect-poplib <poplib-sha> --npm-cache /trusted/npm/cache
# 真实 APK 构建并签名检查之后，使用上一阶段 verify-stage-provenance.py --kind apk，
# 固定同一 proof receipt SHA 与 staging manifest SHA，把结果保存至 proof/apk-provenance.json。
python3 -B tools/qa/release-transfer.py seal release --target android --out /new/transfer --proof /new/proof --receipt-sha256 <trusted-receipt-sha> --expect-commit <winfish-sha> --expect-poplib <poplib-sha>
```
`assemble` 使用可信 workflow job results/output pins（而不是从待验目录重算的 pins）及隔离 incoming 目录。成功目录中只有被验收的选定产物、transfer JSON 和 release-index.json。真实部署或发布不能使用合成 fixture 作为替代。
