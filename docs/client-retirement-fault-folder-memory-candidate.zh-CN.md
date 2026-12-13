# Classic 资源释放故障门禁与目录记忆诊断实验候选

父 WinFish `61eae264f3aac879808b00b23f5598db5d1f9b0a`，PopLib `a7bd79edfb5a906966947dfff06bf8de06616e3e`（不变）。稳定版 v0.25.43 不变。

## 资源释放故障

SessionRetirement 保留 pending（尚未结算）并新增 page-lifetime blocked
（释放结果不可信）。真实 stop/input/detach/presenter/resource/audio/glyph/
renderer/game-close 失败保守地进入 sticky blockingErrors；后续一次成功清理、
更换资源、清空 lastErrors 均不能解除。页面重新加载才建立新的宿主状态。
clear-frame、slow-timer、gate notification 错误本身不等于释放失败，
仍保留诊断但不单独触发阻塞。该分类是宿主保守政策，非外部设备释放证明。
尤其某些close拒绝可能发生在真实关闭之后，仍要求重新加载，不猜测释放成功。
不尝试无限重试或重复destroy。

Host boot 按钮与实际事件入口均检查 blocked；未发布迟到renderer/audio释放失败
也报告至同一门禁。无会话时UI detach失败同样阻止启动。
Game.CloseAsync若未调用host cleanup（提前失败或已经关闭），宿主仍尝试自身
glyph/audio清理。adapter cleanup以同一Promise去重，不重复游戏资源或renderer
关闭。原CloseAsync负责的阶段不被再次调用。音频错误仍由closeErrors呈现，
不把已settle的错误当作成功。尚未结算的资源继续原等待门禁，无强制超时解锁。

资源故障与SaveCoordinator的存档不确定性是独立状态；不因资源释放错误
擅自删除/隔离玩家存档，保留已有导出、存档校验与锁规则。不能保证浏览器
重新加载一定释放OS外部资源；本轮不声称所有资源已经安全销毁。

## 目录记忆状态

上次成功载入的目录名与IndexedDB许可句柄独立展示诊断，目录名称只作历史提示。
“使用已记忆的游戏目录”不再取决于名称key是否存在；必须实际读取句柄且重新
检查授权。缺失、读取/授权失败、成功重用显示明确状态，不清除最近已选择资源。
可选名称读取失败不妨碍选择；读取恢复后临时提示消失。名称保存失败独立提示。
实际记忆更新开始时显示尚未确认，成功提交才显示已记忆句柄（或无句柄），
取消或失败不冒称成功；更新失败提示先前记忆目录可能与名称不同。
提示在返回设置时保留，语言切换能重新翻译；本轮不增加持久化诊断记录。
英/简/繁三语。没有改变IDB结构、权限范围、跨存储原子性或存档格式。
跨页记忆变化可能发生，已显示状态仅代表最近一次本页操作；每次重用重新验证。

## 实际验收

相同最终137项测试，精确父122/137、新137/137；新增16项，父1/16、新16/16。
实际Chromium父1/3、新3/3：真实音频上下文的close在调用native close之前
被注入拒绝，父仍创建第二个上下文，新阻止；普通退休blank-frame失败两边
均允许重启；目录名和权限记忆写入失败注入后新提示分别保留。
原测试首次把blank-frame异常注入到活跃RAF期间导致pageerror，
已限定在实际retirement边界重新执行父与新，保留初始失败日志。
实际音频设备拒绝属于注入，不声称物理设备自然故障；真实IndexedDB/OPFS
仍未验收（上一轮导航策略阻塞，本轮不尝试绕过）。

既有classic-storage-retirement-browser.py 的拒绝close场景合同明确更新：
即使真实native close已完成但返回拒绝，也保持安全门禁；慢成功关闭仍可重启，
存档回滚原断言保留。

复验：
```
node --test tests/backup-ui.test.mjs tests/session-retirement.test.mjs tests/directory-memory.test.mjs tests/classic-audio-session.test.mjs tests/localization.test.mjs
node scripts/build-portable-html.mjs /tmp/portable.html
python3 -B tools/qa/classic-retirement-fault-browser.py --html /tmp/portable.html --out /new/retirement-fault
python3 -B tools/qa/classic-storage-retirement-browser.py --html /tmp/portable.html --out /new/storage-retirement
```
