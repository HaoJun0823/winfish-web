# Classic 异步渲染器关闭与资源终止释放实验候选

父WinFish `18c63af215d8450b729c4554ede9ee4c85ed316f`，父PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e`，新PopLib `e029d5bf2f69d5752862b8504c6f8af31a35d43d`。
正式稳定版 v0.25.43 不变。

ClassicGame.CloseAsync 在原资源drain与宿主adapter清理之后等待
renderer.destroyAsync（若提供）或原destroy的返回结果；仅调用一个入口。
异步拒绝与此前的关闭错误一同汇总，不允许宿主提前开放启动门禁。
SessionRetirement 的部分启动路径和未发布迟到renderer路径也支持此合同。
原有同步Shutdown不变，不提供异步专用renderer的同步清理保证。

PopLib ResourceManager的同步/异步终止关闭、共享/退休atlas、控件字体及
glyph缓存的释放各自尝试所有独立所有者并聚合异常。关闭失败仍终止管理器
后续使用，保留实际失败，不宣称底层资源成功释放，也不盲目重试。
AppBase输入订阅安装失败回滚、解绑逐项尝试及指针捕获清理。
详见PopLib docs/async-close-failure-boundaries.zh-CN.md。
既有SessionRetirement.blocked消费聚合失败并保留页面生命周期启动门禁。
没有扩大到所有音频模块内部释放失败、Pixi自身销毁各阶段或加载回滚错误；
实际GPU和真实外部设备关闭仍待验证。

实际同一最终相关170项测试：父157/170、新170/170；新增13项父0/13、新13/13，
其中PopLib新增8，WinFish新增5。父失败包括未实现的新异步接口，
不等于13个独立生产缺陷。

真实Chromium、实际ClassicGame/ResourceManager/Canvas2D、合成标题资源，
注入异步renderer延迟、异步拒绝与首张图像释放后异常。父0/3，新3/3。
首张图像释放后异常，父只尝试1/13项图像，新尝试13/13项，仍明确报告错误
及关闭故障门禁。延迟销毁期间保持门禁；拒绝后继续保留故障门禁。
未使用实际GPU、商业资源或真实设备异常。

复验：
```
node --test tests/classic-boot-close.test.mjs tests/session-retirement.test.mjs tests/backup-ui.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-deep-close-browser.py --html /tmp/portable.html --out /new/deep-close
```
