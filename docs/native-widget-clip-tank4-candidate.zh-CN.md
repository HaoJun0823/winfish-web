# Tank 4 原版 Widget 裁剪及资源图集要求候选

## 基线与范围

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，未修改。
- 直接父候选 Crown-Order：`66292fda1770891744a72900e53f8d0b0fe81f42`。
- PopLib：`a80993af543fc6290b848037eb52b3821a8a5ad0`，未修改。
- 沿用 `native-mt-tank4-crown-order-experiment`。本轮只改变该实验模式的绘制路径，不引入新的 RNG 模式、存档字段或模型更新事件。上一轮归档仍可独立恢复；旧 Crown-Order 快照加载本候选时采用修正后的绘制。
- 原版完整 Board 连续运行仍为 0；没有完整 Pixi/浏览器/GPU 或真实素材像素验收。无需用户本机测试，不发布正式版。

## 生产修改与来源

WidgetContainer 构造函数默认 mClip=true；DrawAll 依照 CLIP flags 和 mClip 裁剪自身矩形。此前扁平化的 Board 绘制遗漏部分原版物体的自身 clip。

- DeadFish 构造宽高 80（Ultra 160）；Draw 在剩余计时<90时附加 (90-timer)/2 的 Y 偏移。使用原始整数 Widget 矩形，而非向下偏移后的图像矩形裁剪。
- DeadAlien 构造 160×160；正常及五次加法闪光共享此 clip。
- Warp 构造 100×220；WARPHOLE 从 x+20 绘制、WARPGLOW 从 x 绘制，两个请求均受同一 Widget 边界约束。保持初始负 cel 不绘制。
- Shot 构造按类型 80×80、50×30、60×60 或 40×40；使用 nativeShotSize 既有源映射，作用于每个请求；同一激光的三层绘制共享 clip。保留当前 cel/颜色/混合/帧逻辑。
- BilaterusBone 构造 80×80；DrawBoneHelper 在 clipped Widget 内以负偏移绘制整个 BILATERUS 图像，而非使用 XML cel 元数据。新模式使用等效 80×80 原始源矩形及 Widget clip。闪光保持同一源矩形；源码 helper 不使用 mirror 参数。此等效转换要求图集能覆盖完整目标源矩形。
- 保留活鱼、Breeder、Food、Coin、Missle、Alien 等明确 mClip=false 的绘制，不对所有实体增加自身裁剪；普通活鱼增长动画仍可超出自身边界。
- 使用 Graphics PushState/PopState 隔离 clip，避免影响后续对象；保持已有动态绘制顺序、目标时钟和物理命中。

## 实际 C++ 裁剪对照

| 编译器 | 匹配 | 实际可见 blit 记录 |
|---|---:|---:|
| GCC | 11375/11375 | 6984 |
| Clang | 11375/11375 | 6984 |

固定 16 份源文件 raw / normalized LF SHA-256。参考端提取真实 WidgetContainer::DrawAll、Graphics::Translate/ClipRect/DrawImage/DrawImageMirror/DrawImageCel、TRect::Intersection 和五类对象 Draw，及 Shot::SetRespectiveColor、BilaterusBone::DrawBone/DrawBoneHelper。使用受控叶状态、构造尺寸投影、普通绘制 flags、合成图像和 inert song callback；不是完整 C++ 对象生命周期。底层 Target 仅记录 native Blt/BltMirror 请求；不进行实际像素渲染。原版未缩放整数路径的裁剪、镜像源偏移直接执行原函数。未涉及任意缩放、软件/加速后端实际采样及无效的商业图集。

Web 端使用实际 Tank1Model/Board/WidgetManager/Graphics，源图集由同一套合成几何创建；比较实际 draw command 与 clip 的可见交集。对照范围覆盖画布内外位置、透明度、镜像、计时、激光等级、不同特效类型、传送门 cel、骨骼角度及闪光。合成部分故意设置比 Widget 大的 cel 或 BILATERUS 1×1 元数据以隔离裁剪和原始源矩形效果。11,375 行含零 blit 场景及部分受控边界组合，不代表 11,375 个完整原版游戏状态。初始 GCC fixture 的 TRect 模板别名声明不完整，保留失败日志，修复别名后两种编译器全部匹配。最终 TypeScript 重编后，两个 oracle 的 Web 原始输出均逐字节复核一致。

## 特殊绘制及延迟覆盖层审计

Board::DrawOverlay0 包含 bubbulator、alien attractor、隐藏名字等条件；DrawOverlay1 先绘制气泡，后续额外分支由 IsScreenSaver 守卫。此前映射的普通冒险模式并不启用这些 VT/屏保设备和隐藏鱼名字分支。BoardOverlay 是单独的 Widget，不能混同 WidgetManager 的 DeferOverlay 队列。原版源码 .cpp 对 DeferOverlay 的出现位置仅有 WidgetManager.cpp 定义、Widget.cpp 定义及其转发，无 WinFish 游戏层调用。故不为本轮普通 Tank 4 凭空引入通用延迟队列或 VT 隐身字段；保留源码审计 JSON。其它模式仍待单独迁移。

## 资源图集可寻址性

`tools/qa/native-widget-atlas-audit.mjs` 提供 19 项源码矩形/动画单元最低要求，区分固定源矩形、线性 cel 总数和按行列取样。记录实际宽高、行列、cel 尺寸、是否超出 Widget clip、缺失或不足；不把 cel 大于 Widget 自动视为错误，因为原版允许裁剪。

- BILATERUS 至少 800×640，SMALLDIE 至少 800×400，HUNGRYBREEDER 至少 800×720，ULTRA 至少 1600×640，MISSILE 至少 1280×80。
- WARPHOLE/WARPGLOW 各至少 18 个 cel；其它特效根据实际存活时可达的帧和行号检查。
- 接入现有 `tools/check-game-resources.mjs` 的已加载资源阶段；环境变量 `WINFISH_NATIVE_WIDGET_ATLAS_AUDIT` 可指定 JSON 输出，缺失/不足记入 QA 错误。不改变默认游戏资源加载行为。
- 实际恢复的 WinFish-master 归档无 properties/resources.xml，仅有两个 ImageLib 测试 PNG；其他已知素材未随当前附件恢复。实际商业资源可用性报告为 missing-resources，0/19 已取得，19 项缺失。未伪造真实尺寸。合成资源测试验证通过/不足/缺失分支，不作为真实图集验收。
- 父稳定版历史 resource audit 不是本轮重新执行的素材验证；其摘要也不能替代当前图像文件。
- 可选真实资源流程仍需合法原版资源包。当前不要求用户本机执行；只有后续确需真实资源时才需要补传。

## 32场固定关卡回归

直接父候选 Crown-Order 的 batch-3 固定物理输入及 Update/Draw 序列，未重新运行玩家决策或修改游戏配置。

| 指标 | 结果 |
|---|---:|
| 完整场景 | 32 |
| 通关 | 21 |
| UpdateFrame | 957,882 |
| DrawFrame | 319,284 |
| 输入事件 | 522,539 |
| 父完整状态哈希 | 1,579/1,579 |
| 旧绘制请求 | 36,374,706 |
| 新绘制请求 | 36,374,434 |
| 绘制摘要变化 | 32/32 |

32/32 游戏轨迹一致，且直接父候选完整状态哈希不需要删除任何新增字段或变更 RNG 模式。历史投影报告比较继承原有字段排除范围，独立的直接父完整状态哈希比较未移除任何字段；报告比较只允许绘制摘要与绘制检查点改变。全部 1579 个新完整快照哈希均归档。少 272 条图形请求，与空 clip/画布边缘请求抑制相符；尚非逐帧真实像素验收。只重新执行 batch-3；未把之前其他64场不同 Draw 频率组合计入本轮。

## 回归与发布限制

- 新增实际集成/QA 测试 10/10。
- 模型/UI 所选回归 462/465；PopLib 51/51。
- 便携生产 TypeScript 子集编译 0 错误。
- 保留历史三项 Breeder 原断言失败，无新增失败：Actual meal performs growth, hunger fade, sound and removal；Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale；Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration。
- 尚未验收全对象物理 Widget 树、任意 ZOrder、真实商业素材、GPU 采样和实际浏览器帧。PopLib Pixi 的逐绘制 sampling 仍未实现。当前既不把合成几何结果当作真实像素，也不合并稳定版。

## 复现

先运行 `python tools/qa/native-capture-portable-build.py --winfish <Web> --poplib <PopLib>`。
源码对照：`python tools/qa/native-widget-clip-oracle.py --native-source <WinFish-master/source> --out <新目录> --compiler g++`（另用 clang++）。
固定重放：`node tools/qa/native-clip-replay.mjs <归档batch-3> <报告.json> <父replay-final.json>`。
专项：`node --test tests/native-widget-clip-tank4.test.mjs`。
可选真实资源审计：原有 `tools/check_game_resources.py <合法游戏资源zip>` 运行环境设置 `WINFISH_NATIVE_WIDGET_ATLAS_AUDIT=<报告路径>`；需要原有全量资源 QA 所需依赖。此处仅记录复现方式，不要求用户本机测试。
