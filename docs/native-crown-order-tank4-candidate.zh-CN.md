# Tank 4 皇冠成长及 Bilaterus 物理重排候选

## 1. 基线、范围与结论

- 正式稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，保持不变。
- 直接父候选 Dynamic-Draw：`570568f654a6a7fcf054f8c7d69fe7260757aff8`。
- PopLib：`a80993af543fc6290b848037eb52b3821a8a5ad0`，本轮未修改。
- 新实验模式：`native-mt-tank4-crown-order-experiment`，继承此前 Held-Draw、目标动画计时、动态绘制尾层等专项实现。
- 本轮只迁移普通冒险 Tank 4-3/4-4 的皇冠成长及 Bilaterus 父控件全局排序回调边界。并不声称原版全部 Widget 物理树已迁移。
- 原版完整 Board 连续运行次数仍为 0。未发布稳定版，不要求用户本机测试。

## 2. 实际生产修改

### 2.1 皇冠状态与物理顺序

原版 Fish::OnFoodAte 在普通冒险模式满足 mFoodNeededToGrow*15 的条件时赋值 mSize=SIZE_CROWNED 并播放声音，不立即调用 SortGameObjects。随后实际发生的 DropCoin 等事件可以在同一 Fish::Update 内触发排序。Board::SortGameObjects 会先遍历普通 FishList，后在 breeder 等类别之后再次移动 size=4 的鱼。

Web 此前直接按当前 size=4 绘制和选择 receiver，导致尚未参与全局排序的皇冠鱼提前移至前景。

- `Tank1Model.nativeCrowned` 在新模式写入稀疏字段 `nativeCrownPending=true`；立即保留新体型及原有 Crowned 音效。
- `nativeCrownInFront` 用于实际 Board 绘制、nativeTankReceiver、nativeFishReceiver 及 projectedSortMoves 的皇冠类别判定。Pending 时仍按原 FishList 的相对顺序，真正排序后才移至皇冠类别。
- `sortNativeDrawOrder` 在实际已映射完整排序边界清除 pending。成功生成普通特效、激光、金币、食品、鱼及敌人等沿用父候选的事件挂钩；纯局部导弹前移、被容量门槛拒绝的生成、暂停、Draw 不清除 pending。
- `RunSnapshot` 新字段仅接受普通 Fish、size=4、新模式、字面 true；其他状态拒绝。旧模式不自动升级。不改变稳定默认模式。Web 快照精确保留暂态，与原版二进制存档 LoadGame 的全局重排语义不同。

### 2.2 Bilaterus 逻辑与物理兄弟顺序

原版 ChangeHead 交换两个头部指针、反转骨骼逻辑列表、更新 bone ID 和运动跟随参数，本身不调用 Widget 排序。WidgetContainer::BringToFront 总是在成功移动已存在控件时调用 OrderInManagerChanged。Bilaterus 实现依次移动 passive、逆序逻辑骨骼和 active，首次头部死亡则先生成碎片、ChangeHead、移除旧 active，不主动重排余下控件。

此前 Web 的 nativeBilOrder 已经保存物理身份，但 restack 主要在 tickProjectedWidgets 初始化及其推断出的新增对象全局排序阶段执行；输入发生在两次 UpdateFrame 之间时，生产模型的完整排序未必同步刷新物理顺序。

新模式在 `sortNativeDrawOrder` 的实际映射全局排序挂钩同步调用 restackBilWidgets；投射物局部前移不调用。更新调度的新模式直接使用已保存的皇冠物理类别和 Bilaterus 物理身份顺序，不再额外以投影调度初始化/推断排序调用 restack 回调。保留原 NativeTank4WidgetSchedule 的成员列表与其 reconciliation 机制，未将其替换成完整原版物理树调度器。原有 nativeBilOrder 字段继续用于 Web 绘制和存档；不额外重置头部或骨骼的运动数据。

## 3. 真实源码对照与负对照

固定 23 份原版参考源码的 raw SHA-256 及规范化 LF SHA-256。两种编译器均执行 128 组受控事件脚本、1,984 行、16,768 个身份绘制标记及 33,728 次命中查询。

| 场景 | 上一轮模式 | 本轮 GCC | 本轮 Clang |
|---|---:|---:|---:|
| 皇冠 | 256/832 | 832/832 | 832/832 |
| Bilaterus | 576/1152 | 1152/1152 | 1152/1152 |
| 合计 | 832/1984 | 1984/1984 | 1984/1984 |

上一轮皇冠场景出现 576 行绘制顺序差异、1,088 个命中结果差异；Bilaterus 场景出现 576 行绘制顺序差异。负对照采用同一份 fixture、相同输入和实际父模式，无需修改父提交或放宽比较。

`native-crown-order-oracle.py` 提取真实原版 Fish::OnFoodAte、GameObject 饥饿/进食相关函数、Bilaterus::ChangeHead/OrderInManagerChanged、Board AddGameObject/SortGameObjects/SpawnMissle/SpawnShot/SpawnLaserShot/DropCoin 等，以及 WidgetContainer 增删、DrawAll、GetWidgetAtHelper 和 WidgetManager 命中查询。参考端采用普通受控状态、identity-only Draw、简化叶构造、音效/运动跟随 stub；不执行完整 Fish::Update 或 Bilaterus::Update。第一次头部死亡场景仅隔离 ChangeHead 与 RemoveWidget 部分，不是执行完整原版 Die；实际 Web 完整死亡路径另有专项测试。暂停参考场景为源码早返回的隔离投影。第一次 GCC fixture 缺少未进入的 exotic pet 成员 m0x240，保留初始编译日志，补齐后两种编译器全部匹配。

Web adapter 使用实际 Tank1Model.updateFish 执行皇冠进食、真实生产 ChangeHead 对应函数、生产生成/排序方法、实际 Board DrawFrame 与 nativeTankReceiver 查询。为了识别身份，将受控鱼及头/骨骼几何置于固定位置，原版叶节点只记录身份，Web 使用合成资源实际 Graphics 请求归并同一身份。因此验证的是相对物理顺序/命中和体型，不是纹理、真实全对象运动或最终像素。前述专项查询不是完整 OS pointer dispatch。

## 4. 固定事件流回归

重新执行父候选的 batch-3 全部32场，输入、种子、玩家策略、预算与 Update/Draw 调度均不改变。没有将之前其他64场不同 Draw 频率组合算成本轮新测试。

- 32/32 投影游戏报告一致；21胜、11败。
- UpdateFrame 957,882，DrawFrame 319,284，指针事件 522,539。
- 1,579/1,579 父候选完整状态哈希匹配，仅统一新派生模式名、移除新 nativeCrownPending 字段。包括既有的 nativeBilOrder、目标计时器和 nativeDrawOrder 等原字段。
- 比较早期归档投影报告时继承该报告的精确剔除范围（动态 rank、目标计时、绘制摘要/绘制检查点），但本轮另行比较直接父候选的完整哈希，未因重排差异修改其字段。
- 绘制请求数量 36,374,706 -> 36,374,706，3/32 绘制哈希改变；所有非绘制游戏事件及随机摘要一致。
- 定期检查点有 18 个含 Bilaterus、0 个含未排序皇冠；因此不能凭整局定期快照证明暂态皇冠存档，实际暂态由专项集成测试覆盖。每个新完整快照哈希独立记录。

## 5. 测试结果

新增实际集成测试 12/12：普通皇冠立即改变绘制图集行但延迟前景层级、真实 Board 帧内成长、同帧金币排序、局部前移/容量拒绝/激光、已有皇冠与新皇冠、临时快照/命中、严格非法字段校验、实际双头龙自动换头、输入命中后立即排序、首次头部死亡和临时快照、多个父实例重排、旧模式行为。

- 模型/UI 所选回归 452/455，较上轮440/443增加12个通过项。
- PopLib 51/51。
- TypeScript 便携生产子集编译0错误。
- 历史三条 Breeder 断言保持原样，仍失败，没有新增失败：
  - Actual meal performs growth, hunger fade, sound and removal
  - Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
  - Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

## 6. 局限与后续

当前仍然是映射的类别、尾层和局部物理身份投影，不是完整原版物理 Widget 树。其它对象的可见/不可见特殊颜色、任意动态 ZOrder、完整延迟覆盖层、原版所有源排序调用时刻的真实 UpdateFrame cursor 效果、资源图集物理尺寸、像素、完整 Pixi 浏览器构建、原版完整 Board 运行仍未验收。没有改变稳定版；旧实验存档继续在自己的模式运行。

后续优先审计普通冒险 Tank4 已映射物体的绘制可见性、完整源资源图集尺寸/裁剪边界，以及不完整的延迟覆盖层，避免再重复验证已完成的普通排序专项。如果实际商业资源不可用，仅报告可从原版源代码及随仓库的资源清单证实的几何，不能声称像素一致。

## 7. 复现

先运行 `python tools/qa/native-capture-portable-build.py --winfish <Web> --poplib <PopLib>`。
源码对照：`python tools/qa/native-crown-order-oracle.py --native-source <WinFish-master/source> --out <新目录> --compiler g++`，另运行 clang++。
负对照：`node tools/qa/native-crown-order-parent-web.mjs <oracle的cases.json>`。
固定流：`node tools/qa/native-crown-order-replay.mjs <归档batch-3目录> <报告.json> <父候选replay-final.json>`。
实际接入：`node --test tests/native-crown-order-tank4.test.mjs`。
完整回归测试选择及运行日志在证据包中。
