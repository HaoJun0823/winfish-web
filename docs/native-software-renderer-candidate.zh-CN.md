# 原版 DDImage 软件参考渲染器接入候选

## 1. 版本与使用

- 正式稳定 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，稳定 PopLib `7caea613bad54483b212e101df6923251771d078` 保持不变。
- 直接父 WinFish `5619f03dfd9cf3650fe22afa95ab4c68fbd54d4d`；直接父 PopLib `687843d534f74f7774fe6af635640c65524fb5d5`。
- 新增显式实验性浏览器选项：`?renderer=native-software&software-format=xrgb8888&decode=native&font=native`。
- `software-format` 可取 `xrgb8888`（默认）、`rgb565`、`rgb555`。`decode=native`、`font=native` 仍为显式选择。旧 native-pixels 及默认 Pixi/Canvas 路径保持不变。
- 完整构建和专项验证已执行，但没有发布新正式版本、没有远程推送、无需本机测试。

## 2. 本轮实际接入

PopLib 新增 `src/native-software-renderer.ts`，公开导出 `NativeSoftwareSurface` 与 `NativeSoftwareReferenceRenderer`。原版CPU locked-surface算法共同绘制同一个packed target。每次Web renderer.render清空为黑色，再按实际Graphics命令顺序绘制；转换成opaque RGBA给Canvas2D putImageData。显示端RGB565/555按位宽全范围展开，非原版屏幕读回；XRGB8888计算过程保留原word高字节，呈现时alpha固定255。当前profile固定为普通RGB设备表面的软件路径，源视为已解码MemoryImage；没有假称真实DirectDraw设备。

### 命令分派

Graphics新增 `softwareOperation` 字段，区分 integer/stretch/float/rotate。原先D3D sampling字段与既有命令坐标、色彩、模式和逻辑不变。这样即使尺寸相等或角度为零，也不再错误推断普通绘制。DrawLineAA增加antialias元数据，保持旧renderer既有line语义。已序列化的旧命令缺少操作字段时，仅明确尺寸差、角度差及普通nearest请求可推断；缺字段的等尺寸linear请求拒绝，因为无法可靠辨别BltF和StretchBlt。新Graphics生成的命令均保留实际请求种类。

- 普通 integer/mirror -> 已验证 `nativeSurfaceBlt`；显式 source 缓存对象复用。缓存以Image和其source对象身份管理，假设source像素不可就地修改；替换source或release使缓存失效。raw pixels由renderer工厂复制；已解码数据并非硬件纹理。未迁移全量原版缓存/设备状态。
- fast stretch -> `nativeSurfaceStretch`；mirror stretch即使fast=false也走原版packed fast路径。
- slow stretch -> 新增 `nativeSlowStretchTemporary`，保留原版 `StretchBltClipHelper` 产生的FRect，零初始化临时MemoryImage、执行 `SlowStretchBlt`（忽略tint与drawMode），再由 `nativeSurfaceBlt` 使用实际tint/mode将临时图绘到原目标。本轮真实原版复合路径已经验证，不是把普通内存slow blend直接当成packed blend。
- float/rotate -> 已验证 `nativePackedRotate`，按旧Web renderer的clockwise degrees语义转换为原版counterclockwise radians。原本Graphics接口的角度单位/模型不修改，未宣称全量调用源已核对；实际本轮游戏轨迹没有这类命令。
- rect/line/lineAA -> 已验证 `nativePackedPrimitive`。现有Graphics.DrawRect仍分解为FillRect；本轮没有迁移原版全部退化边框、ClearRect或所有Graphics重载。
- SWTri矩阵/三角形可由 `NativeSoftwareSurface.drawMatrix/drawTriangles` 显式调用，对同一packed缓冲区实际绘制；新增独立测试通过。当前游戏DrawCommand union仅含image/rect/line，没有虚构Board已发射矩阵/三角形命令；未来需迁移实际调用层。
- Web既有整数请求可能含小数位置/rect，软件适配器显式向零截断整数几何、clip与line endpoints，并记录integerCoercions；float/rotation保留实际小数位置/中心。该转换是当前Web命令兼容决策，不能当成完整原版Graphics参数求值/translation parity。组合旋转+缩放/镜像暂拒绝；unsupported command报错，不回退到近似加速renderer。

### 资源与字体

`NativeSoftwareReferenceRenderer.fromPixels`、`fromCanvas`、`fromNativeFontPixels`、`releaseImage` 与现有资源加载器/字体接口兼容。软件profile保留straight RGBA；不执行native64的物理纹理分块/4444上传，也不自动调色板化。`nativeTextureFlags` 和 `nativePalletize` 在本profile工厂不用于设备纹理，原先资源加载、原始PNG/TGA与Alpha mask支持按现有显式配置继续有效。真实软件源indexed缓存表示与PurgeBits仍未整合。NativeLayeredImageFont产生的实际逐glyph image commands由统一后端执行，包括layer顺序、tint与mode。

## 3. 实际原版复合绘制 oracle

新增 `native-software-renderer-oracle.py`、fixture和Web adapter。固定19份真实原版源文件raw/LF SHA-256。执行原版Graphics整数/Rect DrawImage与DrawImageMirror重载，真实MemoryImage::Create/CommitBits/BitsChanged/GetNativeAlphaData/GetRLAlphaData/GetRLAdditiveData/StretchBlt[Mirror]ClipHelper/SlowStretchBlt/FastStretchBlt，真实DDImage::Blt/BltMirror/NormalBlt/AdditiveBlt/NormalBltMirror/AdditiveBltMirror/StretchBlt/StretchBltMirror及所需.inc。真实DDImage慢速路径实际创建临时MemoryImage，再调真实Blt。Win32宽度类型、合成raw源、受控已锁定RGB缓冲区，硬件/MemoryImage fallback/D3D分支均断言不可达。GetBits fixture提供原本已定义零初始化内容、sentinel与受控尾部padding；不模拟真实资源或设备生命周期。

每个场景同一源、同一24×20目标，从黑色开始连续七次绘制（整数、整数镜像、slow、fast、mirror slow请求、mirror fast请求、改变mode/tint的slow），覆盖3种格式、6种源alpha/颜色族、4组tint、2种mode、6种几何含clipping、缩放/等尺寸/空交集。Web实际使用Graphics与新增NativeSoftwareSurface，对每一前缀重绘，比较原版同一序列每步目标完整word；这不是只独立比较最后一次混合。

| 每种编译器 | 结果 |
|---|---:|
| 连续场景 | 864/864 |
| 逐步完整目标输出 | 6,048/6,048 |
| 输出word | 2,903,040 |
| 尾部padding两种取值 | 完全一致 |

GCC与Clang分别执行原版代码，C++17、-ffp-contract=off、-fwrapv、-fsanitize=undefined,float-cast-overflow、-fno-sanitize-recover=all。两种受控padding（0与0xabcdefa1）所有可见输出一致。原版slow算法有被丢弃的边界读取；fixture额外4096 word不等于证明任意原始内存输入安全。两编译器原始输出字节一致，SHA256 `e49f035e3bd879ef1db23b74b88770ed5141495a9a9318d4cb0eae952f11067a`；无UBSan诊断。本轮未执行ASan，未声称真实设备输出对照。此新增复合oracle不覆盖旋转/primitive/SWTri混入序列（其内核为前轮专项已验，当前接口由独立测试核对）。

## 4. 实际游戏及浏览器

`native-software-board-smoke.mjs` 用真实ClassicGame/Board、Tank1Model、物理输入、Graphics、原版分层NativeLayeredImageFont，合成有透明度与不同颜色的image atlas。合成字体2层，字形像素由实际glyph atlas绘制，测量采用与旧QA一致的ASCII宽度6、height12/ascent9；无商业字体、鱼缸美术或声音资源。资源尺寸保留已知QA几何，并非商业图集尺寸证明。

三种format各执行13帧真实game Draw（10次Update及点击），每种597条命令、286条字体image命令。重复Draw packed/RGBA hash一致，模型状态不变；三种格式最终模型状态hash完全一致。绘制路径含integer/mirror/slow-stretch，不虚构旋转/线条/三角形已被本场Board发射。

实际Chromium加载真实生产ES modules，通过 `createBrowserImageLoader` 从可复现合成源加载最后一帧所需资源，执行实际捕获的有序Board命令。三种格式全部比较CPU packed、opaque RGBA、真实Canvas2D getImageData；每场重复绘制、releaseImage检查通过。浏览器不是整局游戏Update执行，真实Board生成于Node。

| 格式 | Canvas RGBA字节 | Packed字节 | Node / Chromium |
|---|---:|---:|---|
| xrgb8888 | 1,228,800 | 1,228,800 | 完全一致 |
| rgb565 | 1,228,800 | 614,400 | 完全一致 |
| rgb555 | 1,228,800 | 614,400 | 完全一致 |

总计3,686,400字节呈现RGBA与2,457,600字节packed完全一致。浏览器启动首次用了不加载site-packages的python -S，Playwright导入失败，保留日志；改用正常Python后3个浏览器进程exit 0。环境的无关spreadsheet warmup诊断保留。QA PNG为实际合成像素，不是重新设计或原版画面。没有真实PixiJS/WebGL、商业素材或原版物理驱动。

## 5. 构建与旧回归

- 两仓库完整npm run build通过；WinFish 872×3 locale keys。
- 新增15项生产API测试通过；覆盖操作元数据、等尺寸stretch、零角BltF/Rotate、AA、实际packed分派、慢速临时图、SWTri显式接口、alpha高字节、缓存失效、输入截断/歧义拒绝、重复帧与清空。
- PopLib全部25个文件245/245；WinFish原39个model/UI文件462/465。3项历史失败保留，原断言未改：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 当前Web重新执行上轮SWTri 2,136组原版已对照场景+36组拒绝，全部与归档一致。本轮未重新编译该旧native oracle。
- 原32场完整固定输入/Update/Draw记录renderer回归32/32；完整存档1579/1579；绘制摘要、sampling统计32/32一致，21胜11败。实际957,882 Update、319,284 Draw、522,539输入、36,374,434条绘制命令。旧命令摘要按既有字段投影，新softwareOperation/antialias不混入旧哈希；专项测试验证新元数据。此32场使用记录renderer，并非32场全帧软件像素。

## 6. 尚未完成

本轮是首个可直接使用游戏Graphics命令的显式软件renderer候选，不是原版全部DirectDraw状态机。实际资源可能有特殊surface flags、硬件copy/透明色键、forced alpha、indexed表生命周期、缓存释放/恢复路径，未整合。源immutable对象假设、缓存内存占用和CPU软件渲染速度尚需正式优化验收；帧内异常可能留下部分packed内部状态，浏览器不会呈现未完成帧。现有无纹理SWTri、packed ClearRect、全量Graphics Matrix/Triangles请求、其他原版API仍未迁移。此前8场nearest tie及32场noncardinal Mesa差异保持未关闭，本轮未重跑。原版完整Board独立连续运行仍为0。原版商业素材与完整真实浏览器游戏启动未验收。不能据此发布v0.25.44。

## 7. 复现

将两份bundle恢复为同级winfish-web/poplib-web，WinFish依赖解析到本轮PopLib；分别npm run build。
- `python -S tools/qa/native-software-renderer-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <dir> --compiler g++`，另以clang++运行。
- `node tools/qa/native-software-board-smoke.mjs <prefix> xrgb8888 101 4`；另以rgb565/rgb555。
- `python tools/qa/native-software-board-browser.py --winfish <Web> --poplib <PopLib> --input <prefix>.input.json --expected <prefix> --out <dir>`（实际Chromium）。
- `node --expose-gc tools/qa/native-software-board-replay.mjs <fixed-trace.json.gz> <prefix> xrgb8888`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 原固定轨迹 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 两场完整历史输入轨迹及软件像素抽样

沿用直接父候选固定物理输入、Update及Draw调度，不重新制定自动玩家策略。每场执行所有原定DrawFrame（包括绘制时副作用），选定前3帧、每1800次Draw和限定数量的模型状态转换帧进行实际NativeSoftwareSurface光栅化，并额外画一次终局画面。使用真实两层NativeLayeredImageFont及合成资源，而非原商业美术。

| 关卡/原始trace | 设备格式 | Update | 原定Draw | 软件像素帧（含额外终局） | 软件命令 | 字体命令 | 完整存档检查点 |
|---|---|---:|---:|---:|---:|---:|---:|
| `rtl-above-4-3-breeder-17.json.gz` | xrgb8888 | 39,230 | 13,076 | 31 | 5,302 | 2,976 | 65/65 |
| `ltr-above-4-4-ground-17.json.gz` | rgb565 | 28,422 | 9,474 | 29 | 5,524 | 2,922 | 47/47 |

两场最终全部已比较的游戏状态字段与直接父候选一致，均获胜。112/112完整存档hash逐项一致。60帧包含58个原定Draw抽样及2个额外终局Draw；不是22,550帧全部软件光栅化。各选中帧的packed及呈现RGBA SHA-256、命令数、路径统计保留；两场终局保存完整像素和实际有序命令。

4-3首次完整抽样进程被SIGKILL终止，未接受任何未完成结果；多进程及大型合成图集同时驻留可能造成内存压力，具体系统终止原因未确认。保留失败退出状态。随后QA harness加入128MiB原始合成图集驻留预算，绘完当前选中帧再按驻留顺序释放旧Image.source及软件缓存；按需无损重建同样合成数据，使用--expose-gc运行。单帧期间可超过该预算（4-3峰值631,858,848字节原始图集），最终驻留131,104,768字节，568次驱逐。预算只约束QA资源驻留，不是完整生产内存上限。4-4成功记录来自此前未驱逐版本，最终实现生产软件绘制代码相同；更新后的QA driver仅增加缓存驻留管理。未隐藏失败或改动轨迹。

真实Chromium三种格式的13帧smoke最终画面逐字节验证（原始Node实际Board输出），不是这两场完整关卡的浏览器执行。本轮无全帧软件运行性能验收，不能称为适合普通玩家的实时后端。
