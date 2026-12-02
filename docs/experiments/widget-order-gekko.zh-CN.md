# Food 更新顺序与 Gekko 完整运动实验（未合并）

两份补丁均以 v0.25.25 (`884f7e1d137addf6dae50e9ab28adee6dc7cdc05`) 为基线，已通过 `git apply --check`。PopLib 固定为 `7caea613bad54483b212e101df6923251771d078`。

- `WinFish-Web-v0.25.26-food-order-candidate.patch`：仅将正常关卡/最终战斗的 Food 更新提前到普通游鱼之前。并没有同时恢复 Penta/Grubber 在 Food 之前、Larva 在 Gekko 之前、Ultra 在 Breeder 之前、宠物后置、特殊鱼的二次排序或动态迭代器语义。原有518项单测通过516项，Tank2-3 @3330、Tank4-3 @4767 游戏结束。对 v0.25.23 完整摄食候选单独实施相同顺序调整，首餐诊断仍未在前201 tick进食。这个实验不是完整原版调度迁移，不足以证明原版排序导致通关失败。
- `WinFish-Web-v0.25.26-gekko-motion-candidate.patch`：Gekko 的 Larva 整数 +20 排序、+36 追踪、三档水平和两档普通垂直加速度、整数猎物碰撞、105/360边界、Speedy计时触发。VT 普通碰撞共享函数，保留VT追踪近似。原有518项单测及新增6项专项（修正测试边界后）均通过；独立标准/弱武器各64场及 Tank3-2/3-3 各四种子均通过。但原有累计资源玩法审计在 Boss 通关之后的 Bonus Adventure 1-1 失败（原断言，未改变种子或玩家）。不能以短场景成功代替累计通过。未合并。
- 正式版仅恢复 Gekko 摄食后的图像淡出和提取 VT 既有碰撞矩形；不改变排序、加速度、食物资格、出生坐标或随机流。

复现：使用独立 clone/worktree 检出准确父提交，初始化正确的框架子模块，应用其中一份补丁后构建。不能直接叠加到 v0.25.26。完整结果及首餐逐tick轨迹见 `../verification/v0.25.26-*-experiment*.json` 和 `v0.25.26-food-order-experiment.json`。
