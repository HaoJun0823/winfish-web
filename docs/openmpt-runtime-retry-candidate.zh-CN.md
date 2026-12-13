# libopenmpt 运行时超时、隔离重试与便携版生命周期实验候选

## 基线与范围

- WinFish-Web 父提交 `16aa447f1c5dc0e2d098b2826cbbb017a066c67a`；PopLib-Web 父提交 `bf0c11230bce36d0d7ef379409c20c9af37f1742`，本轮框架 `db5fca3b286c785f60cc2d7807e1533c34ba1f1c`。
- 稳定版 v0.25.43、稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，不发布、不合并、不推送。
- 生产改动：PopLib `src/resources/openmpt.ts` 的 runtime loader，WinFish `scripts/build-portable-html.mjs` 的 blob URL pagehide 管理。WinFish `src` 源码树与原有游戏驱动、版本锁、主启动器、CSP、其他编译适配器保持不变。未改变音乐 cue、PCM 采样率、模块解码公式及播放调度。
- 上游 libopenmpt JS/WASM 原始文件与父版本逐字节一致，SHA256 分别 `49705bd0b108823a33c6c0926bcd7cd02e5e378dd7ce7543fb7aaa797559b4d8`、`7d3c33cb6c7ee3fd5ef10cc62dcc676541d33455e355cf2dde4bd0d8a5f40139`。

## 缺陷与修复契约

旧实现先等待 script.onload，再启动15秒超时，故脚本不响应时没有此超时；WASM 失败只记录 loadError 直至计时器；重试在主页面重新执行同一个 classic script，而上游 glue 含全局 var/class/function，存在重声明及异步回调污染的问题。
本轮每次尝试创建一个无导航的同源隐藏 about:blank iframe，向该 realm 的 libopenmpt 配置对象安装回调，再加载未修改的脚本：
1. 15秒期限从尝试开始，覆盖脚本、WASM 下载、实例化及 runtime ready 的异步阶段；不是可抢占同步 JS/WASM 或硬实时的期限。
2. script error、runtime error/rejection、onAbort、下载或编译失败尽快拒绝；完成后清除 timer、事件监听器、脚本节点和临时配置回调。
3. 失败时 abort fetch、移除 iframe；settled 检查阻止迟到的 fetch/实例化或旧回调提交。无法承诺底层脚本请求或实例化被物理中止，允许其完成而不提交。
4. 成功需要 script loaded、runtime initialized、内存及 API 同时可用；保留成功 iframe 供整个页面的共享运行时使用。主页面不写 Module/libopenmpt。
5. 保留原来每页单一共享 runtime promise 语义：首个进行中的/成功的 runtime 与所有播放器共享，失败后下一次 Prepare 可重试，不自动无限重试。传不同位置的调用仍不代表多版本 runtime 同时存在。
6. 单个播放器 Dispose 不取消其他消费者的公共初始化；已 Dispose 实例不采用迟到 runtime。成功 iframe 有意保留到页面生命周期结束，不计作单播放器泄漏；没有实现成功全局 runtime 驱逐。
7. 便携版嵌入 script URL 在 persisted pagehide 保留，非 persisted pagehide 撤销。未修改 CSP；实际空白 iframe 及其内联脚本在现有 CSP 下可用，但不替代真实 HTTP 部署检查。

## 验收

新增 runtime retry 8/8，相关 OpenMPT/音频专项21/21（包含实际原版 vendor WASM 实例化）；原 embedded test 仅更新 DOM fixture 以匹配独立 realm，原加载次数、无fetch、内存/API断言不变。
测试使用独立 VM realm 与实际 vendor glue/WASM，对定时器、下载和实例化完成进行故障控制；旧实例化实际结束后再断言 receive 未调用。独立父新测试1失败、7因 pending promise 取消（不宣称8个独立故障）。真实浏览器父2项反向控制失败。
全量：父 WinFish 1131/1136、PopLib 410/410；最终 WinFish 1131/1136、PopLib 418/418，新增失败0，两个仓库构建通过。原5项历史失败及8份首餐诊断哈希不变。
既有真实 embedded Prepare/dispose probe 重跑：runtimeLoads=1、externalFetches=0、取消方未接管、活跃方可用。

### 实际 Chromium

Chromium 144.0.7559.96；`runtime-browser-local-final/report.json` 三项实际通过：
- 损坏内嵌 WASM 拒绝 26.5ms，随后用原 vendor bytes 重试，真实 _malloc/_free 成功；成功 frame=1、并发共享、父页面全局变量未污染。
- 拦住第一次 iframe script append（仅控制故障边界），真实浏览器计时 15.028s 后拒绝；旧 frame 被清理、重试真实 runtime 成功、旧 onload/onerror 不改变成功状态。没有修改浏览器时间。
- 合成 persisted pagehide 保留 blob URL、终结事件后撤销。撤销后主动 fetch 失败有预期浏览器 console 提示，页面脚本错误/外网请求均0。未证明实际 BFCache 命中或真实进程退出。
- 父独立 HTML/编译产物的损坏 WASM 在1.5秒观察窗仍 pending、persisted pagehide 后 URL 过早撤销，两项均失败。
- 另保留 `runtime-browser/report.json` 中原 staged HTTP 测试的2项环境阻塞：浏览器策略 ERR_BLOCKED_BY_ADMINISTRATOR 拒绝导航到本地 route fixture 域名。HTTP 503 实际浏览器与实际网络脚本超时尚未验收；Node 受控 fetch 状态、AbortSignal 和迟到回调专项已过。不将 --local-only 通过称为部署 gate 通过。
- 现有 CSP 下无导航 about:blank frame 隔离及内联执行探针通过（`csp-blank-realm-probe.json`）；不扩大到 staged 外部脚本或生产 WebView。
- 最终便携 HTML 157模块，4,269,641 bytes，SHA256 `e2043df8f9302072ad5ecbbffac382fdab97db8cccf0d1915265bcbaf30a3958`；真实浏览器离线启动通过。
- 上一轮 actual Chromium boot close 2/2、actual WebAudio 2/2、CPU/Canvas2D device recovery 3/3（39/39资源释放，合成 context 事件）全部复验通过。
未加载商业 MO3 文件，不作原版 BASS 或实际曲目解码/听感结论。

## 游戏软件渲染回放

两条短轨迹使用最终已构建框架，872 Update、Packed/RGBA各292/292、6轮CPU恢复、4/4共享图集释放，缓存0。生产代码在回放之前冻结，随后仅强化专项测试和浏览器工具。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `9715deacfa9155167da28611810a40627acac1137099234764053be3e5e19939`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 未完成与后续

5项历史 Breeder 失败不变：seed2026 Legacy 首餐历史66实际未发生，Above历史9实际7（观察201 tick）；Tank4-3/4-4/4-5 原 Legacy 玩家仍失败。8份诊断哈希不变，不改变策略、期望值或游戏机制。
当前可用归档未找到25个锁定原版源文件路径；锁定 PixiJS 8.23.0 本地未安装。未重新执行原版 Windows Board/C++/真实 WebGL gate，商业资源端到端未验收。
部分历史附件已过期，如需重新独立验收请重新上传相应源码及参考证据。
下一步建议优先闭环 staged/WebView 的音频运行时失败重试与音频上下文所有权；若获得完整 WinFish-master 原版工程则回到五项 gameplay 兼容性门槛。

## 复现

精确恢复双 bundle，按项目说明构建 PopLib/WinFish；Node22.16.0、TypeScript5.8.3。
```
# PopLib-Web
npm run build
node --test tests/openmpt-runtime-retry.test.mjs tests/openmpt-embedded.test.mjs tests/openmpt-lifecycle.test.mjs tests/audio-close-boundaries.test.mjs
# WinFish-Web
npm run build
node tools/qa/openmpt-prepare-close.mjs poplib-web/dist
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/openmpt-runtime-retry-browser.py --winfish . --poplib ./poplib-web --html /new/portable.html --out /new/runtime
```
浏览器环境阻止 HTTP 导航时可加 --local-only 运行三个不依赖 HTTP 导航的检查；此模式不能通过完整部署 gate。上述脚本使用 Playwright/Chromium；HTTP 测试完全为本地 route fixture，不访问互联网。现有 native-font-shared-replay.mjs/native-font-shared-verify.mjs 对照归档 Web 软件帧。证据包含实际日志、输入、报告、反向控制及 SHA256。
