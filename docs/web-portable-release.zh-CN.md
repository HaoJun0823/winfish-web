# 独立 HTML 与静态站点发布交付

## 当前合同

项目自身的正常玩法与备份续跑为共同发布门槛。共同 verify job 运行
框架/游戏全量测试、首次冒险和奖励冒险的连续与恢复执行及比较器，
再运行原有离线来源/打包合同测试、生成源码归档并封存源码 transfer。
任一共同门槛失败不进入平台交付。

原 web job 同时要求单文件 HTML 和 PixiJS 静态网站成功；即使 HTML
已经干净构建，后续 staging/vendor/静态归档失败也会失去整个 web job。
现在 web job 只交付 static-site.tar.gz，portable job 只交付
portable.html。两者各自依赖 verify，不互相依赖；其余平台门槛不变。
portable job 使用安装好的版本锁定 TypeScript，从双仓库 committed
blobs 独立构建两次，不需要 PixiJS staging、vendor tarball 或原生打包器。
共同 verify 仍需正常 npm ci；并非整个 CI 可以在无依赖环境中运行。

## 实际文件绑定

- source：从可信双仓库提交校验的源码 ZIP。
- portable：必须与两次干净构建 receipt 中的 HTML 字节数与 SHA256
  完全相同，不依赖静态站点的 stage/manifest report。单独记录 scope
  verified-portable-html-transfer，postPackWebPayloadVerified 表示
  独立 HTML 原始字节已绑定，不代表浏览器或实机通关。
- web：仅 static-site.tar.gz，保留原有 vendor、stage、manifest、
  post-pack 及外部归档身份门槛。
- 原生平台：保留既有 APK/ASAR/原生归档检查与平台签名配置。

汇总要求九个 job 的明确结果、成功 job 的独立 receipt SHA、准确
文件名和目录库存。旧八任务 combined-web receipt 仍属于历史证据，
不混入新九任务发布汇总。失败平台不上传；源码与独立 HTML 可以
在其他平台失败时单独形成完整交付。任何已有本地 release 目录不覆盖。
不改变版本、tag 触发或远端发布权限，不宣称 gh release 操作具备原子性。

## 本机复验

在干净双仓库、Node.js 和与两个锁匹配的 TypeScript 环境中：
```sh
python3 -B tools/qa/verify-reproducible-build.py --out /new/proof --typescript /trusted/typescript --expect-commit WINFISH_SHA --expect-poplib POPLIB_SHA
python3 -B tools/qa/verify-build-receipt.py /new/proof --expect-commit WINFISH_SHA --expect-poplib POPLIB_SHA --receipt-sha256 TRUSTED_RECEIPT_SHA
python3 -B tools/qa/release-transfer.py seal /new/proof --target verify --out /new/incoming/verify --expect-commit WINFISH_SHA --expect-poplib POPLIB_SHA
python3 -B tools/qa/release-transfer.py seal /new/proof --target portable --proof /new/proof --receipt-sha256 TRUSTED_RECEIPT_SHA --out /new/incoming/portable --expect-commit WINFISH_SHA --expect-poplib POPLIB_SHA
```
本机 assemble 使用实际 seal 输出的 receipt pins，完整九任务状态中
仅 verify、portable 标 success，其余未执行标 skipped。
不能把本地状态替换为伪造的 CI 运行证明。真实 CI、实际浏览器资源游玩、
持久化存储、GPU/音频、目标系统及安装包仍独立验收。
