# Classic 预览构造与字体释放历史候选

父 WinFish `f9f644562431aed9181628261534f217bcc2da53`，父 PopLib `1ad9cb0922a71509046dff8e7d1f319f9e7c6656`。
预览工厂支持同步分阶段登记 owner；默认工厂在构造 manager 前
登记 renderer。失败构造依然走既有 retirement，等待异步 destroy。
重入 clear 等待构造转移完成，再清理已登记资源，不开始旧读取。
保持旧式返回完整 pair 的工厂兼容；外部工厂未登记且未返回的资源
仍无法自动发现。若启动自身引入待关闭预览，则先等待其结束。

Classic 屏幕、modal、虚拟水族箱食品选择器的永久脱离使用
ReleaseDetachedFonts。控件早期释放历史进入 ClassicGame.CloseAsync。
SessionRetirement 读取 glyphCache.releaseErrors，并对每个终止阶段
按实际原因身份去重。相同消息的独立异常仍分别记录；
非阻塞 blank-frame 与阻塞 renderer 诊断不会相互覆盖。
此次新增16项专项（框架9、游戏7，含2个正常控制组）。
Chromium 对照4项：默认预览工厂中途抛错、实际 Canvas2D、
实际 Unicode 系统字形光栅化及共享 NativeFontData 引用。
受控故障注入，不代表实际设备故障。游戏核心、存档、版本不变。
