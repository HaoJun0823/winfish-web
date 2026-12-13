# Breeder 迁移后契约清理 / Tank 4 实验候选

## 范围与依据

WinFish 父提交 `4c3c4d7fb3c3d006eee742c42c0cd5e2fbc7b45d`，PopLib `0783191e72fe3dbccbea80ce18942894f77f7b74` 保持不变。正式 v0.25.43 不发布、不合并。生产 `src`、依赖锁定、自动玩家、输入策略、随机种子、既有 oracle 与存档格式均未修改。选择修订已经与源代码迁移目标冲突的旧断言，而非逆向修改运行时以适配旧测试。

依据：`cbad202` 的 `docs/breeder-integration-candidate.zh-CN.md` 记录原版运动内核 scoped oracle 3228/3228；`37c46e0` 的 `docs/food-board-coupling-candidate.zh-CN.md` 记录普通 OnFoodAte 144/144、Food 1488/1488、首餐逐 tick 投影 679/679；`docs/native-protection-tank4-candidate.zh-CN.md` 记录 Breeder::DropCoin 使用旧整数 mX+5/mY+10 和普通 Adventure 无 VT 捕食保护。以上为仓库中的历史评审记录，不是本轮 C++ 重新执行。本轮附件未包含锁定原版 Breeder.cpp、Board.cpp、Food.cpp、GameObject.cpp，不能独立重跑这些 C++ 方法。既有 WebGL 和 SWTri 原版专项阻塞未解除。

## 具体改动

1. `breeder-kernel-integration`：把旧 699 改为原版迁移契约 `max(300,199)+500=800`，新增精确成长、进食动画、饥饿淡出、食物 age/removal、声音顺序断言。
2. `native-breeder-pellet`：原整数 pursuit 对照 x=0、vy=-0.3；Guppy 使用独立食物对象保持当前连续适配；VT 独立半速度测试。原越界 y=188 不可吃但进入准备动画；y=184 可吃。出生单独测试 pre-integration 整数原点及存档确定性。新增12组严格碰撞边界（四边及内侧、小数截断）。
3. `classic-breeder-pose`：校正饥饿下限，强化出生累计901、间隔不变及五帧淡出逐 tick 检查。
4. `native-pellet-eligibility`：同一真实 tick 内已过期 fade=1 不可吃、fade=2 尚可吃，食物坐标同时位于两类鱼严格矩形之内；两物种和两 fade 值均进行 JSON 恢复对照。
5. `tools/qa/breeder-contract-mutations.mjs`：将编译产物复制到临时独立目录，仅在副本上分别注入旧饥饿算法、小数追踪、错误碰撞中心、小数出生。必须同时有未改副本的指定测试通过和改动副本的同一测试 assertion failure，导入失败不计入。运行结束删除临时副本，保留日志和报告。
6. `tools/qa/breeder-first-meal-gate.mjs`：原诊断驱动四种子、两策略，完整前缀各执行两遍，保存第一次结果、SHA256、重复确定性和首次落点局部投影；seed2026 的历史目标仍是 legacy 66、above 9，观察窗201。历史契约不符返回1；重复结果或局部落点对照不一致返回2。不把新的实际 tick 偷换为旧门槛。

原四份测试完整内容和实际失败日志保存在证据包；原提交可直接查看。没有删除覆盖或使用 skip/todo。五项迁移契约变更不代表五项运行时缺陷修复。两项未闭环的首餐策略断言原封不动，继续为失败。

## 本轮实测（Web）

- 旧专项选择实际 467 项、464 通过；原两份母鱼专项本轮基线 12/15。修订后原选择扩大到 470/470；原两份 18/18。
- 增加8份不同测试文件的范围，初次 46/50；两项旧契约修订后 48/50。两个保留失败：`First-meal alternate feeding is deterministic, preserving original seed2026 legacy result`（null vs 66）；`Actual above-policy first drop and corrected reference agree without changing the player`（7 vs 9）。原完整 npm 测试全集未运行。
- PopLib 384/384；两仓库 TypeScript build 通过；四个负对照 4/4 检出。
- 首餐诊断 8/8 重复一致、8/8 首次落点局部投影一致；旧时间门槛 0/2（exit 1）。本轮 seed2026 legacy 201 tick 未进食，above tick7；非原版独立运行。
- 不改变自动玩家的两关、四种子、两策略16场矩阵：legacy 0/8，above 8/8。完整胜负与过去评审中的该范围一致，但不宣称所有历史结果字段一致；该差异未修复，不用 above 替代 legacy 发布门槛。
- 两条 Tank4 短轨迹在各自三次 CPU 恢复注入后严格 verifier 通过，Packed/RGBA 各292/292；共享图集释放4/4、缓存残留0。合成图集软件渲染，不是真实商业资源或 GPU 恢复。

## 复现

按候选 Git bundle 恢复两个同级仓库，核对 gitlink、按 lockfile 安装依赖；先构建 PopLib，再构建 WinFish。

```sh
node --test tests/breeder-kernel-integration.test.mjs tests/native-breeder-pellet.test.mjs
node --test tests/classic-breeder-pose.test.mjs tests/native-pellet-eligibility.test.mjs
node tools/qa/breeder-contract-mutations.mjs /path/to/new-negative-evidence
node tools/qa/breeder-first-meal-gate.mjs /path/to/new-first-meal-evidence
node tools/compare-breeder-feeding.mjs
```

后两份历史策略相关测试和 first-meal gate 预期仍会报告失败。`selection.json` 列出此前40份测试文件；证据中的 `checks.sh` 及日志记录实际命令范围。下一阶段应对真实 pinned C++ Food/Breeder/Board 调度及首餐输入做独立连续投影，区分旧自动玩家时机与真正运行时差异；不擅自改变游戏机制、RNG 或旧通关策略以换绿灯。
