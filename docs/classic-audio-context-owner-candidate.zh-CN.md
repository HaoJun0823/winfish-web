# AudioContext 共享所有权与 Classic 音频会话实验候选

## 1. 基线与修改范围

- WinFish-Web 父提交 `6a196de77c94d4be691b0ce8b99c9eb4536add72`。
- PopLib-Web 父提交 `db5fca3b286c785f60cc2d7807e1533c34ba1f1c`；本轮框架 `4af616b1ede4076aa360927b2c1e1b540edeaaaa`。
- 正式稳定版 v0.25.43、稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；不发布、不合并、不推送。
- 生产修改限 PopLib `src/resources/web-audio.ts`、WinFish `examples/classic/audio-session.mjs` 与 `examples/classic/main.mjs`。
- WinFish `src` 源码树、游戏规则、随机数、存档 schema、原自动玩家与测试驱动均未改变。CPU/Pixi 渲染器、资源管理器、libopenmpt loader 和 vendor 文件均逐字节保持原样；版本、锁文件、CSP、Windows/Android 宿主安全策略不变。

## 2. 实际缺陷及所有权契约

父候选在 try 块外执行 new AudioContext，构造异常直接中止游戏启动。若 AudioContext 已成功创建而 WebAudioSoundManager 主 gain 的创建/连接失败，则回退 HTMLAudio，但上下文无明确 owner；普通音效 Dispose 也默认关闭注入的上下文，不能安全用于独立共享消费者。

### PopLib

WebAudioSoundManager 增加第四个可选参数 `options: {ownsContext?: boolean}`：
- 默认 true，保留旧版自己创建或注入 AudioContext 时的销毁行为。
- 显式 false 借用调用方提供的上下文，不允许无上下文的 borrowed 模式。
- 主 GainNode 创建后连接失败：尽力 disconnect；仅 owner 模式关闭上下文，保留原始构造异常。
- Dispose 幂等；清理声音与 master 后，仅 owner 模式 close；已经 closed 的上下文不再次 close。即使 master disconnect 抛错仍尝试 close。
- 不声称所有外部音频 API 异常都能完全回收；对于借用模式，调用方仍负责确保 context 生命周期长于消费者。

### WinFish

新增 ClassicAudioSession，主启动器在初次可信用户点击中创建：
- 每次会话由 host 单独拥有一个 AudioContext，音效 adapter 显式 borrowed，OpenMPT 播放器借用相同上下文。
- 上下文不可用、构造异常或主 gain 初始化失败时，回退 BrowserSoundManager + BrowserMusicPlayer；失败的孤立上下文立即请求关闭，不再用于 MO3。
- MO3 runtime 准备失败后仅替换音乐 adapter，保留健康的 SFX/context。保留原音乐音量及 Unlock 请求意图，不承诺异步后自动播放许可仍存在；实际播放仍受浏览器用户手势策略约束。
- 共享上下文仅由 SFX 解锁入口 resume，避免同一 Unlock 中两个 adapter 重复 resume。HTMLAudio 音乐仍有独立 Unlock。
- Dispose 同步设置 disposed、先发布同一个 completion Promise，再按 music、SFX、context 顺序发起清理；单个 adapter 清理异常记录为诊断，仍继续下一项，close 拒绝记录诊断而不是冒充关闭成功。已启动的失败构造 context 的 close 也纳入 completion。
- 已销毁会话的迟到 onError 不再通知当前 UI；上下文关闭失败属于诊断日志。资源 sound loader 与 ClassicGame 音乐/音效回调捕获所属 audio session，不再从可被下一代替换的全局变量解析 adapter。
- 非持久化 pagehide 延续上一轮 ClassicGame.CloseAsync：先停止画面与音乐、暂停 SFX，资源操作排空后释放音频会话并发起 context close。pre-game 退出直接 Dispose 会话；持久化 pagehide 不销毁上下文。
- 普通档案切换保留原同步退出流程。audio Dispose 发起同步节点清理，context.close 异步 completion 未被主 UI 等待；不保证旧 context close 已完成后才建立新 context，不保证实际浏览器终止前异步清理结束。前置 renderer/外部宿主操作异常时的完整跨模块 teardown 事务不在本轮闭环。

## 3. 专项和全量回归

新增 PopLib 7 项、WinFish 7 项，共 14/14，实际执行。框架新测试在独立父版本 1/7 通过、6 项失败；原 legacy owner 契约保护项父版本已通过。WinFish 新 session API 为本轮新增，不将缺失 API 计作独立旧 bug。
专项包含 borrowed/owned context、失败主 gain、已经 closed、disconnect 异常、回退和原音乐 volume/unlock 意图、等待 retired context、异常 teardown 与迟到错误。相关音频框架 20/20，游戏 session/boot 14/14。

| 验收 | 父候选 | 最终 |
| --- | --- | --- |
| PopLib | 418/418 | 425/425 |
| WinFish | 1131/1136 | 1138/1143 |

两个仓库构建通过；没有新增失败，原五项历史 gameplay 失败不变；8条首餐诊断记录 SHA256 完全一致。
五项失败包括 seed2026 Legacy首餐期望66实际未发生、Above期望9实际7（201 tick观察窗），以及 Tank4-3/4-4/4-5 原 Legacy 玩家通关。未改写断言、游戏参数或输入策略。

## 4. 实际 Chromium 验收

Chromium 144.0.7559.96，最终 portable 158模块、4,274,848 bytes，SHA256 `4205b4f95f1fd1253bdffec5707b31d6532b8b726cba27d08f963e108d9c25b5`，版本仍0.25.43，WASM、存储回退、启动入口、无外网请求验证通过。
`classic-audio-owner-browser.py` 实际使用 standalone UI、真实 File/DataTransfer/boot click、实际 Canvas2D 和 AudioContext；合成 PNG，MO3 名称探针仅使用无效占位字节，不使用商业音乐。故障注入限 context 构造、master connect 与嵌入 WASM 字节；合成 pagehide 控制退出时机，并在 TITLEPAGE 解码待完成时检查：
- normal：实际 context running、一次 resume、pending 资源排空前不 close，结束后 master.disconnect 1、close 1、closed。
- constructor-failure：构造失败，无 context 分配，仍到达图像加载，退出不复活画布。
- gain-failure：实际 context 创建，连接故障后 master.disconnect 1、close 1，回退继续启动，退出不重复 close。
- runtime-failure：坏 WASM 被真实 WebAssembly 拒绝，SFX context 继续运行，失败 iframe 清理，退出后 close 1。
四项通过、三个实际 context 关闭3/3、外部网络请求0、页面脚本错误0。预期缺失背景预览、cursor 的控制台提示和注入故障诊断保留。
父版本相同 browser harness 实际两项失败：构造错误后未进入加载（5秒观测窗），gain-failure context 在3秒观察窗没有关闭。不是模拟推断。
重新执行真实 WebAudio 解码合成0.1秒 WAV、2个真实播放节点释放、read 后迟到 decode 调用0；真实 Chromium boot close 2/2 与 CPU/Canvas2D 恢复 3/3、39/39 图像释放。实际合成 pagehide/context events 不等于真实 BFCache、系统进程回收或物理 GPU 丢失。
重新运行上一轮 `openmpt-runtime-retry-browser.py` 完整 gate：损坏 WASM retry、真实15秒 held-script timeout/retry、portable persisted URL 三项通过；staged-http-503、real HTTP script timeout 两项仍因 ERR_BLOCKED_BY_ADMINISTRATOR 未进入目标页面。未宣称完整部署 gate 通过。
实际 staged-client 预检缺少锁定 pixi.js 的 `dist/pixi.mjs`（ENOENT），没有替换假 Pixi 构建包。Windows Electron/Android WebView 正式打包和运行未完成；CSP 与 URL/资源限制不放宽。

## 5. 游戏渲染回归

两条短轨迹，实际 872 Update、Packed/RGBA 各292/292、6轮CPU恢复、4/4共享图集释放、共享缓存0，严格验证退出0。最终框架生产源码在回放前构建；WinFish 模型、ClassicGame 和软件渲染未修改。回放不会验证实际音频输出。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `017051bfb465c8dd2d894ded7c6f35204b3f3ad1e7a7f7d151c7b942897a07cc`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 6. 已知限制与下一步

没有独立的原版 Windows Board/C++、真实 WebGL 或商业 MO3 解码验收。当前可用压缩包没有发现25个锁定原版源文件路径，PixiJS 8.23.0 仍不可用，HTTP 导航受策略阻塞。部分历史附件已过期，若需重新执行原版验证请上传完整 WinFish-master 工程及对应参考证据。
本轮自主选择在稳定版兼容前提下新增显式 owner/borrower 契约，不改默认音效 context ownership，且失败 context 不继续供音乐使用。正式部署需要真实 Electron/Android WebView 环境及锁定依赖，不能用 Chromium 合成事件替代。
下一阶段优先推进主客户端会话切换时的统一 teardown 事务（含 renderer、字体、输入、资源及 audio close completion），或在原版工程可用后恢复独立 Board 五项历史差异定位。

## 7. 复现

精确恢复双 bundle 及 gitlink，分别构建 PopLib/WinFish；Node22.16.0、TypeScript5.8.3。
```
# PopLib-Web
npm run build
node --test tests/web-audio-context-owner.test.mjs tests/audio.test.mjs tests/audio-close-boundaries.test.mjs
# WinFish-Web
npm run build
node --test tests/classic-audio-session.test.mjs tests/classic-boot-close.test.mjs tests/classic-screens.test.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-audio-owner-browser.py --html /new/portable.html --out /new/audio-owner
python tools/qa/openmpt-runtime-retry-browser.py --winfish . --poplib ./poplib-web --html /new/portable.html --out /new/runtime
```
浏览器工具需要 Playwright、Chromium；staged 部署需按锁文件提供真实 PixiJS。保留实际运行日志、父/候选报告、输入、SHA256 清单。`native-font-shared-replay.mjs` 与 `native-font-shared-verify.mjs` 用于归档 Web 软件像素对照。
