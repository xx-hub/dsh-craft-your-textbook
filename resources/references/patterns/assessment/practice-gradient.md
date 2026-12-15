---
name: cyt-practice-gradient
description: 练习三级梯度：从记忆到迁移到开放推理的分层设计。
user-invocable: true
disable-model-invocation: false
---
# 练习三级梯度（Practice Gradient）

## 机器面

```json
{
  "satisfies": [
    "I6"
  ],
  "checks": [
    "练习覆盖回忆、迁移、开放三档且梯度可辨",
    "三档问的是不同能力，不是同一题加难度"
  ]
}
```

## 解决什么教学问题
章末练习怎么按认知梯度分层设计，从记忆到迁移到开放推理，而不是平铺一堆同构题。

## 什么时候用 / 什么时候不用
- 用：章末有练习题/教学脚本时（几乎所有书）
- 不用：纯参考手册/字典式工具书（没练习）
- 典型搭配：quick-judgment、application-problem、deterministic-anchor——梯度决定这些卡的题在章末怎么排

## 长什么样（结构示例）

CPA Ch1 章末（三级梯度的典型）：
```markdown
### Concept Check  ← recall 层：记忆/识别
[3 道选择题，考核心概念记忆]

### Application Problems  ← transfer 层：应用/迁移
[2 道多步推理题，考多概念综合应用]

### Think Deeper  ← open reasoning 层：开放推理
[2 道讨论题，没有唯一答案，考批判性思考]
```

> ⚠️ **这些英文块名只属于「带读手册」内部**：它们住在章末 H2 教学区里、
> 带读手册四个子项之二的「三档题与提示分级」下面。给人自己读的书，教学区**零改动**——原样保留
> 本书自己的三层问题链（如「回忆层／迁移层／开放层」），⛔ 不套用本卡的英文块名。
> 正文（教学区之前）是给人读的散文，⛔ 不出现 `Concept Check`／`Think Deeper` 这类「短行＋冒号」
> 块头；本书板块表声明的是中文名时，手册内部也用本书声明的名字。契约的 H2 那一份：
> 本仓 dsh＝`resources/references/invariants.md`／skill 侧＝`references/invariants.md`；「带读手册」见 `file-contracts.md`。

PMP 章末（二级梯度，认证类不需要开放讨论）：探索脚本（recall+transfer，8 问）→ 速判脚本（transfer+反射，5 道四选一），见 `chapter-grammar-starter.md` 的 PMP Ch4 走查。

三级梯度（由浅到深）：
1. **Recall/记忆层**：核心概念识别、事实确认、术语回忆。Concept Check/探索脚本前半。
2. **Transfer/迁移层**：把概念用到新情境、跨领域迁移、多概念综合。Application Problems/速判脚本。
3. **Open Reasoning/开放推理层**：无唯一答案的讨论题、批判性反思、边界探讨。Think Deeper。

## 已知陷阱
- ❌ 所有题在 recall 层（"什么是 X？""定义 Y"）→ 学生背得熟但不会用
- ❌ 一开始就 open reasoning → 学生没地基讨论不出东西
- ❌ 三级都必须有 → 认证类书（如 PMP）可两级，入门读物可三级全有

## 变体
- **认证类**：二级（探索→速判），不需要 open reasoning（考试不考）
- **技能类**：二级（worked-example 示范→application-problem 练习）
- **叙事教材**：三级全有

## 不要这样用
- ❌ 把梯度当硬模板每章必套三级——按书的教学目标选级数