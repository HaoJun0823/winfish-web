# Tank 4：Gus 连续运动、摄食和死亡副作用实验候选

## 1. 基线与范围

从 `8b22d64`（Board 入侵实验候选）继续。新增独立实验模式 `native-mt-tank4-gus-experiment`，显式使用 `makeNativeGusRandom(seed, globalSeed, order)` 启用，继承之前 Invasion / Coin / Ultra 等实验机制。适用范围仍为普通 Adventure 4-3/4-4、既有 Prego / Blip / Amp / Gash 宠物组合。正式稳定版 v0.25.43、历史实验模式与 PopLib 保持不动，不合并、不发布、不远程推送。不要求本机验证。

本轮目标为 Gus 的连续 Update、目标选择、普通食物和鱼类摄食、死亡粒子与随机数。不是所有敌人的战斗系统或整个原版 Board 迁移。

## 2. 源码迁移和实际接入

- 新增 `src/gameplay/NativeGus.ts`，在实际 `Tank1Model.spawnNativeInvader` 保存 `Alien` 构造时的移动状态；构造随机消耗不变，初始化追踪延迟100、方向状态切换计数20、特殊移动计数40，保存独立 Widget 坐标和连续运动坐标。初始 foundFood 取 false（原版构造未显式赋值，通常由 FindNearestFood 设置）。出生倒计时15；递减后仍大于8时直接返回，不执行追踪延迟递减。出生位移、移动状态计数与无目标时的 seed%10/%4 选择遵循原版。
- `FindNearestFood` 从整数 Widget 中心查找：先扫描食物列表，符合 delay<=0 且不是 snot 的候选使用距离平方减2500作为下一次比较阈值；并非给所有食物统一打分后简单取最小值。追踪延迟小于1才允许鱼类参与。若后续鱼类替代食物成为更近目标，原版保留此前 mGusFoundFood 标志。追踪加速度根据该标志选择偏移20/40，并使用连续运动位置。Web 鱼类目标列表按现有 livestock 的物种/列表顺序投影；原版实际是 std::set<GameObject*> 指针遍历，尚不能保证真实 Windows 堆分配顺序、多个同时碰撞候选以及同距目标等价。
- 食物碰撞以连续中心 (x+80,y+80) 判断严格内点，条件为食物 Widget 坐标的 x/y 均在(-25,65)边界内、delay==0、hitFlash<6。一级/二级/三级普通食物分别造成4/6/8伤害；保留 type3 特殊食物20伤害及爆炸副作用。筛选目标的 snot 条件与实际碰撞条件不同，未将其混为一谈。本轮特殊食物仅作为独立 fixture 支持 type3 和 snot 分支，并不声称普通 Tank4 可获得这些特殊食物；VT exotic food 披萨/鸡腿/冰淇淋、Relax 等非当前范围。
- 鱼类碰撞在同一 tick 可继食物碰撞之后发生；按旧 Widget 整数中心检查严格阈值，普通鱼 x±45/y±65、Ultra x±70/y±85。每次最多吃一条鱼，扣15生命，播放 native chomp，碎片为2..4次尝试，按源代码分别先抽 X 后抽 Y（不是双参数编译器顺序）；Ultra 碎片偏移55，其他15。鱼类直接从实际列表移除，无额外死鱼对象。原版还涉及影子、附着导弹、死亡统计等管理，当前只映射已支持对象副作用，不是完整 native object ownership。
- 原版先处理目标和碰撞、限制运动坐标 x=-10..490 / y=85..290、积分、hitFlash/追踪延迟递减，调用 Move 后才执行 UpdateAnimations，额外动画位移不回写 Widget 坐标。新状态保持该次序。使用原版十帧转身、游动计数及快慢泳姿额外位移公式，prevVX 非零符号更新，连续位置和整数位置分别保存。新 Gus 绘制/血条使用 Widget 坐标；该 Board.ts 渲染改动未在完整前端构建或浏览器中验证。
- 即使碰撞导致 health<=0，也完成本 tick 的后续运动、Move 和动画，再调用移除；按旧 Widget 位置(+25,+25)产出钻石，经普通 Coin 工厂初始化。移除 Gus 后若敌人/导弹均空，保持36 tick 喂食延迟映射。原版 Remove 中的其他完整对象管理/音乐仍不在范围。
- Gus 死亡时依据实际 Alien::Remove 产生4..6次气泡请求、8..12次爆炸粒子请求、4..6次烟雾请求。气泡、三参数 Shot 抽取遵循显式 RTL/LTR 参数顺序，拒绝创建仍消费调用参数抽取。气泡经已有30容量和全局 Rand 构造，Shot 经20逻辑容量（合计已有 Oscar/Ultra 碎片、Gus 粒子和当前 Web 通用 shot 数）。新增 `nativeGusShots` 支持类型1、3、4、5、6、7，保存透明度、类型、年龄、位置；烟雾每 tick y-=2，年龄>39移除；爆炸 alpha>150 每 tick 年龄额外增加1，年龄>19移除；chomp年龄>10移除。与现有 live widget 调度连接。原版 Shot 构造读取未初始化 mShotType，沿用显式零存储假设（无额外初始延迟），不宣称真实 Windows 内存值。Web 通用激光寿命及不同粒子池的完整原版插入/排序尚未等价。
- EXPLODE / EXPLOSION1 采用新 Gus 路径共享的3 tick 固定样本冷却；普通摄食 slurp 和 chomp 走既有 Board nativeSound 随机数路径。完整跨所有敌人/武器/对象的共享音效计时仍待完成。新模式快照校验 Gus 运动字段、两套坐标、粒子类型和年龄、音效计时以及两种 native 碎片/粒子池合计容量；旧模式不要求新字段。

## 3. 真实 C++ 专项 oracle

`tools/qa/native-gus-oracle.py` 锁定14份源文件的 normalized SHA-256。编译实际 `Alien::Update`、`AlienUnk01`、`TankHasFish`、`FindNearestFood`、`ChaseBehavior`、`CheckCollision`、`OnFoodAte`、`UpdateAnimations`、`Remove(bool)`；Board HasAnyFish / Unk12 / SpawnShot / SpawnBubble / PlayChompSound / PlaySlurpSound / CanPlaySound / PlaySample；Food 和 Fish 实际移除函数、Shot 构造/更新/移除、Bubble 构造和生成、GameObject::UpdateCounters / CanDropCoin、Widget::Move，使用真实 MTRand，Windows unsigned long 明确为 uint32_t。WinFishApp::CanAlienChaseAnyFish 取源码的非 Relax return true，外壳断言不进入 Relax。未触发的其他敌人/VT 分支由断言型回调隔离，不声称验证。OS、声音实例、Coin drop、对象归属及 Widget 管理为明确最小外壳。初始猎物坐标、种类和顺序来自独立 fixture，native std::set 指针顺序用连续分配数组固定并与 Web 物种列表顺序对应。猎物不在该场景中自行运动，气泡只验证生成而不模拟整池 update；其他已占用 Shot 槽为固定 fixture。原版和 Web 分别连续执行 Gus 更新及其新粒子更新，未把 Web 运行轨迹作为 C++ 输入。

GCC RTL 与 Clang LTR 各884场景，22,572/22,572逐步记录一致，18,656次 Board seed、2,037次全局随机输出、675次映射摄食/捕食/产币事件一致，最大浮点绝对误差0。覆盖出生、移动状态、墙边、转身、特殊快泳位移、食物延迟和碰撞、普通鱼及 Ultra 的严格碰撞阈值、同 tick 摄食及捕食、死亡后尾部更新、爆炸和烟雾的生命周期、满额拒绝、气泡容量、音效冷却和暂停。真实 native Board、独立 Windows 堆对象顺序、完整战斗连续轨迹均不属于本次证明。

新增 `tests/native-gus-tank4.test.mjs` 10/10；实际新模式生成、出生保护、运动 RNG、食物与鱼同 tick 捕食、原版目标标志保留、共享 Shot cap、爆炸冷却与粒子更新、实际 Web live Board 同帧调度、存档和旧模式隔离。选定历史及新增模型测试137/140，原三个失败断言保持不变，未新增失败；PopLib 6/6。实际模型 TypeScript 编译与执行仍有既有10条传递 UI 编译诊断，无 gameplay 诊断。完整 PixiJS 客户端构建、浏览器渲染验收未完成。

## 4. 固定开局和完整关卡矩阵

48次固定 Web 重放，与上一轮 Invasion 的314,620条已映射记录逐项一致（仅排除明确 experiment 元数据标签）。固定开局在首轮入侵前结束，因此不是 Gus 战斗本身的 native 连续对照。

同一既有自动玩家、四种子、两关、两种投食策略，实际执行父模式32场及新模式32场。父模式32/32完整结果对象（含 traceHash）与上一轮一致。新模式31/32胜负保持、19/32结束tick一致；一场从失败变为胜利：

- Tank 4-3 / seed101 / legacy / LTR：上一轮 gameover 49099 ticks，本轮 win 44873 ticks，最终余额1410，覆盖 Ultra 购买、23次 Ultra 摄食、53次珍宝拾取。
- 其余场次没有新增败局；above共16/16胜利，legacy共1/16胜利；共17场胜局覆盖 Ultra/珍宝路径。该个例仅证明当前 Web 投影的结果变化，不证明完整原版一致性，也不能据此判定此前 legacy 退化已解决。

| 模式 | legacy | above | 合计 |
|---|---:|---:|---:|
| v0.25.43（历史稳定数据） | 7/8 | 8/8 | 15/16 |
| 复核 Invasion RTL | 0/8 | 8/8 | 8/16 |
| 复核 Invasion LTR | 0/8 | 8/8 | 8/16 |
| 新 Gus RTL | 0/8 | 8/8 | 8/16 |
| 新 Gus LTR | 1/8 | 8/8 | 9/16 |

above 胜局平均 tick：RTL 26481.4→28231.8，LTR 27933.1→26670.8。未修改自动玩家策略或测试标准。旧策略大部分仍失败，不因个别改善而合并正式稳定版。矩阵与固定重放均是 Web-to-Web。

## 5. 剩余机制与下一步

本轮保留过去明确的鱼类正向 mVX、Shot mShotType 零存储假设，以及可用影子槽、Blip 绘制副作用投影、Gus 初始 foundFood=false 和原版目标遍历顺序未还原等限制。真实原版完整 Board 连续运行验收记录仍为0。原版完整对象指针顺序、所有动态影子与附着导弹管理、完整激光及粒子统一列表、完整音效冷却、宠物战斗伤害、战斗期间 Coin 点击转发均尚有缺口。

下一步优先做同样继承 Alien::Update 的普通 Balrog / Psychosquid 联合入侵：从非 Gus 追踪保护、运动状态与动画，以及 Psychosquid 定时/低血量变形、受击处理和死亡副作用入手，避免继续微调已验证 Gus 参数。之后再推进 Destructor / Ulysees 导弹、Bilaterus 完整头骨运动与战斗输入。

## 6. 复现命令

- `python -S tools/qa/native-gus-oracle.py --native-source <WinFish-master/source> --out <new-dir> --compiler g++`（Clang 同理）
- `node --test tests/native-gus-tank4.test.mjs`
- `node tools/qa/native-rng-matrix.mjs . report.json --gus-only`；父模式复核 `--invasions-only`
- `node tools/qa/native-board-trace/replay-web.mjs manifest.json <new-dir> . --gus`
- `python -S tools/qa/native-gus-replay-check.py --old <上一轮 fixed-invasion> --new <本轮 fixed-gus> --out compare.json`

证据包含最终提取的 C++、独立场景、逐步原始输出、源文件哈希、编译和测试日志、完整矩阵、固定重放及复现脚本。独立重复旧轨迹逐条比较需上一轮 Invasion evidence.zip 的 fixed-invasion。临时编译产物不作为发行物。

最终快照校验与渲染源码修改后，再次完整执行新模式32场，32/32完整结果对象与首次新模式矩阵相同。总计本轮实际关卡矩阵执行96场（父模式32、新模式32、最终复核32）。
