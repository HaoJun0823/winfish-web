# Tank 4 双 MT 奖励对象与投食宠物 Shadow 实验候选

父候选 `5f5f08e15be785f73658bca33a0b9e3351b34e6b`。正式稳定版 v0.25.43 不变。

## 实现及参考边界

公开 WinFish 重建参考：
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/FishTypePet.cpp （CollideWithFood）
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Coin.h （类型编号）
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Coin.cpp （构造、Update、Draw、MouseDown、GetValue）
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/Board.cpp （DropCoin、MakeShadowForGameObject、SortGameObjects）
- https://raw.githubusercontent.com/Vindirect/WinFish/master/source/WinFish/GameObject.cpp （CanDropCoin）

普通 Adventure 中，Brinkley 每3/15/45/135餐发放的类型10/11/13/14分别对应
星星、钻石、珍珠、宝藏（不是 VT/Bonus 的贝壳计价）；金额40/200/500/2000沿用。
参考 Coin 构造无随机抽取，奖励从上一次发布的整数宠物位置+5/-10生成，age=0，
riseFinished=false；不再叠加 Web bounce 标志。在 coin 实验层及之后使用既有
NativeCoinMotion、实际 Coin update、拾取与 ReceiveMoney 投影。rise 的分段
速度/阈值、低于120时只切换 latch、1.5下落速度、370底部、20次停留、5次淡出、
点击时保存旧位置、在Update取消淡出、上一发布y<40时入账均复用既有内核。
最高级奖励按普通 Adventure 的 TREASURE 音效与同类3 tick节流，非 BONUSCOLLECT。
奖励已有 MONEY/PEARL 资源选择沿用。构造和运动无额外随机数；拾取及摄食
音效仍走各自的既有随机流/节流。保持普通 LCG、pet/guppy/oscar/ultra
层的旧奖励运动与音效，不对旧实验快照自动切换算法。

Shadow：已有启动投影的每个宠物Shadow位置抽取保留，创建真实Shadow时重用
该值，不重复抽取。Zorf size0、Brinkley size1、Amp size2，使用既有
NativeDeadFish/Shadow 内核，正确关联运行时owner与checkpoint ID。
缺失/重复/错误尺寸拒绝恢复。未重新核对完整 Shadow.cpp 独立执行结果；
本轮验证的是已存在的 Web Shadow 渲染投影与新宠物连接。
新准入从 pet 层到 deadfish 层共14层；低阶 RNG/runtime/widget-only 和
warp/board-clock/UI/settlement/visibility/capture/modal/held/dynamic/crown
后续层仍拒绝新宠物。保留已支持的其他4种宠物。高阶实验仍是普通非bonus
Adventure 4-3/4-4。原版动态 Widget 全部边界、实际商业资源及 GPU 未获证明。
Food 的未知 m0x18c 初始化仍未改变；Nostradamus 不开放新入口。
旧版本不保证能够读取新增实验 checkpoint。

## 实际验收和复现

```
npm run build
node --test tests/native-brinkley-reward-shadow.test.mjs tests/native-feeding-pets-tank4.test.mjs tests/native-coin-tank4.test.mjs tests/native-deadfish-tank4.test.mjs
node tools/qa/native-feeding-pet-layer-audit.mjs /new/layer-audit
```

新专项13项，精确父候选同组1项通过（未支持高阶宠物是预期差异，不能将其
解释为12个旧缺陷）。测试实际奖励生成/不额外抽取、rise各边界、淡出拾取、
一次入账、同类音效节流、同帧生成更新、旧层兼容、checkpoint、Shadow归属/
尺寸/随机流/顺序及实际 Board Draw 命令。上一轮准入测试改为明确验证本轮
新准入与仍禁止的层；未删除其他断言或修改五项历史失败。
自然初始化矩阵：14层×2种seed×rtl/ltr，三宠物Prego+Zorf+Brinkley，
每组180次 Update、3次固定点击，60 tick checkpoint恢复后120次继续；
真实Web AppBase/WidgetManager/Board输入与直接模型逐tick比较，Draw使用
合成资源，每20 tick检查Draw不改变游戏或MT状态。保存每tick不可变观察值
与状态哈希。56对、10080对更新、168次物理指针点击、6720次恢复继续、
504次Draw。属于有限Web宿主一致性测试，不是通关或原版 Windows Board 验收。
