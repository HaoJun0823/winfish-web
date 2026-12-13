# Classic 观察全屏与异步资源选择所有权

父 WinFish `b288e8a2bb406347cb9a64d5c3f003af3016a3be`；PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e` 不变。稳定版 v0.25.43 不变。

## 观察模式

宿主区分 observationView 和 observationFlight（真实异步 enter/exit 请求）。
退出观察、画面变化、会话退役或 persisted pagehide 退役 view。已经受理的
enter 请求无法由 JavaScript 撤销，必须等其自身结算；如果迟到成功且当前
fullscreenElement 仍为 gameShell，尝试释放该已退役 view 所申请的全屏。
等待旧 enter/exit 结算时，不接受新的观察全屏、普通全屏或显示设置的全屏退出。
不会因为未结算的请求禁止普通会话退役。若 Promise 永不结算，相关全屏请求仍
会被门禁阻止；若退出失败，保留浏览器实际状态并记录诊断，不声称释放成功。
既有用户全屏不归观察 view 所有；结束观察不会主动退出它。
只有 view 确实进入/继承过全屏后离开，fullscreenchange 才结束观察。
单纯拒绝、无关 fullscreenchange 不再结束页面内预览。
挂起时退役观察全屏所有权，保留游戏观察预览本身，不自动重新进入全屏。
不控制浏览器/OS 发出的外部全屏请求；并非任意物理全屏操作的全局互斥。

## 资源选择

每个目录/ZIP 异步选择拥有独立 AbortController 与发布身份，独立于 boot busy。
新的选择使旧请求失效；pending 时禁止启动，但允许改选。
只在当前请求成功时发布 folderChoice、提升已提交资源代际并更新预览；
失败保留最近一次已提交资源。旧 finally 不能解除新请求的门禁。
目录句柄返回后，先检查请求仍有效，再查询权限/遍历。
退休、终止页面及 persisted pagehide 使 pending 选择失效，不清除已提交的资源。
本地目录与 ZIP 读者在原生异步边界、权限调用前后、每项资源及解压块处检查
可选 AbortSignal。不能强行撤销已经打开的浏览器目录/权限对话框、未返回的
getFile/arrayBuffer/reader.read，也不能打断正在执行的同步解析/CRC。
停止进一步处理并且不发布过期结果；旧数据允许 GC，非内存立即回收保证。
不调整 ZIP 安全校验、大小限制、格式和读取权限合同。

故事文本新增独立读版本；鱼类资料在旧版本检查基础上绑定读取时的 game。
会话退役/挂起取消尚未完成的读取；已提交文本包保留。启动期间拒绝新文本
导入，不因过期错误改写新状态。故事只影响下一次游戏启动，鱼类资料可应用
至发起读取时的当前 game。未重写保存备份导入及完整启动事务。

## 验证

新增17项实际主宿主测试和4项实际目录/ZIP reader测试。相同新增21项
精确父候选2/21、新21/21；完整联合82/82。
Chromium真实DOM FileList/File、真实编译的host及ZIP/story解析：
旧观察请求迟到成功、故事读取倒序、过期目录权限、旧ZIP读取4个场景
父0/4、新4/4。观赏游戏对象、预览渲染、fullscreen和授权句柄均为
明确测试adapter；没有真实操作系统对话框/全屏、商业素材或BFCache验收。
早期夹具的同步fullscreenElement与Promise时序未覆盖，被原有测试检出；
在不放宽原断言的情况下支持DOM状态先于Promise结算。

复验：
```
node --test tests/backup-ui.test.mjs tests/client-display.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-observation-assets-browser.py --html /tmp/portable.html --out /new/selection-report
```
