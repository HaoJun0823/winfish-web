# WebGL 呈现恢复实验候选

## 契约

- `PixiRenderer.presentationAvailable` 在检测到 context loss、等待首次新 Draw 或已销毁时为 false。浏览器丢失事件取消默认行为以允许恢复，同时检查 `app.renderer.gl.isContextLost()`，覆盖事件到达前的窗口。只在下一次新 Draw 中清理旧场景和派生 frame/sampler cache，保留 Image 对象、原始纹理/CPU-backed source 及共享引用关系。Pixi 自身的 GL 系统和原始纹理上传仍由 Pixi 管理，本适配器不修改其私有 GL handle/cache。
- 不保存旧命令。普通 render 异常继续传播，只有同时检测到真实/已观察的丢失才跳过本次呈现。资源可在丢失期间释放，恢复后不会遍历已删除的资源；dispose 移除事件监听。两个 sampling policy 共用 gate，native-accelerated 仍限定静态 CPU-backed 图像，不提供 render target、video、compressed texture 内容恢复保证。
- Classic `FramePresenter` 自有 WebGL2 context 与 Pixi 独立。丢失时隐藏后处理画布、显示原源，不触发永久失败回调；丢弃失效的 shader program/texture/VAO/uniform/uploaded dimension 记录。恢复时先等待下一次有效源帧，重新构建 program/texture/VAO 并完整上传；关闭效果时不提前重建。普通非 loss 分配/绘制错误仍回退。dispose 后不重建。主循环在源 renderer 的 presentationAvailable 为 false 时隐藏旧效果，避免上传不可用的源帧。
- 游戏逻辑、固定步、原 CPU DDImage 恢复与软件像素算法不变。正式 v0.25.43 不发布/不改 tag，默认选项、依赖 pin 与存档均不更改。本实验候选内的 Pixi legacy/native 两种采样均应用恢复门禁。

## 复现

同级恢复两个 bundle；校验 gitlink。依赖按 lockfile 安装 (PixiJS 8.23.0)。

1. PopLib `npm run build && node --test tests/*.test.mjs`；专项 `node --test tests/pixi-context-recovery.test.mjs`。
2. WinFish `npm run build && node --test tests/client-display.test.mjs tests/client-webgl-recovery.test.mjs`；按证据 reference/test-selection.json 的 WinFish 测试列表加 `tests/native-font-replay-verify.test.mjs` 执行历史门禁。
3. 真浏览器：`python tools/qa/webgl-recovery-browser.py --winfish <winfish> --poplib <poplib> --out <newdir> --pixi-bundle <winfish>/node_modules/pixi.js/dist/pixi.min.js`。Python Playwright + Chromium；省略 bundle 仅做真实 FramePresenter 专项；有 bundle 时强制 PIXI.VERSION==8.23.0。真实 `WEBGL_lose_context` 丢失/恢复，检查 `isContextLost()`、defaultPrevented、完整纹理重传、模式/尺寸变化、最新帧与释放；实际像素逐字节比对。脚本保留模块 SHA256、console、读回原始 RGBA。WebGL2/扩展 unavailable 则写 blocked 报告，退出 2。此轮实际只执行到 preflight；该脚本的真实恢复路径仍待可用浏览器验证。
4. 软件完整 4-4 回归：`WINFISH_QA_DEVICE_CYCLES=1 node tools/qa/native-font-shared-replay.mjs <reference>/traces/ltr-above-4-4-ground-17.json.gz <prefix> rgb565 <absolute-poplib-dist> all`；`node tools/qa/native-font-shared-verify.mjs <prefix> <reference>/shared-win44.json`。注入第 1/50/100 Draw 前的显式 CPU 索引图集恢复和派生缓存清理；并非 WebGL 设备恢复，也不意味着整段失效期间继续硬件 Draw。

## 真实环境阻塞

当前依赖获取失败 `EAI_AGAIN registry.npmjs.org`；Chromium 144.0.7559.96 的 WebGL2 创建失败 `BindToCurrentSequence failed`，SwiftShader 路径亦不可用。结构 fixture 的 11 项新增测试只验证 adapter/GL 调用、所有权、状态，非 GPU 像素。不能据此宣布真实 PixiJS/浏览器/物理驱动/DirectDraw COM 已恢复通过。真实商业资源以及原版索引旋转/矩阵 oracle 仍待推进。GPU 端内部资源恢复由 Pixi 管理，仍需 pinned runtime 联合验收。
