# Classic Food 显式抛射状态与 Nostradamus 生成实验候选

父候选 `6198d6e2ee7b1cc62259735c3ce2dfd1062902bb`。正式稳定版 v0.25.43 不变。

## 参考与迁移范围

公开重建参考：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.h
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Fish.cpp

`Food` 构造的方向参数决定初始 VX，另一个独立成员 m0x18c 控制 Update
抛射分支。已查阅的构造、Board::DropFood、NostradamusDropFood 未明确赋值
m0x18c。不能把方向参数自动认定为运动模式，不能假定未初始化成员恒为0，
也不能依据生存率选取所谓原版正确值。

### 生产路径的局部修正

Nostradamus 的普通 Board 投食使用移动前整数坐标+15/+10。新 snot 默认
delay20、随机 frameDelay=3/4、无强制 rise。旧 Web 食物的水平状态仍保持0，
未为 snot 或 Zorf 猜测 m0x18c；因此该路径不是原版完整抛射初值证明。
现有宠物 wander/move、间隔、转换与拾取事件沿用原实现；VT 独立逻辑未变。
Presto 和转换副本通过相同 Board 入口。原 snot 测试改正“rising”描述并强化
生成 delay、动画间隔和不启用 bounce 的断言，保留收藏与转化断言。

### 显式实验路径

`Food.configureReferenceLaunch(direction,mode)` 仅接受尚未更新的 Food；
两参数均需显式给出0/1/2。初始 VX 为方向2时+3，否则-3，VY=-2；
`Food.nativeLaunch` 存储 mode 和 vy。`advanceFoodLaunch` 实现公开 Update 中
条件子步骤：模式0不积分抛射分量或钳位；非零模式先递增负VY再积分，
模式1/2分别在对应符号下以0.05趋近水平零值并积分，允许一次越零，
然后限制水平坐标20..550。不对不匹配的方向/模式进行猜测性修正。

显式实验沿用现有 Food delay、age、fade、rise、pickup、底部过期及爆炸等
分支；fade/已移除提前结束；显式 rise 优先于 pickup。完整原版 widget Move
发布、随机烟雾、音效节流、动态对象排序等未迁移。缺少 nativeLaunch 的
旧存档和默认 Zorf/玩家投食保留原 Web 的 vx*=0.93 算法，不自动改变玩法。
可选字段随 JSON 存档保存，恢复拒绝非法 mode、vy范围/半整数步进及 VX
范围；无字段的旧合法存档仍可读。新实验字段不保证向旧版兼容。
显式状态仅供研究工具或代码调用，未添加用户设置或默认模式。

### 宠物构造随机流

扩展已有 `nativeFishPetInitialFields` 的 Zorf 速度覆盖：仍消费 Fish::Init
六个 GLOBAL Rand 抽取，之后 Zorf 速度系数覆盖为3。Brinkley、Nostradamus
的基类抽取也做了独立游标检查。正向初速仍沿用已有零存储投影，不声称原版
未初始化内存值。未把三种宠物加入原 nativeTank4Prelude/Tank1Model 的允许
列表，未迁移默认 LCG 构造顺序或 Nostradamus 全部构造字段。此次只补齐
构造投影中的局部已知规则。

## 独立验收

```
npm run build
node --test tests/classic-food-launch.test.mjs
g++ -std=c++17 -O2 -ffp-contract=off -fno-fast-math tools/qa/food-launch-arithmetic.cpp -o /tmp/food-launch-arithmetic
node tools/qa/food-launch-cross-runtime.mjs /tmp/food-launch-arithmetic /new/cross-runtime
node tools/qa/food-launch-policy-audit.mjs /new/policy-audit
node tools/qa/zorf-board-audit.mjs /built-parent /built-current /new-report.json
```

C++ 算术夹具由本轮独立转写公开公式，只比较条件抛射子步骤，并非编译
原 WinFish Food.cpp。735个显式状态×80次更新，58800次更新的四个double
共235200个位模式完全相等。记录输入及两种输出哈希。
策略敏感性观察比较 legacy、zero、direction、opposite 四组：
4种子×2宠物配置×4模式，每组重复两次，共64次正常初始化的无操作Web
模拟。每组仅在 Zorf 原投食回调新建对象时显式设置实验模式，不改变
初始资金、饥饿、计时或 RNG；没有额外抽取。全部32份代表轨迹均1200 tick，
重复逐字段一致，四组各8/8母鱼存活，但食物/碰撞路径不同；不从结果
选择原版模式。原八组父子默认自然观察完全一致。

新增15项通过；精确父候选同组1/15。此为局部源码与明确实验输入的验收，
不是完整原版初始化、独立 Board、通关、原始资产、GPU或原生安装包验收。
