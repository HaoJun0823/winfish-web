# WinFish Web v0.25.3 — 原版自然产物、贝壳收集与宠物动作

## 基线及范围

- 游戏 `1d60740c9384a71dc9567553f0889516c4612ee5`（v0.25.2），框架 `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 使用用户提供的 WinFish C++ 源码、原版资源清单及图片进行对照。保留 v0.25.2 的启动页、语言目录、客户端封装及旧 Git 历史。
- 本轮修复虚拟鱼缸，未把冒险模式的通关或经济规则替换为虚拟鱼缸规则。

## 原版依据及修改

| 编号 | 原版依据 | Web 修改 |
| --- | --- | --- |
| VT-E01 | `Grubber.cpp` 产虫函数；`Board.cpp::SpawnLarva` / `SpawnLarvaAsFood`；`Larva.cpp::Update` / `GetValue` | 自然产生的虫子不依赖是否有 Beetlemuncher；上浮至可拾取高度后可获得 7 贝壳。免费生成及未记录来源的旧虫子不可拾取。 |
| VT-E02 | `Larva.cpp::Update`、`Coin.cpp::MouseDown` / `Update` / `ReceiveMoney`、`Food.cpp::PickUp` / `Update` | 玩家拾取后按 1/7 插值飞向原版计数器目标 (550,30)，在相应 top-left Y 小于 40 时结算。序列化拾取状态，已拾取的贝壳不再重复拾取；鱼类不会再次吃掉已拾取的虫子。 |
| VT-E03 | `Coin.cpp::Update` / `Draw`；`Penta.cpp::IsCoinValid` | 星星及一般贝壳使用原版底部位置、20 tick 停留/5 tick 淡出；Seymour 在场时 0.8 速度和 200 tick 停留。Brinkley 产出的贝壳先上升再下落；Penta 可吃未拾取的可收集星星。 |
| VT-E04 | `OtherTypePet.cpp::UpdatePetSpecialAnimations` / `ChaseEntity` / `CollideWithObject` | Stinky 在入侵时缩入壳，Stinky/Clyde 接触贝壳才拾取；不再定时跨距离直接收取。 |
| VT-E05 | `FishTypePet.cpp::DropCoin` / `DrawPrego` / `DrawZorf` | Prego 出生需求检查、930/1230/2000 周期、40 tick 出生保护；Zorf 从当前位置吐食并使用第 2 行动作。 |
| VT-E06 | `OtherTypePet.cpp::DrawNiko` 及 1224/1233/1440 计时；`Coin.cpp::Draw` | 原版珍珠偏移 (1,-2) 按模型中心坐标换算，拾取时转为独立珍珠飞行，壳内珍珠状态独立于飞行对象。 |
| VT-E07 | `FishTypePet.cpp::DrawMeryl` / `DrawGumbo` / `DrawAngie` / `DrawItchy` / `DrawAmp` / `DrawGash` / `DrawWalter` | 补齐动作图集行、转身、光环和发光遮罩、Meryl 上浮音符；移除 Brinkley 休息时误用转身图集和 Walter 额外绘制的身体。 |
| VT-E08 | `FishTypePet.cpp::CollideWithFood` 的 Nimbus 分支、`Coin.cpp::Update` | Nimbus 接触普通贝壳后执行重新上升过程而不是远距离瞬移。 |
| VT-E09 | `Board.cpp::WidgetSetupVT`、十个鱼类的 `Hungry` / `HungryLogic` | 投食上限按古比鱼（含临时古比鱼）和繁殖鱼数量计算；有怪物时暂停饥饿计数。 |

原版自动收集与玩家手动拾取不同，Stinky/Clyde 接触贝壳仍即时结算。余额和飞行对象均在虚拟鱼缸存档中验证并保存。旧格式版本号仍为 1，新增字段均可选；旧存档未记录来源的虫子保守地按不可拾取饵料处理。本版可读旧版存档；旧程序不保证正确保留新版新增状态。

## 验证

- WinFish 305/305 测试通过，新增 10 项，原有涉及即时入账的断言改为验证原版的抵达后结算。
- PopLib v0.6.2 44/44 既有测试通过，框架源码未改。
- 原版资源清单 326/326 加载通过；7 张遮罩 320734 像素，帮助插图 192 个检查位置/时间组合；新增 24 个宠物 × 4 个姿态状态（96 次）实际资源图集边界和绘制状态检查。
- 单文件 HTML 生成成功；继续使用已存在的内嵌 WASM、Canvas 2D 后端及本地资源导入。
- 完整回归结果见本次 verification 记录。

## 尚存差异

- 宠物移动、追逐仍使用 Web 简化运动，未完成原版全部加速度、转向、睡眠/休息、保护计时及特殊攻击状态；不能宣称 24 个宠物全部状态机逐 tick 一致。
- 目前只表示已经接入的自然产物和拾取路径。某些原版特殊 Coin 类型、免费星星被宠物间接收取的边界、连击收益以及随机生成/刷新规则仍待核对。
- 临时饵鱼完整 Fish/Oscar/Ultra 行为、虚拟鱼缸怪物运动和碰撞（尤其 Bilaterus 多段身体）仍是后续重点。
- 不改变既有发布 CI，不构建各平台安装包，不向 GitHub 推送。没有运行原版可执行程序对拍或真实浏览器/GPU 验收。测试覆盖资源加载、CPU 绘制命令、模型行为及存档，不能替代实机。

## 完整资源回归结果

最终执行退出码 0，1277 次运行存档恢复检查通过（冒险 906、奖励关 7、计时 126、挑战 238）。与 v0.25.2 的共同结果字段比较，仅 visualFeedback（新增 96 次宠物绘制检查）、virtualResult（新增状态使备份从 4253 增至 6456 字节）及 localizationResult（版本字形变化）不同；虚拟鱼缸测试收益仍为 60、最终余额仍为 8232。首次执行发现旧审计脚本仍按点击即时到账统计，更新为实际 tick 后结算，再执行完整审计通过。
