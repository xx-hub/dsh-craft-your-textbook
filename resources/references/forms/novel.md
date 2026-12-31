---
name: cyt-novel
description: 小说体式：用虚构事件逼出叙事手艺，读者跟着人物争执、误读、吃亏。
user-invocable: true
disable-model-invocation: false
---
# 小说体（Novel）

用虚构的事件把叙事手艺逼出来：读者跟着人物争执、误读、吃亏，再回头看底本的原文。

## 机器面

```json
{
  "id": "novel",
  "axis": "genre",
  "value": "novel",
  "stages": ["writing", "gold-writing", "audit", "gold-audit", "cross-audit", "final-check", "goal", "gate", "outline", "gold", "chapters"],
  "agents": ["writer", "auditor", "planner", "checker"],
  "priority": "must",
  "version": "0.1",
  "requires": ["human"],
  "checks": ["character-arc", "scene-beats", "chapter-three", "pov", "timeline", "setup-state"],
  "checkScope": {
    "chapter": ["scene-beats", "chapter-three", "pov"],
    "book": ["character-arc", "timeline", "setup-state"]
  },
  "waives": ["章节引用可追溯（无引用矛盾）", "交叉引用指向真实存在的章", "字数兜底读数"],
  "styleSections": ["模式选型", "板块语法", "深度四维承诺", "脚手架标题列表", "多源同级声明"],
  "boards": ["structure/teaching-handbook"],
  "supports": { "route": ["human"], "selection": ["full", "excerpt"] }
}
```

## 铁律

- 抽掉全部讲解，虚构层仍是一个能独立读完的故事；底本是人物争执、误读、吃亏的对象，不是讲课的教材。
- 每章必须发生三件事：一次具体损失（章内算得清）、一次当众说错且无人当场纠正、一句被逼出来的结论——缺一件，这一章就不成立。
- 知识通过人物在输赢、争执、误判中说出来：人物在争执里说漏、在损失后改口，让事件和对话把结论逼出来。
- 章＝一个事件单元；每章末尾留「章末教学区」三块，按「本子→讲什么→出处表」写：本子摘一句原文并点出它示范的手艺；讲什么写一句从本章事件逼出的判断，150 字以内；出处表记原文行号与这一处示范的手艺。
- 六项逐章自查照旧：人物弧、场景节拍、每章三件、视角、时间线、设定状态；人与 LLM 各判一遍，缺一即退回。
- 长度只受一条约束——尽可能少；不推动事件、不产生知识的场景一律不写。

## 例子

章末教学区：本子引「她一手提着竹篮，内中一个破碗，空的」；讲什么写「篮子里的空，是她半生被拿走的清单」；出处表只记原文行号与这一处示范的手艺。
