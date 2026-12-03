# WinFish Web v0.25.40 — 食物摄食资格与落点/碰撞联合实验

## 基线与交付范围

WinFish `c8f6d3caa372b45ec3e705c387f138a966a59103`（v0.25.39），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。重新读取用户提供的参考 C++ 源码与原游戏资源。正式版提取普通食物资格判断，并修正单母鱼首餐诊断中的 Board/Breeder 命中参考。正式摄食、运动、落点、奖励、随机调用及存档行为保持不变；不合并两份物理实验。原测试玩家和断言保持不变。

## 食物淡出资格

`Food.cpp::Update` 60–76 先递减不可食用延迟和动画计数；淡出计数归零才调用 Remove。146–171 在普通食物越过410后启动15 tick淡出，仍发布当前位置。`Fish.cpp::CanEatFood` 1579–1593 检查拾取、延迟和食物类别，并不检查淡出。`Breeder.cpp::CollideWithFood` 991–1029 同样没有淡出排除条件。由此确认：淡出并不等于不可食用；必须保留食物实际被移除前的资格。食物必须满足接触矩形和其他既有条件。

`PelletRules.ts::ordinaryPelletEligible` 将现有 Adventure 普通适配器资格表达式独立封装；未增加 fade 条件，不宣称覆盖原版全部异食、VT、拾取与即时移除细节。保持现有 snot 资格规则。专项测试包含完整淡出区间、真实 Guppy 和 Breeder 对最后1 tick淡出食物的摄食、严格 JSON 恢复比较及延迟/移除边界。

## 单母鱼首餐参考修正

旧 `trace-breeder-first-meal.mjs` 无论实际点击是否位于母鱼矩形，均将母鱼传给 `nativeWidgetFoodPlacement`。参考 `Fish.cpp::MouseDown` 583–618、`Breeder.cpp::MouseDown` 461–496 及 Board 落点规则，增加 `singleBreederFoodPlacement`：先截断点击和鱼显示原点，再判断80×80投影矩形，选取 Board 或 Breeder 计算分支；记录 referenceWidget。该工具仅适用于单母鱼、入侵前的诊断前缀，不是完整 Widget hit-test；不考虑其他对象遮挡，不改实际 m.dropFood 参数。历史 JSON 保持原样。

seed2026 原 legacy 首次点击(369,325)，落点(369,315)，delay26；above 首次点击(374,302)，实际及修正参考均为(364,292)，delay0。四种既有策略的首次落点全部重新记录；forward 和 earlyAbove 的首餐分别为14、9 tick。原首餐基准 legacy66、above9不变。五项新增正式测试通过，包括这项参考修正和全部资格测试。

## 落点、Food 更新和 Breeder 接触联合实验

补丁 `WinFish-Web-v0.25.40-placement-food-contact-candidate.patch`，准确父提交 v0.25.39。组合下列局部迁移：

- 非自动、非Gus普通投食：整数点击和鱼显示坐标，计算局部位置、延迟及整数生成原点。仍保留现有矩形层级选择、原连续输入边界检查和原 combat/auto 路径；不宣称完整 native 点击路由。
- 普通 tick 内把已有 Food 更新循环移至普通鱼之前；未迁移 Penta、Grubber 或完整活动 Widget 调度。
- Breeder 专属整数摄食中心(x+40,y+35)及整数食物原点，严格接触区域；保留原目标排名、追踪速度、单次摄食和资格过滤。

| 策略 | 稳定版首次进食 | 组合候选首次进食 |
| --- | ---: | ---: |
| legacy seed2026 | 66 | 前201 tick未完成 |
| above seed2026 | 9 | 7 |

在 tick65，稳定母鱼位置(353.65625,372.1875)，候选(352.3125,372.1875)，食物均(369,411)。候选专属摄食中心Y=407，仍未进入食物实际接触区域。两版完整第一餐前缀已重新记录，修正参考标签不改变实际轨迹。此结果不证明其余缺失机制，也不能将更合适的自动投食策略等同于原版物理。

| 策略 | 历史正式基线 | 本轮联合候选 |
| --- | ---: | ---: |
| legacy | 3/4 | 0/4 |
| above | 4/4 | 4/4 |
| 总计 | 7/8 | 4/8 |

legacy 四种seed17/101/2026/65537分别在920/3167/408/908 tick失败；above分别34329/27221/31352/30860 tick胜利。8场全部记录、220次checkpoint通过、无进程超时或断言错误。基线胜率引用上一版历史正式矩阵，未重新跑该8场基线；首餐对照实际重跑。候选未通过独立门槛，未运行完整累计审计，不合并。

## Gekko 整数幼虫接触候选

`Gekko.cpp::FoodCollided` 458–481 使用目标整数 mX/mY 与自身连续中心 mXD+40/mYD+40。现行 Coin 幼虫适配用连续目标位置。本轮仅整数化接触和预备区域的目标原点，不改变目标排名、追踪、出生、幼虫 tick、Speedy 或其他规则。补丁 `WinFish-Web-v0.25.40-gekko-contact-candidate.patch`，包括3项专项测试，准确父提交 v0.25.39。

3项专项测试与隔离 checkout 的全部608项游戏单测通过。8场Gekko独立经营全部通关（同轮基线亦8/8），基线361次与候选359次checkpoint均通过；具体轨迹与结果字段有所变化。完整累计审计退出1，原断言为 Tank 4-3 not completed after five attempts。未保存此次失败候选的逐尝试入口，不能据此证明本轮失败的完整跨关因果链；未继续改变随机种子、重试条件或测试策略。候选不合并。

## 复现

使用自己的原版资源与准确匹配的 PopLib 构建：

```
npm test
npm run build:html
python3 tools/check_game_resources.py original.zip
node tools/trace-breeder-first-meal.mjs --seed 2026 --feeding-policy above .
```

两份实验须各自在 v0.25.39 独立 checkout 应用，不能叠加或直接应用到本版。运行 `node --test tests/native-gekko-integer-contact.test.mjs` 可单独验证候选专项几何。所有记录见 `docs/verification/v0.25.40-*`。正式版另外六组独立全矩阵没有重跑；Gekko对照属于候选，不计为正式独立通过数。

## 正式版验证

- WinFish 610/610（新增5项），PopLib 44/44；原版资源326/326。
- 正式完整累计审计退出0，1293次存档恢复探针通过；所有共有结果字段与v0.25.39完全一致。审计执行后对资格调用补回普通食物不扫描鱼列表的短路条件，语义等价；最终全套单测通过。
- 单文件HTML构建成功（109模块，865键×3语言）。框架、WASM、三语言目录、CI、商业资源分发边界保持不变。
- 正式版六组独立矩阵未重跑，候选矩阵只作为实验数据。候选累计失败未通过调整原有断言规避。

## 下一步与限制

下一轮应集中在原版母鱼初始化、状态切换、速度与位置积分及幼虫追踪全过程的可控对照；目前已经有多次证据表明孤立改动摄食矩形无法替代这些机制。应避免以自动玩家测试胜率直接推断原版行为，或用测试专用规则解决实际玩法。未验证原版可执行程序、真实GPU和音频、平台安装包、远程CI；未远程推送。Classic First。
