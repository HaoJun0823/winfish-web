# 全游戏运行时轨迹规范（采集接入尚未完成）

本文件是下一阶段接口，不代表已经能对原版完整关卡逐 tick 对拍。

## 三个前提

1. 区分零售游戏可执行程序和用户提供的参考 C++ 重新构建版本，记录 SHA-256、源码版本、
   编译器及配置，不能混称“同一个原版”。
2. 构造中立初始场景与输入脚本，固定更新步、对象 ID、数组顺序、动作顺序。
   Web `.json` 和原版 `.dat` 不互相冒充；转换需要明确字段映射。
3. 当前 Web `RunSnapshot.ts::makeRunRandom` 使用 LCG；审计也使用该 LCG。
   参考 native `MTRand.cpp::Next/NextNoAssert` 使用 Mersenne Twister。
   相同整数 seed 不代表相同随机结果。先做无随机分支、单函数/单对象、
   或已明确记录/注入的共享随机决策流对照；正式运行时随机实现不能为测试随意改变。

## JSONL v1

一行一个 JSON 对象，必须有 header、至少 entry、一系列 input/step 配对、end。
header 包含以下字段；下例仅为格式，不是真实原版数据：

```json
{"type":"header","schema":1,"engine":"native-reference","buildId":"实际二进制SHA256","scenario":"controlled-case-001","inputSha256":"64位小写十六进制","initialSha256":"64位小写十六进制","contractSha256":"64位小写十六进制","rngMode":"no-draws","fields":["money","fish","food","randomDraws"]}
{"type":"sample","tick":0,"phase":"entry","state":{"money":200,"fish":[],"food":[],"randomDraws":[]}}
{"type":"sample","tick":1,"phase":"input","state":{"money":195,"fish":[],"food":[{"id":"food-1","x":290,"y":190,"delay":0}],"randomDraws":[]}}
{"type":"sample","tick":1,"phase":"step","state":{"money":195,"fish":[],"food":[{"id":"food-1","x":290,"y":191.5,"delay":0}],"randomDraws":[]}}
{"type":"end","samples":3}
```

`inputSha256` 为相同输入文件的原始字节 SHA；`initialSha256` 为双方约定且核验的中立初始状态文件；
`contractSha256` 为双方共同字段、顺序、单位、取整和边界说明文件。实际生成时不能填示例文字或假哈希。
`engine/buildId` 可以不同，其他头部对照字段必须完全相同。
`tick` 是逻辑更新编号，不是视频帧号或系统时间。
entry=完成初始化且执行第一批输入前；input=该次更新全部玩家动作后、更新前；
step=全部活动对象更新及移除完成后。每 tick 一对，不允许跳号或缺字段。
只声明已经完成双端映射的字段，嵌套对象和数组保留真实结构。
记录独立的出生身份，不能用当前数组下标或 native 指针地址当跨端稳定 ID。
原列表顺序有意义时保留顺序；不能排序后掩盖调度差异。
枚举、计时、整数严格对照；需要坐标容差时，应在新 contract 中明确且扩展比较器。
当前比较器默认完全数值相等，不静默取整、容差、跳字段或跳样本。

## 已核对的接入位置

- `SexyAppFramework/WidgetManager.cpp::UpdateFrame` 474–487：
  mUpdateCnt++、UpdateAll(&aModalFlags) 后才是管理器完整更新边界。
  Board::Update 并非整个活动对象列表完成的边界。采集应过滤真实 Board 更新，
  暂停、对话框、UI 帧不能误计为游戏逻辑 tick；实际映射仍要用日志验证。
- `WinFish/Board.h`：mPause、mFishList、mCoinList、mFoodList、mAlienList、
  mBreederList、mUltraList、mBilaterusList、mMoney 等。
  逐类型检查真正持有世界坐标的 mXD/mYD 与已发布整数 mX/mY；
  不假设所有实体相同继承布局。
- `SexyAppFramework/MTRand.cpp::Next/NextNoAssert`（123起）：
  在真实抽样返回处只读记录原始值、发生时机和语义调用位置；
  不额外调用随机函数取样，不改变返回值。需要区分玩法/UI/特效来源。
- Web `Tank1Model.pointerDown/pointerUp/tick` 与 `captureRun`：
  可在正常输入后及 tick 后记录状态；captureRun 对终局不允许存档，
  需单独记录终局观测，不伪造有效存档。
  `tools/breeder-tank-replay.mjs`、`campaign-random-trace.mjs` 已有部分只读观测，
  但没有完整跨 native 映射。

## 比较

```powershell
python tools/qa/compare-traces.py native.jsonl web.jsonl --out diff.json
```

严格检查 header、记录数、tick/phase、结束标识与声明字段。
输出首次差异的 tick、phase、JSON 路径、前后值及不匹配样本数。
退出0只表示已声明字段在该场景匹配；退出1为差异，退出2为输入不完整/契约不符。
不要将 synthetic 示例当成真实轨迹。未来采集器开发需在参考工程构建成功后单独进行，
先跑两个重复的 native trace 验证采集不会改变行为，再与 Web 对照。
