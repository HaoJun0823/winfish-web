# WinFish Web v0.25.32 — Amp 命中区域与转换型 Nostradamus 放电

## 基线及范围

WinFish `5c30f81b92d89c4858982d3a6338b62ee6907771`（v0.25.31），PopLib `7caea613bad54483b212e101df6923251771d078`（v0.6.2）。使用用户原有 C++ 参考源码、原游戏资源和上版 Git 仓库。正式版恢复 Adventure Amp 对转换型 Nostradamus 的放电处理，并统一 Adventure/VT Amp 点击矩形。保留旧金币优先级、充能算法、普通古比鱼钻石上限、WASM、三语言字典、发行工作流及商业资源分发边界。未修改整数出生候选、旧玩家、旧测试种子或累计断言。

## 源码及实现

- CM-78：`FishTypePet.cpp:110–119` 的Amp widget宽160、高80、底部鼠标 inset25；`Widget.cpp::GetInsetRect`（420–422）扣除 inset，`WidgetContainer.cpp:128–139` 使用该矩形选择 widget。`PetPointer.ts::ampPointerHit` 对已发布整数坐标使用左/上包含、右/下排除的160×55矩形。Web 仍接收连续指针坐标。Adventure及VT（包括Presto变身）共用此函数，不变更Walter的矩形、其他点击顺序或宠物状态机。
- CM-79：`Fish.cpp:709–719` 小鱼吃特殊食物后产生 `PET_NOSTRADAMUS`，设 `m0x240=1`；`FishTypePet.cpp:1747–1764` 放电时选择非Presto且该标志大于0的Nostradamus，`GameObject.cpp::RemoveHelper02` 直接移除对象，不创建普通鱼尸体。Web用现存 `convertedNoses` 数组区分身份，放电后清空该数组，正常选择与Presto变身保留。每条转换宠物额外产生一枚 penta-diamond，不计入普通鱼上限。按原版将转换宠物奖励生成在放电Amp的坐标（整数x+15,y+10）。回调传入实际Amp实例，支持Presto Amp，保留缺少普通鱼时的紧急购买鱼及死亡音效。
- 原版放电还生成随机类型3..5的Shot效果；本轮继续使用既有Web放电视觉适配，不新增原版随机抽样。普通古比鱼掉落仍保留既有连续坐标，不在本轮改动。VT目前不拥有Adventure转换宠物列表，VT仅迁移命中区域，不新增转换型宠物机制。既有Amp充能及各模式的特殊行为不在本轮范围。没有新存档字段。

## 参考源码疑似缺陷 NATIVE-005

`Coin.cpp:547–595` 战斗覆盖判断使用 `mX+x,mY+y`，但调用 `aBoard->MouseDown(x,y,1)` 时传入局部坐标。`WidgetContainer.cpp:128–139` 输出相对于widget的坐标，`WidgetManager.cpp:667–671` 传递该值；`Board.cpp:1517–1569` 直接用收到的x/y作战斗判定。由此可见参考重建源码内的坐标语义不一致。对真实原版二进制的影响尚未确认，不能宣称其必然存在此BUG。本轮只登记至 `docs/native-bug-audit.zh-CN.md`，保留Web的现有收币优先行为，既不复刻可疑局部坐标，也不擅自引入全局坐标的双重点击效果。下一次有原版实机时可对照金币上/下部、普通怪物、双头怪活动头和导弹重叠场景。

## 验证

- WinFish 561/561（新增6项），PopLib 44/44。新测试覆盖整数矩形边界、VT命中、真实snot转换、普通/Presto宠物排除、45条普通鱼的40颗钻石上限之外再产生2颗转换宠物钻石、Presto Amp奖励原点、部分点击快照恢复及60 tick继续对照。
- 仅转换宠物修正的独立构建完整累计退出0，1268次恢复探针；共有结果除localizationResult字形数量统计外与v0.25.31相同。
- 正式组合候选完整累计退出0，原版资源326/326，1240次恢复探针全部通过。Tank4-3/4-4/4-5通关分别45599、28111、34187 tick，4-4第一次在3314 tick失败，第二次成功，原重试条件保持不变。v0.25.31为46806、38855、42521 tick且无重试。12个共有结果字段变化：adventureRecordResult, backupResult, bossResult, challengePurchase, challengeResults, localizationResult, postgameResult, runProbes, tank4FinalResults, tank4FinalRetries, trialResults, virtualResult。既有视觉反馈统计相同。VT实际养护收益60不变，继承余额导致最终贝壳8908→8837。两次审计的localizationResult中简/繁字形数分别比旧版少2，字符串数、字体数与各界面测试均通过；未修改字典或确认该计数变化的唯一原因。
- 两版各172场独立测试，均170场成功，两个已有失败为普通Bonus1-1 seed2026 @1810与legacy Tank4-3 seed101 @6399。全部对应结果字段一致，包括轨迹哈希；标准64/64、弱武器64/64、普通15/16、Breeder15/16、Gekko8/8、Ultra4/4。战斗合计1774次checkpoint、98614次恢复后逐tick对照。原Amp追踪的3次实际放电、门槛及最终结果完全一致，单关46949 tick通过。
- 两个累计审计在最终版本文字更新前启动，正式运行时源码与最终构建一致。单测和单文件HTML已完成最终版本构建（107模块、865键×3语言）。独立矩阵使用相同运行时构建。Python环境的spreadsheet warmup警告不影响资源解码及审计退出0。

## 下一步及限制

整数出生及其他未合并物理实验仍保留，优先研究累计Tank4-3的真实入口、Amp覆盖策略与对象调度之间的差异。原版实际可执行程序、GPU/音频、平台安装包与远程CI均未执行；未远程推送。Classic First。
