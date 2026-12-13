# WinFish Web

[English](README.md) · [下载 Release](https://github.com/HaoJun0823/winfish-web/releases) · [PopLib Web 框架](https://github.com/HaoJun0823/poplib-web)

WinFish Web 是《Insaniquarium Deluxe》（怪怪水族馆）的非官方开源移植。项目遵循 **Classic First**：先还原原版玩法、计时、画面和进度机制，现代化玩法留给后续独立项目。

> 本项目不包含原版游戏文件。请准备自己合法拥有的游戏，例如 [Steam 版](https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/)。导入的资源只在本机使用，不会上传。

## 开始游戏

从 Release 下载对应客户端，启动后选择包含 `properties/resources.xml` 的游戏目录或原版 ZIP，选择或创建玩家，然后开始游戏。

| 客户端 | 格式 |
| --- | --- |
| 普通 Web | PixiJS，支持 Canvas 2D 回退；部署至 HTTP(S) |
| 独立 HTML | 单文件离线运行，内嵌游戏代码与 MO3 WASM 解码器 |
| Windows | x64 免安装 EXE |
| Linux | x64 / ARM64 AppImage、tar.gz |
| macOS | Intel / Apple Silicon DMG、ZIP |
| Android | APK（无签名配置时生成 debug 包） |

表中是构建目标，Release 只包含 CI 实际成功的产物。macOS 默认 ad-hoc 签名、未公证；Windows 免安装版默认未签名。独立 HTML 使用 Canvas 2D 兼容渲染，省去独立资源预览页面；有 WebGL2 时仍可使用显示滤镜，不支持时回退。

点击或触摸投食、收集物品；右键切换 Presto，触屏使用「宠物技能」。F11 或 Alt+Enter 全屏（浏览器可能保留 F11）。设置中可关闭动态水族箱背景，切换平滑、最近邻、Scale2x 和自适应锐化。

**存档：**支持多个本地玩家、未完成关卡、JSON 导入导出。不支持原版二进制 `.dat`。更换客户端、浏览器或 HTML 文件位置前请导出备份；若浏览器禁止持久存储，应用会提示并使用临时内存存档。

## 当前验收目标

以 Web 版本自身稳定、规则一致、正常可玩为目标；不要求与某个 Windows
版本逐帧相同。完整首次冒险与奖励冒险、正常操作、备份续跑及全部有效测试
作为发布门槛。独立 HTML 和普通静态网站分别构建、核验和传输；
共同的源码/玩法验证失败仍阻止所有平台交付。实际设备与商业游戏资源
是否通过验收，必须根据真实测试记录判断。
详见[后续开发备忘录](docs/classic-first-memo.zh-CN.md)、[完整冒险验收](docs/web-campaign-continuity.zh-CN.md)和
[发布交付说明](docs/web-portable-release.zh-CN.md)。购买六项额外奖励后，可进入[沙盒模式](docs/sandbox.zh-CN.md)；沙盒不影响正式存档。 [经典隐藏指令与气泡](docs/classic-extras.zh-CN.md)可在普通鱼缸体验，偏好与正式玩法状态独立。 [完整收藏与贝壳转移验收](docs/full-collection.zh-CN.md)记录从新档案到金杯的实际玩法流程。 [虚拟鱼缸经营与续跑](docs/virtual-continuity.zh-CN.md)记录默认随机流与30天经营验收。 [特殊鱼与宠物组合](docs/virtual-pet-combos.zh-CN.md)记录满容量经营扩展验收。 [故事、小传与本地曲库](docs/local-content-completeness.zh-CN.md)记录内容分页及合法资源验收边界。 [复杂战斗与完整帧存档](docs/virtual-combat-checkpoints.zh-CN.md)记录满容量弹体及自动存档边界。

## 当前进度

本机回归与 C++ 源码函数对照请见[一致性测试指南](docs/qa/local-consistency.zh-CN.md)；真实原版运行时采集接入尚待完成。

**v0.25.43 本机验证工具版**：项目已由维护者发布，继续推进 Classic First 原版行为还原及运行可靠性。见[维护路线](docs/maintenance-roadmap.zh-CN.md)与[实机验收步骤](docs/browser-smoke-test.zh-CN.md)。本文档不声明所有实际设备已验收，也不声明本地最新提交已发布。

- 冒险模式至 Tank 5-1、奖励关卡、宠物孵化、Cyrax 最终战。
- 奖励冒险、四个计时挑战水族箱、四个挑战模式水族箱、排行榜、奖杯和故事。
- 虚拟鱼缸：每日商店、特殊鱼、繁殖、宠物、贝壳经济、怪物吸引器和独立观赏模式。
- 原版音效、WASM MO3 音乐、鱼歌、中文玩家名/鱼名、简繁英字典。
- 640×480 逻辑画布、28 ms 更新周期、响应式主页、显示滤镜。
- 传送门、吞食、怪物死亡、投影、底部光照、气泡、临时活鱼饵和 Niko 珍珠的原版还原。

核心模式已实现，但不代表逐帧或逐状态完全一致。完整宠物/怪物状态机、特殊死亡及实际设备验收仍待完善。Web 存档独立于原版格式。见[原版差异审计](docs/native-visual-fidelity-review.md)、[v0.25.2 喂食复查](docs/native-consistency-review-v0.25.2.zh-CN.md)及[v0.25.3 宠物与经济复查](docs/native-consistency-review-v0.25.3.zh-CN.md)、[v0.25.4 实体战斗复查](docs/native-consistency-review-v0.25.4.zh-CN.md)、[v0.25.5 每日商店与护理复查](docs/native-consistency-review-v0.25.5.zh-CN.md)、[v0.25.6 奖励关与鱼类动作复查](docs/native-consistency-review-v0.25.6.zh-CN.md)、[v0.25.7 宠物战斗与保护复查](docs/native-consistency-review-v0.25.7.zh-CN.md)、[v0.25.8 鱼类运动与宠物周期复查](docs/native-consistency-review-v0.25.8.zh-CN.md)、[v0.25.9 设置与特殊鱼复查](docs/native-consistency-review-v0.25.9.zh-CN.md)、[v0.25.10 战斗运动与特效复查](docs/native-consistency-review-v0.25.10.zh-CN.md)、[v0.25.11 普通怪物运动复查](docs/native-consistency-review-v0.25.11.zh-CN.md)、[v0.25.12 跨模式战斗提示复查](docs/native-consistency-review-v0.25.12.zh-CN.md)、[v0.25.13 Stanley 与 Wadsworth 复查](docs/native-consistency-review-v0.25.13.zh-CN.md)、[v0.25.14 怪物动画及导弹生命周期复查](docs/native-consistency-review-v0.25.14.zh-CN.md)、[v0.25.15 普通怪物双坐标积分复查](docs/native-consistency-review-v0.25.15.zh-CN.md)、[v0.25.16 虚拟鱼缸双坐标与 Gus 复查](docs/native-consistency-review-v0.25.16.zh-CN.md)、[v0.25.17 跨模式 Gus 与发射顺序复查](docs/native-consistency-review-v0.25.17.zh-CN.md)、[v0.25.18 Psychosquid 定时治疗与运动复查](docs/native-consistency-review-v0.25.18.zh-CN.md)、[v0.25.19 新生鱼保护与地面怪物发射复查](docs/native-consistency-review-v0.25.19.zh-CN.md)、[v0.25.20 特殊宠物捕食与独立战斗验证](docs/native-consistency-review-v0.25.20.zh-CN.md)、[v0.25.21 鱼类积分与独立关卡验证](docs/native-consistency-review-v0.25.21.zh-CN.md)、[v0.25.22 Ultra 捕食与地面怪物关卡验证](docs/native-consistency-review-v0.25.22.zh-CN.md)、[v0.25.23 Oscar 捕食与繁殖计时复查](docs/native-consistency-review-v0.25.23.zh-CN.md)、[v0.25.24 Breeder 追踪中心与摄食实验](docs/native-consistency-review-v0.25.24.zh-CN.md)、[v0.25.25 食物生命周期与首餐诊断](docs/native-consistency-review-v0.25.25.zh-CN.md)、[v0.25.26 Widget 更新顺序与 Gekko 图像复查](docs/native-consistency-review-v0.25.26.zh-CN.md)、[v0.25.27 累计随机状态与 Bonus 重放](docs/native-consistency-review-v0.25.27.zh-CN.md)、[v0.25.28 固定入口摄食诊断与普通鱼图像](docs/native-consistency-review-v0.25.28.zh-CN.md)、[v0.25.29 Breeder 图像与摄食实验](docs/native-consistency-review-v0.25.29.zh-CN.md)、[v0.25.30 摄食拆分实验与 Ultra 颜色过渡](docs/native-consistency-review-v0.25.30.zh-CN.md)、[v0.25.31 金币点击层级与 Amp 覆盖](docs/native-consistency-review-v0.25.31.zh-CN.md)、[v0.25.32 Amp 命中及转换宠物放电](docs/native-consistency-review-v0.25.32.zh-CN.md)、[v0.25.33 后期关卡入口重放与出生诊断](docs/native-consistency-review-v0.25.33.zh-CN.md)、[v0.25.34 动态对象调度与新生鱼更新](docs/native-consistency-review-v0.25.34.zh-CN.md)、[v0.25.35 活动对象列表与拾取音效](docs/native-consistency-review-v0.25.35.zh-CN.md)、[v0.25.36 更新顺序拆分与存档零值](docs/native-consistency-review-v0.25.36.zh-CN.md)、[v0.25.37 累计重试重放与食物延迟拆分](docs/native-consistency-review-v0.25.37.zh-CN.md)、[v0.25.38 Tank 4-2 入口与首次随机分歧](docs/native-consistency-review-v0.25.38.zh-CN.md)、[v0.25.39 Gekko 饥饿动画与摄食判定](docs/native-consistency-review-v0.25.39.zh-CN.md)、[v0.25.40 食物资格与联合摄食实验](docs/native-consistency-review-v0.25.40.zh-CN.md)、[v0.25.41 发布候选验收](docs/native-consistency-review-v0.25.41.zh-CN.md)、[v0.25.42 底栖鱼动画与持续维护](docs/native-consistency-review-v0.25.42.zh-CN.md)、[v0.25.43 本机一致性测试](docs/native-consistency-review-v0.25.43.zh-CN.md)。

## 开发

需要 Node.js 20+（CI 使用 22）、npm 和 Git。先构建框架子模块，再构建游戏：

```sh
git clone --recurse-submodules https://github.com/HaoJun0823/winfish-web.git
cd winfish-web
npm ci --prefix poplib-web
npm run build --prefix poplib-web
npm ci
npm test
npm run dev
```

打开 <http://127.0.0.1:5174/>。添加 `?renderer=canvas` 可强制使用 Canvas 参考渲染器。已有仓库先执行 `git submodule update --init --recursive`。

```sh
npm test --prefix poplib-web
npm test
npm run build:html
```

如需验证自己的原版 ZIP，安装 Python 3 和 Pillow 后运行 `python3 tools/check_game_resources.py /path/to/Insaniquarium.zip`。这属于资源及 CPU 绘制命令验证，不等同于真实浏览器的画面/声音验收。

## 打包与发布

详见[客户端构建指南](docs/client-packaging.zh-CN.md)。Windows、Linux、macOS 共用 `packaging/windows/` 中的 Electron 包装器（沿用历史目录名）；Android 使用原有 WebView。`npm run build:html` 生成离线单文件 HTML。CI 统一构建各平台、对应源码与 SHA-256 清单，仅发布成功产物。推送前请先推送框架提交，再推送引用它的游戏提交；Tag 必须与游戏版本匹配。

## 许可与致谢

新编写的移植代码采用 AGPL-3.0-only。原版参考：[Vindirect/WinFish](https://github.com/Vindirect/WinFish)；框架参考：[teampopwork/PopLib](https://github.com/teampopwork/PopLib)。原版游戏及素材版权仍归原权利人，项目与 PopCap 无关联。完整许可与权利范围见 [LICENSE](LICENSE) 和 [LICENSES/UPSTREAM.md](LICENSES/UPSTREAM.md)。

更多实现和历史审计文档请参见[英文 README 的 Documentation 章节](README.md#documentation)。
