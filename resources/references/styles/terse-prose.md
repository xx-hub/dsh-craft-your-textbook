---
name: cyt-terse-prose
description: 克制白描：短句、动作、对话推进，形容词与解说让位给看得见的东西。
user-invocable: true
disable-model-invocation: false
---
# 克制白描

短句、动作、对话推进；形容词和解说让位给看得见的东西。

## 机器面

```json
{
  "id": "terse-prose",
  "axis": "style",
  "value": "terse-prose",
  "stages": ["writing", "gold-writing", "audit", "gold-audit", "cross-audit", "final-check"],
  "agents": ["writer", "auditor", "checker"],
  "priority": "should",
  "version": "0.1"
}
```

## 铁律

- 一段只做一件事：一个动作、一句话、一个变化；情绪不写形容词，写手在做什么。
- 对话承担一半以上的推进；每句对话都要改变点什么（信息、关系、位置），否则删。
- 比喻只用读者在材料里见过的物件，不从别处借一个他没见过的东西。
- 不写「他感到」「她心里想」这类直接报告；把心里的话放到嘴上或手上。
- 每场结尾留一个没做完的动作，让下一场接得住。

## 例子

她把手在围裙上擦了两下，没擦干，又去提那只篮子。
