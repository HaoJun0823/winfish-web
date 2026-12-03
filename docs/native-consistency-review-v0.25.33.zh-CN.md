# WinFish Web v0.25.33 — 累计 Tank 4-3 入口重放与整数出生诊断

## 基线及范围

WinFish `15699fdd1b817d080fd9831580159126eb6e6be6`（v0.25.32），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。重新读取原参考源码、原游戏资源及上一版 Git 仓库。正式运行时未修改（仅版本文字及生成的build-info变化）；本版是开发诊断工具升级。保留三语字典、WASM、发行工作流、既有游戏规则和未合并的物理实验。不更改原累计玩家动作、重试限制、随机种子及断言。

## 整数出生候选

`Breeder.cpp:891` 调用 `SpawnGuppy(mX+5,mY+10)`，`Board.cpp:5209–5218` 接受整数坐标、创建并注册鱼和影子、排序游戏对象。本轮在准确v0.25.32 checkout 只将普通出生位置改为截断母鱼坐标再加(5,10)，没有同时复刻整个动态Widget调度。补丁 `WinFish-Web-v0.25.33-birth-current-candidate.patch` 通过 git apply --check，不合并至正式版。旧兼容出生单测的预期保持原样；没有宣称候选通过全部单测。

完整累计审计重现 Tank4-3 @180001 timeout。候选最终余额3578665、蛋0、宝箱1778、明确放电0、已购Oscar与Ultra。首次可观测关卡入口随机状态差异在4-2（稳定3684917764 vs 候选1199036073）；该区间包含前一关及构造、过渡等，不断言所有抽样差异均由单一出生事件产生。

## 新诊断工具

- `tools/final-tank-replay.mjs`：提取原累计Tank4-3/4-4/4-5的同一操作循环，使用真实ClassicGame、Board、WidgetManager、RecordingRenderer。去掉新增的三个可选观察调用后，循环与旧源码逐行一致。原全量审计仍由外部执行原有通过条件及重试。
- 启用 `--campaign-trace` 时捕获Tank4-3宠物选择前的合成测试档案storage条目、picker RNG状态、开局快照哈希、原玩家放电门槛、每600 tick采样及充能间隔变化。记录实际输入前的门槛，不用原玩家discharges计数代替实际放电。all表示原门槛全满足且显式计数<1；allExceptFish不限制该计数。maxFishWhenOthers只在其余条件同时满足时采样。
- `--replay-final-tank` 从捕获档案重建宠物选择界面，只重放首个捕获的4-3尝试。可显式用 `--final-tank-seed` 覆盖picker入口状态。诊断退出0表示完成重放，检查outcome及coverage，不代表完整累计审计通过。默认完整审计仍是原测试。
- RNG及有效存档哈希分开记录（测试LCG闭包不具备snapshotState）；终局依法不可captureRun，终局只记标量状态、RNG、明确放电计数，snapshot=null。第一次追踪尝试在稳定版获胜时误调用captureRun导致观察器报错，已修复并新增终局单测；随后完整稳定版审计重新运行退出0。没有降低存档验证要求。
- 所有档案均为原自动审计合成Player数据，不读取用户私人存档。未实现任意关卡、任意中途tick或原版MT随机流的完整重放。

## 固定入口交叉重放

| 实现 | 稳定入口 picker=2589249766 | 候选入口 picker=3032591380 |
| --- | --- | --- |
| 稳定版 | win @45599，coverage=true | gameover @6644 |
| 整数出生候选 | win @44571，coverage=true | timeout @180001 |

相同档案的两种picker状态构造出的board入口RNG分别为3661584054、3658200420。四场均使用稳定版合成档案，另第五场使用候选自己的档案及候选入口。稳定自己的重放、候选自己的重放、候选用稳定档案但候选入口的重放，与各自原累计观察完全一致（包括有效快照哈希、阶段采样、放电变化及终局标量）。

候选超时期间其余条件同时满足10818次，此时最多11条普通鱼（原主动门槛12）；全门槛从未满足。充能间隔3000→8200对应26次实际放电，观察记录亦26次，但显式玩家放电为0。没有进一步记录每次触发的输入调用来源，不将所有这些激活一概归于金币或投食。稳定自己的入口有9次实际放电、1次显式计数；候选在稳定入口有8次实际放电、1次显式计数。入口随机状态与候选运行时行为都影响结果，不能把超时单纯归因于RNG，也不能以高余额证明关卡必然可通关。两套实现均在稳定入口成功，不代表所有种子均可通关。

## 独立经营候选验证

| 场景 | 当前稳定 | 整数出生候选 |
| --- | --- | --- |
| 普通关卡 | 15/16 | 15/16 |
| Breeder 后期经营 | 15/16 | 14/16 |
| Ultra 经营 | 4/4 | 4/4 |

共72场独立测试，67场成功。候选解决legacy Tank4-3 seed101原失败（6399 tick），但新增seed17 @3222、seed65537 @3282失败。普通Bonus1-1 seed2026 @1810仍为共有失败。两版所有实际checkpoint相等性检查通过，共2346次。独立结果与完整累计不支持合并整数出生候选。保留原实验并明确其准确父提交。

## 使用方法

已构建仓库，使用自己的原游戏资源：

```bash
python3 tools/check_game_resources.py original.zip --campaign-trace campaign.json
python3 tools/check_game_resources.py original.zip --replay-final-tank campaign.json --campaign-trace replay.json
python3 tools/check_game_resources.py original.zip --replay-final-tank campaign.json --final-tank-seed 3032591380 --campaign-trace replay-candidate-seed.json
```

可直接使用 `docs/verification/v0.25.33-baseline-campaign.json`。输入输出不得为同一文件；两个重放模式互斥，指定seed须为uint32。要复现候选物理行为，必须在独立准确v0.25.32 checkout 应用对应补丁并构建，同时复制本版三个诊断脚本；不把实验补丁直接应用于新正式版。完整数据见 `docs/verification/v0.25.33-*.json`。

## 验证与限制

- WinFish 565/565（新增4项），PopLib 44/44。新增单测验证只读、门槛统计、实际放电与显式计数的区别、存档恢复观察一致性及终局不保存。三种非法CLI组合另经实际调用验证拒绝。
- 原资源326/326，完整正式累计退出0，1240次恢复探针全通过。全部共有结果字段与v0.25.32完全一致。最终版本文字更新及空白清理不改变被测运行时。
- 五次固定入口重放全部完成，结果如实记录（2胜、1次游戏结束、2次超时），并通过上述三项轨迹一致性对照。单文件HTML构建成功，107模块、865键×3语言。
- 本轮未重跑标准/弱武器/Gekko独立矩阵；正式游戏运行时未变。未执行原版程序逐帧对照、真实GPU/音频、EXE/APK等平台构建、远程CI或远程推送。
- 下一步利用该固定入口进一步观测每一次Amp点击来源、出生及捕食阶段，对比原版动态排序和更新语义。不要为满足特定自动覆盖门槛而改写正式游戏机制。Classic First。
