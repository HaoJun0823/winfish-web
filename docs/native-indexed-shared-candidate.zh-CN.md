# 原版索引图像与共享引用生命周期候选

## 1. 基线和范围

正式稳定 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，PopLib `7caea613bad54483b212e101df6923251771d078` 保持不变。直接父 WinFish `d6bfd49a79b2f341866cc699b5995f1636430744`、PopLib `a4d5f7ae47a57c03f803805993be0ee89f1b4890`，从用户提供的真实 Git bundle 恢复，两仓库 fsck 通过。原版参考来自当前可读取的 WinFish-master 源码 ZIP。未推送或发布。

新增两个独立实验选项，默认行为及上一轮 raw-ddimage 模式不变：
`?renderer=native-software&software-format=xrgb8888&decode=native&font=native&software-resources=indexed-ddimage&shared-images=native`
其中 `indexed-ddimage` 启用原始及索引资源生命周期；`shared-images=native` 启用软件 renderer 下普通 ImageRes 的共享引用缓存。RGB565/RGB555 仍可选。任何新选项均不代表真实 DirectDraw/Pixi/WebGL 设备。

## 2. Palletize 与 CPU 索引图像状态

`NativeSurfaceBltSource` 增加可选 `NativePalletizedPixels`（每像素一个字节索引、256个AARRGGBB色表、有效颜色数）及持久 wantPal。复用此前已验证 Quantize.cpp 对应的 palletizeNativePixels，无损、首次颜色出现顺序，alpha及隐藏RGB均属于颜色身份。257种不同ARGB转换失败，保留raw，清wantPal。转换成功删raw与NativeAlpha、保留已有RLAlpha/RLAdditive及stored flags。未使用色表条目由Web零初始化，这是确定性约定，不是原版堆尾部内容。CommitBits确实需要在dirty索引状态扫描全部256项，故未定义尾部可能影响原版这种特殊状态；本轮受控oracle同样零初始化该尾部。

- `GetBits` 真正展开原始像素，释放索引/色表/NativeAlpha；不清RLAlpha/RLAdditive，不清wantPal，不触发BitsChanged。`indexedReadPixels` 是为原版直接读索引分支准备的只读展开快照，不改变存储状态；非索引则使用真正GetBits恢复。
- Indexed NativeAlpha 是256项packed表，不是每像素32位缓存。RLAlpha/RLAdditive仍逐行按真实索引颜色类别生成。整数 normal/tinted、mirror、additive、volatile 与 fast/mirror stretch 走原有逐像素算术和索引间接读取，不长期创建完整raw展开缓存。普通raw路径保持。slow stretch/rotate 使用短期展开快照，保留索引；原版慢缩放索引数组无raw的MEMORYCHECK_ID分配，对非零权重超出索引数组的读取安全拒绝。未新增这些变换的完整独立原版状态/像素联合矩阵，已有原版raw算法证据和索引slow内部采样专项测试。Matrix/triangles保留现有GetBits路径，尚未验收所有索引变换分派。
- DDImage::Palletize成功后DeleteDDSurface（无需恢复已有索引）；GetBits不可恢复时返回false；GenerateDDSurface在alpha检查后、分配尝试前解除索引，甚至创建失败也保留此状态；ReInit先按wantPal尝试Palletize，再按purgeRequested、wantSurface处理。MemoryImage CPU PurgeBits保留索引/色表，生成256项NativeAlpha；DDImage表面生成成功后丢弃索引及raw。DeleteNativeData/DeleteSWBuffers保留索引并只删除对应派生缓存；DeleteAllNonSurfaceData清全部原始/索引/派生状态。
- 资源选项默认尝试Palletize，ddsurface且无partial alpha时设wantSurface/purgeRequested，再Palletize或已有surface时设wantPal，最后PurgeBits。新增indexed-ddimage模式使普通ImageRes和通过ImageLoader创建的字体原始图集在nativePalletize=true时进入此分支；nopal的原有flags继续适用。大于256色的资源仍使用状态化raw。生成字体atlas的独立fromNativeFontPixels保持原路径；NativeLayeredImageFont仍保留缩放用原始像素副本，不声称所有字体内存已经压缩。
- Indexed externally attached surface的未定义组合安全拒绝；设备格式、尺寸、锁定及释放守卫继续保留。物理显存、D3D及设备丢失仍未迁移。状态化缓存、索引存储与临时展开均不受普通64MiB派生缓存总量约束；没有新全游戏内存/帧率基准。

## 3. SharedImageRef / 共享 ImageRes

新增 `NativeSharedImageCache<T>` 与 `NativeSharedImageRef<T>`，实际原版键是文件名与variant的大小写不敏感pair，而非只按资源ID或文件名。Web cache的ASCII大写采用确定性转换（原版C locale char toupper），ImageLoader先使用既有安全assetPath归一化；非ASCII大小写与路径别名不宣称原版完全等价。

- acquire首次调用factory并持有一个ref；同键返回相同值及isNew=false。copy独立加ref；release幂等，最后一次release只设置cleanupPending。clean按照原版std::map键顺序删除零引用记录，live记录保留，支持清理前复活同一对象；清理后重新创建新对象。
- Web异步适配共享同一个pending Promise，并在等待前保留引用防止提前清理。null结果在基础cache中可持有到clean，异常拒绝自动释放该次ref，缓存异常到clean，避免并行失败泄漏。原版GetImage同步返回null的路径已由基础cache oracle覆盖。实际ImageLoader解码/alpha失败采用Web异常，不逐项复刻原版失败后可能保留部分初始化共享图像的行为。非原版的并发/异常守卫通过Web测试。
- ResourceManager第四个可选constructor参数启用普通ImageRes共享路径；一个ImageLoader拥有一个cache，可跨使用该loader的manager共享。首次才decode/alpha masks，后续alias应用rows/cols、representation flags及非None动画；后续alpha mask路径不再重复读取。不同variant隔离。原版共享图像后续meta变化会影响其它alias；保留同一Image身份。实际普通渲染及旧raw profile不自动开启共享。
- `RetainSharedImage(id)` 返回独立引用，允许调用者跨卸载保留；`DeleteResources`释放每个已加载ImageRes的ref；`ReplaceImage`释放被替代的shared lease，现有外部替换图像所有权契约不变；背景mask派生替换也释放旧lease。`CleanSharedImages()` 是显式静止边界，零ref图像销毁并释放renderer资源。`Dispose`释放本manager全部ref再清理，其他manager持有的引用仍存活。直接GetImage/Draw命令中的Image是借用对象，必须停止消费者或显式retain后才能清理。未在每tick自动sweep，避免无SharedImageRef包装的旧Web消费者悬挂。未迁移完整原版unshared pointer ownership、字体跨资源共享、'!'特殊空DDImage、全局app map、跨线程锁/真实平台异步行为。普通字体及生成atlas继续既有所有权路径。

## 4. 真实原版 C++ 证据

### 索引生命周期

`native-indexed-lifecycle-oracle.py` 从7份固定原版源码/头文件/.inc提取实际MemoryImage/DDImage生命周期、Palletize/Quantize8Bit及ResourceManager representation flags片段（并非完整原版DoLoadImage）。编译MS Win32位宽的受控CPU设备fixture。GCC/Clang各1059/1059序列、18,675个状态检查点、3,968,524个完整buffer元素一致。覆盖forced flags、palette/表面/wantPal/重建/创建锁失败、255/256/257/300色边界、raw/native/run/indices/colors/surface及状态/设备调用计数。Native输出SHA256 `01aef39bb702e8c7fe20cb9c3f0cdb486ef5bf37a2b364ddd16597319a02cd6a`。原版未初始化palette尾部在fixture的new[256]()中确定性补零，前轮3处数组delete修正、3处未使用负移位round locals移除；原始与适配文本均归档。两编译器UBSan受控范围通过，不声称ASan或真实设备。

### 实际原版索引绘制

`native-indexed-draw-oracle.py` 从22份固定源码/头文件/.inc提取真实Graphics整数/Rect overload、DDImage Blt/NormalBlt/AdditiveBlt/mirror/StretchBlt及实际indexed分支。GCC/Clang各96/96序列、1,920个检查点、633,984个buffer元素完全匹配；包含实际CPU混合、source flags、native-alpha和palette状态、同格式copy请求、色键和持久target pitch padding。物理硬件分支仍使用受控CPU copy/nearest resize端点，不是原版DirectDraw驱动像素证据。Native输出SHA256 `81dd61594c6163186cf24623ad7976bb6da8e1ed3ab277f92fc21d2e4b2343fa`。

### 共享引用

`native-shared-image-oracle.py` 固定4份原版源码/头文件，使用真实SharedImage.cpp方法及SexyAppBase::GetSharedImage/CleanSharedImages、StringToUpper，受控GetImage/DDImage构造析构端点。60条序列（12明确case+48固定种子），每条17或40次操作，共2,124检查点，比较isNew、构造/加载次数、refcount、slots/map、cleanupPending、实际析构顺序。首次33/60通过，27条差异来自原版std::map有序析构与JS插入顺序；保留失败记录，修正为键顺序后GCC/Clang各60/60。Native输出SHA256 `375b2f161b2c7a678fb18dd106e1e0e246f7c2cf79f7301efc94f1da2578277d`。不包含原版非shared指针所有权或线程行为。全部三矩阵最终Web构建独立重新执行adapter精确匹配。直接父raw生命周期1050及raw draw96组归档C++记录也重新执行匹配（本轮未重新编译旧矩阵）。

## 5. Chromium 与实际游戏

实际Chromium生产ES modules、DirectoryAssetSource File/TGA原始解码、ResourceManager XML、createBrowserImageLoader、新indexed renderer。48组原版首次绘制完整packed/状态/key与上述C++一致，其中30组绘制后实际保留索引；其余走表面路径。Canvas2D读回、释放通过。每种格式另1场实际共享资源加载：大小写alias、不同variant、首个显式mask保留（第二别名故意指定不存在的mask，原版共享分支不读）、元数据更新、实际索引绘制、重复像素、保留引用、组卸载/清理/复活/重新加载、资源全部释放。默认opt-out独立验证。旧raw-ddimage浏览器48组/3场回归全部通过。无真实PixiJS/WebGL。

实际ClassicGame/Board/Tank1Model/Graphics在固定种子101关卡4，10次Update/点击、13次Draw（含重复）。测试专门将合成食物图集改成有限RGB及原alpha族，并将两层合成NativeLayeredImageFont atlas设为可索引；control与stateful使用完全相同合成像素。不是原版商业资源属性或美术重建。3格式分别13/13 packed及RGBA一致，模型状态和绘制命令数一致；每格式3个选定资源保持索引并完成释放。
| format | Draws | Commands | Font commands | Packed exact | RGBA exact |
|---|---:|---:|---:|---:|---:|
| xrgb8888 | 13 | 597 | 286 | 13/13 | 13/13 |
| rgb565 | 13 | 597 | 286 | 13/13 | 13/13 |
| rgb555 | 13 | 597 | 286 | 13/13 | 13/13 |

## 6. 构建及历史回归

- 最终WinFish/PopLib完整npm run build通过，WinFish 872×3语言key。
- PopLib全部30文件311/311（新增15项），WinFish原39文件462/465，保留原3项失败断言：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 当前最终构建默认软件路径：两条短历史轨迹全部292帧packed/RGBA与父一致；两条完整历史胜利输入轨迹60个选定像素帧、112个完整存档检查点及终局字段一致，均成功通关。没有再次完整光栅化当前胜利轨迹，也未执行新indexed/shared模式完整胜利关卡。上轮已完成直接父之前最终版本的9475帧复核，不重复计为本轮新证据。
- 最终构建32场固定历史输入记录renderer完整重放：32/32，1,579/1,579完整存档，采样32/32，绘制摘要无变化，21胜11败。957,882 Update、319,284 Draw、522,539物理输入、36,374,434命令。这是记录renderer回归，不能当作32场全像素对照。

## 7. 尚未覆盖及复现

下一轮应重点推进字体图集SharedImageRef所有权、普通资源未共享的背景mask派生路径及完整资源表面恢复；扩大indexed/shared profile真实游戏连续回归。物理DirectDraw设备丢失恢复、真实显存/COM线程、D3D加速、商业素材和完整原版Board仍待验证（原版完整Board独立运行次数0）；以前8个nearest tie及32个noncardinal Mesa差异尚未关闭，本轮未重跑。未发布v0.25.44，无需本机测试。

恢复两个bundle为同级winfish-web和poplib-web，WinFish依赖解析到当前PopLib，分别npm run build。
- `python -S tools/qa/native-indexed-lifecycle-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python -S tools/qa/native-indexed-draw-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python -S tools/qa/native-shared-image-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python tools/qa/native-indexed-resource-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --out <dir>`，实际Chromium；当前环境使用-S及显式site-package PYTHONPATH。
- `node tools/qa/native-indexed-board-smoke.mjs <prefix> rgb565 101 4 control`，再用stateful，另两格式。此脚本明确复现低颜色数合成测试图集。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json；固定历史轨迹用native-sampling-replay.mjs，默认软件像素回归用native-software-all-frame-replay.mjs。
