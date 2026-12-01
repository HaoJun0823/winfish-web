# WinFish Web：显示、移动端与客户端构建（v0.25.0）

以下显示与移动端设计源自 v0.24.0（b3e6add / bf77c4b），在 v0.25.0 保留。
当前使用 PopLib Web v0.6.1；原有 libopenmpt WASM 二进制不改动。经典游戏仍在 640×480 逻辑画布、
28ms 固定步长上运行。三语言继续使用独立 JSON 字典。

## Web 显示和输入

- 首页改为直接的操作提示，去掉宣传式文案。左上角为自行绘制的简化
  SVG 小鱼（`examples/classic/fish-mark.svg`），Windows ICO 和 Android
  vector drawable 采用同一设计，不使用原版鱼图作为项目 Logo。
- 选择有效的本地目录或 ZIP 后，网页背景读取 AQUARIUM1、BUBBLES、
  SIMSWIM1–3，复用已有 `drawAquariumAmbience`。独立 Canvas2D 与装饰时钟，
  20Hz 左右更新，不消费游戏 RNG，不读写玩家的水族箱。可以仅关闭游鱼/
  气泡或完全关闭背景；隐藏页面、Android 后台暂停绘制。默认尊重系统
  prefers-reduced-motion；用户可以主动覆盖。
- 显示设置使用本机 `winfish-web:display:v1`，独立于游戏存档：
  平滑、最近邻、Scale2x、独立自适应锐化（0–100%）、背景及背景动画。
  音量、失焦暂停和光标等原有设置继续属于玩家档案。
- `FramePresenter` 在 PixiJS/Canvas2D 原始 renderer.render 后复制最终
  画布至独立 WebGL2 纹理，滤镜画布 pointer-events:none。Scale2x 使用
  标准 B/D/E/F/H 邻域规则进行 2 倍边缘放大；自适应锐化用双线性重建、
  局部对比度衰减和邻域颜色钳制，输出尺寸最高 1920×1440。二者不是
  官方 xBR/xBRZ 或 AMD FSR/CAS，未引用其着色器代码。失败自动恢复平滑。
  两种 GPU 模式需要额外复制/渲染开销，旧手机建议保持默认。
- Web 设置分组为显示、声音、输入、语言/快捷键；打开时暂停逻辑，
  保留 BGM，保存当前关卡；关闭恢复原状态。游戏内旧设置的边距、分隔线、
  百分比对齐改善，保留旧按钮坐标。触屏隐藏两处光标设置。
- 浏览器 F11（允许拦截时）、Alt+Enter 和按钮切换全屏；Electron F11
  优先调用同一全屏入口。移动端不支持 Fullscreen API 时使用 CSS 最大化
  可用视口（不能保证隐藏浏览器地址栏）。Esc、全屏按钮或 Android 返回
  键退出相应状态。
- 手机竖屏为响应式页面；横屏低视口把工具栏移到侧边，保持 4:3 游戏
  比例和 640×480 点击映射。touch/pen 不使用自定义光标，鼠标仍支持。
  点击“宠物技能”再点 Presto，发送原有 RightClick；拦截该次左键点击，
  不额外喂食或开火。非原版玩法变化。
- 新增 ZIP 导入（本机 File/Blob + DecompressionStream deflate-raw）：
  支持普通 ZIP 的 stored / deflate 项，单一游戏根目录（可有外层文件夹）。
  最大 128MiB 压缩、256MiB 合计解压、32MiB 单文件、12000 条目；检查
  中央目录、相对路径、重复名称、CRC32 和实际解压长度。拒绝加密、
  ZIP64、多卷、穿越路径、损坏文件。只保留游戏资源目录中的认可扩展名，
  不执行 EXE/DLL、不写出任何文件、不上传。需要现代浏览器或更新的
  Android System WebView。ZIP 仅保存在本次页面的内存中，重启需重选；
  桌面原有可撤销目录句柄记忆继续使用。

## CI 构建

文件：`.github/workflows/client-build.yml`。推送源码前确认两个仓库的
gitlink 一致。先推送 PopLib v0.6.1，再推送引用该提交的 WinFish。GitHub
Actions 手动运行可以测试构建。推送版本 tag（例如 v0.25.0）后会**自动公开**
该 tag 的 Release：每个构建成功的平台产物各自上传，构建失败的平台直接跳过、
不会发布；如果全部 job 都失败则不会创建 Release。已存在的 Release 会被更新
产物和说明（旧草稿会转为公开），不会漏掉成功的平台。Release 说明位于
`docs/release-notes.md`，其中明确要求玩家自备正版游戏并给出 Steam 购买链接。
源码 ZIP 包含两个仓库对应 Git 提交的工作树，SHA256SUMS.txt 随产物附上。

共同构建（Node.js 22）：

```sh
npm ci --prefix poplib-web
npm test --prefix poplib-web
npm ci
npm test
```

### Windows x64 免安装 EXE

```sh
npm run stage:client -- packaging/windows/web
npm install --prefix packaging/windows
npm run package:win --prefix packaging/windows
```

产物 `packaging/windows/release/WinFish-Web-0.25.0-x64-portable.exe`。
Electron 45.5.0 + electron-builder 26.18.1（顶层固定版本）。框架和
游戏使用现有锁文件。新增 Windows 包装器由于本环境未安装其 npm 依赖，
目前没有生成 transitive lockfile；第一次 CI 使用 npm install 并单独
上传 `windows-wrapper-lockfile`，建议取回提交，后续自动改用 npm ci。
源码不携带 Electron 二进制或依赖缓存。Windows EXE 未做代码签名，
可能出现 SmartScreen 提示，不宣称已取得证书或通过 Windows 实机验证。

Electron 自定义安全本地 origin `winfish://app/`，无 localhost 服务端口，
Node integration 关闭、context isolation 和 renderer sandbox 开启。
仅提供本地白名单资源；固定 GitHub 项目及正版 Steam 链接交由系统浏览器打开。页面 CSP
允许本地 PixiJS 运行时代码生成及 importmap（unsafe-eval/unsafe-inline），
不允许远程脚本、远程请求、嵌入 frame/object。并非完整安全审计。

### Android APK

需要 JDK 17、Gradle 8.11.1、Android SDK Platform 35 / Build-tools 35.0.0。
Android Gradle Plugin 8.9.2，minSdk 26、targetSdk 35。CI 自动安装 SDK 和
Gradle。应用使用系统 WebView 和 WebViewAssetLoader HTTPS 本地 origin；
没有 INTERNET 或全盘存储权限，不调用任意本地路径。文件选择使用
ACTION_OPEN_DOCUMENT，JSON 导出使用 ACTION_CREATE_DOCUMENT。
仅暴露固定 GitHub / Steam 链接和用户确认导出存档的桥接操作。
Activity 处理旋转、应用前后台、返回和系统全屏回调，保存仍依赖
浏览器本地存储及 JSON 导入导出。未验证全部厂商 WebView。

本地调试 APK：

```sh
npm run stage:client -- packaging/android/app/src/main/assets/web
gradle -p packaging/android :app:assembleDebug
```

`packaging/android/app/build/outputs/apk/debug/app-debug.apk`。
CI 未配置签名秘密时生成 `WinFish-Web-0.25.0-debug.apk`（调试签名，
仅用于测试，不保证能覆盖安装下一次 CI 的调试包）。
正式发行应使用长期保管的自己的签名密钥，通过仓库 Secrets 配置：

| Secret | 用途 |
|---|---|
| ANDROID_KEYSTORE_B64 | 自己的 JKS/PKCS12 keystore 的 Base64 |
| ANDROID_KEYSTORE_PASSWORD | keystore 密码 |
| ANDROID_KEY_ALIAS | key alias |
| ANDROID_KEY_PASSWORD | 私钥密码 |

四项必须同时配置，CI 将临时还原密钥并执行 assembleRelease，
验证 apksigner 签名，上传 `WinFish-Web-0.25.0-release.apk`。
签名文件不提交，不分发。调试包和正式包签名不同，切换前先备份；
需要卸载时会清除 app 本地存档。未配置正式密钥不会伪造签名。
这里提供的是 CI 工程与源码，不是已编译的 EXE/APK。

## 原版资产及许可

两端共用 `scripts/stage-client.mjs` 白名单构建输入：游戏 dist、
PopLib dist（包括原有 libopenmpt JS/WASM）、PixiJS ESM、HTML/JS/SVG
及许可证。不会打包原版商业游戏资源、字体、音乐、个人存档、
node_modules 或签名秘密。玩家通过自己的原版目录/ZIP 授权读取。
发布前确认原版资源授权以及 AGPL 对应源代码提供方式。
源代码 ZIP 由 `scripts/archive-client-source.py` 从提交生成。

## 验收

本轮的自动化范围：单元测试、ZIP 边界、三语言键和 DOM ID、
设备显示偏好、Scale2x 参考规则、GPU 缺失回退、触屏坐标映射、
快捷键、设置生命周期、独立装饰绘制、模拟 Android 导出、
打包 staging 白名单、CI YAML/Android XML/JS/ICO 静态检查。
实际原版 ZIP 导入了 602 个资源、8,428,398 字节，覆盖累计资源审计
使用的 599 个文件（无缺失），三份 MO3 全部存在，未导入可执行文件。

本机 Chromium 在正常 sandbox 启动阶段失败；没有通过禁用 sandbox
规避。缺少 Gradle/Android SDK 和 Electron/PixiJS npm 安装，因此
不能实际编译 native 客户端、验证 WebGL2 着色器编译、浏览器全屏/
触屏手感、WebView 文件选择和声音或运行完整 staging。staging 用
合成构建输入单独测试，不能当作已真实打包。先跑 Actions，再在 Windows
和 Android 真机各启动一次。重点确认：
导入自己的 ZIP→开始游戏→切换滤镜→设置→全屏/旋转→退出→恢复存档。
不需要重新逐关人工通关。

## v0.24.0 历史自动化结果

PopLib 41/41，WinFish 264/264（新增 13 项），三份 JSON 字典每份 846 个 key。累计原版资源 326/326、15 个 AU 解码及 1277 次存档恢复通过，与 v0.23.0 的证据字段逐项完全一致。最后针对触屏、页面背景和全屏的宿主修改通过当前完整单元测试。报告位于 `verification/v0.24.0-client-validation.json` 与 `verification/v0.24.0-resource-audit.json`。真实 EXE/APK 和 WebGL2 像素仍待 CI/真机确认。


## v0.25.0：Linux、macOS 与独立 HTML

Windows、Linux、macOS 共用 `packaging/windows/` 的 Electron 工程（保留历史目录名），同一个 appId、`winfish://app/`、图标和安全配置，不再维护独立 desktop-unix 壳。

在仓库根目录先执行：

```sh
npm ci --prefix poplib-web
npm run build --prefix poplib-web
npm ci
npm run build
npm run stage:client -- packaging/windows/web
npm install --prefix packaging/windows
```

已存在 wrapper lockfile 时改用 `npm ci --prefix packaging/windows`。随后在对应系统执行：

```sh
npm run package:linux --prefix packaging/windows -- --x64
npm run package:linux --prefix packaging/windows -- --arm64
npm run package:mac --prefix packaging/windows -- --x64
npm run package:mac --prefix packaging/windows -- --arm64
```

Linux 产物为 AppImage / tar.gz，macOS 为 DMG / ZIP，均在 `packaging/windows/release/`。macOS 默认 ad-hoc 签名、未公证；正式发行应配置 Developer ID Application、hardened runtime、签名与 notarization，并妥善保管密钥。Linux AppImage 需要发行版支持（FUSE 不可用时选择 tar.gz）。

独立 HTML：
```sh
npm run build:html
```
输出 `release/WinFish-Web-0.25.0-portable.html`。双击打开，使用原版目录或 ZIP；不依赖 npm、CDN、本地服务器。内部固定使用 Canvas 2D，保留启动页、三语言、ZIP、设置和触屏支持；后处理需要 WebGL2。浏览器拒绝持久存储时会使用内存并提醒导出。普通静态网站可用 `npm run stage:client -- release/static-site` 生成，部署至 HTTP(S) 服务根路径。

### CI
原有 `client-build.yml` 仍是唯一 Release 发布入口：verify 先检查两个仓库、导出对应源码，Windows / Android / Linux x64 / Linux ARM64 / macOS Intel / macOS Apple Silicon / Web 各自构建。Linux/macOS 使用 `desktop-unix-build.yml` 可复用工作流，任何一个架构失败都不影响其他已成功产物。仅 Tag 构建才自动发布；手动运行仅生成 artifacts。保持原版正版购买提示和 SHA-256 校验，不包含商业资源。

实际桌面二进制仍需目标平台 CI 首次运行确认。
