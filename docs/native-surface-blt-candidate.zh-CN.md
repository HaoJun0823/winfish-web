# 原版 DDImage 整数 Blt / Mirror 与软件源缓存候选

## 1. 基线与范围

- 正式稳定版 v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，稳定 PopLib `7caea613bad54483b212e101df6923251771d078`，均保持原样。
- 直接父 WinFish `5ca2e9d99a747346561be7d3c31a7e3e37df824e`；直接父 PopLib `6295a2fb5a5ee258819cb9760ddb4178b08399bb`。
- 本轮新增并公开导出独立 `src/resources/native-surface-blt.ts`，未替换既有默认或加速像素参考 renderer；不更改游戏模型、输入、随机数、存档。原参考配置 `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native` 保持不变。原版完整 Board 连续运行仍为0。

## 2. 生产实现

### 整数图像绘制

`nativeIntegerBltClip` 对应 Graphics::DrawImage/DrawImageMirror 整数overload（非缩放）。先计算目标交集，再按左裁剪或镜像右裁剪量取源子矩形；空交集不派发。限定合法整数矩形、源与目标内clip。`nativeSurfaceBlt` 为已选中的 DDImage CPU locked-buffer 分支，源为已拥有CPU像素的 MemoryImage 等价对象，目标为 rgb565/rgb555/xrgb8888 的真实packed word缓冲区，含pitch行尾填充。

- `DDI_FastBlt_NoAlpha.inc`：白色、已提交无部分alpha、MemoryImage源无设备surface等条件下直接复制native word；仅当source hasTrans=true才跳过alpha0。允许明确传入原版forced alpha标记。
- `DDI_AlphaBlt.inc`：普通alpha路径与普通镜像路径，保留全不透明直接复制、全透明跳过、部分alpha packed乘法。16位白色/灰色调制使用5位系数及0x7E0F81F/0x3E07C1F组合，32位灰色使用RB/G组合，其他颜色按通道mask计算。保留32位白色路径高字节及整数进位/截断，非白色输出按原掩码写入。镜像总使用alpha路径，不按完全不透明改走fast。
- `DDI_NormalBlt_Volatile.inc`：白色volatile source且没有实际设备surface的特殊路径；不生成NativeAlpha缓存，直接从原始ARGB计算。标准RGB mask ordering下16位以alpha高5位做packed差分，32位以8位alpha做RB/G差分。它不是白色普通快速copy。本轮仅支持三种标准mask且原版运行时 gOptimizeSoftwareDrawing=true 的路径，不声明任意mask排列或false分支已迁移。
- `DDI_Additive.inc`：按转换后的native RGB判断black run，黑像素完全跳过（包含目标高位）；非黑像素各设备位宽饱和相加，调制先乘alpha/255再/256。镜像反向写目标，不反向索引源行。数学实现按像素等价于缓存有效时的native run loop，并生成实际RL缓存用于后续诊断/使用；不声称逐次指针操作或性能完全相同。
- no-lock时普通先提交source flags再早退，加法在提交前早退。目标surface数据不变。当前API显式选择已锁定CPU分支，不实际执行LockSurface，不自动模拟真实锁计数、surface丢失、device资源恢复。

### NativeAlpha及RL缓存生命周期

`NativeSurfaceBltSource` 拥有原始像素副本；复用已有 `nativeSurfaceAlphaWords` 与 `nativeSoftwareRLAlpha`。新增 `nativeSurfaceRLAdditive`，按native word低24位RGB是否为0分类，每行剩余run length上限255。source公开诊断数组为副本，防止外部修改内部缓存。按需生成native words/alpha runs/additive runs；`replacePixels` 对应像素改变，清除全部软件派生缓存并保留dirty状态；`commit` 扫描真实alpha，forced模式保留标记与dirty状态；`deleteNativeData` 保留RLAlpha、仅清除NativeAlpha和RLAdditive；`deleteSoftwareBuffers` 清除三类。格式变更若未显式清除native缓存则拒绝，避免复用旧设备位宽。该拒绝是Web安全设计，不模拟原版错误调用后的陈旧缓存。

缓存对象使用展开后的CPU像素与native words，不实现原版indexed 256-entry native palette内存表示、PurgeBits、所有SetBits/设备恢复生命周期或全局应用设备切换遍历。源级缓存作用域和调用者显式失效均记录。

### DDImage 路径分派

`nativeDDImageBltRoute` 与 `nativeDDImageBltDecision` 根据调用方已提交的目标alpha状态、D3D绘制表面、cursor例外、transform stack、source实际是否DDImage/是否有surface、video memory方向、volatile及stored/committed source alpha/trans flags等，返回memory、D3D、hardware、volatile、alpha、fast-no-alpha、additive、no-lock或none。D3D特殊硬件short-circuit读取source旧标记，普通hardware路径读取source CommitBits之后的标记。硬件请求中的WAIT与KEYSRC按原版生成。DDImage::BltMirror绕过普通MemoryImage fallback。classifier不执行硬件，也不自动连接所有旧renderer命令。

## 3. 真实源码对照

新增 `native-surface-blt-oracle.py`、`native-surface-blt-fixture.cpp`、`native-surface-blt-web.mjs`。锁定16份原版文件raw/LF SHA-256，实际编译执行：
- Graphics整数DrawImage及DrawImageMirror、Image基类BltMirror（用于继承兼容；本轮像素矩阵只执行DDImage镜像）。
- MemoryImage::BitsChanged/CommitBits/DeleteNativeData/DeleteSWBuffers/GetNativeAlphaData/GetRLAlphaData/GetRLAdditiveData。
- DDImage::Check3D/NormalBlt/AdditiveBlt/NormalBltMirror/AdditiveBltMirror/Blt/BltMirror。
- 未修改的 DDI_AlphaBlt.inc、DDI_Additive.inc、DDI_FastBlt_NoAlpha.inc、DDI_NormalBlt_Volatile.inc、MI_GetRLAlphaData.inc；真实Color及Rect头/实现。OPTIMIZE_SOFTWARE_DRAWING按原版定义；gOptimizeSoftwareDrawing=true符合标准RGB mask排序。

受控fixture使用Win32 32位ulong、真实CPU buffer（每行3个padding word）及受控LockSurface端点，原版像素循环实际执行。源raw与indexed分支使用相同确定性像素；indexed fixture直接构造对应的精确palette/indices（未调用Palletize），未使用palette槽填同一已用颜色，不额外改变CommitBits标记。原版GetBits端点仅供应已定义raw内存；fixture set操作调用真实BitsChanged和可选CommitBits，不声称迁移全部SetBits。Hardware、D3D、MemoryImage fallback仅为记录式endpoint，验证分派及hardware flag；不在这组分派矩阵宣称对应像素输出。物理驱动未运行。

| 每种编译器 | 数量 |
|---|---:|
| 最终全部场景 | 14,833/14,833 |
| 软件图像绘制/裁剪矩阵 | 5,784 |
| 其中空交集 | 1,080 |
| NativeAlpha/cache lifecycle场景 | 360 |
| 生命周期step（每step实际两次redraw） | 1,800 |
| 分派矩阵 | 8,689 |
| 目标输出word（含padding、cache redraw） | 524,400 |
| NativeAlpha word | 766,416 |
| RLAlpha + RLAdditive 字节 | 1,532,832 |

源矩阵覆盖RGB三种格式，普通/镜像，正常/加法，volatile，raw/indexed，5组请求几何，6种源颜色/alpha模式，6种tint，forced alpha flags，1/300像素行，alpha/black run边界、格式切换/显式失效/源替换后的重复redraw。第一轮GCC14,833/14,833，随后追加每个cache step实际两次重新绘制及hardware WAIT/KEYSRC记录，原矩阵数量不变，GCC与Clang最终均全匹配。两编译器使用C++17、-fwrapv及-fsanitize=undefined,float-cast-overflow -fno-sanitize-recover=all，最终执行日志空，无UBSan诊断；本轮未运行ASan（前轮环境shadow allocation失败，不把此前失败当本轮已通过）。真实native JSONL逐字节一致，SHA256 `1ab08c5c234a191640e480c7f70574c4865d9db7f940ce5ccec328aaf206c32a`。

8,689条路径分派中：hardware 71（26条KEYSRC）、D3D 2,071、memory 2,766、additive 758、alpha 674、fast-no-alpha 14、volatile 10、no-lock 1,194、none 1,131。此部分为固定种子抽样加关键fallback组合，不是穷举所有真实设备状态；重复记录式hardware/3D调用不能计为原版硬件像素验证。

## 4. 构建及回归

- 两仓库完整npm run build通过，WinFish 872×3 locale keys。
- 新增18项生产API测试通过，含整数镜像裁剪、白色fast/alpha、灰色16位、volatile差异、加法black skip、run length上限、诊断数组独立、缓存失效、forced dirty标记、no-lock提交顺序、hardware色键旧/新flags及边界拒绝。
- PopLib全部22个文件200/200。WinFish原39个model/UI文件462/465。历史3项失败原断言保留：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 使用当前编译产物重新执行父候选基础图形adapter，与旧native记录28,169/28,169一致；487个明确拒绝场景数量仍一致。本轮不重复编译旧native，不重复计为新增原版场景。

## 5. 后续与限制

现有软件blit、stretch、primitive、源缓存API仍为独立参考模块。下一阶段审计原版 MemoryImage::BltRotated / BltMatrixHelper / BltTrianglesTexHelper 及DDImage相应分派，尤其原始坐标/矩阵、纹理采样和边缘覆盖；之后才能设计完整显式软件参考renderer。当前仍未实现全部硬件设备生命周期、任意mask格式、源indexed缓存存储表示、自动完整缓存管理、packed ClearRect，以及全量旋转/矩阵绘制。此前8场nearest tie及32场noncardinal subpixel差异未改，本轮未重新运行Mesa矩阵。实际商业素材、真实PixiJS/WebGL、原版DirectDraw/Direct3D驱动及完整原版Board连续对照尚未验收。不合并/发布v0.25.44，不需要本机测试。

## 6. 复现

恢复两份bundle至同级winfish-web/poplib-web，WinFish依赖解析至本轮PopLib，分别npm run build。
- `python -S tools/qa/native-surface-blt-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++`，另以clang++运行。
- `python -S tools/qa/native-surface-blt-browser-input.py <newdir> <browser-input.json>`。
- `node tools/qa/native-surface-blt-browser-node.mjs <browser-input.json> <node-output-prefix>`。
- `python tools/qa/native-surface-blt-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 7. 最终固定关卡重放

最终编译产物完成32场直接父候选原始batch-3物理输入/Update/Draw固定重放。32/32完整gameplay projection一致、1579/1579完整存档hash一致、32/32绘制摘要与独立采样统计一致，21胜11败。实际957,882次Update、319,284次Draw、522,539次输入及36,374,434条绘制命令。此记录式renderer没有自动执行新增的独立软件blit缓存API；仅证明未改变既有模型及命令轨迹，不证明完整软件渲染游戏画面已验收。

## 8. 浏览器隔离验证

Node的浏览器fixture对照9,343组（294整数blit、360缓存生命周期、8,689分派）全部通过。完整9,343组的Chromium传输未在本轮合理等待范围内返回，主动停止进程（exit -15），没有将其计为浏览器通过。保留完整输入、Node结果及停止日志。

对已验证矩阵按格式/镜像/mode/volatile/indexed及forced标记/分派/硬件色键选择70组平衡子集，真实Chromium CPU执行通过：30 blit、30 cache、10 dispatch。所有场景与原版记录完全一致，Node与Chromium的145,716个uint32序列化字（582,864字节）逐字节一致，SHA256 `ba08e0b1033a06930e6ac3f3fe3dd75e4b9045bb7dc1bb5bbac11dbcaabc1b94`。这是软件内存算法和分派结果验收，不是Canvas/WebGL/Pixi/实际设备或商业素材输出。归档pixels.rgba实际为小端uint32数据，文件名沿用通用浏览器runner。环境启动的无关spreadsheet warmup异常日志保留，最终bounded进程exit 0。
