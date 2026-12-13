# Indexed DDImage 旋转 / SWTri 资源变换实验候选

## 1. 基线和设计范围

WinFish 父 `9247da140150e1ea33997922610354be08cbae55`，PopLib 父 `450565484126cafceb9efaa0e01593a4ed4fff81`。稳定版 v0.25.43 不改，不发布。仅 CPU 软件参考层显式 matrix / triangles 入口变更；当前游戏 DrawCommand union 尚无此类入口。既有 WebGL 恢复逻辑保留。

DDImage 的 `NativeSoftwareSurface.drawMatrix` / `drawTriangles` 原来直接请求 `getPixels()`，并让 SWTri 从展开/恢复后的 RGBA 重新扫描 alpha。强制不透明的透明 ARGB 源会选错 textureAlpha；RGB565 4x4 全透明红色合成源、forced={hasAlpha:false,hasTrans:false} 的 identity matrix 实测从 0 非零 packed 像素修正为 16，实际 triangle packets 从 true,true 变成 false,false。采用现有 `NativeSWOptions.textureAlpha` 通道，先 commit，后取得 raw bits；保留调用方显式 true/false 覆盖，linear blend 仍强制 textureAlpha。补充资源 shape/format 预检，与普通资源图像路径一致。lost/disposed 使用现有 resource guard。刻意保留现有 matrix/triangle GetBits 展开语义，不把原版完整资源生命周期的独立验证视为已完成。rotation 仍使用非破坏性 indexedReadPixels；没有修改其像素公式。

## 2. 本轮实际执行

- PopLib `npm test` 384/384（含本轮新增7项）。WinFish build成功，历史40个指定测试文件及verifier 464/467，3项已知断言保持不变。Classic display / WebGL结构测试 15/15。
- `tests/fixtures/native-indexed-transform-matrix.mjs`：3 packed formats，864组旋转、288组matrix、288组triangles；每场实际 lossless palletize、purge、run缓存生成、CPU设备丢失/恢复、最后dispose；全部1440组匹配raw Web reference。864组旋转本矩阵没有有效采样越界拒绝（没有宣称覆盖未定义原版边界）。SWTri 对照committed/forced flags、linear/nearest、tint、mode、atlas subrect、部分clip、degenerate及越界UV；packed和RGBA均按字/字节比较，1,440个packet比较。另6项针对性测试验证forced opaque、显式alpha覆盖、尺寸/格式/丢失拒绝前后资源状态。资源层变换测试为Web路径一致性，不是独立C++算法对照。
- 实际 Chromium 144.0.7559.96 和 Node v22.16.0 各执行同一矩阵，1,440完整记录、691,200 packed words、1,440 packets 全部一致，JSON SHA256 `e049cd738ba0b0d1ded2cefba3905c408b10de177fcb2bb91f51fd0831c13128`。浏览器真实CPU ES modules，无Canvas读回、无GPU/物理丢失声明。
- 从新的 `make_cases(True)` 生成原版 SWTri 未来对照的 raw/indexed 配对4,344请求（2,172对）。Node实跑2,136对成功像素及packets一致，36对均在Web安全拒绝零alpha除法且目标不变。新候选原版C++未运行，故不能将这36对称为本轮native UBSan验证。
- 本轮最终编译产物重新执行4-3 xrgb8888、4-4 rgb565短轨迹，合计872 Update、290记录 Draw + 2 final Draw，Packed/RGBA各292/292与归档Web基线一致；两条终局状态一致（未通关的短轨迹）；各3轮CPU索引图集恢复；4/4共享源释放，sharedEntries=0。未重新执行整场9,475帧胜利轨迹。此前完整4-4 CPU注入回放与此轮有明确构建边界。

## 3. 原版 C++ 专项和阻塞

历史 `native-software-transform-oracle.py` 已有 raw/indexed rotation 与matrix几何前端输入；历史 `native-swtri-oracle.py` 实际像素矩阵仅raw source。本轮扩展其可选 `--indexed-sources`，将原来2,172个请求配成相同像素的raw/indexed输入；C++ fixture按variant 10..19标识索引来源，使用已有的无损palette构造并在GetBits端点展开。**GetBits是受控测试夹具端点，不是原版GetBits函数体**。编译时其余实际原版SWTri函数、dispatch、模板仍从pinned C++文件提取，不以Web实现充当oracle。对每个成功用例比较完整目标words（含padding）及实际入口packets，并增加同表示配对检查；拒绝用例仍要求独立native UBSan确认除零。默认未传--indexed-sources时保留旧raw矩阵。新增fail-closed `native-indexed-transform-oracle.py` 合并核查两套pin，只有30个源码文件均匹配才进入GCC/Clang编译和执行。

当前实际从附件恢复了3个符合原pin的头文件 Color.h/Point.h/Rect.h；其余27文件缺失。raw.githubusercontent.com DNS获取失败；预检返回2 blocked，native实际执行0。本轮新增C++ fixture改动尚未通过编译或实际原版执行，不能承诺所有case匹配，不能据此关闭原版矩阵/旋转完整验收。独立Web配对已通过，脚本语法及缺失预检分支已实际运行。前轮真实PixiJS/WebGL依赖及上下文创建问题也未重试或解决；真实商业资源E2E与物理DirectDraw/COM均未验收。

## 4. 复现

同级恢复两仓库，核对WinFish gitlink与PopLib HEAD。按lockfile安装依赖，分别执行 `npm run build`。

```
cd poplib-web
npm test
cd ../winfish-web
python tools/qa/native-indexed-transform-browser.py --poplib ../poplib-web --out /tmp/new-web-transform
python tools/qa/native-indexed-transform-oracle.py --source /path/to/WinFish-master/source/SexyAppFramework --out /tmp/new-native-transform-gcc --compiler g++
python tools/qa/native-indexed-transform-oracle.py --source /path/to/WinFish-master/source/SexyAppFramework --out /tmp/new-native-transform-clang --compiler clang++
```

预检返回2代表blocked，任何native阶段非零则不得视为通过。各阶段保留pins、cases、native/Web输出、独立UBSan probe及报告。可独立重跑Web配对输入而不调用C++：

```
python -c "import runpy,json,pathlib; p=pathlib.Path('/tmp/new-swtri-web'); p.mkdir(); p.joinpath('cases.json').write_text(json.dumps(runpy.run_path('tools/qa/native-swtri-oracle.py')['make_cases'](True)))"
node tools/qa/native-swtri-web.mjs /tmp/new-swtri-web > /tmp/new-swtri-web/web.jsonl
```

短轨迹用 `WINFISH_QA_DEVICE_CYCLES=1 node tools/qa/native-font-shared-replay.mjs <trace> <prefix> <format> <absolute-poplib-dist> all` 后运行 `node tools/qa/native-font-shared-verify.mjs <prefix> <reference-report>`。证据包含2个短轨迹原始输入与参考Web报告。
