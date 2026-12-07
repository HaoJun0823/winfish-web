# 原版软件旋转、矩阵与 SWTri 几何前端候选

## 1. 基线与范围

- 正式稳定版 v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，稳定 PopLib `7caea613bad54483b212e101df6923251771d078` 均不变。
- 直接父 WinFish `35ca98bffe3bcf82adea7ce4e897cda08e1fb7b5`；直接父 PopLib `58616590f9959294a877e50d9dc31e60f0960e66`。
- 新增并公开导出 `src/resources/native-software-rotation.ts` 与 `src/resources/native-software-transform.ts`。独立CPU参考算法，不替换默认/加速参考renderer，不更改游戏模型、输入、随机流、存档。原参考配置 `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native` 保持不变。完整原版Board连续运行仍为0。

## 2. 实际生产实现

### 软件旋转与浮点绘制

`nativeRotatedClip` 实现真实 `MemoryImage::BltRotatedClipHelper`。原版接收float位置和中心、double角度；包围盒使用cosf/sinf（角度先转float）与float32的逐步算术，实际逆向采样使用double cos/sin。JS实现分别以Math.fround和double模拟。正角在屏幕坐标中逆时针旋转。与FRect clip求交后保留小数边界，不直接使用整数包围盒。

`nativeMemoryRotate` 与 `nativePackedRotate`：
- 对应 `MemoryImage::BltRotated`、`DDImage::BltRotated` 和原版 `BltF` 软件路径（角度及中心为0）。保留真实BltRotatedHelper.inc的行起点截断、16.16 U/V、aCosLong/aSinLong步进、边缘常量0x27fff/0x17fff/0x7fff/0x10000、C++向零整除、四邻像素权重的整数截断。不是现代统一双线性采样。
- MemoryImage原版源起点为srcX+srcY*srcRect.width，而DDImage为srcX+srcY*image.width。本轮刻意保留这个已验证的历史差异，后续采样行宽均使用实际图像宽度；不擅自修正历史行为。目标扫描行数及左右包含边界按源码。
- 内存normal白色/非白色分别使用真实加权ARGB、a>250不透明分支、目标alpha参与的finalAlpha混合；additive保持目标alpha，使用源权重及颜色调制后的饱和加法。
- RGB565/RGB555/XRGB8888 packed normal与additive采用各自原版位运算、整数乘法溢出语义、低位截断和调色；16位白色normal保留原版优化合并式，32位使用RB/G表达式。保留实际pitch中的行尾padding。仅标准RGB mask ordering且gOptimizeSoftwareDrawing=true。
- 合法整数源矩形与clip必须在图像范围内，输入几何有限且有范围上限。禁止源目标共享buffer。有效源邻居读取、实际目标写入、固定点算术先检查，越界/溢出则拒绝而非复现未定义的内存访问。当前不模拟越界邻居、原版GetBits末尾sentinel读取或任意格式。四邻采样先构建后写入；CPU参考用途，不声称性能和内存占用等同于原版。

### 矩阵、三角形与 SWTri 前端

`nativeMatrixShape` 对应 `MemoryImage::BltMatrixHelper`：从源矩形生成居中四顶点strip，按实际源图宽高生成UV；真实SexyMatrix3×SexyVector3的float32乘加；只使用结果x/y，无齐次z除法；位置平移后减0.5。`nativeTriangleShapes` 对应 `BltTrianglesTexHelper`：每组三顶点只执行float32平移及UV/color传递，不执行矩阵路径的半像素减法。任一顶点color非零即选择vertexColor分支。

`nativeSWPackets` 对应 `SWDrawShape` 到 `SWDrawTriangle` 入口之前的前端投影：
- 按真实strip偶奇次序拆三角形，按left/right/top/bottom顺序裁剪。右/下边界为clip origin+size-1。
- 使用float32差分、插值、UV及ARGB颜色分量截断，保留原版顶点输出顺序；对裁剪多边形采用原版fan重新三角化。
- 转换为16.16 XY与按实际图像宽高缩放的16.16 UV，顶点颜色按原版左移16。显式输入textureAlpha/globalColor/blend/format，blend=true强制textureAlpha；对应0x8888、0x888、0x565、0x555。
- 当前限定有纹理的3/4顶点请求，空clip安全返回，拒绝非法定点范围。**这是非修改式SWDrawTriangle端点记录，不是实际SWTri扫描线/像素算法。** 原版真实SWDrawTriangle中的global/vertex颜色乘法会修改传入顶点，后续fan可能受前一次调用的修改影响；本轮明确未迁移此真实跨fan副作用，也未声称最终矩阵/三角形像素一致。

### DDImage 路径分派

`nativeDDTransformRoute` 复现给定已知状态下的浮点绘制/旋转/矩阵/三角形分派：
- Rotation先mNoLock早退，再判断D3D，之后可能选MemoryImage或packed；3D模式非绘制表面也可走MemoryImage。
- BltF在D3D绘制表面先按float目的矩形与clip交集选择直接D3D、clipped D3D或none，不经过旋转的no-lock早退；非D3D走零角度rotation。
- 矩阵及三角形直接Check3D或锁定surface，与rotation的内存fallback不同，不套用rotation的mNoLock早退。
- 仅分派分类和软件CPU实现，不模拟实际硬件surface锁失败/丢失、真实D3D栈或自动缓存所有权。

## 3. 真实原版源码验证

新增 `native-software-transform-oracle.py`、`native-software-transform-fixture.cpp`、`native-software-transform-web.mjs`，锁定21份原版文件raw及LF SHA-256。编译并执行：
- MemoryImage::BitsChanged/CommitBits、BltRotatedClipHelper、BltF、BltRotated、BltMatrix/BltMatrixHelper、BltTrianglesTex/BltTrianglesTexHelper；
- DDImage::Check3D/BltF/BltRotated/BltMatrix/BltTrianglesTex；
- 原样MI_BltRotated.inc、MI_BltRotated_Additive.inc、DDI_BltRotated.inc、DDI_BltRotated_Additive.inc、BltRotatedHelper.inc；
- 实际SexyMatrix.cpp及SexyVector.h，真实Color/Rect；
- 原SWTri.cpp多边形clip函数和SWDrawShape函数体（入口重命名供记录wrapper调用），在实际SWDrawTriangle前记录非修改式端点。

受控Win32-width fixture采用32位ulong/DWORD、signed char、真实CPU buffers、独立内存/pitch；源raw/indexed分支采用相同合成像素，indexed精确构造palette和indices，不计为Palletize测试。真实MemoryImage软件旋转和DDImage packed旋转逐像素执行；矩阵/triangle记录真实SWDrawShape输入及clip/fan/fixed-point结果，不执行最终SWDrawTriangle。D3D端点仅记录分派，锁surface为受控内存端点。使用C++17、-ffp-contract=off、-fwrapv、-fsanitize=undefined,float-cast-overflow -fno-sanitize-recover=all；两编译器最终日志无UBSan诊断；本轮未运行ASan。不同历史MSVC浮点环境/真实设备驱动尚未验证。

| 每种编译器最终结果 | 数量 |
|---|---:|
| 请求及实际对照 | 15,896/15,896 |
| Web预检拒绝 | 0 |
| 实际软件rotation/BltF | 14,080 |
| MemoryImage / RGB565 / RGB555 / XRGB8888 各 | 3,520 |
| Matrix几何和SW前端 | 1,080 |
| Triangles几何和SW前端 | 160 |
| DDImage dispatch | 576 |
| rotation目标输出word含padding | 7,392,000 |
| Matrix/Triangle shape请求 | 1,400 |
| 最终裁剪fixed triangle packets | 2,920 |

首次编译因Win32兼容fixture缺少FALSE定义失败；补充常量后15,320/15,320通过。之后追加实际SWDrawShape clip/fixed-point/fan记录，15,320/15,320通过；最终加入零角BltF实际调用和576组DDImage分派，GCC与Clang各15,896/15,896。未修改原版算法、输入矩阵或容差；原版最终JSONL逐字节一致SHA256 `28c8ee868d4af077dc1082d74c9954064d26318e260c7db15c95644a650a9902`。矩阵覆盖4组源矩形（含atlas offset及1×1）、11组姿态（含非直角、90/180度、零角小数位置、clip和远离）、4组tint、2种mode、raw/indexed、5种源alpha族；矩阵/triangle还覆盖多种float32矩阵、flip/shear/degenerate/z、UV/diffuse、blend及格式。本次矩阵无拒绝并不意味着原版所有输入均无越界风险。

## 4. 实际浏览器

按rotation格式/mode/角度零与非零/indexed，matrix格式/mode/blend，triangle格式/blend，dispatch路径选择76个平衡场景。实际Chromium和Node各执行生产ES modules，与真实native记录逐项比较。32场rotation像素、20场matrix、10场triangle、14场dispatch，73个fixed packets。18,552个小端uint32（含有符号定点值的二进制表示）共74,208字节，两环境完全一致，SHA256 `30e62291d6a2e0c6f71cd36779831509984c9ab34be1a9dc822c5c6435465cab`。使用合成CPU输入，不是Canvas读回、实际显卡、WebGL/Pixi或完整游戏画面。归档pixels.rgba沿用通用runner名称，内容是小端uint32序列。环境的artifact_tool spreadsheet warmup异常与本项目无关，最终浏览器进程exit 0且全部断言通过。

## 5. 构建及历史回归

- 两仓库完整npm run build通过，WinFish 872×3 locale keys。
- 新增15项独立测试全部通过，涵盖float clip、逆时针、原版零角边界/颜色、subrect、additive alpha、packed padding、非法输入、矩阵UV/半像素/z、triangle平移、fixed vertices/strip/clip/diffuse、DDImage路径。
- PopLib全部23个文件215/215。WinFish原39个model/UI文件462/465，历史三项失败断言未修改：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 重新执行当前Web整数surface blit adapter与已归档父native记录14,833/14,833一致；未重新编译该历史原版oracle，不计为本轮新增原版用例。

## 6. 尚未完成的边界

本轮完整实现的像素范围是普通软件旋转/BltF，而矩阵/三角形仅推进到实际SWDrawShape的裁剪、strip/fan、定点前端及分派。下一轮优先核对SWTri_DrawTriangle.cpp、SWTri_Loop.cpp、SWTri_GetTexel.cpp、SWTri_TexelARGB.cpp及四个pixel-format模板，迁移定点scanline、纹理采样、颜色/Alpha与fan副作用。特别注意真实原版SWTri的vertexColor/globalColor修改、texture alpha和blend条件、theDrawMode是否实际参与等，不默认等同D3D。
尚未实现全量软件renderer、物理surface/设备生命周期、任意格式、packed ClearRect。此前8场nearest tie及32场noncardinal subpixel差异未改，本轮未重跑旧Mesa矩阵。真实商业资源、实际PixiJS/WebGL、原版DirectDraw/Direct3D驱动、原版完整Board连续对照仍未验收。不合并/发布v0.25.44，不需要本机测试。

## 7. 复现

恢复两份bundle到同级winfish-web/poplib-web目录，WinFish依赖解析至本轮PopLib；分别npm run build。
- `python -S tools/qa/native-software-transform-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++`，另以clang++执行。
- `python -S tools/qa/native-software-transform-browser-input.py <newdir> <browser-input.json>`。
- `node tools/qa/native-software-transform-browser-node.mjs <browser-input.json> <node-output-prefix>`。
- `python tools/qa/native-software-transform-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 最终固定关卡重放

最终编译产物完成32场直接父候选原始batch-3物理输入/Update/Draw固定重放。32/32完整gameplay projection一致、1579/1579完整存档hash一致、32/32绘制摘要与独立采样统计一致，21胜11败。实际957,882次Update、319,284次Draw、522,539次输入及36,374,434条绘制命令。记录式renderer未自动执行新增的软件旋转/几何API；仅证明既有模型及命令轨迹未改变，不证明完整游戏软件像素一致。
