# 故事、小传与本地曲库

## 本轮修复

- 故事仍以玩家已解锁的33个故事 ID 为索引。独立正文页每页最多7行，
  保留上一/下一故事导航；正文翻页不解锁或改变收藏，换故事重置正文页。
  本地长单词与中英文段落在给定字体宽度内换行，避免正文被底部按钮覆盖。
- 鱼类小传的兴趣说明不再截断；过长家乡名称移入可分页的说明区，
  每页5行，切换鱼或详情/小传模式时回到第一页。
  内置属性、标签及句型按当前界面语言翻译；玩家导入的家乡、兴趣原文保留。
- 本地谱曲和缺少谱曲时的备用音效共用单歌唱鱼的开始门禁。
  继续读取旧档；本地曲库缺失该文件、或播放游标已超出当前曲目时，
  下一个更新清除该鱼的旧播放状态并保存。不加入新存档版本，
  不声称识别同名且同长度的曲谱替换。Kilgore 曲目不进入普通曲池；
  这是 Web 的明确分组取舍，不声称原版曲池内部选择完全一致。

## 本地内容使用方式

已有提取工具支持合法持有的 WinFish 源码 ZIP 或对应 C++ 文件：

```sh
python3 tools/extract_story_text.py /path/to/WinFish-master.zip story-text.json
python3 tools/extract_fish_bios.py /path/to/WinFish-master.zip fish-bios.json
node tools/check-local-content.mjs story-text.json fish-bios.json
```

选择生成的 JSON，使用现有资源选择页的可选故事和小传导入入口。
无本地正文时仍展示对应语言的33篇内置梗概；
原文本语言不匹配时沿用现有回退策略。用户本地 `fishsongs/*.txt`
曲库仍随游戏资源加载。原版完整文字、歌曲谱及商业图像/音频
不进入候选源码、便携 HTML 或验证包。提取结果仅在本地处理。

## 验收

实际读取用户上传参考源，提取33篇故事（9635字符）、375条家乡及331条兴趣。
`check-local-content.mjs` 使用真正 StoryScreen/VirtualFishScreen，
合成字体与图像遍历全部33篇本地故事（常规宽度33页、大字宽57页）、
375个家乡和331个兴趣索引；还遍历三语99个故事梗概画面。
核对分页文本完整性及宽度，报告只包含计数、哈希和测试范围。
不是原版字体像素验收。

专项覆盖多页正文、长单词及 CJK 折行、保留本地自定义文字、
小传长条目、备用歌唱门禁、缺失曲目与专用曲池。
父候选0/7，新候选7/7；前三项属于新展示/交互契约，
不将缺少新接口本身误称为原版既有运行崩溃。
真实 Chromium 以合成内容和真实鼠标点击验证故事4页、小传4页的
翻页、边界与切换复位。使用实际编译 ClassicGame、WidgetManager、
Canvas 参考渲染器、合成图片/字体和内存存储。
未提供真实商业谱曲和音频设备听感验证。

复验：

```sh
node --test tests/local-content-completeness.test.mjs
python3 -B tools/qa/local-content-browser.py --html /path/to/portable.html --backup /path/to/QA-Virtual-Full.json --out /new/report
```

本轮无新增故事解锁、成长、价格、收益或档案结构规则。
保持 Classic First 的内容自洽目标；密集弹体、全部特殊鱼组合及
商业素材听感仍为后续补充实玩范围。正式 v0.25.43 不变。
