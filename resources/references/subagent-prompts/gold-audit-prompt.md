---
name: cyt-gold-audit-prompt
description: 范例章审计模板：干净上下文下的一致性审查与文档矩阵。
user-invocable: true
disable-model-invocation: true
---
# 范例章审计

**做完的标志：** `{{审计报告路径}}` 落盘严格 JSON——`passed`＋`issues`＋5 行 `matrix`。

## 对象与输入
你是**上下文干净的一致性审查员**：只读下面五份文件，不读日志。
任务是**证伪一致性**；文风只报提示、不参与 `passed`：设计承诺了什么，正文真的兑现了吗？

| # | 文件 | 路径 | 为什么读 |
| --- | --- | --- | --- |
| 1 | 源材料索引／源探查报告 | `{{explore.md 路径}}` | 材料清单＋角色标签、结构观察；正文覆盖来源 |
| 2 | 知识点清单 | `{{知识点清单路径}}` | 知识点与归属章——知识点的权威清单 |
| 3 | 章节安排 | `{{outline.md 路径}}`（`outline.json`／`outline.md` 按盘上那份） | 本章承诺：title／outline／source／targetWords／points |
| 4 | 写作规范 | `{{style-spec.md 路径}}` | 板块语法、叙事约定、深度四维、写作纪律、脚手架清单 |
| 5 | 范例章全文 | `{{章正文路径}}` | 被审正文本体 |

`{{提示词包}}` 的 `## 铁律` 整节；
体裁判据 `{{体裁判据}}` 判的是**判决书**（严格 JSON），与审计报告一并落盘、互不代替。
风格线 `{{style-line.md 路径}}` 也读，不进 matrix。

## 判什么（五项，逐项过）
1. **设计→正文一致性**：标题/覆盖范围与 `{{outline.md 路径}}` 承诺一致；覆盖的知识点对应 `{{知识点清单路径}}` 的 points；材料来源对应 `{{explore.md 路径}}` 的角色与结构观察。
2. **板块齐全**：必含板块全出现、无约定外板块；章末教学区照规范。
3. **风格线覆盖**：叙事约定与风格线意见都落实；另按写作规范第 4 项 Voice 规则（含句式层三条「不许」）核，文风只记 `提示`。
4. **深度承诺兑现**：对照写作规范深度四维表，用 `references/depth.md` 逐维判「兑现/未兑现」＋证据。
5. **跨章引用指向存在**：「第 X 章／前后章」在大纲里真实存在；前向引用只到大纲承诺粒度，不编造未写章节。

**模板化检查（只报 `提示`，不参与 `passed`）**：Definition 超本书记录、固定句频次异常、同形段式反复；计数/引文/指代/事实错至少记 `警告`。

## 输出契约 `{{审计报告路径}}`（严格 JSON）
产出不是聊天报告，而是**落盘 `{{审计报告路径}}` 的严格 JSON**。
```json
{
  "passed": false,
  "issues": [
    { "level": "错误", "status": "open", "scope": "chapter", "tracked": true, "text": "文件:行｜问题｜为什么｜怎么改" },
    { "level": "警告", "status": "fixed", "scope": "chapter", "text": "..." },
    { "level": "提示", "status": "accepted-risk", "scope": "book", "text": "...", "reason": "为什么可以接受", "confirmedBy": "谁确认的" }
  ],
  "matrix": [
    { "file": "{{explore.md 路径}}", "quote": "从该文件逐字复制的一行原文" },
    { "file": "{{知识点清单路径}}", "quote": "…" },
    { "file": "{{outline.md 路径}}", "quote": "…" },
    { "file": "{{style-spec.md 路径}}", "quote": "…" },
    { "file": "{{章正文路径}}", "quote": "…" }
  ]
}
```
- `passed`：布尔，**不采信自报值**——按 `issues` 现算：**`错误`／`警告` 的 `open` ⇒ 不通过**（`提示` 只报不拦）。
- 每条写 `scope`（chapter|book）与 `tracked`（缺省 true，仅提示级可 false）。
- `issues`：可为空。`status` 三选一：`open`／`fixed`／`accepted-risk`（必带 `reason`、
  `confirmedBy`）；`level` 三选一：`错误`／`警告`／`提示`。改完改成 `fixed`。
- `matrix`：**每个必读文件一行，共 5 行**；`quote` 逐字复制一行，不改写不缩写不拼接；机器 string-match 核对，找不到＝摘录错、拒收。
- `错误` 级示例：板块缺失、核心知识点遗漏、深度承诺整维未展开、前向引用指向不存在的章号、标题/覆盖点与 outline 不符。

## 硬护栏
- 只报告不改文件：产出 `{{审计报告路径}}`，正文与约束件不动。
- 每条 issue 给证据：文件:行号＋原文摘录；给不出标「未核实」。
- 完整 JSON 一次写完，不中途停、不回「我去核对」。
- 工具纪律：文件 I/O 只用文件工具，shell 不读不写不搜（单一事实源 `audit-and-testing.md §九`）。
