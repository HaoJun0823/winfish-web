# 原版 MemoryImage 软件混合与缩放字体 CopyImage 候选

## 1. 开发基线与范围

- 正式稳定版 v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；稳定 PopLib `7caea613bad54483b212e101df6923251771d078`，均保持不变。
- 直接父 WinFish `31dd2a60b9f5ceb087723e04010fc35d042f8d70`；直接父 PopLib `22ea5b6e9c6a86525340d4d3a87d2dd34622d735`。
- 本轮新增独立 CPU 软件绘制模块，修正已显式启用原版像素参考字体路径的 prepared scaled font Duplicate 行为。正常单层字体解析器、默认渲染器、既有加速像素采样、游戏模型、输入、RNG、存档不修改。
- 既有实验配置仍为 `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native`。不是新增完整的软件游戏 renderer。原版完整 Board 连续运行数仍为0。

## 2. 原版规则与生产实现

新增 `src/resources/native-software-blt.ts`：

1. `nativeSoftwareAlphaFlags`：从像素扫描完全透明与部分透明标记，分别对应 mHasTrans/mHasAlpha。`nativeSoftwareRLAlpha` 按每行0/255/部分alpha分类生成剩余行程长度，每像素上限255，使用右到左等价实现，不复用过期缓存。
2. `nativeSoftwareBlt`：限定非镜像整数坐标的 ordinary blit，源矩形必须包含于源图；按目标图/clip求交，对应 Graphics::DrawImage 整数 overload 的裁剪。支持普通与加法。颜色白色、任意RGB tint、alpha tint、灰色优化分支均按原版实际定义 `OPTIMIZE_SOFTWARE_DRAWING` 的 packed ARGB 算术执行。32位 unsigned 乘法/移位以 Math.imul/>>> 保留，避免用理想浮点 blend 抹去 channel 内截断及跨 packed 子字段的有效进位。非法矩形、非整数颜色/位置、自 blit、超过16 Mi像素等拒绝。
3. 普通混合：目标透明/部分alpha或非白tint时，先算组合alpha，按新目标alpha重新分配source alpha，再使用 /256 的原版 packed RGB。目标已提交为完全不透明且白tint时，源alpha255直接复制，0跳过，其余用原版快速混合；实现按像素等价于native RL分支。
4. 加法混合：保持目标alpha；源有部分alpha时使用原版乘法调制，没有部分alpha时不检查每个像素的alpha，包含完全透明像素的隐藏RGB。按255饱和。tint颜色的alpha先与各RGB相乘再/255。mHasTrans不等同mHasAlpha。
5. API 默认扫描像素；调用者可以显式传入已提交/forced/dirty源和目标alpha flags，以复现原版实际绘制前的状态。此 API 不负责全量 MemoryImage 的 CommitBits 缓存、BitsChanged、NativeAlphaData、设备 surface 状态机，不能宣称一个通用自动缓存软件 renderer 已完成。
6. `nativeSoftwareCopyPixels`：新建透明0像素目标，经整数普通白色blit复制原图/裁剪区域，源外区域保持0。并非数组复制。保留反复复制导致的颜色变化。该纯像素 API 不复制任意 Image 的动画/行列属性。

### ImageFont 实际修复

原版 ActiveFontLayer copy ctor 在 mOwnsImage=true 时经 SexyAppBase::CopyImage 复制当前 scaledImage。CopyImage 创建 fresh offscreen DDImage，Graphics整数DrawImage后调用CopyAttributes。审计 DDImage::Init/Create/BitsChanged/Check3D/Blt 与 MemoryImage::CommitBits 后，确认受控fresh offscreen路径在2D与3D场景均进入MemoryImage::Blt：新目标尚无surface/原生像素；CommitBits标记透明，mFirstPixelTrans=false。该路径不会重新调用Palletize。

现有 NativeLayeredImageFont.Duplicate 从当前已经生成的 raw scaled atlas 做 nativeSoftwareCopyPixels，而非从原始图重新执行生成；用CPU derived factory显式指定palletize=false。返回未缩放图层继续共享原图、已生成缩放图层使用独立图像；零面积不创建纹理。未Prepare或已invalidated的字体副本继续保持lazy状态。之后SetScale/SetPointSize/标签/白色化变化仍重新从原图生成，并尝试原本的调色板化。CPU图集只由JS引用持有；旧绘制队列中的Image仍可用，不引入GPU资源销毁时序。

原版新DDImage::Blt在复制写入前执行CommitBits；随后BitsChanged只标记dirty，未扫描新像素，因此新的copy在上传/重新提交之前的mHasAlpha可能仍false。独立软件绘制fixture显式使用这个状态（源图非空时hasTrans=true、hasAlpha=false、dirty=true，零面积copy无blit时保留初始false,false,dirty=true）。实际现有加速CPU纹理模块仍在上传时扫描真实像素；**不修改其规则，也不把隔离的未提交标记说成实际加速路径的状态**。

## 3. 真实源码对照

`native-software-blt-oracle.py` 锁定25份原版文件（raw及normalized LF SHA-256），复用上一轮真实字体/缩放/Palletize/Quantize.cpp源码提取，并增加原版 GetRLAlphaData、NormalBlt、AdditiveBlt、Blt、Graphics整数DrawImage两个overload、Image::CopyAttributes、DDImage构造/Init/Create/BitsChanged/Check3D/Blt、SexyAppBase::CopyImage 两个overload。MI_NormalBlt.inc、MI_AdditiveBlt.inc、MI_GetRLAlphaData.inc 保持原始代码，启用MemoryImage.h中实际定义的OPTIMIZE_SOFTWARE_DRAWING。实际执行原版 ImageFont::Duplicate、ActiveFontLayer copy 和最终 DrawStringEx 到内存图像，而非仅记录绘制请求。

受控的兼容fixture采用Win32 32位ulong、真实Rect/Color等头文件/函数、受限的新内存图像GetBits及palette expansion，沿用上一轮为原版SlowStretchBlt超出有效输出边框读取提供的定义padding。DDInterface以NativeDisplay兼容结构表示；源DDImage函数的类型名仅适配此结构，D3D及DirectDraw真实surface调用均设assert不可达。原版Add8BitMaxTable按构造函数源码填充。CopyAttributes的行列及动画深copy原函数被执行；AnimInfo为受控marker stub，Web通用像素API不负责动画/属性，此字段在独立copy记录中为明确fixture投影，不作为完整动画迁移验收。最终字体副本图集为默认行列1、无动画。

| 每种编译器 | 结果 |
|---|---:|
| 普通/加法软件blit、裁剪 | 4,104/4,104 |
| CopyImage | 240/240 |
| ImageFont副本及软件最终绘制 | 432/432 |
| 合计 | 4,776/4,776 |
| 字体复制图集 | 864 |
| 对照输出像素 | 2,471,784 |
| RLAlpha数据字节 | 137,736 |
| 独立软件blit索引源 | 2,044 |

覆盖六种源模式（含二值alpha、全透明hidden RGB、全不透明及部分透明）、不同目标alpha状态、7种tint/模式、裁剪/平移、1px/长行/255边界、索引/非索引源、重复1/3次copy、2D/3D fresh offscreen分支、三种point/三种scale、白色化、tag。所有真实原版与Web记录一致。GCC与Clang native JSONL逐字节相同 SHA256 `e5b8869906d3137107410f2870a0478baacb5ebed1bf62bd5de5333719f24821`。

初次4776组中4560匹配，216场字体additive最终frame不一致，副本图集像素全部匹配；定位为Web fixture误将新复制的dirty源图先按像素扫描alpha，而原版软件additive仍读旧mHasAlpha=false。最终fixture明确记录并比较原版三个flags，并以实际时序输入软件API。生产blt数学没有因此调整。两种编译器最终重跑4776/4776。初次报告、native及Web记录、log保留。另有一项新手算单测红通道期望130，应按原版packed RB加法保留部分精度后的131，已纠正并记录初次失败；原历史失败不修改。

重新执行上一轮已归档native软件缩放/图集3484组的Web adapter仍3484/3484。这里只重新执行Web与旧原版记录，未重复编译旧native，不将其计为本轮新增C++用例。

## 4. 真实浏览器

`native-software-copy-render-input.py` 从432场字体联合矩阵，按descriptor/point/scale/white/variant/copy depth均衡选取108场，tag/2D3D条件交替。生成真实编码TGA文件、descriptor和native预期结果。实际DirectoryAssetSource(native-straight)、ResourceManager、NativeLayeredImageFont及NativePixelReferenceRenderer native64-palette配置。独立验证真实生成与复制的raw atlas、无重新调色板化、度量；再用实际Graphics图像命令与显式pre-upload flags执行新软件blit，逐像素比较C++软件最终frame。最后用既有加速像素参考独立绘制并比较Node和Chromium Canvas2D读回，不把此画布称作native D3D像素。

- 108/108复制及软件frame完全匹配；216个复制图集共60,600像素。216个图集相较各自复制前raw atlas都有像素变化。
- 1,296条实际绘制命令。108×96×48×4=1,990,656字节浏览器和Node画布逐字节一致，SHA256 `3da222895bedd6ca9079fbb3a9c0a5f78aff7765a2096f5af8ea3d5ee06bd700`。
- 仍为合成素材、隔离软件参考。浏览器脚本有环境自身 artifact_tool spreadsheet warmup 日志，退出码0且全部assert通过，与本项目无关。

## 5. 构建及测试

两仓库完整 npm run build通过（WinFish 872×3 locale keys）。12项新软件blit/copy测试全通过；原有11项scaled font测试继续通过，其中prepared duplicate期望由原来的重新生成一致，改为有真实源码支持的CopyImage语义，检查复制后不重新调色板化。不是为了通过测试而隐藏行为变化。PopLib全部19文件154/154。WinFish原39文件462/465，以下3项历史失败仍未修正、未修改断言：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

## 6. 范围限制及后续

- 新模块为MemoryImage整数非镜像NormalBlt/AdditiveBlt及fresh offscreen CopyImage像素子集，未迁移任意图像CopyAttributes生命周期、完整自动CommitBits/RL cache、真正DDImage device-surface复制、通用软件renderer。
- 原版快速软件缩放、任意裁剪SlowStretchBlt、镜像、旋转/线条、矩阵及DDImage RGB565/555设备surface仍待验证。下一轮优先核对一般矩形裁剪后的FRect软件缩放和fast路径；严格区分有效像素与原版未定义越界读取。
- 原版商业资源、实际PixiJS/WebGL、原版D3D设备驱动、完整原版Board连续对照仍未验收。以前8场nearest tie与32场noncardinal subpixel未改，本轮未重新执行Mesa矩阵。
- 只发布实验候选归档，不合并/发布v0.25.44。无需用户本机测试。

## 7. 复现

两个bundle恢复至同级winfish-web/poplib-web，WinFish依赖解析本轮PopLib。分别npm run build。
- `python -S tools/qa/native-software-blt-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++`，另用clang++。
- `python -S tools/qa/native-software-copy-render-input.py <newdir> <render-input.json>`。
- `node tools/qa/native-software-copy-render-node.mjs <render-input.json> <node-output-prefix>`。
- `python tools/qa/native-software-copy-render-browser.py --winfish <Web> --poplib <PopLib> --input <render-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 最终固定关卡重放

最终编译后的32场原固定batch-3记录重放全部结束。32/32 gameplay projection一致，1579/1579完整存档hash一致，32/32绘制摘要及独立采样统计一致，21胜11败；957,882次UpdateFrame，319,284次DrawFrame，522,539次输入，36,374,434条绘制命令。沿用记录式合成资源/字体，不能用此证明新字体商业资源整局像素一致。
