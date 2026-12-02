# WinFish Web v0.25.26 — Widget 更新顺序诊断与 Gekko 饥饿图像

## 基线和正式变更范围

WinFish `884f7e1d137addf6dae50e9ab28adee6dc7cdc05`（v0.25.25）；PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。本轮重新打开用户提供的参考 C++ 源码及资源 ZIP。框架、三语字典、WASM、商业资源分发边界与平台发行工作流不变。

## Widget 调度源码复查

`Board.cpp::SortGameObjects` 1894–2067 行依次将相关对象 BringToFront：Penta、Grubber、Food、Fish、Oscar、Larva、Gekko、Ultra、Breeder、SpecialFish，随后还存在特殊古比鱼二次移动、怪物及宠物排序。
`SexyAppFramework/WidgetManager.cpp::UpdateFrame` 474–487 行调用 UpdateAll；`WidgetContainer.cpp::UpdateAll` 479–517 行沿实际 mWidgets 列表迭代，并通过 mLastWMUpdateCount 避免同一 manager tick 重复更新。`RemoveWidget` 83–99 行及 `BringToFront` 240–256 行会维护正在更新的迭代器。因此，正常对象的排序不仅是绘制层级，也影响更新时序，但完整执行顺序还受 z-order、可见/模态标记、对象增删和重新排序影响。

现有 Web 模型采用独立阶段，普通鱼类（Guppy、Oscar、Penta、Grubber、Gekko、Breeder、Ultra）在 Food 之前更新。单独把 Food 提前到普通鱼之前的候选导致原有518项单测仅516项通过：Tank2-3 @3330、Tank4-3 @4767 失败。该候选没有同时恢复原版 Penta/Grubber、Larva、Ultra、宠物等阶段次序，也未实现动态列表迭代器。它不能代表完整原版调度。

对历史 v0.25.23 完整摄食候选实施同样 Food 前置：首餐诊断前201 tick仍未进食。第一份食物生成与延迟此前已核对一致。另核实 `Breeder.cpp::Init` 的初始水平速度为0或-.1，Web通用构造器为+.1或-.1；Breeder 的随机参数生成还受通用 Fish 构造器附加抽样影响。尚未对这些随机差异进行等价迁移，不能据此断言完整原版程序会复现当前饥饿死亡。

## Gekko 运动实验及正式视觉修复

`Gekko.cpp::FindNearestFood` 292–346 行以幼虫整数左上角+20作为排序点，`HungryBehavior` 171–290 行以+36为追踪点，自身追踪原点为(40,45)。普通状态水平加速度1/.1/.05，极饿1.3/.2/.05，阈值4/2；普通垂直偏移阈值3，加速度1/.5，极饿1.3；速度上限3或4。`Gekko::Init` 401–410 行设置纵向105..360。`FoodCollided` 使用连续自身坐标与整数猎物坐标，严格矩形；原版幼虫是72px sprite。

完整迁移候选保留Web既有 Larva/Coin 适配、未增加 Peanut 或改变 exotic food 分支，加入上述排序、追踪、速度、边界和普通碰撞。原有518项单测通过；后续6项专项在修正亚像素测试边界后通过。独立 Tank3-2/3-3 八场、标准64场、弱武器64场全部成功。然而原有累计审计在 Bonus Adventure 1-1 报 gameover，故完整候选未合并。尚未证明这个累计失败的单一根因。

正式版仅采用：
- `Gekko.cpp::OnFoodAte` 46–60 行和 `GameObject::UpdateHungerStateIfWasHungry` / `UpdateHungerAnimCounter`：使用既有 hungerFade 字段，饥饿可见的 Gekko 摄食后若不再饥饿，设置5 tick的淡出计数；更新计数在Gekko下一次摄食判定前执行，使初次绘制使用5。
- `Gekko.cpp::DrawGekko`、`GetDrawRow`：绘制普通图像之后叠加相同帧和镜像的饥饿图像，游泳/转身/捕食使用3/4/6行，alpha=floor(hungerFade*255/5)，恢复绘图状态。
- 抽取 `gekkoLarvaContact` 供VT普通碰撞分支使用，保留原有严格范围 x(-18,18)、y(-18,18)，预备 x(-40,40)、y(-30,42)。此提取不改变VT玩法；Adventure仍保持此前碰撞适配。

正式实现不改变对象更新顺序、Gekko追踪参数、食物坐标、饥饿经济、随机抽样或存档字段结构。Adventure饥饿可见条件仍是现有近似；没有迁移完整原版饥饿渐入、VT每日进食次数、ScreenSaver及Voracious分支。保存中的淡出计时可继续恢复。

## 实际验证

- WinFish 522/522（新增4项）；PopLib 44/44。
- 原版资源326/326，完整累计玩法审计退出0，存档恢复探针1435次全部通过；全部共有累计结果字段与v0.25.25一致，包括既有资源绘图命令探针。
- 新增 `npm run verify:levels:gekko`，从正常 Tank3-2、3-3 开局，固定四种子17/101/2026/65537，通过实际API发展古比鱼→Grubber→Gekko；检查Larva出售、实际Gekko进食次数、宝石收益和通关。未改变旧关卡矩阵的种子或操作分支。
- 正式版与基线各8场Gekko经营、64场标准战斗、64场弱武器战斗，合计272/272成功，全部对应结果字段完全一致。战斗恢复后逐tick状态/事件/动作对照合计98614次；关卡反序列化检查722次。独立测试不能证明全部可能种子或原版程序一致。
- 累计审计先于最终版本文字更新和绘图函数提取执行，实际玩法及绘图行为相同；随后重新执行最终源码的单测、HTML构建及独立矩阵。HTML105个模块，865键×3语言。

两份实验补丁针对准确 v0.25.25 父提交，均已 git apply --check。请在独立checkout使用，不叠加到正式版。见 `docs/experiments/widget-order-gekko.zh-CN.md` 和 `docs/verification/v0.25.26-*.json`。正式版未修改旧累计玩家、种子、重试限制或断言。

## 下一阶段和限制

优先建立原版排序/增删语义的最小调度对照及可恢复随机抽样日志，再逐步迁移物种；应区分单关失配和累积随机状态差异。完整Food前置、Gekko运动、Breeder摄食与出生、地面怪物实验仍未进入正式版。未运行原版可执行程序、真实浏览器GPU/音频、平台安装包构建或远程CI；未远程推送。Classic First。
