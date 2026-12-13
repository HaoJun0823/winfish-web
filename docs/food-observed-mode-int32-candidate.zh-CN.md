# Food 显式有符号32位抛射状态与分支采集 v2

父候选 `4cc51a688186e8aba282aa2cd3cdbe516ae88560`，PopLib
`4af616b1ede4076aa360927b2c1e1b540edeaaaa`。正式稳定版 v0.25.43 不变。

## 依据、实现边界

公开重建参考（静态检查，未取得锁定源码字节）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.h
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
  参数构造、Update 的非零条件及两次横向分支、Sync。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp
  DropFood 中数量检查的条件。

m0x18c 为 int；构造没有明确赋值。Update 非零值启用纵向加速与水平限制，
只有1和2进入相应横向速度分支。旧 Web 研究入口只接受0/1/2，
通用存档数值上限1e9也不能保存有符号32位全部值。
现在 `configureReferenceLaunch(direction,mode)` 仍只允许方向0/1/2，
mode接受显式提供的[-2147483648,2147483647]整数。
不会从方向、源码未初始化内存、历史首餐时刻或采集结果自动推断mode。
保留raw数值，不归一化成1或2。mode在此确定性实验中为固定值，
不是模拟原版未定义行为或自动读取变化的未知成员。
`validFoodLaunchMode`、`validFoodLaunch` 与 RunSnapshot 专用 schema
共享同一合法值检查；只允许该字段越过通用1e9数值界限，
不扩大坐标等其他字段范围。沿用旧存档结构/版本，旧mode0/1/2与缺字段
仍受支持；新实验值不保证能被旧版恢复。旧拒绝mode3的断言改为拒绝真正
越界值，并新增其他整数正向覆盖。无 nativeLaunch 的默认投食、RNG、玩法、
初值及自动玩家不变。

## 分支采集 v2

schema仍为1，meta.foodTrace=2。保留先前Food状态、Board数量检查、摄食与移除，
在Update的原有三次条件求值位置分别记录 food-update、food-update-two、
food-update-one。只包装原读取，不添加构造时读取、初始化、缓存或归一化。
检查器按短路条件检查序列：首值0只需第一次；非零后第二次值2则不读第三次；
其他情况读第三次。不同读取值仍作为观察证据接受并报告inconsistentUpdates。
每个生命周期报告constantObservedMode（观察值唯一才非null），不是初始化
证明，尤其不是不同编译环境或未插桩零售程序的一致性证明。
v1仍能检查，branchReadsComplete=false；不得将缺少内部读取当作已验证完整。
本轮未获得25份锁定源文件（0/25），真实MSVC及Windows Board未执行；
新增两处锚点已与公开文本核对，但完整锁定树的生成/编译仍待本机。

## 实际测试

- Food原15项与新增7项共22/22；6种非canonical mode的实际父候选接口拒绝，
  当前构造与JSON恢复通过。6组各100次实际Board续跑完全一致，未消耗额外RNG。
- 9个显式mode×7个x×7个vx×5个vy=2205组，每组80次真实算术更新，
  每个编译器176400步、705600个double位模式；GCC与Clang分别与Web精确一致。
  C++是独立转写的条件子步骤，不是原Food.cpp完整执行。
- 两编译器对现有手写mock分别执行mode1/负值、mode0/2两条路径，
  每编译器四个Food生命周期、十次Update、15次条件读取，插桩前后状态输出一致。
  每编译器21项异常证据拒绝、缺失锚点拒绝；另有明确标注的变异fixture检查
  不一致读值保留及旧v1向后读取。不声称是实际原版观察值。

## 复现

```
npm run build
node --test tests/classic-food-launch.test.mjs tests/classic-food-raw-launch-mode.test.mjs
g++ -std=c++17 -O2 -ffp-contract=off -fno-fast-math tools/qa/food-launch-arithmetic.cpp -o /tmp/food-arithmetic
node tools/qa/food-launch-cross-runtime.mjs /tmp/food-arithmetic /new/arithmetic
python3 -B tools/qa/native-board-trace/test-food-observations.py --out /new/mock --compiler g++
```

原首餐、关卡五项历史门槛仍独立保留；不凭显式mode实验选择生产初值。
本机采集使用更新后的v2工具及此前16组固定输入。真实完整原版、商业资产、
GPU、原生安装包验收仍缺。
