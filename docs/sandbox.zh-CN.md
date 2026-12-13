# Sandbox 沙盒模式

## 如何进入

购买全部六项额外奖励后，主菜单输入：
`↑ ↑ ↓ ↓ ← → ← → B A`。
为触屏用户，解锁后主菜单也提供一个沙盒入口。
前五项奖励不足以进入；不修改原有解锁和奖励价格。

## 操作

| 按键 | 行为 |
|---|---|
| 1–8 | 普通鱼、食肉鱼、星星鱼、Starcatcher、Guppycruncher、Beetlemuncher、Breeder、Ultra |
| qwertyuiop | Stinky 至 Wadsworth |
| asdfghjkl; | Seymour 至 Presto |
| Shift+A / S / F / D | Brinkley / Nostradamus / Stanley / Walter |
| z x c v b n m | Sylvester / Balrog / Gus / Destructor / Ulysses / Psychosquid / Bilaterus |
| + / - | 六幅背景循环切换 |
| 空格 | 暂停菜单 / 继续 |

点击「沙盒控制」也可添加这些实体和切换背景。
面板打开时暂停模拟，关闭后继续。既有食物、星形药水及武器升级保留。
键盘不抢占输入框、浏览器修饰键快捷键或其他模态对话框。

## 所有权及当前适配

临时 SandboxModel 复用正常游戏中的实体、绘制、摄食和战斗；
不读取或修改正式活动快照，不结算冒险、奖励、故事或排行榜。
初始999999游戏内资金，明确生成操作免费；正常升级仍消费沙盒资金。
无自动入侵倒计时、无关卡胜利及无鱼游戏结束。退出通过暂停菜单，重启清空沙盒。
设置仍属于真实玩家的全局选项，可正常保存；沙盒经营状态不可保存。

原版依据：GameSelector.cpp::SandboxActivated、Board.cpp::KeyChar、
Board.cpp::HandleBuyEgg、OtherTypePet.cpp::UpdateNikoPosition。
初版是 Web 适配而非原版全部内部分支：每种真实宠物一个槽位，
保留 Presto 变身副本；显式添加最多100只鱼、8个敌人（自然繁殖不受这项添加门槛控制）。
Gus 单独作战以避免现有混合敌人路径的兼容问题。不包括额外的 Cyrax 沙盒入口、
重复同种真实宠物、隐藏视觉/音效指令或原版七槽商店的逐条件复刻。
普通游戏的存档格式、机制和默认随机数行为保持不变。

## 复验

`node --test tests/sandbox.test.mjs`（先构建双仓库）。
`python3 -B tools/qa/sandbox-browser.py --html /path/to/portable.html --out /new/report`
使用真实编译宿主、Canvas 参考渲染器及合成资源/内存存储测试键鼠和浏览器触控事件；
不是商业素材画面或真机屏幕触控验收。
