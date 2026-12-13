# Tank 4 实际绘制调度与完整事件重放实验

## 结论及范围

基于 Held-Draw 候选 `4649fa3fe662d5acbb9da2a03b7f5181934dfd9c`。
稳定版仍为 v0.25.43 / `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，
PopLib 为 `b4ee4dea77b01dfb9c75929f0f3f2f16bf823203`。

本轮是实际绘制模式的整局验收和重放工具扩展，不修改生产游戏机制、稳定分支或 PopLib。
生产实验模式仍为 `native-mt-tank4-held-draw-experiment`，使用上一轮已经接入的实际 Draw 副作用。
普通 Adventure 4-3/4-4 及上一轮指定宠物、种子和玩家策略。
原版 Windows 完整连续 Board 执行次数依然为 0。本轮不是实际浏览器/Pixi 渲染或原版素材像素验收，不要求用户本机测试。

## 1. 原版 Update / Draw / SpawnAlien 联合对照

扩展 `tools/qa/native-invasion-oracle.py --scheduled-draw`。
保留原有 15 份参考源码 SHA-256 固定和真实提取的 Board 入侵阶段、Draw 预警尾部、
SpawnAlien 及各相关构造函数、Bilaterus ChangeHead 辅助、Shadow、Warp 和 PlaySample。
原有默认入口仍保留，GCC `--warp-queue` 352 场 / 41568 行复核全部匹配。

新场景对同一个输入组合运行四种明确调度：
- schedule 0：每个交付基础 tick 后 Draw，暂停时也可 Draw；
- schedule 1：每三个基础 tick 后一次 Draw；
- schedule 2：每次更新后 Draw，受控暂停 tick 再额外两次 Draw；
- schedule 3：完全不 Draw。

测试起始 timer 276/225/2/1，覆盖两个关卡、对应单/双敌人、Blip 开关、
前三个阶段由 Alien/Bilaterus/Missle 阻挡，以及固定暂停组合。
活动时钟只在未暂停时推进，基础 Widget 时钟每次推进。
每种编译器 512 场、75264/75264 状态行、3872 次实际参考随机调用、
672 个敌人创建及 672 个传送门创建、880 个音效请求，GCC / Clang 全部匹配。
Web 使用实际模型的入侵阶段、创建工厂和真实 Board.DrawFrame（合成资源）。
其它模型阶段、敌人运动、完整原版 UI 和 OS 服务在隔离范围之外。
初次对照差异是隔离 fixture 初始消息计时器（参考为 0、完整模型为 185）；
统一受控初值后两编译器全部通过，未更改生产消息逻辑。
最终 Web adapter 重跑输出字节级复核相同。

实际案例 64/67：同 seed=4266604820、globalSeed=962892234、4-3 Gus、Blip、timer=276。
两种调度均在交付第276个 tick 生成 Gus。
逐次 Draw 出生 (298,280)，传送门 (328,240)；
不 Draw 出生 (298,290)，传送门 (328,250)。
构造的其它被核对字段及随机调用一致。这是原版绘制副作用，不应为了人为统一帧率而删除。
本轮整局三种常规调度并未跨越完整预警窗口，因此不能把无 Draw 压力案例的差异当成常规整局回归。

## 2. 实际帧推进及记录协议

沿用实际 `AppBase.BindInput`、WidgetManager、Board、ClassicGame.UpdateFrame 和 DrawFrame。
新增 schema 2 固定事件记录，保留 schema 1 的兼容入口：
- `["d"|"m"|"u"|"c", x,y,buttons]` 为实际合成指针事件；
- `["t",count]` 为交付 count 次 UpdateFrame（可合并连续更新）；
- `["r"]` 为一次实际 DrawFrame。
重放不再根据策略或绘制频率重新计算动作，严格执行记录指令，未知 opcode、非法计数和非法按钮失败。

实际 `AppBase.Step` 专项包括 0/14/28/56/84ms、累积器、暂停基础时钟、
重复重绘的 SONAR 冷却、保存恢复时 transient host 绑定。
QA 命令摘要记录实际 Graphics image/rect/line 命令及合成 Font.DrawString 文本请求，
按命令次序写 Float64 小端字段（位置、来源矩形、目标矩形、裁剪、颜色、混合、翻转、旋转等），
将字典资源名称和文本本身纳入 SHA-256，保留帧界线及每600 Draw 的流式摘要。
合成图像帧格及字宽是测试资源，部分图像为占位尺寸；没有宣称真实字形、图集、纹理或像素正确。
本轮 7 项新增测试全部通过。首轮固定事件测试误用了不受当前实验支持的宠物 id15，
修正测试输入为上一轮的 Amp id16 后通过，未修改生产模式范围。
原 schema1 两场短/长样本重放通过。

## 3. 完整关卡矩阵

保持上一轮长按玩家的决策、宠物、种子、最大32活动 tick 长按、武器上限12及菜单暂停恢复安排。
采用同一生产 Held-Draw 实验模式，正常初始资源，不注入钱、敌人、鱼或升级。
实际宿主中的正常 Board 与 ShopButton、菜单事件处理路径；合成 canvas 事件与 renderer，
终局事件收集而非真正启动下一关画面，未触发完整客户端初始化。
本轮三种调度各32场，共96场（32个原场景的重复调度比较，并非96个独立随机种子）：
每次更新后 Draw；每三次更新后 Draw（尾部不足三次不补 Draw）；
每次更新后 Draw 且暂停未获胜时再两次 Draw（包括终局暂停）。

| 求值/投食 | 逐次绘制 | 合并绘制 | 暂停重绘 |
|---|---:|---:|---:|
| RTL legacy | 0/8 | 0/8 | 0/8 |
| RTL above | 8/8 | 8/8 | 8/8 |
| LTR legacy | 5/8 | 5/8 | 5/8 |
| LTR above | 8/8 | 8/8 | 8/8 |
| 合计 | 21/32 | 21/32 | 21/32 |

| 指标 | 每次更新 | 三次更新 | 暂停重绘 |
|---|---:|---:|---:|
| UpdateFrame | 957882 | 957882 | 957882 |
| DrawFrame | 957882 | 319284 | 958320 |
| 指针事件 | 522539 | 522539 | 522539 |
| 图像/矩形/线条命令 + 文本请求 | 107442793 | 35817123 | 107608397 |
| Draw 阶段 SONAR 请求 | 283 | 81 | 283 |
| 所有 SONAR 请求 | 315 | 113 | 315 |
| 暂停 Draw | 240 | 90 | 678 |
| 无 Update 的额外 Draw | 0 | 0 | 438 |
| 主入侵 Y 修改 | 282 | 282 | 282 |
| 副入侵 Y 修改 | 50 | 50 | 50 |
| 被动头部朝向修改 | 53 | 53 | 53 |

总计 2873646 次 Update、2235486 次 Draw、1567617 个指针事件、250868313 条图形命令/文本请求。
图形/文本数量是实际 Web 命令路径生成数量，不是 GPU draw call 数。
各调度都与旧32场逐项比较：去除 Draw 并规范合并 Update 后，指令序列32/32完全相同；
逐次随机调用摘要32/32相同，已映射终局字段32/32相同，原矩阵非 traceHash 字段32/32相同，
排除音效统计的动作计数32/32相同。每种调度重复投食14239、重复激光857、重复命中436。
不宣称完整存档状态在不同绘制调度间相等：音效冷却、Draw 独立状态、RNG 模式标签可能不同。
合并更新跨过 timer225，SONAR 请求减少202，是源码规则的结果，不进行补发。

## 4. 固定重放验收

三种调度各32场，共96/96完整独立重放通过。重放不是重新执行玩家决策，
而是严格执行记录 schema2 的指针、Update、Draw 指令。
共6209677条记录指令、2873646次Update、2235486次Draw、
4737个游戏状态检查点及3677个绘制命令摘要检查点。
完整记录报告深度比较一致（包含逐次 RNG 调用流摘要、游戏事件流摘要、
全部绘制命令流 SHA-256、计数、终局投影和定期存档检查点）。
重放先执行各完整场，随后为充分使用四个CPU核心，将尚未完成的58场分片，
保留此前已通过完整报告比较的38场，不把中断的单场计为成功。
四个分片均正常退出；按唯一场景/调度合并96个成功结果，
由 `native-render-replay-gate.py` 对应所有记录、矩阵、重放报告、调度间隔及指令计数，
最终状态 `matched-web-render-replay`。所有记录和分片成功报告均归档。

这里的“完全一致”仅指每场和自身同一事件流及同一绘制调度的重放对照；
没有证明不同调度完整内部状态逐 tick 相等，也不是原版连续 Board 完整重放。

## 5. 回归、边界及后续

便携生产 TypeScript 子集编译0错误，模型/UI所选回归411/414，PopLib所选回归48/48。
原来的三条失败断言完整保留，没有新增失败：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

本轮未修改生产代码或 PopLib，无需新实验模式，也未发布 v0.25.44。
真实客户端资源缺失、Windows 原版 Board 连续执行尚未完成，都是当前范围限制。
实际浏览器 rAF 时间抖动、GPU/字形/纹理、原版全对象绘制次序仍需专项验证。
下一轮从原版 Board::Draw、SortGameObjects 及实际对象的 Draw 函数出发，
重点核对真实资源图集几何、UI/对象层次、混合模式和动画帧裁剪。
现有 v0.25.43 资源审计只保存部分结果，没有提供完整原版资源包或全部图集元数据；
不能据此宣称合成测试资源已经等价。

## 6. 复现

恢复 Git bundles 后，执行便携生产子集构建：
`python -S tools/qa/native-capture-portable-build.py --winfish <winfish> --poplib <poplib>`

原版联合 oracle：
`python -S tools/qa/native-invasion-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++ --scheduled-draw`
另用 clang++ 复核。

整局矩阵：
`node tools/qa/native-render-level-matrix.mjs <evidence/every-update> every-update`
其它调度分别使用 `batch-3` 与 `pause-repeat`。

各调度固定事件重放：
`node tools/qa/native-held-level-replay.mjs <evidence/every-update> <evidence/every-update-replay.json>`
其余两种同理。重放也接受旧 schema1。

`python -S tools/qa/native-render-schedule-compare.py --previous <previous-held-matrix> --current <evidence> --out <evidence/schedule-comparison.json>`

`python -S tools/qa/native-render-replay-gate.py <evidence>`

专项：`node --test tests/native-render-replay-tank4.test.mjs`
