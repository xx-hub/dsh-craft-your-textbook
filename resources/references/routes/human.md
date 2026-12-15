---
name: cyt-human
description: 给人读路线：正文自己把话说完，AI 老师拿到也能直接教。
user-invocable: true
disable-model-invocation: false
---
# 给人读（human 路线）

这本书是给人直接读的成品：正文自己把话说完，AI 老师拿到也能直接教。

## 机器面

```json
{
  "id": "human",
  "axis": "route",
  "value": "human",
  "stages": ["writing", "gold-writing", "audit", "gold-audit", "cross-audit", "final-check", "goal", "gate", "outline", "gold", "chapters"],
  "agents": ["writer", "auditor", "planner", "checker"],
  "priority": "must",
  "version": "0.1"
}
```

## 铁律

- 正文自足：不写「如上」「见前文」这类要读者回头找的空指；跨章要用一句话重述结论。
- 不写课堂指令、提问脚本与元指令（「现在请读者想一想」）。
- 交付前拆掉全部脚手架：写作规范标题、审计批注、TODO、loader 外壳，一个词都不留。
- 默认读者没读过前一章：共用术语第一次出现时用一句话重述，不假设他记得。
- 章末教学区按这本书体裁包规定的块收束（体式不同，块也不同），不额外加段、不写成第二份摘要。

## 例子

人物第一次说「门槛」时，用一句「青溪人管门底下那道横木叫门槛」重述，不写「见第 2 章」。
