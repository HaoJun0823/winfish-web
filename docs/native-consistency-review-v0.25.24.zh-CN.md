# WinFish Web v0.25.24 — Breeder 追踪中心与摄食迁移实验

## 基线

WinFish `9d2fa8ecc8565d09f9c0ddae8102ab25ecd8a033`（v0.25.23）；PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。读取用户提供的参考 C++ 源码及原版资源。保留框架、语言字典、WASM、原有平台 CI 与资源分发边界。

## 正式实现

| 编号 | 源码 | 本轮稳定范围 |
| --- | --- | --- |
| CM-64 | `Breeder.cpp::HungryBehavior` 770–858；`Fish.cpp::HungryBehavior` 1109–1200 | Breeder 追踪中心为 (40,45)，普通 Guppy 为 (40,40)。两者原版追踪加速度相同。正式 Adventure 仅采用向下5px的追踪偏移，仍用连续食物坐标及旧排序、碰撞适配。 |
| CM-65 | `Breeder.cpp::CollideWithFood` 991–1048；`Fish.cpp::CollideWithFood` 1237–1295 | 提取 `pelletFeedingContact`，将虚拟鱼缸既有两类严格摄食矩形统一为共享函数，参数和行为不变。按中心差值：Guppy 吞食 x(-15,15),y(-15,20)，准备 x(-30,30),y(-20,25)；Breeder 吞食 x(-20,20),y(-20,15)，准备 x(-35,35),y(-25,20)。 |
| CM-66 | `Breeder.cpp::DropCoin` 860–899；`Board.cpp::SpawnGuppy` 5209 | 确认参考源码使用已发布整数位置+5,+10生成后代。整数出生实验未通过旧覆盖要求，正式版保留连续出生位置，不改变繁殖计时、经济和存档。 |

`pelletPursuitDelta` 是已测试的原版整数追踪参考函数，目前未接入正式 Adventure。原版碰撞存在遍历期间移除食物、列表变化等行为；本轮没有迁移这种多次吞食/跳过后续元素的调度细节。普通鱼食物资格、snot、出生保护、VT exotic diet、完整双坐标、Speedy/Voracious 及 Breeder 专属游荡仍沿用当前适配。没有新增存档字段。

## 实验与保留边界

完整候选加入 Guppy/Breeder 食物整数坐标、Breeder 碰撞矩形及整数出生位置：505项既有单测仅501通过，Tank2-3 @3181 全部鱼死亡，Tank4-3/4-4/4-5 均 @408 游戏结束。取消普通 Guppy 整数迁移后 Tank2-3 通过，后期三关仍失败；取消 Breeder 专属追踪偏移但保留碰撞和出生时亦失败。不能据此判断原版有误，尚需核对食物生成、碰撞及更新次序。

仅整数出生候选重现 Tank4-3 在500000 tick 超时：金额9999999、蛋0、出生5414、宝箱5385、Amp放电0，Oscar/Ultra已购买、蛋已解锁。旧自动玩家要求一次Amp放电才购买蛋。诊断只增加失败统计，确认覆盖条件不足，而非简单认定原版玩法无法通关。

第二个候选只迁移 Breeder 整数食物追踪：510项单测和累计审计均通过，但独立 Tank4-4 从4/4降至2/4（seed17 @912，seed65537 @4885 游戏结束）。拒绝该候选。正式版再缩小为连续食物坐标下5px追踪偏移。

两份未合并实验补丁和说明存放 `docs/experiments/`，针对准确 v0.25.23 基线，均经 git apply --check 验证。不得直接叠加到 v0.25.24。保留整数追踪候选累计及独立矩阵证据于 `docs/verification/v0.25.24-integer-pursuit-*.json`。此前地面怪物候选未重新运行或合并。

## 正式版验证

新增5项测试：整数参考追踪、两类严格摄食矩形、实际 Adventure 连续坐标/VT 速度尺度、保留兼容碰撞和出生位置、食物资格及60 tick存档镜像恢复。WinFish 510/510，PopLib 44/44；原版资源326/326，累计审计退出码0，存档恢复探针1271次全部通过，原有资源绘制命令探针统计一致。

正式版及基线各24场独立完整关卡，均23/24胜利，唯一共同失败 Bonus Adventure 1-1 seed2026 @1810。普通矩阵15/16，Ultra经营4/4，地面怪物4/4，共1171次checkpoint恢复相等性检查。没有重新运行完整标准/弱武器战斗矩阵。本轮的独立结果不能证明所有种子均通过，也不能替代原版可执行程序对照。

| 累计项目 | v0.25.23 | v0.25.24 |
| --- | ---: | ---: |
| Tank4-1 tick | 11598 | 13738 |
| Tank4-2 tick | 28256 | 24550 |
| Tank4-3 尝试次数 | 2 | 5 |
| Tank4-4 尝试次数 | 1 | 2 |
| Tank4-5 tick | 34161 | 37962 |
| Tank4 Time Trial | 91330 | 46325 |
| Tank4 Challenge | 917 | 973 |
| 累计最终贝壳 | 11359 | 9013 |

全部12个共有字段变化：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, postgameResult, runProbes, tank4FinalResults, tank4FinalRetries, tank4Results, trialResults, virtualResult。VT实际养护收益保持60。虽然正式累计审计通过，Tank4-3 重试次数增加、Time Trial 得分显著下降仍是需要跟踪的负面信号。没有调整原有种子、玩家、重试或断言；不能从单次累计轨迹推断真实难度，更不能称作全面行为一致。完整数据和差异均归档。单文件 HTML 成功构建，104模块、865键×3语言。

## 下一步及限制

优先核对食物生成时的整数坐标、落速与延迟、Breeder 独立碰撞及新生鱼坐标；复用已保存实验定位首次饥饿死亡，不盲目迁移整个状态机。跨关卡随机状态重放、普通鱼完整双坐标、Psychosquid射击及地面怪物完整迁移仍未完成。未运行原版可执行程序、真实GPU/音频、平台安装包或远程CI；没有远程推送。继续 Classic First。
