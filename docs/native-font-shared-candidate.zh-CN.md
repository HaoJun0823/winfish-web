# 原版字体图集共享、FontData 所有权与派生图集释放候选

## 1. 基线与范围

正式稳定 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`、PopLib `7caea613bad54483b212e101df6923251771d078` 保持不变。直接父 WinFish `018ee387dc395743906bf4664a4ae498e1de2dc0`、PopLib `3edaa3f676cb6612082aa77164a107148158084c` 从当前实际 bundle 恢复且两个仓库 fsck 通过。原版参考源码从当前可读取 WinFish-master ZIP 恢复。本轮继续实验分支，不推送、不发布。

保留已有显式选项：
`?renderer=native-software&software-format=xrgb8888&decode=native&font=native&software-resources=indexed-ddimage&shared-images=native`
该组合在原普通 ImageRes 共享基础上新增 NativeLayeredImageFont 描述文件的共享源图集与所有权。旧默认renderer及非shared字体加载保留原资源契约；本轮发现的ButtonWidget所有权修正适用于所有控件字体复制，明确只在永久销毁边界释放。RGB565/RGB555仍可选。

## 2. 原版字体所有权

实际原版 ImageFont.cpp：
- FontLayer持有SharedImageRef；拷贝FontLayer会增加原图集共享引用。LayerSetImage使用空variant的GetSharedImage；仅isNew时调用Palletize，随后覆盖当前layer引用。
- FontData有独立Ref/DeRef；ImageFont拷贝构造仅增加FontData引用。FontData最后一个引用释放时，其FontLayerList析构才释放各层图集。
- ActiveFontLayer未缩放时借用原图集；缩放时拥有独立MemoryImage，拷贝时调用SexyAppBase::CopyImage，析构时删除自有图集。SetPointSize/SetScale/AddTag/RemoveTag只是将mActiveListValid置false，下一次Prepare生成时clear旧活动列表。失效状态Duplicate不拷贝旧活动列表。

本轮在 PopLib `NativeFontDataOwner`、`NativeLayeredImageFont`、`loadNativeLayeredImageFont` 及 ImageLoader/ResourceManager实际路径中迁移上述范围。
- `ImageLoader.acquireSharedFontAtlas` 复用普通ImageRes的同一个SharedImageCache、规范化路径、空variant。首次才创建并尝试Palletize；缓存命中不修改rows/cols/动画/alpha mask及representation flags。独立FontData共享同一图集，但各自的每个layer lease独立计数。CreateLayerFrom复制lease，LayerSetImage替换时释放旧lease，解析失败释放已获取lease。
- `NativeFontDataOwner` 持有各层lease及FontData逻辑引用数，Duplicate只retain该owner。失效副本无owned atlas；有效缩放副本按原版CopyImage对应算术生成独立图集，而非重复缩放源图。
- 共享font通过读取当前源图像的CPU表示来缩放，而非冻结第一次解码的像素。NativeSoftwareReferenceRenderer读取普通raw或NativeDDImageResource的indexedReadPixels；索引展开是短时只读快照，保持索引存储；非索引真正执行GetBits恢复。每次Prepare每个源图仅读取一次。实际Game普通字体不必永久保留初始decode副本。
- Dispose幂等，清当前活动状态、释放该FontData ref；最后一个owner才释放各层lease。调用已释放font的Prepare/绘制/复制/参数修改拒绝。诊断`ownershipState`报告数据引用、layer lease数、活动列表有效状态及自有atlas数。zero-area图集仍不创建实际Web image，属于已知安全表示差异。

## 3. 派生图集延迟回收与安全边界

原版C++ Graphics在调用时实际绘制，Web Graphics记录命令，因此不能在SetScale或Prepare时销毁尚未render的atlas。新managed模式保留失效活动列表至下一次成功Prepare或Dispose。构建新活动列表成功后，将旧自有图集加入ImageLoader.retireFontAtlas队列；Prepare或Duplicate生成中途失败，回收部分新图集而不破坏旧有效源及owner引用。构造失败释放源lease及部分新图集。未采用FinalizationRegistry或不确定GC时机作为资源释放协议。

`ImageLoader.cleanRetiredFontAtlases` / `ResourceManager.CleanRetiredFontAtlases` 在记录命令排空后释放renderer资源。实际Classic示例native-software+shared-images=native的同步render wrapper完成draw及FramePresenter后调用私有atlas回收。每次DrawFrame新建Graphics，故下一帧不会重用这批已消耗命令。普通shared图像零引用清理仍是显式quiescent边界，不自动每tick sweep，防止旧Web借用Image引用悬空。
ResourceManager持有加载的managed字体，组删除/替换释放原字体，!ref副本共享FontData；外部调用者通过Duplicate保留所有权并负责Dispose。不同manager共享loader时，销毁一个manager不会销毁另一个manager持有的图集。Dispose清本manager自有字体、普通共享lease、待释放atlas和零ref共享表项。外部ReplaceFont参数保持原有借用契约，未迁移原版外部unshared指针所有权。

生成缩放atlas仍沿用既有CPU factory及原始软件像素算法（没有把独立MemoryImage虚构成真实DDImage硬件表面），复制读取当前保存的生成像素；未覆盖外部直接修改该生成图像source的行为。当前新oracle使用安全内侧glyph区域；索引源越界过滤仍需专项严格验证（原版索引数组没有raw sentinel；历史scaled helper的raw sentinel和旧padding范围不等于一般索引边界保证）。尚未迁移legacy external font路径、全部系统字体及Unicode fallback纹理所有权、商业图集或非shared字体所有权。此轮不改变普通背景mask替换路径或新增完整设备丢失机制。

## 4. 真实原版 C++ 联合对照

新增 native-font-shared-oracle.py/fixture.cpp/web.mjs。固定27份原版源码/头文件/.inc，基于此前真实字体缩放、软件Blit和CopyImage fixture，改用实际原版SharedImage.h、SharedImage.cpp、SexyAppBase::GetSharedImage/CleanSharedImages、真实FontData/FontLayer构造/析构及描述文件命令解析、ImageFont copy/Prepare、ActiveFontLayer构造/复制/析构、原版软件缩放、Quantize8Bit及MemoryImage/DDImage offscreen CopyImage代码。
- 两份描述文件含CreateLayerFrom、图集替换、大小写alias、point range、tags；预先由普通共享引用获得原图，后续读取font不再Palletize。4个字体slot与独立外部共享引用，测试加载/复制/失效/准备/改变point/scale/tag/析构/清理/复活。
- 3类原始图集（少色、超过256色、binary alpha），3个scale、3个point、2种卸载顺序。GCC与Clang各54/54连续序列、1,458/1,458状态检查点、1,800个有效派生图集观测、402,426个完整像素word一致。比较加载次数、原版shared map、各refcount、有效状态、owned对象生存数量、构造/析构计数及全部有效缩放像素。
- Web在每个该oracle操作后排空派生回收队列，以对应C++立即析构时机；普通共享缓存只在对应CleanSharedImages操作执行。两套受控padding输出完全一致。C++使用原版代码中的32位ulong、C++17、UBSan undefined/float-cast-overflow；实际GetImage及GetBits allocation/expansion为受控CPU端点，旧fixture为原版缩放未用边界读添加padding，不宣称任意原版索引访问内存安全；没有ASan或物理driver。原版完整Board独立运行仍为0。
- 原版Native输出SHA256 `2e7e2e3e52a79a2924e7cb1a2242f94b43dc05074259983d50792731d957c06e`，两编译器输出逐字节相同。最终Web独立重跑adapter完全一致。上轮1059组indexed lifecycle、96组indexed draw、60组shared cache归档Web/C++对照记录亦由当前编译产物重新执行匹配（不是重新编译这些旧C++矩阵）。

## 5. 实际Chromium与失败回滚

真实Chromium加载实际TGA File、两个描述文件、XML ResourceManager、普通ImageRes和!ref字体、独立FontData及共享层、实际NativeSoftwareReferenceRenderer与Graphics。三种软件格式各一场。检查原图对象同一性、共享层refcount 5、FontData refs、独立scaled duplicate、失效保留图集、Prepare后旧命令仍然产生完全相同packed/Canvas2D像素、排空后旧图集释放、分组卸载后保留外部副本、最后lease释放、重新加载新图像、全部renderer和shared缓存释放。真实Canvas2D读回逐字节一致。非Pixi/WebGL；没有运行真实商业浏览器游戏。

修复控件前新增14项专项测试，含原图/clone/duplicate引用、图集替换、预先存在的ImageRes不被font重配、lazy invalidation、旧命令安全、源状态变化、失败回滚、描述文件失败、跨manager共享、!ref、外部替换、初次缩放失败，以及已有DDImage source的GetBits/SetVideoMemory/ReInit与两个字体共享的Web组合测试（后者不是本轮新增原版物理设备证据）。修复控件前PopLib全部31个文件325/325。

## 6. 完整游戏新共享字体profile轨迹

本轮新增 `native-font-shared-replay.mjs`。实际ClassicGame/Board/Tank1Model、历史物理输入和Draw，使用此前完全相同合成图集和字形像素/metrics。仅两张字形源图集改为NativeDDImageResource索引表示，并通过ImageLoader共享lease和NativeFontDataOwner被多个实际字体实例共享；其余游戏资源仍原有合成raw表示。该fixture直接构造与既有syntheticFont相同FontData（描述文件加载由独立原版oracle和Chromium验证），不把测试资源键称为实际商业manifest。两条短历史轨迹292/292全帧packed和RGBA与直接父一致，完整状态/输入/Update/Draw均一致；每场实际两张共享源图创建/释放2/2，最后cache为空。此前普通合成模式的FontData对象不跨ID共享，但所有字体的两层合成图集像素相同，因此可合法复用。

## 7. 历史回归及构建

两仓库最终npm run build通过，Classic入口node --check通过，WinFish 872×3语言key。WinFish原39文件462/465，保留原三项失败断言：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

控件修复前PopLib325/325；最终修复构建327/327，新增16项。旧独立软件Blt/CopyImage/缩放复制的4,776组归档真实原版输出，在当前Web构建重新执行全部一致。初次归档复查缺assets/font0.txt，随后从同一原证据包恢复实际描述文件并完整重跑，无算法变更。控件修复前32场完整固定历史输入recording renderer重放32/32，1579/1579完整存档，采样统计32/32，绘制摘要变化0，21胜11败；957,882 Update、319,284 Draw、522,539物理输入、36,374,434记录绘制命令。此矩阵不是32场全帧像素验收。

## 8. 胜利全帧发现的消费者引用泄漏及修复

首次实际全帧共享字体胜利运行（PopLib `8e0113511cb99b7baa2a124be6faf378fa00e436` 对应生产实现；在提交前编译，后续该提交只新增未影响产物的测试及报告）`ltr-above-4-4-ground-17.json.gz` 记录28,422 Update、9,474原定Draw及额外终局Draw，全部9,475帧真正软件光栅化。与已恢复的历史全帧 `WinFish-Web-Native-DDImage-Lifecycle-Tank4-evidence.zip/current/win44-final-parent.json` 对照，9,475/9,475 packed和RGBA SHA256逐帧一致，47/47完整存档及终局字段一致，成功通关；2,349,948条软件命令，其中964,342条字体命令。两个共享atlas替代原8个font×2层独立源图；最终每个持有9个lease（8 FontData及1 fixture根ref），索引保持，每个cacheBytes 43,008。没有测定独立整场性能提升。首次运行在写出完整帧报告后，finally内终局释放assert失败（created 2, released 0，exit1）。完整失败日志和数据保留；不计为最终全帧生命周期通过。

真正的消费者漏引用：ButtonWidget::SetFont调用Duplicate，原版ButtonWidget析构删除mFont，Web之前只有JS对象GC，没有显式释放owned FontData lease；UnicodeFallbackFont.Duplicate又间接复制base。原版WidgetContainer::RemoveAllWidgets(doDelete,recursive)删除和普通RemoveWidget分离。
- 新增通用Font.Dispose默认no-op；NativeLayeredImageFont override保持实际显式所有权。UnicodeFallbackFont默认包装借用base，仅Duplicate产生的wrapper拥有base并负责Dispose。ButtonWidget保存自己的复制引用，SetFont替换时释放旧copy，先成功创建新copy后释放（异常安全Web适配）。不释放外部直接赋给mFont的借用font。
- WidgetContainer.ReleaseOwnedFonts遍历自有子树；RemoveWidget/reparent不自动销毁。RemoveAllWidgets(doDelete=true)才释放对应owned fonts。AppBase.Shutdown释放仍挂在root的控件字体；ClassicGame.setScreen/closeModal、VT食物选择器永久退出时显式释放该子树。Classic browser dispose在ResourceManager.Dispose之前先释放现存控件副本，避免manager sweep后又出现zero-ref项。非shared renderer绘制算法不变，但控件永久销毁语义也得到修正。
- 新增两项测试：ButtonWidget复制/Unicode包装/替换/移除后重挂/永久销毁；AppBase.Shutdown嵌套owned font释放。真实Chromium三种格式在最终修复build重跑，额外覆盖ButtonWidget持有外部副本、替换以及父树释放后最后图集销毁，均通过。最终同一旧native font ownership Web adapter重新执行精确匹配。
- 最终修复构建`19d17bc975104283a8f4f94a86667448fce5257b`再次实际执行完整4-4胜利输入轨迹28,422 Update、9,474原定Draw，29个真实软件像素抽样和首次全帧结果逐帧一致，47/47完整存档，最终胜利，exit0，图集created=2/released=2，sharedEntries=0。两条短轨迹最终全部292像素帧精确一致、2/2资源释放，exit0。原全帧像素在控件修复前执行；最终构建未再次光栅化全部9475帧，不能宣称已完成最终全帧验收。

## 9. 复现与下一阶段

恢复两份bundle为同级winfish-web/poplib-web，WinFish依赖解析到该PopLib，分别npm run build。
- `python -S tools/qa/native-font-shared-oracle.py --source <SexyAppFramework> --out <dir> --compiler g++`，另clang++。
- `python tools/qa/native-font-shared-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --out <dir>`；实际Chromium。
- `node tools/qa/native-font-shared-replay.mjs <trace.gz> <prefix> rgb565 <absolute-poplib-dist> sample`；短轨迹all；胜利all首次结果对应消费者修复前构建，最后释放失败，最终构建仍需全帧重验。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json；固定记录回归用native-sampling-replay.mjs。

继续推进的重点：最终修复构建共享资源胜利轨迹全帧复核、普通背景mask派生资源与legacy/external font的所有权、完整设备丢失与恢复、索引变换边界。真实商业美术与资源清单、真实DirectDraw/COM设备和PixiJS/WebGL未验收，原版完整Board独立运行次数0；此前8个nearest tie和32个noncardinal Mesa光栅差异未重跑、未关闭。仍为实验候选，不发布v0.25.44，无需本机测试。

## 10. 最终修复版回归

消费者所有权修复后独立重跑全部32场固定记录轨迹，32/32、1,579/1,579完整存档、采样32/32，paintChanged=0；统计与修复前完全一致。21胜11败，957,882 Update，319,284 Draw，522,539输入，36,374,434记录命令。PopLib最终327/327，WinFish最终462/465（三项历史失败不改）。旧4776组真实软件Blt/CopyImage/font像素记录再次在最终修复构建匹配。消费者修复为实际原版源码审计、Web单测/真实浏览器与游戏实跑证据；没有单独编译新的C++ ButtonWidget oracle。首次全帧运行的终局释放失败与随后抽样修复成功分别记录，不合并证据。
