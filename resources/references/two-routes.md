---
name: cyt-two-routes
description: 两条路线（blueprint／human）的决策依据与差异详解。
user-invocable: true
disable-model-invocation: false
---
# 两条路线决策指引

> 设计期路线决策的依据和两路线差异详解。
> SKILL.md 只给一句话推荐，完整决策启发式和差异都在这里。
> **路线 id 取 `blueprint` / `human`**（写进 `meta.route` 的机器取值）；`pure-blueprint` / `human-readable` 是产品/路线名，**不是 `meta.route` 的值**。
> ⚠️ **但写作规范里那一行 `format:` 两套写法都认**：装配脚本 `merge_book.py` 把 `blueprint`／`pure-blueprint` 都归一成 blueprint、把 `human`／`human-readable` 都归一成 human-readable——推荐写机器 id，写路线名也照常工作（那一行的落点与判据见 `file-contracts.md`「路线那一行怎么落」）。

---

## 一、决策启发式

按优先级命中即走：

1. 用户明说书要喂给已成型的苏格拉底 AI 软件（Socratopia 平台等） → **pure-blueprint**，告知理由
2. 用户原话含"我自己读/出版/给别人看/当书出/通读/给真人教师/我想先通读" → **human-readable**，告知理由
3. 两问都不中或用户不确定 → **human-readable**（默认）；只有用户明说要喂给 AI 苏格拉底平台时才推荐蓝本，等用户拍板

默认不等于替用户拍板——必须在对话里呈现选择并等用户确认。

> **注意**：按上表命中推荐也不等于可以直接开工——即使命中推荐，也必须把选择摆在用户面前等拍板。

---

## 二、两路线核心差异

| 维度 | pure-blueprint | human-readable |
|---|---|---|
| 第一读者 | AI 老师 | 人类读者（AI 第二读者） |
| 路线专属内容不变量 | I1-I6 | I1-I4 + H1-H3 |
| 过程不变量 | I7-I9（两条路线同等适用，见 invariants.md） | I7-I9 |
| 正文形态 | 结构化、可含元指令块、技术回溯、yaml frontmatter、emoji 标题 | 流畅 prose，不内嵌元指令 |
| 教学路线图位置 | 散布于各板块（💬引导方向/双脚本等） | 集中在章末教学区 |
| 章级 frontmatter | 可选且常用（grep 校验用）；书级 `format:`／`form:` 留在写作规范顶部 | 默认无，由写作规范显式声明；书级 `format:`／`form:` 留在写作规范顶部 |
| 典型样本 | 英语七上教材 | PMP 认证教材、CPA 审计教材 |

> 表头两列用路线名；写进 `meta.route` 的机器 id 是 `blueprint` / `human`（见文首）。

---

## 三、板块语法设计差异要点

章内形态的正文只住模式卡与本书的章节形态渲染件（`章节形态.md`，由选卡机器生成）——本节只给指路，不重列形态：

- 元指令块与章末教学区：`references/patterns/structure/teaching-handbook.md`
- 章级 frontmatter：`references/patterns/structure/chapter-frontmatter.md`
- 技术回溯与跨章回扣：`references/patterns/structure/cross-ref-trace.md`
- human 的叙事桥梁与段落过渡：`references/patterns/narrative/prose-bridge.md`
- 人物/主角代入：`references/patterns/narrative/character-protagonist.md`
- 章内板块表本身：`references/patterns/structure/section-grammar.md`
- emoji 标题是排版记号、不改板块构成，不抽成卡（见账本「不抽」）。

Loader 指令（合并时由**装配脚本**自动注入成品书顶部——skill 侧是 `merge_book.py` 的 `LOADER_TEMPLATE`，本仓无脚本、由成品书的 `<!-- loader:begin -->` 区承载——可在那一处定制措辞）：

```
> **AI 老师使用说明**：本书是给人读的流畅教材。正文 prose 是素材库，用你自己的话重组教学；
> 每章末尾的教学素材区是给老师的教学弹药（问题链、讲解要点、练习与解析），请照它组织教学。
```

**章标题与 frontmatter**：大纲标题栏写章名本身，编号由拼装统一加；章文件第一行写 `# <章名>`；书级 `format:`／`form:` 两行留在写作规范顶部（`style-spec.md`／`META.md`），章文件不重复书级 frontmatter。章级 frontmatter 只在写作规范声明了 schema 时启用。

---

## 四、终检项目差异

交付前终检：
- **pure-blueprint**：检查必含板块计数、教学弹药齐备、yaml frontmatter 合法、无脚手架残留
- **human-readable**：检查章末教学区齐备、正文 prose 无内嵌元指令残留、loader 指令注入、无脚手架残留

---

## 五、默认与推荐顺序

默认是 human-readable（人读教材）：

1. 大多数造书的人是要自己读的，人读教材 AI 也能直接拿去教
2. human-readable 的正文是流畅 prose，交付即可读，不依赖另一个 AI 老师
3. 只有用户明说这本书要喂给 AI 苏格拉底平台（Socratopia 等）时，才推荐 pure-blueprint（AI 教学精度最高）

默认只在谁都没选的时候生效——用户明确要哪一种就照拍板走；两条路线都是合法产物。
