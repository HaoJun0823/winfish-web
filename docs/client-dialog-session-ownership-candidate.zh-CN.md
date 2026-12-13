# Classic 异步弹窗与会话所有权实验候选

父 WinFish `635b8c851e26c0435d0696582b420183dce715c0`，PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e` 不变。
正式稳定版 v0.25.43 不变，不发布、合并或推送。

## 实际缺陷与修复

父候选 HTML close 事件异步投递时，display-dialog的旧关闭监听会调用当前game
SetHostSettingsOpen(false)，即使新的弹窗已开启。实测真实Chromium的父候选：
新dialog仍open、hostSettingsOpen=false，实际ClassicGame.UpdateFrame增加1。
新候选保持open/paused=true、Update不增加；真正关闭后下一次Update增加1。

主宿主区分displayRequest（未完成的异步打开）、displayLease（已发布暂停）、
fullscreenRequest及会话/输入身份、hostRequestEpoch。关闭前使请求失效；
close事件只在dialog实际关闭时释放当前lease，不重复释放或查找新会话。
showModal/暂停失败时清理已发布暂停，并报告错误。异步退出fullscreen后的打开
需要原请求、原会话及有效生命周期；屏幕变化、页面挂起、退役均使旧请求失效。
普通fullscreen拒绝仍允许expanded fallback；旧会话或挂起前的拒绝不改变当前UI。
在fullscreenElement已达到请求状态时允许下一次toggle，即使Promise尚未settle。

鱼名请求捕获game/input/complete；清除请求再完成回调。原生close（包括非宿主
按钮关闭）在dialog实际关闭时完成一次null；旧close不能取消已重新打开的请求。
screenChanged结束旧命名和设置；showModal失败以null完成，允许重试。
不对退役会话重新提交命名。保留原ClassicGame.askFishName自身的screen/model
防过期保护。重复请求返回null，不把两个命名合并。

persisted pagehide设置pageSuspended，取消未完成请求，分别尝试输入清理、
checkpoint、SetBackgrounded及pageAquarium.setSuspended。失败记录诊断，
不把失败存档宣称成功；StorageRollbackError继续既有quarantine路径。
未改pauseOnBlur用户设置、游戏计时算法或真实浏览器BFCache机制。

## 验证与边界

新增15项主宿主UI测试，精确父候选同组1/15、新15/15；全部backup-ui共51/51。
真实Chromium144使用实际ClassicGame、CanvasReferenceRenderer、空合成资源及
原生HTMLDialogElement，4场景父0/4、新4/4。异步全屏失败、checkpoint失败
为明确注入，pagehide/pageshow合成。真实queued close、原生dialog.close并非
模拟DOM close。无原版商业素材、物理全屏/手机、真实BFCache/GPU证明。

未全面重写观察模式专属fullscreen请求、文件选择器或所有异步操作。
尚不能保证OS真正挂起/卸载后的异步工作执行；仍按原存档/退出机制处理。
WinFish游戏src、PopLib、原版对照工具、存档/玩法算法保持不变。

复验：
```
node --test tests/backup-ui.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-dialog-session-browser.py --html /tmp/portable.html --out /new/dialog-report
```
