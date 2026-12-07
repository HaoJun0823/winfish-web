# Tank 4 动态绘制尾层与商店输入优先级候选

## 1. 基线和结论

- 正式稳定版：v0.25.43 / `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，未修改。
- 直接父候选：`0567103cc038cc195c390fef3f68ea1930b0e35e`（Target-Clock）。
- PopLib：`a80993af543fc6290b848037eb52b3821a8a5ad0`，未修改。
- 新的明确实验模式：`native-mt-tank4-dynamic-draw-experiment`，继承已有 Held-Draw、目标动画计时及此前专项实现。旧模式及稳定默认逻辑继续保留。
- 本轮完成普通冒险模式 4-3/4-4 的映射上部绘制尾层，不声称整个原版 Widget 树已经持久化。
- 原版完整 Board 连续运行仍为 0。不需要用户本机测试；不合并稳定版。

## 2. 源码依据及实际实现

原版 `Board::SortGameObjects()` 把各映射游戏对象按类型移到前方，最后移动消息和 Overlay2；已存在的菜单按钮没有在此函数中被移到前景。`MakeAndUnlockMenuButton()` 只在首次创建时 AddWidget，重复解锁不改变原顺序。

原版 `SpawnMissle()` 只把新导弹和 Overlay2 依次 BringToFront；同样适用于 targetless Bilaterus 碎片。新导弹可能位于先前特效、金币和消息之前景。`SpawnShot()` 在20个普通特效容量门槛处提前返回；成功生成才触发完整排序。`SpawnLaserShot()` 绕过该容量门槛并完整排序。`DropCoin`、`DropFood`、普通鱼类生成/购买、敌人/传送门生成、死亡对象生成等也存在显式排序边界。`Board::Update` 在暂停时先返回，故暂停的基础 Widget 更新不应触发该次常规排序。

实际生产代码：

- `NativeDynamicDraw.ts`：将 Overlay2 和自最近一次完整排序后附加的菜单按钮、targeted 导弹、targetless 碎片映射为持久尾层。每个临时对象的 `drawRank` 表示当前相对顺序；Overlay2 自身保存 rank。完整排序清除临时 rank；首次解锁追加；生成投射物追加后再移动 Overlay2；纯删除不重排其余对象。每次追加对存活尾层重新编号，避免无限增长的序列号。
- `Tank1Model.ts`：把上述逻辑接入真实生成方法、接受/拒绝特效门槛、食品、金币、鱼类/敌人及尸体生成和有效 Board Update 的源排序边界。购买时已有菜单先参与排序，后续解锁的按钮仍为新附加对象。
- `Board.ts`：已排序菜单依旧通过 PopLib 内联绘制；临时投射物从固定类别位置移除，只在持久尾层绘制一次；新菜单与 Overlay2 一起按 tail rank 遍历。`NativeChildHitOverride` 与实际绘制共用 `nativeSlotSettled` 判断，替代新模式中依靠 Widget 更新次数猜测的恢复逻辑。
- `RunSnapshot.ts`：新模式保存 `nativeDrawOrder.drawRank`、菜单临时 rank、导弹/碎片的 `nativeMissile.drawRank`。校验模式、字段、有限整数边界0..8192、唯一性以及所有临时投射物必须早于 Overlay2。删除遗留的 rank 间隙允许存在。旧模式拒绝新字段。仍为 Web version 1 JSON 格式；实验 RNG 算法标记区分 schema 适用模式。
- `NativeRandom.ts` / `src/index.ts`：新增 `makeNativeDynamicDrawRandom`，双 MTRand 算法、消耗顺序和之前已验证的行为不变。旧 Held-Draw 存档仍加载为旧模式，不自动升级。

**有意选择的 Web 存档语义**：保留精确的 Web 中间事件绘制顺序。真实 C++ 的 `Board::LoadGame` 最后会执行完整排序；本轮不宣称二进制原版存档兼容、原版加载后的逐层一致，也不将旧存档猜测成新的历史 tail。

## 3. 真实源码排序专项

每种编译器144组脚本、4176个事件后绘制行、53208个身份顺序标记：

| 编译器 | 匹配行 |
|---|---:|
| GCC | 4176/4176 |
| Clang | 4176/4176 |

固定20份原版参考文件的规范化LF和原始 SHA-256。参考端实际提取并执行 Board::AddGameObject、SpawnMissle、SpawnShot、SpawnLaserShot、DropCoin、MakeAndUnlockMenuButton、SortGameObjects、Missle::IsTargetless 及 WidgetContainer 增删、排序、DrawAll 等真实函数。叶对象构造、MenuButtonSetupNoVT、绘制等采用身份记录 fixture，不执行原版运动、音效或资源加载。脚本中的删除只执行真实 Widget 删除及对应列表移除，隔离实际 Missle::Remove 的附加特效；真实 Web removeNativeMissile 在专项测试中验证容量拒绝/接受的两种后果。暂停脚本参考端隔离源码的早返回，Web 端实际调用暂停的 UpdateFrame。第一轮 GCC fixture 编译因缺少两个未进入的 GameModes 常量而失败，补充并固定相关原版头文件，最终两编译器均匹配。未修改提取的原版排序函数来消除差异。

Web adapter 通过实际模型生成方法、实际 Board/ShopButton/WidgetManager.DrawFrame 的合成图像与文本请求提取映射身份。能量球、激光、消息、Overlay2 各自多条绘制请求归并为一个对象身份；专项集成测试另行检查重复绘制。源码 oracle 只验证映射对象相对顺序，不代表原版全对象全部像素或全部输入结果。

## 4. 全部32场固定回归

使用直接父候选 Target-Clock 的归档报告、原来 batch-3 的固定事件记录，不重新运行玩家策略，不修改输入、武器升级、食物策略、关卡 seed 或运行预算。

| 指标 | 数量 |
|---|---:|
| 场景 | 32 |
| 通关 | 21 |
| UpdateFrame | 957,882 |
| DrawFrame | 319,284 |
| 指针事件 | 522,539 |
| 状态检查点 | 1,579 |
| 旧绘制请求数 | 36,374,706 |
| 新绘制请求数 | 36,374,706 |
| 绘制摘要变化 | 10/32 |

完整报告比较排除绘制命令及绘制检查点，存档哈希统一派生实验模式名并移除本轮新增的 nativeDrawOrder 和 drawRank 字段。此前父报告的完整快照哈希（保留目标动画时钟）也独立进行对照：1579/1579一致。32/32随机数调用、游戏事件、终局映射与动作统计一致。所有新完整快照哈希另行保存。

这1579个定期快照恰好都处于规范排序状态（tail 仅包含 Overlay2）。故不能单凭整局快照证明混合临时 tail 恢复正确；本轮专项实测新旧宿主的临时 rank、下一次 Draw 请求顺序及 slot 命中往返。绘制次数不变、10场绘制哈希改变。未重新执行上一阶段其他64场绘制频率组合。

## 5. 测试与回归

新增实际集成测试12/12通过，包含生成后位置、混合 tail、重复解锁/重绘/暂停、普通特效容量拒绝、激光容量绕过、真实删除效果、食品容量、购买/出生/尸体/敌人生成排序、真实 Board 导弹发射、实际命中优先级、混合 tail 存档往返、非法 rank 和旧模式验证。

所选模型/UI：440/443，通过数由上一轮428增加12。PopLib：51/51。TypeScript便携生产子集编译0错误。历史3项原断言仍保留，未出现新增失败：

- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

## 6. 仍未完成的范围

这是持久化动态绘制**尾层**，并非完全统一的实际 Widget 物理树。其余对象仍沿用映射类别绘制；原有 NativeTank4WidgetSchedule 更新调度未在本轮替换，普通对象间动态重排、皇冠鱼成长后即时顺序、完整 Bilaterus 子 Widget 顺序及任意时刻 deferred overlay 等仍有近似。按钮命中共享本轮的 settled 状态，不表示全游戏任意对象输入都来自完整物理兄弟列表。真实资源文件、图集边界、像素、完整浏览器/Pixi/GPU、原版完整 Board 连续运行仍未验收。无本机测试要求，不发布 v0.25.44。

下一轮优先核对没有伴随完整 SortGameObjects 的原版对象状态变化与 `OrderInManagerChanged`，尤其皇冠鱼成长、Bilaterus 子对象重排，再决定是否扩展当前尾层为完整持久顺序。不得把本轮 scoped 结果冒充全对象复刻完成。

## 7. 复现

先执行 `python tools/qa/native-capture-portable-build.py --winfish <Web> --poplib <PopLib>`。

源码 oracle：
`python tools/qa/native-dynamic-draw-oracle.py --native-source <WinFish-master/source> --out <新目录> --compiler g++`，另用 clang++。

固定回归：
`node tools/qa/native-dynamic-draw-replay.mjs <归档batch-3目录> <报告.json> <上一轮replay-final.json>`。

专项：
`node --test tests/native-dynamic-draw-tank4.test.mjs`。

回归选取的文件和测试输出见证据包 current/test-selection.json、current/model-regression.log 与 current/poplib-regression.log。
