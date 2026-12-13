# 原版 straight-alpha 像素参考及实际离屏光栅化候选

## 1. 基线和实际范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，保持原样，不发布。
- 直接父 WinFish Native-Sampling：`37c3466cfb49c7ac33d842f93a037f69202081b5`。
- 直接父 PopLib：`1de51455c721f50439bae415404e928b2f65ce98`。
- 本轮新增独立的 CPU 原版像素参考后端，浏览器启动参数 `?renderer=native-pixels`；没有修改原有 Pixi/Canvas2D 路径或默认选择。该参数用于合成素材参考及后续像素验证，不是高性能正式渲染器，也不自动选择实验游戏 RNG 模式。
- 游戏模型、已有 RNG 实验模式、快照 schema、玩家输入策略均未修改。原版完整 Board 连续运行仍为 0。
- 原版商业素材仍未恢复，不要求用户本机运行验证。

## 2. 原版纹理、透明度和半像素规则

`CopyImageToTexture8888` 的非调色板路径直接复制原始 ARGB DWORD，必要时右侧填充重复最后 texel。`TextureData::GetTexture` 根据原纹理分块计算源矩形 UV；没有在每个 cel 上增加半 texel 内缩。因此不应把所有相邻 cel 的线性采样颜色贡献都无条件消除。真实设备的纹理分块、右/底 padding、565/4444/调色板格式、mip 和纹理尺寸依硬件及 flags 决定。本轮只固定一个不需 padding 的 RGBA8 (16×8) 纹理 piece。

`TextureData::Blt` 在整数/浮点目的坐标减 0.5 后发出顶点。非 centered 的 `BltTransformed` 在仿射变换后执行同样的半像素修正。D3D 的整数像素中心对应现代像素中心 x+0.5/y+0.5；参考转换将顶点加回 0.5，再用现代像素中心取样，不能重复减半像素。实际原版 D3D 的光栅设备没有运行。

加速路径的普通 RGB 混合为 SRCALPHA/INVSRCALPHA，加法为 SRCALPHA/ONE。参考先对 straight RGBA 进行 point/linear 采样，再将采样颜色乘 tint、采样 alpha 乘绘制 alpha；对不透明 framebuffer 应用颜色混合及8位舍入。输出 alpha 固定255，未声称 native framebuffer alpha 一致。

## 3. 生产代码

PopLib `src/native-pixel-reference.ts`：

- `NativePixelSurface` 接收真实 Graphics.DrawCommand，支持 image、rect 及明确近似的 Bresenham line。整帧黑色不透明清屏，逐命令保持 painter order 和 half-open clip。
- image 通过仿射变换逆映射像素中心，支持整数、拉伸、镜像、旋转及组合镜像旋转。采样使用父候选 `nativeImageSampling`，最近邻和线性按整张单 piece atlas 边界 clamp，而不是 cel clamp。对所有 RGBA 通道独立线性插值，再应用 tint/alpha，保持隐藏 RGB。
- `NativePixelReferenceRenderer` 拥有纯 CPU surface，通过 Canvas2D `putImageData` 提交已混合的最终不透明像素。Canvas 不再参与输入图集的插值或透明混合。提供 fromPixels、fromCanvas、releaseImage、destroy；输入复制、尺寸/数据校验及释放后状态检查。
- `src/resources/browser.ts` 新增可选 `BrowserImageRenderer.fromPixels`。支持该接口时，将 ImageLoader 已解码/合成 alpha 的 Pixels 直接交给 renderer，跳过中间 Canvas。旧 renderer 无此接口，仍走原 Canvas factory，原 manifest scaleMode 行为不变。新 reference 使用每命令原版采样，不使用资源 manifest 全局采样。此路径保存的是**解码后/alpha mask 合成后的 RGBA**；DirectoryAssetSource 的 createImageBitmap/Canvas 解码流程仍可能提前丢失 PNG 自带的透明 RGB，未替换原始图像解码器。运行时字形 fromCanvas 也不保证可恢复隐藏 RGB。
- WinFish `examples/classic/main.mjs` 只新增明确的 renderer=native-pixels 分支。正常 Pixi/Canvas 启动保持原策略，原渲染器不修改。浏览器完整游戏启动仍需要合法资源和相关环境。

本轮核对 Pixi 8.23.0 的 BufferImageSource、GL buffer upload、NPM blend 公开源码，但未在不能运行真实 Pixi/WebGL 的环境里贸然将 Pixi 改为 raw NPM。URL 及设计决定见 source-pixel-audit.json。

## 4. 实际环境及原版 C++ → Mesa 光栅化

Chromium 144 的 Canvas2D 可运行，尝试 SwiftShader、EGL、ANGLE GL 等多种 WebGL2 启动配置均返回无上下文。保留 browser-environment.json。PixiJS 8.23.0 本地安装包不存在。初始 loopback 浏览器导航受环境管理策略阻止；改用浏览器内存 Blob 模块加载实际已编译 ES 模块，不使用外网或改变浏览器策略。保存实际模块 SHA-256。EGL surfaceless 1.5 可运行；系统 libGLESv2.so.2 不存在，首次 GLES 启动失败，保留日志，改用已安装 libGL Mesa 4.5 compatibility profile。实际 renderer 是 llvmpipe (LLVM 19.1.7, 256 bits)，**软件光栅化，不是硬件 GPU**。

`native-pixel-geometry-oracle.py` 固定9份原版源码的 raw/LF SHA-256，提取实际 Graphics 绘制分派、D3D filter/blend/affine 入口、TextureData::GetTexture/Blt/BltTransformed、CopyImageToTexture8888 和原版 VertexList/DrawPolyClipped 裁剪函数，直接编译 SexyMatrix.cpp。受控非调色板 16×8 single piece，使用源函数实际生成 RGBA 上传字节、filter、blend、primitive 及顶点/UV，记录设备端 DrawPrimitive 调用。DDImage 到 D3D 使用隔离的加速 dispatch bridge；BltF 采用等价的 linear BltClipF 路径。没有执行真实 D3D/DirectDraw resource allocation，也没有模拟其全部硬件格式。GCC/Clang 的768场原始记录逐字节一致。

`native-pixel-egl.py` 将上述实际原版顶点和纹理输入真实 Mesa/OpenGL shader，使用相同 RGB 因子和 point/linear、全 texture clamp，读取 RGBA8 pbuffer。为便于对比 alpha 明确保留 framebuffer opaque。第一版采用通常的倒 Y 投影、倒序 readback，656/768满足每通道≤2的原标准；112场共456像素超差全部位于 clip y=9 或 y=29 边界行，所有384个无 clip 场景均通过。问题来自 D3D top-left 与 GL lower-left 对恰好位于像素中心边缘的取舍。最终 convention-aligned 投影将逻辑首行映射 GL 底行、直接读回逻辑行序，保留相同原顶点/UV/像素中心、全部场景及原容差。初版和最终原始像素都保留；脚本 `--y-down` 可复现初版差异。这是明确的坐标约定转换，不是移除差异像素。

每种编译器：768场×64×48 = 2,359,296像素，7,077,888个 RGB 通道，固定误差阈值≤2/255：

| 比较 | 通过场景 | 完全一致场景 | 最大RGB误差 | 超差像素 |
|---|---:|---:|---:|---:|
| 新CPU vs GCC-source/Mesa | 768/768 | 131 | 2 | 0 |
| 新CPU vs Clang-source/Mesa | 768/768 | 131 | 2 | 0 |
| 初次倒Y投影诊断 | 656/768 | 114 | 202 | 456 |
| 原有Canvas2D native sampling vs GCC-source/Mesa | 448/768 | 102 | 85 | 7573 |
| 实际Chromium新参考画布 vs Node新参考 | 768/768 | 768 | 0 | 0 |

合成矩阵包含整数、镜像、缩放、镜像缩放、浮点坐标、旋转、全纹理及 cel 边缘、正常/加法混合、非白 tint、部分透明度、clip。不是完整 D3D/真实商业素材的像素对照。每场独立背景 RGB(17,53,91)；多个依次叠加的场景不在此矩阵中，实际 Board smoke 和专项覆盖有限多命令组合。

## 5. 实际 Chromium 资源到画布输出

`native-pixel-browser-runner.py` 使用实际 Chromium + 编译后的 PopLib ES modules + 生产 ImageLoader/Graphics/NativePixelReferenceRenderer。将原版 C++ 记录的 16×8 合成纹理输入 loader。实际新 reference Canvas2D getImageData 共9,437,184字节与 Node CPU surface 完全一致（SHA-256 `7b20745187e690ae174ba8e7ecbd87d38d1c2dff32b6ce2badaf12e70a952f1b`）。

旧 Canvas2D 路径在同一纹理的32个全透明且含隐藏 RGB 像素均丢失原 RGB。新的 direct fromPixels 完整保留这份 post-decode RGBA。实际 split RGB/alpha mask loader 测试得到 `[255,0,0,255,0,255,0,0]`，在指定拉伸边缘读回 `[100,60,0,255]`，符合先插值颜色/alpha再混合的预期。浏览器测试不执行真实 Pixi GPU。

`native-pixel-board-smoke.mjs` 让真实 ClassicGame/Board 产生640×480画面的实际 Graphics 命令，使用12个合成纹理、inert font（不验证真实字体），8帧、190命令。连续 Draw 的像素 hash 和模型快照均一致。纯 CPU raster 平均约57ms/帧，最大约157ms；仅此小 fixture 测量，不是完整游戏性能。保留 opt-in reference，不替换正常后端。

## 6. 固定关卡回归与测试

直接重放父 Native-Sampling 的全部32场 batch-3 固定输入/Update/Draw，不改变原策略或运行预算。使用记录 renderer 比较历史绘制命令摘要及独立 sampling 元数据，不声称使用新 CPU renderer 渲染完整32场。

- 32/32 完整历史报告一致；1579/1579 完整快照 hash 一致，未删字段或改 RNG 模式。
- 32/32 采样统计完全一致；0场旧绘制命令摘要变化。
- 21胜11败，957,882次 UpdateFrame、319,284次 DrawFrame、522,539次指针事件；36,374,434条既有绘制请求。
- 两个完整仓库 npm run build 成功，PopLib 复制原有 OpenMPT 资产，WinFish 872×3语言目录和全量 TS 编译通过。没有安装真实 Pixi，也没有完成浏览器正式客户端全量资源运行/打包验收。
- 新增12项 reference 测试全部通过。PopLib全部13个测试文件78/78；WinFish 39个既有模型/UI文件462/465，保持同样三条历史 Breeder 失败断言，不修改断言。无新增回归失败：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

## 7. 尚未验收及下一阶段

目前是单 piece A8R8G8B8 等价 RGBA8、静态 atlas、opaque RGB framebuffer 的参考方案。实际原版硬件纹理分块/尺寸/右底 padding、565/4444/调色板、mip、alpha framebuffer、采样舍入/边缘覆盖、全矩阵/triangle API、AA line、完整物理 Widget 树、原版商业素材、真实 Pixi/WebGL 与原版 D3D 驱动尚未全量验证；原版完整 Board 连续运行仍为0。直通资源通道不修复浏览器原 PNG 解码已丢失的隐藏 RGB。当前实测环境只有软件 OpenGL 与真实浏览器 Canvas2D。不会将合成像素的 scoped 结果作为正式发布验收。

下一阶段优先依据 `CreateTextureDimensions`/`GetBestTextureDimensions`/`CopyImageToTexture8888` 和低色深上传函数，建立可选择的原版纹理 piece 与 padding/格式参考；真正修改 Pixi 上传及 alpha 混合前，必须具备真实 PixiJS/WebGL runtime 验证条件。避免增加没有源依据的逐 cel inset 或强制透明边缘清理。

## 8. 复现（供归档，不要求用户本机测试）

恢复两个 bundle 到同级 winfish-web、poplib-web，WinFish 的 node_modules/poplib-web 指向该 PopLib。分别执行 npm run build。然后：
- `python -S tools/qa/native-pixel-geometry-oracle.py --native-source <WinFish-master/source> --poplib <PopLib> --out <geometry> --compiler g++`（Clang 同样）。
- `python -S tools/qa/native-pixel-egl.py <geometry/native.jsonl> <egl>`；`--y-down` 重现初始诊断。
- `node tools/qa/native-pixel-node.mjs <geometry/cases.json> <geometry/native.jsonl> <web.rgba>`。
- `python -S tools/qa/native-pixel-compare.py <web.rgba> <egl/pixels.rgba> --out <report.json>`；初版及旧Canvas比较可用 --diagnostic 保留失败结果，不能作为通过。
- `python tools/qa/native-pixel-browser-runner.py --winfish <Web> --poplib <PopLib> --geometry <geometry> --out <browser>`；可选 Playwright/Chromium，仅加载本地编译模块到浏览器内存。
- `node tools/qa/native-pixel-board-smoke.mjs`。
- `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。
- PopLib `node --test tests/*.test.mjs`；WinFish 所选测试见证据包 test-selection.json。
