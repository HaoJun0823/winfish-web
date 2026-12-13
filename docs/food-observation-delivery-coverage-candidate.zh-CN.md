# Food 观测重放投递覆盖与实际帧边界校验

父候选 cf48e65126bd511f5a6c8b924ad685648c1804c9；PopLib 不变。
正式稳定版 v0.25.43 不变。本轮仅修改QA、测试和说明，不修改生产算法、
存档结构、原自动玩家、默认投食、原首餐gate及历史失败断言。

## 实际复现

以父候选实际便携C++夹具归档（8帧，858次完整Food回调）为基础，明确
标注fixture的两种变异数据。精确父工具实际运行：
- 插入一条已附着活Food的Widget update投递，但没有对应状态/读值/完成记录。
  父工具退出0、matched-scoped，858次局部及连续重放全部匹配。
- 将完整首个Food回调（update/before/mode/published）一起错误标记为step2，
  但仍位于step1状态边界之前。父工具退出0、matched-scoped。

新版第一项报告859次投递、858次完整回调、缺1次，局部858/858匹配、
连续854匹配/4跳过、无运动差异，总体incomplete/退出1。
第二项在实际观察时钟边界拒绝，退出2。未改变原始fixture或生产代码。

## 新合同

inspect-food-trace.py 对已附着活Food记录Widget update事件，按构造世代
与before-update严格配对。报告widgetDeliveries、unpairedFoodDeliveries、
deliveryCoverageComplete、lifetimesWithoutDeliveredUpdate和每世代覆盖。
无投递的生命周期不自动当作缺失，因为Food可能先被外部移除；已实际投递
却无回调观察只认定为证据缺口，不推断原版必须执行运动（可能早退）。
compare-food-update-order.py 复用同一份覆盖数据，不重复扫描推断另一套。

replay-food-observations.mjs 在缺口之后停止对应世代连续重放，仍允许
其他对象及后续合法局部单步比较；终点缺口也阻止matched-scoped。
有明确运动差异时保留different，不用证据缺口掩盖差异。
分别报告firstDifference及firstCoverageGap。

增强观察时钟门禁：实际ready、before-action/action/after-action、
连续frame state闭合边界必须有序。Food状态/模式/母鱼摄食记录
必须位于当前开放frame、已提交action所在输入边界、正确between或startup。
已有add/update/meal/remove配对的phase/step/ordinal检查保持。
不改变schema1/foodTrace2及原版插桩；v1仍为部分分支覆盖。
仅证明可观察日志合同，不证明日志没有同时丢失事件与状态或原版未插桩行为。

## 复现

先恢复精确Web与PopLib、构建后：
```
python3 -B tools/qa/native-board-trace/test-food-observation-replay.py --trace SMALL_FIXTURE --plan SMALL_PLAN --web BUILT_WEB --out NEW_DIR
python3 -B tools/qa/native-board-trace/compare-food-motion.py --trace TRACE --plan PLAN --web BUILT_WEB --out NEW_DIR
python3 -B tools/qa/native-board-trace/compare-food-update-order.py --plan PLAN --left NATIVE --right WEB --out NEW_REPORT
```
新增5个覆盖控制（原16扩为21），含未配对投递影响连续重放、整回调错帧、
最后帧缺口、错误输入ordinal、闭合帧后仍标frame的mode读取。
既有GCC/Clang采集夹具各21项负控制继续保留。真实原版MSVC运行、
未知Food初值与五项历史玩法门槛仍未闭环。
