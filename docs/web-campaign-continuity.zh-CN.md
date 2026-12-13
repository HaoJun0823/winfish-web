# Web 完整冒险与备份续跑验收

基线 WinFish-Web `8469aa8c53f7be00228a1809862c18889ecdda2c`，PopLib-Web `9437252cc4f6eafa4215dafef3db371c85302b05`。
验收依据项目自身的规则与可玩性，不要求 Windows 逐帧等价。

## 本轮范围

原 `verify:bonus` 驱动采用旧投食位置；在父候选实际完成19关后，
4-5连续五次普通失败，无法完成整轮。保留其原始输出。
本轮只修订测试玩家/QA驱动，Tank 4改用鱼上方投食；Tank 1–3、
计时和挑战已有驱动的默认策略、生产玩法、难度、随机数及存档格式不变。
首轮从 newProfile 开始，按实际胜利解锁宠物、结算三轮贝壳奖励。
重复冒险采用合法的已通关测试档案，正常完成20轮奖励。
两种模式均保持固定种子序列、每关最多五次尝试及原有逻辑更新上限。

## 复验

在完整双仓库构建后执行：
```sh
node tools/check-bonus-adventure.mjs --fresh > first.json
node tools/check-bonus-adventure.mjs --fresh --resume > first-resume.json
node tools/check-bonus-adventure.mjs > repeat.json
node tools/check-bonus-adventure.mjs --resume > repeat-resume.json
node tools/qa/verify-web-campaign-continuity.mjs first.json first-resume.json repeat.json repeat-resume.json
```
每次运行由同一已声明模式开始，stdout只输出最终JSON，stderr输出进度和失败。
每个关卡入口、固定间隔及Boss战中采集完整快照；奖励关也验证入口及中途恢复。
检查点使用真实 `captureRun`、`saveProfile`、`exportBackup`、
`prepareBackupImport`、`importBackup`、`loadProfile`、`restoreRun`。
恢复组实际替换运行模型并从恢复的随机数状态继续，不是仅比较字段。
存储为独立内存实现，尚不代表真实浏览器磁盘耐久性。
终局移除活动快照并校验完整备份、排行榜、奖励、宠物与进度。
比较器要求两种执行方式的完整最终报告（除 resumed 标记）相同。

## 实际结果

| 范围 | 首次冒险 | 奖励冒险 |
|---|---:|---:|
| 常规胜利关卡 | 20 | 20 |
| 贝壳奖励关 | 3 | 20 |
| Boss胜利 | 1 | 1 |
| 备份续跑点 | 150 | 174 |
| 战斗中备份点 | 22 | 22 |
| 投食中备份点 | 85 | 80 |
| 正常失败重试 | 1 | 0 |
| 最终贝壳 | 7526 | 21929 |
| 解锁普通宠物 | 20 | 20 |

两种模式各自连续及反复恢复版本完全一致，324个实际恢复点均通过。
每条流程包括21个关卡个人纪录。Boss均为1961 tick，16只宠物存活。
首次冒险1-4第一次失败保留；不强求每个种子和固定策略均获胜。
首轮与奖励轮是独立档案，不冒充同一用户连续两周目。

## 发布边界

没有生产行为修复或新版本发布。实际商业素材、完整浏览器图形/声音游玩、
真实设备/分发包仍需本机验证。以后按用户体验阻塞分级，而不重开非阻塞原版研究。
