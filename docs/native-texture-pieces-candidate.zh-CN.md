# 原版纹理分块、低色深上传及多块像素参考候选

## 1. 基线和范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，保持原样，不发布。
- 直接父 WinFish Native-Pixel-Reference：`ce1d2c514eba33e01fee6f37807ffea8fe90ee54`。
- 直接父 PopLib：`274852fd33581d9c1cfe341b9ff9da34f2ac84ca`。
- 仅扩展独立 CPU 像素参考后端及资源标记传递。没有修改游戏模型、输入策略、既有 RNG 实验模式、存档 schema、Graphics 命令字段或正常 Pixi/Canvas 渲染行为。
- 新启动配置 `?renderer=native-pixels&texture-profile=native64`；64×64 尺寸及长宽比取源代码 fallback，支持格式掩码7（8888/4444/565）为明确选择的模拟能力，不是实测原版或用户硬件。普通 `renderer=native-pixels` 保留上一轮原始 RGBA8 单图参考，默认浏览器渲染不变。
- 不要求用户本机测试。商业原版图集仍缺失，原版完整 Board 连续运行次数仍为0。

## 2. 实际生产代码

PopLib `src/native-texture.ts`：

1. `nativeTextureLayout` 映射 GetBestTextureDimensions 与 CreateTextureDimensions：内部分块采用源二次幂余数启发式（浪费超过64时尝试缩小，直到余数小于64或为二次幂）；边缘及 Minimize 标记使用向上二次幂，Force64 标记提前返回64×64；再应用最小尺寸/长宽比。独立处理末列宽度、末行高度和角块。仅支持显式规范化的正二次幂 min/max caps（max≤1024）与有效长宽比，设置参考内存预算；不声称覆盖任意异常旧驱动 caps。
2. `nativeTextureSlices` 对照 GetTexture 对源矩形按实际物理 piece 切分，保留局部 UV 边缘，不作任意 cel 半像素内缩。
3. `nativeTextureAlpha` 对应普通非 forced CommitBits；直接像素与完整256项调色板分别扫描，alpha=0为trans，1..254为alpha。
4. `chooseNativeTextureFormat` 对应 CreateTextures 格式优先级，包含 opaque565、8888 override、成功Palette8、palette失败时清除支持位、4444偏好及不可用8888 fallback。返回选择及可分配状态。实际参考 Atlas 对不可分配格式拒绝构造。每次选择的 palette outcome 和 caps 独立传入，不模拟设备全局缓存/资源耗尽/持久 capability 变化。
5. `uploadNativeTexturePiece` 对应四种原始纹理上传及 CopyImageToTexture：以 little-endian ARGB8888/4444/565 或8位索引写入调用方指定 pitch；只写有效图像区、首列右 padding、紧邻的一整行 bottom pitch（包含原有 pitch 未写字节）。不会将其余 padding 全部清零或复制。Fixture 以0xa5初始化表面，核对每个字节；实际 CPU Atlas 的初始 padding 为0以保证确定性，不将未定义内存的0称为原版行为。
6. \`NativeTextureAtlas\` 预备真实 packed piece bytes；格式量化在采样前执行。4444展开按17倍，565按5/6位 UNORM 数学归一化；不能混同原版 CopyTexture*ToImage 用于软件读回的截断位移。Palette8输入需要显式原始256项ARGB及索引，未新增自动 palettize；采样时由索引取颜色。
7. 参考采样使用图像边坐标选择物理 piece，再在其物理边界内 point/linear；普通图集cel边缘仍可读取相邻像素，物理分块接缝不跨 piece 过滤。只采样有效内容和已复制的第一列/第一行 padding。最近邻在整数 texel 边界选 floor；精确镜像横向 piece 接缝选择目标空间右侧，任意旋转接缝中心及硬件精确插值 tie 尚非完整栅格模拟。

\`NativePixelSurface\` 支持原 Pixels 或 NativeTextureAtlas 源；未改变原始 Pixels 路径。NativePixelReferenceRenderer 可选 caps 构造参数，复制并冻结配置；fromPixels在指定 caps 时生成Atlas。browser ImageLoader 新增可选第四参数传递 resource texture flags，ResourceManager 依据真实资源标记是否存在设置 Minimize、Use4444、Use8888；普通生成背景mask 不擅自赋予原生 flags。原有 factories 可忽略可选参数。实际商业资源尚不可用；浏览器 PNG 解码及 runtime glyph Canvas 仍可能在此之前丢失隐藏RGB，未新增PNG解码器或 palette quantizer。浏览器选项未通过完整游戏资源启动验收，仅测试实际 loader、reference renderer 及合成资源。

## 3. 真实 C++ 布局及上传字节对照

\`native-texture-oracle.py\` 固定4份原版源码 raw/LF SHA-256，提取真实 CommitBits、CreateTextures、GetBestTextureDimensions、CreateTextureDimensions、GetTexture、CopyImageToTexture及四种具体复制函数。真实源函数执行 Win32 32位DWORD、ulong和16位ushort含义。DirectDraw surface allocation、palette creation、Lock/Unlock、ReleaseTextures等为明确的内存记录 fixture；初始化所有表面为0xa5，使用4字节对齐pitch再加8字节额外pitch。没有执行真实D3D/DirectDraw资源分配或GPU驱动。

每种编译器：

| 指标 | 结果 |
|---|---:|
| 尺寸布局案例 | 480 |
| 选择/上传案例 | 486 |
| 全部精确匹配 | 966/966 |
| piece records | 75,025 |
| GetTexture UV slices | 57,536 |
| 成功模拟上传 | 430 |
| 选择了不支持格式、分配拒绝 | 56 |
| 8888/4444/565/Palette8成功数 | 198/124/72/36 |
| 完整初始化后 pitched bytes（含palette） | 5,125,632 |
| native/TS payload SHA256 | d5031f20581a16faccaec1b431891180675680d337ecdcc0dc17eb747255f849 |

GCC和Clang全部记录及上传数据逐字节一致；最终完整TS构建后再执行两个 Web adapter，仍与各自 native 原始结果完全一致。拒绝的分配场景用模拟设备能力控制，不作为真实设备拒绝的实测。

## 4. 多块纹理实际像素

固定此前9份原版图形源码的raw/LF SHA-256。新 \`native-texture-pixel-oracle.py\` 在上一轮真实 Graphics/D3D/TextureData 顶点及裁剪提取基础上，使用原版 CreateTextureDimensions 和完整纹理上传函数生成四份19×13纹理图像、每张6个物理块（内块8×8，右/底为实际padding），记录真实各块packed bytes及 D3D DrawPrimitive 顶点/UV/纹理身份。用既有隔离 DDImage→D3D dispatch bridge；此处4种格式显式选择，格式选择已由上一节实际CreateTextures单独核对。GCC/Clang 768场几何及上传记录完全一致。

\`native-texture-pixel-egl.py\` 将实际纹理与顶点记录交给 Mesa llvmpipe OpenGL4.5/EGL1.5，以原 half-pixel 对应的现代像素中心、已验证的逻辑行投影、straight alpha、原normal/add RGB因子渲染。真实GL使用packed RGB565/RGBA4格式上传；ARGB8888按字节重排；Palette8实际原版索引与palette展开为RGBA8供GL，未执行真实indexed硬件纹理。输出不透明RGBA8，比较RGB；帧buffer alpha仅检查255，不声称原版alpha framebuffer一致。

768场×64×48 = 2,359,296像素，7,077,888个RGB通道。容差仍为2/255，未放宽。

| 格式 | 匹配 | 完全一致 | 最大通道误差 |
|---|---:|---:|---:|
| ARGB8888 | 190/192 | 17 | 163 |
| ARGB4444 | 190/192 | 17 | 178 |
| RGB565 | 190/192 | 34 | 172 |
| Palette8（GL展开） | 190/192 | 16 | 87 |
| 合计 | 760/768 | 84 | 178 |

两个编译器输出的Mesa实际像素逐字节一致。全部56个超过容差的像素出现在8个 mirrored-nearest stretch 场景同一目标y=29行，解析源V精确等于11。物理piece边界是8的倍数，所以此差异并不是piece边缘，而是nearest纹素整数边界的浮点插值/取整差异。参考采用明确 floor；当前Mesa结果表现为选择相邻行，原版D3D driver真实tie行为未知。保留所有失败case、像素坐标及原始数据；状态为 mismatch-scoped，不改阈值或删case，不强制模拟Mesa tie。不能据此宣布完整多块像素验收通过。

\`native-texture-browser.mjs\` 通过上一轮实际Chromium离线ES module QA runner的 --texture-pieces 选项执行真实loader（前三种RGBA输入格式）、显式索引Atlas（Palette8）、Graphics及reference renderer。实际画布 readback 768/768 与Node逐字节一致，9,437,184字节，SHA-256 48470948b454c62b8f93e91d4eb61aec7ba093a256b0d241aae9174b2286ccdb。实际浏览器packed数据与C++一致。旧单块参考768场的Node像素与父归档逐字节一致。Chromium实际Canvas2D执行，不是WebGL或Pixi；Mesa为软件GL而非硬件GPU或原版Direct3D。

## 5. 关卡及构建回归

- 父Native-Pixel-Reference 32场 batch-3 固定物理输入/Update/Draw完整报告32/32一致，21胜11败。
- 1579/1579完整状态hash一致，无字段删除、模式归一化；旧绘制命令摘要32/32一致，独立sampling统计32/32一致。
- 957,882次UpdateFrame、319,284次DrawFrame、522,539次输入、36,374,434条绘制命令。实际重放仍使用记录式renderer，而非将全关卡以新CPU纹理后端逐像素执行。
- PopLib及WinFish完整 npm run build 成功，WinFish 872×3语言资源。实际商业资源、正式游戏浏览器/Pixi运行和发布包未验收。
- 新增13项专项测试13/13；PopLib 全部14文件91/91；WinFish原39文件462/465，历史三条失败断言保持原样，不新增失败：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 新测试fixture最初误用193（距256仅63，按源规则不缩分块）而非191，以及错误调用异步ParseResourcesFile/漏资源ID前缀，修正测试输入/API后13/13。初始日志保留，未改源对照或预期的实际源码规则。

## 6. 后续与限制

下一阶段优先解决最近邻边界和旋转接缝的精确覆盖规则：先从原版 D3D texture filter、真实D3D顶点/裁剪和硬件可观察证据确认 tie 行为，再扩展矩阵/三角形路径。若原版硬件/实际D3D环境仍不可运行，应把精确tie作为未定的设备行为而非猜测硬编码。另一个独立方向是透明RGB的原始图像解码和原版palette quantization；本轮只支持显式索引/调色板，不声称Palletize已迁移。真实Pixi包/浏览器WebGL、真实商业图集、完整原版Board连续运行仍未验收；无正式发布。

## 7. 复现（供归档，不要求用户本机测试）

两个bundle按相应分支恢复到同级winfish-web/poplib-web，WinFish node_modules/poplib-web解析到该PopLib，分别npm run build。
- 布局与上传：\`python -S tools/qa/native-texture-oracle.py --native-source <WinFish-master/source> --out <新目录> --compiler g++\`，另用clang++。
- 多块源顶点：\`python -S tools/qa/native-texture-pixel-oracle.py --native-source <WinFish-master/source> --poplib <PopLib> --out <geometry> --compiler g++\`。
- GL读回：\`python -S tools/qa/native-texture-pixel-egl.py <geometry/native.jsonl> <egl>\`。
- Web读回：\`node tools/qa/native-texture-pixel-web.mjs <geometry/cases.json> <geometry/native.jsonl> <web.rgba>\`。
- 完整比较：\`python -S tools/qa/native-pixel-compare.py <web.rgba> <egl/pixels.rgba> --diagnostic --out <report.json>\`（diagnostic保留已知失败，不能作为通过）。
- Chromium：\`python tools/qa/native-pixel-browser-runner.py --winfish <Web> --poplib <PopLib> --geometry <geometry> --out <browser> --texture-pieces\`。
- 固定重放：\`node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>\`。
- PopLib \`node --test tests/*.test.mjs\`，WinFish测试选择见证据包。
