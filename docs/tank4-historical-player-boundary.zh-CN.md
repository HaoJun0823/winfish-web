# Tank4 历史玩家门槛、首餐迁移边界与完整胜利回放

父 WinFish `95a876893fb280f318ea4303e8d7b7be146b71ee`，PopLib `9437252cc4f6eafa4215dafef3db371c85302b05` 不变。
本轮仅新增 QA 驱动、独立测试、复验说明。生产游戏、客户端、随机数、存档、
五项原始历史测试、正式版本均不改变。

## 独立实际构建
稳定版 `362c6a4f74f8402fbdf316b0a36e059af17feeb8` / `7caea613bad54483b212e101df6923251771d078` 的原五项历史测试5/5。
当前父候选五项0/5。完全相同的诊断驱动、LCG seed2026、
201 active tick 观测窗，实际独立构建结果：
- stable: legacy66 / above9
- cbad20220cf7cac1a7bc657372bb25c858db398e: legacy null / above8
- 37c46e0dbd7ce1d86d170faf4be9a6eb62a0bd97: legacy null / above7
- 当前: legacy null / above7

旧稳定版是历史Web实现，不是独立原版Board运行。上述迁移边界与历史局部
C++ oracle 评审记录一致，不能证明回退任一迁移才是原版正确行为。
不能根据旧胜利结果倒推未知原版初始化、食物模式或随机流。

## 同一历史玩家独立对照
`tests/tank4-final.test.mjs` SHA256 `08163e783059de20f3515f62e59083784f55e636788d6a631ebd4dbfe50955ca`。
新 `tools/qa/tank4-historical-player-audit.mjs` 固定完整文件 SHA256，提取原 play，
保持全部原断言。Legacy 执行原函数；Above 仅替换唯一普通鱼投食坐标表达式，
复用已有 diagnosticFeedingPoint('above')。不修改投食阈值、购买、攻击、宠物、
关卡、胜利条件、随机数及迭代上限。只在 QA 增加实际模型观察器。
固定4种子17/101/2026/65537 × 3关 × 2策略，各运行两次。
Legacy 3/12胜利；Above 11/12胜利。24/24重复报告字节一致。
seed2026原Legacy三关都在408 tick gameover，10次实际成功投食，0次进食；
Above三关实际通过原胜利/功能断言，tick29317/26692/28965；
实际首餐均tick7。4-3 seed65537 Above 6342 tick gameover，保留失败。
不同策略控制组不可代替原Legacy门槛，未修改原测试文件。

## 完整回放
从旧用户上传证据包 manifest 核验并恢复历史完整输入及像素报告。
实际 RGB565 全帧回放（LTR/Above，4-4 seed17）28422 Update、29238输入、
9474记录Draw与最后一帧，9475/9475 Packed/RGBA，47/47完整检查点，
成功通关；三次 CPU 设备恢复注入，2/2字体图集释放、残留0。
严格 verifier 退出0，release marker 绑定实际报告及原 trace SHA256。
两条短回放各146帧，合计292/292 Packed/RGBA，6次CPU恢复，4/4字体释放。
实际32条固定 Web physical 轨迹、6432 Update，与父参考哈希一致。
8份旧首餐记录哈希一致；历史首餐 gate 仍退出1。
真实 Windows、商业资源、GPU、真实持久化存储与安装包本轮未验收。

## 原版证据交接
当前可见上传文件中没有完整锁定原版源树，25个关键源码 pin 0/25，
check-only 退出2。原版持续Board及未知 m0x18c 观测仍阻塞。
另交付首餐采集包（16固定计划/32实际Web physical参考/原有采集钩子/
本机优先执行说明），不含原版源码、可执行文件、私人档案或商业资源。
不以Web、fixture、历史局部oracle替代真实连续native运行。
下一步：取得原版源码和原始真实首餐trace后定位首个完整系统分歧，
再决定是否修改生产算法或在原版证据支持下迁移历史测试契约。

## 复验
先构建精确 PopLib 与 WinFish；分别构建 stable、cbad202、37c46e0。
```
node tools/qa/tank4-firstmeal-boundary.mjs new-boundary.json /stable /breeder /food /current
node tools/qa/tank4-historical-player-audit.mjs new-legacy legacy
node tools/qa/tank4-historical-player-audit.mjs new-above above
node --test tests/tank4-player-audit.test.mjs
node tools/qa/breeder-first-meal-gate.mjs new-firstmeal
```
最后一项仍退出1。全量 WinFish1511/1516、PopLib529/529；
新增3项独立诊断测试通过，无新增全量失败。
正式稳定版 v0.25.43 不变，不发布 v0.25.44。
