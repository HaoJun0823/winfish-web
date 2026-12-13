# Classic 主动启动取消与长等待边界

父 WinFish `76ec19231f198564dc60a84fe6818e790ef6aec8`，PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e`（不变）。稳定版 v0.25.43 不变。

## 主动取消

设置区增加 Cancel loading 按钮（英/简/繁三语）；游戏内 Back to setup
和 native Back 在 busy 启动期间使用同一 cancelLoading。没有额外的存档
checkpoint；已提交的玩家档案、资源选择及配置不回滚。已有正常运行游戏
的 Back/返回设置保存预检仍保持不变。

启动会话增加独立 AbortController 和 slow timer。dispose 使启动读等待失效，
原 clientSession 及 SessionRetirement 负责已发布对象的终止。
加载和取消分别以10秒定时器显示状态，旧定时器身份失效，结束时清理。
这是用户提示而非强制超时；后台浏览器可能延迟定时器调度。

## 安全分层

- 只读 FishSongs 和原光标文件加载：以 waitBootRead 观察原Promise及abort。
  取消后不等待未返回的纯读任务，原Promise迟到成功或拒绝均被消费而不发布。
  实际reader在每项文件和原生异步返回后检查AbortSignal，停止后续文件；
  不把abort当成歌曲格式错误。已发出的File/解码不能强制取消。
  光标为本地Canvas/Image数据，不持有游戏renderer GPU资源。
- 音频Prepare、Pixi模块及renderer创建、ClassicGame.Boot、目录许可记忆写入
  等拥有外部资源或写入副作用的任务保持原等待，不通过Promise.race强制解锁。
  已发布资源按SessionRetirement清理；迟到未发布renderer由原启动销毁。
  busy及retirement.pending任一存在均禁止下一次启动。
- 仍不保证永不返回的资源拥有任务能够完成。界面明确提示等待或重新载入；
  不通过绕开旧清理来宣称所有异步工作已取消。
- 外部存档冲突仍通过SaveCoordinator令写入隔离并退役当前会话。
  取消只读等待不能解除写入隔离。若仍在单次启动门禁中的退役任务抛出实际
  StorageRollbackError，仍进入既有quarantine处理，不能当作普通迟到错误吞掉。
  没有调整存档格式、事务指纹、锁协议或游戏数值。

## 验证

同一最终114项宿主、读者及本地化测试：父106/114、新114/114。
新增8项全部通过（父0/8）；包括旧读未完成即重启、旧拒绝不污染新会话、
实际读者停止后续文件、拥有资源的任务仍阻止启动、两阶段慢提示、外部
存档冲突及迟到renderer.destroy等待。后两类资源分配采用明确测试替身，
并非真实Pixi验收。

Chromium 144 实际本地合成资源启动、真实File读取及createImageBitmap。
父0/2、新2/2。新使用真实取消按钮，父使用旧native Back（无取消按钮）。
只读场景新在第一个File尚未返回前可完成新游戏启动；旧读返回后不读第二项。
标题场景新立即清理游戏画布、仍busy，释放实际待解码图像后完成关闭；
旧继续读取13个资源项。原文件和Profile保持；不宣称强制终止浏览器底层I/O。
初次浏览器测试入口未显式导入FOLDER_LABEL_KEY，已修正并重做前后对照。

复验：
```
node --test tests/backup-ui.test.mjs tests/fish-songs-settings.test.mjs tests/client-display.test.mjs tests/localization.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-boot-cancel-browser.py --html /tmp/portable.html --out /new/boot-cancel
```
