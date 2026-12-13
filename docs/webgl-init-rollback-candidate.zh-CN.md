# PixiJS 初始化回滚与 Classic WebGL 后处理异常边界实验候选

## 基线及范围

- WinFish-Web 父提交 `011a64d4289102aac4c0b20792c5e6d554d9311b`。
- PopLib-Web 父提交 `0783191e72fe3dbccbea80ce18942894f77f7b74`，本轮框架提交 `7220334c9242e369e6ac455aee950efd8630ce46`。
- 正式稳定版 v0.25.43，WinFish 稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，不合并、不发布、不推送。
- 本轮生产修改仅 `examples/classic/display.mjs` 与框架 `src/pixi.ts`。
  WinFish `src` 源码树、游戏 RNG、存档格式、关卡、软件渲染器编译文件、package.json/package-lock.json 与历史输入/通关驱动保持不变。
  VERT/FRAG 字符串完全相同；不改变 Scale2x、锐化算法或默认渲染器选择。

## 源码缺陷及修复

1. Pixi Application.init 拒绝或初始化后的 adapter 构造失败时，原先没有清理入口。
   现在 best-effort 调用 Application.destroy，保留原始异常给现有 Canvas2D fallback。
   部分初始化状态下 destroy 自身可能抛错，因此这里只保证尝试清理及保留根因，不保证真实 Pixi 所有内部插件已经释放。
2. Pixi canvas 第二个 context listener 注册失败时，回滚第一及第二监听器；由 create catch 清理 application。
3. PixiRenderer.fromCanvas 在已销毁状态下原先先调用 Texture.from 再拒绝 adoption，可能产生未被 adapter 跟踪的分配；
   loadImage 同样原先先发出 Assets.load 才拒绝。新增前置 disposed guard。
   已经发出的 Assets 请求不能在此强制取消，返回的未接管纹理由 Assets cache 管理，不擅自 destroy 其他消费者的纹理。
   已有 Image alias 仍可在 renderer.destroy 后由资源所有者 releaseImage。
4. FramePresenter.init 在 DOM 挂载失败时移除部分添加的 canvas、监听器及对象引用。
5. Shader 构造在 shaderSource/compileShader/attachShader/linkProgram 中抛异常时，已创建句柄原先可能未进入清理块。
   现在创建后先登记所有权，finally 在 context 仍有效时释放；若失效则不删除旧句柄。
   普通失败沿用永久 fallback，真实/已观察到的 loss 沿用恢复路径。
6. 源画布或布局尺寸为零时不进行 GPU 上传、尺寸计算或显示过期效果；尺寸恢复后正常 draw。
7. FramePresenter 收到无先前 contextLost 的恢复通知时不再无条件废弃仍有效句柄。
   真正失效的旧 WebGL 资源不能复用，仍在恢复后的新 draw 重建。
   参考 MDN webglcontextrestored: https://developer.mozilla.org/en-US/docs/Web/API/HTMLCanvasElement/webglcontextrestored_event
   Pixi Application 生命周期 API: https://pixijs.download/v8.21.0/docs/app.Application.html
   API 文档仅用于接口说明，不能替代锁定 8.23.0 实际执行。

## 专项与全量回归

新增 PopLib 5 项、WinFish 6 项测试，11/11；8 个新增断言在独立构建的父版本失败，3 项为保护性断言。
相关 PopLib adapter/context/init 12/12，Classic display/recovery 21/21。
独立父版本全量 WinFish 1114/1119、PopLib 384/384；最终 WinFish 1120/1125、PopLib 389/389。
无新增失败；两个仓库 TypeScript 构建通过。测试替身验证调用及资源所有权，不提供 GPU 像素结论。

## Chromium 实际验收

Chromium 144.0.7559.96，离线 Blob 模块加载。旧 runner 预检已实际执行：WebGL2 context unavailable, BindToCurrentSequence failed。
本轮修订 webgl-recovery-browser.py/mjs：
- 独立记录 Canvas2D fallback、真实 Classic WebGL、真实 Pixi 三个 gate。
- 实际 GPU 不可用时保留 Canvas2D 结果，不模拟 GL shader 或 Pixi pixels。
- 强制 context 创建失败（仅故障注入边界）和实际环境 context 创建失败两条路径均通过；真实 Canvas2D source 像素读回 192 字节，
  源继续更新、滤镜回退、无重复失败、无额外 effect canvas、dispose 幂等。
- 新增 --require-pixi；完整 gate 缺失返回2，失败返回1，满足所有项目才0；无此开关时允许显式 partial 的 presenter-only 验收。
- 本轮 strict gate 实际 exit2，fallback=passed，presenter/pixi=blocked。锁定 pixi.js 8.23.0 本地未安装，未使用其他版本代替。
- 重新执行既有 native-device-recovery-browser.mjs 的真实 Chromium Canvas2D 集成测试：
  RGB565/RGB555/XRGB8888 三种格式均通过，实际像素读回、CPU故障恢复、AppBase Step 和合成 contextlost/contextrestored 事件；
  39/39 图像释放，configured/recoveryBytes 等最终计数为0。
  明确合成 Canvas2D context events，并非实际浏览器/GPU进程丢失。

便携版重新构建：157 个模块、4,255,952 bytes，SHA256 `4a0910e89d0a5831100d44ece7602f118ab13ad56fac6861aece48cfacc05fd2`。
新增 portable-browser-smoke.py，真实 Chromium about:blank 内嵌 HTML 启动，拒绝外网请求；
内嵌 WASM validate、版本、启动控件、文件选择、storage fallback、无外部 script/importmap 检查通过，网络请求0、页面错误0。
未加载游戏资产、未开始游戏；该 HTML 保留为实验构建证据，不是正式发布。

## 游戏及软件渲染回放

两条短轨迹使用最终已修改的框架编译产物，872 Update、Packed/RGBA 各292/292、6轮 CPU 恢复、4/4 共享图集释放、缓存残留0。
最终源码完整4-4回放：28,422 Update、9,474 Draw、29,238输入，
Packed/RGBA 各9,475/9,475、47/47存档检查点、最终状态一致、成功通关。
三轮 CPU 恢复注入、2/2图集释放、共享缓存0，严格验证器 exit0。
报告 SHA256 `9913b0c6ac72b0bf227c43eca221105a571b9d3b87e02fea8423a6edb1a578d2`，回放输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照对象是归档 Web 软件帧，不是原版商业资源或真实 GPU。

## 未完成及后续

五项历史失败不变：seed2026 Legacy 首餐期望66实际无、Above 期望9实际7（截至201 tick），
Tank4-3/4-4/4-5 旧玩家408 tick gameover。8条首餐记录哈希与上一轮完全一致。
本轮有意不为回归变绿而调整游戏参数或输入策略。

完整 Windows 原版 Board、真实 PixiJS/WebGL 的恢复像素以及商业资源端到端仍未验收。
本轮检查可用压缩包中的25个锁定原版源码路径，未匹配到源码文件；未执行原版 C++。
历史附件中有已过期项目，如需进一步独立原版复验请补充完整 WinFish-master 工程；
真实 GPU 环境需可创建 WebGL2 且支持 WEBGL_lose_context，提供锁定 PixiJS 8.23.0 UMD bundle。
不把 GPU 不可用、测试替身和 Web 像素匹配扩大为真实原版或 GPU 验收。

## 复现

准确恢复双 Git bundle，先构建 PopLib 再构建 WinFish。Node22.16.0 / TypeScript5.8.3。
```
# in PopLib-Web
npm run build
node --test tests/pixi-init-lifecycle.test.mjs tests/pixi-context-recovery.test.mjs
# in WinFish-Web
npm run build
node --test tests/client-webgl-recovery.test.mjs tests/client-display.test.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/portable-browser-smoke.py --html /new/portable.html --out /new/smoke --expect-version 0.25.43
python tools/qa/webgl-recovery-browser.py --winfish . --poplib ./poplib-web --out /new/webgl --pixi-bundle /local/pixi-8.23.0.min.js --require-pixi
```
现有 native-font-shared-replay.mjs 和 native-font-shared-verify.mjs 执行合成资源的软件回放/对照。
原回放输入、原报告、新报告、实际浏览器和测试输出、独立构建身份及 SHA256SUMS 均保留于证据包。
