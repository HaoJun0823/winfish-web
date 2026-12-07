# Tank 4 原版目标动画时钟及投射物绘制候选

## 基线与范围

- 稳定版 v0.25.43：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`，本轮未修改。
- 上轮候选：`e9f1ff1ffa24370b30eef00d56205f26ae0d6771`。
- PopLib：`a80993af543fc6290b848037eb52b3821a8a5ad0`，本轮未修改。
- 沿用 `native-mt-tank4-held-draw-experiment`；不改变默认游戏模式，不发布正式版本。
- 原版参考源码已恢复并校验。原版完整 Board 连续运行次数仍为 0。
- 本轮范围为普通冒险模式 4-3/4-4 的四类鱼目标计时和映射投射物绘制，不扩展至奖励关、VT、隐身、Stanley 球轨迹或其他宠物目标。

## 实现与源码依据

1. `GameObject::GameObject` 初始化 mCrosshairAnimationTimer=0；`GameObject::Sync` 保存它；`UpdateCrosshairAnimation` 执行 (timer+1)%20；`DrawCrosshair` 使用 timer/4。
2. `Fish::FishUpdateAnimation`（Oscar 继承该方法）、`Breeder::UpdateAnimations`、`Ultra::FishUpdateAnimation` 只在 mMisslePtr 非空时更新计时器。普通活鱼的动画适配器在实际模型更新后调用 `tickNativeTargetPhase`。已死亡及暂停对象不推进。导弹在鱼更新之后出生时，导弹可在同帧更新，但鱼计时仍为0。
3. `Board::SpawnMissle` 仅设置目标指针，不清零目标时钟；`Missle::Remove` 清空目标指针，也不清零。`Missle::Shot` 的能量球反射分支保留目标引用。Web 使用现有唯一活动导弹目标引用投影该指针，不额外改变目标选择。
4. `NativeTargetMarker.ts`：目标独立时钟；解除锁定只隐藏标记，计数冻结；再次锁定延续；每20次更新循环。`Board` 使用真实目标计数绘制，Draw 自身不推进。
5. `RunSnapshot.ts` 对 Fish、Breeder、Oscar、Ultra 允许可选的 nativeCrosshairTimer 字段；仅 HeldDraw 实验模式可出现，整数0..19；零省略存储。旧实验快照缺少历史计数，加载时按0处理，不伪造旧相位。不改变存档版本或其他模式。
6. `NativeProjectileDraw.ts` 使用 nativeMissile.ix/iy 已发布的整数 Widget 坐标。普通导弹使用原版固定横向80×80源矩形（16个方向），不依赖图集 mNumCols；能量球使用原版两层加法混合和反射颜色；双头龙骨骼与头部碎片使用原版行号、镜像周期。跳过已移除对象。图集尺寸使用受控合成资源，非实际商业素材验证。
7. `mLastCoinTypeClicked`：Board::Unk09 在非奖励关直接返回；普通冒险模式不应改变此字段或引入奖励关同类型金币连锁排序。保存源码赋值位置及守卫检查证据。
8. 动态排序审计：原版 Board::SpawnMissle 只移动导弹和 Overlay2；SpawnShot/SpawnLaserShot 则执行完整排序。现有 Web 更新调度已区分两类创建，但 Board 绘制仍按固定类别排序。本轮未改动这部分物理顺序；后续需迁移完整事件间的持久绘制顺序及恢复策略。

## 原版源码专项验证

| 项目 | GCC | Clang | 每种编译器记录数 |
|---|---:|---:|---:|
| 64组目标生命周期场景 | 5760/5760 | 5760/5760 | 7008次目标标记绘制请求 |
| 投射物图像请求组合 | 918/918 | 918/918 | 1008次图像请求 |
| 合计 | 6678/6678 | 6678/6678 | 8016次图像请求 |

9份源文件固定原始及规范化LF SHA-256。参考端提取真实 Fish/Ultra/Breeder 动画函数、GameObject时钟及DrawCrosshair、Board::SpawnMissle、Missle构造/Remove/Shot/Draw/DrawHelper/IsTargetless。按脚本输入执行附件生成/移除、受击、反射、动画阶段、暂停与重复Draw。经理列表、音效、删除、随机数和非目标效果由fixture替代，不执行完整原版Update；外层Update暂停守卫按源码投影。参考Graphics记录原版请求矩形、颜色、镜像和混合方式。Web端执行实际Tank1Model.updateFish、真实导弹生成/移除/输入shot，以及实际Board.DrawFrame；独立投射物组合使用实际Graphics和生产绘制辅助函数。所有纹理与字体为合成或受控几何，不核对原版真实栅格。初始Clang编译因原版未进入的BALL拖尾分支存在int到float列表初始化收窄错误；最终GCC/Clang统一使用 -Wno-narrowing，不修改提取的原版函数。初始日志及最终源文件随证据包提供。

## 固定关卡回归

使用上一轮已归档的 batch-3 32条物理输入及Update/Draw流，未重新运行玩家决策。基线为本轮直接父候选 Draw-Layers 的实际重放报告，不是更早的 Render-Replay 输出。比较完整报告，仅排除绘制命令摘要/绘制检查点，以及在存档哈希中精确删除新增的 nativeCrosshairTimer 字段。原始完整快照哈希及非零相位单独记录。捕获快照本身仍经过真实RunSnapshot严格校验。

- 32/32投影游戏轨迹一致；21胜11败。
- UpdateFrame 957,882，DrawFrame 319,284，输入 522,539。
- 1,579 状态检查点全部一致，保留同数完整状态哈希。
- 428个完整哈希与投影哈希不同，共记录 2,320 个非零计数项（跨检查点累计，不代表独立鱼数）。
- 绘制请求总数 36,374,706 → 36,374,706，10/32绘制摘要改变；不把绘制改变解释为像素级验收。
- 只重跑batch-3，其他64场不计入本轮。

## 实际接入及回归测试

新增10/10实际接入测试，含同帧生成、暂停和无更新重绘、脱离及再次锁定、双目标、能量球反射、目标为空碎片、带/不带锁定的存档恢复、旧存档缺字段及非法值、旧模式不受影响、单列16方向图集原始矩形、已发布坐标、能量球及碎片绘制。

所选模型与UI回归428/431通过；PopLib51/51通过；便携 TypeScript 生产子集编译0错误。保留历史3项原断言失败：Actual meal performs growth, hunger fade, sound and removal；Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale；Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration。未放宽断言，无新增失败。

## 限制与下一阶段

本轮只迁移普通四类鱼及相关投射物，原版对象树动态绘制、任意事件间重排、商店排序集合的精确存档恢复、实际图集文件尺寸、裁剪/采样/像素、隐身和特殊分支仍未完整验收。原版完整 Board 连续运行仍为0；未执行完整前端生产构建、真实浏览器/Pixi/GPU验收。当前无本机测试要求，不合并稳定版。下一步优先以实际源排序回调为边界，迁移独立的持久绘制顺序，不以固定层级猜测替代生成顺序。

## 复现

先执行 `python tools/qa/native-capture-portable-build.py --winfish <Web仓库> --poplib <PopLib仓库>`。再运行 `python tools/qa/native-target-clock-oracle.py --native-source <WinFish-master/source> --out <新目录> --compiler g++` 或 `clang++`。以归档的 `previous-render/batch-3` 和父候选 `layer-replay-final.json` 运行 `node tools/qa/native-draw-clock-replay.mjs <固定流目录> <输出json> <父报告json>`。回归测试选择记录在 evidence/test-selection.json。
