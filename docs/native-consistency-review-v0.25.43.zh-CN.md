# WinFish Web v0.25.43 — 本机一致性测试交接

## 本轮目标

维护者希望使用本机 AI 运行重复测试。本轮不引入新的鱼类物理候选，
而是建立可交接、可执行的固定验证流程，保留 Classic First 持续维护目标。
L1/L2 为 Web 自身及前后版本回归，L3 为参考 C++ 方法级对照，
L4 为真实客户端与原版运行时。后两者不得由 Web 回归数字替代。

基线 `48894ad444ee63fdfba9d548d929dbc4742c1090`，配套 PopLib `7caea613bad54483b212e101df6923251771d078`。
实际双版本测试的新版 commit 为 `4759ea53fc56f79a1456fd384637c87c6323f40f`；最终后继提交只添加
交接文档、可选浏览器冒烟脚本、规范化轨迹比较器及验证记录，不改运行时或固定回归驱动。
游戏机制保持 v0.25.42，版本元数据更新至 v0.25.43。

## 已完成工具

- `tools/qa/run-local.py`：默认构建隔离 checkout，各自运行单元测试，
  将实际 dist 与匹配的框架复制至临时目录；两端用同一份冻结测试驱动。
  比对病例身份/完整场数、全部结果字段、资源数、累计结果、可选源码oracle。
  记录 Git、gitlink、哈希、命令及原始日志。清理旧 WINFISH_* 重放环境。
  退出0 matched、1 regression、2 incomplete、3 review；未完成测试不能算通过。
- `tools/qa/native-oracle.py` / `native-oracle-web.mjs`：在本机提取指定真实
  C++ 函数体并用编译器运行，限定普通动画/饥饿/食品环境。
  Web端使用实际编译helper、Food.tick、Fish getter及ground绘制命令。
  只为Food世界坐标设置1e-9绝对容差。源码指纹和向量结果可追溯。
- `tools/qa/test-local.py`：8项QA工具测试；`test-traces.py`：
  1项包含轨迹匹配、字段差异、缺失样本、契约不符的测试。均实测通过。
- `browser-smoke.py`：可选Playwright真实启动/导入/恢复/导出/刷新验证，
  使用独立浏览器context及合成档案。已核对语法、真实QA备份codec辅助函数；
  尚未实机执行。`compare-traces.py`：严格标准化JSONL比较；
  **没有提供完整原版运行时采集器**，采集接入仍需原版参考工程实际构建。
- `docs/qa/local-consistency.zh-CN.md`、`docs/qa/native-runtime-trace.zh-CN.md`
  与 `本机AI任务.md`：完整命令、范围、阻塞处理、证据回传说明。

## 实际双端试运行

本环境使用已构建 dist（明确 `--prepared`），基线为上一版正式归档，新版已实际
执行 npm run build:html。Node v22.16.0，GCC编译真实参考方法。
`run-local.py` 完整执行两端，实际退出0，报告 matched。
每端 WinFish 620/620、PopLib 44/44；六组矩阵各172场，170次成功，
2456次快照检查、49307次恢复后逐tick战斗比较。全部对应字段完全一致。
两处既有自动玩家gameover仍保留：Bonus1-1 seed2026 @1810、legacy 4-3 seed101 @6399。
每端326/326资源加载、1293次累计恢复，所有累计结果字段完全相同。
两端各执行17694组C++方法对照，均无差异（合计35388个逐向量比较），
不是35388场关卡或全游戏原版一致性证明。

| 原版方法组 | 每端向量数 | 匹配数 |
| --- | ---: | ---: |
| Penta | 720 | 720 |
| Grubber | 15120 | 15120 |
| Hunger | 264 | 264 |
| Meal | 30 | 30 |
| Breeder row | 72 | 72 |
| Food | 1488 | 1488 |

C++外围stub不模拟真实歌曲、屏保、命名鱼、隐身、完整RNG/Widget调度、
Zorf抛射、真实烟雾与音画等；仅验证明确限定的函数及字段。
原版参考源代码与零售游戏二进制不是同一个证据对象。
第一次扩展真实绘制命令时缺少本机PopLib模块链接，导致 Web oracle exit1；
补齐正确依赖后重测，最终两端全部完成。环境Python启动打印过无关spreadsheet
warmup警告，不影响实际退出码。Windows MSVC、默认依赖安装/构建分支及
Playwright真实客户端未在本环境实测；已给出本机命令，不能宣称这些通过。
未实际执行原版可执行程序或平台构建/远程CI，未远程推送或创建Tag。

## 接下来的分工

本机AI执行固定测试、保留报告并回传错误；本对话负责核对机制与设计改动。
不要让本机AI靠自动修改断言、种子或参考结果来取得绿色测试。
下次优先增加 Breeder 运动与摄食、Zorf/Nimbus 食物机制的可执行源码对照，
用本机结果驱动真正的迁移。完整游戏运行时对拍需要先确认参考源码可构建，
再设计共享输入、对象身份和随机流的双端trace适配器。Classic First。
