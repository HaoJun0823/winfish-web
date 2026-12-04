# Food / Board / Breeder 联合机制候选

状态：实验分支，不发布、不合并。稳定基线 v0.25.43（362c6a4f74f8402fbdf316b0a36e059af17feeb8）；父候选 cbad20220cf7cac1a7bc657372bb25c858db398e；PopLib 7caea613bad54483b212e101df6923251771d078 不变。

## 实际修改

- `Tank1Model.ts`：地面鱼、食物、普通鱼等相关阶段顺序向 `Board::SortGameObjects()` 对齐。并非完整 WidgetContainer 的动态游标重建；其余类别仍有待迁移。
- `FoodMotion.ts`：整数鼠标/Widget 局部坐标、普通投食中心及可食用延迟。鱼体点击优先级处理皇冠古比鱼；保留既有自动投食及 Gus 检查。未改药剂、经济系统或 Zorf 特殊投食。
- `Tank1Model.ate`：普通母鱼吃非药剂食物时，按原版 Unk02(false) 先将饥饿值提升至至少300，再按食物等级增加营养；一级食物对普通母鱼为500，不受 beginner 标志影响。未迁移其他物种的进食规则。
- 新增8项真实模型测试，不修改旧断言、自动玩家、成功条件或固定种子。

## 原版及验证边界

上传的 WinFish-master.zip 含 Food.cpp、Board.cpp、Breeder.cpp、GameObject.cpp 和 WidgetContainer.cpp。Breeder.cpp 与上一轮哈希锁定参考归一化换行后相同。新工具锁定前四份文件归一化 SHA-256，并记录原始哈希及方法体哈希。真实源码函数由脚本提取后，在隔离 C++ harness 内使用 GCC 编译执行。Board 排序是静态源代码验证；不是实际运行完整 Board。

| 范围 | 匹配 |
|---|---:|
| Food::Update 生命周期（重跑既有1488组） | 1488/1488 |
| 普通母鱼 OnFoodAte 映射字段 | 144/144 |
| 实际 Web 模型八条首餐轨迹逐 tick 投影 | 679/679 |
| 合计 | 2311/2311 |
| 新增测试 | 8/8 |
| 选取6份模型测试（含新增） | 37/40 |

结果 `matched-scoped`。逐 tick 输入来自 Web 实际模型及该 tick 捕获的有界随机抽取；C++ 真实 Food::Update 先执行，随后执行真实 Breeder::Update。各 tick 重新取输入，不是独立连续运行原版 Board。普通食物 m0x18c=0；只对照单只未成熟普通母鱼的首餐前缀（含首餐 tick），不覆盖完整出生、全部种类、全局 RNG、音频、烟雾或特殊发射路径。进食独立用例不含调用方移除/动画。不得把这些结果解释为完整原版程序一致。

## 不变驱动回归

| 关卡/策略 | 稳定版 | 父候选 | 本候选 |
|---|---:|---:|---:|
| 4-3 legacy | 3/4 | 0/4 | 0/4 |
| 4-3 above | 4/4 | 4/4 | 4/4 |
| 4-4 legacy | 4/4 | 0/4 | 0/4 |
| 4-4 above | 4/4 | 4/4 | 4/4 |
| 合计 | 15/16 | 8/16 | 8/16 |

按阶段单独验证排序、投食整数化、进食修正，4-3 结果均未恢复。seed2026 legacy 首餐在201 tick观察窗内未发生，above 首餐稳定9、父候选8、本候选7。679条投影中各策略首餐/观察长度：17 legacy120/above21，101 legacy116/above43，2026 legacy201（无首餐）/above7，65537 legacy130/above41。实际关卡 legacy seed2026 第408 tick gameover。说明现有输入和 RNG 下，在该局部机制范围内双方结果一致，不能据此判定完整原版游戏必败。

三个旧断言未通过：旧699饥饿预期、连续食物坐标近似、单餐碰撞及分数出生近似。保留失败作为迁移证据，不以更换投食策略作为验收手段。

## 复现

先在正确的 WinFish/PopLib 仓库准备原有 npm 依赖并运行 npm run build。随后从 WinFish 仓库根目录执行（输出目录必须不存在）：

```sh
python tools/qa/food-breeder-coupling.py --native-source /path/to/WinFish-master/source/WinFish --out /path/to/new-evidence --compiler g++
node --test tests/native-food-board-coupling.test.mjs
npm run verify:levels:breeder
```

Windows 的 Visual Studio Developer Command Prompt 可以传 `--compiler cl.exe`，但本轮未实际执行 MSVC。完整依赖在当前环境缺失，只对真实模型图进行 TS 编译并执行输出；稳定版、父候选和本候选的转递 UI 类型诊断相同。未完成完整 npm build、全量测试、真实浏览器验证或原版完整可执行程序对照。验证用的临时 dist/index.js 仅再导出真实模型，不提交或替代客户端。

## 下一阶段

先建立原版 MTRand 与全局 Rand 的独立随机流、初始气泡/宠物/鱼构造消耗顺序；再核对 WidgetContainer 活动迭代器、同 tick 插入/删除及排序。Gus 食物命中、Zorf 发射以及后续出生、其他鱼类和宠物仍需迁移。不能通过改测试司机或继续调母鱼参数掩盖回归。
