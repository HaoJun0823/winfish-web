# 交给本机 AI 的任务（直接复制正文）

你只执行 WinFish Web 本机一致性测试与证据收集，不负责修复游戏，不需要理解全部 C++。

目标：使用冻结的本机 QA 工具包，比较两份独立 Web Git checkout，运行 L1/L2/L3；
有条件时执行有限真实浏览器测试。项目已发布，不能假称全游戏原版一致。

1. 先确认用户提供/指定的五个路径：QA kit、before repo、after repo、自己的原版资源 ZIP、
   自己的参考 C++ 源码 source/WinFish。若路径不明，请先在用户指定项目目录查找并列出候选，
   不要扫描无关私人文件。不要覆盖用户的正式仓库或存档。
2. 阅读 kit/docs/qa/local-consistency.zh-CN.md。确认两份 Git HEAD、git status、PopLib gitlink
   与子模块 HEAD。使用独立 checkout 和正确 lockfile 安装依赖；不得 npm update、
   变更源码、修改测试、重置种子、放宽断言或删除历史失败。必要的安装需用户许可。
3. 运行 tools/qa/test-local.py 和 tools/qa/test-traces.py。然后执行：
   python tools/qa/run-local.py --before <before> --after <after> --assets <original.zip> --native-source <source/WinFish> --out <新报告目录> --jobs 4
   默认重新构建。没有 C++ 编译器可以明确省略 --native-source，记为 L3 未测；
   不伪造原版通过。不要擅自使用 --prepared 或不同种子规避失败。
4. 保留每条命令的实际退出码、report.json、两端矩阵/campaign JSON 与日志。
   0=固定覆盖匹配（可有共有失败），1=回归，2=未完成，3=差异待审。
   对比必须按病例和字段；不能把 170/172 说成原版一致性百分比。
   若有错误，保留第一处实际断言/编译/运行错误，不反复修改代码来追求绿色。
5. 可选：按指南执行 browser-smoke.py（独立临时浏览器档案，不读写真存档）。
   实际音频、GPU、手机、客户端另行标注“通过/失败/未测”，不得从模型测试推断。
   可选在独立参考源码副本试编译 WinFish.sln 的 Debug|Win32，保留日志；
   这不代表零售原版程序被验证。未有真实 native trace 采集器，不编造 trace。
6. 输出一份简短中文总结：before/after commits、工具版本、L1结果、
   L2每组完整场数/新增失败/具体差异字段、L3各组匹配数量、L4真实已测范围、
   阻塞项、原始报告路径。打包报告文件与错误日志，必要时提供合成测试截图，
   不包含原版游戏资产/原版 exe/真实档案/任何密钥。不执行 GitHub push/release。
   只汇报实际运行结果；未运行项明确写未测。任何有意改动请等维护者另行授权。
