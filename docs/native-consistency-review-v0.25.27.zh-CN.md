# WinFish Web v0.25.27 — 累计随机状态诊断与 Bonus Adventure 入口重放

## 基线与范围

WinFish `75ac2414c8104ad6181a5fdc863c9f36ae839f2a`（v0.25.26），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。本轮重新读取用户提供的参考源码、游戏资源和上轮 Git 仓库。正式版不改 gameplay runtime、不替换随机算法、不改存档结构。新增开发诊断工具，保留语言字典、WASM、发行 CI 和未合并实验。

## 随机状态诊断

- `tools/campaign-random-trace.mjs`：观测原累计审计的 LCG（1664525、1013904223，uint32）；记录关卡入口状态、总抽样次数、每个区间的抽样次数与首尾各16个值、最多16个可观测的外部状态重置样本。重置到相同状态无法从观察值区分；不是所有抽样调用点或完整随机数磁带。
- `tools/compare-campaign-random.mjs`：按关卡标签与出现次数对齐边界，报告相应入口的状态、总抽样差及区间抽样差。额外重试不能当作相同的游戏路径。
- `tools/bonus-adventure-replay.mjs`：提取既有累计测试 Bonus Adventure 1-1 的真实界面输入过程（选择Niko、Vert、Presto，Presto变为Vert，投食、收钱、买蛋）。正常累计仍使用原断言；只有显式诊断重放会报告失败而不把它当作全量审计异常。
- `tools/check_game_resources.py`：新增 `--campaign-trace`、`--replay-bonus`、`--bonus-seed`。不加参数时沿用普通完整审计。追踪文件采用临时文件+重命名方式更新；重放不能覆盖输入。初次采集的JSON末尾多了字面反斜杠n，已纠正生成器并在归档时仅去掉该后缀、重新序列化；内容的真实随机状态和结果未修改。最终CLI再次实测通过。

参考源码 `WinFishApp.cpp` 244 行创建 `MTRand(Rand())`，`SexyAppFramework/MTRand.cpp` 的 Next 取31位值、整数区间取模。当前Web审计采用既有LCG而非原版MT。追踪不冒充原版逐调用的随机数对照，也不将现有虚拟商店的MT实现替换进冒险玩法。

## 重新运行完整累计实验

正式基线是 v0.25.26，Gekko候选则在其准确父提交 `884f7e1d137addf6dae50e9ab28adee6dc7cdc05`（v0.25.25）应用归档 `WinFish-Web-v0.25.26-gekko-motion-candidate.patch`。两套构建使用相同框架、原资源、原累计脚本的种子和玩家逻辑，新增相同追踪。v0.25.26 与 v0.25.25 的原累计结果本已完全一致；此次不是把候选直接叠加到v0.25.26。未修改候选源代码以适应失败。

| 入口 | 稳定版 RNG | Gekko 实验 RNG |
| --- | ---: | ---: |
| Tank3-2 | 1919677554 | 1919677554 |
| Tank3-3 | 3688414931 | 197264729 |
| Bonus Adventure 1-1 | 917740712 | 2417801937 |

第一次可观测关卡入口差异在Tank3-3，实验版在该区间多抽样30次。区间包含前一关、界面过渡及当前关卡构造，不能将30次全部归因于某个Gekko函数。正式基线完整审计退出0；Gekko实验再次在原 Bonus Adventure 1-1 gameover 断言退出1。

## 交叉重放

在原累计流程进入Bonus Adventure前保存测试档案的内存storage条目以及selector、board-entry随机状态。所有数据来自原有自动测试的虚拟Player档案，不读取用户浏览器资料。重放使用原资源的ClassicGame、RecordingRenderer、WidgetManager及完全相同的Bonus操作，重新构造选择界面，然后恢复记录的随机状态。不修改鱼的位置、饥饿、金钱或通关条件。

以同一稳定版测试档案，交换两个入口随机状态：

| 实现 | RNG=917740712 | RNG=2417801937 |
| --- | --- | --- |
| 稳定版 | win @2480, drops49 | gameover @1992, drops33 |
| Gekko实验 | win @2480, drops49 | gameover @1992, drops33 |

第五场使用实验版自己的测试档案及原入口状态，精确复现gameover @1992、drops33。两个成功场景结尾 RNG 3792432195、存活鱼2、金额690；三个失败场景结尾 RNG 3032040081、存活鱼0、金额1050。所有五次重放的开局、Presto变身后、每600次循环采样以及最终记录，与各自原累计轨迹的状态、阶段抽样数、首尾样本及细节相等。快照SHA256覆盖现有run graph，不包含未挂载snapshotState的审计随机闭包；原始RNG状态另列，不将快照哈希误当作全局状态哈希。

该对照证明：**对于本次特定Bonus失败，在两套代码及选定测试档案下，入口RNG状态足以复现通关或失败**。无需再跑完整前序关卡即可研究这个失败。不能据此证明完整Gekko迁移在其他种子、其他关卡或原版游戏正确。正式版仍不合并Gekko实验，不删旧累计断言，不引入人为种子重置作为生产修复。诊断重放退出0仅表示完成运行，必须查看outcome。

## 使用方式

在已构建且正确安装PopLib依赖的仓库中：

```bash
python3 tools/check_game_resources.py /path/to/original.zip --campaign-trace campaign.json
node tools/compare-campaign-random.mjs baseline.json candidate.json
python3 tools/check_game_resources.py /path/to/original.zip --replay-bonus campaign.json --campaign-trace replay.json
python3 tools/check_game_resources.py /path/to/original.zip --replay-bonus campaign.json --bonus-seed 2417801937 --campaign-trace replay-failure.json
```

可直接使用本版归档的 `docs/verification/v0.25.27-baseline-campaign.json` 作为重放输入。上述命令需本地原游戏资源；项目不包含商业素材。重放只覆盖该Bonus关卡至结束，不继续进行后续贝壳奖励及其他模式。全量审计仍是原命令。需要逐调用/任意关卡重放时，后续应再扩展入口捕获和操作记录。

## 验证及限制

- WinFish 526/526（新增4项诊断单测），PopLib 44/44。新增测试核对4096次LCG抽样、有限样本窗口、外部状态重置、重复关卡标签、非法状态及哈希。
- 原版资源326/326，完整稳定版累计审计退出0，1435次存档恢复探针全部通过。与v0.25.26相比，所有共有累计结果字段一致，包含绘图命令探针、通关、经济结果及存档恢复。
- 重新验证的Gekko实验累计退出1（失败记录保留），5个交叉重放全部完成且匹配对应原始轨迹。最终CLI另执行一次成功重放及非法seed拒绝。
- 本轮没有重新执行完整独立标准/弱武器战斗矩阵；正式版没有改动玩法源码。累计追踪在最终版本文字更新前启动，之后单测、HTML构建及CLI重放使用最终版本。
- 单文件HTML构建成功（105模块、865键×3语言）；未运行真实原版程序、真实GPU/音频、平台安装包或远程CI，未远程推送。
- 下一步可从固定Bonus失败入口研究自动玩家策略与普通Guppy摄食、对比初始饥饿和食物可达性；再将入口诊断扩展到Breeder和地面怪物实验，逐步建立完整动态Widget调度对照。Classic First。
