# Food v2 观测状态逐次重放与初始 Breeder 调度对照

父候选 `be8261122f297f8e78e82f726bbc8a35aaa3a874`，PopLib
`4af616b1ede4076aa360927b2c1e1b540edeaaaa`。正式稳定版 v0.25.43 不变。
本轮只修改 native-board-trace QA/测试/说明，不修改生产 `src`、旧测试、
默认投食、存档、随机数、依赖或发布配置。

## 公开参考与实际范围

静态复核公开重建 WinFish `Food.cpp`：
https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
参数构造、Update 的延迟/循环动画、上浮锁存、抛射三处条件、底部淡出及发布。
`Food.h` 确认 m0x18c 为 int：
https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.h
未获得匹配的25份锁定原版文件（0/25），未生成并编译完整原版树，未实际
执行 Windows/MSVC Board。独立手写便携夹具不是原版执行。

## 证据及重放合同

`inspect-food-trace.py` 新增可选 collect_transitions，按 constructor seq
输出每个实际观察回调的 before/after、step、beforeSeq/afterSeq、
三个条件的有序 mode read row、完成类别（published/fade-return/remove）。
区分回调内Remove与外部Remove；加强 add/update/meal/remove 事件配对的
phase/step/ordinal。默认检查报告保留既有格式，不自动要求观察到更多 mode。

`compare-food-motion.py` 先执行原始trace、双MT及生命周期结构校验，
将已校验的观察包交给 `replay-food-observations.mjs`，实际导入构建后的
Web `Food` 类并调用 `tick`。记录原始trace SHA256、规范观察包 SHA256、
两个直接涉及的编译模块哈希及逐次结果。仅支持普通 type0/1/2、exotic0、
未拾取食物和可表示的速度/动画/延迟/淡出/上浮状态。

- 单次重放：每次从观察 before 初始化一个Web Food，并明确设置本次观测
  mode、vy、vx、rise latch、动画及其他可表示状态。比较输入整数投影、
  更新后的坐标/速度/延迟/动画/淡出/类型/上浮标志/移除类别。
- 连续重放：仅当该构造世代的所有观测mode值一致且配置状态可表示时，
  从 configured 初始化，连续更新同一实例；不在后续回调重新注入坐标。
- 浮点 x/y/vx/vy 绝对容差1e-9；其余字段及完成类别严格相等。
  动画以frameDelay*10循环，不把native计数与Web累计age直接等同。
- v1、单次多读值不一致、无法表示状态、缺少实际观测值均标记skipped。
  生命周期间或同一生命周期各次读值变化绝不替代为一个“正确”初值。
  同一世代mode跨次变化时，可完成局部单步但不得宣称连续重放成功。
- `different`、`incomplete` 均退出1，原始trace不合格退出2；只有明确范围
  内全部实际回调两种重放均匹配才退出0。外部Remove只记录，不用Food.tick
  模拟摄食；mouseVisible、RNG副作用和完整Board未纳入运动相等字段。
- 观察包哈希不等同签名或可信执行证明。夹具必须显式--fixture。

## 调度对照

`compare-food-update-order.py` 支持 native→web、web→web 及明确fixture。
native/fixture先完整v2审计；web使用既有replay-web实际回调日志。
比较初始单Breeder仍存在且未暂停的完整frame内 Food 与该Breeder实际
回调角色、数量及相对顺序，报告首处分歧和原始seq。使用本地id标识角色，
不按坐标或相同数字id跨进程强行映射对象；不宣称完整Widget顺序等价。
一方超出单母鱼范围、无食物观察、初始Breeder投递缺失/重复、或已附着Food
出现未配对的Widget投递时，不能返回完整匹配。跳过范围须如实报告。
终点state仍是同一初始母鱼不证明帧内从未有其他未映射对象出现。

## 复验

使用实际编译后的Web类；便携C++独立转写普通Food运动，明确初始化9种
int32 mode、2种方向、6种位置/上浮配置。每个编译器108个Food、100个frame，
9114次Food实际回调；单次/连续各9114次匹配，外部移除2次单独记录。
两种fixture调度的首个角色差异为frame2。不存在真实原版运行。
负控制16项（1项正向+15项异常/差异/不完整覆盖），包括 stale event、v1、
不一致及跨次mode、错误速度、累计偏移、回调顺序及空覆盖。
既有两编译器v2采集器21项负控制分别重新通过。

实际Web原16组冻结输入×RTL/LTR×api/gui/physical，96条201 tick轨迹，
64对相同seed/输入/参数顺序下的角色序列对照；所有12864对frame角色一致，
其中5646对包含Food回调。与父候选的32条physical原始文件字节一致。
未改变原首餐时间或尝试点击，不把相同数字seed理解成LCG和MT等价。

示例（先构建精确PopLib与WinFish）：
```
python3 -B tools/qa/native-board-trace/compare-food-motion.py --trace TRACE --plan PLAN --web BUILT_WEB --out NEW_DIR
python3 -B tools/qa/native-board-trace/compare-food-update-order.py --plan PLAN --left NATIVE --right WEB --out NEW_REPORT
g++ -std=c++14 -O2 -ffp-contract=off -fno-fast-math -pthread -DWF_TRACE_TEST_FIXTURE tools/qa/native-board-trace/food-observation-motion-fixture.cpp -o /tmp/food-motion-fixture
/tmp/food-motion-fixture PLAN_TXT NEW_TRACE
python3 -B tools/qa/native-board-trace/compare-food-motion.py --trace NEW_TRACE --plan PLAN_JSON --web BUILT_WEB --out NEW_DIR --fixture
python3 -B tools/qa/native-board-trace/test-food-observation-replay.py --trace SMALL_FIXTURE --plan SMALL_PLAN --web BUILT_WEB --out NEW_TEST_DIR
```

真正原版回传后，先执行运动单步/连续检查、再比较实际回调角色及已有
Board mapped state/raw RNG 对照，依据首处差异决定生产修复，不按旧66/9
调参数。真实原版Food初值、五项历史玩法门槛、完整商业素材/GPU/原生安装包
仍未闭环。
