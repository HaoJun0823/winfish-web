# Native 软件设备丢失与恢复实验

范围：仅 `NativeSoftwareReferenceRenderer`、其拥有的 `NativeDDImageResource`、共享图像加载回滚及 Classic 呈现层门禁；不修改默认 PixiJS 渲染器或正式 v0.25.43。

## 两种不同的丢失

1. **真实浏览器 Canvas2D 呈现接口的事件处理。** `contextlost` 不取消浏览器的默认恢复行为；`presentationAvailable` 同时检查事件状态和可用的 `isContextLost()`。丢失期间 CPU Update/Draw 可继续执行，跳过 `putImageData` 与 Classic 后处理上传。`contextrestored` 上传最近 CPU 帧，下一帧按正常路径执行。销毁移除事件监听，不保留 DrawCommand 数组。浏览器验收使用真实 Chromium Canvas2D 与合成 DOM 事件，并非真正强制浏览器进程或物理 GPU 丢失。
2. **显式 CPU DDImage 设备模拟。** `loseNativeDevice()` 必须在无进行中 Draw、无锁的静止边界调用。若需要手动在游戏中实验，应先 Stop，恢复成功后再 Start。对受管理资源先全量 preflight，再移走活跃 packed surface 的所有权至 CPU checkpoint，清空派生渲染缓存/缩放工作区。CPU 内存仍保留，因此不是减少物理内存占用，也不能用于证明丢失 VRAM 可以读回。丢失期间拒绝 renderer.render 和 configureNativeResource，不进入 GetBits 或假造表面；支持 releaseImage、Dispose、destroy。`restoreNativeDevice()` 全量恢复成功后才进入 ready；失败或异常将已恢复的表面重新转入 checkpoint，返回 false（注入的创建/锁失败）或传播异常，可重试。不得在渲染器管理期间自行 Dispose/恢复个别受管资源。当前 CPU framebuffer 未被移除，下次完整 Draw 仍从黑色开始。

## 数据与所有权契约

- `NativeDDImageResource` 新增 `assertCanLoseDevice()`、`loseDevice()`、`restoreDevice()`。保留原 packed word（包括 XRGB 高字节）、pitch、padding、colorKey、surfaceVideoMemory，及现有 raw/indexed/native/run 状态；无 surface 的资源无需分配。
- 还原时不使用有损的 `GetBits()` -> `GenerateDDSurface()`。独立创建新 CPU buffer；锁失败释放临时 buffer 而保留 checkpoint。仍使用受控计数器，不模拟 HRESULT 或物理驱动。
- `state.deviceLost`/`state.recoveryBytes` 及 renderer `nativeResourceStats.recoveryBytes` 单独报告 checkpoint；`surfaceBytes` 只统计活跃表面。丢失期间释放后不得恢复已销毁对象。
- 共享 ImageRes hit 若 configure 抛错，回滚 rows/cols 并释放本次 lease；不宣称任意第三方 configure hook 的全部副作用都可回滚。首次加载失败的共享缓存条目仍按既有显式 quiescent 清理契约处理，再重试。不要在旧命令未排空时调用 `CleanSharedImages()`：它同时清理 retired atlas 和私有 mask；精确清理无消费者的共享条目使用 loader.cleanSharedResources()。
- 原始未定义行为的边界策略、索引采样、固定步时钟、默认 renderer 及非共享字体契约不变。

## 复现

两 Git bundle 同级恢复 `winfish-web`、`poplib-web`，检验 WinFish gitlink。Node 22 / TS 5.8.3；依赖按 lockfile 安装。CPU 验收可用全局 tsc，WinFish `node_modules/poplib-web` 链接同级 repo。

- PopLib `npm run build && node --test tests/*.test.mjs`；新专项 `node --test tests/native-device-recovery.test.mjs`。
- WinFish `npm run build` 后按历史 evidence reference/test-selection.json 的 winfish 列表加 `tests/native-font-replay-verify.test.mjs` 执行。
- Chromium：`python tools/qa/native-font-shared-browser.py --winfish <winfish> --poplib <poplib> --input <reference/browser-input.json> --out <newdir> --entry native-device-recovery-browser.mjs`。覆盖 TGA/XML/ResourceManager、共享和私有派生资源、事务恢复、失败加载、AppBase.Step 与真实 Canvas2D 读回。
- 短轨迹：`WINFISH_QA_DEVICE_CYCLES=1 node tools/qa/native-font-shared-replay.mjs <trace.gz> <prefix> <format> <absolute-poplib-dist> all`。在第 1/50/100 个 Draw 前对两张索引共享字体图集显式 lose/restore 并清缓存。然后用 `native-font-shared-verify.mjs` 对照归档全帧、状态与释放 marker。这里未给游戏普通合成美术强行加 DDSurface，也未发生真实 GPU 丢失。
- 前轮索引边界 oracle 原 include 和双 padding 继续作为独立回归门禁，非设备生命周期 C++ oracle。共享字体旧归档 C++ 序列仍按现有 Web adapter 对照。

仍待验证：原版 DirectDraw/COM 实际设备失效、物理 GPU/驱动、PixiJS/WebGL 恢复、真实商业资源、异步或跨线程设备事件、实际 Canvas2D 物理 context loss；旧三条 gameplay 失败与完整原版旋转/矩阵 oracle 仍未关闭。
