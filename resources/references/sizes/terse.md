---
name: cyt-terse
description: 「尽可能少」体量档：长到够说清、短到不重复。
user-invocable: true
disable-model-invocation: false
---
# 尽可能少

这本书的体量由内容决定：长到够说清、短到不重复。

## 机器面

```json
{
  "id": "terse",
  "axis": "size",
  "value": "terse",
  "stages": ["writing", "gold-writing", "audit", "gold-audit", "cross-audit", "final-check"],
  "agents": ["writer", "auditor", "checker"],
  "priority": "should",
  "version": "0.1"
}
```

## 铁律

- 不设字数上下限，也不按章配额：长到够说清、短到不重复，就是对的。
- 不写不推动事件、不产生知识的段落；删掉它读者仍能接上，就删掉。
- 不填 targetWords：这本书不设字数兜底，机器不判这一项。
- 同一件事只说一遍；重复只在第二次的重量不同时才有用。

## 例子

一场戏如果只为交代「顾阿婆会缝补」，把它并进下一场的动作里，不单独开一场。
