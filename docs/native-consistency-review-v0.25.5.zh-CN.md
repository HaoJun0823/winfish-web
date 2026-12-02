# WinFish Web v0.25.5 — 每日商店与虚拟鱼缸护理一致性

## 基线及范围

- 游戏基线 `833074c737e9f8e6da9618b3d0ddf2ca087108ed`（v0.25.4），框架 `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 对照用户提供的 WinFish C++ 源码、`SexyAppFramework/MTRand.cpp` 与原版资源；不改变冒险模式的通关、武器或经济规则。
- 三语言目录、原版资源导入、WASM 音乐解码、画面滤镜、桌面/移动客户端 CI 保留。框架无需修改。

## 一、商店

| 编号 | 原版依据 | 修改 |
| --- | --- | --- |
| VT-S01 | `SexyAppFramework/MTRand.cpp::SRand` / `NextNoAssert`；`StoreScreen.cpp::InitializeStoreButtons` | 使用 624 字 MT19937 状态、seed=0 时改用 4357、输出按 0x7fffffff 掩码取 31 位、整数范围采用取模。独立测试向量跨过 624 字状态块边界。 |
| VT-S02 | `StoreScreen.cpp::CommonFishStoreSlots` / `ColorfulFishStoreSlots` / `GetRandomSpecialFish` | 先生成两格普通鱼与两格彩色鱼，再生成两格特殊鱼；调色使用原版 1/30 彩虹概率和 0–999 调色种子取模。恢复 26/25/25/10/5/3/3/3 权重、第二特殊鱼排除上一格鱼种、76% 普通鱼分支及其中 76% 彩色化分支。 |
| VT-S03 | `StoreScreen.cpp::Unk01` / `IsSpecialFishAllowed` / `SetUpSpecialFish` | 保留 100 日属性表；不合规鱼种重新选取，不再直接替换为唱歌属性。非确定性属性使用 48/20/10/5/5/5/5/2 权重；多属性由原版六个固定组合加“属性+特殊食物”分支组成，并检查鱼种适用性。 |
| VT-S04 | `StoreScreen.cpp::GetSpecial8Fish` / `ItemsStoreSlots` | 保留稀有鱼的稳定身份及排除规则；购齐三项升级和 Cookie 后，道具格恢复随机特殊鱼，其中一半尝试附加属性；无可售背景时，背景格也使用原版允许普通鱼的随机补位规则。 |
| VT-S05 | `StoreScreen.cpp::GetRandomSpecialFish` 的 BiFish 分支、`BiFish.cpp::DrawFish` / `DrawStoreAnimation` | 商品与购买后的 BiFish 记录两种头部变体，绘制分别使用 BILATERUS 第 5 行和第 2 行（从 0 计）。旧鱼缺少变体时保留原 Web 外观（第 2 行）。 |

**种子与日期取舍：** 原版个人随机种子 m0x98、运行日期偏移 mDaysSinceLastRun、调试日期偏移等不在 Web 存档中。Web 用稳定的档案种子加现有本地日期建立商店流；旧存档由现有档案名生成一次种子，当日缓存商品与售出标记原样保留，次日才使用新算法。档案改名不再改变种子。原版会在进入商店时重算商品；Web 仍按日缓存，以兼容已有档案与售出状态。这不是导入原版档案、复现原版某一日期全部商品的保证。Johnny V. 等既有稀有鱼的标准定义及颜色身份保留，没有替换已购鱼的色彩。原版 BiFish 的完整转向及三角形动画节拍仍待复刻。

## 二、成长、喂食与经济

| 编号 | 原版依据 | 修改 |
| --- | --- | --- |
| VT-D01 | `GameObject.cpp::UpdateHungerCounter` / `Unk02` | 永久鱼饥饿最低为 -1000；进食普通食物时先恢复到至少 300，再增加饥饿值；不因饥饿而死亡。临时鱼仍会死亡，不成为永久库存。 |
| VT-D02 | `Fish.cpp::OnFoodAte`、`Breeder.cpp::OnFoodAte`、`Oscar.cpp`、`Ultra.cpp`、`Penta.cpp`、`Grubber.cpp`、`Gekko.cpp`、`BiFish.cpp`、`BallFish.cpp`、`SylvesterFish.cpp` | 分鱼种使用 +500/800、+900/1300、+1000/1400、+700/1000 的饥饿增量/上限；Guppy/Breeder 的 VT 升级普通鱼食仍为 +500 饥饿、+2 成长。Ball/Sylvester 等不把升级鱼食误当作双倍成长。Penta/Grubber 寻食阈值为 900，普通鱼为 500；Gus 在场时，普通古比鱼不追逐普通鱼食。 |
| VT-D03 | `GameObject.cpp::IsHungryVisible` / `IsHungryBlipPointer`、`SimSetupScreen.cpp` | 每日护理完成后默认关闭饥饿提示（饥饿低于 301 时才显示）；添加“饥饿提示”设置，可一直显示；Blip 饥饿标记遵从该选项；补充几种鱼的原版饥饿图集行。 |
| VT-D04 | `GameObject.cpp::Unk03` / `GetShellPrice`、`SimFishScreen.cpp` | 全额退款期限按经过的 24 小时计算，不以跨午夜为界；期限失效后保存标志，避免回拨时间使退款重新有效。延续半价、Ball/Sylvester 成熟倍数、繁殖子鱼的独立计算。 |
| VT-D05 | `Penta.cpp::OnFoodAte` / `DropCoin`、`Coin.cpp::GetValue` | Starcatcher 每吃三份食物产出一个价值 5 贝壳的上浮蓝贝壳，而非按时间周期生产。记录独立的 0–2 进食进度；超过三次每日护理仍可恢复饥饿和积累产出进度。旧版定时进度不能转换成已进食数量，从 0 开始。 |

**仍有取舍：** 原版 `GameObject::Unk03` 未在每次未完成护理的日刷新中无条件推进 mLastMentalStateUpdateTime，连续遗漏日可能重复扣除此前日期。这里保持 Web 原有的按遗漏日衰减方式，不将这个待核对的原版问题冒充精确复刻，也不声称已验证原版可执行程序的行为。部分活体特殊食物的原版 `Fish::OnFoodAte` 存在以 Food* 读取对象的路径；Web 仍保留此前活体特殊饮食的增量处理，不据此假造 C++ 对象内存行为。饥饿初始化使用原版范围内的代表值，尚未复刻每一类实体的完整随机初始化序列。未加入原版设置中的所有其他开关（独立隐藏增氧器、关闭贝壳掉落等）。

## 三、存档、验证与许可证

- 现有 checkpoint version 1 保留，新字段 `storeSeed`、`biVariant`、`refundExpired`、`pentaMeals`、`alwaysShowHungry` 为可选字段，新增严格导入验证；支持读取 v0.25.4 的旧档。
- WinFish 324/324 测试通过，新增 10 项，包括 MT19937 独立测试向量、1000 天正常商店样本、500 天道具补位样本、组合限制、迁移/改名/退款/喂食/产出/备份。
- PopLib 44/44 测试通过，未修改框架。
- 实际原版资源 326/326 加载，新增两种 BiFish 商店图集、护理完成/始终提示选项的四个绘制检查。
- 三语言各 855 个键；单文件 HTML 构建成功，增加 MT19937 BSD 许可证声明。保留原有原版资产需单独导入的分发政策，不打包商业游戏资源。
- 资源回归完整结果在本次 verification 记录内；尚未进行真实浏览器 GPU、原版可执行程序逐帧对拍、远程 CI 或 EXE/APK 等安装包构建。

## 四、后续重点

1. 进一步复查 `Coin.cpp` 的连击收益、掉落物类型与宠物拾取，以及 Penta 自然/免费饵料边界。
2. 永久鱼完整的进食、转身、成长过渡、特殊属性动画与移动速度；隐藏鱼、唱歌、宠物交互的细节。
3. 虚拟怪物与宠物尚未完成的接触式攻击、身体运动和特殊死亡状态。
4. 原版每日商店日期偏移、随机初始化和护理衰减需结合原版可执行程序或原始档案进一步核验。

## 五、最终累计回归

退出码 0，1277 次运行存档恢复检查通过。原版资源清单 326/326，商店/护理新增四个绘制检查通过。与 v0.25.4 共用审计结果相比，变化字段：`localizationResult, virtualRareResult, virtualResult, visualFeedback`。虚拟鱼缸测试收益 60 贝壳，最终余额 8232；稀有鱼出现日期随新商店流变化。完整记录见 `verification/v0.25.5-resource-audit.json`。
