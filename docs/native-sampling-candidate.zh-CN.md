# 原版加速纹理采样与 Pixi 渲染后端候选

## 1. 基线及范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`（不修改、不发布）。
- 直接父候选 Widget-Clip：`b01d38eaa814e17099e21151eff1c841b0568b95`。
- 父 PopLib：`a80993af543fc6290b848037eb52b3821a8a5ad0`。本轮同时修改 PopLib 生产渲染层及 WinFish 浏览器启动参数和 QA 工具。
- 保留 `native-mt-tank4-crown-order-experiment`。没有新增 RNG 模式、存档字段、游戏事件或模型更新逻辑。
- **主动选择独立渲染开关**：浏览器 URL `?sampling=native` 启用 `native-accelerated`；默认仍为 `legacy`。`?renderer=canvas&sampling=native` 选择同策略的 Canvas2D 参考渲染。该参数是画面策略，不自动改变游戏模型 RNG 模式，也不声称启动了完整 Tank4 实验模型。
- 不要求本机测试。原版完整 Board 连续运行次数仍为0。

## 2. 原版源码依据

原版 D3DInterface 的普通 Blt/BltMirror 默认 linearFilter=false；StretchBlt 根据 !fastStretch 设置过滤；BltF 和 BltRotated 的加速分支使用 linear。Graphics::SetLinearBlend 只控制 BltMatrix 和纹理三角形调用，不能把它当作所有绘制的全局采样开关。原版全局变换栈强制 linear，当前 Web Graphics 未迁移其完整 D3D 全局变换栈、矩阵/纹理三角形绘制 API。

原版 SetupDrawMode 的普通 RGB 混合因子为 SRCALPHA/INVSRCALPHA，加法为 SRCALPHA/ONE。现有 Pixi 适配器的 normal/add 映射保留；没有引入另一套亮度算法或自定义 shader。Pixi 的预乘与非预乘纹理路径需保留 alphaMode；不能将原版直通 alpha 的因子不加转换地等同于 WebGL 预乘颜色因子。底层 framebuffer alpha、舍入、色彩空间及透明图集边缘像素仍未验收。

## 3. 实际生产实现

### 3.1 每条 Graphics 命令保存 sampling

- `ImageSampling='nearest'|'linear'`；`SamplingPolicy='legacy'|'native-accelerated'`。
- `DrawImage` 和非拉伸整数镜像为 nearest；实际 SetScale 生效的普通绘制走 stretch；整数镜像保持原有绕过 SetScale 的规则。
- 显式 dest Rect 或宽高的绘制始终是 stretch，即使源和目标尺寸相同，也遵循 fastStretch。
- `DrawImageF`、`DrawImageRotated`、`DrawImageRotatedF` 始终 linear，包括零角度旋转。保留既有 PopLib 顺时针度数 API；原版参考角度按逆时针弧度转换。
- 保留历史 DrawState.nearest/linear 原字段及图形几何，不更改历史绘制摘要定义。外部手工旧命令没有 sampling 时采用可见几何推断，无法精确区分等尺寸拉伸和零角度旋转；新 Graphics 命令不需要推断。

### 3.2 Pixi 8.23.0 独立采样源

根据项目已锁定版本的官方 API 文档及公开源码核对 TextureSource.from、CanvasSource、TextureSource 资源生命周期、WebGL blend mode 映射。源码链接及结论保存于 source-sampling-audit.json；当前环境没有运行真实 PixiJS 包。

`PixiRenderer` 的 native-accelerated 模式为每个原始静态图像 TextureSource 按需创建 nearest/linear 两种独立源。保留 resource 引用、逻辑尺寸、resolution、format、alphaMode；明确 min/mag/mipmap 过滤、clamp-to-edge、单 mip level、不自动生成 mipmaps。此处单级 mip、全源 clamp 是明确的实现范围，不声称原版所有纹理分块、mip 或边缘采样完全一致。图集区域缓存键包含采样方式；共享原始资源，不逐条命令改写原源的 style。代价是最多两份独立的派生纹理源/GPU 上传（原资源自身如另外渲染还可能占用内存），未实测实际 GPU 内存和性能。

- native 模式只支持活的 CPU-backed 静态图像资源（本游戏正常浏览器 loader 创建的静态 Canvas）。不支持动态画布刷新、视频、压缩/Buffer 或 render-target 克隆。调用方须保持像素内容不变；尺寸或已缓存资源身份变化会明确拒绝。不能检测任意同尺寸内容写入。
- 在创建 CanvasSource 之前检查物理尺寸，避免其构造过程重置原画布；构造后复核逻辑和物理尺寸。缺少 TextureSource.from 时 native 模式初始化明确报错，不悄悄将所有绘制降为线性。旧 legacy 模式仍可用原适配器 API。
- 原始 source 不随派生帧删除而释放。Image 别名及不同未裁剪 atlas texture 共享 source 的所有权计数使用 weak maps。释放最后一个 texture handle 后删除它的派生帧，最后一个 source 用户退出才销毁该 source 的派生采样源。renderer.destroy 清理派生资源，保留资源管理器所有的原始资源并允许后续 releaseImage。合同仍是 resource owner 显式释放；不支持绕过 renderer 直接销毁被共享的底层源。
- 不重排 clip 批次，镜像拉伸及 pivot 变换保留。外部同时给 mirror/rotation 的命令修正镜像 pivot，匹配 Canvas2D 既有组合变换顺序。当前 Graphics 本身不会同时生成两种变换。
- CanvasReferenceRenderer 可选择相同采样策略；legacy 仍按其既有 !nearest 设置 smoothing。Canvas 与 GPU 的具体插值及 atlas 边界并不保证逐像素相同。

## 4. 真实源码专项

固定9份原版参考源码的原始和规范化LF SHA-256。参考端执行真实 Graphics 绘制分派、TRect::Intersection、SetLinearFilter、D3DInterface::SetupDrawMode/Blt/BltMirror/BltClipF/StretchBlt/BltRotated/BltTransformed 等函数，并直接编译原版 SexyMatrix.cpp 与原始头文件。测试 endpoint 记录过滤状态、混合因子和变换四角，DDImage 到 D3D 的加速分派为明确隔离的桥接投影。测试全部保持 sprite 在 viewport 内，空全局变换栈；BltF 采用其可见未裁剪分支。不是执行完整 DDImage、真实 D3D texture tessellation、半像素偏移或 GPU 采样。

Web 端执行真实 Graphics 和 PixiRenderer，注入结构 fixture（不是安装运行真实 PixiJS）。对比实际 sprite 的选中采样源、源矩形、tint、alpha、blendMode、四角几何；参考端记录真实 D3D 因子并检查正常/加法选择，Web 端仅比对映射 mode，非 GPU blend register 对照。原版浮点变换与 Web double 的几何容差0.001像素。

| 编译器 | 匹配 | 最近邻 | 线性 | 加法 | 最大四角误差 |
|---|---:|---:|---:|---:|---:|
| GCC | 1536/1536 | 688 | 848 | 768 | 0.000012228 |
| Clang | 1536/1536 | 688 | 848 | 768 | 0.000012228 |

16种 API 路径，交叉 fastStretch/linearBlend/混合模式/缩放/尺寸/角度/alpha；零角度、等尺寸拉伸、旋转默认/显式中心、负角度、镜像、atlas cel 等包含在内。最终构建后的两个 Web oracle 输出逐字节复核一致。

## 5. 固定关卡回归

直接父候选 Widget-Clip 的 batch-3 原有32场固定物理输入及 Update/Draw 事件流，不重新决定玩家动作。

- 32/32完整历史报告一致，包括所有原绘制命令摘要、绘制检查点、游戏轨迹与随机数/事件摘要。
- 1579/1579完整状态哈希一致，不删字段、不更换实验模式。
- 21胜、11败；957,882次 UpdateFrame、319,284次 DrawFrame、522,539次输入。
- 36,374,434条既有绘制请求数不变。历史命令摘要不含本轮新 sampling 字段，新增字段单独统计。
- 图像命令 31,522,352 条，nearest 15,263,655，linear 16,258,697，遗漏 0；缩放 7,347,068、镜像 6,054,898、加法 3,824,198（这三种计数可重叠）。按 art 分类的 linear 数量和每局摘要均保存。
- 这些整局重放使用实际 Graphics 记录 renderer，不是将数千万命令送入真实 GPU。未将此前另外64场不同 Draw 频率场景算成本轮新验证。

## 6. 回归及构建

- 新增13项 PopLib 采样、镜像、资源生命周期、Canvas2D 策略及兼容边界测试全部通过。
- 本轮 PopLib 所有12个测试文件共66/66通过（上一轮选取51项；本轮还执行原 Pixi 适配器和嵌入 OpenMPT WASM 两个此前未选中的测试）。Pixi 测试使用结构替身；OpenMPT WASM 测试执行随仓库实际 WASM。
- WinFish 同一39文件模型/UI 回归 462/465，仍只有既有3项 Breeder 失败，未改断言：Actual meal performs growth, hunger fade, sound and removal；Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale；Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration。
- **两个完整仓库的 npm run build 均成功**：PopLib 全 src TypeScript 和 libopenmpt 资产复制，WinFish locale catalogs 872 keys × 3 和全 src TypeScript；不是此前受限的便携编译子集。当前仍无真实 Pixi 依赖安装/浏览器或 GPU 验收，不是可玩客户端的实际浏览器验收或发布包测试。
- 原版实际商业资源仍未恢复（前一轮19项实际 atlas 可用性为 missing-resources）。未伪造真实图集，不要求用户本机运行验证。

## 7. 后续与复现

本轮优先解决采样控制及 source 生命周期，而非添加原版不曾调用的延迟 overlay。后续可在合法原版素材及真实浏览器依赖可用时执行实际 GPU 对照，特别是透明图集边缘、半像素坐标、预乘透明度、缩放/mirror 和 additive 混合。当前可继续在无商业素材条件下检查 atlas 边缘及采样映射的合成图像端到端渲染；真实像素一致性仍是明确独立验收门槛。

先恢复两个 Git bundle 的对应分支，构建 PopLib 与 WinFish，并保证 WinFish 依赖解析到该 PopLib（证据环境使用本地 node_modules/poplib-web 符号链接）。原版源 oracle：
`python tools/qa/native-sampling-oracle.py --native-source <WinFish-master/source> --poplib <PopLib> --out <新目录> --compiler g++`
另运行 clang++。固定重放：
`node tools/qa/native-sampling-replay.mjs <batch-3目录> <报告.json> <Widget-Clip replay-final.json>`。
PopLib 测试：`node --test tests/*.test.mjs`。WinFish 选取文件列表及日志见证据包。复现说明供归档使用，不要求用户本机测试。
