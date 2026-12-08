# 原版软件缓存生命周期与实际渲染性能候选

## 1. 基线与范围

- 正式稳定版 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，PopLib `7caea613bad54483b212e101df6923251771d078` 不变。
- 直接父 WinFish `3a9ba0d8b6bc5fac44f2af76f36db82f35177380`，PopLib `9cb3ecfb440eb360118f0164a6ea50d335d56b77`。
- 保持显式软件参考后端 `?renderer=native-software&software-format=xrgb8888&decode=native&font=native`，默认renderer、模型、输入、随机数、存档与Graphics命令不改。RGB565/RGB555仍支持。
- 本轮实际修改 PopLib 的 `native-surface-blt.ts`、`native-surface-stretch.ts`、`native-software-blt.ts`、`native-software-stretch.ts`、`native-software-renderer.ts`。WinFish新增可复现QA及报告，更新PopLib gitlink。未发布新正式版本。

## 2. 原版原始像素缓存生命周期

`NativeSurfaceBltSource` 已有实际原版 CommitBits / NativeAlpha / RLAlpha / RLAdditive / DeleteNativeData / DeleteSWBuffers 对照，本轮推进到 raw MemoryImage 软件分支的 PurgeBits/GetBits/ReInit/SetBits。保留原版32位unsigned mask、乘除法、shift及alpha。PurgeBits生成/保留native数据，释放raw数据，记录persistent purgeRequested。GetBits从native缓存恢复真实有损RGBA，**不触发BitsChanged**；已存在的native/run缓存继续保留。DeleteNativeData在丢弃格式相关缓存之前先恢复必要raw，保留RLAlpha；DeleteSWBuffers同时清除RLAlpha。replacePixels延迟CommitBits，保留forced flag和purge请求，直到reinit重新purge。原版无D3D raw分支；显式格式转换必须先按旧记录格式恢复并deleteNativeData，然后切换，拒绝将旧格式native word直接当新格式解释。

新增getPixels返回独立副本（可能恢复raw）；lifecycleState与cacheBytes提供状态/已驻留typed arrays字节数；原cacheState接口保持不变。constructor第三参数'copy'默认保留独立快照，内部新分配的图块和临时图可明确'take'转移所有权，调用方不能继续就地修改已转移数组。

原版 ResourceManager 的nobits/自动PurgeBits、indexed palette mWantPal、ReInit的重新palletize、DDImage物理surface生成、锁定/丢失、D3D恢复仍未接入；本轮不改变原素材像素生命周期的默认选择。原版PurgeBits会有损恢复，**不能用于Web常规缓存驱逐**。

### 真实C++生命周期对照

新增native-software-cache-oracle.py/fixture.cpp/web.mjs。固定16份原版源码raw及LF SHA-256。提取实际MemoryImage::PurgeBits/GetBits/ReInit/SetBits/CommitBits/BitsChanged/DeleteNativeData/DeleteSWBuffers/GetNativeAlphaData/GetRLAlphaData/GetRLAdditiveData，原样相关.inc，Win32-width类型，原版非3D raw CPU数据。Palletize与D3D RecoverBits端点断言不可达。真实source状态及所有已存在缓冲区记录；Web诊断读取不主动创建缺失buffer。

GCC/Clang分别运行855个11步序列、9,405个状态检查点、3,378,930个完整buffer元素全部匹配，含alpha flags、dirty、raw存在、native存在、run数据与purge标记。覆盖3种格式、6类源颜色/alpha、1×1/7×5/300×2、5类forced状态、不同恢复/删除顺序、格式切换和新像素替换，并追加45个显式2×1像素例。原始native JSONL跨编译器逐字节一致SHA256 `dc3179492ba8400ebee0849c3046d99acab16ed1c656617235f90603899796bd`。C++17、-ffp-contract=off、-fwrapv、UBSan undefined,float-cast-overflow，无有效输入诊断。未运行ASan。首次810组全过，后续扩展855组，不删除已有用例。

## 3. 无损软件渲染缓存与内核提速

- 整数blit把prepare、格式选择和tint计算移出逐像素循环。按实际已准备的alpha/additive run跳过透明/黑色跨度，普通不镜像不透明路径使用typed-array行/跨度复制（16位目标仍按word截断）；其余保持原位宽算式。
- nativeSurfaceAlphaWords展开固定RGB计算，alpha flags扫描在两个布尔值均已确定时停止。真实原版cache diagnostics继续生成并保留。
- `nativeSurfaceStretchPlan`保留全源图坐标上的原版clip及16.16采样；`nativeSurfaceStretchPrepared`用已缓存矩形native word读取，不对裁剪后的cel重新计算采样步进。显式检查尺寸、采样范围、目标pitch与buffer alias。
- NativeSoftwareSurface以弱Image身份和当前source对象身份识别资源。缓存普通/镜像/快速缩放的矩形源片段，不为单个鱼sprite cel建立整张大型图集的native cache；仍使用**整个atlas的已扫描alpha flags**决定原版路径，不能仅按局部cel判断。源坐标采样范围必要时扩大缓存矩形，始终保持原固定点坐标。
- 慢速DDImage缩放的零初始化临时MemoryImage按精确有效FRect及输出宽高缓存。原版SlowStretchBlt不使用tint/mode，故临时图可以跨相同有效几何的整数平移、tint和mode复用；最后Blt仍使用实际参数与当前目标。不同裁剪后的FRect不共享。
- 默认64MiB派生缓存及2048项上限，LRU逐操作核算实际raw crop/native/alpha run/additive run typed array字节数，含缩放临时图。maxBytes/maxEntries可配置，零预算可禁用驻留。budget只限制保留的派生缓存，不包括原始Image.source、JS对象、浏览器GC延迟、packed framebuffer、一次操作的临时内存。超大项可执行但不保留。缓存不强持有整张Image对象，只保留有界派生数据。
- releaseImage清理该Image全部派生项；source对象更换自动失效；replaceImagePixels显式复制新像素、同步失效；clearCaches清空派生缓存；destroy调用clearCaches。原始source仍需遵守不可就地修改约定，未引入全局ResourceManager引用计数或强制提前Dispose。原始图集的所有权和设备生命周期需另验。
- 浏览器复用同一ImageData与呈现缓冲区，不再每帧分配RGBA副本；render只清除实际packed目标，present覆盖所有RGBA像素。真实Canvas2D读回已验证。

## 4. 性能实验（本轮缓存版本，随后还有独立sentinel修正）

保留直接父编译产物。使用上轮归档实际Board命令和合成资源，逐个独立Node进程串行测量，父/候选每帧完整packed与RGBA字节均与归档相同。首帧冷启动另记，warm中位数来自固定重复帧，3种smoke格式各25次warm，两个终局画面各8次warm；资源生成及哈希比较不计入计时。该测量在sentinel边界修正前进行，最终构建的历史输出另有专项/重放验证。非整局实时性能指标。

| 场景 | 父候选warm中位数ms | 缓存候选warm中位数ms | 倍率 | 试验结束保留派生MiB |
|---|---:|---:|---:|---:|
| board-xrgb8888 | 24.847 | 7.763 | 3.20 | 4.532 |
| board-rgb565 | 29.530 | 12.125 | 2.44 | 4.532 |
| board-rgb555 | 26.870 | 11.591 | 2.32 | 4.532 |
| replay43 | 955.420 | 27.730 | 34.45 | 63.441 |
| replay44 | 4279.563 | 184.806 | 23.16 | 63.629 |

不同场景速度差距较大。大量小图块的终局在父候选中反复转换大型atlas，本轮改为局部准备，因而收益更大；实际整个关卡中动态缩放与大量不同cel会增加cache miss。未声称稳定实时FPS或所有场景达到相同比率。

## 5. 全帧测试暴露的真实慢速缩放边界

父候选及初始优化候选均在实际4-3历史短trace第38 Draw、tick114失败。诊断定位 `IMAGE_SHADOW` 80×24、源Rect[0,0,80,24]、dest[143,399,154,46]、color[110,83,72,252]、normal slow stretch。末端 `(154-1)*((80-1)/(154-1))` 为79.00000000000001；原版257权重导致最后一个横向邻居仍有1权重。最后源行读取N处的`MEMORYCHECK_ID=0x4beefade`，原版GetBits分配了N+1 word。此前Web慢速路径只允许N-1，故拒绝原版有效raw sentinel读。

本轮只增加精确N处的RGBA[238,250,222,75]读取，仍拒绝非零权重越过N；不使用clamp或伪造任意padding。raw CPU投影不声称原版indexed indices尾部存在该word。零权重及未使用far border读取仍不复制历史未定义访问。真实源验证新增edge fixture，直接执行MemoryImage::SlowStretchBlt临时图及DDImage::StretchBlt复合过程，实际shadow像素和2种alpha变体、3种format、2种mode、2种tint、2种clip选择共72组。两种受控padding值输出完全一致，GCC/Clang各72/72，1,086,048个完整目标/临时像素word对照。原版源文件19份已锁定，真实native输出SHA256 `e42fc06b241127a6087231c213f3f8d22c68e2e9fc3f75c3f47fba9199f5365a`。原始失败、诊断命令及修正后数据完整保留。UBSan通过有效受控输入，未声称消除原版无用远端读取的UB。

## 6. 实际软件全帧与历史像素抽样

完全沿用原始物理输入/Update/Draw trace，合成资源及实际两层NativeLayeredImageFont。两条短历史失败轨迹：4-3与4-4各436次Update、145次原定Draw；每场全部145帧执行真实软件像素，另加一次终局画面，共146帧。各14,216条实际软件命令、8,810条字体命令。分别以64MiB缓存和零驻留缓存完整独立运行，全部292/292 packed/RGBA frame hash一致，最终完整已比较状态字段和原定输入/Update/Draw计数与父trace相同，均仍失败。短trace原来没有600步完整存档checkpoint，不虚构新增checkpoints。父4-3第38帧失败前的37帧逐一与最终候选匹配。零缓存运行没有借用缓存开启的结果。

两条历史胜利trace也已重放，选中帧及其原始Draw调度与父一致：
| trace | format | Update | Draw | 实际像素抽样（含额外终局） | 旧像素哈希 | 完整存档 |
|---|---|---:|---:|---:|---:|---:|
| rtl-above-4-3-breeder-17.json.gz | xrgb8888 | 39,230 | 13,076 | 31 | 31/31 | 65/65 |
| ltr-above-4-4-ground-17.json.gz | rgb565 | 28,422 | 9,474 | 29 | 29/29 | 47/47 |

60/60历史软件抽样帧完整packed/RGBA哈希一致、112/112完整存档一致，两场均获胜。全部原定游戏Draw调用继续发生，但仅上述60帧执行软件像素。
另尝试4-4胜利长trace全帧模式，在本轮初始缓存版本完成至少1800次实际软件Draw（最后已持久记录的进度）后，因本轮时间范围主动终止，退出-15，未完成全关卡；不能将该尝试算作成功全帧回归，原日志保留。完整胜利关卡每一帧的软件光栅验收仍待完成。新预算约束派生缓存而非所有原始合成atlas；实际原始资源及进程峰值保留日志，未宣称整局总内存仅64MiB。

## 7. 真实Chromium及回归

三种format通过实际NativeSoftwareReferenceRenderer与createBrowserImageLoader重放上轮捕获的完整640×480 Board末帧。缓存实际hit、budget不超、CPU packed+RGBA、Canvas2D getImageData及重复Draw完全一致。释放所有图像后派生缓存bytes/entries均为0。总3,686,400字节RGBA与2,457,600字节packed逐字节匹配旧Node归档。Chromium执行真实生产ES modules，但不是商业资源或实际原版完整游戏运行。

- 重新使用最终Web运行14,833组上轮真实整数Blt/生命周期/分派记录、864组连续绘制记录，全部匹配；本轮不把这些算作新增native编译。新增14项测试全部通过；首次新增恢复像素fixture期望2个分量计算错误，修正至实际native例已验证的[248,116,40]，初始日志保留。
- 两仓库最终npm run build通过。WinFish 872×3 locale keys。PopLib全26个文件259/259，WinFish原39个文件462/465，原3项历史失败断言不改：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration
- 32场历史固定记录renderer回归32/32、1579/1579完整存档、32/32旧绘制摘要与采样统计一致，21胜11败。实际957,882 Update、319,284 Draw、36,374,434命令。此矩阵运行在sentinel扩展之前的本轮缓存版本；最终扩展只改变实际软件stretch采样，不改变记录renderer、Graphics或模型。最终另完成上述两场全帧与两场完整胜利抽样，不把32场命令轨迹称为全帧像素。
- 原版完整Board连续运行=0，商业素材缺失、真实PixiJS/WebGL、物理DirectDraw/D3D未验收，8个nearest及32个noncardinal Mesa差异未关闭。无纹理SWTri、完整Graphics矩阵/三角形、原版DDImage设备surface生命周期仍待迁移。正式稳定版v0.25.43，不需本机测试。

## 8. 复现

恢复两个bundle为同级winfish-web/poplib-web，WinFish依赖解析到当前PopLib；分别npm run build。
- `python -S tools/qa/native-software-cache-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python -S tools/qa/native-software-edge-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `node tools/qa/native-software-cache-benchmark.mjs <compiled-poplib-dist> <archived-frame-prefix> <report.json> 25`（父dist由父提交独立build；终局使用8）。
- `node tools/qa/native-software-all-frame-replay.mjs <trace.gz> <prefix> xrgb8888 <absolute-poplib-dist> all`；末尾再加`0`禁用驻留；sample模式复现原历史抽样，RGB565关卡按实际format。
- `python tools/qa/native-software-cache-browser.py --winfish <Web> --poplib <PopLib> --input <prefix>.input.json --expected <prefix> --out <dir>`。
- PopLib `node --test tests/*.test.mjs`；WinFish选择见test-selection.json；固定记录回归 `node tools/qa/native-sampling-replay.mjs <batch-3> <report.json> <父replay-final.json>`。
