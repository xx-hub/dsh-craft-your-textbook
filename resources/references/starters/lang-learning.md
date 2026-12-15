# 语言学习起点（讲义 · 人读）

这本书是**语言学习类的人读讲义／教材**：材料是教材、词表、语料与听说读写练习，成品一章一个
语法点、一篇读文或一个写作任务——章首先用一个情境或对话开章，先把这一章的词分层（哪些要会写、
哪些认识就行），再把本章的术语与语法点给一个精确界定，词与词的关系摊成词场网络（词汇书才用），
上发音／朗读循环，给范文示范，然后是三档操练与答案讲解，章末用一张对照表和一段小结收口。
它的读者是自己读、自己练的人，所以默认章取**内容骨架**六块，不取「给 AI 导师的上课约定」。
八条底线里 I3、I4、I5／H2 与 H1 各只靠一张卡认领（`scenario-hook`、`cross-ref-trace`、
`teaching-handbook`、`prose-bridge`），这四张是为过底线带进来的；I2 由 `exam-explanation` 与默认章
第二块的 `concept-anchoring/precise-definition` 两张卡共同认领。正文里写清它们在本格的真实位置。

与相邻的认证格（`study-guide/human/cert`）卡表 **Jaccard 低于 spec 的 80% 合并线**，
**不合并**成一只包，理由见「与相邻的认证格不合并」。本格的抽样仍不按书城构成分层：33 本里词汇系
17、读写课 11、「其他」5，而书城是三桶 17／44／95（「其他」占 60.9%）。按书城权重重加权后
`word_field` 与 `definition` 的书率翻面（23.1% ↔ 59.6%）——默认章按这个读数重排，但这条偏置与
那一桶的样本薄处照抄在「窄处：抽样偏词汇系」与 fit 依据里，供人读复审。

## 机器面

```json
{
  "id": "lang-learning",
  "cell": "study-guide/human/lang",
  "name": "语言学习起点",
  "when": "语言学习人读书：材料是教材、词表、语料与听说读写练习；一章以一个词场/语法点、分层词表、操练与小结收口",
  "notFor": [
    "认证／应试四选一题库（判断卡、速判、必背锚不在本包；本格 33 本样本 0 例 PMP 式判断题）",
    "非语言学科（词汇分层、词场、发音循环用不上）",
    "纯语法参考手册（没有单元推进与操练）",
    "按题号组织的大型真题卷（题组清单与难度星级在 exam-paper 格，本格练习是单元内的产出型操练）"
  ],
  "boards": [
    "language-learning/vocabulary-dimension",
    "concept-anchoring/precise-definition",
    "language-learning/word-field",
    "language-learning/pronunciation-loop",
    "assessment/worked-example",
    "assessment/practice-gradient",
    "assessment/exam-explanation",
    "concept-anchoring/misconception",
    "structure/cross-ref-trace",
    "structure/knowledge-table",
    "structure/chapter-summary",
    "structure/conversation-seeds",
    "narrative/next-chapter-hook",
    "structure/scope-boundary",
    "narrative/scenario-hook",
    "structure/teaching-handbook",
    "narrative/prose-bridge"
  ],
  "defaultChapter": [
    "language-learning/vocabulary-dimension",
    "concept-anchoring/precise-definition",
    "assessment/practice-gradient",
    "structure/knowledge-table",
    "structure/chapter-summary",
    "structure/conversation-seeds"
  ],
  "rejectedGroups": {
    "assessment/judgment-card": "语言训练不靠「四个都对选首选」；33 本样本 0 例 PMP 式判断题。",
    "assessment/quick-judgment": "不设限时速判；语言书的练习是产出型（写、译、读、说），不是四选一。",
    "assessment/deterministic-anchor": "硬记锚清单会与词汇分层、词场重复；词表归 vocabulary-dimension。",
    "assessment/application-problem": "长情境多步推理是认证／职业教育装置；语言的应用任务是写作与翻译，由 worked-example 示范。",
    "assessment/exam-stuck-point": "错题岔路要先有成套题目；本格练习以产出与跟读为主。",
    "assessment/item-index": "题组清单面向按题号组织的大型题库；本格没有题号索引结构。",
    "assessment/transfer-variant": "题后变式追问是真题格装置；本格练习是三档产出题（认读／改写／产出），迁移层已由 practice-gradient 的 transfer 档承担，不单题挂变式。",
    "assessment/figure-transcription": "图题文字化是真题还原题面的装置；语言书没有依赖原图的题，并列对象（词形变化、病文／好文对照）由 knowledge-table 承担。",
    "concept-anchoring/fact-vs-judgment": "无判断类断言，事实／判断分离没有对象。",
    "concept-anchoring/depth-elaboration": "深度铺陈是概念书装置；语言书要练，不要讲深。",
    "concept-anchoring/predict-first": "先答后讲与 pronunciation-loop 的「先读再纠」重叠，不重复收；样本里 30.3% 有激活旧知的问句，书城权重下 21.8%，低于 30% 线。",
    "concept-anchoring/socratic-questioning": "提问路线图与 teaching-handbook 的三档题＋提示分级重叠；人读路线只留一处。",
    "narrative/character-protagonist": "语言教材不承担第二人称主角与情感线。",
    "narrative/scene-beats": "不按小说节拍推进，按词场／语法点推进。",
    "narrative/pov-consistency": "没有叙事视点需要守。",
    "narrative/chapter-three-events": "「损失—说错—被逼结论」属于叙事章，语言单元不需要。",
    "narrative/running-case": "贯穿案例要主线人物／项目；语言单元按词场与单元推进。",
    "structure/appendix-compilation": "附录汇编依赖硬记锚与速判脚本；本格不用。",
    "structure/capstone-chapter": "收网章是整书决定；语言书常以复习单元收尾，不用单章。",
    "structure/chapter-frontmatter": "human 路线默认不带章级 frontmatter（卡自己也这么写）。",
    "structure/chapter-lead": "本格 30.3% 的命中多是行文里的「这一章要……」，不是卡要求的「接哪章＋收多少题＋难度分布」；章首情境由 scenario-hook 开章，导语若需要由写作规范按书现写，不单设卡。",
    "structure/foundation-chapter": "语言书没有「判断根供给」的地基章；起点由第 1 单元承担。",
    "structure/multi-source-arbitration": "样本单源（一本教材／一个考纲）；多源冲突不成立。",
    "structure/recurring-leitmotif": "主题低音线属于叙事书；语言单元不设。",
    "structure/section-grammar": "板块表由写作规范按本书现写；包给卡，不给通用板块顺序。",
    "structure/source-ledger": "章末出处表装置 0%（0/33）；语言书不出处表。",
    "structure/teaching-contract": "上课约定是蓝本路线写给 AI 导师的元指令；本格是 human 路线，正文出现它就是元指令（违 H1）；读者需要的「这一节怎么用」由章首情境与章末教学区承担。"
  },
  "covers": ["H1", "H2", "I1", "I2", "I3", "I4", "I5", "I6"],
  "reviewedAgainst": "c7879b4161fa4280"
}
```

`reviewedAgainst` 记的是**落盘那一刻的卡池指纹**：`starterCardPoolHash()` 按卡 id 与正文 hash 排序折成
16 位（与 `chapterFormVersionOf` 同一折法）。本包的 `boards` 与 `rejectedGroups` 是那一刻的取舍；
卡池一变，包即 `stale`，复审后重算。

## 为什么是这些卡

卡表按**读一章的动作顺序**选，不按「知识点类型」选；书率与章率来自 33 本 / 99 章的装置统计
（分母与逐装置读数见 `fit-study-guide-human-lang.md`）。默认章两块之间的去留还多看一眼**书城权重**：
本格样本 33 本（词汇系 17／读写课 11／其他 5）不等于书城 156 本的构成（17／44／95），
按书城权重（17:44:95）重加权后 `word_field` 书率 54.5%→**23.1%**、`definition` 36.4%→**59.6%**
（一期两分口径 17:139 重算为 16.5%／66.8%，方向一致）——所以默认章第二块从词场矩阵换成术语定义，
`word-field` 仍留在 `boards` 供词汇书用。读数出处与重算命令见 fit §六.3、§七。

| 动作 | 卡 | 底线 | 读数（书率／章率） |
| --- | --- | --- | --- |
| 这一章哪些词要会写、哪些认识就行 | `language-learning/vocabulary-dimension` | I1 | 词汇分层 39.4%（词频补证，13/33） |
| 先把本章的术语与语法点界定清楚 | `concept-anchoring/precise-definition` | I2 | 术语定义 36.4%／16.2%；书城权重 **59.6%**（默认章第二块） |
| 把词与词的关系摊成网络 | `language-learning/word-field` | — | 词场/词族 54.5%／53.5%；书城权重 23.1%（词汇书用，不进默认章） |
| 开口：音标、跟读、朗读 | `language-learning/pronunciation-loop` | — | 发音/朗读 45.5%／40.4% |
| 给一篇范文，示范「怎么写出来」 | `assessment/worked-example` | I1 | 例题/示范 36.4%／22.2%；体式铁律要求每节一块例题演练 |
| 三档操练：认读、改写、产出 | `assessment/practice-gradient` | I6 | 练习 93.9%／68.7% |
| 答案要讲「为什么这样改」 | `assessment/exam-explanation` | I2 | 答案 72.7%／46.5% |
| 预拦中式表达与语法迁移 | `concept-anchoring/misconception` | I1 | 常见误区 75.8%／47.5% |
| 回指前面的单元与语法点 | `structure/cross-ref-trace` | I4 | 跨章引用 72.7%／50.5% |
| 词形变化表、病文／好文对照 | `structure/knowledge-table` | —（补卡） | 知识结构表 84.8%／72.7% |
| 合上书要带走什么 | `structure/chapter-summary` | —（补卡） | 本章小结 78.8%／54.5% |
| 留 2–4 颗讨论／改写话头 | `structure/conversation-seeds` | — | 对话/讨论题 75.8%／58.6% |
| 下一单元的词场与难点钩子 | `narrative/next-chapter-hook` | — | 下章预告 69.7%／38.4% |
| 全书范围与「本书不替代什么」 | `structure/scope-boundary` | — | 范围声明 54.5%／21.2% |
| 章首先给一个情境或对话 | `narrative/scenario-hook` | I1＋I3 | 案例/情境 42.4%／19.2% |
| 章末收口区（小结→易错→自测） | `structure/teaching-handbook` | I5＋I6＋H2 | 体式铁律要求：样本里小结与易错分散出现，合成一区 |
| 章际承接段（上一章收、下一章起） | `narrative/prose-bridge` | H1 | 人读路线靠它接气 |

`covers` 从 `boards ∪ defaultChapter` 的 `satisfies` 并集现算 = `H1+H2+I1+I2+I3+I4+I5+I6`，八条全有、
一条不多。I1 有四张卡认领、I6 有两张，I2 由 `exam-explanation` 与 `precise-definition` 共同认领；
**四处是单卡**：I3 只 `scenario-hook`、I4 只 `cross-ref-trace`、I5 与 H2 只 `teaching-handbook`、
H1 只 `prose-bridge`。这几张是过底线的结果，不是贴合主张——`teaching-handbook`
在 study-guide 体式里同时是铁律要求的章末教学区（体式基线 L1），`prose-bridge` 是人读路线的承接段，
`scenario-hook` 是章首情境的最低合法形态。

**例题演练在 `boards`，不在 `rejectedGroups`**：样本里成块的例题／示范 36.4%（12/33），且 study-guide
体式铁律要求「每节一块例题演练」。它不进 `defaultChapter` 六块，是因为默认章只取内容骨架；
把它写成「不收」会让同一张卡既选又拒。同理，章末教学区（`teaching-handbook`）作为体式基线留在
`boards`，样本装置表没单列它，但它是体式铁律。

## 不收什么

- **认证格的三件套**：判断卡、速判、必背锚——33 本样本 0 例四选一题；语言练习是产出型。
  这三张属于认证与真题格。
- **真题格的题组清单与难度星级**：本格 `item-index`／`transfer-variant`／`figure-transcription`
  都是按题号组织的题库装置，落到 `exam-paper` 两格。
- **多源裁决**：样本单源（一本教材／一个考纲／一本词书）。
- **深度铺陈**：语言书要练不要讲深；`depth-elaboration` 不进。
- **章首题量导语与上课约定**：前者是真题格导航装置、后者是蓝本路线元指令，`human` 路线都不用。
  `chapter-lead` 的 30.3% 命中多是行文里的「这一章要……」，不是卡要求的题量导语。

## 章形默认（6 块，实测）

| 卡 | 块字符数 | 上限 |
| --- | --- | --- |
| `language-learning/vocabulary-dimension` | 249 | 300 |
| `concept-anchoring/precise-definition` | 176 | 300 |
| `assessment/practice-gradient` | 228 | 300 |
| `structure/knowledge-table` | 204 | 300 |
| `structure/chapter-summary` | 206 | 300 |
| `structure/conversation-seeds` | 140 | 300 |

顺序：词表分层 → 术语定义 → 三档操练 → 对照表 → 小结 → 对话种子。字符数由
`chapterFormBlockOfEntry()` 现算（内容缝判据读的也是这一个函数）。

`boards` 里另外十一张按章出现、不进默认六块：`word-field` 只给词汇书；`pronunciation-loop` 只在
听说／朗读单元成块；`worked-example` 是体式铁律的每节一块，写作期按节补；`exam-explanation` 是
练习的配套；`misconception` 先拦误区、再上操练；`cross-ref-trace` 只在需要回指的章；
`next-chapter-hook`、`scope-boundary` 是章末／全书级可选块；`scenario-hook` 给需要情境开章的书；
`teaching-handbook` 是体式铁律的章末教学区；`prose-bridge` 只给需要跨章承接的书。

## 包外卡的组理由怎么读

`rejectedGroups` 逐条覆盖包外全部卡（一张一条，无通配）。三类锚点：

1. **真题格装置**（判断卡、速判、必背锚、题组清单、疑难点、触类旁通、图题转写、章首题量导语）：
   本格练习是单元内的产出型操练，这些装置的落点在 `exam-paper` 两格。
2. **蓝本与整书架构装置**（上课约定、章级 frontmatter、地基章、收网章、附录汇编、多源裁决、
   主题低音线、板块表、出处表）：语言单元按词场与单元推进，整书级决定不塞进起始包。
3. **叙事与概念深挖装置**（主角、场景拍、视角、三件事、贯穿案例、深度铺陈、事实／判断分离、
   先答后讲、提问路线图）：与「语言训练」的目标正交，或与 `teaching-handbook` 的章末教学区重叠。

四条**单独说明**的理由（卡池在调研之后新进了这四张）：

- `structure/chapter-lead`：本格 30.3% 的命中多是行文里的「这一章要……」，不是题量导语；章首由 `scenario-hook` 承担。
- `structure/teaching-contract`：蓝本路线的元指令，`human` 路线出现即违 H1。
- `assessment/transfer-variant`：迁移层已由 `practice-gradient` 的第三档承担。
- `assessment/figure-transcription`：语言书不依赖原图出题，并列对象归 `knowledge-table`。

## 窄处：抽样偏词汇系，且「其他」桶只有 5 本样本

本格 33 本里 17 本是同一批词汇系（`kaoyan-vocab-revolution-*` 10 本 ＋ `peanut-zhongkao-*` 7 本），
而书城里这一系只有 17/156＝10.9%；读写课 11 本对书城 44 本；「其他」5 本对书城 95 本。
按书城三桶权重（17:44:95）重加权后，`word_field` 54.5%→**23.1%**、`definition` 36.4%→**59.6%**，
**方向相反**；`worked_example` 36.4%→25.0% 掉到 30% 线下、`pronunciation` 45.5%→44.2% 仍在线上。
换成一期两分口径（17:139）重算得到 16.5%／66.8%，方向不变。⇒ 默认章把词场换成定义是**书给的**，
不是抽样构成给的；`word_field` 仍留在卡表里（词汇书要用），只退出默认章。

⚠️ **显式窄处**：书城「其他」桶占 **60.9%（95/156）**，本格只有 **5 本**样本（5/95）——这一桶的书率
由 5 本书估，桶内同质性没有证据；读写课 44 本里也只抽了 11 本（一期把 `wenyan-steps-1-zh` 记在
「其他」，本票按 44 本的同一匹配口径（含「文言」）改归读写课）。上面的重加权**只是换权重，
不是分层抽样**：它回答「若按书城构成抽样，今天这些读数会是多少」，⛔ 不回答「33 本就是 156 本的代表」，
`definition` 的 59.6% 里也有 95/156 的权重压在一个只有 5 本样本的桶上。下一轮要在「其他」桶里补样本。

## 与相邻的认证格不合并

`study-guide/human/cert` 与本格的卡表 Jaccard 低于 spec 的 80% 合并线。
两格交叠的那批是书城的「章法底座」（各格书率 44%–100%）；两格真正的差别在独有卡：认证格是
`application-problem`，语言格是 `vocabulary-dimension`／`word-field`／`pronunciation-loop`／
`worked-example`（`precise-definition` 本票起两格都有）。合并会把「长情境应用题」和「发音循环」
塞进同一只包，所以**不合并**，两只包各自落盘。

## 不证明什么

- ⛔ 不证明 `boards` 里这几张「选得对」：机器只判覆盖、预算、组理由闭包与卡池 hash；为什么是这几张的
  抽样与频率在 `fit-study-guide-human-lang.md`，判它的是人读。
- ⛔ 不证明 33 本样本代表 156 本：词汇系 17 本对书城 10.9%、「其他」5 本对书城 60.9%；
  重加权会让 `word_field` 与 `definition` 的书率翻面（见上节「窄处」），但那仍是加权不是分层。
- ⛔ 不证明 30% 线在子型之间稳：`worked_example` 与 `pronunciation` 的重加权读数一在线上、一掉线下；
  `activate_prior` 样本内 30.3%、书城权重下 21.8%。
- ⛔ 不证明 `defaultChapter` 六块对听说课、阅读课、文言课都合适：这几类书的章形差异比认证格更大。
- ⛔ 不证明两张补卡（`chapter-summary`、`knowledge-table`）写得好：卡的形态与陷阱是设计判断，
  进池时已过五条卡判据，人读仍是最后一道。
- ⛔ 不证明 27 条组理由的**分组**最优：理由写得准不准是人读面，机器只判包外卡一张不漏。
