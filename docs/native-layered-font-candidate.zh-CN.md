# 原版 ImageFont 多层布局、标签及绘制顺序候选

## 1. 基线与实施范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，保持原样，不发布。
- 直接父 WinFish Native-Image-Decode：`7c61ca21ef9763eeb3a3293c8ed5250a7ab01641`。
- 直接父 PopLib：`5012769c10dc51f0a6596cd29f849c618f96e59e`。
- 本轮修改独立字体参考路径、扩展descriptor parser及ResourceManager opt-in分支，不修改游戏模型、存档schema、输入策略、RNG或既有Graphics/Pixi/Canvas后端。
- 显式启用参数：`?renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native`。其中font=native只在renderer=native-pixels时启用新的NativeLayeredImageFont；texture-profile及decode为此前已建立的独立选项。正常单层ImageFont解析器及旧渲染器保持默认。此配置尚未在完整原版商业资源目录上执行。
- **生产字体实际渲染仅限激活图层无需缩放的情况**。缩放布局、尺寸、度量及请求计划已进行真实源码对照；MemoryImage实际软件像素缩放/图集生成未迁移。遇到激活缩放层明确报错，不使用推测性替代算法。原版完整Board连续运行次数仍为0，无需用户本机测试。

## 2. 原版源码与生产实现

新增 PopLib `src/resources/native-font.ts`：

1. `NativeFontLayer`保存每层256项字节glyph，原版signed char字距以Int8Array表示，字宽、字符矩形、偏移、字符order及kerning分离。层copy深复制glyph/矩形/字距/tag/color而共享原始Image。
2. `nativeFontLayout`按原版GenerateActiveFontLayers筛选mPointSize范围（不是scale后的point）、所有required tags与excluded tags。层顺序为descriptor创建顺序。度量取max ascent/height、min ascent padding、max line spacing offset；没有活动层为0。height=0使用defaultHeight，defaultHeight在LayerSetImageMap当时计算而非后来LayerSetCharOffsets重算。
3. 缩放几何按原版256字节顺序水平排版，width/height由(point*scale)/layerPoint或scale截断，atlas width为所有glyph宽度和、高度为最大glyph高度。该布局可用于后续实际MemoryImage缩放迁移，当前不是可显示的缩放图集。
4. `nativeFontCharWidth`实现CharWidthKern，CharMap映射及前一字节的signed kerning；每层分别截断width和spacing，取最大width+spacing。StringWidth逐字累加，保留原版度量算法。
5. `nativeFontDrawPlan`实现DrawStringEx，从当前字符与下一字符计算各层outgoing advance，整段文字统一入4096个render pool entries；即使零面积字符仍消耗pool。原版aScale*=mPointSize/aLayerPointSize使用两个整数相除，与CharWidthKern/缩放图集的浮点比率不同，按实际源保留。offset和advance按源截断，颜色乘法整数除255再加colorAdd，最大255；baseOrder+charOrder+128饱和到0..255桶，桶内保持插入顺序。记录drawWidth/areas/paint请求。非缩放场景已有真实不同的测量/绘制推进宽度。
6. NativeLayeredImageFont是Font的独立实现。Prepare在首次需要时生成活动层；SetPointSize/SetScale/标签变动使活动层失效。激活缩放层明确拒绝实际渲染。原版HasTag查找不转换大小写，AddTag先以原输入检查再uppercase存储，RemoveTag转uppercase后删除首项；重复小写tag可能存在，按源实现。Duplicate保留独立标签、point及scale状态，共享原始定义/图像。
7. DrawStringEx实际向现有Graphics发出原始未缩放glyph绘制，按排序后的颜色及draw mode(-1继承当前)绘制。原函数显式theClipRect指针未使用，裁剪由Graphics自身负责；参考使用Graphics.Create保留原state及clip，绘制结束不修改调用方颜色、模式、colorize。零面积等无效图像矩形由现有Graphics过滤，和原始请求计划区分。UnicodeFallbackFont仍由原有Web CJK后备实现，不将其宣称为原版多字节字体机制。

### Descriptor及资源接入

`src/resources/imagefont.ts`保留已有单层ImageFont；新loadNativeLayeredImageFont支持受限的合法分号descriptor：Define、CreateHorzSpanRectList、SetDefaultPointSize、SetCharMap、CreateLayer、CreateLayerFrom、LayerRequireTags/ExcludeTags/PointRange、LayerSetPointSize/Height/Image/DrawMode/ColorMult/ColorAdd/Ascent/AscentPadding/LineSpacingOffset/Offset/CharWidths/Spacing/ImageMap/CharOffsets/KerningPairs/BaseOrder/CharOrders。沿用原有tokenizer，native numeric path保留原版十进制小数逐位累加的颜色转换方式；layer ID不被Define替换，span definition可重定义。严格合法名称、字节glyph、矩形bounds及颜色factor范围；不复制原版非法参数导致的未定义行为。未声称所有旧引号/escape/定义解析边缘、任意编码或legacy descriptor完全等价。

新descriptor路径每字体内部缓存已加载图像（case-insensitive path），克隆层共用Image；自有图集请求nativePalletize，失败释放全部已取得图像。成功时ResourceManager登记所有自有图集，Dispose每Image一次。完整原版跨字体/资源全局SharedImageRef缓存、原版动态图像替换/缩放image copy生命周期不在此范围。Font resource tags按原版逗号/空格/CR/LF/TAB分隔并调用AddTag；!ref对Duplicate应用tags而不改变基础字体。外部legacy image仍走旧实现，带tags的legacy external font明确拒绝。未实现实际scaled raster或全量原版FontData::LoadLegacy。

## 3. 真实C++差分验证

`native-font-oracle.py`固定13份原版文件raw/LF SHA-256，包括ImageFont/DescParser/Font/Color、Rect/Point、Common及ResourceManager。直接使用原ImageFont/DescParser/Font/Color/Rect/Point头文件和源函数。兼容fixture只调整现代编译器纯虚=0语法、明确Win32 32位ulong，FILE代替Pak读取，-fsigned-char/-fwrapv复现MSVC有符号byte及packed整数行为。实际执行原DescParser::LoadDescriptor/ParseToList/HandleCommand及原FontData::Load和各命令处理器，而不是预先手写native层状态。实际原CharData/FontLayer构造复制、Tag API、GenerateActiveFontLayers、StringWidth/CharWidthKern和DrawStringEx直接编译运行。使用受控32×24 atlas、SharedImageRef/应用资源及Graphics记录端点；MemoryImage::Create/DrawImage/Palletize仅记录几何和请求，不执行原版软件像素操作。采用原ImageFont(Image*)构造后装入真实FontData，避免file构造函数在第一次scaled生成时force-white标记尚未初始化的问题；明确force-white=false。未运行原版完整ImageFont GUI/驱动。

矩阵2个descriptor变体，含4层、clone、默认高度计算时序、span重定义和layer/Define名字碰撞、CharMap、signed char溢出字距、颜色packed与小数、tag大小写/重复/移除/筛选、不同point/scale、空文字、空格、order饱和。768组合加4个超长pool边界用例，每编译器772场：

| 项目 | 数量 |
|---|---:|
| GCC 全部记录 | 772/772 |
| Clang 全部记录 | 772/772 |
| 活动层 | 1,452 |
| 其中scaled层 | 1,288 |
| 活动层glyph矩形 | 371,712 |
| 原版文字paint请求 | 20,703 |
| 原版drawnAreas | 20,703 |
| scaled atlas stretch请求计数 | 329,728 |
| 实际调用新非缩放字体DrawStringEx/Graphics | 100 |

两编译器native JSONL逐字节一致，最终Web计划与各自C++输出全部结构化字段相同。native SHA256 `ba944aa37d1630fd6c9d0dfb520bfd4b5f36b33e69b337ff96bcaf7a9fe77096`。scaled验证是活动层、图集尺寸、每字符rect、stretch请求数、度量、paint布局/色彩/排序等，**不比较原版scaled pixel或实际MemoryImage上传**。100场unscaled中35场StringWidth与DrawStringEx width不同，真实差异保留。初期fixture现代C++ NULL纯虚、ulong冲突及JSON writer的std::quoted重载问题均已修复，初始日志保留，未修改源算法或容差。最终两个编译器再次执行加入decimal和identifier冲突的descriptor，仍772/772。

## 4. 实际浏览器资源到字体绘制

`native-font-render-input.py`由最终C++ oracle提取全部100个unscaled cases和实际descriptor，生成三张编码的32位top-left TGA合成atlas，包含不透明、部分alpha及hidden RGB，4种颜色。`native-font-render-fixture.mjs`用实际DirectoryAssetSource(native-straight)、createBrowserImageLoader、ResourceManager(native fonts)、NativeLayeredImageFont、Graphics，以及native64-palette纹理模式加载、测量、绘制。旧原始source draw记录中的零面积请求仍保留在oracle，仅在与现有Graphics有效命令比对时过滤。比较tag操作/列表、度量、StringWidth、drawWidth、drawnAreas、实际非零Graphics命令及调用方state恢复。实际Node NativeTextureAtlas/NativePixelSurface与真实Chromium 144 NativePixelReferenceRenderer Canvas2D读回：

- 100/100场通过全部source request与browser/Node像素比较。
- 实际有效绘制命令16,763条。100场中76个输出存在非黑像素，24场为空串或无可见glyph（未删除）。
- 像素读回100×64×48×4=1,228,800字节逐字节一致，SHA256 `27e21fe3fc79863a42f35318336a5026da98793838ae5c3916f726dcbfcc2531`。
- 实际manifest !ref:BASE tags="GLOW,COLOR FLAT"保留base tags为空，引用字体共享data，base height=12、tagged height=9。
- 初始离线browser import收集regex误将createlayerfrom字符串识别为导入，改为只匹配静态import行。最终实际Chromium运行通过，没有变更生产逻辑。Python启动的无关spreadsheet warmup日志保留，不影响退出码或验证。

这些是实际合成资源的Web绘制及Canvas读回，不是原版商业字体真实像素或原D3D/Pixi/WebGL验收。

## 5. 测试、构建与关卡

- 两仓库最终完整npm run build成功，WinFish 872×3 locale keys。
- 新增12项字体专项测试全部通过；PopLib全部17文件131/131；WinFish原39文件462/465。相同3个历史失败断言未修改：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 最终编译后执行全部父32场batch-3固定记录重放。32/32完整报告一致、1579/1579完整存档hash、32/32绘制摘要/独立sampling统计，21胜11败；957,882次UpdateFrame、319,284次DrawFrame、522,539次输入、36,374,434条既有绘制请求。该记录式renderer使用合成资源/inert或记录字体，并非实际新字体逐像素执行整局，因此不能用这些关卡回归证明商业字体或新profile完整游戏运行。

## 6. 尚未验收与后续

- 原版MemoryImage缩放字体的真正软件stretch、alpha合成、force-white处理、Palletize后的实际像素及scaled-image copy/lifecycle仍未实现。下一步重点依据实际MemoryImage::StretchBlt/软光栅函数建立透明背景原版软件缩放像素oracle，再接入已验证的缩放图集布局。
- 目前新font=native可执行经过验证的unscaled活动层；如果激活scaled layer，Prepare明确拒绝，不能当成完整字体机制已完成。未迁移完整原版legacy/系统字体及共享全局资源缓存。
- 原版商业图集/字体仍缺失；真实Pixi/WebGL、原版D3D驱动及完整原版Board连续对照未运行。此前8个nearest tie和32个非直角subpixel差异未处理，本轮没有重新执行旧Mesa像素矩阵；此前限定PNG/TGA解码范围也没有扩展。
- 正式稳定版继续v0.25.43，不合并、不发布，不要求本机测试。

## 7. 复现（供归档）

恢复两个bundle至同级winfish-web/poplib-web，WinFish依赖解析至本轮PopLib，分别npm run build。
- `python -S tools/qa/native-font-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <font-gcc> --compiler g++`，另用clang++。
- `python -S tools/qa/native-font-render-input.py <font-gcc> <render-input.json>`。
- `node tools/qa/native-font-render-node.mjs <render-input.json> <node-output-prefix>`。
- `python tools/qa/native-font-render-browser.py --winfish <Web> --poplib <PopLib> --input <render-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。
