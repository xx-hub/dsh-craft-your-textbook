/**
 * 「非空 trimmed 文本」谓词 · **零依赖叶子**。
 *
 * 收编前这一段谓词在 `src/**` 里有 **11 份逐字同构**的抄件，名字各不相同：
 * `nonEmptyText`（`domain-rules.js`／`chapter-handbook.js`／`cross-audit-ledger.js`／
 * `knowledge-graph-chain.js`／`knowledge-map-gate.js`／`knowledge-map-merge.js`／
 * `knowledge-structure.js`／`reader-boundary.js` 共 8 份）、`hasTrimmedText`（`agent-tool.js`）、
 * `goldDraftLanded`（`ui/gold-table.js`）、`hasProgressDetail`（`ui/panels.js`）。
 * 其中 `agent-tool.js` 那一段注释还自称「这段谓词只许有一处」，而它守的只是**那一个文件**；
 * 别的文件再抄一份，没有任何判据会响。判据见 `test/test-book-shape.mjs` 的
 * 「单点 · 『非空 trimmed 文本』谓词只有一份定义」那一格（整片扫 `src/**`，按**函数体文本**认，
 * 名字不同照样算第 2 份）。
 *
 * ⚠️ **为什么是独立叶子，而不是塞进 `domain-rules.js`**：那是「两侧都必须知道的**领域规则**」的面
 * （前端 bundle 真的 import 它，头部写着「只放两侧都必须知道的规则」），一段通用文本判据不是领域
 * 规则；塞进去等于给共享面白加一格 interface。本文件与它**同目录**、零 import、零 node 内置依赖
 * ——谁 import 它都不会把 I/O 或第三方拖进自己的依赖闭包。
 *
 * ⚠️ **口径一个字没动**：非字符串（数字、对象、`null`）一律假；只有空白（`'   '`）也假——这正是
 * 那 11 份抄件逐字相同的口径。要改成「去首尾空白后非空但允许换行」之类是另一张票的事。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：判据认的是**函数体文本**、不建 AST，所以同义改写
 * （`Boolean(x.trim())`、`x.trim().length > 0`、`/^\s*$/` 取反、先 `String(x)` 再判）都看不见；
 * 更松的 `typeof x === 'string' && x !== ''`（`'   '` 它算真）是**另一个判据**，有意不在面内；
 * 只认顶格声明，缩进的内层函数不进面。
 */

/**
 * 「这是不是一段非空文本」：字符串、且去掉首尾空白后还有内容。
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isNonEmptyText(value) {
  return typeof value === 'string' && value.trim() !== ''
}
