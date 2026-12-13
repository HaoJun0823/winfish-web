# WinFish-Web：共享字体全帧闭环与背景遮罩生命周期候选

## 1. 基线和范围

本轮从用户提供的两个 Git bundle 恢复：
- WinFish-Web `59f917a3143815ea05edd867b9da2dc0e5175b73`
- PopLib-Web `19d17bc975104283a8f4f94a86667448fce5257b`

稳定 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8` 和 PopLib `7caea613bad54483b212e101df6923251771d078` 不变，均为候选祖先。新实验分支 `experiment/native-background-mask-tank4` / `experiment/native-background-mask`。新 PopLib `c79fcc5550383d12ebc332ee56c86b590b6d0fa7`。不推送、不发布、不变更默认 renderer 或版本号。

构建环境 Node v22.16.0、TypeScript Version 5.8.3。本环境没有已安装的 PixiJS 8.23.0；锁文件 npm ci 尝试未完成，已终止并清除不完整依赖。CPU/Canvas2D 核心不 import Pixi 包，使用预装且与 lock 一致的 TypeScript 5.8.3 和同级 PopLib 构建产物；两边真实 npm run build 成功，未伪造 Pixi。WinFish 872×3 locale key。未验证 Pixi/WebGL。

## 2. 背景遮罩私有图集生命周期

原路径在 `ReplaceImageWithBackgroundMask` 成功后释放旧共享 lease，但每个派生 Image 都永久加入 `images`，连续替换只能在 manager.Dispose 回收。本轮只在 nativeSharedImages 显式模式追踪 manager 私有的背景遮罩集合。`CleanRetiredBackgroundMasks()` 仅当 Image 不再由本 manager 的任何 loaded id 引用时回收 renderer 资源，返回释放数；`CleanSharedImages()` 同时做该 sweep，保持原有只计共享 cache entries 的返回语义；`CleanRetiredFontAtlases()` 不执行 mask sweep。`Dispose()` 释放所有剩余私有遮罩。ParseResources 不允许在尚有私有遮罩时换 manifest。外部 ReplaceImage 保持借用，不转移所有权；同一 manager 的多个 id 对同一私有遮罩保持存活，跨 manager 借用不新增 lease。

旧绘制命令仍可用旧 atlas；必须由调用者在消费者停止且命令排空后的显式 quiescent 边界执行清理。未在帧循环自动 sweep。Legacy/nonshared 路径保持原来 manager.Dispose 前保留契约。合成仍重新解析磁盘/本地资源定义（实际浏览器 File），未改为 live loaded image readback；没有改变 RGBA、裁剪、alpha 算法、representation 配置或模拟原版 unshared SharedImageRef 所有权。缺少完整原版 WinFish-master 源包，本轮没有新增真实 C++ LoadMaskImage oracle。

## 3. 测试

PopLib 新增 6 项测试（rgb565、rgb555、xrgb8888 的旧 Draw/别名存活与像素；解码/factory/不重叠失败保留旧引用、外部借用；跨 manager + 64 次替换；manifest 边界与 legacy 保留）。最终 333/333，基线 327/327。
WinFish 原先选择的 39 文件仍 462/465，三项历史失败未改：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

新增真实 Chromium `native-background-mask-browser.mjs`，调用 WinFish 实际 `prepareTitleMask`/`prepareTankMasks` 函数，真实 File/TGA/ResourceManifest/NativeDDImageResource/native software/Canvas2D。三种软件格式各一场，4 个 indexed 原始资源、3 个独立 overlay（含 Tank1/Tank6 大小写 alias）；检查 clipped RGB/alpha、旧命令 packed/RGBA、Canvas2D 读回、alias、组卸载、重新加载、最终每场 13/13 创建释放。未运行整套商业游戏 Boot，合成 fixture 美术，非真实商业资源。旧真实 Chromium 字体专项同样三格式通过。

## 4. 原上传修复构建 4-4 胜利全帧闭环

基线 `ltr-above-4-4-ground-17.json.gz`，rgb565；在改动 manager 前已启动实际 Node replay，使用上传的两仓库最终修复构建。此运行的模块在启动时加载，生产变更限定在 ResourceManager；使用合成资源 mock、实际 ClassicGame/Board/Tank1Model 和原固定物理输入，未使用商业 atlas/manifest。

- Update 28,422，记录 Draw 9,474，含额外终局 Draw 实际光栅 9,475，物理输入 29,238。
- 与用户证据 `current/shared-win44.json`（上轮消费者修复前完整 Web 像素、终局释放失败）对比，9,475/9,475 packed 及 RGBA SHA256 全帧一致，47/47 完整存档及终局一致，胜利。实际软件命令 2,349,948，其中字体 964,342。
- 本轮 fresh run exit 0，created 2/released 2，sharedEntries 0，独立保存释放记录。历史失败证据不被重写。上传 archive 内未包含评审提及的更早 `win44-final-parent.json`，本轮直接比较的是上传的完整 Web 记录，不称为重新直接对照该更早父产物，也不是原版完整 Board 原生独立运行。
- 实际报告 SHA256 `4d48979df86f5385513eb95576dc4692c8f9dcf5fdc451f6ce44689394c5584b`；引用的归档报告 `8d33c71173bbef2a909fd64b6de58b3da495d12aaebd8fb744dd1dd6901e56d6`。输入 trace SHA256 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
- 本次完整轨迹使用旧 replay harness，release 文件为旧格式，不含绑定 SHA；新 verifier 仅通过显式 --legacy-release 接受已独立确认 fresh run exit 0 的证据。
- 新背景遮罩候选重新执行两条短历史轨迹：4-3 xrgb8888、4-4 rgb565，各 436 Update、145 原定 Draw + 终局 Draw，合计 292/292 packed/RGBA 匹配，两个 run 均 2/2 创建释放、cache 0、exit 0。4-3 首次误选 rgb565，比较器拒绝格式不匹配，保留日志，随后 xrgb8888 正确重跑；非算法错误。

## 5. 回放证据验收加固

`native-font-shared-replay.mjs` 每次运行先移除同 prefix 的陈旧 release marker，只有完整 report 写出且 finally 所有图集、共享缓存、retired atlas 清空后才写出成功 marker，绑定 report 和 trace SHA256、mode、format。`native-font-shared-verify.mjs` 严格匹配 full mode、连续 Draw、像素 hash、输入/Update/Draw/命令数、存档、终局、创建/释放数和新报告 SHA；拒绝采样、缺帧、错误格式及旧 marker。新增两项验证器测试 2/2。旧完整报告单独标记未绑定，新短轨迹均绑定，不能把旧参考的清理结果误认为当前清理结果。

最终新 PopLib/WinFish 编译产物重执行归档 C++ 字体共享 Web adapter：54/54 序列输出逐字节匹配上传 clang 原版输出 SHA256 `2e7e2e3e52a79a2924e7cb1a2242f94b43dc05074259983d50792731d957c06e`，本轮未重新编译原版 oracle。未重新运行全部 32 场固定 recording replay，也未重编历史全部 C++ oracle。新候选未再独立跑一场 9475 帧全量胜利；基线完整闭环与新候选短轨迹/真实浏览器证据严格区分。

## 6. 复现

恢复双 bundle 至同级 winfish-web / poplib-web，WinFish gitlink 指向候选 PopLib。完整安装环境使用各自 lockfile；仅 CPU 环境可用已安装的 TypeScript 5.8.3 并在 WinFish node_modules 中链接同级 PopLib（不要把 gitlink 路径替换成 symlink）。分别 npm run build。
- `node --test tests/*.test.mjs`（PopLib）
- `node --test tests/native-font-replay-verify.test.mjs`（WinFish 新增 verifier）
- WinFish 历史 test selection 见 evidence `reference/test-selection.json`。
- `python tools/qa/native-font-shared-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --out <newdir> --entry native-background-mask-browser.mjs`
- 不带 --entry 则为既有 font browser；需 Playwright/真实 Chromium。
- `node tools/qa/native-font-shared-replay.mjs <trace.gz> <out-prefix> rgb565 <absolute-poplib-dist> all`
- `node tools/qa/native-font-shared-verify.mjs <out-prefix> <reference/shared-win44.json>`
- 仅本轮旧 harness fresh full 结果使用 `--legacy-release`。
- `node tools/qa/native-font-shared-web.mjs <reference/font-shared-clang>`，输出与归档 native-pad0.jsonl 比较。

## 7. 下一阶段

优先核对 legacy/external font 持有与释放、索引变换边界、完整设备丢失恢复、原版 LoadMaskImage live source 语义。商业美术/真实 manifest、物理 DirectDraw/COM、PixiJS/WebGL 和原版完整 Board 仍未验收；历史三项游戏断言及 nearest tie/noncardinal Mesa 差异不关闭。仍为实验候选，不发布 v0.25.44。
