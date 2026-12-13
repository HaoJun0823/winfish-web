# 异步资源关闭与背景水族箱代际切换实验候选

## 基线及范围

- WinFish-Web 父提交 `2be39faf3c2f00aed904b915bcac70de1701225e`。
- PopLib-Web 父提交 `7220334c9242e369e6ac455aee950efd8630ce46`，新框架提交 `0d0bb787cb9baab06452e33b8ebfdd8f0ff75a78`。
- 正式稳定版 v0.25.43，WinFish 稳定基线 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`；不发布、不合并、不推送。
- 仅修改框架资源管理器/图像加载器与 Classic PageAquarium 的生命周期。游戏 src 树、原有显示测试、主启动器、游戏驱动、版本/锁文件、软件及 Pixi 渲染器编译文件保持不变。

## 新的关闭契约

ResourceManager 原本序列化异步操作，busy 时严格拒绝 Dispose。此限制本身正确，但缺少关闭请求与当前加载结束之间的协调入口。新增 DisposeAsync(): Promise<void>：
1. 同步标记 closing，阻止新的加载、替换、删除、清理及 manifest 修改。
2. 若当前操作未完成，等待 finally/finishLoad；不是 AbortController，不要求 AssetSource 支持解码取消。
3. 当前资源操作在所有权安全边界结束后拒绝 late result，不再开始剩余 group entry 或发送其 progress。
4. 共用原 Dispose 的所有权清理路径。重复 DisposeAsync 共享同一 promise，已同步销毁的 manager 可安全调用 DisposeAsync。
5. ParseResourcesFile 迟到文件不进入 manifest。Font descriptor 迟到不启动图集；已开始的 atlas、外置图像或派生 mask 按原所有权机制回收。声效 ID 不提交；实际声音资源仍由外部 SoundManager 管理，调用方等待关闭后才能销毁适配器。
6. acquireSharedResource 增加可选 beforeCommit guard，关闭时在尚未执行的共享命中元数据修改前拒绝并释放 lease；保留其他 manager 的活跃引用。已经提交的操作或共享 cache 首创建不会被追溯性撤销。
7. 所有消费者必须先停止使用资源，显式边界前仍可有借用者；不能把这个 API 当作任意线程强制取消。若底层 read/decode promise 永不结束，关闭也不会完成。资源释放回调抛出的错误通过 close promise 报告，不保证在外部释放失败时全部释放。

## PageAquarium

旧代际仅在五张图像全部读完后检查 generation，造成已经过时的预览继续读取并分配。现建立 per-generation session 和 retiring 集合；切换时同步使旧代际失效、停止 RAF、移除旧画布，不等待旧文件操作即开始新预览。旧 pending session 调用 DisposeAsync，结束后销毁自己 renderer，错误不会覆盖新预览。dispose 可等待当前及已经退休的 session，清理完成后旧 canvas 不会复活。

中间候选的全量测试暴露 idle session 的旧同步 Dispose 契约变化；最终对已经发布的 ready session 保留同步 manager.Dispose 和 renderer.destroy，原显示测试字节不变。尚在加载的真实 manager 使用新异步入口。PageAquarium 记录 cleanup 异常，不把旧代际错误传给新 UI。本轮仅集成背景预览，不声称 ClassicGame.Boot、整局切换、外部声音或资源加载任务都已经改成可取消。

## 实际测试

新增 PopLib 12 项、WinFish 5 项，共17/17。父框架因缺少新 API 未通过12项（不等于12个独立旧缺陷）；旧预览5项测试实际3项失败、2项保护通过。
最终独立父版本 WinFish 1120/1125、PopLib 389/389；最终 WinFish 1125/1130、PopLib 401/401。原5项失败不变，新增失败0。两个仓库编译通过。
新增测试覆盖 manifest、group decode/回调、失败诊断、共享并发、font descriptor/native atlas/legacy external、mask、sound、借用所有权；预览旧代际切换、重复 dispose、当前及过时错误隔离。结构测试使用受控 promise 和真实 ResourceManager，假 renderer 只检查释放调用顺序，非GPU。

## Chromium 144 实际 UI 竞态

最终 standalone 157模块，4,259,940 bytes，SHA256 `72473969d622117e0de8a4d28f268d1e55160052cf192702e5cbb6c8bbfdd60f`。
新工具 page-aquarium-race-browser.py 使用未经 QA 改写的独立 HTML、实际 #folder change 处理、浏览器 File/DataTransfer、合成 PNG、实际 Canvas2D 解码和画布读回。仅拦截指定 createImageBitmap 返回 promise 控制顺序；测试无商业资源。
- 旧目录第二张开始解码后切换，新目录5张全部完成并显示绿色画面，读回 [24,161,69,255]。
- 旧目录结束当前解码后总计2/5张读取，无其余三张，未替换新画布。
- 第三目录首张开始解码后清空选择，1/5张读取，0个画布，旧画布不复活。
- 实际独立父 HTML 运行相同脚本在 obsolete preview continued loading 断言失败。
- 最终2/2，网络请求0，页面脚本错误0；浏览器有普通 Canvas2D readback performance 提示。
- 另运行既有 portable-browser-smoke.py，WASM/启动/存储回退成功。
- 既有真实 Chromium RGB565/RGB555/XRGB8888 CPU 设备恢复专项3/3，39/39图像释放、最终0残留。Canvas2D context event 为合成事件，非真实GPU丢失。
- 测试采用有界等待控制竞态，确定性的资源结束/所有权顺序还由上述 Node 专项验证。

## 软件回放

使用最终框架编译产物；PageAquarium 最终同步清理兼容修正在完整回放进行期间完成，但不在此回放的实际模块路径中，游戏 src 与软件渲染器字节不变。
两条短轨迹872 Update、Packed/RGBA各292/292、6轮CPU恢复、4/4共享图集释放，缓存0，严格验证退出0。
完整4-4回放：28,422 Update、9,474 Draw、29,238输入，Packed/RGBA 各9,475/9,475，
47/47存档检查点、最终状态一致、成功通关。三轮CPU设备恢复、2/2图集释放、共享缓存0，严格验证器exit0。
报告 SHA256 `294f3d927fae0ba38111a6f53f794509e77c41c46ffd334c12f8f0d6a3fbbf8e`，输入 `8bca2eb1631fd7bdb6037c950a851b5cc9ba898a2108b3b68d641d937eb54e4b`。
对照归档 Web 软件帧，不是原版商业资源/GPU oracle。

## 仍未完成

5项历史失败：seed2026 Legacy 首餐期望66实际未发生、Above期望9实际7（窗口截至201 tick）；Tank4-3/4-4/4-5 原玩家通关仍失败。8条首餐记录哈希不变。未修改投食策略或断言。
本轮25个锁定原版源码路径在可用压缩包中未找到匹配文件；未重新运行原版 C++、Windows Board 或此前受阻的真实 PixiJS 8.23.0/WebGL gate。真实商业资源端到端未验收。部分历史附件过期，进一步验证需要重新上传完整原版 WinFish-master 工程和需要的参考文件。
下一步优先在相同资源所有权契约下检查完整 ClassicGame 启动/退出状态和声音异步清理；原版游戏机制差异仍需独立原版证据。

## 复现

先精确恢复双 Git bundle 中的 WinFish/PopLib 提交，再按项目说明将 PopLib 恢复到 WinFish 子模块路径并分别构建。Node22.16.0、TypeScript5.8.3。
```sh
# PopLib-Web
npm run build
node --test tests/resource-async-close.test.mjs
# WinFish-Web
npm run build
node --test tests/page-aquarium-async.test.mjs tests/client-display.test.mjs
node scripts/build-portable-html.mjs /new/portable.html
python tools/qa/page-aquarium-race-browser.py --html /new/portable.html --out /new/browser
python tools/qa/portable-browser-smoke.py --html /new/portable.html --out /new/smoke --expect-version 0.25.43
```
现有 native-font-shared-replay.mjs / native-font-shared-verify.mjs 执行归档 Web 软件像素对照。证据包含原输入、新旧报告、实际测试、浏览器和中间失败日志及 SHA256 清单。
