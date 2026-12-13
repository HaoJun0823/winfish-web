# Classic 共享依赖等待与目录许可记忆事务实验候选

父 WinFish `50c4d83817f7526ab95d13b67b773021a8d1b34e`，PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e` 不变。稳定版 v0.25.43 不变。

## 共享依赖

PopLib 的实际 `OpenmptMusicPlayer.Prepare()` 仅等待页面级共享 loadRuntime，
并在 disposed=false 时采用 runtime；真正的曲目分配与音频调度在 startCue。
现有 runtime 初始化保留自身15秒超时、失败清理及重试契约，不由单一游戏
取消共享初始化。主宿主把 waitBootRead 改为 waitBootDependency，仍消费
晚到的拒绝，但在启动取消时结束等待；旧 player 仍通过原 AudioSession
及 SessionRetirement 释放，必须等所属 AudioContext.close 结算才能启动。
没有取消或销毁其他使用者可能仍需要的共享 runtime。

同样允许取消等待页面级 Pixi 动态 import。实际 PixiRenderer.create
仍必须等待分配结果，并由原启动或已发布会话完成安全清理。
本轮只注入测试模块导入边界，未安装/实际执行 PixiJS 或 GPU。
不扩大到所有可能产生外部副作用的异步任务。

## 目录许可记忆

保持 IndexedDB 名 winfish-web-directory、version=1、preferences store、
last-successful key 及原 handle structured-clone 格式，未改权限范围。
已取消的操作不打开数据库；pending open 不能原生取消，先结束调用者等待，
保留 terminal handlers；迟到 success 关闭连接，迟到 upgrade 请求回滚，
不会为已放弃的调用创建 store。onblocked 先报告错误，后续 native success
仍释放。拒绝后不是强行删除其他连接或强夺锁。

storedDirectory/rememberDirectory 共享 directoryMemory：
open success 后再次检查 signal；已启动事务期间 abort 请求回滚；
等待 onabort/oncomplete，而非 request success/error 就关闭连接。
若浏览器已进入 committing，abort 可能抛 InvalidStateError，此时等待
真实终止结果，不能宣称回滚。读操作终止后再次检查取消状态，防止过期句柄。
同步请求创建错误尝试 abort；异步错误等待终止事件。所有成功获得的连接
由对应调用关闭。没有设置硬超时或强制解锁悬而未决的写事务。
目录重用选择和启动记忆传入现有 AbortSignal，不通过 Promise 竞争
绕过进行中的写入。提交后保留真实数据，不尝试删除可能属于其他会话的记录。

FOLDER_LABEL_KEY 继续表示成功启动时最近加载的目录名称，许可记忆是
可选的独立 IndexedDB 写入；两者不是跨存储原子事务，标签不保证当前保存
的句柄等同于该目录，原生授权仍须在重用时重新查询。保留既有存档锁、
保存格式、用户授权及 Profile 写入机制；不强制撤销已显示的权限弹窗。
取消不会回滚已经提交的玩家存档或完成的许可记忆。

## 实际验收

同一最终116项宿主/目录接口/音频所有权/退役测试：父102/116、新116/116；
新增15项（父1/15，新15/15）。目录专项11项使用明确 IndexedDB 接口替身，
不是浏览器引擎验收。真实浏览器共享 runtime 测试父失败、新通过：
真实 AudioContext、原 vendored WASM 初始化、malloc/free、实际合成资源启动。
受控延迟首个 runtime iframe script append，新旧游戏复用同一个 in-flight
runtime，旧 player 不 adopt；最终两个 AudioContext 各 close 一次。
无原版音乐解码/声音品质或 GPU 验收。
实际 IndexedDB/OPFS 四场景专项已提供，当前 Chromium 环境在 HTTPS 测试来源
及本地 file URL 导航处返回 ERR_BLOCKED_BY_ADMINISTRATOR，未进入场景；
正式报告 status=blocked、cases=[]，保留失败日志，不计入通过。
不尝试规避导航策略。需要可访问本地持久化来源的浏览器复验。
此前实际 IndexedDB 测试夹具也未通过当前浏览器验收，不能宣称实际行为正确。

复验：
```
node --test tests/backup-ui.test.mjs tests/directory-memory.test.mjs tests/classic-audio-session.test.mjs tests/session-retirement.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-shared-runtime-cancel-browser.py --html /tmp/portable.html --out /new/shared-runtime
python3 -B tools/qa/classic-directory-memory-browser.py --html /tmp/portable.html --out /new/directory-memory
```
