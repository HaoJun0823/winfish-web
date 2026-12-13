# Legacy / External Font 实验候选

继续背景遮罩候选，不改变正式版本 0.25.43。PopLib 原有共享字体模式
扩展至单层 ImageFont 及 XML image 外置图集；后者保持私有图像创建，
最后一个 Duplicate/!ref 持有者销毁后进入排空边界的回收队列。
ReplaceFont 同 manager 内部别名按字体对象而非资源 ID 跟踪。
其他外部 ReplaceFont 仍是借用；跨 manager 需自持 Duplicate。
不共享模式保持原先生命周期。没有迁移原版外部 unshared 指针所有权。

## 复现

双 bundle 恢复到同级 winfish-web、poplib-web，按 gitlink 确认版本。
分别 npm run build；PopLib node --test tests/*.test.mjs。
浏览器使用 tools/qa/native-font-shared-browser.py，
--entry native-legacy-font-browser.mjs；输入见证据包 reference/browser-input.json。
测试使用合成 TGA 和真实 Chromium Canvas2D，而非商业美术、真实 GPU
或原版物理 DirectDraw 设备。已归档的原版 C++ oracle 仅重跑 Web adapter。
短轨迹全帧回放继续使用 native-font-shared-replay.mjs 和严格 verifier，
未声称在该新候选完成整场 4-4 胜利全帧复跑。
