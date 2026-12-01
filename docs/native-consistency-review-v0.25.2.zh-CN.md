# WinFish Web v0.25.2 — 原版一致性复查

## 范围与基线

- Web 基线：`ce188d0467ea6e026055ebf6b9d452558277b20e`（v0.25.1）；框架：`7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 对照用户提供的 WinFish C++ 源码及原版安装资源，不使用旧版 Web 分叉作为基线。
- 本轮聚焦虚拟鱼缸的食物需求、饵料、怪物吸引器、战斗交互和相应绘制。也复查此前的背景遮罩和帮助插图。不是整个 C++ 项目逐行、逐状态或原版实机对拍的完成证明。
- PopLib 不需要修改；保留三语言、本地资源、过滤器、现有存档和各平台构建配置。

## 一、已修复的移植差异

| 编号 | 原版依据 | v0.25.1 差异 | v0.25.2 |
| --- | --- | --- | --- |
| PAR-01 | `Board.cpp::HandleFeedButton` (3363)、`FoodDialog.cpp` | 直接批量补齐所有特殊饵料 | 一种需求且缺料时每次投一份；多种需求弹出非模态选择栏，一次点击一份，关闭栏不影响游戏 |
| PAR-02 | `Board.cpp::GetExoticFoodsRequiredInTank` (5095)、`GetExoticFoodsInTank` (5126)；各实体 `CountRequiredFood` | 只统计显示的永久鱼 | 八种食物按原版顺序统计显示的永久鱼、临时食肉鱼、Amp/Gash（含 Presto）、当前怪物；分别统计需求和库存 |
| PAR-03 | `Alien.cpp::CountRequiredFood` (430)、`FindNearestFood` (793)、`CheckCollision` (915) | Gus 无法正确选择特殊食品 | 鸡腿、披萨、冰淇淋分别需要三份；通常模式伤害 25/30/20，普通/升级颗粒 4/8；保留活鱼 15 伤害与持久鱼保护 |
| PAR-04 | `Food.cpp` 构造与 `Update`、`GameObject.cpp` 的食物碰撞查询 | 普通和特殊颗粒可被鱼立即吃掉 | 普通鱼及 Gus 需要等待 20 tick；Brinkley 和 Gash 的独立查询不强加这一规则，避免修出新的移植错误 |
| PAR-05 | `Board.cpp::DrawOverlay0` (1653)、`DrawAlienAttractorMisc` (5720)、`GetAlienAttractorSpawnCoords` (4801) | 吸引器顶部与底座使用相同坐标，缺少光束、预警闪烁 | 六背景坐标、顶部偏移 (+25,-26)、光晕 (-11,-50)、光束及预警阶段；关闭吸引器时隐藏；生成后约 35 tick 过渡用现有怪物年龄推导 |
| PAR-06 | `Board.cpp` 怪物倒计时、`DetermineAlienSpawnCoordsVT` | UNLEASH 音效在生成时播放；双头怪预警位置不对 | 剩余 33 tick 时播放，生成时不重复；Bilaterus 预警 X 坐标由 -39 改为 +1 |
| PAR-07 | `Coin.cpp::Draw` (370)、`Coin::Update`；`Larva.cpp::Update` / `Draw` | 星星饵料和 3 贝壳星星误用蓝色贝壳图；虫子上浮缓慢 | 星星用 MONEY 第 2 行（从 0 计），Seymour 在场时降低旋转帧速；虫子用第 5 行、每 tick 上浮 1 像素、顶部退出，修正生成高度与横向边界 |
| PAR-08 | `Gekko.cpp::DropCoin` (96) | Cookie 只按永久鱼需求提供食物 | 按全部缺料统计投放一份，Prego 在场时排除古比饵鱼，保留原有不收费行为 |

选择栏使用原版 MENUBTNU/MENUBTNO/MENUBTND2、MONEY、SMALLSWIM、SCL_OSCAR/SCL_ULTRA 及三种食品素材，保留原版顺序和按钮间距。关闭按钮及标题本地化。选择栏区域以 60px 高度适配现有 Web 控件（原版对话框主体为 50px），不是逐像素复制。

## 二、仍有差异：后续应按原版逐项实现

| 优先级 | 原版依据 | 尚存差异 |
| --- | --- | --- |
| P1 | `FishTypePet.cpp::DrawItchy` / `DrawPrego` / `DrawZorf` / `DrawWadsworth` / `DrawAmp` 等；`OtherTypePet.cpp::DrawHelper`、`UpdatePetSpecialAnimations` | Web 虚拟鱼缸大部分宠物仍使用统一循环帧和简化移动/目标选择。各宠物的转向、追逐、进食、攻击、保护动画需要分别迁移 |
| P1 | `Alien.cpp::FindNearestFood` / `CheckCollision`，`Bilaterus.cpp`、`Board.cpp::SortGameObjects` | 虚拟战斗仍是缩减版模型：目标距离、怪物完整运动状态、特殊死亡和多段双头怪尚非原版逐状态行为。Gus 本轮只补齐食物种类、伤害与食物保护 |
| P1 | `Board.cpp::SpawnGuppyAsFood` / `SpawnOscarAsFood` / `SpawnUltraAsFood`、`Fish.cpp`、`Oscar.cpp`、`Ultra.cpp` | 临时活体饵鱼仍是独立、简化的运动/饥饿模型；原版这些饵鱼直接使用完整 Fish/Oscar/Ultra 实体。星星下落、全部饵料的独立可吞食延迟、自然产生的星星/虫子与购买饵料的可拾取区别仍有遗漏 |
| P1 | `Grubber.cpp` 的虫子生成、`Larva.cpp::GetValue` (7 贝壳)、`MouseDown` | 现在 Web 的虫子主要是饵料，原版自然产虫还可以收集并兑换 7 贝壳。不可简单把 7 当成 5/10，也不可让通过 Feed 免费生成的虫子直接换钱。本轮未修改此经济机制 |
| P2 | `Coin.cpp::Update`、`Draw`、`ReceiveMoney` | 原版金币/贝壳拥有飞向计数器、底部等待、消失和不同种类的专用计时；Web 部分收集与消失路径简化。暂不重写以免改变已有经济与存档 |
| P2 | `StoreScreen.cpp`（商品生成/稀有鱼/销售 UI） | Web 使用自身的按日期和玩家名派生的商店生成序列。不能保证同一天与原版逐项相同 |
| P2 | `GameObject.cpp::UpdateMentalState`、`CoinDropTimerPassed`，各鱼类的成长/饥饿函数 | 每日三次护理、心情上限等核心规则已有实现，但各鱼类的精确饥饿、成长阶段、派生属性与随机分支仍需逐项对拍 |
| P3 | `HelpScreen.cpp`、`TitleScreen.cpp` | 上轮遮罩、图集和主要动画已修；帮助整体排版、交互布局仍属于 Web 设计，不是原版逐像素复制 |

特别区分：上述是移植一致性问题，不是认定原版 C++ 存在 BUG。真实浏览器、原版可执行程序与目标平台的逐帧比较仍未执行。

## 三、验证

- 本轮 WinFish 295/295 测试通过（增加 7 项），PopLib 44/44 不变。
- 资源导入路径：原版资源清单 326/326 已加载；七张遮罩 320,734 像素与原版颜色/Alpha 对照通过；帮助 192 项绘制检查通过。
- 新测试覆盖八种需求计数、单次投放、多种食物非模态选择、Gus 伤害、吸引器位置/动画、音效时机、虫子边界。
- 单文件 HTML 已生成，保留新版启动页和内嵌 WASM；非游戏商业资源没有被加入分发包。
- 未运行远端 CI，未编译平台安装包；录制式渲染/像素检查不等同于真实 GPU 画面验收。

完整资源累计审计已完成：1,277 次运行存档恢复通过。与 v0.25.1 的共用审计字段对比，仅 `virtualCombatResult`（新增选择栏实际点击验证）和 `virtualResult`（普通投食 16→14、备份字节数 4223→4253，最终贝壳仍为 8232）变化，其余字段一致。详见 `verification/v0.25.2-resource-audit.json`。
