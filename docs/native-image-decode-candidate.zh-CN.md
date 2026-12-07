# 原版图像解码、透明 RGB、遮罩及 ImageFont 图集候选

## 1. 基线与范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，保持原样，不发布。
- 直接父 WinFish Native-Palette：`62b21feaa569f4fbdcf34d76cb494d683354f3c8`。
- 直接父 PopLib：`4f278c5b35af3391b7a8b8b5f51dd589746624f3`。
- 本轮只修改资源读取、图像解码、可选透明遮罩顺序及自有字体图集处理；不修改游戏模型、输入策略、RNG、存档字段、绘制命令或原有 Pixi/Canvas 后端。
- 新显式参数 `?renderer=native-pixels&texture-profile=native64-palette&decode=native`。仅当 renderer=native-pixels 且 decode=native 时，游戏启动使用 native-straight DirectoryAssetSource；texture-profile=native64-palette 是前一轮已建立的独立调色板/低色深参考配置。缺省仍使用原浏览器解码。页面水族箱和游戏共用此次明确选择的本地资源源；这不是默认渲染器变更。
- 原版商业素材仍未恢复，完整原版 Board 连续运行数仍为0。无需用户本机测试。

## 2. 原版解码与新生产代码

`ImageLib::GetPNGImage` 使用项目内 libpng 1.0.5，设置 expand、filler、palette-to-RGB、gray-to-RGB、BGR。PNG RGBA 直接存为 Win32 32位 BGRA/ARGB word；没有调用色彩/gamma变换，没有经过Canvas预乘存储。原版 TGA只检查32位及descriptor=40，然后直接读取像素，不检查/处理RLE、ID或色表等字段。16位PNG及Adam7隔行路径也缺少相应安全转换/行调度。

新增 `src/resources/native-decode.ts`，以安全、受限的独立TS路径实现已确认的有效输入子集，不在实际浏览器运行1999年的原版libpng代码：
- PNG：合法非隔行灰度/索引1/2/4/8位，RGB/GA/RGBA 8位；验证签名、chunk CRC、基本顺序、临界chunk、palette/tRNS、像素尺寸及压缩数据长度；使用平台DecompressionStream('deflate')，限定准确的解压scanline总长度。实现全部5种行过滤器、按原样展开颜色/透明度、多个连续IDAT。RGB/tRNS及packed gray样本在扩展前比较。保留透明像素的RGB，忽略gamma及其他不影响此参考的ancillary color metadata。
- TGA：仅安全支持无ID、无色表、未压缩truecolor、32位BGRA、descriptor=40（top-left，8 alpha bits）；按原字节转换RGBA。其他布局、RLE及原版不安全的无校验读法明确拒绝。
- 显式资源限制：编码文件128 MiB、16 Mi像素；按声明scanline限制解压，防止不受控输出。严格CRC、非法顺序、超限、截断、无效palette等拒绝属于现代安全边界，不声称模仿所有历史容错行为。
- 16位/Adam7 PNG及其他TGA变体不支持；JPEG/GIF等仍走已有浏览器路径（因此不能声称保存其所有原始RGB），JPEG2000仍未实现。不能将这个子集当作通用PNG/TGA解码器或完整原版ImageLib。
- DirectoryAssetSource 新增默认 browser / 显式 native-straight 策略。只对 PNG/TGA 分派新的解码器；读取 File bytes 后不创建中间Canvas。错误不伪装为资源缺失，非法旧格式也不尝试复制原版越界行为。

## 3. 透明遮罩规则

源码证据：`ImageLib::GetImage` 按TGA/JPG/PNG/GIF/J2K/JP2查找，自动遮罩先查 _name 再查 name_，蓝通道替换而非乘alpha；匹配尺寸才合成，base缺失时用gAlphaComposeColor生成RGB。当前Web已有大部分合成规则；保留其已有扩展名额外兼容项，未将其全部替换为原版探测器。

实际 `ResourceManager::DoLoadImage` 计算了lookForAlpha（noalpha/显式mask），但调用对应GetImage的那一行被注释。它改为调用GetSharedImage；SexyAppBase::GetSharedImage的fresh路径调用GetImage(theFileName,false)，这里false是commitBits，并非lookForAlpha。SexyAppBase::GetImage始终调用ImageLib::GetImage(theFileName,true)。显式LoadAlphaImage/LoadAlphaGridImage也以true加载遮罩，且DoLoadImage在共享图像返回后已恢复默认compose color白色。

新nativeResourceAlpha选项只在显式native-straight DirectoryAssetSource的createBrowserImageLoader自动启用（或独立构造ImageLoader显式选择）。先进行base自动遮罩查找，即使资源标记noalpha或有显式mask；再依原序显式alphaimage、alphagrid；显式mask自身允许自动查找，使用默认白色合成。维持重复grid的整数截断及尾部不处理。旧ImageLoader默认autoAlpha/显式mask语义保持。当前只验证fresh image场景，不模拟原版跨resource共享缓存/isNew重复加载、全局gAutoLoadAlpha动态修改和native共享图像后续变更。原版解码失败时回退其他格式的历史行为不作为新严格路径验收条件。

## 4. ImageFont

真实 `ImageFont.cpp` 的 LayerSetImage 经GetSharedImage得到资源，isNew才调用Palletize。Web既有ImageFont单层解析器为每次自有图集load请求nativePalletize:true，经过前轮资源loader和显式native64-palette profile；普通后端仍忽略此选项。由外部提供的Image对象不重复转换。不新增原版共享cache或动态字体缩放。原版scaled font生成也有Palletize调用，但本轮未迁移此路径。字体测试使用合成单层字体，不是实际原版商业字体或原版完整ImageFont C++解析器对照。

## 5. 真实源代码对照

`native-image-decode-oracle.py` 固定44个ImageLib源文件/头文件（raw及normalized LF SHA256），实际编译工程内原libpng和zlib源代码及真实GetPNGImage/GetTGAImage/GetImage/PNG Pak读取函数。Win32 unsigned long的packed像素stride在LP64 fixture中仅调整为uint32_t；文件/Pak调用换为标准FILE；JPEG/GIF/JPEG2000在本矩阵中为明确的missing stubs。GCC与Clang各执行同一合成有效输入矩阵。未向原版旧解码器输入恶意或畸形文件。

矩阵包含所有支持的PNG深度/颜色类型，tRNS、gamma metadata、五种过滤器及混合行模式、分段IDAT、不同alpha；32位TGA；自动遮罩前缀/后缀/尺寸不符/alpha-only/禁用/两者优先级；PNG/TGA扩展名探测及缺失资源。每套289案例（288成功、1缺失），67,464字节的RGBA输出与实际Web DirectoryAssetSource/ImageLoader逐字节一致。最终代码重新执行Web adapter，仍与各自native输出完全一致。SHA256 bb1f4c8038b689b082d63c07ea63fec1a75afdfdc720b35d754fce33d297e065。

`native-image-mask-oracle.py` 固定3份Framework源文件；复用上述实际编译的解码器，再提取真实ResourceManager::LoadAlphaImage/LoadAlphaGridImage。fresh base自动查找及compose color复位按已审计的GetSharedImage路径建立受控投影；DDImage、BitsChanged等为记录fixture，不是运行完整原版ResourceManager。矩阵覆盖PNG/TGA、直接与alpha-only base、显式/网格/两者/无显式mask、直接/alpha-only/缺失/尺寸不符的mask和noalpha存在。每套128案例（80成功，48应拒绝），11,200字节完全一致，SHA256 dd20310a35ccfd885ea35b49481fdb03808654ef5915d2a5f9cdc3ec2d0bdd68。

| 编译器 | 解码/自动遮罩 | 显式/网格遮罩 | 合计 |
|---|---:|---:|---:|
| GCC | 289/289 | 128/128 | 417/417 |
| Clang | 289/289 | 128/128 | 417/417 |

两套C++输出的内容一致，最终Web四套adapter与各自native字节一致。源解码和资源函数的验证与共享原版运行隔离，不能外推为整个游戏的资源缓存/渲染等价。

## 6. 实际 Chromium 及 malformed tests

`native-image-decode-browser-runner.py` 使用实际 Chromium 144 + 已编译生产ES modules，Blob module重定向本地import；由真实File对象加载encoded fixtures，非预先注入RGBA。289组实际DirectoryAssetSource/ImageLoader和128组实际ResourceManager/createBrowserImageLoader，所有加载/拒绝结果、RGBA输出均与GCC native记录逐字节一致。真实画布字体测试通过：Palette8格式8，2有效色，'AA'宽度4，2绘制命令，目标可见glyph像素[100,150,200,255]及透明位置黑色[0,0,0,255]。证据包含完整font画布读回。非浏览器WebGL/Pixi或原版硬件驱动验收。

同一13×7 RGBA PNG负对照：正常browser createImageBitmap+Canvas存储路径有61/91像素不同于原始解码，其中15/15个alpha=0且RGB非零的像素丢失/改变其原RGB；新的native-straight保留所有输入RGB/alpha，与原版逐字节相同。此结论只指该合成样本，不是全体素材的统计。

新增15项decode/mask/font测试全部通过，覆盖透明RGB/alpha=1、packed灰度和tRNS、palette、RGB tRNS及gamma忽略、行过滤、BGRA TGA、错误头/截断、PNG CRC、无效signature/critical chunk、16位/隔行拒绝、尺寸限制、非法行过滤、超额/不足解压、非法palette及tRNS、DirectoryAssetSource策略、native resource alpha策略、字体自有/外部图集，以及真实reference raster glyph。畸形输入测试只执行新安全TS路径。

## 7. 回归、构建与未完成项

- 两仓库完整npm run build成功；WinFish语言目录872 keys ×3。
- PopLib全部16个测试文件119/119通过，新增15/15；WinFish相同39个模型/UI文件462/465。历史3个失败保持原断言：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 父候选32场固定物理输入/Update/Draw记录式重放：32/32完整报告一致、1579/1579完整状态hash一致、32/32绘制命令摘要及sampling统计一致，21胜11败。实际957,882更新、319,284绘制、522,539输入、36,374,434绘制命令。此次32场记录重放使用初次decode编译（启动于最终alpha-policy细化之前）；最终改动仅资源加载及PNG安全校验，不涉及该合成记录renderer的模型或绘制调度；最终代码已重新完整构建、执行既有model/UI和全部PopLib测试，并重跑四套解码adapter和实际Chromium。没有将记录式回归描述为新解码器实际加载全部商业图集/完整游戏逐像素运行。
- 父候选8场最近邻边界差异和32场非直角亚像素差异未处理，未改光栅规则或容差。本轮没有重跑实际Mesa矩阵，不把父轮结果计为本轮新通过。原版Direct3D driver、真实Pixi/WebGL、原版实际商业素材、完整Board连续对照未验收。
- 当前正式稳定版仍v0.25.43，不发布。下一轮优先检查原版ImageFont layer/scale/tag及char atlas生成路径，或进一步建立安全的原版其他资源解码路径；精确亚像素边界仍等待有依据的原版driver证据。

## 8. 复现（供归档，不要求用户本机测试）

恢复两个bundle到同级winfish-web和poplib-web，WinFish依赖解析到此PopLib。两个仓库分别npm run build。原版source根目录下ImageLib及SexyAppFramework为实际源码：
- `python -S tools/qa/native-image-decode-oracle.py --image-source <source/ImageLib> --out <decode-gcc> --cc gcc --cxx g++`，另用clang/clang++。
- `python -S tools/qa/native-image-mask-oracle.py --framework-source <source/SexyAppFramework> --decoder-build <decode-gcc> --out <mask-gcc> --cxx g++`，Clang同理。需对应decode build内的对象文件，脚本在恢复后现场编译；归档证据不携带可执行文件或.o。
- `python tools/qa/native-image-decode-browser-runner.py --winfish <Web> --poplib <PopLib> --decode <decode-gcc> --mask <mask-gcc> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib），WinFish选定测试见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。
