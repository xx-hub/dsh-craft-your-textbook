---
name: cyt-study-guide
description: 学习讲义体式：一章一主题、先定义再展开、每节例题、章末教学区。
user-invocable: true
disable-model-invocation: false
---
# 学习讲义（Study Guide）

这本书是给人直接读的讲义：一章一个主题，先定义再展开，每节配例题演练，章末用教学区收束。

## 机器面

```json
{
  "id": "study-guide",
  "axis": "genre",
  "value": "study-guide",
  "stages": ["writing", "gold-writing", "audit", "gold-audit", "cross-audit", "final-check", "goal", "gate", "outline", "gold", "chapters"],
  "agents": ["writer", "auditor", "planner", "checker"],
  "priority": "must",
  "version": "0.1",
  "supports": { "route": ["human"], "selection": ["full"] },
  "boards": ["structure/teaching-handbook", "concept-anchoring/precise-definition", "assessment/worked-example"]
}
```

## 铁律

- 一章一个主题：章标题就是能自学完的主题名，一章只讲透一件事，主题跨度大就拆成两章，不把三四个不相干的主题并进一章充数——机器按「章 × 块」数在场。
- 定义先行：新概念第一次出现时先用 concept-anchoring/precise-definition（精确呈现）说清它是什么、不是什么、与邻近概念的分界在哪，再讲为什么成立、在哪些场合用；不先甩例子让读者猜定义，顺序不颠倒。
- 每节配一块 assessment/worked-example（例题演练），走读题→定思路→写步骤→核验四段，答案落在最后一行、不塞进题干；例题要能照着文字独立复现：公式写行内文本（`a=(v₂−v₁)/Δt`），靠图交代的信息逐项写成文字，不贴公式截图、不写 `[图]`／`（见图）`／`（略）` 这类空指。
- 每章末尾落一块 structure/teaching-handbook（章末教学区），按「小结→易错→自测」三段收：小结只列本章新立住的结论，易错写读者最可能读岔的那一步与正路怎么折回来，自测给两三问；不把教学区写成正文摘要的第二份，它要能独立当复习页用。
- 跨章引用要写出章名与结论，不只写「前面讲过」。
- 顺序与篇幅由写的人定：每节写多长、例题配几道、章末小结算不算详细按读者定，机器一个字都不判。

## 例子

一章「动量守恒」：开篇用一块精确呈现定义「系统」「内力」「外力」，再配一道两球碰撞的例题演练，章末教学区收小结、易错与自测。
