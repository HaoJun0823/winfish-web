# 原版无损调色板化与直角旋转纹理接缝候选

## 1. 基线及实施范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，不修改、不发布。
- 直接父 WinFish Texture-Pieces：`0637df6dfdaf0e4e4f042f39017e441907ef158f`。
- 直接父 PopLib：`1e4e4d29b1bbc4655b8f206c33c3eed5bfa42974`。
- 本轮仅修改独立 CPU 像素参考、纹理准备和资源标记传递；原有 Pixi/Canvas 后端、游戏模型、输入策略、RNG 模式、存档 schema、绘制命令数据均不修改。
- 新显式浏览器选项 `?renderer=native-pixels&texture-profile=native64-palette`。64×64 texture caps 为源码 fallback 尺寸；支持格式 mask15（8888/4444/565/Palette8）为受控模拟配置，并非实测硬件。上一轮 `native64`（mask7）不自动调色板化，普通 raw reference 不变。默认浏览器启动行为不变。
- 原版完整 Board 连续运行次数仍为0。不要求用户本机测试。实际商业资源/原版驱动/真实 Pixi WebGL 仍未验收。

## 2. 原版事实与迁移

原版工程 SexyAppBase VS2005.vcxproj 选择 `Quantize.cpp` 而非目录中的 `old_Quantize.cpp`。现用 Quantize8Bit 通过排序搜索表和 translation table 查找已出现的32位ARGB；palette 顺序仍为颜色首次出现顺序。最多256种完全不同的ARGB，遇第257色立即返回false，不作颜色聚类或有损量化。透明RGB和alpha差异均是独立颜色。

`MemoryImage::Palletize()` 先 CommitBits，已存在palette时直接成功；否则GetBits并尝试生成索引和256项表。失败释放临时indices/table、清mWantPal，保留原mBits和native alpha data；成功释放mBits/native alpha data并置mWantPal。没有重新 BitsChanged，后续 CreateTextures 的 CommitBits 不会重新分析未初始化palette尾部。未使用的palette项未由 Quantize8Bit 写入，不能假称这些字节有确定原版值。

`ResourceManager::ParseImageResource` 默认尝试 palletize（nopal 属性存在则关闭，包括nopal="false"）；LoadImage 在新共享图像的alphaimage/alphagrid处理之后 CommitBits、Palletize，已有DDImage surface时推迟。本轮只映射普通已解码资源路径，未迁移共享图像/旧DDImage surface生命周期、forced mode、原生图像解码器和ImageFont专用Palletize调用。

### 实际代码

- `palletizeNativePixels` 以无损 Map 查找映射保持真实首次出现顺序，返回固定256项Uint32Array、Uint8Array索引及有效颜色数；失败返回null且不修改源RGBA。未用尾项采用确定性0，不采样、不用于自动转换后的alpha分类。
- NativeTextureAtlas新增可选自动palletize参数，转换前读取原RGBA的alpha标记，随后沿用父候选的真实格式优先级、布局和上传函数。自动转换失败回到原RGBA；显式NativeIndexedPixels不重复转换；已有显式indexed输入仍遵循原完整palette alpha扫描。输出palletization和definedPaletteEntries诊断。原生Palette8可用时优先，否则按原规则展开到565/4444/8888，保留量化前分类。设备级palette分配失败能力清除仍只在选择函数的返回值体现，非跨资源的设备状态模拟。
- ImageOptions/nativePalletize经ImageFactory和BrowserImageRenderer.fromPixels可选参数传递；ResourceManager依据nopal存在与否设置。仅新显式CPU profile允许该参数生效，旧profile、正常renderer、生成背景mask、runtime glyph及独立ImageLoader未要求转换的资源不擅自改变。像素数据是解码和alpha合成后数据；不能恢复已在浏览器解码时丢失的隐藏RGB。
- 直角旋转参考修复：仅当source为NativeTextureAtlas且角度为90倍数时用精确sin/cos；按源坐标轴在目标画面指向左/上确定高边界包含和物理piece接缝选择。NativeTextureAtlas.sample增加可选reverseY，和既有reverseX共同表达目标左/上归属；非直角和旧raw像素参考保持原方式。最近邻精确整数边界仍floor，未针对Mesa改硬件tie。该几何约定由实际源顶点+GL对照验证，不是原版D3D硬件亚像素舍入验收。

## 3. 真实 C++ 自动调色板化对照

`native-palette-oracle.py` 固定8份原版源码/工程文件raw/LF SHA256。直接编译完整Quantize.cpp及原始Quantize.h，Common.h仅提供32位Win32 ulong/uchar及标准memmove依赖。提取真实MemoryImage::CommitBits/Palletize、D3DInterface::CreateTextures、CreateTextureDimensions/GetTexture及四种真实上传函数。受控内存fixture模拟DirectDraw CreatePalette/CreateTextureSurface/Lock/Unlock和所有权边界，非原版驱动运行。C++直接Quantize输出先用0xdeadbeef初始化，确认成功时未用尾项不写。真实Palletize成功验证有效表、全部indices、原色展开完全一致，重复调用保持原分配；失败验证raw bits/native alpha data保留。仅在后续fixture的上传之前把未定义尾部填0，紧密pitch内存初始为0，以便与参考Atlas完整字节比较。Web的输入不变、显式indexed复用等由实际TypeScript tests单独验证，并非实现原始MemoryImage原地修改所有权API。

矩阵包括1/2/16/63/128/255/256/257/300/512种颜色；首现顺序、透明度、资源flags、格式mask、palette分配失败及禁用场景。每种编译器：

| 项目 | 数量 |
|---|---:|
| 全部状态/字节对照案例 | 792/792 |
| 直接Quantize可成功 | 552 |
| 实际请求转换且成功 | 426 |
| 实际请求转换但超过256色 | 186 |
| 跳过转换 | 180 |
| 格式不可分配（fixture控制） | 24 |
| 成功格式8888/4444/565/Palette8 | 303/136/128/201 |
| 有效调色板项 | 45,102 |
| 索引、有效表与上传记录字节 | 1,514,238 |

GCC与Clang native JSONL和binary完全相同；最终编译的Web adapter也逐字节匹配。payload SHA256 `4c90d13e0b859240a9db33ff334dddfc855319160512061f12ab3a53a18ff810`。第一次fixture编译因缺少Sexy命名空间导入失败，修复fixture作用域，不修改原版函数；日志保留。C++原始Quantize.cpp在证据包内保留用于审计。

## 4. 新旋转边界像素验证

在父候选固定768场源几何/纹理矩阵之外，增加512场 `--rotated-seams`：四种格式、整数或半像素DrawImageRotatedF位置、0/45/90/135/180/270/37/-31角度、normal/add、clip和两种跨物理块源矩形。仍真实编译原版Graphics、D3D分派、TextureData布局/上传/顶点/裁剪函数与SexyMatrix.cpp（9份源码pins）。GCC和Clang真实顶点、纹理及Mesa输出逐字节一致。使用上一轮EGL surfaceless Mesa llvmpipe OpenGL4.5软件光栅器（Palette8展开到RGBA8，其他格式实际packed上传），不是浏览器WebGL、原版D3D或硬件GPU。

每套512场×64×48=1,572,864像素，4,718,592 RGB通道，容差固定≤2/255：

| 项目 | 修正前 | 修正后 |
|---|---:|---:|
| 通过场景 | 384/512 | 480/512 |
| 完全一致场景 | 32 | 32 |
| 超差像素 | 3,788 | 32 |
| 最大通道误差 | 231 | 170 |
| 直角浮点旋转失败 | 96 | 0 |

最初96个90/180/270浮点旋转case在目标边界或物理接缝选择不同。修正精确直角和目标top/left归属后全部满足原容差。其余32个case每场1个超差像素：37度接近源u=16物理接缝约0.0000129像素，-31度接近源外边界约0.0001711像素。保存每一处实际差异、输入、Web/GL像素和解析距离；不假定Mesa浮点/栅格snap就是原版D3D，未人为增加epsilon，不删除失败case。最终512矩阵为mismatch-scoped。

父768矩阵重新执行最终Web实际reference，像素逐字节相同。仍为760/768满足容差、原8个mirrored-nearest tie案例56像素超差（最大178）；这次不修改这些规则。两组差异分别保留，不能宣称多块纹理全部通过。

## 5. 实际 Chromium 浏览器

扩展已有离线Blob ES module runner `--automatic-palette`，真正运行编译后的ResourceManager/BrowserImageLoader/NativePixelReferenceRenderer和Graphics。将父原始四种合成图集重新作为RGBA交给默认自动转换资源（旧显式Palette8先按原palette展开），每个247色。模拟mask7使前3种按原规则回到8888/4444/565，mask15使第4种成为Palette8。前3种packed bytes与原C++记录相同，第4种允许首次出现顺序改变index编号但每个颜色及所有输出像素相同。实际manifest另验证alpha-mask合成后2色转换、存在nopal="false"跳过以及257种颜色回退；alpha合成边界读取[238,34,17,127.5]。

最终build后的实际Chromium Canvas readback：
- 父768/768场与原Web参考逐字节一致（9,437,184字节，SHA256 48470948b454c62b8f93e91d4eb61aec7ba093a256b0d241aae9174b2286ccdb）。
- 新512/512场与修正后的Node reference逐字节一致（6,291,456字节，SHA256 148f6eedbaf6b969b38759a773d2ee268c70d205c0e7c4160fc5733d67921d3b）。
- 这些等价性不是与原版D3D硬件或Mesa全部像素一致，实际Mesa未通过部分如第4节。浏览器只执行真实Canvas2D提交/读回，未执行Pixi/WebGL。

## 6. 测试与构建

- 两个仓库完整npm run build成功，WinFish 872×3 locale keys。
- 新增13项专项测试（11项调色板/资源，2项直角接缝）全部通过。PopLib全部15文件104/104；WinFish原39文件462/465。
- 同样三项历史失败断言保留，不修改测试标准：Actual meal performs growth, hunger fade, sound and removal；Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale；Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration。无新增既有回归失败。

## 7. 后续限制与复现

仍需原版D3D driver证据来确定精确nearest tie/非直角subpixel coverage；若无实际环境，不将软件GL的舍入猜测写成原版规则。下一阶段可优先处理原版图像解码与alpha保留、ImageFont专用调色板及实际矩阵/三角形路径，继续独立验证真实Pixi upload/alpha和原版完整Board。真实商业图集仍缺失，未满足正式发布条件。

恢复两个bundle到同级winfish-web/poplib-web，确保WinFish依赖解析到该PopLib，分别npm run build。复现命令仅供归档：
- `python -S tools/qa/native-palette-oracle.py --native-source <WinFish-master/source> --out <newdir> --compiler g++`；另运行clang++。
- `python -S tools/qa/native-texture-pixel-oracle.py --native-source <source> --poplib <PopLib> --out <geometry> --compiler g++ --rotated-seams`；另运行clang++。
- `python -S tools/qa/native-texture-pixel-egl.py <geometry/native.jsonl> <egl>`。
- `node tools/qa/native-texture-pixel-web.mjs <geometry/cases.json> <geometry/native.jsonl> <web.rgba>`。
- `python -S tools/qa/native-pixel-compare.py <web.rgba> <egl/pixels.rgba> --diagnostic --out <report.json>`。保留已知失败，不作为通过。
- `python tools/qa/native-pixel-browser-runner.py --winfish <Web> --poplib <PopLib> --geometry <geometry> --out <browser> --automatic-palette`。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`；测试选择见证据包。

## 8. 最终固定关卡重放

最终直角接缝修复后的完整编译产物再次实际重放父候选32场batch-3物理输入/Update/Draw。32/32完整历史报告、1579/1579完整状态hash、32/32采样统计、32/32既有绘制摘要均一致，21胜11败；957,882次UpdateFrame、319,284次DrawFrame、522,539次输入、36,374,434条绘制命令。第一次调色板候选和最终候选各32场，均使用记录式renderer，不把这些重放计为真实像素整局渲染。没有修改固定输入、随机模式、状态字段或既有验收阈值。
