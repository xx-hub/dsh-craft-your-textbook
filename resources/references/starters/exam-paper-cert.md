# 真题汇编起点（认证应试）

这本书是**按考点汇编的历年真题**：材料是一套或几套真题与解析，成品不是教材同步精讲，而是一章
一个考点块——章内先给题组清单，再逐题两块（疑难点写岔路、逐题解析写正路）。这只包同时服务真题的
两条路线：交给 AI 苏格拉底导师带学生一道道做的**蓝本**（`exam-paper/blueprint/cert`），与整理成
给人读的**讲义**（`exam-paper/human/cert`）。两条路线共用同一张 13 张卡表；默认章只有两块不同，
见「两条路线默认差」。**合并成一只包**的理由与代价见「合并理由（84.6%）」。

## 机器面

```json
{
  "id": "exam-paper-cert",
  "cell": ["exam-paper/blueprint/cert", "exam-paper/human/cert"],
  "name": "真题汇编起点（认证应试）",
  "when": "同一批中国中学升学考试（高考／中考）的真题按考点分类汇编，材料以题目、答案、解析、易错点为主。两条路线共用这只包：① 交给 AI 苏格拉底导师带着学生一道道做（蓝本路线）——默认章是「导语→上课约定→题单→岔路→正路→变式」，导师先给原题、别抢跑、答错才引导；② 整理成给人读的讲义（人读路线）——默认章把「上课约定」换成章末过渡段（prose-bridge），读者自己遮答案做题、按由易到难推进，问题链留在卡表里、住在章末教学区。两条路线在站 7 都只改差量。",
  "notFor": [
    "整卷模拟题（一卷一章、按题型分节，用 exam-paper 体式的自由度更大）",
    "专业认证题库（PMP／CPA／法考）——本格样本里一本都没有",
    "语言学习与叙事型教材",
    "题目依赖原图、又不做图形转写的纯文本交付",
    "人读路线要求每章带章末教学区的书——exam-paper 体式明文不含教学区，那种书该在站 5 换 study-guide 体式"
  ],
  "boards": [
    "assessment/exam-explanation",
    "assessment/exam-stuck-point",
    "assessment/item-index",
    "assessment/transfer-variant",
    "assessment/figure-transcription",
    "concept-anchoring/socratic-questioning",
    "narrative/scenario-hook",
    "narrative/prose-bridge",
    "structure/source-ledger",
    "structure/cross-ref-trace",
    "structure/chapter-lead",
    "structure/teaching-contract",
    "structure/teaching-handbook"
  ],
  "defaultChapter": {
    "exam-paper/blueprint/cert": [
      "structure/chapter-lead",
      "structure/teaching-contract",
      "assessment/item-index",
      "assessment/exam-stuck-point",
      "assessment/exam-explanation",
      "assessment/transfer-variant"
    ],
    "exam-paper/human/cert": [
      "structure/chapter-lead",
      "assessment/item-index",
      "assessment/exam-stuck-point",
      "assessment/exam-explanation",
      "assessment/transfer-variant",
      "narrative/prose-bridge"
    ]
  },
  "rejectedGroups": {
    "assessment/application-problem": "真题本身就是完整考题，不另造长情境多步题——再造一道只会有第二份答案。",
    "assessment/deterministic-anchor": "理科真题不靠必背清单得分；方法要点由逐题解析与本章导语承担。",
    "assessment/judgment-card": "本格没有「多个都对的选项里选首选」的权威偏好题，判断卡无落点。",
    "assessment/practice-gradient": "章内已有二十几道带星级的真题，先做哪道由题组清单给；再叠一套三级梯度是第二个顺序。",
    "assessment/quick-judgment": "速判题要另编短情境题，真题书不新编题。",
    "assessment/worked-example": "逐题解析已经覆盖「示范走一遍」；再设例题演练会与它抢同一道题。",
    "concept-anchoring/depth-elaboration": "真题书按题组织，不设概念长篇；深度落在解析的「为什么想到这一步」里。",
    "concept-anchoring/fact-vs-judgment": "本格题以计算与推理为主，没有可分的事实清单与判断清单。",
    "concept-anchoring/misconception": "易错点已由疑难点逐题承接（真题书每道题一条「易错点」）；再设章级误区桩会与它抢同一处内容。",
    "concept-anchoring/precise-definition": "定义是中学课本已有的，真题书不重讲；要引时写进解析。",
    "concept-anchoring/predict-first": "蓝本要让导师等学生先做、人读要让读者遮答案先做；再让读者写预测是第三个动作，与两条路线的「先做后看」抢同一处。",
    "language-learning/*": "本格没有语言学习目标：真题是数学／物理／地理，不做发音、词汇分层与词场。",
    "narrative/chapter-three-events": "小说体的三件事（具体损失／当众说错／被逼结论）在真题书里没有对应物。",
    "narrative/character-protagonist": "真题书不设主角，题目自带情境；第二人称戏剧化会挡在读题前面。",
    "narrative/next-chapter-hook": "章末不挂悬念；下一章做什么由本章导语与题目一览表交代。",
    "narrative/pov-consistency": "无叙事视角可守。",
    "narrative/running-case": "真题各自独立，没有可贯穿的虚构案例；硬造会把真题挤成背景。",
    "narrative/scene-beats": "小说体的场景节拍在真题书里没有对应物：本章的推进单位是题号，不是场景。",
    "structure/appendix-compilation": "本题池没有附册需求；跨书重复题由行内「本题也收在」交代。",
    "structure/capstone-chapter": "分类汇编没有收网章；综合压轴自成一册，仍按考点归类。",
    "structure/chapter-frontmatter": "两条路线都不需要章级元数据区；章首由导语与（蓝本的）上课约定承担。",
    "structure/chapter-summary": "不设章末小结：一章的收口由逐题解析与每条触类旁通落，小结会变成第二个结论清单。",
    "structure/conversation-seeds": "对话种子住在章末教学区里；本格默认不放教学区（exam-paper 体式明文不含章末教学区）。",
    "structure/foundation-chapter": "本格没有「后面各章都靠它」的地基章；方法论章只在地理宝典里出现一次，属异体。",
    "structure/knowledge-table": "本章按题号推进，并列对象的知识对照由题目一览表与解析承担，不另设章级对照表。",
    "structure/multi-source-arbitration": "单一底本（同一套真题库），没有多源冲突要裁。",
    "structure/recurring-leitmotif": "无贯穿主题低音线；主题由章标题承担。",
    "structure/scope-boundary": "全书范围由书首使用说明交代，不在每章重复。",
    "structure/section-grammar": "块名由 exam-paper 体式的铁律定死，再声明一套板块表会两处打架。"
  },
  "covers": ["H1", "H2", "I1", "I2", "I3", "I4", "I5", "I6"],
  "reviewedAgainst": "c7879b4161fa4280"
}
```

**`cell` 是字符串或非空字符串数组。** 这只合并包认领两格，所以写成两元素数组；站 4 拍板时
`meta.starterPack.cell` 仍只记用户拍下的**那一格**（字符串），校验按「格在包的 `cell` 集合里」认，
⛔ 不再要求「一包恰好一格」。`grid.json` 的两行写同一个 `pack` id（合并后的地图读法见
`.scratch/starter-packs/grid.md`）。

**`defaultChapter` 是字符串数组或按格对象。** 单格包写扁平数组（另外两只包零改动）；这只包认领两格，
所以按格各给一份 `{ "<体式>/<路线>/<目标>": [卡 id …] }`——蓝本那份第 2 块是上课约定，人读那份末块是
章末过渡段。键集合与 `cell` 集合**双向相等**：缺一格、多一个键都判形状错（复用既有问题码）。

`reviewedAgainst` 是落盘时按 `starterCardPoolHash()` 现算的卡池 hash（口径＝卡 id ＋ 正文 hash 按 id
排序、`\0` 分隔、sha256 前 16 位，复用 `chapterFormVersionOf`）。卡池再变，这只包就标 stale。

## 为什么是这些卡

两条路线共享同一张 13 张卡表；蓝本多出的两张（`teaching-contract`、`socratic-questioning`）是
「给导师用」的，人读路线把它们留在卡表、不放进默认章（问题链住在章末教学区）。卡表按**一次带读的
动作顺序**选，不按「知识点类型」选：

| 动作 | 卡 | 底线 | 路线 |
| --- | --- | --- | --- |
| 先定位这一章 | `structure/chapter-lead` | —（补卡） | 两条 |
| 说清导师怎么接手 | `structure/teaching-contract` | —（补卡） | 蓝本 |
| 给一张可按难度取题的清单 | `assessment/item-index` | — | 两条 |
| 每道题的岔路 | `assessment/exam-stuck-point` | I1 | 两条 |
| 每道题的正路（含答案与解析） | `assessment/exam-explanation` | I2 | 两条 |
| 题后追一句「换到别处还成不成立」 | `assessment/transfer-variant` | —（补卡） | 两条 |
| 图题文字化 | `assessment/figure-transcription` | —（补卡） | 两条 |
| 答错时的问题链 | `concept-anchoring/socratic-questioning` | I5＋I6 | 蓝本 |
| 章首的具体情境（题面数字与约束） | `narrative/scenario-hook` | I1＋I3 | 两条 |
| 章与章、题与题的承接 | `narrative/prose-bridge` | H1 | 人读 |
| 出处收在一处 | `structure/source-ledger` | I2 | 两条 |
| 跨书重复题的回扣 | `structure/cross-ref-trace` | I4 | 两条 |
| 章末教学区（只在需要时） | `structure/teaching-handbook` | I5＋I6＋H2 | 两条（只为通过检查） |

**八条底线按格现算**：每一格的 `boards ∪ 该格 defaultChapter` 的 `satisfies` 并集都现算
= `H1+H2+I1+I2+I3+I4+I5+I6`，八条全有、一条不多，⛔ 不靠另一格补齐。为了这八条，包里必须带三张
「本格不常用」的卡——`prose-bridge`（H1，卡自己写明不用在 blueprint）、`scenario-hook`（I3，只取题面
情境那一点）、`teaching-handbook`（H2，与 exam-paper 体式的「不含章末教学区」硬碰）。这是检查口径的问题，
不是选卡偏好。

**不选的 31 张**在 `rejectedGroups` 里逐条或按组写（29 条组理由覆盖包外 31 张卡：`language-learning/*`
一条盖 3 张）；锚点是三类：① 叙事装置（人物、贯穿案例、场景拍）在真题书里没有对应物；② 概念／
认证类装置（定义、误区桩、判断卡、速判、必背锚、练习梯度）与「按题号推进的题解」抢同一处内容；
③ 体式与全书级装置（板块表、章级元数据、附录、收网章、多源裁决）在 exam-paper 体式里已有别的落法
或没有落点。

## 两条路线默认差（蓝本只换两块）

合并后 `defaultChapter` **按格各给一份**（蓝本六块、人读六块）；两格之间只差两块，站 7 仍只写差量
（决策 5 的「只写差量」）：

| 位置 | 蓝本默认 | 人读默认 |
| --- | --- | --- |
| 1 | `structure/chapter-lead` | `structure/chapter-lead` |
| 2 | `structure/teaching-contract` | `assessment/item-index` |
| 3 | `assessment/item-index` | `assessment/exam-stuck-point` |
| 4 | `assessment/exam-stuck-point` | `assessment/exam-explanation` |
| 5 | `assessment/exam-explanation` | `assessment/transfer-variant` |
| 6 | `assessment/transfer-variant` | `narrative/prose-bridge` |

也就是：**蓝本换入 `teaching-contract`、换出 `prose-bridge`**；其余五块同序。`socratic-questioning`
两条路线都在卡表里，蓝本把它当正文的问题链、人读让它住在章末教学区（`teaching-handbook`）——这不是
默认章的一块，因此不进 `defaultChapter`。

## 章形默认（每格 6 块，实测）

下表的块字符数是**人读那份**（`exam-paper/human/cert`）；蓝本那份在第 2 块插入 `structure/teaching-contract`
（140 字符），`assessment/item-index`（164 字符）仍在其后第 3 块；蓝本比人读少末块 `prose-bridge`，
其余同序同长。

| 卡 | 块字符数 | 上限 |
| --- | --- | --- |
| `structure/chapter-lead` | 115 | 300 |
| `assessment/item-index` | 164 | 300 |
| `assessment/exam-stuck-point` | 220 | 300 |
| `assessment/exam-explanation` | 102 | 300 |
| `assessment/transfer-variant` | 108 | 300 |
| `narrative/prose-bridge` | 181 | 300 |

顺序（人读）：先定位（导语）→ 再给题单（一览表）→ 再逐题两块（岔路、正路）→ 最后一条变式
（触类旁通）→ 章末过渡段把读者送进下一章。蓝本在第 2 块换入 `teaching-contract`、去掉过渡段，其余
同序。`figure-transcription`／`source-ledger`／`cross-ref-trace`／`teaching-handbook` 留在 `boards` 里
按题出现；`teaching-handbook` 默认不进章形——exam-paper 体式明文「本书不含章末教学区」，把它写进
默认等于让每章都破体式铁律。

## 合并理由（84.6%）

同一批 10 本 × 4 章（40 个内容章、302,324 字）在两格是同一批材料：真题格的材料层没有「给谁看」的
区别，区别只在交付物。逐章把装置映到卡之后，两格的卡表是**真子集**关系：

- 蓝本 13 张、人读 11 张，人读的 11 张全部在蓝本里；**重合 11／13 = 84.6% ≥ 80%**。
- 蓝本多 `concept-anchoring/socratic-questioning`、`structure/teaching-contract` 两张「给导师用」的卡；
  人读没有蓝本以外的卡，只把 `prose-bridge` 从「只进 boards」提到「进默认章形」。
- 现算命令在调研目录：`node exam/build-packs.mjs --hash`（输出 `overlap` 与 `evidence/pack-check.json`）。

按 ADR-0064 决策 11（两格卡表重合 ≥80% 合并成一只包、`when` 写两个目标/两条路线），**合并成这一只
`exam-paper-cert`**，`boards` 取 13 张超集，默认章按格各给一份（蓝本六块、人读六块）。代价与边界一并写在这里：

1. **格图读法变了**：`grid.json` 两行写同一个 `pack` id；校验按「格在包的 `cell` 集合里」认，
   一包多格是合法形状（`starterPackProblems()` 的 `starterPackCellsOf()`）。
2. **`when` 要说清两条路线的默认差**，否则站 4 的用户看不懂「为什么我的书默认没有上课约定」。
3. **合并不解决「人读 + 章末教学区」**：exam-paper 体式明文不含教学区；那种书要在站 5 换
   `study-guide` 体式，不是在这只包里加块。
4. **两份 fit 各留一份**：`.scratch/starter-packs/evidence/fit-exam-paper-blueprint-cert.md` 与
   `fit-exam-paper-human-cert.md`；一包多格时每格都要有一份 `cell` 对得上的 fit。

## 检查口径的窄处与待维护者裁的三条

（调研读数，照录）

1. **H1 在 blueprint 路线是否豁免**：H1 只有 `narrative/prose-bridge` 认领，而那张卡自己写着
   「不用：blueprint 结构化条目」。本包把它放进 `boards`；蓝本默认章不含它（H1 在 blueprint 不生效），
   人读默认章含它（章末过渡段）。这是通过检查，不是主张。要不要给 H1 在 blueprint 路线豁免，需要维护者裁。
2. **I3 在 exam-paper 的落点**：认领 I3 的四张卡全是叙事装置；本包选 `scenario-hook` 的最低合法形态
   （章首用本章第一道真题的题面，数字＋约束，不写人物）。若认为真题书不需要钩子，I3 在这里要另裁。
3. **H2 与 exam-paper 体式硬碰**：本包必须选 `structure/teaching-handbook` 才能覆盖 H2，但
   `forms/exam-paper.md` 的铁律写死「本书不含章末教学区」。本包的处理是进 `boards`、不进
   `defaultChapter`——它只让 `covers` 现算通过检查，不能声称满足 H2 的教学期望。改体式还是给 H2 豁免，
   需要维护者裁。

另有两条已知窄处：检测是保守下界（`exercises`／`experiment`／`scope_statement` 三处误报已在两份 fit
里点名）；`exam-explanation` 的卡要求「答案放最后一行」，而 40／40 章是「题干 → 答案 → 难度 → 解析」，
包里按书型走。

## 不证明什么

- ⛔ 不证明这 13 张「选得对」：机器只判覆盖与预算；为什么是这 13 张的论证与 10 本 × 4 章的抽样在两份
  fit（`fit-exam-paper-blueprint-cert.md`、`fit-exam-paper-human-cert.md`），判它的是人读。
- ⛔ 不证明八条底线在两条路线里都该被要求：`covers` 是跨路线并集，本包为通过检查带了三张本格不常用的卡。
- ⛔ 不证明样本代表 82 本：10 本里 9 本同一套版式，装置频率首先是这一套汇编的家规；地理宝典那一本
  异体压不下去。
- ⛔ 不证明四张补卡写得好：卡正文的形态与陷阱是设计判断，人读仍是最后一道。
- ⛔ 不证明这本书会教得好：包只是站 4 的起点建议，站 7 的拍板与金标准审计才是真正的检查。
- ⛔ 不证明 `when`／`notFor` 覆盖了所有「看起来像」的书：判断在站 4，包选错会一路放大。
- ⛔ 不证明两条路线真的只差两块：合并的依据是 84.6% 的卡表重合与同一批样本；「只换两块」是默认章
  的起点，不是对每本书的硬约束——站 7 的差量仍由用户拍板。
