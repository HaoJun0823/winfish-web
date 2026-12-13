# 原版 SWTri 软件三角形光栅化候选

## 1. 版本与范围

- 稳定 WinFish v0.25.43 `362c6a4f74f8402fbdf316b0a36e059af17feeb8`，稳定 PopLib `7caea613bad54483b212e101df6923251771d078`，均保持不变。
- 直接父 WinFish `c5ccae899768b3f5e060a096b2026638a1aaa3c3`；直接父 PopLib `54146903a18e1b09866d32839dc0d05426451761`。
- PopLib 新增 `src/resources/native-swtri.ts`，从已有 native-software-transform.ts 抽出保留裁剪fan顶点数组的 `nativeSWFans`，旧 `nativeSWPackets` 仍返回非修改式入口投影。
- 新的 `nativeSWRasterize`、`nativeSWMatrix`、`nativeSWTriangles` 实际绘制有纹理的CPU像素，支持 RGBA MemoryImage、forced-opaque MemoryImage、RGB565/RGB555/XRGB8888 packed surface。
- 本轮不替换已有默认游戏renderer、不改变游戏模型、RNG、输入或存档。原参考配置 `renderer=native-pixels&texture-profile=native64-palette&decode=native&font=native` 不变。原版完整Board连续运行仍为0。

## 2. 原版实际算法迁移

### 扫描线及定点插值
保留实际 `SWTri_DrawTriangle.cpp` 的按Y稳定排序（仅指针重排）、16.16整数坐标与颜色/UV、ceil端点、48位倒数与32位截断、长边与短边、mid方向判定、上/下半段。`SWTri_Loop.cpp` 以左闭右开扫描线递增所有活动插值分量。JavaScript BigInt用于有符号64位乘法/移位与向零除法，32位乘法、无符号加法和移位按原位宽实现。退化三角形、水平边、零宽/高均保留原分支；不使用浮点重心插值或一般GPU三角形光栅化规则。

### 纹理采样
`nativeSWTexel` 对应 `SWTri_GetTexel.cpp`。nearest计算unsigned线性纹理索引，按实际texture endpos检查，不独立clamp U/V；跨行线性地址可能取到下一行。linear先减0x8000，保留原 `FixedFloor` 对非正数（含零）额外减65536的行为；四邻索引按32位无符号计算并检查endpos，原版有效的跨行/环绕地址保留，越界读取取0。双线性权重按原版奇数16位因子和每邻alpha截断合成预乘RGB。blend=true强制textureAlpha，即使源被forced为无alpha。

### Alpha 与颜色混合
准确区分纹理alpha分派、global ARGB与vertex ARGB分派。初始texture alpha <=8早退；调制后的alpha >=240采用不透明写入分支，低于阈值则进入相应像素格式混合。初始alpha通过阈值后即使调制为0，原版也不会增加第二次早退，因此可能继续改变目标颜色甚至触发除零。8888分支保留掩码截断后再除finalAlpha的原始算式；0888分支按目标RGB、255-alpha计算且写高字节FF；565/555使用各自packed RGB量化及5位目标保留权重。不将 linear 与 nearest 的预乘行为统一化，不用一般Canvas合成近似。

### 裁剪fan副作用
真实 SWDrawTriangle 在 MOD_ARGB 与 GLOBAL_ARGB 同时存在时，会在退化判定之前修改传入的顶点分量。真实 SWDrawShape 对裁剪后多边形逐次复用slot0并覆盖slots1/2：第一次被修改的第三顶点会在下一次作为第二顶点使用，后续拷贝按原数组位置执行。`nativeSWFans` 保留每个被裁剪的strip三角形顶点数组；`nativeSWRasterize` 在每次真实入口记录后修改对应slot，并保留下一次fan的真实状态。旧非修改式packet诊断API不改变历史行为。

### DrawMode与安全边界
原版 SWDrawShape 接收theDrawMode但不使用；本轮有纹理SWTri normal/additive模式按同一实际像素路径执行。不同于前轮BltRotated和其他软件Blit的确实存在加法分支。
CPU源和目标须为有限尺寸/合法矩形，packed pitch及数据类型显式验证，禁止源/目标共享buffer。目标先作独立副本，完成后再提交；除零/非法地址/工作上限等错误拒绝写入。这里拒绝原版未定义行为是明确Web安全策略，不声称复现内存错误。诊断onPacket为观察用途、非可重入修改目标的API。未迁移无纹理分支、整套设备surface生命周期和历史设备驱动。

## 3. 实际原版对照

新增 `native-swtri-oracle.py`、`native-swtri-fixture.cpp`、`native-swtri-web.mjs`。锁定30份原版文件raw/LF SHA-256。采用前轮真实MemoryImage/DDImage矩阵/三角形helper及SWDrawShape夹具，将前轮非修改式终点替换为真实SWDrawTriangle调用。使用实际原版SWTri_AddAllDrawTriFuncs、原始dispatch table、SWTri_DrawTriangleInc1生成的128个模板函数及实际SWTri_DrawTriangle/Loop/GetTexel/TexelARGB/Pixel8888/888/565/555。实际执行有纹理分派组合；未宣称所有128个模板已验证。64个有纹理模板中linear强制textureAlpha，因而本范围可达48个组合，全部实际覆盖。兼容调整仅包括Win32 32-bit unsigned long PTYPE替换uint32_t、无纹理未执行分支的MSVC `_asm nop` 替换C++ no-op、固定Win32宽度类型及记录包装器；源码算术/模板分派未替换。记录入口包后继续调用原版实际函数，故后续fan记录包含真实前次颜色修改。使用真实SexyMatrix.cpp及原版SWDrawShape的裁剪函数体、MemoryImage::CommitBits/BitsChanged。合成源为raw CPU像素，目标为实际内存缓冲区及受控locked packed buffers（pitch 27 vs width 24），不模拟真实显卡。原始GetBits、LockSurface等端点只供应明确受控缓冲区，未执行完整资源和设备状态机。

GCC与Clang均使用C++17、-O1、-ffp-contract=off、-fwrapv、-fsanitize=undefined,float-cast-overflow、-fno-sanitize-recover=all。最终可定义场景无UBSan诊断，原版输出JSONL逐字节一致：SHA256 `808ed8778ca937d919d511e48d5704df7ac0ac3e4f744d2c447db8eb14fec104`。本轮未执行ASan。

| 最终每种编译器 | 数量 |
|---|---:|
| 原始矩阵请求 | 2,172 |
| 可定义实际像素及入口对照 | 2,136/2,136 |
| Matrix实际像素 | 471 |
| Textured triangles实际像素 | 1,665 |
| 原版未定义除零（不计匹配） | 36 |
| 目标像素word（含padding） | 1,103,040 |
| 实际三角形入口packet | 6,950 |
| 实际有纹理分派组合 | 48 |

初始矩阵1,692组：1,665组可定义对照全部一致，27组Web预检拒绝。最终追加独立分派组合/mode grid与320场固定种子不同顶点/UV/diffuse输入，2,172组请求；2,136组可定义场景全匹配；36组拒绝全部在两个编译器的独立进程用fail-fast UBSan确认实际原版division by zero，拒绝日志完整保留。Web拒绝后目标完整像素均不改变。不是从测试矩阵静默删除错误，也未将除零计为像素匹配。

覆盖5种实际目标入口（RGBA、forced opaque MemoryImage、三种packed格式）、10类源alpha族、3类目标alpha背景、forced source flags、颜色调制、linear/nearest、普通/加法mode、非POT/1x1源、atlas subrect、clip、翻转/旋转/shear/退化矩阵、负及超出1的UV、顶点颜色及连续fan。

## 4. Chromium 独立运行

从最终native矩阵选择80组可定义场景覆盖48个可达分派组合，并保留36个拒绝用例。实际Chromium运行生产ES modules，验证80组完整目标word与真实native入口packet、36组拒绝目标未修改；Node执行相同输入。共227组实际入口packet，46,548个小端uint32记录、186,192字节逐字节一致，SHA256 `4e45e15ec8f775402e1c7b5e9ad9bf1cbd8d7ea64d0f17f5dc2b9f27bee3f298`。这是实际浏览器CPU内存绘制，不是Canvas读回或真实PixiJS/WebGL游戏画面。文件pixels.rgba沿用通用runner命名，内容为序列化uint32像素和顶点。环境无关的artifact_tool warmup日志保留，浏览器最终退出0。

## 5. 构建与历史回归

两仓库完整npm run build通过（WinFish 872×3语言key）。新增15项独立测试最终全通过；初次新增测试中2个fixture预期需校正：源alpha9的8888量化结果为0x08e3e3e3（原版先掩码再除9），以及原先裁剪测试只生成四边形，替换为实际7顶点裁剪输入以验证多fan复用。保留初次日志，不修改历史断言或C++对照矩阵来规避差异。
PopLib全部24个文件230/230，WinFish原39个文件462/465，历史3项失败断言保留：
- Actual meal performs growth, hunger fade, sound and removal
- Adventure Breeder retains continuous food coordinates but corrects its mouth offset; VT keeps half-velocity scale
- Adventure retains the compatible single-meal collision and fractional newborn origin pending full migration

重新执行当前编译产物的前轮rotation/非修改式SWTri前端/分派adapter，15,896/15,896与归档真实C++记录一致；不是本轮重新编译旧native，不重复计为新增对照。

## 6. 尚未完成与后续

新增模块是有纹理SWTri软件参考算法，尚不是完整游戏软件renderer。无纹理SWTri（包括原版没有纹理时的顶点颜色路径）、真实资源加载/源缓存提交/目标所有权、完整Graphics/MemoryImage/DDImage自动分派、物理surface锁定/丢失/恢复、任意设备格式、packed ClearRect仍需独立迁移验证。下一阶段优先把已验证的整数Blt/浮点与旋转/缩放/primitive/SWTri与实际Graphics draw commands组织成显式软件参考后端，使用合成游戏资源逐帧实际绘制，避免继续仅以命令记录代替软件像素验收。先确认原版与Web各接口的坐标、颜色、clip、target format及强制标记，再做整局性能与像素稳定性。无纹理分支及其原版未定义输入需独立核对。

此前8个nearest tie和32个noncardinal Mesa差异仍未关闭，本轮未重跑旧矩阵；缺真实商业素材、完整原版Board独立连续运行、实际PixiJS/WebGL及原版物理驱动验收。正式稳定版仍v0.25.43，不需要用户本机测试，不发布v0.25.44。

## 7. 复现

恢复两份bundle至同级winfish-web/poplib-web，WinFish依赖解析至本轮PopLib；分别npm run build。
- `python -S tools/qa/native-swtri-oracle.py --source <WinFish-master/source/SexyAppFramework> --out <newdir> --compiler g++`，另以clang++运行。
- `python -S tools/qa/native-swtri-browser-input.py <newdir> <browser-input.json>`。
- `node tools/qa/native-swtri-browser-node.mjs <browser-input.json> <node-output-prefix>`。
- `python tools/qa/native-swtri-browser.py --winfish <Web> --poplib <PopLib> --input <browser-input.json> --node <node-output-prefix> --out <browser>`。
- `node --test tests/*.test.mjs`（PopLib）；WinFish选择见test-selection.json。
- 固定重放 `node tools/qa/native-sampling-replay.mjs <batch-3目录> <report.json> <父replay-final.json>`。

## 8. 最终固定关卡重放

最终编译产物完成32场直接父候选原始batch-3物理输入/Update/Draw固定重放。32/32完整gameplay projection一致、1579/1579完整存档hash一致、32/32绘制摘要和独立采样统计一致，21胜11败。实际957,882次Update、319,284次Draw、522,539次输入和36,374,434条绘制命令。记录式renderer未自动执行新增SWTri实际像素API；这些结果证明既有游戏轨迹未改变，不证明完整游戏的软件像素输出已通过验收。
