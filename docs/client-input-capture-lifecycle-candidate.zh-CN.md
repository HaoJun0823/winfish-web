# 客户端输入捕获生命周期实验候选

父WinFish `1c94878161eac90827f6399e62ef77649c710fbf`，父PopLib `7d9899619433c0f1de71cda2a3434994ac923e62`，新PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e`。
正式稳定版 v0.25.43 不变。

## 实际缺陷
ClassicGame的设置与后台切换仅调用WidgetManager.CancelPointer，AppBase绑定
内部仍保留旧pointerId、nativeButtons和浏览器pointer capture。下一触点可能
被忽略。Native模式下不支持的buttons掩码也可占用旧捕获。零宽画布可产生
Infinity坐标并经MouseDrag写入原生指针状态。
精确父构建中三项独立probe实际复现；新构建旧捕获释放、下一触点正常开始、
不支持按键不占用、无效几何不发布非有限值。

## 新合同
- AppBase.CancelInput统一清理绑定的pointerId、按键掩码、手势身份与DOM捕获，
  同时调用既有WidgetManager.CancelPointer。未绑定时仍调用旧Widget取消路径。
- ClassicGame.SetHostSettingsOpen、SetBackgrounded调用新入口，保持ResetTiming、
  原有音频同步及存档调用顺序。
- 取消先使旧host手势失效，finally释放DOM capture；忽略不属于当前指针的up、
  cancel、lostpointercapture和活动手势期间的其他触点leave。
- 只支持普通左键及原生1/2/4掩码；捕获申请异常不提交新点击。
  无效画布几何或非有限坐标不传给Widget；活动手势的无效move/up取消。
- 捕获模式对象替换时，下一指针事件清理旧手势，旧move/up不进入新接收器；
  新down可重新捕获。没有主动重写同一捕获对象内Widget切换与投影释放规则。
- 同一事件中原生chord按旧up后down及1/-1/3顺序处理；回调重入取消或替换
  捕获时停止后续边沿。绑定拆除后旧监听回调不再有作用。
- NativePointerCapture及WidgetManager源式模拟释放语义不变，仍可能发送
  合成MouseUp；没有承诺取消时所有Widget业务回调都不发生。Legacy取消仍
  不合成点击释放。未修改原生模态/投影/键盘算法或游戏运动公式。
- 窗口blur/focus仍使用已有LostFocus/GotFocus；host设置/后台只统一指针取消。
  不宣称新的全局多点手势系统，也没有改Classic触控右键辅助的独立secondaryPointer路径。

## 验证
同一份15项框架测试，精确父1/15、新15/15。实际ClassicGame与Tank4 Board
联合90/90（新增1项含设置和后台两个场景）。
真实Chromium144中，便携版测试专用入口运行实际编译框架，
Playwright鼠标、CDP触控输入实际由浏览器投递可信PointerEvent。
4场景父2/4、新4/4。焦点事件是显式合成blur/focus；不是物理触摸屏验收。
浏览器隐式多指capture与框架单指owner分别记录；不承诺同一时刻浏览器只有
一个隐式捕获。真实GPU、原版商业资产、原生安装包未验收。

## 复现
先构建精确框架再构建WinFish：
\`\`\`
node --test poplib-web/tests/app-input-lifecycle.test.mjs tests/native-physical-tank4.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/app-input-lifecycle-browser.py --html /tmp/portable.html --out /new/input
\`\`\`
