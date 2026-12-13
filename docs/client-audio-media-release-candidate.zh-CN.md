# Classic 音频媒体释放与 Pixi 初始化保护候选

父 WinFish b4e66c9bc3940041e6bcd279e01c91025f945d1f，
父 PopLib ba8a3efb541d62967487e1226d6bba65a952f5b3。
Classic 在处理 Pixi 初始化异常时，先检查 PixiInitializationCleanupError，
即使原启动已取消也将不确定释放记录到 SessionRetirement 的页面级保护状态。
普通初始化失败的 Canvas2D 回退不变。框架音频故障在宿主终止关闭时进入
既有 closeErrors，不改变共享 AudioContext 的宿主关闭所有权。

12 项框架新增专项，3 项宿主新增专项（含正常回退控制组）。
保留原测试中的正常初始化拒绝合同；只更新清理失败情形的断言，
要求聚合异常同时保留初始原因和清理原因。浏览器脚本使用实际便携版
打包模块、静音合成 WAV、真实 WebAudio 和 HTMLAudio，受控释放后注入故障；
Pixi 监听器测试用真实 DOM Canvas 加结构化 Application。
正式版本号、存档、默认玩法和随机数不变。未进行真实 GPU 或商业资源验收。
