# 原版 ImageFont 缩放图集及软件 StretchBlt 候选

## 1. 基线与实施范围

- 正式稳定版 v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，保持不变。
- 直接父 WinFish `f27c427f6814558b54951e0d277df1a4e4c24ee3`；直接父 PopLib `59325fad94c9a28c996ae54e75be5bdc9c31019e`。
- 本轮在既有 opt-in `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native` 路径实现真实缩放字体图集。默认渲染器、普通 ImageFont 路径、游戏模型、输入、随机流及存档未修改。
- 只迁移字体生成实际使用的 normal/white/full-contained rectangle SlowStretchBlt。未迁移一般软件裁剪、镜像、FastStretchBlt、其他软件绘制、原版 DDImage 设备表面复制或 GPU 驱动。原版完整 Board 连续运行仍为0。

## 2. 实际生产代码

`src/resources/native-software-stretch.ts`：按原版 `MI_SlowStretchBlt.inc` 实现横向257、纵向256整数权重的两阶段滤波。分别处理放大、缩小、等尺寸，并保留中间32位累计、最终移位和截断。完全透明像素不覆盖目标；有 alpha 像素保留原版颜色乘 alpha 的特殊混合，不按新目标 alpha 重新归一化。透明初始图集、不同字形尺寸及256字节顺序拼接遵循 `GenerateActiveFontLayers()`。白色化设 RGB=255，保留 alpha；原 C++ 指针递增表达式在早期语言标准的求值顺序不确定，当前只验证 GCC/Clang C++17 规定的行为，未验证历史 MSVC 二进制。

原版放大循环还会读用于丢弃边框的像素，并无条件读取零权重邻居。Web 不复现越界读取；只计算有效输出，对实际需要的样本做范围校验。限定整数、源/目标完整包含的矩形，拒绝自 blit、非法尺寸或超出安全工作区。单图及活动缩放图集累计上限16 Mi像素，两个中间工作数组各不超过16 Mi个Uint32元素。零面积不创建实际纹理。

`ImageLoader.loadWithPixels()` 返回实际解码像素及图像；显式 CPU 缩放字体工厂启用时，descriptor loader 保留解码像素副本，避免从565/4444、调色板化后的上传纹理或 Canvas 预乘像素逆推原图。相同图层资源共享保留源；生成图集交给既有 CPU 纹理准备，依配置尝试无损调色板化，超过256色保留原始颜色。

`NativeLayeredImageFont` 支持活动缩放层实际生成、SetPointSize/SetScale/标签变化/白色化失效重建、GetScaledAtlasPixels诊断、GetActiveImage及 DrawStringEx 对应生成图集。未提供 CPU 图集工厂时继续明确拒绝缩放层。生成过程先完成全部活动层，再提交 layout；零面积活动层仅保留几何/度量。Duplicate 保留独立状态，对已生成的缩放层从源图重新生成独立图集。此为 Web 的 CPU 内存所有权设计，不等同原版 DDImage::CopyImage。派生 Image 不持有外部 GPU 资源，失效时删除字体当前引用，仍由排队绘制命令持有旧 Image，待无引用时由 GC 回收；没有为测量内存回收时间声称原版引用计数一致。

## 3. 源码对照

`native-scaled-font-oracle.py` 锁定20份原版文件。复用原字体 oracle 的真实 descriptor/FontData/DrawStringEx、GenerateActiveFontLayers，增加真实 MemoryImage::Create、CommitBits、Palletize、StretchBltClipHelper、SlowStretchBlt、FastStretchBlt、StretchBlt、Graphics rectangle DrawImage 和完整 Quantize.cpp。实际请求始终 slow。GetBits采用受控的新图像零初始化及 palette 展开 fixture，未模拟原版 NativeDisplay/D3D RecoverBits。源图分配额外定义的 padding，分别运行两种 padding 模式并比较整个记录；有效结果不依赖 padding。未声称原版原始未定义越界读安全。原文件 body 未改，兼容头及 Win32 32位 packed types 如上一轮。

| 每编译器 | 数量 |
|---|---:|
| 独立软件缩放 | 1,684/1,684 |
| 字体联合 | 1,800/1,800 |
| 全部场景 | 3,484/3,484 |
| 原始/索引来源的独立缩放 | 842 / 842 |
| 生成缩放图集 | 2,490 |
| 全部输出像素 | 2,222,100 |
| 有效调色板项 | 118,969 |
| 有效索引字节 | 1,609,704 |
| 最终非零文字绘制请求 | 14,310 |
| drawnAreas | 18,900 |

GCC 与 Clang 各自两种 padding 记录、实际 Web 适配输出均匹配；两编译器的原始 native-pad0 JSONL 逐字节一致 SHA256 `87127f6cb7ea597296b7b2e97109f7da41c0c8892ed2d50b7b7c5387f25a02e3`。包含五种源颜色模式、透明/部分透明/不透明、缩小/等尺寸/放大、混合比例、非零背景、最后一行列和1px、字体点数/比例/标签/白色化、零面积、超过256色回退。输出记录比对原始32位像素、palette 有效项/indices/alpha flags，以及实际新字体方法生成的度量、draw width/areas、有效绘制请求与调用方状态恢复。

初始 oracle 的 Web 资源 fixture 对任意 png 路径返回图像，意外制造不存在的自动遮罩，导致字体联合阶段1620场不匹配；修正文件存在集合和零面积 alpha 标记后全匹配，最终两编译器重新实际执行。初始失败报告与日志保留，未更改生产缩放公式以适配测试数据。最后追加实际 DrawStringEx 比较。原版最终文字绘制仍为 Graphics 请求记录，不是原版 framebuffer 像素。

## 4. Chromium 实际资源与绘制

`native-scaled-font-render-input.py` 从 final oracle 固定选择120组，覆盖每descriptor/point/scale/white组合，均衡5种像素模式及3种标签集。使用真实编码TGA文件，实际 `DirectoryAssetSource(native-straight)`、ResourceManager、NativeLayeredImageFont、NativePixelReferenceRenderer (native64-palette)。Node 与 Chromium 逐场核对实际生成图集原像素及有效 palette、实际纹理转换结果、度量、drawnAreas/width、Graphics 命令、调用方状态、画布读回。

- 120/120通过；165个缩放图集，130个实际Palette8转换，31个超过256色回退，4个零面积无纹理。954条有效绘制，92帧非黑。
- 浏览器与Node的120×64×48×4=1,474,560字节读回完全一致；SHA256 `cb1a25657874591a3952fa7eb036f34e4140ef69bdc6a1642716be2cba555491`。
- 真实 Chromium Canvas2D 仅提交 CPU 已算出的 framebuffer；不宣称 WebGL、原版硬件/商业字体验收。
- Chromium runner 有环境自身 artifact_tool spreadsheet warmup 日志，但进程退出码0且全部断言通过，与本项目无关。

## 5. 测试与构建

两仓库最终 npm run build 成功，WinFish 872×3 locale keys。新增11项测试，含等尺寸软件滤波、双轴权重、单像素最后一行列、透明覆盖、非法边界拒绝、白色化、原图保留、绘制队列旧图集、Duplicate 独立及恢复 unscaled/零面积。原上轮 generic loader 拒绝缩放断言仍保留，仅明确错误原因。PopLib 全部18文件142/142；WinFish原39文件462/465，相同3项历史断言失败，不修改验收。
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

## 6. 限制与下一阶段

真实商业素材/字体、实际原版 Direct3D、PixiJS/WebGL、完整原版 Board 连续对照仍未验收。前轮8个nearest tie、32个非直角subpixel差异本轮不改，不重新运行 Mesa 矩阵。本轮新增 SlowStretchBlt 与 font atlas 软件像素对照，仅支持完整包含的矩形，尚非 MemoryImage 通用软件绘制器。原版 DDImage CopyImage 的实际软件/设备表面行为、全部裁剪/镜像/fast stretch/通用颜色填充与 blend 未迁移；白色化历史编译器行为未实测。下一轮优先审计 `MemoryImage::NormalBlt`、`AdditiveBlt`、`Blt` 和实际 `SexyAppBase::CopyImage` 路径，继续区分软件/加速后端的像素语义，避免把现有 accelerated 参考误当作原版软件混合。

不发布新稳定版本；无需用户本机测试。

## 7. 复现

恢复两个bundle至同级winfish-web/poplib-web，WinFish依赖解析至本轮PopLib。分别 npm run build。
- `python -S tools/qa/native-scaled-font-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++`，另用clang++。
- `python -S tools/qa/native-scaled-font-render-input.py <newdir> <render-input.json>`。
- `node tools/qa/native-scaled-font-render-node.mjs <render-input.json> <node-output-prefix>`。
- `python tools/qa/native-scaled-font-render-browser.py --winfish <Web> --poplib <PopLib> --input <render-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 最终编译产物固定重放

沿用父候选32场batch-3物理输入/Update/Draw固定记录，最终编译后的实际模型和记录式renderer全部重放完成。32/32 gameplay projection一致，1579/1579完整状态hash一致，32/32绘制摘要及独立采样统计一致，21胜11败；957,882次Update、319,284次Draw、522,539次输入、36,374,434条绘制命令。该合成记录式renderer不运行真实字体图集整局像素，不将其计为新字体商业素材验收。三个历史模型失败断言仍保留。
