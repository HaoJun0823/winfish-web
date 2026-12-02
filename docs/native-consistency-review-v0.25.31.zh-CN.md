# WinFish Web v0.25.31 — 金币点击层级、Amp误触及整数出生回归复查

## 基线与范围

WinFish `868a6ffcd753d215b9a70b7b8677acfa052b24db`（v0.25.30）；PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。重新读取用户提供的原版 C++ 源码、原版资源及上一版 Git 仓库。正式运行时只修正 Adventure 模型中金币相对于宠物和食物的点击优先级。框架、WASM、三语字典、发行工作流、资源分发边界不变。整数出生位置及其组合候选仍未合并。

## 重新验证整数出生位置

`Breeder.cpp::DropCoin` 860–899行：繁殖时调用 `SpawnGuppy(mX+5,mY+10)`；`Board::SpawnGuppy(int,int)` 使用整数坐标创建对象。当前 Web 模型仍使用连续母鱼坐标。复现仅截断母鱼坐标的候选，准确基线 v0.25.30，原 `tests/tank4-final.test.mjs`（seed2026）：
- Tank4-3在500000 tick超时，金额9999194，蛋0，出生5479，宝箱5409，存活母鱼7、普通鱼4、Oscar10、Ultra4；Tank4-4及4-5通过。
- 在独立诊断副本只增加门槛统计：所有 Amp 主动放电条件同时满足的次数0；除普通鱼>=12以外的条件同时满足13363次，此期间最多10条普通鱼；首次ready为2700 tick、首次其余条件满足42760 tick。原玩家记录discharges0，但最终 chargeInterval=13600，说明实际放电次数并非0。
- 原生产测试玩家、种子、门槛、超时及断言保持不变。仅整数出生候选未继续运行完整累计审计；其补丁保留旧兼容测试的历史期望，因此不宣称全单测通过。

## 真实 Amp 调用诊断

新增 `tools/trace-amp-coverage.mjs`，在独立Node进程用预加载观察器执行原Tank4-3测试，记录 `Amp.clicks` 或 `chargeInterval` 变化、点击位置、重叠可点击金币、原测试调用位置和终末状态。只观测，不替换原输入、随机流或断言。门槛采样在模型开始及tick完成时；终末超时边界会多一个采样，非逐次原玩家门槛检查。精确原循环统计另列于JSON。

| 实现 | 明确Amp操作末次点击 | 收币调用末次点击 | Gus投食末次点击 | 实际放电 | 原单关测试 |
| --- | ---: | ---: | ---: | ---: | --- |
| v0.25.30 | 1 | 8 | 0 | 9 | win @46445 |
| 仅整数出生 | 0 | 50 | 3 | 53 | timeout @500000 |
| 仅金币层级 | 1 | 0 | 2 | 3 | win @46949 |
| 整数出生+金币层级 | 1 | 0 | 1 | 2 | win @29975 |

调用位置来自原 `tests/tank4-final.test.mjs` 的85、89、108行；分类表示三次点击中实际触发放电的最后一次调用，不保证前两次来自相同动作。原版规则见 `FishTypePet.cpp::MouseDown` 1703–1776（每次放电后冒险模式充能间隔+200）。因此旧测试的显式覆盖计数与实际触发次数不同。此处通过重叠点击及调用位置复现Web输入层级差异，不是原版可执行程序对拍。

## 正式修复（CM-77）

`Board.cpp::SortGameObjects` 2048–2053把鱼类宠物BringToFront，2104–2109再将普通金币置于前方；2119–2124将Niko珍珠置于前方。幼虫在1972–1977位于较低层级。当前Web绘制已有这种相对层级，但 `Tank1Model.pointerDown` 此前优先处理Amp、Walter和可收集snot，再选择金币。因此金币覆盖宠物时可能错误触发宠物技能。

正式版先查找最上方可点击的非larva Coin，若存在则收集并返回；否则依原逻辑处理Amp、Walter、snot，再处理较低层的larva。抽取 `collectPointerCoin` 复用既有金币领取、淡出清除、Niko珍珠通知及音效。保留已收集/移除对象不可点击、反向数组内优先级、原游戏输入有效范围及其他逻辑。不新增随机调用或存档字段，不改变Amp充能/受害对象/掉落规则。

原版 `Coin::MouseDown` 还包含战斗期间与怪物/导弹重叠时的转发以及局部坐标细节、同种金币重新排序；本轮未迁移。Amp原版mHeight80、mMouseInsets.bottom25和当前Web 60px点击区域仍有差异；转换来的Nostradamus被放电消除、原版随机粒子、VT点击层级也仍未处理。不能宣称完整原版鼠标调度已经恢复。

## 组合候选未合并的原因

整数出生+金币层级候选通过既有Tank4-3/4-4/4-5单关测试及556项单测，单关4-3为29975 tick。独立经营矩阵中总胜数未下降，但Tank4-3 legacy seed65537新增失败（3282 tick），原seed101失败消失。完整累计审计在Tank4-3第一尝试180001 tick超时，金额3373035、蛋0、Oscar及Ultra已购、宝箱1632、指定discharges0。未修改旧累计玩家和断言。不能仅以直接模型单关通过取代原累计UI流程。

两份当前基线的实验补丁已通过 `git apply --check`，分别为 `WinFish-Web-v0.25.31-birth-current-candidate.patch` 与 `WinFish-Web-v0.25.31-birth-and-coin-candidate.patch`。它们针对v0.25.30，不能直接叠加至v0.25.31。旧的完整摄食、整数追踪、Gekko、地面怪物及更新顺序实验亦保持未合并。

## 正式版验证

- WinFish 555/555（新增7项）：金币覆盖Amp、无效金币、幼虫层级、Walter及Niko珍珠、snot、部分点击存档恢复、只读放电观察器。PopLib 44/44。
- 原版资源326/326；完整累计审计退出0、1268次存档恢复探针通过。此前1435次，本轮因正常通关轨迹缩短等原因探针数变化，所有实际探针通过。既有资源图像绘制统计一致。
- 基线与正式版各172场独立对照，分别169、170次成功。标准战斗64/64、弱武器64/64、普通关卡15/16、Gekko8/8、Ultra4/4，两版均相同。后期Breeder由14/16增至15/16，解决legacy Tank4-3 seed17 @18822失败，seed101 @6399仍失败；普通Bonus1-1 seed2026 @1810仍失败。没有新增失败种子。战斗合计1774次checkpoint、98614次恢复后逐tick对照；经营3168次checkpoint相等性检查。
- 正式版累计4-3/4-4/4-5均首次成功，tick变化分别162664→46806、29591→38855、35189→42521。Tank4 Time Trial46325、Challenge973不变。VT养护实际收益60不变，继承贝壳余额导致最终余额9050→8908。共有累计结果变化字段：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, postgameResult, runProbes, tank4FinalResults, trialResults, virtualResult。不能将改变了的随机轨迹描述为全面行为等价。
- 正式累计审计及部分矩阵在独立coin-only checkout运行；核对选定生产运行时文件与该版本完全相同，最终版本重新执行全部单测、HTML构建、战斗/弱武器及Gekko矩阵、Amp CLI复现。单文件HTML106模块，865键×3语言。环境Python spreadsheet warmup警告不影响资源及累计审计退出0。

## 复现

```bash
npm run verify:amp:coverage
node tools/trace-amp-coverage.mjs /path/to/compiled/baseline /path/to/compiled/candidate
```

诊断工具JSON中 `exitCode` 是被测旧测试的真实退出码；命令成功输出诊断不表示候选通过。累计完整审计仍使用原命令。详细结果位于 `docs/verification/v0.25.31-*.json`。历史补丁必须各自在准确父提交独立使用。

## 限制及下一步

未运行原版可执行程序逐帧对照、真实GPU/音频、平台安装包构建或远程CI；无远程推送。下一步宜复查原版金币战斗点击转发、Amp命中范围及累积入口随机状态，再独立推进整数出生；优先区分真实用户输入问题与人工覆盖条件，避免靠随意更换种子掩盖回归。Classic First。
