# 特殊鱼、宠物组合与满容量经营

## 本轮范围

- 虚拟 Zorf 的免费喷吐不再受玩家手动食物额度拦截，仍受全局32个食物的安全上限。原有65次检查间隔、10次喷吐姿态、Brinkley 每四次检查的额外投喂、Presto 独立槽位均保留。
- 喷吐保留现有生成点、出生声音、Web 饥饿/成长规则，按朝向以每更新±3像素初速度横移并衰减0.93，触边或速度很小时停止。可选 `VirtualFood.spitVX` 保存运动状态，校验有限数值[-3,3]，仅允许非飞行收取、非消散的 pellet。旧 JSON 无需迁移。
- 普通 Adventure Nimbus 忽略已收取的 Nostradamus 掉落物；虚拟鱼缸原有星星、炸弹、珍珠保护及弹起不自动付款行为保留。
- 僵尸彩蛋使用隐形属性现有 alpha，不再使隐形鱼完全不透明；零 alpha 时不绘制尸体帧。没有移植原生背景折射。
- 点击可见歌唱鱼停止当前歌曲并保存清除后的播放游标，不额外投放食物。仍优先处理贝壳、宠物和战斗点击，隐藏库存无点击目标。

依据上传参考 C++ FishTypePet.cpp 567–614、1378–1418，
Board.cpp DropFood/CheckMouseDown 及 GameObject.cpp 隐形绘制路径。
参考原版体验，不强制逐帧运动或音效采样一致。

## 可重复验收

先构建两个仓库：

```sh
node --test tests/special-fish-pet-combos.test.mjs
node tools/check-full-virtual-tank.mjs /path/to/QA-Virtual-30-Day.json > full.json
node tools/check-virtual-continuity.mjs /path/to/QA-Collection-Gold.json > regression.json
python3 -B tools/qa/full-virtual-tank-browser.py --html /path/to/portable.html --backup /path/to/QA-Virtual-Full.json --out /new/report
```

专项以明确的合成场景复现目标交互。父候选2/7、新候选7/7。

满容量长程从上一轮真实生成的9鱼、25315贝壳存档开始，
17个模拟本地自然日，购买合法现货、正常投喂/收取/换宠/战斗，
不直接修改余额、成长、商店或生成怪物。连续与恢复两条轨迹各82000次更新，
第12至16日每日日内8000次满容量更新，共40000次。
7次满容量拒绝包括隐藏库存及出售后补购场景；74次备份恢复中，
53次含移动喷吐食物，5次含战斗。永久库存保持20，7宠物槽位，
新战斗胜利12次，无逃脱；原有鱼和收藏保留。
余额25315+8304收益-32100购买+10050出售=11569。
压力轨迹实际最大食物23、贝壳5、飞行弹体0；没有声称完成
满容量密集弹体或全部鱼种、宠物、随机种子验收。

原30天经营脚本也在新候选重跑：195000次更新、122次恢复、
9鱼、1永久后代、4胜、容量20，经营收益15996，最终25797。
新的免费投喂轨迹改变经营结果，未要求与父候选金额相同。

Chromium 加载实际20鱼档案，重新进入、备份续跑、观赏隔离、
歌唱鱼点击、隐形僵尸绘制5项通过；后二项为隔离控制场景，
使用真实 WidgetManager、CanvasReferenceRenderer 和真实鼠标事件，
合成图片/字体、内存存储。绘制命令 alpha 对照0/102/255，
不等同于真实商业资源下的原生折射或听感验收。
不新增每次 CI 的长程强制负担，不更改正式版本。
