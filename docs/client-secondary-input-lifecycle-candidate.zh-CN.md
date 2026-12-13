# Classic 触控辅助输入会话所有权候选

父 WinFish `83f2ed303acc9de528c53e6abf734fadb05ecec1`，PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e`（本轮不变）。
正式稳定版 v0.25.43 不变。

## 缺陷与实现

父候选实际 main.mjs 的捕获监听块在独立 DOM 测试夹具中复现：
捕获申请失败仍调用RightClick；无效位置仍记录owner；辅助pointermove
及被阻挡第二指的move/up进入普通监听器。真实Chromium父便携模块对照中，
双指泄漏3个普通路径事件；设置和persisted pagehide未及时释放辅助owner。
父终止会话dispose仍能释放捕获（通过，不宣称原退出机制全失效）。

新增 session-local SecondaryInput。一次armed touch/pen在有效逻辑坐标
成功取得DOM捕获后，取消原AppBase输入，再调用一次既有RightClick。
捕获失败不触发技能、不取消普通手势；无效输入保留armed供明确重试。
回调取消/抛错时释放所属捕获，原错误不被隐藏。辅助owner及被抑制触点
的move/up/cancel/lostcapture/leave在capture阶段隔离。
释放DOM操作为best effort，浏览器隐式捕获并非同一概念。
没有改变真实普通NativePointerCapture/WidgetManager释放语义。

实际 main.mjs 的 bindClassicInput 捕获明确的game/canvas身份和AbortController，
禁止迟到监听引用新会话。设置、内置设置按钮、命名、screenChanged、
焦点/后台、触控模式退出和persisted pagehide均清理辅助手势。
pageSuspended使缓存挂起期间不能重新armed，pageshow清除挂起标志。
真正退役在unpublish后释放旧controller，不依赖下一会话的renderer。
异步退出fullscreen后的设置弹窗也检查原会话身份。
无活动会话时不允许预先armed；已有UI测试新增该前置断言，
原按钮armed/unarmed和native导出断言在实际绑定测试adapter中继续验证。

保持原有单次技能触发语义，不改游戏src、存档、随机流、资源及框架。
不宣称覆盖所有浏览器捕获异常、真实设备硬件、完整商业游戏或GPU。
旧input事件在reset后依赖既有AppBase的pointerId守卫，不是全局屏蔽所有触点。
辅助接管通过原CancelInput释放普通指针，已有Native合成MouseUp语义保留。

## 验证与复现

新增14项辅助controller单元测试、5项实际main.mjs宿主UI联合测试、
1项真实ClassicGame/Board联合测试。实际宿主UI测试使用DOM和game adapter；
实际Board测试使用合成资源与实际RightClick，验证TAPGLASS、普通投食hold、
钱和食物数量。浏览器比较使用父确切提交的旧监听块和已构建的便携模块，
通过唯一测试入口曝光真实host生命周期函数、AppBase和计数RightClick adapter。
CDP事件由浏览器投递；pagehide为合成，非真实BFCache或移动设备硬件验收。

```
node --test tests/secondary-input.test.mjs tests/backup-ui.test.mjs tests/native-physical-tank4.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-secondary-input-browser.py --html /tmp/portable.html --out /new/secondary
```
