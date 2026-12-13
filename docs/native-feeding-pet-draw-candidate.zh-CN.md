# Tank 4 投食宠物 HeldDraw、DynamicDraw、CrownOrder 实验候选

父候选 `289af5797045912b5c2f7dcb80a97ee154985315`，正式稳定版 v0.25.43 不变。

## 修改与范围

`nativeTank4SupportsPet` 允许 Zorf(4) 与 Brinkley(20) 进入既有 pet 及所有更高
实验层。新增 HeldDraw/DynamicDraw/CrownOrder，累计24/24个投食宠物实验层。
不允许低阶 RNG/runtime/widget-only；不开放 Nostradamus 或其他新宠物。
仍是普通非bonus Adventure Tank4-3/4-4 映射范围。默认LCG、PopLib、
算法ID、存档结构、宿主及打包不变。

参考公开重建源码（静态依据，不是独立原版运行）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp
  DropFood(4667–4723)、DropCoin(4732–4739)、SortGameObjects。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp
  Brinkley CollideWithFood (1358–1385)，Zorf DropFood 入口。
- 既有 docs/native-held-draw-tank4-candidate.zh-CN.md、
  native-dynamic-draw-tank4-candidate.zh-CN.md、
  native-crown-order-tank4-candidate.zh-CN.md。

Zorf 生成普通食物后增加 `sortNativeDrawOrder()`，补齐 Board::DropFood 的
全排序合同。调用仅在实际生成时发生；旧层没有动态排序/皇冠状态时为 no-op。
保留上一轮延迟 visibility dirty 和随机流，未知 Food::m0x18c 初值不猜测。
Brinkley 非奖励餐仅删除食物，保留 suffix 与未发布皇冠；奖励餐走已有
createBoardCoin 完整排序。Zorf 无投食（暂停、入侵、计时未到）不额外排序。
高阶全排序清理 fresh slot/projectile 的 drawRank，发布 pending crown，
使用既有 Bilaterus restack，不增加 RNG。未重新设计整个原版 live Widget
调度或任何真实资源渲染算法。

真实 host 绑定 Board 时，HeldDraw 的 preview 坐标与音效副作用仅由相应
Draw 阶段交付；跳过 timer225、mask DRAW 等情况不提前应用。未绑定 host
继续使用原有 tick 投影；快照不持久化 host attachment。Zorf/Brinkley 自身
绘制不消耗 RNG 或推进逻辑。实际 crown meal 与海马投食同 tick 对照，
显示与 hit order 均遵循相应完整排序事件；绘制本身不发布皇冠。保留
现有物理捕获、模态恢复与奖励一次到账合同。

## 验收与复验

```
npm run build
node --test tests/native-feeding-pet-draw.test.mjs
node tools/qa/native-feeding-pet-draw-audit.mjs /new/draw-audit
node tools/qa/native-feeding-pet-reward-draw-audit.mjs /built-repo /new/reward-audit
```

11项新增专项包括启动、实绘制副作用、mask/skip、真实host重新绑定、
suffix排序/不排序、普通餐/奖励餐、皇冠与命中、两宠物和奖励图像请求顺序、
held/modal、实际同帧冠鱼成长与投食。精确父候选0/11（多数不支持新层）；
隔离夹具在父已支持的Modal显式提供dynamic suffix，直接复现Zorf投食未清空
suffix，不将该人工状态解释为旧层自然生产缺陷。已有准入测试更新为24层
及拒绝低阶/错误快照，不改历史玩法失败断言。

Draw audit：3层×seed17/2026×rtl/ltr×自然/受控预览，24组
Zorf+Blip+Brinkley。自然各240活动+12暂停；受控预览各84活动+12暂停，
只设定timer226和预览坐标，短窗口无入侵构造。比较实际Web AppBase/
WidgetManager/Board与显式分阶段直接模型（同一Web副作用算法，不是独立
原版实现）以及恢复模型。真实Menu→Options→Menu→Resume；按不同频率
Draw，6次mask Board；逐次比较状态、事件与双MT。实际4176对更新、
288暂停、2904恢复继续、132次指针点击（96菜单）、444 Draw，
12次预览状态改变、6次Draw SONAR。绘制命令用合成资源记录哈希。

四级奖励完整路径：复用历史受控奖励夹具，只扩展至最后3层；预置实际餐数
阈值前1、位置、冷却及食物，随后通过真实 Update 生成、同帧上浮、底部
淡出、实际点击、到账以及恢复副本对照。12组各244对Update，
2928对更新、2916恢复继续、312 Draw、12次点击，一次结算。
不是自然关卡或原版二进制、商业资源、GPU验收。
