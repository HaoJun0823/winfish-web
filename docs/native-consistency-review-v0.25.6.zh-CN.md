# WinFish Web v0.25.6 — 奖励关连击、特殊掉落及永久鱼动作

## 基线

- WinFish Web `4dd334cf7806973c10c56fce37df5da1c7104154`（v0.25.5），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 使用用户提供的 WinFish 原版 C++ 参考源码及游戏资源。只修改游戏仓库，继承每日商店的 MT19937、长期护理、虚拟战斗与三语言实现。
- 不替换原版游戏资源，不新增商业资源分发。保留桌面、Android、Web CI 及单文件 HTML 构建。

## 奖励关与掉落物

| 编号 | 源码依据 | 修改 |
| --- | --- | --- |
| BR-C01 | `Board.cpp::Unk09` | 源码明确在非奖励关返回 false。奖励关连击倍率保持 1–9，10 次为 25 倍；不同种类重置，空白点击不重置。虚拟鱼缸不添加连击倍率。 |
| BR-C02 | `Board.cpp::Unk09`、`MakeNote`、`Coin.cpp::Draw` / `Update` | 恢复五类贝壳对应的彩色浮动收益文字（向上移动、50 tick 淡出）；正常连击使用逐步上调 0–8 半音的拾取声，第十次安排五次相隔 200ms 的 +9 半音提示声。仍保留源码的最大连击文字 +10 (MAX CHAIN!!)，它与真正发放的 25 倍奖励不是同一个数值。 |
| BR-C03 | `Board.cpp::SortGameObjects` | 当前连击种类的贝壳绘制在其他贝壳之上，重叠点击也采用对应顺序。拾取后的飞行对象仍不可重复拾取。 |
| VT-C10 | `FishTypePet.cpp` 的 Amp/Brinkley 产出分支、`Coin.cpp::Update` | Amp 电击临时古比鱼后产生的特殊蓝贝壳使用原版中心偏移及先上浮的行为；Brinkley 出币点从原版 top-left 坐标换算为 Web 中心坐标。 |
| VT-C11 | `Coin.cpp` 构造、`MouseDown`；`FishTypePet.cpp::CollideWithFood` | 72x72 贝壳点击矩形，贝壳与怪物/导弹重叠时不再因拾取短路战斗判定；Nimbus 接触收集判定由 20 调整至 30 像素。 |
| VT-C12 | `Fish.cpp::DropCoin`、Oscar/Gekko/Ultra/BiFish/BallFish/SylvesterFish 的产出函数 | 常规鱼类的出币位置换算为原版 top-left (5,10) 加 36 像素中心偏移；Ultra 使用 (40,90) 偏移。贝壳数值、日护理及所有权不变。 |

## 永久鱼动画

| 编号 | 源码依据 | 修改 |
| --- | --- | --- |
| VT-A01 | `Fish.cpp::FishUpdateAnimation`、`DrawFish`、`Oscar.cpp::DrawFish` | 记录独立转身、进食、游泳帧计数、上次方向。恢复有符号 20 tick 转身动画和进食帧；正常/饥饿状态使用对应 SWIM/TURN/EAT 贴图。彩色古比鱼使用 SIMSWIM/SIMTURN/SIMEAT 三层遮罩；Carnivore 使用 SIMCARNIVORE 的三套四行图集。 |
| VT-A02 | `Breeder.cpp::GetRowToDraw`、`DrawBreeder` | 三种大小对应 swim/turn/eat 图集行，饥饿进食使用 9–11 行；增长时使用原版尺寸曲线。 |
| VT-A03 | `Penta.cpp::UpdateAnimations`、`DrawPenta`；`Grubber.cpp::UpdateAnimations` / `DrawGrubber` | 底部鱼种不镜像，随水平速度改变帧前进方向、快慢；Grubber 使用饥饿与普通进食行。 |
| VT-A04 | `Gekko.cpp::GetDrawRow`、`DropCoin`、`DrawFish` | 恢复七行图集里的普通、饥饿、转身、进食。Cookie 在 504 tick 有食物需求时开始闪烁；超过 540 tick 才补一份所需食物，不凭空发放贝壳。 |
| VT-A05 | `Ultra.cpp::DrawFish`、`BiFish.cpp::FishUpdateAnimation` / `DrawFish` | Ultra 的三行动作与饥饿色；BiFish 两种头部独立转身图集及翻转阶段，第二种使用往返帧。 |
| VT-A06 | `BallFish.cpp::DrawFish` / `FishUpdateAnimation`；`SylvesterFish.cpp::DrawFish` / `FishUpdateAnimation` | Ball Fish 滚动节拍与方向、50x50 源图实际显示大小；Sylvester Fish 10 tick 转向及冲刺视觉阶段。 |
| VT-A07 | `Fish.cpp::OnFoodAte` / `DrawFish`；`GameObject.cpp::ShowInvisibility` / `UpdateHungerState` | 成长动画为 10 tick，按鱼种从较小尺寸过渡至正常大小；进食后饥饿贴图短暂淡出，饥饿提示出现时淡入。原版隐身提示已在显示过程中时不重新从零开始，而将超过 10 的计时拉回到 10。 |

## 兼容性与取舍

- 虚拟鱼缸 version 1 和 live run version 1 保留。永久鱼增加可选 `animation` 记录；旧鱼首次更新时由已有帧与方向初始化。奖励关增加可选 `notes`，文字状态不参与奖励结算，限制最多 512 条、0–50 tick 生命周期。旧版无这些字段的快照可读。新字段通过严格范围及类型验证。
- 原版的 BallFish 生长绘制公式使用 80 作为偏移因子，可能得到无效负宽度；Web 采用古比鱼的有效正尺寸曲线，视觉上以现有 80 像素碰撞格中心显示原 50 像素图。没有改变 BallFish 的碰撞尺寸。这是明确的 Web 表现取舍，并非复现原版无效绘制。
- 永久鱼的寻食、底部行走、冲刺物理及加速度仍来自原有 Web 模型。此次恢复动作、透明度、图集和计时，不保证原版逐 tick 轨迹。进食动画准备依据当前碰撞范围，未完整替换各类原版食物碰撞函数。
- 原版奖励关最大连击提示文本虽然写 +10，实际收益为贝壳基值乘 25；保留原文并记录其差异，不误称成奖励计算错误。已有音频接口通过 Web Audio 的半音和延时参数实现提示声，未真实试听验收。
- 还未移植全部金币类型（例如参考源码中 PEANUT 的资源路径为 blank，未发现正常掉落调用）、原版免费星星经宠物间接拾取的边界、完整宠物收集/攻击状态机和原版掉落类型的所有分支。未把推测的玩法加进来。

## 验证

- 游戏 336/336 项测试通过，新增 12 项；框架 44/44 项既有测试通过。
- 新增 84 次永久鱼实际资源绘制探针（十种鱼 × 饥饿/正常 × 四种姿态，加彩色 Guppy/Carnivore 的转身和进食遮罩），另新增 1 次奖励关浮动反馈绘制探针。检查图集边界、部分原版 cel 行、缩放、绘制状态恢复。
- 单文件 HTML 已构建，三语言各 856 键。原有 MT19937 许可证与 WASM 音乐解码器保留。
- 尚未进行原版可执行程序逐帧对拍、真实浏览器 GPU/声音验收及各平台安装包构建；没有远程推送或运行远程 CI。

## 后续工作

优先复核宠物接触式攻击、保护动作和技能计时；继续将永久鱼/临时鱼共享运动和碰撞规则，完成各鱼种特殊状态；再核对掉落类型和设置中的独立增氧器、贝壳产出开关。暂不进行 Overhaul 的玩法重构。

## 最终累计回归

退出码 0，运行存档恢复探针 1277 次通过；资源加载 326/326。与 v0.25.5 共用审计字段相比，变化字段：`backupResult, bonus, bonus2, bonus3, bossResult, challengePurchase, challengeResults, postgameResult, trialResults, virtualResult, visualFeedback`。虚拟鱼缸收益 60 贝壳，最终余额 8284。完整记录见 `verification/v0.25.6-resource-audit.json`。

同种贝壳优先的重叠拾取规则使固定输入脚本的前三个奖励关收益从 439/790/1132 变为 429/830/1129，Bonus Adventure 的奖励关从 500 变为 525；四次合计 +52。挑战、计时以及最终 Boss 测试在排除累积贝壳余额后完全一致。虚拟鱼缸实际获得的 60 贝壳不变，初始余额及最终余额随此前奖励关累计结果增加 52；备份新增动画字段。不是对奖励倍率本身的重平衡。
