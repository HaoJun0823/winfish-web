# WinFish Web v0.25.35 — 活动对象列表实验与拾取音效

## 基线及范围

WinFish `b87d6f0e4b97f343fbb8a86aa1e1425c7658b856`（v0.25.34），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。本轮使用用户提供的参考 C++ 源码、原版资源及上版完整 Git 仓库。正式运行时仅迁移玩家、Stinky 与 Clyde 的物品收取音效分派；动态调度和整数出生仍为独立实验。未改变原累计测试的输入、种子、覆盖条件或断言。

## 活动对象列表实验

参考 `Board.cpp::AddGameObject`（1708 起）、`SortGameObjects`（1894–2139）、`SpawnGuppy`（5209–5218）、`GameObject.cpp::RemoveHelper02`（436–455）、`Food.cpp::Remove`（229–235）及 `WidgetContainer.cpp::UpdateAll`。在准确的 v0.25.34 checkout 制作局部调度候选，补丁 `WinFish-Web-v0.25.35-live-livestock-phase.patch`。

- 使用真实 Fish、Food、Coin（幼虫适配器）对象身份维护活动列表。阶段初始顺序为 Penta、Grubber、Food、非冠级 Guppy、Oscar、Larva、Gekko、Ultra、Breeder、冠级 Guppy。
- 每个对象的更新回调结束时检查实际数组中的存活/移除标记、新注册对象及新增金币。删除当前节点时保留旧后继；新增对象触发代表性的 BringToFront 顺序。每个对象每阶段最多更新一次。
- 母鱼出生采用整数位置加(5,10)；新生鱼在活动游标允许时可当 tick 更新。旧普通金币更新阶段排除已在该阶段更新的幼虫。
- 这是局部投影而非完整 WidgetManager：每 tick 重建阶段初始顺序；不记录完整跨 tick 排列，也不逐个复刻 C++ 注册、删除、影子创建和多次重排的调用边界。宠物、怪物、尸体、普通金币仍在旧分组阶段。没有迁移完整 ZOrder、不可见对象、modal、更新树及原版 RNG。
- 五项候选专项测试全部通过（对象身份、移除未访问猎物、金币触发排序且无重复更新、实际食物和鱼更新、整数出生及恢复、幼虫独立更新）。这五项测试随实验补丁提供，不计入正式版单测。旧版出生及食物兼容断言未调整；未宣称候选全部单测通过。

## 固定入口与独立经营

使用已有合成档案及两个历史入口随机状态；重放沿用原累计 Tank4-3 操作。

| 实现 | 入口2589249766 | 入口3032591380 |
| --- | --- | --- |
| 稳定版（既有记录） | win @45599 | gameover @6644 |
| 仅整数出生（既有记录） | win @44571 | timeout @180001 |
| 整数出生+同tick更新（既有记录） | gameover @3399 | win @35480 |
| 本轮活动列表候选 | gameover @3267 | win @41137 |

本轮历史失败入口取得91次宝箱收取、1次明确 Amp 放电覆盖、8次实际放电（普通投食6、Gus投食1、主动1）；稳定入口在早期阶段失败，有1次实际放电（Gus投食）。重放完成不代表累计通关；稳定入口失败阻止候选合并。

| 独立矩阵 | v0.25.34 | 局部活动列表候选 |
| --- | --- | --- |
| 普通关卡 | 15/16 | 16/16 |
| Gekko | 8/8 | 8/8 |
| Ultra | 4/4 | 4/4 |

上述完成的实验对照共 56 场、55 次成功；候选解决普通矩阵 Bonus1-1 seed2026 的既有失败。另启动的 Breeder 后期经营聚合命令计算耗时较长，候选已出现固定稳定入口回归，故主动终止该实验（exit -15，无完整JSON）。不能据此判断该矩阵的实际胜负或将其称为关卡超时。本轮没有运行该候选的完整累计审计。保留原实验补丁，不进入正式游戏逻辑。

## 正式修复：物品收取音效

依据 `Coin.cpp::MouseDown` 606–649、`PetCollected` 770–781 和 `Larva.cpp::MouseDown` 83–89。新增 `CoinAudio.ts::classicCoinPickupSound`，供玩家收取及 Stinky/Clyde 自动收取共用：

- silver/gold/star/larva/bomb、Brinkley tier1：POINTS。
- diamond/penta-diamond、Brinkley tier2：DIAMOND。
- pearl/gekko-pearl、Brinkley tier3：PEARL。
- treasure：TREASURE；Brinkley tier4：BONUSCOLLECT。

原游戏资源清单含对应音效。正式版不改变奖励数值、金币轨迹、点击区域、Niko 通知、自动收取资格及普通 BonusRound 的组合/变调逻辑。VT 和原版随机 Points 音效选取不在本轮迁移范围。实际声卡播放、音量及听感未验证。3项新增正式测试覆盖全部物品分派、真实两种自动收取宠物及存档恢复后不重复播放/到账。

## 验证与复现

- WinFish 580/580，PopLib 44/44；原版资源326/326。
- 正式完整累计审计退出0，1240次恢复探针全部通过；所有共有结果字段与v0.25.34一致。审计在版本文字更新前运行，正式运行时相同。
- 正式独立矩阵两版各172场，各170场成功；对应的全部结果字段一致。原有失败种子仍为普通Bonus1-1 seed2026 @1810、legacy Tank4-3 seed101 @6399。共344场，4922次checkpoint检查，98614次恢复后逐tick对照。
- 单文件HTML构建成功，108模块，865键×3语言。保留框架版本、WASM、CI与三语字典。未测试原版可执行程序、真实GPU/音频或平台安装包与远程CI；没有远程推送。

复现时，正式版使用原 `npm test`、`npm run build:html` 及 `python3 tools/check_game_resources.py original.zip`。实验必须在独立的准确父提交应用补丁，并初始化匹配PopLib后构建。可运行 `node --test tests/experimental-live-livestock.test.mjs`；使用 `--replay-final-tank docs/verification/v0.25.33-baseline-campaign.json --final-tank-seed 3032591380` 重放实验入口。独立矩阵记录与两个重放见 `docs/verification/v0.25.35-*.json`。

下一步：将慢矩阵改为逐 case 可中断记录的诊断工具，拆分局部调度中的食物先行、幼虫先行、Ultra/Breeder顺序及实际注册事件。再逐步接入宠物和怪物，不为满足人工覆盖门槛修改正式规则。Classic First。
