# Classic 隐藏指令与气泡

在普通鱼缸中连续输入英文单词，不需要回车，不区分大小写；
再次输入相同指令关闭。键盘输入框、浏览器修饰键和游戏模态框不会触发指令。
普通冒险、计时、挑战、虚拟鱼缸及奖励关共用设置；
计时显示仅用于非 Time Trial 普通游戏 Board，避免与倒计时重叠。

| 指令 | 效果 |
|---|---|
| `wavy` | 水族箱背景按24像素横条轻微纵向波动 |
| `void` | 纯白背景 |
| `space` | 黑色背景及移动星星 |
| `zombie` | 使用七类常规鱼的原版尸体图集帧显示活鱼 |
| `prego` | Prego 出生音效切换为 FART |
| `welovebetatesters` | Breeder 出生音效切换为 FART |
| `supermegaultra` | 两类出生音效优先使用 FART2 |
| `time` | 非 Time Trial 的 Board 显示已用时间 |
| B | 手动生成2–4个装饰气泡；虚拟鱼缸安装气泡器时从其附近生成 |

`void` 与 `space` 相互排斥；其他开关相互独立。沙盒保留原字母生成实体
快捷键，因此其中 b 仍为 Ulysses，而不是气泡。沙盒会继承档案视觉偏好。

## 保存与所有权

偏好通过 `ClassicSettings.classicExtras` 的可选8位掩码保存，
默认不存在，零值省略；旧 JSON 备份不需迁移。导入校验拒绝越界及
同时设置两个互斥背景。掩码属于玩家设置，不进入活动快照的实体图。
每个鱼缸的词序列、提示与手动气泡均为临时状态；气泡使用独立
cosmeticRand，最多50个，220 tick 后过期。画面提示独立于模型教学消息。
换屏、打开模态框、宿主设置与切后台会重置未完成指令。
保留现有默认音效，隐藏开关只替换相应出生事件，不修改正常收益或行为。

## 原版依据与适配范围

依据上传参考源码 Board.cpp::KeyChar / DoCheatCode / DrawTankBackground /
Unk06 / SpawnRandomBubble / PlayBirthSound 和各鱼类 Draw 的 gZombieMode 分支。
星空用180个确定性装饰星点而非原版1000个，背景波动为 Web 绘制适配，
白色/星空背景省略水面、底光和阴影，气泡器手动触发为视觉气泡而非原版
内部计时器。普通鱼的 zombie 使用原图集静态帧；不覆盖所有临时猎物、稀有
VT 特效、虚拟鱼缸商店图标。默认出生声音保持现有 Web 行为，不强制
复刻原版默认 flag；实际声音需要合法资源的 SOUND_FART/SOUND_FART2。
不改变存档版本、原版 .dat 不兼容范围、默认游戏规则或正式版本。

主菜单 `give` 复用本地玩家管理的贝壳转移事务，见 `full-collection.zh-CN.md`。
真实商业素材与音频听感仍由维护者实玩确认。

## 测试

先构建双仓库，`node --test tests/classic-extras.test.mjs`。
`python3 -B tools/qa/classic-extras-browser.py --html /path/portable.html --out /new/report`。
浏览器测试使用真实编译宿主、CanvasReferenceRenderer、可信键盘事件与像素读回，
素材及内存存储为合成 fixture，不代表真实商业素材、音频设备或持久化引擎验收。
