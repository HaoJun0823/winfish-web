# ClassicGame 异步启动关闭与音频资源生命周期实验候选

## 基线与范围

- WinFish-Web 父提交 `1813e7c3188dcd6f7641e35bbe72987b4b87f5ac`；PopLib-Web 父提交 `0d0bb787cb9baab06452e33b8ebfdd8f0ff75a78`，新框架提交 `bf0c11230bce36d0d7ef379409c20c9af37f1742`。
- 正式稳定版 v0.25.43，稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；不发布、不合并、不推送。
- 生产修改限 ClassicGame、Classic 主启动器、AppBase 输入解除与三个音频适配器。gameplay 源码树、原有通关驱动、版本/锁文件、软件渲染器、Pixi 适配器、资源管理器/图像加载器编译产物保持不变。未调整数值、存档 schema 或音频曲目、PCM 采样率和正常调度周期。

## 主游戏关闭契约

ClassicGame.CloseAsync()：调用方须已停止外部消费者；同步标记 closing、停止 RAF、解除输入和 pointer capture、释放 Widget 持有字体。然后等待既有 ResourceManager.DisposeAsync()；调用首个调用方的可选 host cleanup callback，最后执行 AppBase.Shutdown（renderer destroy）。
重复调用复用同一 promise；关闭或已经 shutdown 时 Boot/Start/Init/BindInput 拒绝；UpdateFrame、DrawFrame、RightClick、设置入口在相应边界被抑制。原本闲置时的同步 Shutdown 仍为原有非资源拥有者路径；Boot/closing 期间拒绝同步 Shutdown，提示使用 CloseAsync。调用方仍拥有音频、glyph cache 和 presentation adapter；不是任意宿主回调均可安全执行的通用事务。外部释放回调失败仍可能导致不完整清理，不声称异常释放器完全容错。

Boot 分段检查 manifest、Init、Stinky、title mask、onScreen/onTitle、Register/LoadingThread、TankMask 的 await 及回调边界；关闭后不推进标题、进度或下一组资源。尚未完成的单次解码由资源管理器等待，非强制 AbortController。停止后已记录的画面不再绘制。无锁并发以外的 GPU 资源销毁尚待真实 Pixi 验证。

主启动器在非持久化 pagehide 标记 terminal exit：
- 已构造 game：停止游戏/后处理，先停止并 Dispose 音乐、暂停 SFX，CloseAsync 等待资源，释放 glyph 与声音适配器，最后销毁 renderer；同步移除 DOM 画布。
- 未构造 game：先关闭现有音频适配器，在后续准备、音频、fish song、renderer、cursor 等 await 边界检查退出，由现有启动失败路径清理已构造对象。未对这些底层读取逐条实现中断，未声称所有未完成读取即时取消。
- persisted pagehide 为 suspension，pageshow 仍走原有 updateFocus；普通档案切换继续使用原有同步退出，并改为 music.Dispose 先于 sounds.Dispose，避免先关闭共享 AudioContext。
- 页面实际卸载时浏览器可结束 JS 执行，不能保证所有 promise 在进程终止前完成。真实终端退出、BFCache 和移动端生命周期仍需环境验收。同步主启动器的其他异常路径并未重写为完整状态机。

## 音频

WebAudioSoundManager 在 read 后、decode 前新增 disposed 检查；late Unlock rejection 不通知已销毁消费者；createBufferSource/createGain/连接/启动异常时，已经构造的节点由局部所有权或 voice 记录清理。
BrowserSoundManager 在停止/自然结束/播放失败时先删除 voice 记录、解绑 onended/onerror、pause、移除 src 并 load，避免旧 play Promise rejection 或 error callback 再通知已退出的宿主。仍沿用16 voice限制和原音调/音量规则。
OpenmptMusicPlayer：
- Prepare 结束时不向已 Dispose 的播放器提交迟到 runtime，保留全局共享 runtime 的其他使用者。
- 模块输入 buffer 在 create/copy 抛错时释放，已创建 module 同样回滚；PCM 两个 malloc 单独登记，拒绝0地址，第二次分配失败时释放第一次分配。
- 部分构造音频节点先登记；自然结束 disconnect，Stop 不重复释放；resume 的 seek/调度失败走停止与诊断；已销毁 Unlock 的迟到失败不再报告。Stop 清除 current，Dispose 释放本实例 module/source memory 与 runtime 引用。共享 runtime 本身继续存在。
- 故障注入使用可控测试替身，不等同原版 BASS 或 MO3 真实解码一致性；Emscripten 全局 loader 重试、外部系统 close 失败与完整音频硬件验收不属于本轮闭环。

## 测试

新增 WinFish 6、PopLib 9，共15/15。父 WinFish 新测试缺少 CloseAsync，故不能把6项全部计为独立旧缺陷；父 PopLib 9项均实际失败（读取后解码、回调、节点和分配故障等）。相关 Classic boot 7/7、audio/openmpt 17/17（含真实 embedded WASM 初始化）。
独立父版本 WinFish 1125/1130、PopLib 401/401；最终 WinFish 1131/1136、PopLib 410/410，无新增失败，两个仓库构建通过。五项历史失败保持完全相同；原自动玩家与测试驱动字节不变。
补充独立真实 WASM probe：在一个 Prepare 尚未完成时 Dispose 该播放器，同时另一个 Prepare 同一 runtime；实际 runtimeLoads=1，fetch=0，取消方未接管 runtime，活跃方正常；父编译产物实际失败。WASM 文件 SHA256 7d3c33cb6c7ee3fd5ef10cc62dcc676541d33455e355cf2dde4bd0d8a5f40139。未加载原版 MO3。

## 真实 Chromium

最终便携 HTML 157模块，4,266,418 bytes，SHA256 `2ca028ec81eab7ac5b46d2216e1296dc2661d9d807337bc4fcbb2483e10b6d06`。现有 standalone 启动/WASM/离线存储回退通过。
新增 classic-boot-close-browser.py：真实 Chromium 144、实际 standalone、合成 PNG 与 manifest，实际 #folder/change 和 #boot click，仅控制指定 createImageBitmap promise。分别阻塞 TITLEPAGE.png 与 DIALOG.png，先合成 persisted pagehide/pageshow，再非持久化 pagehide。两种场景均在解码完成前移除游戏 canvas，解码完成后不重新挂载、不开始新图像读取。父独立 HTML 两项均在 terminal pagehide failed to detach game 失败。
此测试未使真实浏览器进程退出；验证合成事件驱动的主启动器逻辑，非真实 BFCache/系统回收保证。测试素材未含背景水族箱和 cursor，控制台有预期缺失素材提示，页面脚本错误0、外部网络请求0。
新增 audio-close-browser.mjs 使用真实 Chromium AudioContext 解码合成 0.1s WAV，浏览器采样率44100；实际两个 AudioBufferSourceNode 分别自然结束和延迟取消，均断开一次，最终活跃节点0。读文件期间 Dispose 后实际 decodeAudioData 调用0；所有采样静音，不作声音输出质量或硬件结论。
重新通过 RGB565/RGB555/XRGB8888 三种真实 Canvas2D CPU 恢复专项，39/39资源释放、最终残留0；context events 仍为合成事件。

## 软件回放

最终生产源码构建后启动回放。游戏模型与软件渲染算法未改。
两条短轨迹872 Update、Packed/RGBA各292/292、6轮CPU恢复、4/4共享图集释放，缓存0，严格验证退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `f07e7208a2387e1b75f3c68e006c8b31366dda0749f0572ff2b541e5a7879c09`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 未完成及后续

五项历史 Breeder 失败保持不变（seed2026 Legacy 首餐期望66实际未发生、Above期望9实际7，观察截至201 tick；三个旧Legacy Tank4通关门槛）。八条首餐轨迹哈希不变。本轮未改变玩家策略、原版机制或验收阈值。
本轮检查25个锁定原版源码路径，当前可用归档未找到相应文件；锁定 PixiJS 8.23.0 本地仍不可用。未重新执行原版 C++/Windows Board/真实 WebGL 恢复，未使用商业资源端到端运行。部分历史附件已过期，如需继续相应独立验证请重新上传完整 WinFish-master 工程与所需证据。
下一步可优先检查主启动器构造前的任务、外部音频适配器所有权、音频 runtime loader 的超时/重试及失败释放边界；有完整原版工程后回到五项 gameplay 门槛的独立 Board 对照。

## 复现

先恢复精确双 Git bundle，分别构建 PopLib/WinFish（Node22.16.0、TypeScript5.8.3）。
```
# PopLib-Web
npm run build
node --test tests/audio-close-boundaries.test.mjs tests/audio.test.mjs tests/openmpt-lifecycle.test.mjs tests/openmpt-embedded.test.mjs
# WinFish-Web
npm run build
node --test tests/classic-boot-close.test.mjs tests/classic-screens.test.mjs
node tools/qa/openmpt-prepare-close.mjs poplib-web/dist
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/classic-boot-close-browser.py --html /new/portable.html --out /new/boot-close
python tools/qa/native-font-shared-browser.py --winfish . --poplib ./poplib-web --input /local/empty-object.json --out /new/audio --entry audio-close-browser.mjs
```
empty-object.json 内容为 {}；浏览器工具需 Playwright、Chromium。现有 native-font-shared-replay.mjs / native-font-shared-verify.mjs 执行归档 Web 软件像素对照。输入、报告、实际退出码、测试、反向对照及 SHA256 清单在证据包中。
