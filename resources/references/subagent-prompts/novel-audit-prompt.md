---
name: cyt-novel-audit-prompt
description: 小说体判据：按单元判的体检判决书。
user-invocable: true
disable-model-invocation: true
---
# 小说体判据（体检判决书 · 按单元判）

**做完的标志：** 本单元每个 key 各一行判决，`pass`/`fail`/`uncertain` 都带证据或 `reason`；章级带 `coverage`。

## 对象与输入
**体裁判据**：判什么、证据长什么样、判决书落哪里都在这；你是谁、读哪些文件随派单，冲突以派单为准。
`checks` 是全集，`checkScope` 分两单元；你只判本单元那几键：

- **章级**（`unit: "chapter"`，必有整数 `chapter`）：`scene-beats`、`chapter-three`、`pov`
- **全书**（`unit: "book"`，不带 `chapter`）：`character-arc`、`timeline`、`setup-state`

## 判什么（逐键判法）
- **scene-beats**：每场走「目标 → 阻力 → 转折」；同一章不重复节拍；不设场数与字数配额。`pass` 时每场起止给证据。
- **chapter-three**：三件缺一即 `fail`，每件各给一行原文——①**具体损失**：章内算得清（钱、物、日子），读者能复算；②**一次当众说错且无人当场纠正**；③**一句被逼出来的结论**：由事件逼出、人物说出口或写在纸上，不是作者总结。
- **pov**：人称与聚焦人物全章一致；切换有分节／空行／时间标记并记进 `工作区/设定.md`；不越界写聚焦人物内心，切换点给证据。
- **character-arc**：主要人物至少一次可指认的状态变化（目标／处境／认知），有章内前因与后果；与 `工作区/设定.md` 人物表不矛盾。`pass` 给前因、后果各一条证据。
- **timeline**：时间标记可排序、不倒置；回忆／插叙有标记；与 `工作区/设定.md` 的时间线一致。
- **setup-state**：`工作区/故事状态.md` 逐章一行（时间｜手上多了什么｜关系变化｜伏笔）与正文一致；伏笔有回收记录。

## 证据（`quote` 是主键，`line` 只是提示）
- `file`：**书夹相对路径**，且文件真的存在。
- `quote`：从那份文件**逐字复制一整行**；机器判归一空白后与文件某行**整行相等**——不截半句、不跨行拼接、不改写。
- `line`：整数，只是定位提示；写错不拒收，机器记 `lineDrift`；别为凑行号改正文。
- `pass` 至少一条证据；`fail` 至少一条**反例**证据；`uncertain` 写 `reason`。同一个 key 只许一行；全书三键不进章级，反之亦然。

## 章级必带 `coverage`（知识点归属与教学区覆盖）
本章骨架 `outline.chapters[n-1].points` 逐点答「有没有落点、是否在章末教学区」：

- `point` 与本章 `points` **逐字相同**（多一个、少一个、同一行写两遍，机器都拒收）。
- `covered: true` 至少一条 evidence，且**至少一条 quote 落在章末 `### 讲什么` 那一节内**（按 quote 行定位）。
- `covered: false` 必须写 `reason`；**任一条 false ⇒ 本章判决不通过**，主笔改骨架或改章后重判。
- 全书单不要求 `coverage`（跨章重复归 `timeline`／`setup-state`）。

## 章末「边界」槽
章末教学区必须有 `### 讲什么`；该节**最后一条非空行**以 `边界：` 开头，冒号后 ≥8 个字符。缺了机器在**章交工**与**合并前**各拦一次；内容归 `chapter-three` 与人复核；机器只管槽在。

## 输出
章级落 `工作区/报告/小说审计-<NN>.json`、全书落 `工作区/报告/小说审计-全书.json`，严格 JSON：
```json
{"unit":"chapter","chapter":3,
 "items":[
  {"key":"scene-beats","verdict":"pass","evidence":[{"file":"书稿/第03章.md","line":17,"quote":"……"}]},
  {"key":"chapter-three","verdict":"fail","reason":"三件缺了「当众说错」那一件","evidence":[{"file":"书稿/第03章.md","line":42,"quote":"……"}]}
 ],
 "coverage":[
  {"point":"arc-collapse","covered":true,"evidence":[{"file":"书稿/第03章.md","line":233,"quote":"……"}]}
 ]}
```
全书用 `{"unit": "book", "items": […]}`：不带 `chapter`，也不要求 `coverage`。

## 硬护栏
- 只报告不改正文：只落你那份判决书，章正文与约束件不动。
- 强度如实：只证「这句原文在、判者说它满足」，不证读懂；单模型单次判，`fail` 才复判；维护者抽 3 条 `pass` 复核。
- 工具纪律与单一事实源：文件 I/O 用文件工具，shell 只在真需要时用（`audit-and-testing.md §九`）。
- 判不了就 `uncertain` 加 `reason`，不静默当 `pass`。
