# 原版裁剪软件缩放及 DDImage 表面镜像候选

## 1. 基线与实施范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`；稳定 PopLib：`7caea613bad54483b212e101df6923251771d078`，均保持原样。
- 直接父 WinFish：`f932633fcfceac8aaec879da5ec112ba0ebda228`；直接父 PopLib：`a2497b2a86cf7a2f4ff2e0d9e9f6643834e777e5`。
- 本轮扩展已接入字体生成的 MemoryImage 慢速缩放函数，并新增独立裁剪/快速软件缩放及 packed surface CPU 算法。现有默认浏览器渲染、原版加速像素参考、随机流、输入、游戏模型、存档均不改变。
- 原有显式实验参数仍为 `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native`。新增软件 surface API 目前不是完整游戏 renderer，不自动替换现有加速路径。原版完整 Board 连续运行次数仍为0。

## 2. 实际生产代码

### MemoryImage 裁剪及慢速缩放

`src/resources/native-software-stretch.ts` 扩展：

- `nativeStretchClip(s,d,clip,mirror)` 实现原版 `StretchBltClipHelper` 及 `StretchBltMirrorClipHelper`，按实际 Rect 交集、double 比率、原版减法形式计算浮点源 FRect 的宽高；镜像使用右裁剪量而非左裁剪量。原版 `FRect` 为 `TRect<double>`，不额外转换为 float32。
- 新 `nativeSoftwareStretchClipped` 为 MemoryImage 的合法整数请求矩形及目标内 clip 提供对应软件 dispatch。源 FRect 由裁剪推导。已有 `nativeSoftwareStretchBlt`（字体完整 glyph 矩形）保持原 API 并复用新 slow kernel。
- SlowStretchBlt 保留整数 floor/ceil 的源覆盖范围、横向257和纵向256权重、源小数起点引起的累加偏移、放大时的端点因子、原版未归一化的最终 Alpha 合成。慢速路径按真实源码忽略颜色调制与 draw mode。继续不复制原版无用边框/零权重邻居越界读取。
- 当前限定合法、完整包含于源图的请求源矩形及完整包含于目标图的有效clip；不接受任意无界 FRect。零面积或空交集安全退出。有效滤波权重越界、有效读取越界或无法支持的累积alpha拒绝，不模拟历史C++未定义行为；安全检查在写入可见目标前完成。保留16 Mi像素、工作数组大小约束。

### MemoryImage 快速缩放

真实 FastStretchBlt 横向坐标先加 `anAddX` 后转int采样，纵向从初始Y采样后递增；即使索引超出当前行，只要线性地址仍在实际分配中，就会读取下一行。GetBits 对源末尾分配额外的 `MEMORYCHECK_ID=0x4BEEFADE` word；最后一个线性样本恰好等于width*height时，明确使用此word，而非现代nearest edge clamp。源索引图通过原版GetBits展开。超出已分配的末尾word拒绝。原函数非白色调制分支无绘制代码，且未使用draw mode；按源码保持no-op/normal blending行为。快速混合使用原版分离mask的packed乘法和先加后mask；不采用已经优化的普通Blt公式。MemoryImage继承Image的镜像矩形空操作，本轮不将其变成现代软件反转。

### DDImage 软件设备表面路径

新增 `src/resources/native-surface-stretch.ts`，由PopLib公开导出：

- `nativeSurfaceAlphaWords` 对应 `MemoryImage::GetNativeAlphaData`：颜色乘以(alpha+1)，除256再截到目标RGB位宽；alpha原值仍置于32位高字节。支持三种明确格式 rgb565、rgb555、xrgb8888。
- `nativeSurfaceStretch` 对应 DDImage::StretchBlt fast 的 MemoryImage 源锁定表面分支，以及 DDImage::StretchBltMirror 的锁定表面分支。后者不理会fastStretch开关，始终使用DDI_FastStretch或DDI_FastStretch_Additive。源起始与步长采用有符号16.16定点数转换、累加和右移；镜像按裁剪后的目的区域从右向左写入。源端使用独立的native-alpha转换而非现代GPU纹理。
- 保留16位/32位目标packed word、pitch（像素数，含行尾padding）、颜色调制、普通/加法混合及饱和表。白色普通混合使用源高alpha字节，32位表面保留源码产生的高字节；加法与非白调制按原位掩码表达式写入，不假定为通用straight RGBA。
- 实现为受控CPU缓冲区投影，调用方显式选择此路径。不会尝试实际DirectDraw锁表面、设备硬件blit、色键或D3D；也没有实现DDImage非fast非镜像的所有临时图像/设备表面分派。
- 固定点溢出、非法pitch/格式、有效采样越界、源目标共享缓冲区等拒绝。这里没有迁移完整的NativeAlphaData缓存、CommitBits、surface恢复及设备资源生命周期。

## 3. 源码对照

`native-clipped-stretch-oracle.py` 锁定29份真实源文件的raw/LF SHA-256。复用前轮Win32 32位类型适配及真实MemoryImage/Graphics/Palette源码提取，新编译原版StretchBltClipHelper、StretchBltMirrorClipHelper、SlowStretchBlt、FastStretchBlt、StretchBlt、GetNativeAlphaData、Image::StretchBltMirror、Graphics::DrawImage/DrawImageMirror矩形分派、DDImage::StretchBlt/StretchBltMirror，以及未修改的MI_SlowStretchBlt.inc、DDI_FastStretch.inc、DDI_FastStretch_Additive.inc。旧fixture中其他原版函数继续编译但不计入本轮专项结果。

受控fixture的GetBits、palette expansion、锁表面结构、RGB masks、饱和表和alpha state按源语义设定，实际锁定表面由具有3个行尾padding word的CPU buffer提供；真实硬件调用设assert不可达。初始化palette未使用槽位，避免无关的未定义读取。源缓冲区保留真实末尾sentinel并提供两组不同的额外padding；实际比较两组全部native输出，确保本轮有效像素不依赖额外padding。真实设备锁定、surface回收及显示驱动没有运行。记录中的锁/unlock/cleanup数和索引扩展标记用于确认分支；Web adapter投影这些fixture控制流标记，不是浏览器真的调用DirectDraw。

| 每种编译器 | 数量 |
|---|---:|
| 所有用例 | 7,344/7,344 |
| MemoryImage慢速 | 1,920 |
| MemoryImage快速 | 1,920 |
| MemoryImage镜像空操作 | 48 |
| DDImage锁定表面普通 | 1,728 |
| DDImage锁定表面镜像 | 1,728 |
| 小数源FRect用例 | 4,284 |
| 目标输出word（含表面pitch填充） | 847,044 |
| NativeAlpha源word | 347,616 |

矩阵覆盖12组几何、平移、多个轴裁剪、缩小/等尺寸/放大、混合比例、空交集、1px与原末尾sentinel、5种源alpha/颜色族、透明/部分透明目标、颜色调制、draw mode、raw/indexed源、三种设备位宽/格式及镜像。全部7,344个候选均通过预检，没有排除用例。GCC与Clang各自两种padding输出逐字节一致；两编译器native JSONL逐字节一致，SHA256 `5dac8bf32729f2377b8df920c062ba2147a62ab46657d238b07002773c76a7e7`。

保留初次编译失败记录（fixture全局ulong类型歧义）；首次运行7,176/7,344匹配，168个MemoryImage白色快速混合场景差异，定位原版每通道的packed掩码乘法结果先相加后mask，高位通道的部分精度可以产生进位。修正快速混合公式而不修改原始C++、输入矩阵或容差。最终两个编译器重跑均7,344/7,344；初次不匹配记录保留。

## 4. 浏览器验证

从最终native记录按路径/format/mirror/fast/mode/geometry分组选择288组，生成13份编码TGA素材。真实Chromium通过DirectoryAssetSource(native-straight)读取File字节，执行实际生产ES modules；与原版记录比较浮点裁剪区域、目标所有word（包括pitch填充）及NativeAlpha word。Node使用同一生产module独立运行。

- 288/288通过：72场MemoryImage、216场surface；其中168场镜像（含MemoryImage空操作）。
- 35,370目标word及21,726 NativeAlpha word；统一以小端uint32序列化，共228,384字节。Node与Chromium逐字节一致，SHA256 `38abb5fea2340667be95904b265f11cf907789d417b2839e2cc72aae486f7c5d`。
- 这是实际浏览器CPU像素算法与encoded资源验收，不是Canvas读回、WebGL、Pixi、真实设备表面或整局游戏的画面验证。沿用早期浏览器runner的文件名pixels.rgba仅为归档兼容，实际内容为小端32位word序列，不应按RGBA帧解析。
- 浏览器runner的环境启动日志含无关的artifact_tool warmup异常，实际进程退出码0且断言全部通过。

## 5. 构建及历史回归

- 两个仓库npm run build成功，WinFish语言目录872 keys ×3。
- 新增12项测试：浮点clip/镜像右裁剪、空交集和零尺寸、fast X预递增及下一行、末尾sentinel、非白fast no-op、慢速忽略颜色及模式、MemoryImage镜像空操作、NativeAlpha转换、packed镜像/pitch、XRGB8888高字节、mirror crop、非法输入拒绝。全部通过。
- PopLib全部20个测试文件166/166；WinFish相同39个model/UI文件462/465。历史3项失败原断言未变：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 重新执行当前Web adapter与父候选归档native记录：软件缩放/字体图集3484/3484；MemoryImage blit/copy及字体副本4776/4776。本轮没有重新编译这两套历史原版oracle，不将它们计入本轮新native数量。

## 6. 未完成项与下一阶段

本轮新增的是已通过原版函数对照的软件缩放和packed表面像素子集。现有游戏默认/加速参考renderer不变，尚无全量通用软件renderer。下一轮优先审计MemoryImage与DDImage的FillRect、ClearRect、DrawLine及其普通/加法/抗锯齿分支，建立软件图形基础操作；后续再验证旋转、矩阵、镜像整数Blt和完整surface/alpha缓存分派。

此前8场nearest tie及32场非直角subpixel差异未处理，本轮未重跑旧Mesa矩阵。真实PixiJS/WebGL、原版DirectDraw/Direct3D设备驱动、原版商业素材及完整原版Board连续对照仍未验收。正式稳定版不变，不发布新版本；无需用户本机测试。

## 7. 复现

恢复两个bundle至同级winfish-web/poplib-web，WinFish依赖解析至本轮PopLib。两仓库分别npm run build。
- `python -S tools/qa/native-clipped-stretch-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++`，另用clang++。
- `python -S tools/qa/native-clipped-stretch-browser-input.py <newdir> <browser-input.json>`。
- `node tools/qa/native-clipped-stretch-browser-node.mjs <browser-input.json> <node-output-prefix>`。
- `python tools/qa/native-clipped-stretch-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 最终固定重放

最终编译产物完成32场父候选原始batch-3输入/Update/Draw固定重放。32/32完整gameplay projection一致、1579/1579完整存档hash一致、32/32绘制摘要与独立采样统计一致，21胜11败。实际957,882次Update、319,284次Draw、522,539次输入、36,374,434条绘制命令。该记录式renderer不自动运行新增软件表面算法，因此证明未改变既有模型/渲染命令轨迹，不证明全游戏软件逐像素验收。
