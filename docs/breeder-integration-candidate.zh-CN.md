# Breeder 完整普通机制接入实验（基于 v0.25.43）

## 结论

实验候选，不发布为 v0.25.44。父提交 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；
PopLib `7caea613bad54483b212e101df6923251771d078` 保持不变。
本机回传的参考 Breeder.cpp SHA-256 为
`b02cf88f990e766c2a4dca8861c33c1a040ba7f3714f8ac5b3ce2b223dd7141f`。
用户的 Windows/MSVC 结果为 candidate-matched-scoped，3228/3228。
本轮重新从该原始参考文件提取、编译并执行真实函数，GCC 对照通过。
没有使用手工转录源码作为本轮验证依据。

## 实现

- `src/gameplay/BreederKernel.ts`：把 preview02 内核移入实际 TypeScript 构建，保留原方法规则，
  通过显式有界 RNG 和 Board 回调与运行时连接。普通构造六次随机抽取、运动状态、
  随机状态转换、Gumbo、分别取整的食物搜索/追踪/摄食中心、严格碰撞及活动列表遍历、
  边界与积分顺序、独立动画速率、转身等。
- `Tank1Model.ts`：普通 Breeder 使用该内核；真实摄食、死亡、成长、奖励和出生由已有 Board
  路径提供。原有普通 Fish 等物种构造与更新不迁移。实际摄食可以移除多颗，但移除时跳过
  紧接着移动到当前索引的食物。普通出生使用本 tick 之前发布的整数原点 +5/+10。
- `RunSnapshot.ts`：新增可选 swimSpeed（mVXAbs）；原存档没有该字段时第一次更新按
  trunc(abs(vx)) 建立旧状态近似，不改变导入时的快照数据。新存档恢复后逐 tick 验证。
- `tools/qa/breeder-kernel-web.mjs`：原版 oracle 的 Web 侧直接导入编译后的正式内核。
  `breeder-board-projection.mjs`：直接调用真实构造/更新/摄食方法，比对范围内字段。
  `breeder-motion-oracle.py` 是 preview02 已验证的提取器。
- 新增10项集成测试。未修改旧测试、原自动玩家、种子、成功条件或资源。

## 证据

| 项目 | 实际结果 |
|---|---|
| 本机 MSVC / preview02 | 3228/3228 |
| GCC / 编译后的 TS 内核 | 3228/3228 |
| 真实普通构造投影 | 36/36 |
| 真实无食物运动投影 | 1392/1392 |
| 真实追踪/摄食投影 | 782/782 |
| 新接入测试 | 10/10 |
| 选取四份原有模型测试 | 15/19 |
| 同一自动玩家 Tank 4-3 legacy | 基线 3/4，候选 0/4 |
| 同一自动玩家 Tank 4-3 above | 基线 4/4，候选 4/4 |

投影用例 2210 条是 3228 组输入中有实际普通 Board 映射的部分，不能累加为全新独立用例。
真实模型计数器已经执行，而 native harness 的计数回调为记录式 no-op；投影输入针对这个
阶段做明确的 pre-counter 调整。出生、实际食物成长、特殊食性等没有被假装成 native no-op
一致。计数及排除条件见 `breeder-board-projection.mjs` 和独立 JSON 报告。

旧测试失败四处：连续食物坐标近似、原单餐接触近似及分数出生测试、最后一帧淡出食物的
旧位置构造（新母鱼嘴在 407，不进入 y=411 的食物）、above seed2026 的旧首餐 tick=9。
未删除或调整这些断言。它们既是预期改变的证据，也是整体门槛未通过的证据。

基线及候选的实际 `Tank1Model.ts`、`RunSnapshot.ts` 及其依赖都用 TypeScript 5.8.3 编译到
临时 dist。缺少 poplib-web/PixiJS 完整依赖，两个完整模型图的 TS 诊断相同（仅转递到 UI 的
类型错误），新内核单独 strict 检查退出0。模型 JS 可正常执行。为运行原 `runLevelMatrix`
和 `traceFirstMeal`，临时 dist/index.js 仅作真实模型模块的再导出；未改变测试驱动、没有模拟
游戏机制、未交付这个入口。基线的八场结果与 Windows run-002 每个结果字段完全一致。
此次没有通过完整 npm build，也未运行全套620项、完整累计审计、真实浏览器、完整原版程序。
不能将局部测试视为正式版本通过。

## 首餐和回归定位

同种子2026、同原诊断驱动、201 tick窗口：legacy 首餐 66 -> 未发生，above 9 -> 8。
候选首次 legacy 落点(369,315)、delay26与诊断参考一致；above(364,292)、delay0亦一致。
真实原版运动内核正确，不等于当前 Web 的 Food 更新、落点、完整随机流和 Widget 调度都已
正确。不能据此证明 legacy 策略在完整原版是否一定失败，也不应把 above 替换为发布的通过标准。
继续调查必须补充实际参考 Board.cpp、Food.cpp、GameObject.cpp、Fish.cpp 及相关头文件，
重点核对 Food 的整数发布坐标、投食延迟、可食用生命周期和更新顺序。

## 接入限制

普通 Board 下使用现有 Web 有界 RNG，而非 native PRNG 完整算法；虚拟/指定体型构造只在
隔离内核覆盖，原 VT 运行时未替换。未实现普通模型缺失的购买气泡可视副作用（核内保留其
随机抽取）；普通模型没有特殊命名鱼 Speedy、Voracious、Invisible 的完整状态。
现有 Hunger/死亡和 OnFoodAte 成长/声音等使用真实 Web 副作用，不等同于完整 C++ 函数验证。
整数 widget 原点取 Web 当前世界坐标的截断，不宣称迁移完整 Widget 发布时序。
候选对普通 potion/death 安全分支继续沿用 Web 处理，特殊食性不在 oracle 之内。

## 本机复现

从准确基线创建独立分支，应用交付的 patch，PopLib 保持原提交。不要直接替换发布版本。
在完整依赖环境构建后运行：
```
npm run build
node --test tests/breeder-kernel-integration.test.mjs
python tools/qa/breeder-motion-oracle.py native --native-source "参考WinFish/source/WinFish" --out "native-breeder-001" --compiler cl.exe
node tools/qa/breeder-kernel-web.mjs native-breeder-001/inputs.jsonl kernel-output.jsonl
python tools/qa/breeder-motion-oracle.py compare --native-run native-breeder-001 --web kernel-output.jsonl --out kernel-comparison.json
node tools/qa/breeder-board-projection.mjs native-breeder-001
node tools/compare-breeder-feeding.mjs
```
原测试和矩阵保留原断言，预期会报告上述差异。本轮已经有真实回归失败，
不需要为确认相同失败重复执行全量矩阵。待补齐原版相关文件、确认跨对象调度后再修改候选。
Classic First。
