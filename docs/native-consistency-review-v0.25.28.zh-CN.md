# WinFish Web v0.25.28 — 固定入口摄食诊断与普通鱼图像过渡

## 基线与范围

WinFish `df5d2fdd122b0fdf918ce84346de88692cf2a8fc`（v0.25.27），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
本轮使用用户原有 C++ 参考源码、原游戏资源和上轮 Git 仓库。框架、WASM、三语字典、发行工作流和资源分发边界不变。保留此前未合并实验。正式改动限于普通鱼图像状态与绘制；不迁移随机算法、摄食碰撞、生成坐标、饥饿阈值或经济。

## 固定失败入口实验

复用 v0.25.27-baseline-campaign.json 的合成测试档案和 Bonus Adventure 入口状态。沿用同一真实 ClassicGame / Board / WidgetManager 输入路径、Niko/Vert/Presto 选择和 Presto 变身 Vert。原有累计测试采用 legacy，不修改通关断言、种子、操作次序或重试要求。新策略只允许显式诊断重放。观察器以对象引用分配鱼与食物编号，记录投食、摄食次数增量、食物移除及死亡事件，不改变模型属性，不额外抽取随机数。对于同 tick 移除的食物及摄食鱼，记录可能关联而非声称唯一因果；removedWithoutMeal 表示同 tick 无摄食增量的移除，不等同于所有未吃食物数（结束时仍可能有食物）。旧测试失败在诊断记录中保留。

四种策略的偏移以鱼精灵左上角为原点：
- legacy：x+25、y+18，饥饿值<490；
- above：x+30、y-5，饥饿值<490；
- forward：x+30、y-20，饥饿值<490；
- earlyAbove：x+30、y-5，饥饿值<560。
均保持原点击范围裁剪及一次投食容量；不调整游戏实体、玩家钱或 RNG 状态。

| RNG | 策略 | 结果 | Tick | 投食 | 摄食 | 无摄食移除 | 死亡 |
| --- | --- | --- | ---: | ---: | ---: | ---: | ---: |
| 917740712 | legacy | win | 2480 | 49 | 12 | 37 | 0 |
| 917740712 | above | win | 1734 | 12 | 12 | 0 | 0 |
| 917740712 | forward | win | 1683 | 12 | 12 | 0 | 0 |
| 917740712 | earlyAbove | win | 1654 | 16 | 11 | 4 | 0 |
| 2417801937 | legacy | gameover-or-pause | 1992 | 33 | 6 | 26 | 2 |
| 2417801937 | above | win | 1700 | 12 | 12 | 0 | 0 |
| 2417801937 | forward | win | 1729 | 12 | 12 | 0 | 0 |
| 2417801937 | earlyAbove | win | 1855 | 15 | 12 | 3 | 0 |

失败入口 RNG=2417801937：原策略第二次成功投食后，食物在偏低位置且经过26 tick 可食用延迟，最终在底部淡出移除。两条鱼在 tick1911、1992 分别因饥饿1→0死亡，各摄食3次。仅改变投食位置的 above/forward 策略均12次投食12次摄食且无死亡。该结果表明这一特定失败可由更稳健的自动投食策略避免；不能推导原版程序的对应轨迹，也不能排除其他真实摄食物理差异。未以诊断策略替代正式累计测试玩家，未合并 Gekko 或其他物理候选。

v0.25.28 最终构建再次执行两个入口的 legacy 和 above，共4次。所有逐次投食、摄食、移除、死亡记录和结束结果与 v0.25.27 相同；视觉字段改变可能导致存档哈希变化，因此不要求整个快照哈希相同。

## 正式视觉修复

| 编号 | 原版源码依据 | 实施 |
| --- | --- | --- |
| CM-71 | `GameObject.cpp::UpdateHungerAnimCounter`、`UpdateHungerCounter`、`UpdateHungerState`（303–339），`UpdateHungerStateIfWasHungry`（689–694） | `ClassicFishPose.ts`：普通 Guppy、Oscar 在既有饥饿递减前更新图像计数；递减到304时设置渐入方向及计数1；之后1..5，下一次归零；吃饱后从5递减至0。沿用 `hungerFade`/`hungerWasVisible` 存档字段。后者此前未使用，现表示原版 mHungerShown 过渡方向，而不是上一帧饥饿可见值。没有改变饥饿数值和食物资格。 |
| CM-72 | `Fish.cpp::GetImageToDraw`（1595–1603），`Oscar.cpp::DrawFish` | 普通鱼的 TURN / EAT / SWIM 只由转向及捕食动画决定，不再将 Speedy 计时大于50当作 Voracious 叫声。原版 Voracious 特殊鱼状态尚未实现。 |
| CM-73 | `Fish.cpp::DrawFish`（1017–1100），`Oscar.cpp::DrawFish`（185–235） | `drawClassicSwimmer`：保持源图集、帧、行和镜像，按整数半宽偏移计算成长动画目标矩形；饥饿过渡叠加同帧图集，alpha=floor(timer*255/5)。星形古比鱼不缩放，base alpha155，过渡加法光 alpha=floor((5-timer)*200/5)，稳定不饥饿时200。恢复绘图状态。 |

本轮只对 Adventure 普通 Fish 与 Oscar 接入饥饿图像过渡，不迁移其他物种（Gekko 保留此前单向过渡）、VT 特殊色、隐形、Voracious、ScreenSaver、完整宠物及 Widget 调度等特殊分支。奥斯卡普通状态没有成长动画；复用统一绘制适配。现有存档格式不变；新旧版本对此视觉字段的含义可能不同，未进行真实旧版程序读新档测试。原版 C++ 的整数偏移公式已保留，浮点舍入仍使用 JS double。未增加随机数调用。

## 复现命令

在已经构建的仓库中使用用户自己的原游戏资源：

```bash
python3 tools/check_game_resources.py original.zip --replay-bonus docs/verification/v0.25.27-baseline-campaign.json --bonus-seed 2417801937 --feeding-policy legacy --campaign-trace legacy.json
python3 tools/check_game_resources.py original.zip --replay-bonus docs/verification/v0.25.27-baseline-campaign.json --bonus-seed 2417801937 --feeding-policy above --campaign-trace above.json
```

`--feeding-policy` 仅用于重放；不加该参数默认 legacy。诊断退出0表示完成记录，不保证胜利。归档的逐次记录见 `docs/verification/v0.25.28-*feeding*.json`。

## 实际验证

- WinFish 535/535（新增9项）；PopLib 44/44。单测包含普通鱼图像选择、渐入/渐出、实际摄食及恢复、星形发光、整数成长矩形、图集命令/绘图状态、诊断点击与只读观察器。
- 原资源326/326；完整累计审计退出0，1435次存档恢复探针全部通过。仅两个共有结果字段变化：liveRunResult.backupBytes 11229→11227，runProbes.maxBytes 69444→69435。其余共有字段包括原视觉探针统计、经济、通关与得分均一致。
- 8次基线投食诊断（7次胜利、1次已知失败），4次最终构建重放（3次胜利、1次已知失败）；4次对应摄食记录完全一致。
- 最终单测与单文件HTML构建成功：106内嵌模块、865键×3语言。累计审计在最终版本字符串更新前开始，玩法源码相同；最终版重新完成单测与4次诊断重放。累计审计环境出现既有 artifact_tool 初始化警告，但随后完整资源验证和审计正常退出0。
- 未重新运行完整标准/弱武器独立遭遇矩阵。本轮没有进行真实 GPU、音频试听、原版程序逐帧对照、EXE/APK等平台安装包构建或远程 CI。未推送远程仓库。没有宣称原版完整鱼类状态机一致。

## 下一步

利用新的摄食诊断区分其他候选失败的输入策略与真实逻辑回归。优先构建 Breeder 固定入口投食重放和原版更新顺序的最小可验证模型，再评价完整整数坐标、出生与地面怪物实验。继续 Classic First。
