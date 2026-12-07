# 原版 MemoryImage / DDImage 软件基础图形绘制候选

## 1. 基线及本轮范围

- 正式稳定版 v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`、稳定 PopLib `7caea613bad54483b212e101df6923251771d078` 均不变。
- 直接父 WinFish `24dd92d1c75ef9282ec8de513f465e15eb8f29b8`；直接父 PopLib `5fd9734f3271aef67c8167e7d4ba37337f01b7e1`。
- 新增独立 `src/resources/native-software-primitives.ts` 并由 PopLib index 导出。没有替换游戏默认/加速参考 renderer，也没有将所有 Graphics 命令自动分派到此模块。游戏模型、输入、RNG、存档均未修改。
- 保留原有显式参考配置 `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native`。原版完整 Board 连续运行仍为0。

## 2. 生产实现和原版差异

### Graphics 几何及裁剪

`NativePrimitive` 表示 fill/clear/rect/line/lineAA 请求。`nativePrimitiveLineClip` 按实际 `Graphics::DrawLineClipHelper` 先 X 后 Y 裁剪，保留 double 小数端点及右/下边界减1的原版公式，不替换成其他通用线段裁剪算法。`nativeMemoryPrimitive` 和 `nativePackedPrimitive` 处理整数请求、translation 和目标内 clip。矩形填充/清除使用 Rect Intersection，矩形边框包含右、下端点，按原版 `Image::DrawRect` 及 Graphics clipped fallback 的四次 FillRect 顺序，退化边框允许同一像素重复绘制。空线条 clip 安全返回。Graphics FillRect/DrawRect 颜色alpha=0早退；ClearRect 不受当前颜色影响。

### MemoryImage

- FillRect：不透明直接写原颜色；半透明采用原版合成目标 alpha、重新分配 source alpha、优化的 packed RB/G 掩码和除256计算。原函数忽略draw mode。ClearRect 写零（含隐藏RGB）。
- 轴向线、单点线使用 FillRect；普通斜向线使用原版整数 G、DeltaG1、DeltaG2 误差累加及边界检查。普通线不透明分支和半透明分支用不同的起始小数修正，且以 mask/2 舍入。半透明普通斜线的packed源色高字节固定FF。普通加法斜线饱和RGB、强制alpha=255，且没有起始小数误差修正。这些路径不能用上一阶段 NormalBlt 或一般现代 blend 直接替代。
- NormalDrawLineAA 实现未修改的 GENERIC_DrawLineAA.inc 的 16.16 unsigned err 累加、主/邻像素权重、起点与终点顺序。原版主循环不包含终点，随后单独画终点。正常 AA 将 alpha 权重按 (colorAlpha+1)/256 调整，再按原版逐通道组合alpha及packed掩码混合。AdditiveDrawLineAA 对非轴向线没有实际绘制；轴向仍调用FillRect。邻像素检查按实际图像高度/stride，而非另行把每个AA样本限制在Graphics clip中。
- `ddOffscreen=true` 表示已经选中原版 DDImage 离屏内存分支。`DDImage::DrawLineAA` 在这一路径实际调用 `MemoryImage::DrawLine`（不是 DrawLineAA），所以加法斜线也会绘制。当前 API 明确由调用者选择分派，不实现原版自动 CommitBits/设备状态判断。

### DDImage 已锁定的 CPU 表面

`nativePackedPrimitive` 支持 rgb565、rgb555、xrgb8888，显式保留目标pitch与packed字。已锁定表面正常/加法填充、边框、普通/加法线、正常 AA 按原版不同位宽分支计算。16位正常填充与32位正常填充的舍入不同；16位加法普通线保留起始小数修正，32位加法普通线则无此修正；32位半透明正常线与MemoryImage半透明正常线的横向分支用起始X小数修正。RGB555/565 AA 用原版分别为0x3E07C1F/0x7E0F81F的packed优化表达式及 /32 的截断；32位AA采用优化RB/G组合。与原版一致保留或丢弃高位以及实际pitch邻像素行为。非轴向 additive AA为空操作。**packed surface ClearRect 不在支持范围**：现有内存ClearRect仍可用于MemoryImage/离屏内存路径。

### 边界与安全选择

合法整数请求、有限输入、目标内clip及16 Mi像素上限。原版在 MemoryImage::FillRect 或 NormalDrawLineAA 等分支的合成目标alpha为0时，会直接执行除零；新实现明确抛出错误，拒绝将未定义结果伪造为原版行为。线条写入先按原版顺序暂存（重复像素按已暂存状态合成），检查有效线性索引和除零后才提交；轴向 alpha-zero fill 先检查全区域。零步长 AA、不支持的定点增量、非法有效索引等同样拒绝。原版可能出现对逻辑clip外但实际分配内的AA写入；当前实现保留定义范围内的线性地址，不声称这些是现代安全裁剪规则。未迁移真正的设备表面锁定/丢失/恢复、动态alpha/cache state、native no-lock 或原版显示驱动。

## 3. 源码验证

新增独立 `native-primitives-oracle.py` 与 `native-primitives-fixture.cpp`，锁定 13 份原版文件的raw/LF SHA-256。实际提取执行原版：
- Graphics::ClearRect/FillRect/DrawRect/DrawLineClipHelper/DrawLine/DrawLineAA；
- Image 基类 FillRect/ClearRect/DrawRect/DrawLine/DrawLineAA；
- MemoryImage::FillRect/ClearRect/DrawLine/DrawLineAA/NormalDrawLine/AdditiveDrawLine/NormalDrawLineAA/AdditiveDrawLineAA/CommitBits；
- DDImage::Check3D/FillRect/DrawLine/DrawLineAA/NormalFillRect/AdditiveFillRect/NormalDrawLine/AdditiveDrawLine/NormalDrawLineAA/AdditiveDrawLineAA；
- 原Color实现、Rect和Point模板、GENERIC_DrawLineAA.inc，OPTIMIZE_SOFTWARE_DRAWING与原版配置一致。

受控fixture Win32 32位ulong/DWORD、ushort及signed char；使用现代C++17、-fwrapv；`using std::abs` 明确选择double overload，未验证历史MSVC数学库或实际Win32驱动。GetBits为实际连续缓冲区，DDImage mDrawToBits=true的离屏分支及显式已提交opaque锁表面由实际packed缓冲区（每行3个padding word）提供，RGB masks和饱和表按源码初始化，LockSurface为受控内存端点，D3D调用设assert不可达。未模拟设备状态机。原函数body未修改，仅Color.cpp的返回类型消除宿主ulong歧义、兼容头及namespace封装。

原始矩阵28,656组，覆盖8种矩形、25种线条、3种clip/translation组合、6组颜色、正常/加法、透明/混合/不透明初始像素、3类目标路径、3种packed格式；ClearRect不适用的模式颜色组合去重。487组经Web预检明确为原版零alpha除零而拒绝，不运行对应native调用，不从记录中隐藏，不计通过；完整rejected.json、原始cases、Web错误保留。其余实际原版和当前生产实现：

| 每种编译器 | 数量 |
|---|---:|
| 原始请求 | 28,656 |
| 明确拒绝未定义除零 | 487 |
| 可定义范围内全部对照 | 28,169/28,169 |
| MemoryImage | 6,777 |
| DDImage离屏内存 | 7,136 |
| DDImage已锁定表面 | 14,256 |
| FillRect | 3,456 |
| ClearRect | 144 |
| DrawRect | 3,456 |
| DrawLine | 10,736 |
| DrawLineAA | 10,377 |
| 每种packed格式 | 4,752 |
| 小数裁剪端点场景 | 6,508 |
| 目标输出word（包含pitch padding） | 5,245,608 |

GCC与Clang最终各自完整运行并启用 `-fsanitize=undefined,float-cast-overflow -fno-sanitize-recover=all`，执行日志无诊断。两编译器native JSONL逐字节一致，SHA256 `17c263f75cb99cba48fc23b9ddbcdee69d70d6e75726d07affa360a560e3455a`。最初AddressSanitizer因容器LD_PRELOAD顺序未启动，移除preload后仍因宿主虚拟地址空间限制不能分配shadow memory；该失败日志保留，不声称ASan通过。UBSan也不能替代全面内存安全证明。

首次UBSan执行的28,169个可定义场景中27,659匹配，510场差异全部在普通线条。查明半透明MemoryImage横向分支使用startX而非startY小数修正，以及16位DDImage加法线有小数修正（32位无），修正生产逻辑后重新执行全部原始矩阵；487组拒绝数和原因不变。两编译器最终28,169/28,169，未更改原版函数、容差或测试输入。初始原版输出、Web输出、修正后记录及日志均归档。

## 4. Chromium 实际执行

从最终native矩阵按路径/格式/操作/几何/clip/模式选择2,028组实际可定义场景，另外保留全部487组拒绝场景。真实Chromium载入编译后的生产ES modules，分别执行内存或packed CPU primitive，核对完整目标word及线条region与native记录；487个拒绝场景逐个检查错误及目标缓冲区完全未变。Node独立执行同样测试。

- 2,028/2,028正常输出一致（840内存、1,188 packed surface）。
- 487/487异常拒绝且原目标不变。
- 383,472个输出word，小端uint32序列化1,533,888字节，Node与Chromium逐字节一致；SHA256 `db221ae31783ea144395a3f568482439544aabc453d1d28259352d85e8d3c13c`。
- 使用合成目标像素，不是商业素材、Canvas读回、真实DirectDraw/Direct3D、WebGL/Pixi或完整游戏画面。文件pixels.rgba沿用浏览器runner名称，实际为小端uint32 word序列。
- 浏览器runner环境的artifact_tool spreadsheet warmup日志与本项目无关；实际进程退出0，全部断言通过。

## 5. 构建及历史回归

- WinFish和PopLib完整npm run build均通过，WinFish 872 keys ×3语言。
- 新增16项生产API测试全部通过：填充mode、清除/alpha0、边框端点/重复写入、line clip、小数误差、普通及加法alpha、DDImage内存fallback、未定义除零的原子拒绝、packed格式/饱和/AA空操作、非法clip及packed clear拒绝。
- PopLib全部21个文件182/182。WinFish相同39个model/UI文件462/465。原来3项历史失败断言保留：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 重新执行当前Web adapter与父候选已归档native裁剪/快速/镜像缩放记录7344/7344。本轮不重复编译该历史原版oracle，不计为新增C++用例。

## 6. 未完成范围和下一阶段

当前软件绘制模块仍非完整游戏软件renderer。需继续迁移原版整数镜像Blt、普通非缩放的DDImage surface路径、旋转和矩阵、实际缓存/CommitBits与surface分派，然后才能设计显式的完整软件参考后端。packed ClearRect、历史编译器实际行为、真实设备表面生命周期均尚未完成验收。此前8个nearest tie及32个noncardinal subpixel未修正，本轮未重跑旧Mesa矩阵。真实商业素材、完整原版Board、实际PixiJS/WebGL和原版驱动仍未验收。保持v0.25.43，不发布新稳定版；无需用户本机测试。

## 7. 复现

恢复两个bundle至同级winfish-web/poplib-web，WinFish依赖解析至本轮PopLib；分别npm run build。
- `python -S tools/qa/native-primitives-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++ --sanitize`，另用clang++。
- `python -S tools/qa/native-primitives-browser-input.py <newdir> <browser-input.json>`。
- `node tools/qa/native-primitives-browser-node.mjs <browser-input.json> <node-output-prefix>`。
- `python tools/qa/native-primitives-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 最终固定关卡重放

最终编译产物完成32场父候选原始batch-3输入/Update/Draw固定重放。32/32完整gameplay projection一致、1579/1579完整存档hash一致、32/32绘制摘要与独立采样统计一致，21胜11败。实际957,882次Update、319,284次Draw、522,539次输入、36,374,434条绘制命令。该记录式renderer未自动运行新增独立软件基础绘制API，因此证明既有模型及绘制命令轨迹未改变，不证明整局实际软件像素一致。
