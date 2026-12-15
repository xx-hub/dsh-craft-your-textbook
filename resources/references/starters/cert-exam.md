# 认证应试起点（讲义 · 人读）

这本书是**认证／应试类的人读讲义**：材料是考纲、教材、题库与开放题练习，成品一章一个主题——
章首给一个具体情境，先把术语定义立住，再上「回忆→应用→开放」三档练习，章末用小结收口。
它的读者是自己读、自己练的人，所以默认章取**内容骨架**六块，不取「给 AI 导师的上课约定」；
八条底线里只有三处靠单卡认领（`scenario-hook` 的 I3、`teaching-handbook` 的 I5 与 H2、`prose-bridge` 的 H1），
这三张是为通过检查带进来的，正文里写清它们在本格的真实位置。

**与 spec 故事 4／4b 的分工**（本包最重要的一条裁量）：故事 4 于 2026-12-03 拆成 4／4b——判断卡、速判、
必背锚归真题格（`exam-paper/blueprint/cert`、`exam-paper/human/cert`），讲义格默认带情境、定义、三档练习
与小结、**不**带四选一判断卡。本格 18 本样本里 **0 例**「情境＋四选项＋首选＋why-not」，这三张因此不进
本包；数据与裁决见「不收什么：判断卡／速判／必背锚归真题格」。与相邻的语言格（`study-guide/human/lang`）
卡表 **Jaccard 低于 spec 的 80% 合并线**，**不合并**成一只包。

## 机器面

```json
{
  "id": "cert-exam",
  "cell": "study-guide/human/cert",
  "name": "认证应试起点",
  "when": "认证／应试类人读书：材料是考纲、教材、题库与开放题练习；一章以情境、定义、三档练习、小结收口",
  "notFor": [
    "PMP 式四选一「首选/速判」题库——本包不收判断卡、速判与必背锚（这三张归真题格；18 本样本 0 例「情境＋四选项＋首选＋why-not」，3 本只讲题型规则）",
    "语言零起点书（要词汇分层与发音循环）",
    "纯叙事入门书（要主角与章内场景节拍）",
    "按题号组织的真题分类汇编（题组清单、难度星级与逐题解析在 exam-paper 格，本格练习是章末开放题）"
  ],
  "boards": [
    "narrative/scenario-hook",
    "concept-anchoring/precise-definition",
    "concept-anchoring/misconception",
    "assessment/application-problem",
    "assessment/practice-gradient",
    "assessment/exam-explanation",
    "structure/cross-ref-trace",
    "structure/chapter-summary",
    "structure/knowledge-table",
    "structure/conversation-seeds",
    "narrative/next-chapter-hook",
    "structure/scope-boundary",
    "structure/teaching-handbook",
    "narrative/prose-bridge"
  ],
  "defaultChapter": [
    "narrative/scenario-hook",
    "concept-anchoring/precise-definition",
    "assessment/practice-gradient",
    "assessment/application-problem",
    "structure/chapter-summary",
    "structure/cross-ref-trace"
  ],
  "rejectedGroups": {
    "language-learning/*": "本格没有语言学习目标：不做词汇分层、词场与发音循环（18 本样本 word_field／pronunciation／bilingual 均 0/18）。",
    "assessment/judgment-card": "本格 18 本样本 0 例「情境＋四选项＋首选＋why-not」；3 本（公考言语、经济师两卷）只讲题型规则与作答策略，四选一判断题的形态属真题格。",
    "assessment/quick-judgment": "样本里没有限时速判题（「速判」字样 2 处都是「快速判断」的子串）；练习是 Concept Check→Application Problems→Think Deeper 的开放题，不设限时短情境。",
    "assessment/deterministic-anchor": "样本里没有独立的硬记锚清单（「首选」0 次、「速判」2 次且都是「快速判断」子串、「硬记」1 次、「必背」2 次，合计 4/18 本，且全是行文用词）；要背的确定知识由 precise-definition 的定义块承担。",
    "assessment/worked-example": "本格样本里成块的例题演练只 22.2%（4/18），低于补卡门槛；study-guide 体式的铁律要求「每节一块例题演练」，那是体式基线（L1）的事，写作期按体式补，不靠包把它列进卡表。",
    "assessment/exam-stuck-point": "疑难点要先有成规模的错题样本；本格只有 1 本（SAT）有独立的 wrong paths 块，其余易错点是放宽的「常见误区」一句话。",
    "assessment/item-index": "题组清单面向按题号组织的真题书；本格练习是章末开放题，没有题号索引与难度星级可列。",
    "assessment/transfer-variant": "「触类旁通」在真题格里是题后的一条迁移追问（真题格 90% 的书都有）；本格练习是章末三档开放题，迁移层已由 practice-gradient 的 Application Problems 承担，不再单题挂变式。",
    "assessment/figure-transcription": "图题文字化是真题格还原题面的装置；本格是讲义，并列对象的对照由 knowledge-table 承担，正文里的图按写作规范文字化，不设题面转写。",
    "concept-anchoring/depth-elaboration": "深度铺陈是概念书的装置；本格目标是应试与技能，深度让给正文与定义块，不做单章长篇。",
    "concept-anchoring/fact-vs-judgment": "判断卡不在本格，事实清单与判断清单的分离失去对象。",
    "concept-anchoring/predict-first": "先答后讲是个人化学习动作；本格的回忆层由 practice-gradient 的 Concept Check 承担，不另设预答环节。",
    "concept-anchoring/socratic-questioning": "提问路线图与 teaching-handbook 的「三档题与提示分级」重叠；人读路线只留章末教学区一处。",
    "narrative/chapter-three-events": "「具体损失—当众说错—被逼结论」三件事属于叙事章，认证章不按这三拍推进。",
    "narrative/character-protagonist": "认证／备考书不承担第二人称主角与情感线；读者要的是考点与练习。",
    "narrative/pov-consistency": "没有叙事视点需要守；正文是讲解。",
    "narrative/running-case": "贯穿案例要一整本书的主线人物／项目；样本里只个别书有，不设为默认。",
    "narrative/scene-beats": "不按小说节拍推进，按考点与解题链推进。",
    "structure/appendix-compilation": "附录汇编依赖硬记锚与速判脚本；本格两者都没有。",
    "structure/capstone-chapter": "收网章是整书级决定，样本里少数书才有总结章；包不给默认。",
    "structure/chapter-frontmatter": "human 路线默认不带章级 frontmatter（卡自己也这么写）。",
    "structure/chapter-lead": "章首题量导语是真题格的导航装置（接哪章、收多少题、难度分布）；本格章首由情境钩子与定义承担，没有题量表可对账。",
    "structure/foundation-chapter": "地基章是整书架构选择；样本按考点平铺，没有单独承判断根的一章。",
    "structure/multi-source-arbitration": "样本单源（一本教材／一份考纲）；三源冲突是 PMP 类现场，本格不成立。",
    "structure/recurring-leitmotif": "主题低音线属于叙事书；认证书没有贯穿主题。",
    "structure/section-grammar": "板块表由写作规范按本书现写；包给卡，不给通用板块顺序。",
    "structure/source-ledger": "章末出处表装置只 5.6%；本格出处写在正文与延伸阅读里，未成独立表。",
    "structure/teaching-contract": "上课约定是蓝本路线写给 AI 导师的元指令，人读正文出现它就是元指令（违 H1）；读者需要的「这一章怎么用」由章首情境与章末教学区承担。"
  },
  "covers": ["H1", "H2", "I1", "I2", "I3", "I4", "I5", "I6"],
  "reviewedAgainst": "c7879b4161fa4280"
}
```

`reviewedAgainst` 是落盘时按 `starterCardPoolHash()` 现算的卡池 hash（口径＝卡 id ＋ 正文 hash 按 id
排序、`\0` 分隔、sha256 前 16 位，复用 `chapterFormVersionOf`）。本包按落盘当天的卡池选定；
卡池再变，这只包就标 stale，需人工复审。

## 为什么是这些卡

卡表按**读一章的动作顺序**选，不按「知识点类型」选；书率与章率来自 18 本 / 54 章的装置统计
（分母见 `fit-study-guide-human-cert.md`）：

| 动作 | 卡 | 底线 | 读数（书率／章率） |
| --- | --- | --- | --- |
| 章首先给一个具体情境 | `narrative/scenario-hook` | I1＋I3 | 案例/情境 61.1%／27.8% |
| 把术语与分界立住 | `concept-anchoring/precise-definition` | I2 | 定义 88.9%／51.9% |
| 预先拦下最常读岔的一步 | `concept-anchoring/misconception` | I1 | 常见误区 94.4%／57.4% |
| 章末练习分三档 | `assessment/practice-gradient` | I6 | 练习 94.4%／63.0% |
| 给一道长情境、多步的应用题 | `assessment/application-problem` | I6 | 66.7% 的书逐字用 Application Problems 块名 |
| 答案与分步解析 | `assessment/exam-explanation` | I2 | 答案 94.4%／64.8%、分步解析 38.9%／14.8% |
| 章内回指别章要可查 | `structure/cross-ref-trace` | I4 | 跨章引用 100.0%／77.8% |
| 合上书要带走什么 | `structure/chapter-summary` | —（补卡） | 本章小结 88.9%／63.0% |
| 并列对象横向比 | `structure/knowledge-table` | —（补卡） | 知识结构表 66.7%／37.0% |
| 留 2–4 颗讨论话头 | `structure/conversation-seeds` | — | 对话/讨论题 94.4%／63.0% |
| 章末给下一章一个由头 | `narrative/next-chapter-hook` | — | 下章预告 77.8%／42.6% |
| 全书范围说一次 | `structure/scope-boundary` | — | 范围声明 55.6%／25.9% |
| 章末教学区（小结→易错→自测） | `structure/teaching-handbook` | I5＋I6＋H2 | 体式铁律要求，样本按「小结＋易错」分散出现 |
| 章与章之间的承接段 | `narrative/prose-bridge` | H1 | 人读路线的段落承接 |

`covers` 从 `boards ∪ defaultChapter` 的 `satisfies` 并集现算 = `H1+H2+I1+I2+I3+I4+I5+I6`，八条全有、
一条不多。I1／I2／I4／I6 都有两张以上卡认领；**三处是单卡**：I3 只 `scenario-hook`（只取它「具体数字与
约束」那一半，不写人物）、I5 与 H2 只 `teaching-handbook`、H1 只 `prose-bridge`。这三张是通过检查的结果，
不是贴合主张——`teaching-handbook` 在 study-guide 体式里同时是铁律要求的章末教学区（体式基线 L1），
`prose-bridge` 是人读路线的承接段，`scenario-hook` 是章首情境的最低合法形态。

## 不收什么：判断卡／速判／必背锚归真题格

spec 故事 4 的原文把「认证应试」当成一整格，承诺这一格默认带判断卡、速判、必背锚。2026-12-03 拆成
4／4b 之后，本格只对 4b 负责：讲义格默认带情境、定义、三档练习与小结，不带四选一判断卡。本格数据
也正指向这一条：

1. **0 例四选一判断题块**：18 本里没有一本出现「情境＋四选项＋首选＋why-not」的块。提到四选一的
   3 本都在讲题型规则——公考言语的题型介绍、经济师两卷的单选／多选说明与作答策略——不是在教
   「四个选项都对时怎么选首选」。
2. **关键词是行文用词**：`首选`／`速判`／`硬记`／`必背` 合计 4/18 本＝22.2%，其中 `首选` 0 次、
   `速判` 2 次都是「快速判断」的子串、`硬记` 1 次、`必背` 2 次且一条是被本书否定的话术
   （「一张必背成语清单」）。这些词出现在句子中，不是装置。
3. **练习的形态不同**：本格练习是 `Concept Check → Application Problems → Think Deeper` 的三档开放题，
   不是限时四选一；66.7% 的书逐字用 `Application Problems` 这个块名。

因此 `assessment/judgment-card`、`assessment/quick-judgment`、`assessment/deterministic-anchor` **不进本包**，
在 `rejectedGroups` 里各有一条单独理由。判断卡的形态属于真题格：`exam-paper/blueprint/cert` 与
`exam-paper/human/cert`（`exam-paper-cert`）的题库里才有「多个都对的选项里选首选」的题。

**裁决记录**：2026-12-03，维护者按二期 spec（`starter-packs-2`）拍板拆成 4／4b——判断卡／速判／必背锚
归真题格，讲义格默认不带。依据是本格 fit 读数：`fit-study-guide-human-cert.md` §六 第 6 条（18 本／54 章，
0 例「情境＋四选项＋首选＋why-not」；`首选/速判/硬记/必背` 字样 4/18 全是行文用词）与同文件 §二／§三
的装置频率表。本包按此处置，卡表不变（三组仍拒）；⛔ 原句不是一直这么写的，改动日期即上面这一行。

## 章形默认（6 块，实测）

| 卡 | 块字符数 | 上限 |
| --- | --- | --- |
| `narrative/scenario-hook` | 295 | 300 |
| `concept-anchoring/precise-definition` | 176 | 300 |
| `assessment/practice-gradient` | 228 | 300 |
| `assessment/application-problem` | 142 | 300 |
| `structure/chapter-summary` | 206 | 300 |
| `structure/cross-ref-trace` | 189 | 300 |

顺序：情境 → 定义 → 三档练习 → 长情境应用题 → 小结 → 跨章回指。字符数由
`chapterFormBlockOfEntry()` 现算（内容缝判据读的也是这一个函数）。

`boards` 里另外八张按章出现、不进默认六块：`misconception` 与 `exam-explanation` 是练习的配套
（先拦误区、再摊答案）；`knowledge-table` 只在有并列对象的章；`conversation-seeds`、
`next-chapter-hook`、`scope-boundary` 是章末／全书级的可选块；`teaching-handbook` 是体式铁律的章末
教学区，默认不进内容骨架；`prose-bridge` 只给需要跨章承接的书。

## 包外卡的组理由怎么读

`rejectedGroups` 逐条覆盖包外全部卡：`language-learning/*` 一条盖掉语言学习那几张，其余每一条各盖一张。
三类锚点：

1. **叙事装置**（人物、贯穿案例、场景拍、视角、三件事、章末悬念）：认证书不按小说节拍推进；
   其中 `next-chapter-hook` 已被选中，所以「章末悬念」这一类只剩纯叙事卡被拒。
2. **真题格装置**（题组清单、难度星级、疑难点、触类旁通、图题转写、上课约定、章首题量导语）：
   本格练习是章末开放题，这些装置的落点在 `exam-paper` 两格。
3. **语言与概念深挖装置**（词汇分层、词场、发音、深度铺陈、事实/判断分离、先答后讲）：
   样本里 0–22% 且与「应试与技能」的目标正交。

`assessment/worked-example` 单独说明：本格样本里成块的例题只 22.2%（4/18），低于补卡门槛；
但 study-guide 体式的铁律要求「每节一块例题演练」，那是体式基线（L1）在写作期补的，不是包的选择
——包不把它列进卡表，也不假装本格的书都没有例题。

## 与相邻的语言格不合并

`study-guide/human/lang` 与本格的卡表 Jaccard 低于 spec 的 80% 合并线。
两格交叠的那批是书城的「章法底座」（各格书率 44%–100%）；两格真正的差别在独有卡：本格独有
`application-problem`，语言格独有 `vocabulary-dimension`／`word-field`／`pronunciation-loop`／
`worked-example`（`precise-definition` 两格都有）。合并会把「长情境应用题」和「发音循环」塞进同一只包，
所以按 spec「不硬拆也硬不合并」的反面——**不合并**，两只包各自落盘。

## 不证明什么

- ⛔ 不证明 `boards` 里这几张「选得对」：机器只判覆盖、预算、组理由闭包与卡池 hash；为什么是这几张的
  抽样与频率在 `fit-study-guide-human-cert.md`，判它的是人读。
- ⛔ 不证明 18 本样本代表 119 本：职业 11 本对考试备考 7 本，相对书城 56:63 略偏职业；每本只抽 3 章，
  只在中间章出现的装置会漏计。
- ⛔ 不证明「讲义格永远不需要判断卡」：只有 18 本样本；4／4b 的拆分（2026-12-03）只说明这 18 本不考
  四选一，换一批样本仍可能翻案。
- ⛔ 不证明 `defaultChapter` 六块对每一本认证书都合适：模考／冲刺型书的章形会更短，真题分类汇编
  该走 `exam-paper` 格。
- ⛔ 不证明两张补卡（`chapter-summary`、`knowledge-table`）写得好：卡的形态与陷阱是设计判断，
  进池时已过五条卡判据，人读仍是最后一道。
