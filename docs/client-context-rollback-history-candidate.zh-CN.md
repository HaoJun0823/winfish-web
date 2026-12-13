# Classic 音频构造回滚和资源释放历史候选

父 WinFish `adb2f861cebb2b9f723bc10dbb5eda2a64d33ffc`，父 PopLib `661901bfe3da3536588c6ff4dbbfe0df1e9ad464`。
ClassicAudioSession 保留借用 mixer 构造时不确定释放的初始及回滚
错误，仍负责孤立 context 的一次关闭。可安全回退的情形等待关闭
完成才允许解锁与后续渲染器创建；正常路径不新增 await。
关闭失败或 master 回滚不确定则初始化拒绝，通过既有 retirement
关闭路径保留保护门禁。取消不跳过这个资源所有者的终止等待。
HTMLAudio 回退仍受真实浏览器 autoplay 政策约束。
ResourceManager 通过 ImageLoader 历史捕获之前被渲染帧或加载失败
消费的释放异常，既有 SessionRetirement 阻止不确定资源释放后重启。
装饰用 PageAquarium 与独立 loader 的全局故障汇总未在本轮改动。

19项新增专项（14框架、5宿主，含一个正常回滚控制）。
真实 Chromium 浏览器脚本在实际便携版中使用 AudioContext、合成
本地资源和 Canvas2D；延迟关闭及释放后抛错为受控注入。非真实
设备故障、Pixi GPU 或商业资源验收。
正式版本号、玩法、随机数、存档均不变。
