# Breeder Time Trial 与 Native Board Trace 实验候选评审

## 基线及范围

- WinFish 父提交：`ee18087fe454a7722f468dcd2f45f7c6225b47e7`
- 正式稳定版提交：`362c6a4f74f8402fbdf316b0a36e059af17feeb8`（v0.25.43）
- PopLib 提交：`0783191e72fe3dbccbea80ce18942894f77f7b74`，保持不变。
- 本轮是独立实验候选，不合并稳定分支、不发布新版本。
- 由于原版完整工程仍不可获得，先修复可独立确认的 Time Trial 行为，并更新原版对照所需 Web 端工具；未解决五项历史失败。

## 生产逻辑变更

原版公开参考：Breeder.cpp 的 OnFoodAte 中 Time Trial 大型成长解锁随机宠物入口；Board.cpp 的 HandleBuyEgg 中按数字 ID 枚举候选，UpdateSlotPrice 将价格限制在 99999。静态参考不是本轮原版执行证据。

1. 中型 Breeder 成长为大型时，仅在 Time Trial 解锁 slot 11。小型至中型成长和 Adventure、Challenge 旧行为不变。
2. 候选宠物按 ID 升序，而不是存档解锁顺序；排除 Presto 和已存在宠物，维持已有可用性判断。
3. slotPrice(11) 返回有效上限价格，购买按实际显示价格扣费，成功购买后价格翻倍并限制在 99999。
4. 旧存档中超过上限的数值仍可读取，首次购买时按有效上限扣费并规范化后续价格。未调整存档结构。
5. 保留现有 RNG 适配、宠物构造及声音路径；未宣称已迁移完整原版 Time Trial 商店流程。

8 项新增测试全部通过；父提交同一套测试只有 2 项通过、6 项失败。Time Trial 合计 20/20；含实际 Web WidgetManager 合成鼠标路径、全部 23 个可购买宠物、旧价格存档兼容、120 tick 恢复续跑。原四个计时关卡均运行至结束。WinFish 全量 1114/1119，父提交 1106/1111，完全相同五项失败；PopLib 384/384。两个仓库 TypeScript 构建通过。原测试驱动、原输入计划和原版采集比较工具哈希保留，见 stage-pins.json。

## 最新固定输入采集及比较

扩展 tools/qa/native-board-trace/replay-web.mjs：支持 held-draw、dynamic-draw、crown-order，保留既有单模式 CLI；API、模型 GUI、实际 Web AppBase/WidgetManager/Board 合成鼠标分发分别标记。Physical 路径允许明确 Draw 频率。本轮自主选择每 3 次 Update 请求 DrawFrame，使用合成命令资源，不是原版 Draw 频率，也不是 GPU 像素结果。

12 组原有输入计划（118 个计划点击）× RTL/LTR × 父候选 physical、最终候选 physical、最终候选 API、最终候选模型 GUI，共 96 份 JSONL，77368 Update 记录、629248 行。比较器独立校验双 MT 随机流和记录完整性。

| 比较 | 通过 | 状态边界 | Draw bucket |
| --- | --- | --- | --- |
| 父/最终 physical | 24/24，字节完全一致 | 19778/19778 | 19568/19568 |
| API/模型 GUI | 24/24 | 19778/19778 | 19568/19568 |
| 模型 GUI/physical | 24/24 | 19778/19778 | 19568/19568 |

新增可重复运行的 verify-web-launcher.py，绑定原始文件 SHA256、schema、输入计划、模式和实际 Draw 计数。原 Modal 工具前后 4 份轨迹字节一致；原比较器 10 项反向测试通过；5 个非法 CLI 组合在创建输出前拒绝。

这是 Web-vs-Web 一致性验证，不是原版 C++ 与 Web 对照。不同版本原版 Draw 时序未取得，不能由上述一致性推出原版随机调用时序一致。

## 回放与资源验收

两条短轨迹实际执行 872 Update、292 packed/RGBA 帧一致、6 轮 CPU 恢复注入，4/4 图集释放，共享缓存残留 0。对照的是上一轮归档的 Web 软件像素。

最终源码完整 4-4 回放：28422 Update、9474 Draw、29238 条输入，9475/9475 packed、9475/9475 RGBA 帧，47/47 检查点，成功通关；三轮 CPU 恢复、2/2 图集释放、共享缓存 0。严格验证退出码 0。实际报告 SHA256 `8778423d218cecf5641455f02a799e7a12d03a65b709edf1151015f36842b0a1`。

## 复现

```sh
npm run build
node --test tests/classic-breeder-time-trial.test.mjs tests/time-trial.test.mjs
python tools/qa/native-board-trace/make-cases.py --out /new/cases
node tools/qa/native-board-trace/replay-web.mjs /new/cases/manifest.json /new/parent-physical /built-parent --crown-order --physical-only --draw-every=3
node tools/qa/native-board-trace/replay-web.mjs /new/cases/manifest.json /new/final-physical . --crown-order --physical-only --draw-every=3
node tools/qa/native-board-trace/replay-web.mjs /new/cases/manifest.json /new/final-direct . --crown-order
python tools/qa/native-board-trace/verify-web-launcher.py --manifest /new/cases/manifest.json --parent-physical /new/parent-physical --final-physical /new/final-physical --final-direct /new/final-direct --require-parent-parity --out /new/verify
```

证据包保留原输入 JSON/TXT、最终执行记录、报告、历史基线引用及校验值。完整物理输入指 Web 合成鼠标事件经过实际 AppBase/WidgetManager，而非真人操作或 Windows 原版运行。

## 未解决及下一阶段

seed2026 Legacy 首餐仍未发生（历史期望 66 tick），Above 为 7 tick（期望 9）；观察窗口截至 201 tick。八条原诊断轨迹的记录哈希均未改变；Tank 4-3、4-4、4-5 原玩家通关测试仍在 408 tick 失败。不修改历史预期，不把另一策略胜利称为原门槛通过。

原版采集工具要求 25 个锁定源文件，可用 ZIP 附件中未找到匹配路径，直接获取参考源文件发生 DNS 错误。未执行原版 Windows Board；GPU 与真实商业资源端到端验收也尚未完成。部分历史附件已经过期。请在需要继续原版验证时重新提供完整 WinFish-master 工程（含 source/WinFish、source/SexyAppFramework 及项目文件）。按 tools/qa/native-board-trace/LOCAL-AI-TASK.zh-CN.md 的本地采集说明生成原版记录；prepare-native-trace.py 先校验源文件哈希。用 compare-traces.py 对应原版记录与本轮最新 physical 轨迹，核对首个真实分歧并注明 Draw 时序。不能以合成 Web 记录或重新选种子替代原版证据。
