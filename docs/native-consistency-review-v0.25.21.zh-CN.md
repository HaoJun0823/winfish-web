# WinFish Web v0.25.21 — 鱼类积分起步及多种子独立关卡验证

## 基线

- WinFish Web `a2e2bfb6233ee68aad7dccd21f126f6827e35027`（v0.25.20），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 重新读取用户提供的参考 C++ 源码及游戏资源。本轮未修改框架、商业资源分发、WASM、三语字典和客户端发行 CI。

## 鱼类运动与动画

| 编号 | 原版依据 | 实现 |
| --- | --- | --- |
| CM-52 | `Fish.cpp::Update` 433–530 | 新 `FishMotion.ts` 提取购买入场计时与垂直速度衰减、按精确带符号 vx 的沉降、预积分边界裁剪、临近左右边界减速及最后速度积分。保留普通鱼已有行为，保持动画与积分的调用次序。 |
| CM-53 | `Fish.cpp::Update` 457–469、514–517；`Ultra.cpp::Init` | 当鱼的 yMax 小于321时，在裁剪之前 y 减去 .25；Adventure Ultra 的 yMax=310，xMax=480，恢复该上浮量，右边减速改为 `x > xMax-5`（475）。不在积分后重复裁剪。 |
| CM-54 | `Fish.cpp::FishUpdateAnimation` 1381–1388；`Ultra.cpp::FishUpdateAnimation` 458–465 | 普通游泳计数器达到20时直接重置0，不保留溢出的余数。Adventure 与 VT 普通游泳分支共用 `nextOrdinarySwim`。保留现有速度快慢采样，未迁移 `mVXAbs` 的完整状态。 |

本轮只提取最后积分阶段，Adventure 鱼仍以连续 x/y 作为物理坐标，渲染时使用整数位置。尚未将鱼类碰撞、寻食、全部随机游荡、Speedy 特殊速度、Wadsworth 位移及逐 widget 调度重构为完整原版双坐标。Ultra 上浮/减速改变真实轨迹，未照搬其他未核实的物种参数。VT 普通游泳计数修正不改变其现有速度尺度和特殊物种动画。没有新增存档字段；既有连续坐标可保持。两份未通过旧累计审计的地面怪物实验仍不进入正式代码。

## 独立关卡矩阵

`tools/compare-level-matrix.mjs` 使用正常模型构造器开局；四个关卡分别运行四个固定种子17、101、2026、65537。独立运行，不继承前面关卡的 RNG 和经济状态；通过实际 API 操作，不直接修改鱼的成长、钱、解锁或入侵计时；没有重试或筛选种子。处理原有教程警告、贷款和救援入口。每600次循环做一次 checkpoint 序列化与恢复相等性检查；不同于独立战斗工具，此处没有逐tick镜像推进。关卡结果与出生、购买等覆盖标志分开记录。

| 关卡 | v0.25.20 | v0.25.21 |
| --- | ---: | ---: |
| Tank 1-1 | 4/4 | 4/4 |
| Tank 1-2 | 4/4 | 4/4 |
| Tank 4-1 | 4/4 | 4/4 |
| Bonus Adventure 1-1 | 3/4 | 3/4 |
| 总计 | 15/16 | 15/16 |

两版 Tank 4-1 的所有4个种子均满足繁殖事件及母鱼和古比鱼共存覆盖。两版 Bonus 1-1 均有 seed2026 在1810 tick gameover。保留失败记录，不以此断言原版 BUG，也不掩盖测试玩家的局限。两版关卡结果除 checkpoint 轨迹哈希外一致，每版193次恢复检查。不是旧累计审计的替代品，不含真实绘制检查。

## 弱武器战斗矩阵

原八类标准遭遇定义保持不变。增加 `--stress` 八类遭遇，八个固定种子，三条鱼、武器等级2、50美元初始余额、普通食物容量1、每3或5 tick执行一批动作；每次最多1800 tick。初始条件为人工控制场景，不是实际完整关卡开局。一次动作批次可以包含多个攻击操作，并非严格的人类单次点击间隔；低初始余额主要是控制条件，战斗期间没有长期经营和升级策略。所有失败、超时及存活结果均写入 JSON，不保证任何输入都能通关。

| 矩阵 | 样本 | 清除威胁 | 恢复检查 | 恢复后逐tick对照 |
| --- | ---: | ---: | ---: | ---: |
| v0.25.20 压力场景 | 64 | 64 | 564 | 31717 |
| v0.25.21 压力场景 | 64 | 64 | 564 | 31717 |
| v0.25.21 标准场景 | 64 | 64 | 323 | 17590 |

压力场景两版结果仅 traceHash 改变；标准场景与上一版归档相比也仅 traceHash 改变。新生鱼状态、动画计数与整个 checkpoint 的变化可以影响哈希；相等的通关用时和存活统计不证明所有内部状态相等。标准场景仍按原有定义测试，压力场景没有 Ultra，不能用其结果评价 Ultra 的长期经济影响。

运行方式：
```bash
npm run verify:battles
npm run verify:battles:stress
npm run verify:levels
node tools/compare-battle-matrix.mjs --stress /path/to/baseline /path/to/candidate
node tools/compare-level-matrix.mjs /path/to/baseline /path/to/candidate
```
对照目录需预先构建并能解析匹配的 PopLib 依赖。脚本正常退出表示完成运行和恢复断言；请查看 outcome，不能把退出码0解释为所有关卡胜利。所有原始数据归档于 `docs/verification/v0.25.21-*.json`。

## 完整累计验证

- WinFish 489/489（新增7项），PopLib 44/44。
- 原版资源326/326，累计审计退出码0，存档恢复探针1371次全部通过，真实资源图集绘制命令探针统计与 v0.25.20 一致。未新增真实GPU截图。
- 全部原有种子、通关玩家、重试限制及通过断言不变。累计审计在更新版本号前执行，使用最终相同玩法源码；随后最终版本完成完整单测及HTML构建。
- 本轮13个共有累计字段变化：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, liveRunResult, postgameResult, runProbes, tank4FinalResults, tank4FinalRetries, tank4Results, trialResults, virtualResult。Tank 4-2 用时23886→23829；Tank 4-3 从第二次通过变为首次，Tank 4-4 从首次变为第二次通过，Tank 4-5 34279→38943 tick。Tank 4 Time Trial 102415→91835分，Challenge 1922→884分。累计贝壳11747→11047，实际 VT 养护收益仍为60。完整变化见 `v0.25.21-cumulative-delta.json`，并非所有经济或通关结果与旧版一致；不能据单次累计随机轨迹推断实际游戏难度增减。
- 单文件HTML构建成功，104模块、865键×3语言；保留原WASM和许可证。

## 限制及下一阶段

本轮开始鱼类最终积分迁移，而不是宣称完整鱼类物理已经一致。下一阶段可增加包含 Ultra 和低资源经济过程的独立遭遇与关卡，再逐个拆分鱼类世界/显示坐标与捕食判定。独立关卡矩阵也能用于定位之前地面运动候选的失败，但本轮没有重新执行它们。真实原版可执行程序对拍、真实GPU/音频、平台安装包与远程CI未运行，未远程推送。继续 Classic First。
