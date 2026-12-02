# WinFish Web v0.25.29 — Breeder 图像过渡与后期关卡投食诊断

## 基线和范围

WinFish `2eba9569c00fbae2f9fb83cd5c985a8239eca483`（v0.25.28）；PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。重新读取用户提供的参考 C++ 源码、原游戏资源和上一版 Git 仓库。框架、WASM、三语字典、发行工作流、资源分发边界不变。正式改动只涉及 Breeder 的图像状态与绘制，不改变摄食判定、移动、繁殖计时、出生坐标、经济、随机数算法和存档结构。

## 参考源码与正式视觉实现

| 编号 | 参考源码 | 实施 |
| --- | --- | --- |
| CM-74 | `Breeder.cpp::HungryLogic` 739–758 行，`OnFoodAte` 531–602 行；`GameObject.cpp::UpdateHungerAnimCounter`、`UpdateHungerCounter` | 复用已有 `ClassicFishPose` 饥饿过渡；饥饿值递减到304时开始渐入，1..5 后归零；脱离饥饿状态时从5递减至0。仅更新已有 `hungerFade`、`hungerWasVisible` 字段。沿用Web现有入侵判定及普通食物逻辑，不宣称已恢复全部原版饥饿逻辑。 |
| CM-75 | `Breeder.cpp::DrawBreeder` 1100–1155 行 | 成长矩形以原版的80px有符号偏移计算：growth>3时 factor=(10-growth)*.5/7+.7，否则 factor=1+growth*.2/3；offset=trunc((factor-1)*80)。目标矩形 x-offset、y-offset、80+2*offset。原版实际使用80而非普通Guppy的40，不擅自改成常规比例。 |
| CM-76 | `Breeder.cpp::GetRowToDraw` 1157–1166 行 | 转身优先（size*3+1），游泳size*3，普通捕食size*3+2，饥饿捕食size+9。淡出或渐入叠加独立的饥饿图集行，透明度 floor(hungerFade*255/5)。保留同帧、镜像与目标矩形，恢复绘图状态。 |

`drawClassicBreeder` 供 Adventure Board 使用。Breeder成长及饥饿计数原本已存在，故不新增存档版本。未移植特殊色、隐形、Voracious、ScreenSaver 或全部原版 Widget 更新次序；VT动画适配保持不变。参考源码的80px偏移表现仍需实际画面验收。

## 首餐诊断扩展

扩展 `tools/trace-breeder-first-meal.mjs`：支持 `--seed` 及 `--feeding-policy`，默认仍是种子2026和legacy。复用 v0.25.28 的4种策略，不修改原累计玩家。对准确历史父提交9d2fa8e（v0.25.23）及两份独立实验补丁、当前正式候选进行4×4×4共64次前缀诊断。

所有测试在第201 tick首次入侵时截止。63次完成首次摄食；唯一未完成者是完整摄食实验、seed2026、legacy。首餐前缀成功不等同于完整关卡通关。

| 版本/候选 | legacy 成功 | above 成功 | forward 成功 | earlyAbove 成功 |
| --- | ---: | ---: | ---: | ---: |
| 历史基线 | 4/4 | 4/4 | 4/4 | 4/4 |
| 完整摄食 | 3/4 | 4/4 | 4/4 | 4/4 |
| 整数追踪 | 4/4 | 4/4 | 4/4 | 4/4 |
| 正式候选 | 4/4 | 4/4 | 4/4 | 4/4 |

完整摄食候选seed2026：legacy前201 tick无首餐；above第8 tick、forward第13 tick、earlyAbove第8 tick首次摄食。历史基线及正式候选相应为66、9、14、9 tick。说明改进投食位置可避免此次早期失败，不代表所有物理改动正确。

归档 `v0.25.29-first-meal-matrix.json` 包含全部64次汇总与实际投放记录，`v0.25.29-first-meal-seed2026.json` 保存该种子16次完整逐tick前缀。其他种子的完整轨迹未重复打包，可以按命令复现。

## 完整后期独立经营对照

新增 `tools/compare-breeder-feeding.mjs`（`npm run verify:levels:breeder`）：正常 Tank4-3、Tank4-4 开局，四种子17/101/2026/65537，两种投食策略。沿用既有独立经济/战斗玩家，按实际API购买食物、母鱼、Oscar、Ultra、升级、蛋。Tank4-3 使用宠物3/13/16，沿用独立经济策略，**不要求**原 `tank4-final.test.mjs` 的Amp放电覆盖条件；因此是补充独立经营测试，不替代历史正常行动或累计测试。每600次循环核对存档反序列化结果。

| 实现 | legacy（4-3 / 4-4） | above（4-3 / 4-4） |
| --- | --- | --- |
| 历史基线 | 2/4、4/4 | 4/4、4/4 |
| 完整摄食实验 | 0/4、0/4 | 3/4、4/4 |
| 整数追踪实验 | 2/4、2/4 | 4/4、4/4 |
| v0.25.28 | 2/4、4/4 | 4/4、4/4 |
| v0.25.29 | 2/4、4/4 | 4/4、4/4 |

历史对照48场，正式基线与新版对照32场，共80场，61次胜利、19次游戏结束；3794次checkpoint相等性检查。所有失败如实保留，不当作测试通过。改进投食后完整摄食仍有 Tank4-3 seed17 @6477 的游戏结束。整数追踪在above全部8场成功，但legacy仍有新增失败。两者继续作为未合并实验，不修改旧种子、旧玩家或累计通关要求。

当前正式基线和新版均14/16通关，两个失败均为原投食策略Tank4-3的基线已有失败。对应的32场独立结果比较，只有包含视觉字段的 `traceHash` 改变，通关时间、经济、覆盖计数和checkpoint次数不变。该测试不是原版可执行程序对照。

## 复现

需要已构建仓库和正确的PopLib子模块。历史实验须各自在准确的 v0.25.23 checkout 应用原归档补丁，不叠加到 v0.25.29。

```bash
npm run verify:first-meal
node tools/trace-breeder-first-meal.mjs --seed 2026 --feeding-policy above
npm run verify:levels:breeder
node tools/compare-breeder-feeding.mjs /path/to/compiled/parent /path/to/compiled/candidate
```

新策略仅用于上述显式诊断，不进入正式游戏逻辑。旧 `compare-level-matrix.mjs` 默认策略及阈值保持原样。

## 正式版验证

- WinFish 542/542（新增7项），PopLib 44/44。新增测试覆盖成长偏移、3种尺寸各姿势行、真实摄食与成长、饥饿渐入/渐出、绘制矩形/透明度/状态恢复、存档恢复、首餐策略和非法参数。
- 原资源326/326，完整累计审计退出0，1435次存档恢复探针全部通过。与v0.25.28所有共有累计结果字段完全一致，包括通关、经济、得分、绘制命令探针与存档体积统计。
- 累计审计在最终版本文字更新前启动，最终正式玩法代码相同；最终版本重新完成完整单测、HTML构建及独立关卡对照。
- 单文件 HTML 构建成功：106内嵌模块、865键×3语言。
- 未重新运行完整标准/弱武器战斗矩阵，未执行原版可执行程序逐帧对照、真实浏览器GPU/音频、平台安装包构建或远程CI；没有远程推送。

## 下一步

优先复现完整摄食候选在above策略下的Tank4-3 seed17 @6477失败，区分早期摄食、后续食物链、战斗及经济轨迹；使用独立分支逐一验证碰撞与出生位置。Gekko、Food顺序、地面怪物实验仍保留，尚未合并。继续 Classic First。
