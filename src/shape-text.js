/**
 * 「一句形状描述」· **零依赖叶子**。
 *
 * 所谓「一句形状描述」：报错／拒收文案里那句 `实为 …`——把拿到的值说成人话的**短描述**
 * （`null`／`数组(3)`／`空串`／`字符串(12 字)`／`没这个键`／`number`……）。
 * ⛔ 不 `JSON.stringify` 整份输入：大件会把日志撑爆。
 *
 * ## 收编前是什么形状
 *
 * 同一个问题在 `src/workflow/` 里被答了 **三遍**，三个私有 `shapeOf(value)`：
 * `knowledge-graph.js`、`knowledge-map-gate.js`、`knowledge-map-merge.js`。
 * 三份**不是逐字同构**——`knowledge-graph.js` 那一份少了 `value === undefined` 分支，
 * `undefined` 一路掉进 `typeof value`，于是同一件事的报错文案在这三个模块里**两种答案**：
 * 一处印 `undefined`、另两处印「没这个键」。读文案的人分不出「这个键没给」与「值算错了」，
 * 而这条差别取决于报错发生在哪个模块，不取决于事实。
 *
 * ⚠️ **口径取「多一支」的那一份**（两份里已经有的那两处是这么写的）：`undefined` 答「没这个键」。
 * 收编只归一写处、不改任何一处**已印出过的文案**（gate／merge 两份一个字没动；graph 那一份
 * 从此与它们同一答案，唯一的差别是 `undefined` 不再印成机器字）。
 *
 * ## ⚠️ 为什么是独立叶子，而不是塞进 `domain-rules.js`
 *
 * 那是「两侧都必须知道的**领域规则**」的面（前端 bundle 真的 import 它），一句排版用的形状描述
 * 不是领域规则；塞进去等于给共享面白加一格 interface。本文件与它**同目录**、零 import、
 * 零 node 内置依赖——谁 import 它都不会把 I/O 或第三方拖进自己的依赖闭包。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里
 *
 * 判据住在 `test/test-book-shape.mjs` §6h，认的是**顶格、带花括号函数体**的两种声明形态
 * （函数声明／`const x = (p) => {`），按**签名**（`p === null` ＋ `Array.isArray(p)` ＋
 * `typeof p === 'string'` 带「空串」档 ＋ 兜底 `return typeof p`）认，不逐字比。于是：
 * 表达式体箭头、缩进的内层声明、以及同义改写到「四块不再都在」的更宽／更窄写法都不在面内。
 * 它**不证明**这些处的文案逐字相同，只证明「这四块签名的抄件只许有一处」。
 *
 * @param {unknown} value 要描述的那个值
 * @returns {string} 一句人话描述
 */
export function describeShape(value) {
  if (value === null) return 'null'
  if (Array.isArray(value)) return `数组(${value.length})`
  if (typeof value === 'string') return value === '' ? '空串' : `字符串(${value.length} 字)`
  if (value === undefined) return '没这个键'
  return typeof value
}
