# Breeder 固定输入阶段审计与 Launcher 模块解析候选

## 基线和范围

WinFish 父提交 `88022310e61d65c6bdbced5cc9b095d178e2f6c4`；
PopLib `0783191e72fe3dbccbea80ce18942894f77f7b74` 不变。
正式 v0.25.43 不发布、不合并。`src`、游戏规则、RNG、存档格式、自动玩家、历史首餐断言、依赖锁文件均未修改。
本轮增加可执行的历史 Web 回放审计及跨对象边界测试；另修复全量验收发现的发布入口模块解析缺陷。

## 固定输入阶段审计

新工具 `tools/qa/breeder-phase-audit.mjs` 使用四个分别构建的实际历史 Web 版本：

| 阶段 | 提交 | seed2026 Legacy 首餐 | Above 首餐 |
|---|---|---:|---:|
| 稳定版 | 362c6a4 | 66 | 9 |
| Breeder 内核 | cbad202 | 无（201 tick） | 8 |
| Food/Board 联合迁移 | 37c46e0 | 无（201 tick） | 7 |
| 当前父候选 | 8802231 | 无（201 tick） | 7 |

四种子17、101、2026、65537，两策略，32条原自适应玩家轨迹；
另将稳定版与当前候选各自记录的全部尝试点击（包含拒绝）冻结，在四版本重放，共64条固定输入轨迹。
每条独立 gzip 记录包含原始 LCG 抽取及阶段、实际 Food.tick、Breeder updateFish、OnFoodAte、Board 边界、
点击接受/拒绝、连续位置与取整投影及逐 tick 模型状态。32/32 与原诊断驱动严格相等，16/16 自身固定回放完整相等。
当前24条轨迹共1426次 Food 更新、4824次 Breeder 更新、21次摄食，32次接受的点击落点全部匹配单母鱼局部投影。
无漏更、重复更新、重复摄食或 Food 在 Breeder 后更新的情况。负对照能够检测遗漏、重复和重排回调。
历史 seed2026 首餐门槛仍为66/9，两项均失败，工具返回1；诊断完整性失败返回2。

seed2026 在构造结束就已有差异：vx +0.1 -> -0.1，LCG 抽取数16 ->14，
foodNeeded 5 ->4、birthInterval 1329 ->1107。首次 Legacy 投食坐标(369,315)、delay26相同。
第26 tick 食物发布(369,354)，母鱼进入 Update 时(342.4375,299.1875)，迁移后的整数接触中心(382,334)，
dy=-20，故不在严格摄食范围。稳定版冻结点击交给当前候选也不能恢复 Legacy 首餐66；Above 为7。
实际回调显示 Food 先于 Breeder 是 Food/Board 联合迁移起生效。不能把构造、RNG 调用时序及运动的共同差异
单独归因于食物延迟或更新排序。局部 Web 证据不是独立原版 C++ Board 轨迹，不改变旧断言或参数掩盖差异。

新增12项测试包括固定拒绝点击、阶段负对照、四种真实 Board 配置（classic/runtime/widget/crown）的延迟与淡出边界、
两母鱼同 tick 移除、整数出生原点与新生鱼更新、两策略多个 JSON checkpoint 后续100 tick 的存档图/RNG/事件一致性。

## Launcher 修复

实际全量测试发现单文件 HTML 报 `Unsupported bundled module: poplib-web/pointer-capture`。
Classic 与 resources 页面 import map 缺少 PopLib 的两个 ESM 子路径；portable loader 也只映射根入口。
为两个页面补齐 pointer-capture/widget-order，portable 构建由锁定 PopLib package.json exports 生成精确别名，
验证每个导出文件已经进入模块表，对未知模块仍拒绝，保持 Canvas2D 单文件路径。
新增静态 import map/实际导出文件一致性检查；原单文件 VM 验收通过。
另外为 backup-ui 和 portable VM 测试环境提供浏览器已有的 URLSearchParams/location，
不修改启动校验断言。两项启动预检测试恢复通过；这是测试夹具修复，不是两个生产缺陷。

## 本轮验收

- 四历史版本 TypeScript 5.8.3 构建通过；当前 PopLib 和 WinFish 构建通过。没有安装或替代 PixiJS。
- 原父候选全量1066项，1053通过、13失败；最终1079项，1069通过、10失败。新增13项测试全部通过。
  三项消除的失败为单文件启动及两项 VM 启动预检，失败名称对照确认没有新增失败。
- PopLib 384/384；母鱼新增专项12/12；portable+backup UI专项18/18。
- 10项未闭环：两项首餐门槛；Tank1-4/1-5、Tank2-1/2-2/2-3、Tank4-3/4-4/4-5的旧通关策略。
  仍失败，没有删除测试、改变玩家或放宽断言。
- 两条 Tank 4 短轨迹重新实际执行，872 Update、6次 CPU 恢复注入，Packed/RGBA各292/292帧。
  严格验证器退出0、图集释放4/4、共享缓存0。回放使用相同生产 src 与 PopLib，合成资源软件路径。
  本轮未重跑完整9475帧胜利轨迹；上一轮已有证据但不计为本轮新执行。
- 单文件实际构建通过，157模块、4249206字节；未发布版本或商业资源。
  真实 Chromium HTTP launcher 尝试被环境策略 `ERR_BLOCKED_BY_ADMINISTRATOR` 拒绝，未取得浏览器验收。
  PixiJS/WebGL、真实商业资源、完整原版 SWTri/Board 独立验证仍未通过。
- 当前可读附件不含锁定 Food.cpp、Board.cpp、Breeder.cpp、GameObject.cpp；此前锁定哈希见历史预检。
  查阅公开参考页面不能替代下载和校验精确源码，本轮没有执行 C++ oracle。

## 复现方法

从本候选双 bundle 恢复独立仓库，核对 WinFish gitlink 与 PopLib 提交。
准备四个独立历史目录，使用上述 WinFish 提交和各自 gitlink 指向的 PopLib（前三阶段为7caea613，当前为0783191），
按项目方式构建，TypeScript固定5.8.3。可以使用 git archive 后本地复制已构建的精确 PopLib 到 poplib-web，
并链接 node_modules/poplib-web；不需要 PixiJS 来运行这些 CPU/VM 测试。
新输出目录必须不存在：

```sh
node tools/qa/breeder-phase-audit.mjs /new-output /stable /breeder /coupled /current
node --test tests/breeder-phase-audit.test.mjs
node --test tests/portable-html.test.mjs tests/backup-ui.test.mjs
node --test tests/*.test.mjs
node scripts/build-portable-html.mjs /tmp/experimental-portable.html
```

首餐审计和全量测试仍预期返回1；分别检查报告中的 diagnosticPassed 和失败清单。
不要把 stable/parent/current 不同版本的构建产物混用。证据包 stage-pins.json 列出精确提交、源码树与 gitlink。
`phase/report.json` 的每条轨迹含 SHA256；完整阶段记录是 Web 观察，不是原版 oracle。
证据包中保留首次路径错误及 Chromium 阻塞日志，不把失败尝试计入通过。

下一阶段应优先恢复精确锁定的原版 Food/Board/Breeder/GameObject 源码，执行独立连续轨迹，
明确构造顺序和 Seed/Global RNG 调用位置；并重新检查 Tank1/Tank2 的旧通关失败。
未经独立证据，不重调母鱼或修改旧策略。不发布 v0.25.44。
