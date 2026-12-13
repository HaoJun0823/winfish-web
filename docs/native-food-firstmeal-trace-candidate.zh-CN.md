# Tank 4 连续原版 Food 观察与首餐采集候选

父候选 `b257489767a52ec584b5b43f80a8b2871f35638e`，PopLib
`4af616b1ede4076aa360927b2c1e1b540edeaaaa`。正式版 v0.25.43 不变。
本轮只修改 native-board-trace QA 工具与说明。没有修改生产游戏算法、资源、存档、
依赖、旧自动玩家、五项历史失败断言或稳定版。

## 观察范围

公开 WinFish 重建参考（静态阅读，精确锁定源码本轮不可用）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.h
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp

Food 参数构造明确赋值位置、vx/vy、delay、frameDelay、fade、rising/latch 等，
没有明确赋值 m0x18c；Update 的分支及 Board::DropFood 的数量判断会读取该字段。
原采集器仅保存按帧 Food 位置/年龄/延迟，不足以区分构造、配置、抛射模式、
实际 Update 和摄食位置。

在原有唯一锚点及25份规范化SHA256 pin基础上增加：
- `food-state`：constructed/configured/attached/before-update/published/fade-return/remove。
- `food-mode`：替换原 Update 的首个 m0x18c!=0 判断和 DropFood 的 m0x18c==0
  判断为返回同一个值的观察函数。没有增加独立的 m0x18c 读取，没有初始化、
  缓存、限制模式或改变原后续分支。记录的不是构造时刻该字段的值，
  而是相应观察点已有求值。未声称捕获了整个源码中所有读取位置。
- `breeder-meal-state`：OnFoodAte 入口、实际连续/整数位置、hunger、Food位置、
  delay/fade/exotic，随后原事件保持。
- 保留原来的 RNG、Widget update、实际 hit、input、sort、完整状态与终止记录。
- meta.foodTrace=1，现有 schema=1；旧比较器只增加这三种诊断行的解析，
  不将 native-only 字段强行加入 Web 映射相等条件。

观察可能改变编译器优化、分配和未定义行为的实际表现。不能据此保证
未初始化字段在所有 Debug/Release 编译、进程或原商业二进制里相同。
必须重复采集同一exe/配置，且保留编译器、构建日志、原/补丁源码哈希。
`source:native` 标记是运行类型声明，不是签名或防伪证明。

## 源码门禁和独立检查

prepare-native-trace.py --check-only 报告全部25份 pinned 文件的 matched/mismatch/
missing/unreadable，不创建输出；不匹配退出2。正常prepare在任何输出前检查
全部pin和唯一锚点，用已校验的原始字节作为替换输入，复制后核对pinned文件。
仍只提供普通非并发本地准备合同，不宣称整个源码树或工具链可重现。
本轮本地25份精确匹配0，MSVC/Windows游戏未运行，生产源码锚点未在完整
锁定树中实际编译。

inspect-food-trace.py 先使用 compare-traces.Trace 对输入、阶段、双MT、完整
终止自审计，要求每个stage/state具备两个RNG checkpoint；再核验普通新关
Food 观察。只支持 ordinary pellets（type0/1/2, exotic0），要求构造/配置/
附着/实际Widget update/已观察的mode/发布或fade/删除的证据关系。
按构造seq区分地址重复使用；核对实际列表快照、meal/remove对应旧事件，
计算摄食时严格整数dx/dy但不以旧tick或某个mode为正确性目标。
无Food、无mode记录、不支持的特殊Food、旧trace无feature或缺证据均拒绝；
这不意味着原版逻辑失败。非native仅允许显式--fixture，用于测试。
完整日志记录仍需用户核实来源。

## 固定输入计划

make-first-meal-cases.py 绑定上一轮真实敏感性报告SHA256
`704a072a15f1fdb42de4e7a81a84c46cf2899e0f1c9d2f3e08bf822734581767`。
4个种子×Legacy/Above×stable/current冻结tape=16组，20条尝试点击，整数化
原坐标，201个活动tick上限。普通4-3，Prego(3)/Blip(13)/Amp(16)。
不重新计算策略、选择种子或强制接受点击。Board Seed和Global MT均使用
原数字seed是本轮显式QA选择，不等于同seed的历史LCG。
Start-NativeTrace.ps1允许这16个固定ID及原12组ID，未在Windows执行。

实际Web CrownOrder：32条physical、32条api、32条gui，合计96条、19296 Update。
6432次physical Update、40次实际输入路径点击、2144次合成资源Draw（每3 tick）。
64/64配对的mapped state/raw RNG范围一致。未声称真实物理鼠标或原版Draw频率。

## 便携测试

test-food-observations.py 使用独立手写mock Board/Food/Breeder及明确初始化
的mode字段；对mock中实际新增锚点变换，GCC/Clang分别编译前后版本并比较
最终状态输出。每编译器2个同地址Food生命周期、5次Update、4次模式观察，
3次发布、1次fade early return、2次删除、1次meal。17项trace负控制，
包括feature、RNG缺失、Widget投递、地址生命周期、mode、发布和移除；
另有mock锚点缺失拒绝。测试没有恢复实际原版缺失源码。
test-first-meal-cases.py使用实际绑定报告生成16个方案，14项负控制，
包括pin、覆盖、输入、已存在输出和原版源码pin不匹配。
旧比较器10项负控制使用实际新Web轨迹，仍通过。

## 本机复验

见 `tools/qa/native-board-trace/LOCAL-AI-TASK.zh-CN.md` 新增首餐采集流程。
新收集包不含商业资产、原版exe或缺失参考源码。真实MSVC编译及Windows
Board执行、未知初始化值、五项历史玩法门槛仍未闭环。
