# WinFish Web v0.25.36 — 独立对象更新顺序与存档零值

## 基线与交付范围

WinFish `41270d2f819a7987cb3ba0bb5f54d21261b2251e`（v0.25.35）；PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。本轮重新使用用户提供的原版参考源码及资源，在独立 checkout 中分别测试 Food、Larva 和 Ultra 的相对更新顺序。正式版迁移 Ultra 先于 Breeder 的分组更新顺序，并修复快照零值表示；未合并 Food、Larva 先行、整数出生或完整活动列表候选。新增逐场经营验证工具。原玩家、种子、通过条件和累计断言均保持不变。

## 三项拆分实验

`Board.cpp::SortGameObjects`（1894 起）的参考源码将 Penta、Grubber、Food、Guppy、Oscar、Larva、Gekko、Ultra、Breeder 依次置前，随后还有特殊鱼及冠级鱼分支。结合 WidgetContainer 活动列表语义，制作三份相互独立的补丁。这里只测试普通 Adventure/Time Trial/Challenge 的相关分组位置，不宣称完整原版动态调度。

| 候选 | 实验范围 | 结果 |
| --- | --- | --- |
| Food 先行 | 在普通鱼之前更新食物，其他阶段不动 | 固定入口两个均通过；独立经营失败增加，不合并 |
| Larva 先行 | 在 Gekko 前更新幼虫；后续金币阶段不再重复更新幼虫 | 独立 Gekko 8/8；完整累计 Bonus Adventure 1-1 game over，不合并 |
| Ultra 先行 | Ultra 组与 Breeder 组交换位置，其他阶段不动 | 完整累计通过；独立矩阵无新增失败，正式合并 |

准确父提交均为 v0.25.35。补丁分别为 `WinFish-Web-v0.25.36-food-first-candidate.patch`、`WinFish-Web-v0.25.36-larva-first-candidate.patch`、`WinFish-Web-v0.25.36-ultra-first-candidate.patch`，均通过 git apply --check。第三份是已采用的独立变更，不应再叠加到 v0.25.36。Food 与 Larva 保留为未合并候选。

### 固定入口

| 实现 | 2589249766（稳定入口） | 3032591380（历史入口） |
| --- | --- | --- |
| v0.25.35（历史记录） | win @45599 | gameover @6644 |
| Food 先行 | win @40268 | win @40456 |
| Ultra 先行 | win @46245 | gameover @6644 |

上述四场新重放均完成，胜利场景满足原明确放电覆盖。Food 先行在 Tank4-3 四个种子、两种投食策略共8场中原始记录4胜、3次 gameover、1次存档严格比较失败。修复下述零值问题后，该失败场景单独复测通关；因此对应8个条件合计5胜、3次 gameover（非一次完整修复后矩阵）。基线为7/8。新增失败分别是 legacy seed2026 @4767、legacy seed65537 @3217、above seed17 @3294。未运行 Food 候选完整累计审计。Larva 候选独立 Gekko 8/8，但完整累计在后期 Bonus Adventure 1-1 失败。Ultra 候选独立 Tank4-3 7/8，原 seed101 legacy @6399 失败保持不变。

## 存档零值规范化

在 Food 先行、seed101 legacy 的实际独立经营过程中，@19801 出现 `captureRun(restoreRun(JSON.parse(JSON.stringify(snapshot))))` 严格比较失败。独立复现定位到 Sylv 显示 x 为 JS `-0`，而 JSON round trip 后为 `0`。连续 worldX 仍正常，原版 C++ 整数坐标不存在带符号的零值区别。

`RunSnapshot.ts` 在数值及 petId codec 通过原有类型、有限数、范围等验证之后统一返回正零。编码和解码都采用同一表示；不会改写活动对象，也不改变存档版本、随机状态或非零数值。注意这不是声称所有 JS IEEE-754 值都能无损 JSON 表达，而是明确统一合法零值的保存语义。专项测试包含真实坐标、嵌套记录、旧内存快照、60 tick 恢复比较及非法数值拒绝。Food 候选 seed101 单独采用此修正重测，win @35274，59次 checkpoint 全通过。其余新增经营失败仍阻止合并。

## 逐场经营记录

`tools/level-case-journal.mjs` 使用原 `runLevelMatrix` 及既有 case/seed/policy 定义。每场独立子进程，支持 suite、case、seed、policy 筛选和进程超时。JSONL 独占创建并逐记录同步，记录 header、start、result、footer。已有结果不会被覆盖；进程超时或断言错误不当作游戏内超时。若父进程被终止，未匹配的 start 表示未完成；不自动恢复或续写旧日志。CLI 成功表示全部子任务产生结果，不意味着每场游戏通关。

```bash
npm run build
node tools/level-case-journal.mjs . --suite breeder --case 4-3-breeder --seed 101 --policy legacy --output result.jsonl
npm run verify:cases -- . --suite gekko --output gekko.jsonl --timeout-ms 60000
```

第二个命令中的输出路径必须不存在。新增5项专项测试；另实际执行1ms进程超时和重复路径拒绝检查。工具保存真实失败结果，未修改原测试的断言。

## 正式验证

- WinFish 590/590（新增10项：5项记录工具、4项零值、1项 Ultra/Breeder 更新顺序）；PopLib 44/44。最终实际发布 checkout 重新运行完整单测、HTML 构建。孤立 Ultra checkout 初次 HTML 单测因 PopLib dist/LICENSES 未复制而失败；补齐匹配框架后单项复测通过，最终 checkout 全套590项通过。
- 两个完整累计审计退出0：codec-only 1240次恢复，全部共有结果字段与 v0.25.35 一致；Ultra+codec 1293次恢复，326/326资源。正式运行时两份相关源文件与已审计候选逐字一致，随后仅更新版本及文档。
- 正式版 Tank4-3 第4次尝试成功（49710 tick；前三次分别在2560、9337、3156 tick失败）；4-4 首次成功36383 tick；4-5 首次成功41974 tick。旧版分别为45599、28111、34187 tick，4-4 有一次重试。新版本的累计4-3有明显稳定性负向信号；选择合并是基于源代码相对顺序、原有限重试累计断言通过及独立矩阵没有新失败，并不是声称经营性能全面改善。
- 共有累计变化字段：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, postgameResult, runProbes, tank4FinalResults, tank4FinalRetries, tank4Results, trialResults, virtualResult。原有视觉反馈统计相同。所有实际恢复探针通过。
- 两版各172场独立对照，各170次成功。普通15/16、Breeder15/16、Gekko8/8、Ultra4/4、标准64/64、弱武器64/64。两个既有失败种子不变。普通、Gekko、两种战斗的全部对应结果字段相同；Breeder/Ultra 经营轨迹变化。共344场，4917次 checkpoint 检查，98614次战斗恢复后的逐tick对照。
- 单文件HTML构建成功，108模块，865键×3语言。保留WASM、框架、CI及原版资源分发边界。未运行原版可执行程序逐帧对照、真实GPU/音频、平台安装包构建或远程CI，没有远程推送。

## 下一步

优先用新逐场日志及累计入口追踪 Ultra/Breeder 顺序改变后的早期经营差异，尤其4-3新增的三次累计重试；拆分 Food 延迟递减与位置积分的作用，记录 Larva 先行如何影响跨关 RNG 状态。不要以调整人工覆盖门槛、跳过失败种子或忽略严格存档断言替代机制验证。Classic First。
