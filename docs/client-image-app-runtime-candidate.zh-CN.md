# Classic 图像分配与运行期间释放故障候选

父 WinFish `3e6f0e5d7b887c8c54dda07cc03ded3e1ff94676`，父 PopLib `2543a543fb66a6ad80fd6fc0632e68080f0903ca`。
Classic 宿主把 renderer、ImageLoader、BrowserGlyphCache 及根控件
字体释放通知绑定到当前 clientSession。已确认的释放故障立即记录
SessionRetirement.blocked，撤销启动权限，并登记一次 microtask；
仅在捕获会话仍为当前会话时执行 dispose(false)，避免同步重入
资源/控件清理过程。活动游戏状态可能处于未完成的资源/控件转换，
因此不自动执行新 checkpoint。既有存档仍可导出。
终止阶段额外读取 renderer 的已知 releaseErrors；原有 audio/glyph/
ResourceManager/控件字体终止记录保留。runtime 与 terminal 阶段分别
诊断，不承诺全局跨阶段去重。普通资源失败且回滚确认成功不触发
保护；普通渲染或玩法异常不等价于已确认释放故障。
新增11项专项（框架10、宿主1，含正常共享纹理控制组）。
实际 Chromium 5项新增对照，包括 Canvas2D 图像采样配置异常、
独立 AppBase 关闭、运行期间 image/glyph/widget 字体故障。
父候选 glyph 专项实际出现未处理页面异常；保留原始退出1及报告。
Pixi 采用结构化替身，Native DDImage 专项采用 CPU 资源与 Canvas 接口
替身；不宣称真实 GPU 或商业素材验收。版本及默认玩法不变。
