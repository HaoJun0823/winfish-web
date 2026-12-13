# Classic 启动事务与备份读取所有权实验候选

父 WinFish `8438e8b3261c195600c3c0f262c3ff0997d0a595`，PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e`（不变）。
正式稳定版 v0.25.43 不变。

## 启动会话

新增 clientSession 身份，成功启动后仍由该身份拥有已发布宿主回调。
dispose 在取消其他请求、拆除UI、资源退役前使旧身份失效。
requireSession 同时检查页面终止、写入隔离及身份；保持既有单个 busy
启动门禁和 SessionRetirement 的异步清理，不允许新的启动与旧启动交叠。

鱼类歌曲与光标加载结果先存在局部变量，确认仍属于当前会话才发布。
Pixi模块加载、异步create、Canvas/软件渲染器分配均在发布前确认所有权。
未发布的迟到renderer不属于先前的retirement资源快照，由发起启动任务
尝试destroy，busy直到该清理完成才解锁。真实Pixi模块仍使用原dynamic import，
仅新增可独立验证模块加载边界；没有修改Pixi内部实现。
已发布的资源仍由原SessionRetirement/ClassicGame关闭路径负责。
普通失败保留原诊断，迟到失败不关闭或改写下一会话的状态。

音频错误、游戏状态、屏幕、设置、命名、全屏及播放入口的回调检查会话身份。
停止声音的旧会话专属清理回调仍可运行；不阻碍退役资源释放。
绘制包装与字体装饰器捕获实际renderer/cache，不从全局查找下一会话对象。
实际ClassicGame已有关闭期间Boot保护，新增宿主守卫不是声称此前其保护全失效。
persisted pagehide仍保留正常的游戏/启动资源，沿用用户pauseOnBlur策略；
未强制改变游戏时钟或允许的后台运行。不能强行终止未完成的原生I/O、
音频准备、Pixi创建、目录记忆写入或保证OS卸载时完成异步清理。

## 备份导入

退休、尝试启动或persisted pagehide时清理未完成读取和已验证但未确认的预览。
不允许在busy、挂起、页面终止、写入隔离或退役未结算期间发布或应用导入。
读结果要求原读取代际和会话，确认返回及checkpoint之后再次校验当前预览身份。
保留原备份格式、目标指纹校验、用户确认、存档事务与失败回滚。
已成功提交的存档和资源选择不因清理预览而删除。
未重写所有其他同步存档操作，不能推论已经覆盖任意外部回调重入。

## 验证

精确父候选同一新增9项缺陷复现0/9，新9/9；新增2项正向及异步renderer
清理测试，共11项。异步renderer测试仅注入外部模块加载与create边界，
无实际Pixi安装或GPU执行。联合宿主79/79。
Chromium实际合成资源启动、实际File读取、真实备份解析及注入退役边界：
父0/3、新3/3。第一场景父额外创建一个Canvas，新0；
第二场景父过期预览允许导入999贝壳，新保留200；第三场景实际成功启动后
注入旧ClassicGame/FramePresenter回调，父出现过期UI，新不出现。
首次浏览器夹具缺少备份模块导入，修复测试入口后重新执行，保留失败日志。
不能把注入回调称为实际自然GPU异常，不能把合成pagehide称为物理BFCache。

复验：
```
node --test tests/backup-ui.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-boot-session-browser.py --html /tmp/portable.html --out /new/boot-session
```
