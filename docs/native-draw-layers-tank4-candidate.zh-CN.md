# Tank 4 原版普通对象绘制及层级候选

## 基线与范围

- 稳定版：v0.25.43，`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，本轮未修改。
- 上轮实验候选：`ea970187ff3909ca8855c9b67aeda0f3bb0ee4f8`。
- 本轮沿用 `native-mt-tank4-held-draw-experiment`，不增加存档字段，不切换默认生产模式。
- 原版参考源码来自已恢复的 WinFish-master 归档。原版完整 Board 连续运行次数仍为 0。
- 只验证普通冒险模式 Tank 4 中本轮覆盖的绘制请求及顺序。未进行真实浏览器、Pixi、原版纹理或像素级验收。

## 实现

1. `NativeTank4Draw.ts`：普通古比鱼、母鱼、食肉鱼、超级食肉鱼的源矩形、增长偏移、饥饿图集、镜像、颜色和提示绘制。微小正速度截断为 0 时使用上一方向。普通冒险模式不把累计进食次数当作虚拟鱼缸的每日进食次数。Blip 标记随对应鱼绘制。
2. Prego、Blip、Amp、Gash：对应原版普通绘制分支。Amp 发光使用原版充电及点击颜色、透明度与加法混合条件；仅有导弹而无敌人时，不误认为存在敌人。
3. Gus、Balrog、Psychosquid、Destructor、Ulysses：普通动画方向、特殊行、受击与治疗状态的绘制选择。
4. `Board.ts`：实验模式中，已排序商店按钮在普通前景对象之前绘制；未排序的新按钮继续在晚期子控件阶段绘制。复用此前保守的排序边界，不改动输入、模型更新和存档结构。
5. PopLib `widgets.ts`：Modal 遍历支持可选的内联子控件绘制回调。每个子控件只绘制一次，使用父控件自身绘制之前的 Graphics 副本，并遵守可见性、父子关系、裁剪与 modal 标志。旧模式保留默认遍历。
6. 对应导弹目标标记随鱼绘制，但当前仍以 Web 导弹 age 近似原版 `mCrosshairAnimationTimer`，尚未迁移该独立时钟。

## 原版源码对照

| 专项 | GCC | Clang | 每种编译器的记录量 |
|---|---:|---:|---:|
| 普通对象图像请求 | 12,861/12,861 | 12,861/12,861 | 24,468 |
| Board 绘制层级 | 576/576 | 576/576 | 8,784 |

普通绘制 oracle 固定10份源文件，提取真实 C++ 函数，记录有序的图集矩形、目标矩形、镜像、混合及 RGBA。为兼容 GCC/Clang，fixture 将 SetColorHelper 的非 const Color 引用改为 const 引用。使用合成图像和字体，不验证真实纹理、采样滤镜或像素。首次测试12,909个受控组合有16项差异，均为 Prego 出生计时达到或超过 interval 导致的无效图集帧。根据 DropCoin 在绘制前重置计时器的源码约束，最终排除48个不可达组合；保留首次报告以便审核。Gus hitFlash=10 的原版越界问题仍沿用 Web 安全的 frame 9 处理，并排除原版无效请求。十余种对象的全部隐藏、特殊色、命名、VT、僵尸及歌曲分支不属于本轮覆盖范围。

层级 oracle 固定18份源码，使用实际原版排序与 DrawAll 遍历函数，叶节点记录对象 ID；Web 则执行真实 Board/ShopButton/WidgetManager 绘制路径，从不同资源和坐标识别对象标记。它不是原版所有对象实际绘制函数的完整联合执行。覆盖已排序/新解锁/隐藏商店控件及普通鱼类、宠物、敌人、食物、金币、消息与气泡；不含任意动态 sibling 重排、隐身、dirty rectangle、deferred overlay 及最后金币类型重排。

## 固定重放

重新执行上轮 batch-3 全部32个固定输入/UpdateFrame/DrawFrame 流，不重新运行玩家决策。除绘制命令统计/哈希及绘制检查点外，完整报告 deepEqual 比较通过，包含随机数及事件摘要、状态检查点、最终状态、绘制副作用计数与动作统计。

- 32/32 游戏轨迹一致；21胜、11败。
- UpdateFrame 957,882，DrawFrame 319,284，输入事件 522,539。
- 状态检查点 1,579，绘制检查点 517。
- 原绘制请求35,817,123，本轮36,374,706；32/32 绘制摘要改变。
- 只重跑 batch-3 矩阵；上一轮其他64场不计入本轮。早期 Amp 判断调整前的试跑不计入最终结果。

## 测试与发布门槛

便携 TypeScript 编译通过。新增实际 Board 测试7/7，PopLib测试3/3。所选模型与UI测试418/421通过，PopLib测试51/51通过。保留历史3项未通过断言（Actual meal performs growth...；Adventure Breeder retains continuous food coordinates...；Adventure retains the compatible single-meal collision...），未放宽断言，未新增失败。未执行完整前端生产构建、实际浏览器及GPU测试。实验候选不合并稳定版，不要求本机测试。

仍需迁移原版独立目标标记动画计时、last coin type 排序、任意动态对象列表/延迟覆盖层等；真实资源图集与像素、完整原版 Board 对照仍未验收。恢复旧排序集合时仍使用此前 widgetUpdates>=2 的近似规则。

## 复现

在具备此前便携构建依赖及原版源码的环境中，运行 `tools/qa/native-ordinary-draw-oracle.py` 和 `tools/qa/native-board-layer-oracle.py`（参数见脚本）。用 `tools/qa/native-draw-layer-replay.mjs` 对上轮 batch-3 固定流重放。详细输入、实际输出、源文件哈希、报告、测试日志和回归记录随证据包提供。
