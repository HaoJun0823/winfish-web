# WinFish Web v0.25.19 — 新生鱼保护及地面怪物发射

## 基线与范围

- WinFish Web `84587a66cc52b4e281289e8ef11971c02fec9a21`（v0.25.18），PopLib Web `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。
- 读取用户提供的 WinFish C++ 参考源码及原版资源。正式版本迁移 VT Breeder 临时后代与捕食保护、地面怪物目标排序和发射坐标，保留 Adventure 旧地面物理。实验版完整地面运动迁移另存补丁，不纳入正式客户端。

## 原版依据及修改

| 编号 | 参考位置 | 实现 |
| --- | --- | --- |
| CM-47 | `Breeder.cpp::DropCoin`、`GiveBirth` | 大型 Breeder 首先尝试既有永久后代逻辑；已有后代、容量已满等不能产生永久后代时，允许生成临时古比鱼。需求与现有数量的差值对应源码条件：现有数量不超过需求时允许再产一条。沿用 2160 tick 间隔及 Web 食物列表容量32。临时鱼出生位置按精灵左上角 +5,+10 换算至中心并保持 Web 边界。 |
| CM-48 | `Breeder.cpp` 891–895、`FishTypePet.cpp` 524–527、`GameObject.cpp::UpdateCounters` | VT 普通饮食 Breeder 临时后代保护 150 tick，特殊饮食 40 tick；沿用 Prego 40 tick。该保护与购买入场动画分离，保存使用现有 prey.delay 字段；古比鱼验证范围扩为0–150，其余鱼仍0–40。当前 Web 更新顺序会在出生后的同一次模型 tick 扣除一次，所以观察到149/39。Adventure 出生保护并无对应原版特殊分支，未新增普通模式免疫计时。 |
| CM-49 | `Alien.cpp::FindObjectToShoot`、`FindNearestFood`、`CheckCollision`、`Oscar.cpp`、`Ultra.cpp` | 新保护字段直接复用现有 preyReady 资格条件，因此普通怪物、导弹锁定及使用该条件的食物查询在保护期间排除新生鱼。永久鱼仍受独立所有权保护；Gash/Amp 等没有统一使用 preyReady 的宠物行为本轮未改，不宣称新生鱼免疫全部行为。 |
| CM-50 | `Alien.cpp::FindObjectToShoot`、`Update` 304–403 | 公共 groundLaunchTargets / groundLaunchOffset。整数显示坐标距离平方、严格大于0、稳定平局、已有锁定过滤，Destructor 最多三枚、Ulysees 最多两枚。Adventure 保存当次移动前的显示坐标用于发射与选择，VT 沿用上一版已修复的发射顺序。Adventure 旧位置仍是连续坐标，发射时取整数。 |
| CM-51 | `Alien.cpp::Update` 270–294、304–400 | 提取 advanceUlyseesStep 与 advanceGroundLaunch。VT 使用共用函数，保持旧帧步态、特殊状态速度限幅、严格超过 reload 才发射、reload-15 预备、转身延迟2 tick、无目标取消准备、150–199 重装。Adventure 完整步态、游荡、计时仍保留兼容逻辑；这两个函数不代表两模式已共享完整状态机。 |

## 完整地面物理实验

首次候选版本在 Adventure 两类地面怪物引入随机游荡状态、浮点位置/整数显示位置、出场冻结、旧显示坐标发射及同 tick 特殊动画递减，使用与 VT 相同的基础步态、发射计时和姿态推进。原有471项测试通过，新增11项聚焦测试通过，包含每种地面怪物800 tick 空闲跨模式比较、300 tick 实际存档恢复等。

但完整资源累计审计未通过：原脚本 `tools/check-game-resources.mjs:903` 的 `assert.ok(bred&&oscarBought&&breederDrawn&&petDrawn)` 失败，发生在此前 m.won 断言通过之后。未定位该联合断言中的具体标志；不能据此断言真实关卡无法通关，也不能仅据固定玩家通过断言原版完全一致。原始资源326/326及图集探针均通过。

正式版本缩小迁移边界：撤回 Adventure 地面怪物的新增游荡、双坐标、构造随机调用和新存档字段，保留发射坐标与目标选择改动、VT 共用计算以及新生鱼保护。保留原通关脚本、随机种子、重试上限及所有原有断言。完整实验补丁 `WinFish-Web-v0.25.19-ground-motion-candidate.patch` 针对 v0.25.18 基线，经 git apply --check 验证；它是未通过累计审计的实验实现，不应直接叠加到 v0.25.19 正式版本。实验补丁没有更新版本号。

## 兼容性与保留差异

- 正式版没有新增 Adventure 实体存档字段。VT 使用已有 prey.delay，但150 tick 的新值超出旧客户端40 tick 上限；新版兼容旧值，旧版不保证读取新备份。
- 源码的 Destructor 发射局部变量存在 shadowing；之前版本有意保留 Web 发射闪光，不在本轮照搬这一疑似原版问题。原版指针集合顺序、RelaxMode 发射间隔、完整对象调度及 VT 有限弹体数量仍有差异。
- Adventure 的完整地面状态机和鱼类浮点积分仍未合并，Psychosquid 的低血量激光兼容边界保持上一版。VT 婴鱼保护仍采用 Web 食物年龄与更新顺序，不是原版 widget 调度逐帧复现。
- 未进行原版可执行程序实机对拍、真实浏览器 GPU/音频测试、平台安装包构建或远程 CI，没有远程推送。使用源码与模型、资源命令回归，不能据此宣称完全原版一致。

## 正式版本验证

- WinFish 478/478，新增7项；PopLib 44/44。
- 新用例覆盖共用发射计时、远目标平局及坐标、Adventure 旧显示发射、VT 步态函数、两种临时后代保护、需求上限、导弹资格及真实备份恢复。实验候选的跨模式地面完整运动测试不计入正式版本的478项。
- 单文件 HTML 构建成功（103模块、865键×3语言）。保留原 WASM 音乐解码及许可证。
- 完整累计审计最终结果见文末。

## 下一阶段

将固定关卡的自动玩家覆盖条件与真实原版行为差异分开诊断，独立记录多随机种子的地面遭遇与鱼类积分；从实验补丁中逐步移植可验证的运动状态，而非为了通过单一种子随意调整原版参数。继续 Classic First。

## 最终累计回归

缩小迁移范围后完整审计退出码0，原版资源326/326，存档恢复探针1370次全部通过。与上一版共有字段中发生变化的字段：无。VT养护收益60贝壳，最终余额11747。完整记录见 `verification/v0.25.19-resource-audit.json`，变更见 `verification/v0.25.19-cumulative-delta.json`。累计审计使用最终相同玩法源码，在版本文字更新前启动；最终版本另行完成478项游戏测试与HTML构建。
