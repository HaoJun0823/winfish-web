# Classic 音频与 Pixi 深层释放候选

本轮基于 WinFish 859b48cb04785301f3a9dd74fad0e3ee4a149f08、
PopLib e029d5bf2f69d5752862b8504c6f8af31a35d43d。
ClassicAudioSession.fallbackMusic 记录旧 OpenMPT Dispose 的第一次异常，
并将其重新抛出，避免后续幂等关闭丢失故障。保留 SessionRetirement
既有门禁及宿主独占 AudioContext 关闭合同。不新增自动解除门禁策略。
框架实现说明见 poplib-web/docs/terminal-adapter-release.zh-CN.md。

新增八项框架专项和一项宿主回退专项。浏览器专项使用编译后的真实
OpenMPT、vendored WASM 和 Chromium AudioContext，合成静音 ProTracker
模块预置于播放器模块缓存；实际执行 PCM 解码及节点调度；释放操作
后注入错误，区分释放尝试与确定成功。不是原版 MO3 文件导入、商业素材、
真实 Pixi/GPU 或设备自然故障验收。运行：
```
python3 -B tools/qa/openmpt-terminal-release-browser.py --poplib poplib-web --out /new/output
```
父候选使用其独立编译的 PopLib dist，并传入 --expect-parent。
稳定版 v0.25.43 不变，五项历史玩法失败不作隐藏或放宽。
