# Tank 4 投食宠物 Visibility、Capture、Modal 实验候选

父候选 `0669b87a4df74dfc09c184a0960f90dbfdbb1bbb`。正式稳定版 v0.25.43 不变。

## 范围与修改

统一准入 `nativeTank4SupportsPet` 扩展至 Modal，允许 Zorf(4)、Brinkley(20)
进入 Visibility/Capture/Modal 三层（累计21层）。HeldDraw/DynamicDraw/
CrownOrder、低阶 RNG/runtime/widget-only、Nostradamus 不开放。
默认 LCG、PopLib、算法ID、存档结构、宿主和打包不变。

公开 WinFish 重建参考（静态阅读，不是独立原版运行）：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp
  AddGameObject、RemoveGameObjectFromLists、Unk14、DropCoin：
  普通 Food/Coin 加入移除设置 m0x2a7，下一 Board 刷新应用可见性。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp
  构造及普通宠物鼠标可见性、Amp 特殊就绪逻辑。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Food.cpp
  普通食物不接收鼠标；特殊食物不纳入此次实验。
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Coin.cpp
  72×72 命中矩形、拾取时关闭鼠标可见性、Remove 释放 Widget。
普通 gUnkBool06=false 的范围沿用已归档 docs/native-visibility-tank4-candidate.zh-CN.md。
Zorf/Brinkley/普通 Food 不新增 hit receiver；可见 Breeder、普通奖励与已支持
Amp 保持各自的命中逻辑。特殊食物、Presto、鱼歌、作弊与 VT 不纳入。

修正 Zorf 投食及 Brinkley 消费和奖励生成遗漏的延迟可见性刷新通知。
Zorf 新增 Food 后标记 dirty；Brinkley 奖励加入和实际 food 数量下降时标记 dirty，
未消费的冷却更新不标记。`markNativeVisibilityDirty` 在无该状态的旧层是 no-op。
不在回调内提前刷新鱼/Amp 当前 mouse-visible，不额外消耗随机数，不改变
Food 运动及奖励金额/物理。现有 checkpoint 保存 dirty；恢复时不重新推断。

捕获/模态沿用既有 Web 机制。普通奖励拾取后不接受新命中，但当前捕获仍
保留至释放或实际删除。Coin 删除释放内层和 Board 外层捕获，物理按键
仍由真实输入维护；存档不保存临时 capture/hold/modal 状态。
真实 Menu 按钮、TankMenu/OptionsDialog 返回继续、焦点及 tooltip 生命周期
专项验证。未启用 HeldDraw 的 Draw 副作用契约，不扩大渲染验收。

## 复验

```
npm run build
node --test tests/native-feeding-pet-input.test.mjs
node tools/qa/native-feeding-pet-input-audit.mjs /new/audit
```

12项专项涵盖准入、hit穿透、dirty与恢复、实际输入、chord、奖励移除、实际
菜单/Options、商店前景、屏幕切换及恢复捕获；原相关108项包含新增专项。
独立父候选同组0/12通过，多数是父候选准入不支持，不是12个旧生产缺陷。
独立隔离夹具在父已允许的Settlement模型显式提供 visibility 状态，证实
Zorf 回调不发布 dirty；不把该人工状态称为旧层自然运行。Brinkley 的新增
通知由新层直接回调/状态检查及源成员删除规则支持。
新audit三层×4种seed×rtl/ltr，24组正常初始化，Zorf+Blip+Brinkley。
每组240活动及12暂停更新、三次固定游戏点击、92次Update后checkpoint，
恢复160次继续。Modal组使用真实 Menu→Options→TankMenu→Resume 四次
物理菜单点击，其余层显式setPaused。实际 AppBase/WidgetManager/Board 对
直接模型、JSON恢复模型的逐帧状态/事件/双MT检查；Draw用合成资源。
初次对照未计入物理Menu ButtonPress 的 BUTTONCLICK，修正直接控制端
明确投影该事件后重跑，不过滤真实事件、不改生产UI。
不是原版Windows Board运行、商业资产、GPU或自然通关证明。
