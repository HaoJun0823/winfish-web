# 客户端动画帧循环所有权候选

父WinFish `e89c8f6e8212e0257f4104419b89db829fb2d3ee`，父PopLib `4af616b1ede4076aa360927b2c1e1b540edeaaaa`，新PopLib `7d9899619433c0f1de71cda2a3434994ac923e62`。
正式稳定版v0.25.43不变，不发布或合并。

## 实际问题

旧AppBase.Start依赖raf句柄是否null判断生命周期。回调中Stop再Start，
旧tick返回时看到新raf非null并再次schedule，形成两个有效回调。
旧tick在Step后写previous=now，覆盖Step内ResetTiming或重启产生的新时钟。
实际父代码的确定性probe：Update重启后2个pending，下一帧仍2个；
ResetTiming后下一次大时间间隔补跑12次，累计13次。
Step抛错或后续RAF申请失败还会让旧非null句柄阻止Start重试。

## 修复

PopLib AppBase给每次Start唯一frameLoop token；执行回调和排队RAF分别跟踪。
只允许当前token回调运行、在返回时安排后继帧。Stop先使token和句柄失效，
重置时钟，再取消实际待执行RAF。旧已取消回调即使被测试性调用也不触及新循环。
timestamp在Step前发布，保留回调内部ResetTiming/Stop/Start的重置。
同一循环Step/RAF申请抛错时释放该循环所有权、重置时钟并原样抛错；
若旧回调已被新循环替换，异常不能停止新循环。
未调整FixedStepClock算法、步长、maxSteps、游戏逻辑、存档或原版采集器。

## 验证

新增框架11项测试，精确父源码3/11，新候选11/11；
ClassicGame实际Boot合成资源、SetHostSettingsOpen、CloseAsync、DrawFrame
联合测试14/14（新增2项）。其中实际游戏类与RecordingRenderer执行，
浏览器调度由确定性测试替身控制。
tools/qa/app-frame-loop-browser.py 使用真实Chromium RAF、实际便携版
编译模块与CanvasReferenceRenderer，通过测试专用registry入口，不改交付HTML。
同一测试四场景父0/4、候选4/4；父重启两个pending且Stop后剩1个，
候选始终1个且Stop后0；四场景新时钟首帧delta=0、Update=0。
初始本地HTTP测试被环境阻止，改为无网络独立HTML模块入口测试。
真实原版资源、Pixi GPU和原生安装包不在验收范围。

```
npm run build
node --test poplib-web/tests/app-frame-loop.test.mjs tests/classic-boot-close.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/app-frame-loop-browser.py --html /tmp/portable.html --out /new/raf-report
```
