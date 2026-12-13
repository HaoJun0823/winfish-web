# Classic 海马 Zorf 与母鱼投食协作实验候选

## 变更范围

父候选 `5046b130c9615fcfdf63cdebd39e6a5ed9f8f003`，正式版 v0.25.43 不变。
本轮重新聚焦游戏本体。旧普通 Board 只从 guppy 列表判断 Zorf 的饥饿目标，Tank 4 母鱼开局因此不会得到海马食物。旧路径还在 Move 之后使用小数坐标、设置20 tick 延迟、发出普通 DROPFOOD 音效。

公开反编译/重建参考 WinFish master 的 FishTypePet.cpp Zorf DropCoin 与 Update、Board.cpp DropFood 及 Food.cpp 构造逻辑支持本次局部修正：
- 同时检查活着的普通鱼和母鱼，hunger < 300；不将肉食鱼列为目标。
- 成功投食使用移动前整数位置、二级食物、等待0、无额外普通投食音效及玩家扣款。
- 非入侵时计时，到65尝试；成功置-10，75个非入侵更新后再次到65。
- Brinkley 存在时使用交替尝试；有饥饿鱼时不受奇偶限制。失败的 Brinkley 尝试计时归零；无 Brinkley 的旧等待重试行为保持。
- Presto 的 Zorf 副本走同一普通 Board 路径。新增可选 brinkleyParity 持久化字段，旧存档缺字段时默认从0开始。

本次没有重新实现完整 Zorf 运动或 Food 水平抛射，保留原来近似的运动及 vx 衰减；Food 的原版字段初始化和完整 launch 轨迹尚未独立证实。Boss、VT 和原生投影实验路径不迁移。公开参考源码是静态依据，不是已编译并执行的锁定原版 oracle。

参考：
https://github.com/Vindirect/WinFish/blob/master/source/WinFish/FishTypePet.cpp
https://github.com/Vindirect/WinFish/blob/master/source/WinFish/Board.cpp
https://github.com/Vindirect/WinFish/blob/master/source/WinFish/Food.cpp

## 复现

构建精确 PopLib 与 WinFish 源码后执行：
```
node --test tests/classic-zorf-breeder.test.mjs
node tools/qa/zorf-board-audit.mjs /built-parent /built-current /new-report.json
```
审计使用固定种子17、101、2026、65537，实际 Tank 4-3 Board，[Zorf] 与 [Zorf, Brinkley] 两组宠物，不投食、不点击、不改变初始饥饿值/资金/计时器。每个版本每组重复两次，要求轨迹与起始条件一致；自然暂停或1200次 update 后停止。不是原版运行、完整通关或无操作通关承诺。

新增专项10/10；精确父候选同一套最终测试2/10。历史首餐与三个旧玩家通关测试仍是独立门槛，不修改旧断言或自动玩家。当前所有阶段性实际证据以外部 evidence/report 为准。
