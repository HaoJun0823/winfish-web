# 原版 DDImage 表面生命周期与实际资源接入候选

## 1. 基线及本轮范围

正式稳定 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，PopLib `7caea613bad54483b212e101df6923251771d078` 不变；直接父 WinFish `923dfc175285206d580ae0622fa06100bb054193`，PopLib `4c2890c7732e6ea91a5a6f371bd691ba60b34f38`。两个仓库从用户提供的实际 bundle 恢复并通过 fsck。原版参考源码从当前可读取的 WinFish-master ZIP 恢复。未推送远程或发布新版本。

本轮新增显式实验参数：
`?renderer=native-software&software-format=xrgb8888&decode=native&font=native&software-resources=raw-ddimage`
支持已有 RGB565/RGB555/XRGB8888。未选择 `software-resources=raw-ddimage` 时，现有软件参考后端仍使用普通原始像素与有界派生缓存；默认 Pixi/Canvas 路径不改。

## 2. 实际原版状态机

PopLib 新增 `src/resources/native-ddimage-resource.ts`，`NativeDDImageResource` 复用已验证 NativeSurfaceBltSource 的 raw、NativeAlpha、RLAlpha、RLAdditive 存储和位宽算法。底层受控 CPU packed surface 独立于原始像素。

- GenerateDDSurface：已有 surface 时直接成功；先 CommitBits，partial alpha 拒绝；先设置 wantSurface 再创建。受控 create 失败保留 want；lock 失败保留已分配表面，后续 GenerateDDSurface 因已有 surface 返回成功，不悄悄重新上传。已存在 raw 时用上轮真实验证 upload；raw 不存在时保留端点初始字，16位 hasTrans 时仍设置零 key，32位缺 raw 不设置 key。
- DDImage::CommitBits：有 surface 时不重新分析 alpha flags；保持 stored flags 与 raw recovery 的区别。forced mode 保留 dirty。
- PurgeBits：external surfaceSet 直接返回；其余设置持久 purgeRequested，CommitBits。wantSurface且Generate成功时丢弃 raw（保留已有 native/run cache）；否则进入 MemoryImage raw CPU native-alpha purge 分支。不存在 raw 时不无故重建。当前不迁移索引图、D3D、mWantPal。
- GetBits：已有 raw 优先；有 surface 时先使用实际 surface recovery，不从旧 native cache 恢复；无 surface 时回落原 MemoryImage::GetBits。noLock/lock失败返回null；恢复不触发 BitsChanged，也不改 stored flags。getPixels继承的非空接口遇不可恢复时明确报错。
- DeleteDDSurface：必要时先恢复 raw，然后释放 surface；保留 wantSurface/purgeRequested。DeleteNativeData 清 native/additive 并删除 surface，保留 RLAlpha。DeleteExtraBuffers 清全部软件派生缓存、记录 Remove3DData 端点并删除 surface。DeleteAllNonSurfaceData 清 raw/native/run 保留 surface。
- ReInit：先按持久 purgeRequested 重新purge，再按wantSurface生成表面。SetVideoMemory仅在标记变化时恢复必要raw、删除原surface，后续创建使用新标记。该标记仅是受控CPU设备属性，不是实际显存分配。
- 嵌套 LockSurface/UnlockSurface：底层lock/unlock仅发生于0->1和1->0；支持受控下一次create/lock失败；未分配surface且生成失败时安全返回false，而不是复制原版可能的空指针访问。限制嵌套7层，非法unlock及锁定期间破坏性资源操作拒绝。显式 lockedSurface 可进行受控像素修改，调用者不得在解锁后保留写视图。RehupFirstPixelTrans使用锁定表面首word更新color key。
- BitsChanged/replacePixels：新 raw 拷贝、清派生、释放旧 surface（不先恢复），保留持久标记；当前只支持同尺寸资源替换。attachSurface 是同尺寸同格式且无既有surface时的外部CPU快照，模拟surfaceSet守卫，不提供借用COM指针。dispose幂等，清所有自有缓冲区，拒绝已释放资源再次绘制。
- 原版物理 DirectDraw / COM 的创建、资源锁、显存或 device-lost 状态未实际执行。本轮设备是确定性CPU端点；注入失败仅用于验证调用状态，不证明真实驱动失败种类。32位与16位格式严格固定，禁止在同一资源直接以错误格式生成 NativeAlpha。

## 3. 资源与渲染实际接入

ResourceManager.imageOptions 新增 `nativeDDSurface`（ddsurface）和`nativePurgeBits`（nobits或nobits2d；非3D）。按属性是否存在判定，而非字符串true。ImageLoader在完成原始像素解码、alpha合成、factory生成图像及rows/cols元数据后调用可选configureResource hook；配置失败释放已创建图像。createBrowserImageLoader将hook转发到支持该功能的renderer。

NativeSoftwareReferenceRenderer仅在显式开启nativeResourceLifecycle且资源具有相关flag并明确nopal（nativePalletize=false）时，用NativeDDImageResource替换Image.source。保留原 ResourceManager::DoLoadImage 的 CommitBits、ddsurface/hasAlpha选择和最后PurgeBits。默认可能尝试palletize的资源、nobits3d-only、普通图像、生成字体、背景mask派生资源不自动切换。真实原版共享图像、variant缓存、palette成功/失败后资源切换仍未迁移；本轮不虚构这些属性已经从商业资源验证。

NativeSoftwareSurface从实际Graphics命令发现stateful Image.source后，走该资源自身的原版缓存与表面状态：
- 整数正常白色、不镜像、无alpha且已有兼容系统内存surface，使用原版 NormalBlt 的硬件copy路由投影；当前target固定系统内存，不模拟实际显存/硬件。受控CPU端点比较完整key word，复制完整packed word。
- 其它整数绘制（tint/additive/mirror/video-memory fallback）通过已验证的NativeSurfaceBltSource NativeAlpha/RL缓存，不为已有native的purged源强行恢复raw。
- fast stretch按原 DDImage::StretchBlt 的 stored alpha条件尝试 GetSurface；可能因此首次生成surface。原版硬件请求使用有效FRect端点向零截断后的RECT。CPU端点明确采用floor-based最近邻resize，只是受控成功copy模型，不声称原版DirectDraw驱动的过滤精度；缺少必需key或空源矩形为受控no-write失败（原调用者忽略HRESULT）。镜像fast始终为原版软件路径。nativeSurfaceStretchGeometry用于已验证源尺寸，无须为了规划坐标恢复raw。
- slow stretch实际调用 GetBits 恢复源，采用此前验证的临时图+packed Blt，不持有可能因surface状态变化失效的scaled cache。float/rotate和显式matrix/triangles使用已有raw内核；未新增完整变换状态序列native对照。
- 资源释放时 renderer 清除原derived cache及状态化资源全部自有缓冲区；destroy清仍被该renderer拥有的stateful图像。ResourceManager.DeleteResources仍按既有Web契约保留已创建图像至Dispose，未假称等同原版SharedImageRef引用计数。nativeResourceStats提供当前配置数、跳过palette数、raw/native bytes及surface bytes。状态化资源自身缓存不计入普通64MiB派生缓存上限；没有整体内存预算或生产实时性能结论。

## 4. 原版 C++ 连续状态对照

### 生命周期与资源flags

新增 native-ddimage-lifecycle-oracle.py / fixture.cpp / web.mjs。实际提取并编译原版 DDImage::GenerateDDSurface/LockSurface/UnlockSurface/GetSurface/GetBits/CommitBits/PurgeBits/DeleteDDSurface/DeleteNativeData/DeleteExtraBuffers/DeleteAllNonSurfaceData/ReInit/SetVideoMemory/BitsChanged/RehupFirstPixelTrans/SetSurface，以及实际 MemoryImage raw CPU缓存方法。另从 ResourceManager.cpp 原样提取相关raw flag选择和最后PurgeBits片段（不运行完整DoLoadImage、palette或共享缓存）。6份原版文件raw/LF SHA256固定。原版提取的3处数组delete在fixture改成delete[]，3个未使用且32位负移位round局部变量移除，与上轮surface像素oracle一致，原始与适配文本保留。

GCC和Clang分别1050/1050序列、16,104/16,104检查点、240,372个完整buffer元素一致。涵盖三种格式、4类原始像素、5种forced flags状态、first-pixel/普通透明、wantSurface/purge组合、重建、外部attach、嵌套锁及故障注入、实际资源flag片段。每一步比较raw/native/alpha/additive/surface数组、flags/dirty/持久请求/lockCount/key及受控create/lock/unlock/release/rekey/remove3D计数。外部attach的实际COM调用计数由adapter明确补计fixture外部owner的创建和释放，不宣称Web存在COM引用。原始跨编译器输出SHA256 `c5ca48479b9db66fd805becd20fe313bab6f8dde7d1754015bc2d0e44a2da3d2`。初始570组通过后扩大480组resource flag序列，不删旧用例。

### 状态化源的原版实际绘制

新增 native-ddimage-resource-draw-oracle.py / fixture.cpp / web.mjs。21份原版源码/头文件/.inc哈希固定。在上述真实生命周期基础上，执行实际 Graphics::DrawImage/DrawImageMirror整数/Rect重载、DDImage::Blt/NormalBlt/AdditiveBlt/镜像/StretchBlt/StretchBltMirror，以及原版native-alpha/run与软件混合inc。source/target各为受控已知packed surface，同格式，target保留pitch padding。原版硬件Surface::Blt endpoint为明确的成功CPU copy/nearest resize或missing-key无写失败，非真实driver。慢速MemoryImage临时分支、3D和非scope fallback断言不可达。

GCC和Clang各96/96连续场景、1,344/1,344检查点、235,764个完整buffer元素匹配。比较源状态/所有已存在缓冲区/key/copy请求及失败计数、连续target packed像素。覆盖真实resource flags、整数/tint/additive/mirror、fast白色lazy表面、fast软件及镜像、PurgeBits/SetVideoMemory/ReInit/DeleteDDSurface。Web调用实际Graphics及生产stateful源API在持久target上连续执行（非每次清空）。跨编译器原始SHA256 `b90b69fcd61a832517f3c7214fe88481773f8e61768c1c90b47b190ee5cb6387`。

两矩阵使用C++17、-ffp-contract=off、-fwrapv、UBSan undefined,float-cast-overflow，受控有效输入通过；未运行ASan。绘制oracle首次编译缺using namespace及narrowing兼容参数，保留失败日志后修复fixture，未修改源算法或用例。最终生产构建重新运行两个Web adapters并与已验native记录精确匹配。

## 5. 真实Chromium资源流水线

实际生产ES modules、DirectoryAssetSource(native-straight)、合成File形式的32位TGA（原版raw decoder）、ResourceManager XML、createBrowserImageLoader、NativeSoftwareReferenceRenderer和Graphics。48组首次绘制（其中36组实际stateful）直接对照新原版C++绘制矩阵first=false的完整可见packed输出，并比较对应state及key。Canvas2D readback、释放检查均通过。另三种格式各一场6资源混合加载/绘制，覆盖opaque surface、binary transparency、partial alpha surface拒绝、raw nobits2d、palette跳过、nobits3d-only不切换，重复帧及真实canvas一致。DeleteResources/LoadResources重新加载后保留旧owned资源至Dispose；8个stateful资源均释放。显式opt-out仍保持普通像素。最终build独立重跑通过。真实浏览器CPU像素，不是Pixi/WebGL、原版商业文件或完整浏览器游戏运行。

## 6. 实际游戏模型及图像状态测试

真实ClassicGame/Board/Graphics、Tank1Model、固定种子101/关卡4、合成资源及两层NativeLayeredImageFont，10次Update与实际点击、13次Draw。每种格式分别独立control/stateful。仅QA显式将IMAGE_AQUARIUM5选为ddsurface、IMAGE_FOOD选为nobits，使用实际NativeDDImageResource.loadResource；这些属性不是商业manifest证据。每种13/13 RGBA hash一致，完整模型状态hash及命令数一致，重复绘制/状态一致。RGB565/RGB555 packed13/13一致；XRGB8888 packed0/13一致是预期surface直接copy与NativeAlpha普通绘制高字节不同，不掩盖、不放松原旧profile哈希。stateful背景维持surface-only，食物维持native-alpha-only。所有选择的状态化资源最后释放。
| format | Draws | Commands | Font commands | Packed matches control | RGBA matches control |
|---|---:|---:|---:|---:|---:|
| xrgb8888 | 13 | 597 | 286 | 0/13 | 13/13 |
| rgb565 | 13 | 597 | 286 | 13/13 | 13/13 |
| rgb555 | 13 | 597 | 286 | 13/13 | 13/13 |

## 7. 上轮最终提交的完整胜利全帧复核

先恢复并实际编译直接父提交（WinFish `923dfc175285206d580ae0622fa06100bb054193` / PopLib `4c2890c7732e6ea91a5a6f371bd691ba60b34f38`），独立重新执行`ltr-above-4-4-ground-17.json.gz`的全部原定Draw。28,422 Update、9,474原定Draw及额外终局Draw，共9,475实际软件帧。2,349,948命令、964,342字体命令。全部9,475 packed/RGBA hash逐帧与上轮早期全帧构建一致，47/47完整存档与终局字段一致，成功通关。此处明确关闭直接父最终版本尚未完成的全帧复核，不将它称作当前新profile全帧验收。

当前最终构建默认软件路径两条短历史失败轨迹292/292实际全帧与父一致（每场145原定+1额外终局）；两条完整历史胜利输入轨迹60/60既定像素抽样、112/112完整存档、终局与父一致，均通关。新stateful profile只在上述真实资源及Board smoke范围实际验证，尚未跑完整胜利全帧或商业资产。原版完整Board独立运行仍为0。

## 8. 构建及旧测试

- PopLib与WinFish最终npm run build通过；WinFish 872×3语言key。
- 新增17项测试，PopLib全部29文件296/296。WinFish原39文件462/465，原3项失败断言不变：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 最终构建32场历史固定记录renderer完整重放32/32，1,579/1,579完整存档，旧绘制摘要/采样统计32/32一致，21胜11败。实际957,882 Update、319,284 Draw、522,539物理输入、36,374,434命令。此矩阵是记录renderer，不是32场全帧软件像素。
- 上轮已验证raw DDImage surface upload/recover 846组与大源窗口36组，当前Web重新执行全部一致（不算本轮新增native编译）。

## 9. 范围与复现

本轮只推进raw非3D生命周期和显式resource profile，不是物理DirectDraw驱动或完整设备状态机。实际device-lost/recovery、真实palette/共享图像、ResourceManager全量生命周期、动态显存与真实硬件copy结果、无纹理SWTri/完整Graphics变换分派、商业素材、PixiJS/WebGL及原版完整Board均仍待迁移/验收。以前8个nearest tie与32个noncardinal Mesa差异未关闭，本轮未重跑。无需本机测试，不发布v0.25.44。

恢复两份bundle为同级winfish-web/poplib-web，WinFish依赖解析到当前PopLib，分别npm run build。
- `python -S tools/qa/native-ddimage-lifecycle-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python -S tools/qa/native-ddimage-resource-draw-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python tools/qa/native-ddimage-resource-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --out <dir>`，实际Chromium。当前环境以-S及显式site-package PYTHONPATH避免无关startup warmup。
- `node tools/qa/native-ddimage-board-smoke.mjs <prefix> rgb565 101 4 control`；末尾改stateful，另两种格式。
- `node tools/qa/native-software-all-frame-replay.mjs <trace.gz> <prefix> rgb565 <absolute-poplib-dist> all`；上轮最终全帧复核需从父提交独立build。当前默认profile使用sample模式复现历史胜利抽样。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json；固定记录回归使用native-sampling-replay.mjs。
