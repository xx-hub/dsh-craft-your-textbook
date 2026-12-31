# 文案目录（单一来源）

用户可见文案的唯一真源。规则见 `docs/design/文案源与用途模式.md`，词见 `docs/design/受控词表.md`。

## 取文

```js
import { copyText, hasCopy, copyEntriesByUse, COPY_ENTRIES } from './copy.js' // 界面层
import { copyText } from '../copy/index.js' // 服务端
```

- `copyText(key, slots = {})`：键 ＋ 槽位 → 文本。键不存在、槽位缺失、渲染后仍有花括号都会抛错。
- `copyEntry(key)` / `hasCopy(key)` / `copyKeys()` / `copyEntriesByUse(use)` / `copyEntriesByConcept(concept)`。
- `renderCopy(text, slots, key)` 与 `slotsOf(text)` 供需要先看模板的场景使用。

## 条目

数据在 `catalogue.js`，每行 `[概念, 用途模式, 分支, 文本, 用在哪]`，导出为
`{ key, concept, use, branch, text, where }`，`key` 为 `<概念>.<用途模式>.<分支>`。

用途模式闭集：`action` / `status` / `confirm` / `error` / `empty` / `pending` / `fact` / `record`。
卡头问句用 `action` 的 `prompt*` 分支；过程记录人话行用 `record`。

- 文本只写给人读的话；动态值用具名槽位 `{title}`、`{count}`、`{n}`。
- 一个概念、一种用途只此一条；同文不重复（要复用就共用一条，并在 `where` 列出所有使用处）。
- 状态词与首选词照《用户侧概念模型》状态表与《受控词表》取，不另造同义说法。
- 新词先进《受控词表》，再加条目；改文本后要重新过独立审校（记录在
  `.scratch/presentation-model/reviews/copy-02/review.json`）。

## 服务端

过程记录人话行由 `process-log.js` 的 `processLogEntryOf(event)`（返回 `{ key, slots }` 或 `null`）
与 `processLogText(event)`（渲染后的文本）从本目录取文；`src/workflow/engine.js` 的
`logEntryText` 走这里。
