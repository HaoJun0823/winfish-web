# Tank 4 投食宠物：Warp、BoardClock、BoardUI、Settlement 实验候选

父候选 `a291e0d687362c28a4c6a120ce03d97ca5250a42`。正式稳定版 v0.25.43 不变。

## 本轮源码范围

允许 Zorf(4) 与 Brinkley(20) 进入现有 Warp、BoardClock、BoardUI、Settlement
四个实验层。由 pet 至 settlement 共18层。低阶 RNG/runtime/widget-only、
Visibility 及后续 Capture、Modal、HeldDraw、DynamicDraw、CrownOrder 仍拒绝
两宠物。Nostradamus 仍不开放。其他既有宠物、默认 LCG、依赖、宿主、打包不变。
继续通过 `nativeTank4SupportsPet` 统一校验构造与快照范围，不新增算法 ID 或
擅自更改旧快照字段。

参考公开 WinFish 重建源码（静态依据，非独立原版运行）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp
  `Update` 暂停提前返回；`DropCoin` 的 Zorf 饥饿/入侵门槛；
  `CollideWithFood` 的 Brinkley 食物删除、冷却与奖励生成。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp
  `AliensInTank` 依据普通 Alien 与 Bilaterus 列表；`DropCoin` 的排序和 `Unk07` 入账。
- `GameObject.cpp::Unk02` 普通摄食存档标志，与宠物摄食分开。

新增原生实验适配器级暂停/获胜短路，防止绕过 Board::tick 的独立宠物回调
继续运动或投食、摄食、创建奖励、消费 RNG。该问题在父候选直接回调夹具中可
复现；父候选正常 Board::tick 已有暂停门槛，因此不是宣称此前实际菜单暂停
必然出错。默认 LCG 回调不改变。无需额外移动/时钟字段。
沿用既有独立 Widget/游戏时钟、Warp、Shadow、菜单计时与 NativeCoin。
Warp 层本身保留旧暂停时钟（暂停不递增 nativeSoundTick 或 feedDelay）。
BoardClock 起已送达的暂停更新递增 Board clock、递减 feedDelay、递增
Bilaterus 及菜单的已映射基础计数；不推进宠物、冷却、动画、游戏计数、
双MT、食物、奖励、Warp、Shadow、灯光/泡泡等活动状态。活跃入侵时
Zorf 投食计时冻结，Brinkley 已有摄食冷却仍递减，两者运动正常推进。
普通 UI pause 是临时宿主状态；现有 RunSnapshot 在非等待状态恢复为 active，
保留累积 Board clock/游戏计数、运动和 RNG，不持久化菜单模态或按键捕获。
本轮没有改变该契约；复验在相同恢复边界显式恢复原实例。

Settlement 验证已有 `NativeEconomy` 与宠物奖励相接的契约：
宠物独立摄食/发奖不设置普通鱼的 saveEligible，拾取提供待入账购买力，
真正抵达后才增加实际收入及标签、saveEligible。允许负现金购买，待入账不会
重复结算。终局 pending 按既有结算入口处理，不等同于 ReceiveMoney；未拾取
不计入，终局不推进兄弟 GameObject 更新。这里是 Web 模型的 saveEligible
标志与 checkpoint 合同，不是原版 OS 存档验证。Food m0x18c 未知初始化不变。

## 实际验收与复现

```
npm run build
node --test tests/native-feeding-pet-clock.test.mjs
node tools/qa/native-feeding-pet-clock-audit.mjs /new/audit
```

新增11项测试覆盖四层准入与低层启动随机流比较、暂停回调、自然/受控入侵
计时、冻结与独立时钟、暂停快照恢复合同、实际宿主冻结点击、宠物摄食及入账
标志、真实商店点击用待入账奖励买母鱼、终局两条边界、实际 Warp/宠物资源命令。
同组测试在精确父候选0/11通过，其中多数是父候选尚不支持新层的预期失败，
不能解释成11个旧运行时缺陷。原有准入测试更新为验证18层及仍禁止的层，
不删除既有行为断言。

新 audit 使用实际 Web AppBase/WidgetManager/Board，四层×两个种子×
rtl/ltr×两个场景，共32组。固定三宠物 Zorf+Blip+Brinkley。
16组正常初始化，240 active + 12 paused delivered updates，
每组3次固定物理指针点击；16组受控入侵边界（指定 Bilaterus 入侵 timer=1、
位置和母鱼短时保护），60 active + 12 paused delivered updates。
暂停/继续由 QA 明确调用 setPaused，不是 UI 模态窗口测试；暂停末尾保存，
独立恢复后从原实例显式继续同一边界。比较直接模型、实际宿主、恢复模型的
状态、事件及双MT计数；DrawFrame 使用合成资源并检查状态不变。
5184/5184对更新、4800对活动更新、384对暂停更新、48次点击、
3504次恢复继续、528次 Draw。16组受控入侵均观察 Warp 从35冻结，恢复后
保留0一帧并移除；自然场景有8组实际菜单观察（BoardUI/Settlement）。
不是自然通关、原版 Board 运行、真实资源或 GPU 验收。
