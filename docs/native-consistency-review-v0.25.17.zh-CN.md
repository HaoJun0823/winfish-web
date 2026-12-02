# WinFish Web v0.25.17 — Adventure Gus 与 VT 发射顺序

## 基线及范围

- WinFish Web `29076e1223bac744fca97362b7544ef1ba96618d`（v0.25.16），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 读取用户提供的 WinFish C++ 参考源码和原版资源。此次重点迁移 Adventure 系列及 Boss 增援的 Gus 运动/寻食；修正 VT Destructor/Ulysees 发射坐标及排序。保留原框架、商店价格、三语字典、WASM、CI 与商业资源分发边界。

## 原版依据

| 编号 | 参考位置 | 实现 |
| --- | --- | --- |
| CM-37 | `Alien.cpp::Update`, `FindNearestFood`, `ChaseBehavior` | Adventure Gus 接入已有 selectAlienTarget、gusFoodContact、swimmerContact、integrateSwimmerPosition 与 correctSwimmerPosition。先处理生成计时（前六 tick 隐藏期不更新位置或受击计时），再进行寻食与碰撞，最后 Move 和游泳位移修正。100 次有效更新的捕食延迟以 age>=107 表示。 |
| CM-38 | `Alien.cpp::FindNearestFood` 793–867 与 `ChaseBehavior` 869–914 | 保留按食物列表顺序的平方距离减 2500 偏置，以及活鱼替换候选时保留食物标记的源码行为；原版 +20/+40 追踪偏移和食物向下 .3 加速度共用。Boss 仍由既有 bossTargets 提供宠物和鱼类目标。 |
| CM-39 | `Alien.cpp::CheckCollision` 916–1010、`OnFoodAte` | 食物碰撞使用浮点位置与严格 -25/+65 界限；活鱼使用旧整数显示坐标与物种半宽。普通食物伤害为 type×2+4，药剂 type3 为20并播放爆炸及吞食声音。活鱼吞食由 Gus 自身扣15并设置受击计时；同 tick 可同时吞食食物和鱼。Board 普通与 Boss 入口不再重复扣血，先结算猎物再移除致死怪物。 |
| CM-40 | `Alien.cpp::Sync`、现有 Web checkpoint | Gus 保存可选 worldX/worldY 字段，复用 Sylv 的成对、有限及合理位置偏差验证；旧档从保存位置懒初始化。存档版本不变。 |
| CM-41 | `Alien.cpp::Update` 247–404、`FindObjectToShoot` | VT 记录当次积分前公布的整数 x/y，用于地面怪物发射位置及目标距离；发射方向仍按当次积分后的速度方向。使用整数左上角加半宽计算平方距离，严格排除零距离目标，同距离保留数组顺序。保留三枚经典导弹/两枚能量球及已有锁定保护。Ulysees 发射预备也使用相同距离有效性。 |

## 保留差异与明确取舍

- Gus 的跨模式空闲游荡尚未统一；Adventure 仍没有完整原版随机游荡状态。受控场景轨迹一致不意味着所有输入/随机种子下的物理完全一致。未新增原版随机调用或改变随机流实现。
- Adventure 食物仍用原有 Food type 与 delay；VT 使用自己的 diet/age。继续排除已拾取、snot 和未到保护期的食物。原版 CheckCollision 食物遍历未再次排除 snot，这项边缘行为暂不复制，防止改变已有收藏与照料规则。药剂爆炸的完整原版随机 Shot 粒子组及 RelaxMode 特殊逻辑未迁移。
- 仍使用现有 Web 的对象更新顺序、数组顺序、活鱼筛选和 Board 结算，不复制原版指针图。Gus 的新伤害在实体中计算，Board 再标记猎物死亡及播放吞食反馈。普通/ Boss 入口均避免重复伤害。
- VT 地面怪物这次只修复发射可观察的坐标和选择顺序：先保留旧显示位置，再在原有积分后发射时读取旧位置；并未把全部 Move/导弹更新代码重排成原版对象调度顺序。发射冷却、Destructor 发射闪光及 Ulysees 步态仍保留上版适配。Adventure 的地面怪物物理未迁移。
- 旧 Gus 档没有 worldX/worldY 时从现有显示位置开始积分；旧版客户端不保证兼容新字段。没有强制变更旧档版本。
- 原有姿态测试中对 Gus 连续位置的断言更新为整数显示语义，保留转身与速度断言；未修改既有通关脚本、种子、操作策略、重试限制或通过条件。
- 未运行原版可执行程序逐帧对拍、真实 GPU/音频、平台安装包构建或远程 CI，没有向 GitHub 推送。

## 实际验证

- WinFish 462/462 通过（新增 11 项）；PopLib 44/44 通过。
- 新测试覆盖 Gus 出场保护、100 次有效更新的活鱼延迟、食物标记保留、两种坐标碰撞、食物过滤、药剂伤害音效、Board 重复伤害/死亡奖励、受控跨模式轨迹、旧档/新档恢复与非法位置、两类地面怪物的旧显示坐标发射及零距离目标排除。
- 单文件 HTML 构建成功（103 模块，865 键×3 语言），原版资源 326/326；累计审计退出码 0，存档恢复探针 1376 次通过。既有真实图集探针结果与上版相同。累计审计使用最终相同玩法代码，在版本文字变更前启动；之后重新执行最终版本的全部游戏测试和 HTML 构建。
- 17 个共有审计字段发生变化，详见 `verification/v0.25.17-cumulative-delta.json`。Tank 2-3 成功通关用时 48779→59520 tick，均为第二次尝试；Tank 2-4 第一次→第二次通过；Tank 4-3 第一次→第二次通过；Tank 4-4 第三次→第二次通过；Tank 4-5 首次通过。变更影响后续共享随机流与累计收益，不能仅据一次通关脚本断定真实难度变化。VT 实际养护收益仍为60贝壳，继承累计余额变化使最终余额 9251→9892。
- 完整结果见 `verification/v0.25.17-resource-audit.json`；验证摘要见 `verification/v0.25.17-native-consistency.json`。

## 下一阶段

优先处理 Psychosquid 治疗状态机和浮点积分，并使用独立固定场景验证不同治疗路径；继续检查 Adventure 地面怪物物理、Ulysees 步态、随机游荡及多种子通关情况。实际原版和 Web 客户端仍需实机对拍。继续 Classic First。
