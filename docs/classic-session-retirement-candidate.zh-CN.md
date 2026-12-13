# Classic 客户端会话切换统一退休事务实验候选

## 基线与范围

- WinFish-Web 父提交 `7932ad8bd4600f292aba79fc59d457633a5f6f5a`。
- PopLib-Web `4af616b1ede4076aa360927b2c1e1b540edeaaaa`，本轮不修改框架。
- 正式稳定版 v0.25.43，稳定源码 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；不发布、不合并、不推送。
- 生产修改为 Classic host、SessionRetirement、ClassicGame.CloseAsync 与一条三语本地化。游戏 gameplay 源码树、存档格式、关卡输入、原自动玩家及测试驱动、依赖锁、渲染器和音频适配器保持不变。

## 缺陷与设计

父候选的普通退出使用同步 Dispose，音频会话发起异步 close 但新一局入口已经可用；页面退出有另一套 CloseAsync 流程。旧 canvas 的宿主事件监听也未显式解除，闭包可读取下一会话的全局对象。若 renderer.render([]) 或其他释放阶段抛错，后续普通退出可能中断。

本轮新增 `SessionRetirement`：
1. 保存检查点是调用前 preflight。正常玩家切换、退出、导入、语言变更仍执行既有保存/档案逻辑；不在已退休异步回调中再写入旧档案。启动失败不额外保存未完成初始化的游戏。
2. 捕获旧 game/renderer/resources/presenter/glyph cache/audio/input；同步解除当前全局引用。旧会话关闭任务不读取下一会话的 adapter。
3. 每个会话的自定义 canvas listener 用 AbortController 管理；释放 secondary touch capture，AppBase 自身的输入在 ClassicGame.CloseAsync 中解除。停止 update/draw，暂停音效/音乐，脱离旧 DOM。关闭旧观察会话不重建一个新的 VirtualTankScreen。
4. 尝试释放 presenter、清空旧 renderer；单个 UI/blank-frame 异常不会阻止后续阶段。原资源管理器在当前操作排空后释放 owners；Widget 字体先解除，glyph cache 与 audio session 在 renderer 之前关闭。
5. 所有 pending retirement 共用启动门槛，包含只有部分构造对象的会话。重复退休同一捕获对象返回同一个 Promise。新的启动不在清理完成的 Promise continuation 自动执行，而由用户新一次可信点击触发，保留 Web Audio user activation。
6. 非持久化 pagehide 使用同一个退出入口，终止新 boot；持久化 pagehide 维持 suspension。实际浏览器/系统销毁时不保证 JS promise 全部运行到结束。
7. 已进入启动过程但在 pagehide 后才分配完成的 renderer 由 checkPage 后的失败路径继续退休；尚未结束的底层操作不被强制中断。

ClassicGame.CloseAsync 接受 `()=>void|Promise<void>` 的宿主回调；在调用任何外部释放代码前发布 closePromise。停止、输入、字体、资源排空、宿主 callback、renderer destroy 逐阶段尝试。错误用 AggregateError 报告，mShutdown 标记终态，不再重复执行 super.Shutdown 中相同的释放操作。保留闲置情况下非拥有型同步 Shutdown 兼容入口。
异常情况下仍是 best-effort：资源释放回调若自身失败不保证每一项都被释放；关闭失败报告诊断，等待的是尝试结算而非证明全部外部资源已物理销毁。现有 ClassicAudioSession 对 context.close 拒绝记录诊断，结算后允许下一次启动。底层 Promise 永不结束时启动门槛保持关闭，无强制超时策略。本轮自主选择该保守等待与新用户点击方案，未做自动重启。

## 专项及全量测试

- 新增 SessionRetirement 6项、ClassicGame.CloseAsync 3项，共9/9。
- 独立父候选上三个新增 core 断言均实际失败；并发回调及错误汇总在最终通过。相关 audio session/boot/close/retirement 23/23。
- 原 backup-ui 16项 VM 测试把 import 声明移除，初次扩大测试暴露新 helper 未被注入。最终只增加真实 SessionRetirement 到 VM 全局绑定，原有断言和测试场景不变，16/16。
- 两仓库构建通过。父 WinFish 1138/1143、PopLib 425/425；最终 WinFish 1147/1152、PopLib 425/425；原五项历史失败名称完全一致，新增失败0。
- 测试环境初次 replay 同时引用两个不同物理位置的同一框架 checkout，Image instanceof guard 实际失败；保留失败日志，统一 bare import 和显式路径到精确 submodule 后重新执行。未通过修改渲染器掩盖这一环境问题。

## 真实浏览器验收

Chromium 144.0.7559.96，最终 portable 159模块、4,280,528 bytes，SHA256 `ef6be34636727d16f4eb8ffd4db015fc4e72e54cedd270201071d045a09537ed`。
真实 standalone、实际 #boot/#back-setup click、合成 PNG、真实 Canvas2D 与 AudioContext。仅在第一个 context.close 边界人工控制迟到完成：
- normal-switch：完整完成启动后点击返回；旧画布立即脱离，旧 context 正在关闭时 button disabled，人工 dispatch click 也不能启动；释放关闭边界后由新 trusted click 建立第二 context。事件顺序 create-0, close-start-0, close-end-0, create-1，二者最终均 closed 且 closeCalls=1。
- blank-frame-fault：实际 Canvas2D fillRect 在旧退出 blank frame 处注入故障；日志证明触发，旧音频完成关闭与渲染器销毁后，新的正常启动仍成功。
- exit-during-retirement：合成终结 pagehide 发生在旧 context close pending，释放后不再启动，旧 canvas width=0，启动 gate 仍禁用。
- 两次重新启动均记录 navigator.userActivation.isActive=true。旧 canvas contextmenu 不被旧 listener preventDefault，synthetic pointerdown 不解锁新上下文。
- 3/3，5个真实 AudioContext 创建并各关闭一次，页面脚本错误0、外部网络请求0。
- 精确父 standalone 同样测试实际失败：旧 context running 且已发出 close，但 bootDisabled=false；不是以早期点击超时当作缺陷证据。
- 首次并行浏览器测试存在页面崩溃/点击超时。保留中间报告；串行 final 重跑通过。实际 browser 检查只覆盖合成故障和合成 pagehide，不是进程关闭或真实 GPU。
- 最终 HTML 重新通过旧 boot-close 2/2、audio-owner 4/4、portable smoke 1/1。缺失背景预览、cursor、about:blank IndexedDB 等预期控制台提示保留。
- 未重新执行原版 C++、真实 WebGL、完整 HTTP/Electron/Android WebView 或原版商业 MO3/资源验收。既有 GPU/HTTP blocker 不冒充本轮通过。

## 游戏渲染回归

最终 ClassicGame 核心构建后执行实际 Web 软件回放。后续仅调整 host UI、test harness，非游戏回放模块路径。两条短轨迹872 Update、Packed/RGBA各292/292、6轮CPU恢复、4/4共享图集释放、缓存0，严格验证器退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `6d95c875eba45971c3c55bddc2227e0ee1e229ae6e149bb98a9a1a5633781a21`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 已知限制及后续

历史五项失败保留：seed2026 Legacy 首餐期望66实际未发生、Above期望9实际7（201 tick 窗口）；Tank4-3/4-4/4-5 原Legacy玩家通关仍失败。8条首餐诊断哈希完全一致。未改变游戏算法、策略或验收阈值。
本轮可用压缩包未匹配25个锁定原版源路径，锁定 PixiJS 8.23.0 仍未安装；当前未执行原版 Board/GPU 或正式部署 gate。部分历史附件已过期，如需继续独立原版验证，请重新提供完整 WinFish-master 工程及相应参考证据。
下一阶段优先审查会话退休与存档切换的错误一致性、关闭失败/挂起提示及原版 Board 证据恢复；不建议通过放宽测试阈值解决游戏历史失败。

## 复现

精确恢复双 Git bundle，按 gitlink 恢复框架，分别构建。裸模块 import 与显式 framework path 必须指向同一实际 checkout。Node22.16.0、TypeScript5.8.3。
```
npm run build
node --test tests/session-retirement.test.mjs tests/classic-boot-close.test.mjs tests/classic-audio-session.test.mjs tests/backup-ui.test.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-session-retirement-browser.py --html /new/portable.html --out /new/retirement
python tools/qa/classic-boot-close-browser.py --html /new/portable.html --out /new/boot-close
```
Playwright/Chromium 用于实际浏览器测试。现有 native-font-shared-replay.mjs / native-font-shared-verify.mjs 执行归档 Web 软件帧对照。证据包含实际日志、最终及中间报告、原回放输入、严格 SHA256 清单。
