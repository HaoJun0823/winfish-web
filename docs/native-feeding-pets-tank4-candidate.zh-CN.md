# Tank 4 双 MT 投食宠物及动态调度实验候选

父候选 `a93ec1221f4a0513b109d13562a8ed5f1fb89e5b`。正式稳定版 v0.25.43 保持不变。

## 迁移边界

仅在现有 `makeNativePetRandom` / `native-mt-tank4-pet-experiment` 模式新增 Zorf(4)
和 Brinkley(20)。该模式包含 runtime、widgets、pets，尚未包含 guppies。
低阶 RNG/runtime/widget-only 以及从 guppy 开始的所有更高阶实验仍拒绝这两种
宠物。原因是后续实验各有 Shadow 所有权、渲染、Coin 和输入投影合同，不能在
未经专项核验时将新增对象悄悄纳入。已有 Prego/Blip/Amp/Gash 的支持范围保持。
仍限非 bonus Adventure Tank4-3/4-4；需显式解锁列表才能选择后期宠物。
不改变普通 LCG 构造、默认宠物、玩法或旧实验的算法标识。
对 `nativeTank4Prelude` 增加前置合法/重复选择校验，非法请求不消费任一随机流。

公开重建参考：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Fish.cpp （Fish::Init）
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp （ctor, Update, CollideWithFood）
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp （SpawnPet, MakeShadowForGameObject, SortGameObjects, DropFood）

Fish::Init 的六次 global 抽取顺序不变，Zorf 仍覆盖 speedMod=3，Brinkley 使用
基类速度抽取1.6/1.8/2。沿用此前的正向 VX=0 零存储投影，非原版未初始化内存证明。
实际 startup 依宠物编号排序；每个位置及 Shadow RNG 消费保持既有 prelude 契约。
此实验没有实际 Shadow widgets；不宣称 Shadow 尺寸/显示已验收。
独立 `nativeFishPetConstructorProjection` 对 Nostradamus(21) 在六次 global
抽取后额外消费一次 seed.pick(300)+300；不开放 Nostradamus 实际 Board 入口，
也不改变普通 Web Nostradamus 初始化。

## 运行与存档

普通路径和新实验共享 Zorf/Brinkley 的 Board adapter；MT 实验的状态重选和
Food 帧间隔使用 seed（分别记录 site），Brinkley 的 PlaySlurpSound 使用已有
nativeRuntime 节流和随机音效。普通 LCG 仍使用旧音效/算法。
奖励壳继续采用既有 Web Coin 近似（未迁移原版壳的随机数和完整物理）。
Food::m0x18c 初始化仍未知，Zorf 默认抛射不切换至显式 referenceLaunch。
现有 live widget projection 的 collect/matches/update 分支纳入两宠物（按编号）。
实际受控案例：Food -> livestock -> pet 的 sort 发生在 Zorf 生成回调后；
新 Food 在当前 tick 被访问一次，age=1，再由就绪 Brinkley 摄食；
产生奖励的 Coin 同 tick 更新一次；重新遇到已更新的对象不重复 Update。
普通固定路径仍留下 age=0 的新食物。
这是已有 Web live cursor 的动态成员调度，不是原版每个 side effect 的即时证明。

恢复使用实际 NativeRunState 解析出来的 Streams 进行同一范围校验，要求已选择
的两宠物对象存在且有 nativeMotion，Brinkley 速度系数合法，Zorf 计时与奇偶
状态合法。有效旧普通存档保持既有路径；新实验选择不保证旧版本可读。
不扩大旧 native-board-trace manifest 或原版计划的准入范围，新的 QA 入口独立。

## 实际验证与复现

```
npm run build
node --test tests/native-feeding-pets-tank4.test.mjs
g++ -std=c++17 -O2 -Wall -Wextra tools/qa/native-feeding-pet-startup.cpp -o /tmp/native-feeding-pet-startup
node tools/qa/native-feeding-pet-startup-audit.mjs /tmp/native-feeding-pet-startup /new/startup
node tools/qa/native-feeding-pet-board-audit.mjs /new/board
```

新增专项13项覆盖前置拒绝、启动、构造游标、变速、sort/重复访问、Food 与 Coin
同帧、原 LCG 路径、seed-only 更新、共享音效节流、JSON checkpoint 继续、
错误快照、实际 Web Host 更新及两种宠物 DrawFrame。
C++ 夹具独立转写公开启动投影并使用标准库 std::mt19937，而非编译原版源码。
6种 seed×3种 global×两种参数顺序×8种实际组合+1种构造投影，
共324项、288项真实 Web Board 启动、36项 Nostradamus 构造；前导抽取
seed6300、global9768（不含用于核对的后续抽取），输出精确匹配。
新 Board audit 用固定3次普通点击和180 ticks，16组（4种 seed×两种参数顺序×
两种宠物组合、分别4-3/4-4）。实际 AppBase/WidgetManager/Board 的物理指针
事件和 UpdateFrame 对比直接模型，每 tick checkpoint/事件/RNG一致；
2880对更新，48次物理点击，60 tick checkpoint 后1920次继续对照，
144次合成资源 DrawFrame 验证不改变状态及 RNG。
非原版 Board、商业素材、真实 GPU、原生宿主或完整通关验收。
