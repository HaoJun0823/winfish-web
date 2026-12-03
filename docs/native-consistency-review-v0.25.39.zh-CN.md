# WinFish Web v0.25.39 — Gekko 饥饿动画与 Breeder 摄食判定

## 基线和交付范围

WinFish `7dabea0129c832532043432371e9b5973926c618`（v0.25.38），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。以用户提供的原版参考 C++ 源码、原游戏资源及上一版完整 Git 仓库为依据。正式运行时只补全 Gekko 饥饿外观的淡入和淡出状态；不改变鱼类运动、食物轨迹、奖励、随机调用、存档结构及原有玩家测试策略。两份物理候选均未合并。

## 正式修复：Gekko 饥饿状态转换

`Gekko.cpp::Hungry`（139–155）调用 `UpdateHungerAnimCounter` 和 `UpdateHungerCounter`，`OnFoodAte`（46–60）通过 `UpdateHungerStateIfWasHungry` 更新饥饿动画；`DrawGekko`（425–439）以 `mHungerAnimationTimer * 255 / 5` 绘制饥饿外观叠层。`GameObject.cpp` 303–337 定义进入饥饿时计时1→5→0、退出时5→0，564–570 定义饥饿可见条件。

现有 Web `advanceClassicHungerPose` 和 `fadeClassicHungerAfterMeal` 已用于 Guppy、Oscar、Ultra、Breeder。本轮让 Adventure/Time Trial/Challenge 的 Gekko 共用它们，移除原来的专用单向递减；复用已有 `hungerWasVisible` 和 `hungerFade` 字段及 `drawClassicGekko`。进入阈值的5帧叠层alpha为51、102、153、204、255；下一tick进入稳定饥饿行。完全进入饥饿后进食，叠层从255逐帧降至0。旧版Gekko淡出存档可沿原方向继续。保留现有普通模式适配，不声称迁移 VT 饲养次数、命名鱼、屏保或歌曲对饥饿判定的全部规则。未改变 Gekko 的幼虫接触、寻路、Speedy/Voracious、食物奖励或更新顺序。

新增3项正式测试：真实状态淡入及绘制alpha、正常进食淡出、淡入/旧淡出快照恢复。既有4项 Gekko 饥饿测试全部通过。正式累计审计全部共有结果字段与上一版一致。

## Breeder 专属摄食碰撞候选

参考 `Breeder.cpp::CollideWithFood` 991–1029：整数中心为 int(x+40), int(y+35)，目标为已发布整数 Food 坐标，实际接触严格 x∈(foodX,foodX+40)、y∈(foodY,foodY+35)，预备区域 x∈(foodX−15,foodX+55)、y∈(foodY−5,foodY+40)。Guppy 的 `Fish.cpp::CollideWithFood` 1237–1277 则使用 int(x+40), int(y+40) 与更窄横向范围。现行 Web Adventure 的 Breeder 仍沿用 Guppy 接触矩形。

独立候选仅更换 Breeder 接触矩形、碰撞中心、目标原点整数化；保留已有目标选择、饥饿条件、食物资格过滤、追踪、每tick单次摄食限制及食物更新顺序。因此不是完整原版 Breeder 迁移（原源码 vector 移除/循环、特殊食物资格及动态 Widget 调度仍未处理）。准确父提交 v0.25.38，补丁 `WinFish-Web-v0.25.39-breeder-contact-candidate.patch`，已验证 git apply --check。

种子2026首次摄食，原 legacy 输入在 tick0 将食物放于(369,315)，delay26。tick65 母鱼位置(353.65625,372.1875)，食物(369,411)，delay0；Guppy 判定中心(393,412)在区域内，而 Breeder 中心(393,407)在区域上方。两版位置相同但进食动画计时也已不同（旧14，候选0）。旧版在66 tick进食，候选在201 tick观察截止前无首餐。此处食品已开始淡出但未移除，现有资格过滤仍允许摄食；不在本轮修改。above输入则分别在9与8 tick完成首餐。

| 策略 | 历史正式基线 | 候选 |
| --- | ---: | ---: |
| legacy | 3/4 | 0/4 |
| above | 4/4 | 4/4 |
| 总计 | 7/8 | 4/8 |

候选 legacy 四个种子17、101、2026、65537分别在914、32138、408、1335 tick结束；above四场分别在25645、25276、27894、27982 tick通关。八场均有完整逐场记录，240次checkpoint通过，无进程错误或超时。基线通过数引用既有稳定 Breeder 矩阵，本轮未重新跑该基线8场聚合。首次摄食两策略、两个实现均实际重跑。碰撞候选新增失败，未执行完整候选累计审计，不合并。

## Larva 先行候选及五入口交叉重放

参考 `Board.cpp::SortGameObjects` 的 Larva 先于 Gekko 置前顺序；独立候选仅将现有幼虫 tick 移至 Gekko 之前，排除后续普通金币阶段重复更新。保留现行 Coin 幼虫适配、Ultra/Breeder顺序及其他全部运行时。准确父提交 v0.25.38，补丁 `WinFish-Web-v0.25.39-larva-first-current-candidate.patch`。

本轮 Gekko 独立8/8通关（基线亦8/8），但累计流程首次记录的边界随机状态差异在 Tank3-3：3688414931→2123808498，相对累计抽样差−19。该区间包括上一关及过渡，不据此断言每一次抽样的具体来源。新候选在 Tank4-3 五次尝试耗尽，累计退出1，原断言保持不变。与 v0.25.36 历史候选不同，本次未抵达 Bonus Adventure，无法继续验证此前 Bonus 失败入口。

| 真实捕获尝试 | picker RNG | 候选 | 未修改 v0.25.38 重放 |
| --- | ---: | --- | --- |
| 1 | 234579702 | gameover @3215 | 完全一致 |
| 2 | 434612498 | gameover @10071 | 完全一致 |
| 3 | 1210574191 | gameover @3364 | 完全一致 |
| 4 | 2263267614 | gameover @3492 | 完全一致 |
| 5 | 2919903018 | gameover @3158 | 完全一致 |

五场均重放完成，结果字段和完整观测（含有效快照哈希、Amp输入、早期状态）与候选原累计记录相同。因此上述五次失败可仅由该捕获入口复现，不需在 Tank4-3 本地引入新幼虫调度。不能由此断言该候选整体无缺陷或全部因果步骤已证实。保持累计失败门槛，不合并候选、不修改重试或随机种子。

## 正式验证

- WinFish 605/605（新增3项）、PopLib 44/44；原版资源326/326。
- 完整正式累计审计退出0，1293次存档恢复探针通过，全部共有结果字段与 v0.25.38 一致。正式运行时构建与累计测试相同（随后更新版本元数据）。最终 npm test 与 npm run build:html 成功。
- 实际重跑两组正式独立矩阵：普通15/16与15/16、Gekko8/8与8/8；合计48场、46次通关、1110次checkpoint。普通矩阵全部字段一致；Gekko仅traceHash改变（新增饥饿外观状态），其余所有对应字段相同。普通Bonus Adventure 1-1 seed2026 @1810既有失败保持不变。其余四组完整矩阵未在本轮重跑。
- 未合并候选单独归档：Breeder 8场，4胜，240次checkpoint；Larva Gekko对照16场16胜，710次checkpoint；Larva累计失败，额外5场真实入口重放完成。不能将候选结果混计为正式版本通过数。
- 单文件HTML构建成功，108模块、865键×3语言。框架、WASM、三语言目录、发行CI和商业资源分发边界保留。未运行原版可执行程序逐帧对照、实际GPU/音频、EXE/APK或远程CI；未远程推送。资源解码环境曾打印与本任务无关的spreadsheet warmup警告，正式资源审计退出0。

## 复现与下一步

使用自备原版资源与已构建的仓库，执行 `npm test`、`npm run build:html`、`python3 tools/check_game_resources.py original.zip`。候选应在独立且准确的 v0.25.38 checkout 应用各自补丁，不要叠加或应用至正式版。

```
node tools/trace-breeder-first-meal.mjs --seed 2026 --feeding-policy legacy stable-repo candidate-repo
python3 tools/check_game_resources.py original.zip --replay-final-tank docs/verification/v0.25.39-larva-campaign.json --final-tank-attempt 1 --campaign-trace replay.json
```

第二条在稳定运行时可验证相同失败入口；诊断退出0表示完成重放，并不表示游戏获胜。全部记录见 `docs/verification/v0.25.39-*`。

下一轮重点应是 Food 淡出期间的资格、Breeder 首餐接触与食物落点/更新顺序的组合验证，以及 Tank3-2 幼虫更新首次行为分歧。暂不尝试通过更换随机种子来改善累计成绩。Classic First。
