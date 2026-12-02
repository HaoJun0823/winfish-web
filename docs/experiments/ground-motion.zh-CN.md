# 地面怪物运动迁移实验（未合并）

- 完整地面候选：基于 v0.25.18 (`84587a66cc52b4e281289e8ef11971c02fec9a21`)，文件 `WinFish-Web-v0.25.19-ground-motion-candidate.patch`。
- Destructor 单物种候选：基于 v0.25.19 (`0e0f118afac41c1a6f721d576d2b9364f067551c`)，文件 `WinFish-Web-v0.25.20-destructor-motion-candidate.patch`。
- 两个补丁均已在对应基线检验可应用，正式 v0.25.20 不加载这些实验代码。请在独立 worktree / clone 使用，不能直接叠加到当前版本。

上一轮实际累计审计：
1. 完整候选的 Tank 4-1 在第 18784 tick 首次通关，但 `bred=false`；`oscarBought=true`, `breederDrawn=true`, `petDrawn=true`, `won=true`。覆盖断言不通过。
2. Destructor 单物种候选原有及新增测试通过，但后续累计 Bonus Adventure 1-1 出现 gameover。保留原有断言，不改变种子或放宽通过条件。
上述两次累计失败来自前一轮实际运行；本轮重新构建两个候选，重新运行独立遭遇矩阵及 Destructor 聚焦测试，未重新运行两个候选的完整累计审计。

```bash
git worktree add --detach ../winfish-ground-test 84587a66cc52b4e281289e8ef11971c02fec9a21
# 在对应目录中初始化正确的 PopLib 子模块，再 git apply 对应补丁并构建。
```

矩阵入口：`npm run verify:battles`（当前版本）。
多目录对照：`node tools/compare-battle-matrix.mjs /path/to/baseline /path/to/experiment`。
各目录需已构建 dist 且具备对应框架依赖。脚本报告各个遭遇的结果；运行成功不等同于所有战斗都 clear，需检查 JSON outcome。
