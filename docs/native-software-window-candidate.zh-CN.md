# 软件源窗口、缩放优化与 DDImage 表面像素候选

## 1. 基线

正式稳定版 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，PopLib `7caea613bad54483b212e101df6923251771d078` 保持不变。直接父 WinFish `be87c3a9c8bb0df7696910031acdf23191e29f23`，PopLib `c1d76bab63cc79de3d677ef50b190895aff048f7`。本轮只修改 PopLib 软件参考渲染及新增独立 DDImage 表面像素 API，WinFish 更新 gitlink、QA 及报告。默认渲染器、游戏机制、随机流、Graphics 命令、输入与存档未改变。原版完整 Board 独立运行仍为0。

## 2. 有界可见源窗口与缩放

- 原版 Graphics::DrawImage / DrawImageMirror 在整数路径先裁剪目标，再调整源矩形；镜像使用右侧裁剪量。本轮真实游戏 adapter 先调用已验证 nativeIntegerBltClip，再准备必要的 source window。原请求面积至少65536且至少为可见面积4倍时，窗口按128像素网格扩张并限制于原请求范围；这是派生缓存存储选择，不是修改采样坐标。整个原图的 alpha flags 保留，不能用局部裁剪 alpha 替代。完全不可见的整数请求不建立源缓存。
- 快速/镜像 stretch 保留原始全源坐标及固定点采样计划；根据实际样本范围准备窗口，转入局部 native words 时减去窗口原点。不重新计算缩放步进。
- 慢速缩放复用两个清零的 Uint32 累加器工作区，分别最多保留4MiB，较大操作采用临时分配。工作区不属于64MiB派生缓存预算；clearCaches/destroy 同时释放。横向权重及索引预计算，按行连续读取源与写入累加器，保留每个累加位置的原位宽计算顺序。非零权重的已分配 MEMORYCHECK_ID 边界行为保留，仍拒绝超出该word的有效读取。
- 对整数坐标、有效宽高完全相等的慢速临时图，原横向257、纵向256权重使最终 >>16 等于原字节；零初始化临时图的 RGB 仍执行 floor(channel*alpha/256)，不是普通整数 Blt。所有256种 alpha 的专项验证通过。
- 原版 opaque span 批量复制的短跨度改用标量复制，减少 subarray 分配；长跨度仍批量处理。RGB565/RGB555 呈现使用完整65536项查表，保持原Web全范围RGB展开。小端 XRGB 使用 uint32 转换，内部 packed word 完全不变；大端保留标量后备。查表全局每种16位格式256KiB，独立于派生缓存。
- 新增 cacheStats.windowedRequests / preparedPixels、stretchWorkspaceBytes。clipLargeSources/reuseStretchWorkspace 可关闭以便核验。原派生缓存默认64MiB/2048项不变。整个原始资源、工作区、临时数组、JS对象、进程和GC延迟不受64MiB总量约束。

## 3. 新真实 C++ 联合对照

### 源窗口与慢速缩放

新增 native-software-window-fixture.cpp/oracle.py/web.mjs。使用原版实际 Graphics、MemoryImage 与 DDImage 绘制函数及 .inc，沿用前轮受控 CPU surface fixture 和原版哈希固定。512×384 raw atlas、64×48目标、非零源原点、pitch padding；三种目标格式、6种alpha/颜色族、两种混合组合，每组12步，含整数/镜像、快速缩放/镜像缩放、缩小/放大/等尺寸 slow 临时图、空交集、连续绘制。GCC/Clang 各36/36场景、432/432检查点、1,389,312个完整word一致。两种受控尾部padding结果一致。最终Web构建也重新执行这36组与归档native输出完全一致。SHA256 `0e01ff9be5e14f3cee364715fc29fd981c90c22c040f801f96372ee0bada72ad`。实际编译使用UBSan undefined,float-cast-overflow；不把受控padding证明当作任意原版输入的内存安全证明。

### DDImage 原始设备表面像素

新增 native-ddimage-surface.ts：
- nativeDDImageUploadSurface：标准 RGB565/RGB555/XRGB8888 的 raw source -> 已提供的 packed surface；先根据实际 committed flags 拒绝 partial alpha（forced flags除外），不写被拒绝目标。RGB无预乘、直接位截断、pitch padding保留。首次透明色、首像素模式及颜色冲突搜索按原版执行。
- 16位原版冲突搜索中的 done 从未置 true，故继续遍历2048个占用字并可能选择最后可用桶。32位冲突搜索找到可用位后结束。两者都保留原版 0xFFFF 而非 0xFFFFFFFF 的桶比较。32位 forced partial-alpha 情况，初始透明 key 保留原ARGB高字节。不能用现代色键搜索替换这些原版行为。
- nativeDDImageRecoverSurfaceBits：原 GetBits 设备表面恢复路径，低位补零而非全范围展开，恢复的alpha全255，即使等于color key；因此不能从表面恢复原始透明度。
- nativeDDImageFirstPixelKey：成功锁定后 RehupFirstPixelTrans 所用的首word；noLock或非对应flags时不更新。

新增原版 native-ddimage-surface-fixture.cpp/oracle.py/web.mjs。4份原版源码/头文件哈希固定，执行实际 MemoryImage::CommitBits、DDImage::GenerateDDSurface/GetBits/DeleteDDSurface/LockSurface/UnlockSurface/GetSurface/Check3D/RehupFirstPixelTrans。CreateSurface、SetColorKey、COM引用、锁定等是受控成功CPU端点。原版数组 new[]/delete 不匹配（3处源码位置）在fixture提取文本中改为delete[]；删除GetBits中3个未使用且32位模式负移位的rounding locals，原始提取及改动后版本均归档。有效像素算术保持原样。GCC/Clang各846/846组比较一致：486生成、360按alpha拒绝、7422个packed/recovered word，含色键、重设色键、恢复结果。Native记录另外保留want/creates/locks/unlocks；Web纯像素API未实现物理设备调用计数，比较时明确排除4个设备状态字段。原始跨编译器native SHA256 `3a282ca647946eb6d54cb9fce870d40b79c344bf3ea9337c8a5c6882db374966`。UBSan通过有效受控范围。无ASan、真实COM/DirectDraw驱动、实际显存、24位格式、indexed自动转换、设备丢失/失败恢复或完整resource生命周期验收。本模块尚未自动接入原版surface创建/资源PurgeBits选择，避免提前改变现有软件renderer行为。

## 4. 最终性能测量

固定归档游戏命令及相同合成原始资源。直接父与最终候选分别独立构建，在其他QA进程退出后逐个Node进程串行运行。每个重复帧均与归档完整packed及RGBA逐字节比较；冷首帧另记，warm中位数为3种普通画面25帧，2种终局画面12帧。计时只包含 CPU render；不代表完整实时游戏FPS。

| 场景 | 父中位数ms | 当前中位数ms | 倍率 | 父派生MiB | 当前派生MiB |
|---|---:|---:|---:|---:|---:|
| board-xrgb8888 | 7.755 | 6.305 | 1.23 | 4.53 | 4.91 |
| board-rgb565 | 12.239 | 6.693 | 1.83 | 4.53 | 4.91 |
| board-rgb555 | 13.070 | 6.809 | 1.92 | 4.53 | 4.91 |
| replay43 | 28.037 | 19.916 | 1.41 | 63.44 | 14.33 |
| replay44 | 152.591 | 31.324 | 4.87 | 63.63 | 16.99 |

普通画面驻留略增加（对齐窗口和不同缓存项），但大型图集参与的终局画面显著减少派生缓存。完整运行仍可能有LRU驱逐，不能据短轨迹0驱逐声称全游戏0驱逐。

## 5. 完整真实游戏软件绘制

实际 ClassicGame/Board/Graphics、Tank1Model、历史物理输入与原定Update/Draw轨迹，使用合成资源及两层NativeLayeredImageFont。两条原本失败的短历史轨迹，在最终构建各执行436次Update、145次原定Draw和额外终局Draw；所有292帧与直接父逐帧packed/RGBA hash一致。最终已比较状态字段、输入与更新计数一致，保持失败。
| 短轨迹 | 上轮驱逐 | 本轮驱逐 | 本轮派生MiB | 帧匹配 |
|---|---:|---:|---:|---:|
| rtl-legacy-4-3-breeder-17.json.gz | 777 | 0 | 34.05 | 146/146 |
| rtl-legacy-4-4-ground-17.json.gz | 746 | 0 | 32.26 | 146/146 |

首次完整成功运行胜利轨迹 `ltr-above-4-4-ground-17.json.gz`：RGB565，28,422次Update、9,474次原定Draw全部执行实际软件光栅化，加额外终局Draw共9,475帧；2,349,948条实际软件命令、964,342条分层字体命令；最终通关，47/47完整存档及终局已比较字段匹配父固定轨迹。保存每帧packed及RGBA SHA256，实际原始图集约903,138,528 bytes，派生缓存峰值67,108,860 bytes，完整运行5847次驱逐。运行期间还执行部分验证任务，因此不将每帧耗时视为隔离性能基准。合成图集不是实际商业美术尺寸证明。

该全帧任务在本轮源窗口/工作区/等尺寸slow优化构建开始执行，运行过程中又加入短跨度复制、呈现LUT以及独立DDImage API。长任务已加载早期编译模块，不能声称最终构建全部9,475帧已独立执行。证据包保存按本轮实际编辑顺序重建早期源码的文件（不是事先保存的原编译产物）。最终构建独立重跑4-4胜利轨迹29个既定像素抽样，全部匹配此次全帧结果与父归档；47/47完整存档一致。最终构建4-3胜利轨迹31个抽样与父归档全部一致，65/65完整存档一致，最终通关。两场完整胜利输入轨迹都执行所有原定游戏Draw，只有4-4上述早期构建实际光栅化所有帧；最终版本全帧再验收仍待完成。当前无原版完整Board像素逐帧对照，不将哈希记录当成商业画面一致证明。

## 6. 实际浏览器与回归

- 实际Chromium三种格式执行最终生产ES modules + createBrowserImageLoader + NativeSoftwareReferenceRenderer，重放历史完整合成Board末帧，3,686,400 RGBA字节与2,457,600 packed字节和归档完全相同，Canvas2D读回、重复draw和缓存/工作区释放通过。首次三路并行浏览器启动长时间未完成，主动终止退出-15、保留日志；改为串行，GPU disabled Canvas2D，Python -S 显式site package 路径及90秒上限，三个独立运行均exit0。不是WebGL、Pixi或完整浏览器游戏运行。
- 新增20项测试全部通过。PopLib全部28个测试文件279/279。WinFish原39个文件462/465，原三项失败断言不改：Actual meal performs growth, hunger fade, sound and removal；Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale；Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration。
- 两仓库最终npm run build通过；WinFish 872×3语言key。
- 当前最终Web重新执行14,833组旧整数Blt/缓存/路由、864组旧联合绘制、72组旧shadow sentinel、7,344组旧clipped stretch，与归档实际C++输出全部一致。不是本轮重新编译这些旧矩阵。原版新增两矩阵另见第3节。
- 最终构建32场固定历史记录renderer完整重放32/32，1,579/1,579完整存档，32/32绘制摘要及采样统计一致，21胜11败，957,882 Update、319,284 Draw、522,539物理输入、36,374,434命令。此矩阵为记录renderer而非32场全帧像素。

## 7. 剩余范围与复现

正式稳定版继续v0.25.43，未推送/发布。下一阶段应将已验证的DDImage upload/recovery与显式可恢复的资源状态机连接，并验证PurgeBits、SetVideoMemory、DeleteDDSurface、surface lock/丢失、palette及颜色键绘制；当前仅纯像素API。继续对最终构建完整胜利轨迹做软件全帧验证，再考虑性能优化。无纹理SWTri、完整Graphics矩阵/三角形、真实商业素材、PixiJS/WebGL、真实原版设备及完整Board仍未完成；8个nearest tie与32个noncardinal Mesa差异未关闭。本轮不需要用户本机测试。

恢复两份bundle为同级winfish-web/poplib-web，WinFish依赖解析到当前PopLib，分别npm run build。
- `python -S tools/qa/native-software-window-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python -S tools/qa/native-ddimage-surface-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `node tools/qa/native-software-cache-benchmark.mjs <compiled-poplib-dist> <archived-frame-prefix> <report.json> 25`（终局12次warm）。
- `node tools/qa/native-software-all-frame-replay.mjs <trace.gz> <prefix> rgb565 <absolute-poplib-dist> all`；sample模式用于原抽样。早期长全帧源码重建见证据目录winning-build-reconstruction。
- `python tools/qa/native-software-window-browser.py --winfish <Web> --poplib <PopLib> --input <prefix>.input.json --expected <prefix> --out <dir>`。
- `node --test tests/*.test.mjs`（PopLib），WinFish选择见test-selection.json；固定记录回归使用native-sampling-replay.mjs。
