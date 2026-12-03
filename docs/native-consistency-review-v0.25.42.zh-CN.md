# WinFish Web v0.25.42 — 底栖鱼动画与持续维护

## 基线

WinFish `119ea29c1cf11add8fb5c7e81632611e3ec80025`（v0.25.41），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
维护者已说明项目早已发布。本轮修正上一轮首次发布候选的定位，继续 Classic First
持续完善。保留 v0.25.41 启动器可靠性修复、QA 档案、实机验收步骤和质量门槛。
不判断远程最新版或声称本轮已发布。

## 正式运行时改进

### Penta / Grubber 行走动画

参考 `Penta.cpp::UpdateAnimations` 522–548 和 `Grubber.cpp::UpdateAnimations`
487–523。使用已有 `swim`、`frame`、`eat` 字段，新增共用 `advanceClassicGroundPose`：

- VX > 1：20 tick 周期正向播放，帧索引 timer / 2。
- VX < -1：20 tick 周期反向播放，负值按原周期回绕。
- 0 < VX <= 1：40 tick 周期正向播放，帧索引 timer / 4。
- -1 <= VX <= 0：40 tick 周期反向播放。静止不是保持上次朝向的分支。
- Grubber 若进入更新时 eat > 0，先递减，再计算 9 - floor(eat / 2)；
  即使递减到0，该 tick 仍保留最后一帧9，下一 tick 恢复原行走相位。

仅替换普通 Board 模式的动画时钟，不改变速度、位置积分、寻食目标、经济或随机调用。

### 捕食与饥饿外观

`Grubber.cpp::CollideWithFood` 370–401 在实际接触范围之外另有较宽的准备区域，
当进食计时为0时可启动20 tick动作；实际吞食未开始动画时设置12。
Web 普通 Grubber 增加准备动作，保持已有连续坐标适配和原吞食条件，
不移植整数碰撞中心、原版完整猎物资格或多对象调度。

`GameObject.cpp` 303–337、`Grubber.cpp::HungryLogic` 274–287、
`Penta.cpp::HungryLogic` 275–288：两类地面生物均更新饥饿过渡计时。
复用已有 `advanceClassicHungerPose`，进入阈值时按五 tick 叠层淡入。

`Penta.cpp::OnFoodAte` 167–182 在恢复饥饿后调用
`UpdateHungerStateIfWasHungry`；Web 同样启动五 tick 淡出。
所给 `Grubber.cpp::OnFoodAte` 161–180 虽读取 hungry 状态，却没有调用该函数，
故保留它不主动启动新淡出的不对称行为，不判断为已经复现的原版 BUG。

### 绘制

`Penta.cpp::DrawPenta` 360–391、`Grubber.cpp::DrawGrubber` 525–563：
`drawClassicGroundFish` 使用原图集、整数显示原点、无镜像、正常图层以及饥饿叠层。
Penta 行0/1；Grubber 正常移动0、进食1、饥饿移动2、饥饿进食4。
Grubber 过渡叠层始终用第2行，即使当前底层为进食动作。
alpha = trunc(timer * 255 / 5)，绘制后恢复图形状态。
未迁移 zombie、Voracious、特殊命名鱼、隐身效果的所有分支。
Adventure、Bonus Adventure、Time Trial、Challenge 共用此普通 Board 路径；
VT 永久鱼仍为现有独立实现，其静止相位和最后摄食帧仍待核对。
存档结构没有变化，旧存档保留已有计时字段，首次新动画更新后进入新相位。

## 实际验证

新增7项测试：四速度分支、最后摄食帧及行走相位、真实模型饥饿淡入和存档恢复、
Penta 实际星币摄食及奖励、Grubber 捕食准备、源码不对称淡出行为、图集行及绘制状态。
WinFish 620/620、PopLib 44/44，单文件 HTML 构建成功（109模块、865键×3语言）。

六组矩阵全部重新运行：

| 矩阵 | 完成/成功 | 快照检查 | 相比 v0.25.41 |
| --- | --- | ---: | --- |
| 普通关卡 | 16 / 15 | 194 | 所有结果字段相同 |
| Breeder经营 | 16 / 15 | 840 | 所有结果字段相同 |
| Gekko经营 | 8 / 8 | 361 | traceHash |
| Ultra经营 | 4 / 4 | 174 | 所有结果字段相同 |
| 标准战斗 | 64 / 64 | 323 | 所有结果字段相同 |
| 弱武器战斗 | 64 / 64 | 564 | 所有结果字段相同 |

共172场170次通关或清场；2456次快照检查、49307次恢复后逐tick战斗对照通过。
历史失败 Bonus1-1 seed2026 @1810 和 legacy 4-3 seed101 @6399 均保持原样。
Gekko矩阵仅 traceHash 改变，符合 Grubber 动画字段变更；其它结果完全一致。
没有为通过测试更改既有自动玩家、种子或断言。

完整原版资源累计审计退出0，326/326资源定义、15项AU解码及1293次恢复探针通过。
所有共有累计结果字段与v0.25.41完全相同。正式版没有新的累计失败。

## 维护路线与边界

新增 `docs/maintenance-roadmap.zh-CN.md`，按可核验工作包跟踪原版差异，
明确已经发布的项目与尚未实机验证的本地提交并非一回事。
README、旧首次发布建议及实机说明同步校正。
后续继续研究 Breeder 完整运动、Gekko 与 Larva 生命周期、Zorf 与 Nimbus 食物交互，
也继续处理实际用户体验问题。未合并的候选不计入完成项。
本轮未再次启动当前环境已知不能可靠运行的 Chromium，未实际验证 GPU、音频、
原版可执行程序、平台构建或远程 CI。未创建 Tag，未远程推送。
保留商业资源分发边界、三语言、WASM、框架及 CI。
