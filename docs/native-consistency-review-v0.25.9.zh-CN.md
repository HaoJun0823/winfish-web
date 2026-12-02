# WinFish Web v0.25.9 — 虚拟鱼缸设置、特殊鱼运动及 Presto 变身

## 基线与范围

- WinFish Web `8fc53ee428b148907e9343e0821815d651a5c8cb`（v0.25.8），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 依据用户提供的 WinFish C++ 源码与原版资源。仅修改虚拟鱼缸及相关显示，不修改冒险实体类、原有发布工作流、框架或商业资源分发政策。

## 原版依据与本轮修改

| 编号 | 源码依据 | 实现 |
| --- | --- | --- |
| VT-O01 | `SimSetupScreen.cpp`、`Board.cpp::DrawOverlay0`、Board 更新中的随机气泡分支、`StoreScreen.cpp` | 增氧器所有权与显示状态分开。购买后开启显示，隐藏后容量仍为 20，商店也不会重新出售已购升级。隐藏时恢复普通随机气泡路径。已有存档没有显示字段时，已购增氧器默认可见。 |
| VT-O02 | `GameObject.cpp::CoinDropTimerPassed` / `CanDropCoin`，`Penta.cpp::DropCoin`，`Grubber.cpp::CoinDrop`，`FishTypePet.cpp::DropCoin` / `CollideWithFood`，`Alien.cpp` 与 `Bilaterus.cpp` 的死亡奖励 | 增加允许贝壳掉落选项，控制普通鱼的定时产出、Starcatcher、自然幼虫、Vert、Brinkley 和怪物击败奖励。Niko、Shrapnel、Nostradamus、Cookie、Breeder、Amp 原有专门路径不统一屏蔽。已产生的贝壳仍可拾取；未改变护理、食物、成长与所有权规则。 |
| VT-O03 | `SimSetupScreen.cpp::ButtonDepress` | 关闭怪物吸引器时恢复 3000 tick 的待战倒计时，不直接删除已经出现的怪物。原有显示鱼名、饥饿提示、背景切换及出售功能继续保留。 |
| VT-O04 | `SimSetupScreen.cpp` 的五项复选框 | Web 设置页面补齐两个选项，保留现有游戏风格按钮及原操作坐标。状态文字以三语言字典翻译；无增氧器时禁用显示按钮。仍采用 Web 即时保存，而非原版退出设置时统一应用。 |
| VT-SF01 | `BallFish.h` / `Init` / `FishUpdateAnimation` / `DropCoin` | Ball Fish 继承 Fish 的普通更新；滚动动画以原始速度阈值判断，按现有 Web 速度的近似 2:1 换算。尺寸为 50 像素，在兼容旧档的 80 像素格中心使用其运动范围与出币偏移。保留冰淇淋、鸡肉、披萨成长食物序列。 |
| VT-SF02 | `SylvesterFish.h` / `FindNearestFood` / `HungryBehavior` / `FishUpdateAnimation` / `GrowSylvester` | 继承普通 Fish 更新；大型鱼口部高于精灵中心 30 像素，寻食采用目标左上角加 36 的源公式换算。高速动画分别对位移乘 0.75、1.75、1.5，结束后恢复普通位移。成长至大型时左上角减 40 保持中心，使用 160 像素体型的活动范围。 |
| VT-M08 | `FishTypePet.cpp` / `OtherTypePet.cpp` 构造器和 `PrestoMorph` / `Draw` | 虚拟鱼缸构造器将 Presto 变形冷却设置为 0，故不加入冒险模式的 360 tick 冷却。重复选择当前形态不重置技能。使用 PRESTO 图集第 2 行、十帧共 20 tick、RGB 0xafafaf 的原版加色效果。变形保存原位置和方向；Niko 依原版使用固定背景坐标。 |
| VT-M09 | `Fish.cpp::Update`、`FishTypePet.cpp::Update` 中 DropCoin 调用条件 | 普通鱼类定时产出及 Prego、Zorf、Vert、Meryl、Shrapnel、Amp、Gash、Nostradamus 的产出/技能计时在战斗时暂停。保留已有 Stanley 战斗、Niko 其他类型宠物及直接接触技能路径。 |

## 兼容性与取舍

- 虚拟鱼缸 checkpoint version 1 不变。新增可选 `bubbulatorShown`、`allowShellDrops`、`petRuntime[19].morph` 字段。缺少新字段的旧档继续可读；新字段验证类型、范围和归属。旧客户端不保证保留这些字段。
- `allowShellDrops` 默认 true。普通产出保留已有的计时上限，不额外清零；参考源码 `CoinDropTimerPassed` 的计数参数按值传递，其内部重置不会改变调用者变量。没有将这一点扩展为新的计时规则。
- Ball Fish 继续使用旧 Web 80 像素格中心作为坐标基准；其实际精灵为 50 像素，运动边界按此换算。原生左边界映射后为 -5，但旧保存范围不能表示负坐标，本轮截到 0。
- Sylvester 冲刺位移系数来自原版，速度仍沿用 Web 现有近似单位；Ball/Sylvester 未完整重写 Fish 的原始随机初始化、速度除数及边界修正。原版个别寻食近距离比较疑似反号，未复制该异常分支。不是逐帧精确物理移植。
- 现有虚拟宠物仍以环境游动路径和部分技能状态机为基础。Presto 在变身期间从原位置插值到新形态的环境路径；有独立追踪状态的宠物可由该技能接管运动；Niko 使用固定位置。插值是 Web 表现取舍，不等同于完整原版游泳轨迹。
- 设置继续用原 Web 游戏风格按钮，不强制换成原版复选框图形；未实际验证各设备和字体下的 UI 视觉效果。没有远程推送、远程 CI、真实平台安装包、浏览器 GPU 或原版可执行程序逐帧对拍。

## 验证

- WinFish 370/370 项测试通过，新增 12 项。覆盖隐藏增氧器后 11 条鱼的容量、旧档默认显示、关闭贝壳后不同实体产出规则、已有贝壳拾取、战斗暂停计时、吸引器重置、Ball Fish 食物序列/滚动/边界、Sylvester 成长和实际冲刺位移、Presto 原点/无冷却/存档恢复及非法字段拒绝。
- PopLib 44/44 项测试通过，框架未修改。
- 三语言各 865 个键，单文件 HTML 构建成功，93 个模块。保留原有许可证和 WASM 音乐解码。
- 原版资源清单 326/326 已加载；新增四项设置/增氧器与三项 Presto 图集绘制探针通过。绘制命令检查不能替代 GPU 实际画面验收。
- 完整累计资源及玩法回归记录见本文件末尾及 verification JSON。

## 剩余重点

后续重点为 Stanley 命中后弹跳的完整状态、怪物退出/死亡效果与 Bilaterus 骨节运动；再检查虚拟宠物、鱼类的特殊计时边界。持续保留 Classic First 范围，不将目前的近似实现冒称为完全一致。建议尽快补充真实原版程序、浏览器与各平台客户端的对拍验证。

## 最终累计回归

退出码 0，运行存档恢复探针 1277 次通过；原版资源加载 326/326。与 v0.25.8 共用审计字段相比，变化字段：`localizationResult, virtualResult, visualFeedback`。虚拟鱼缸累计收益 60 贝壳，最终余额 8284。完整记录见 `verification/v0.25.9-resource-audit.json`。
