# WinFish Web

An unofficial, open-source browser/native port of Insaniquarium Deluxe.
本项目是非官方的开源移植，不包含任何原版游戏素材。

## 需要正版游戏 / Original game required

**本 Release 不包含原版游戏资源**（图片、声音、音乐、关卡数据）。
运行时必须提供你自己合法拥有的《Insaniquarium Deluxe》游戏文件，
在应用中选择原版安装目录或 ZIP 后才能开始游戏。

**This release does NOT contain any original game assets.** You must supply
your own legally acquired copy of Insaniquarium Deluxe and select its
installation folder or ZIP in the app. No game files are bundled here.

你可以从 Steam 购买正版：
You can purchase the original game on Steam:

https://store.steampowered.com/app/3320/Insaniquarium_Deluxe/

## 本次构建的产物 / Attached builds

本 Release 只包含本次 CI **成功构建**的平台；构建失败的平台不会发布。
Only platforms that built successfully in this CI run are attached.
A failed platform is omitted rather than published.

- Windows x64 免安装 EXE：未做代码签名，首次运行可能出现 SmartScreen 提示。
- Android APK：配置了签名密钥时为正式包，否则为仅供测试的 debug 包。
- Linux x64 / ARM64：AppImage 和 tar.gz。
- macOS Intel / Apple Silicon：DMG 和 ZIP，默认 ad-hoc 签名、未公证；正式分发需 Developer ID 和 notarization。
- Portable HTML：内嵌游戏代码和 MO3 解码器，Canvas 2D 兼容渲染，直接用浏览器打开并导入资源。若浏览器禁止本地持久存储，请及时导出 JSON。
- Static site tar.gz：普通 PixiJS Web 版，部署到 HTTP(S) 静态站点。
- 源码 ZIP：对应本次构建的 winfish-web 与 poplib-web 提交。
- `SHA256SUMS.txt`：以上全部文件的 SHA-256 校验值。

## 许可 / License

项目代码采用 AGPL-3.0-only；原版游戏与素材版权归其权利人所有。
源码 ZIP 随 Release 发布以满足 AGPL 的对应源代码要求。
本项目与 PopCap / 原作权利人无任何关联。

See `licenses/` in the client bundle and the source archive for full texts.
