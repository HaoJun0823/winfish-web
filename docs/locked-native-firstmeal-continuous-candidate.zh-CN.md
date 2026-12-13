# 锁定原版源码恢复及连续首餐对照候选

## 基线与范围

WinFish-Web 父提交 `6228844bc61772f8be5daaf289ed8855ff8db5ef`，PopLib-Web `9437252cc4f6eafa4215dafef3db371c85302b05`。
用户提供的 WinFish-master.zip SHA-256：`590465fc268e8a3f67b25717b97dcd4142dc4479adbb1b7f8a525fe69082dde0`。
25 个历史源码锁通过。原始工程 686 个文件未修改；插桩副本 687 个文件（排除原 DLL/EXE）。
11 个既有文件插桩、2 个新增头文件；两次独立生成的文件内容一致。
此轮修改仅限 QA 工具和说明，不修改生产玩法、历史断言、自动玩家、存档或默认随机数策略。

## 已修复的实际问题

原版采集准备工具的 Food::Draw 前一函数结尾、Board::DropFood 内 AddGameObject 前两处锚点遗漏真实锁定源码中的空行。原始工具在 25/25 校验后仍失败。本轮修正两处精确锚点并同步测试夹具，保留原有哈希约束，不放宽匹配条件。实际原版源码两次生成均通过；已有输出和篡改源码均被拒绝。

## 连续对照

从锁定源码提取原始 Food/Breeder/Board 函数，保留其函数体。新 C++ 夹具在构造时初始化一次，之后持续维护自身状态；每个阶段只输入点击坐标、阶段序号、时钟和 Web 记录的有界随机数。比较所用期望状态不会进入 C++ 输入。构造/投食/更新共 3671 阶段（17 次构造、30 次输入、3624 次 Update），17 场景。16 场景使用已有冻结点击计划，另一个使用此前 Legacy 种子2026死亡轨迹的10次点击与408次更新。

- 两编译器原始函数局部对照各 2311/2311：联合679、摄食成长144、食物1488。
- GCC/Clang 对新连续夹具原始与插桩函数四种组合，各 3671/3671 一致。
- 四份最终状态记录 SHA-256 均为 `a34dea6c9b21dac58c45b007020aa3c12193a643eb08588b932d8768ca825d63`。
- 六项负向/隔离控制通过：期望值修改不会注入输入，且比较会识别差异；拒绝缺阶段、错阶段身份、不完整鱼状态、不完整食物状态、越界有界随机值。
- 插桩夹具两编译器各产出17个明确标注 fixture 的日志，其中30个食物请求、2738个食物状态事件、1105个食物模式事件、14个摄食事件；408 tick场景中10个食物附着事件。
- 当前与C++夹具在种子2026的Legacy死亡场景均未摄食，死亡 tick408。

边界：这不是完整 Windows 原版 Board。使用显式初始化 Food mode=0、单母鱼、无其他活鱼/出生/入侵的有限场景；固定 Food-before-Breeder 顺序及简化的单鱼矩形点击分派，Board 依赖与其他对象副作用由夹具提供。随机输入来自 Web 有界交付记录，不代表原版独立 MTRand 序列或全局 RNG。不能据此选择原版未知 Food 字段值，也不能宣称已消除五项历史门槛。

## 复验

先在仓库根目录构建 PopLib 与 WinFish；原版源码目录为解压后的 WinFish-master。
使用本轮 evidence 内的 continuous-plans.json：
```sh
python3 -B tools/qa/native-board-trace/test-prepare-locked-source.py --source /path/to/WinFish-master --out /new/prepare-test.json
python3 -B tools/qa/native-board-trace/prepare-native-trace.py --source /path/to/WinFish-master --out /new/native-source
node tools/qa/firstmeal-continuous-web.mjs /new/continuous-plans.json /new/continuous-web.json
```
上述计划与输出路径须为独立测试位置；输出文件不可覆盖已有记录。
使用 `firstmeal-continuous-source.py --native-source /path/to/WinFish-master/source/WinFish --web /new/continuous-web.json --out /new/gcc --compiler g++`。
对插桩版本追加 `--prepared-source /new/native-source/source/WinFish`，使用不同输出目录。Clang 使用 clang++。负向检查用 test-firstmeal-continuous-source.py 的 --web、--native、--patched、--out 参数。

当前没有 MSVC/Windows/Wine，不能在本环境运行真实游戏。本机采集包提供完整锁定插桩源码、原有16份固定计划与32份 Web 参考轨迹。优先回传 seed2026 两种策略的真实 native trace，并保留原始未截断日志及编译配置。
