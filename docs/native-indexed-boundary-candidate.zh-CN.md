# Native Indexed Font Boundary 实验候选

继续 Legacy Font 候选；正式 v0.25.43 保持不变。共享 NativeLayeredImageFont
快照传播实际 indexedSource 状态，使 glyph 缩放与直接 slow stretch
使用相同的索引有效采样边界。实际 GetBits 后使用 raw sentinel 策略，
Palletize 后再次按索引数组边界处理。保留现有原版采样计算和默认路径。
对有权重的越界索引读取拒绝；跳过零权重及丢弃边缘的无效读取属于明确的
Web 安全策略，不宣称原版未定义行为可精确复现。

## 复现

构建同级 WinFish/PopLib（gitlink 指向本候选）。PopLib 执行
`node --test tests/*.test.mjs`。原版 include 已保存在证据包
current/indexed-boundary-ubsan/MI_SlowStretchBlt.inc，SHA256 固定。
WinFish 执行：
`python tools/qa/native-indexed-boundary-oracle.py --include <include> --out <newdir>`
需要 C++17 编译器、UBSan 和 Node。`--asan` 为可选；本轮环境影子内存限制
阻止 ASan 启动，UBSan + float-cast-overflow 实际通过。fixture 原样 include，
仅外层分配受控填充，分别统计原版已定义与填充观察，不伪造越界原版像素。
真实 Chromium 可用 native-font-shared-browser.py，
`--entry native-indexed-boundary-browser.mjs`，沿用证据包 browser-input.json。
原有共享字体/Legacy Font/背景遮罩和两条短轨迹再验。未重跑完整 4-4 胜利、
原版旋转/矩阵完整 oracle 或真实 GPU。
