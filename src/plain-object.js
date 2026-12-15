/**
 * 通用对象判据 · **零依赖叶子**。
 *
 * 收编前这一行在仓里有 **7 份逐字相同**的抄件，散在 `src/workflow/` 的
 * `knowledge-map-landing.js`／`knowledge-map-gate.js`／`knowledge-map-merge.js`／
 * `knowledge-graph.js`／`knowledge-graph-chain.js`／`cross-audit-ledger.js`／`reader-boundary.js`。
 * 票面四项之二就是「收成一份」，判据见 `test/test-book-shape.mjs` 的
 * 「单点 · 对象判据 isPlainObject 只有一份定义」那一格（整片扫 `src/**`）。
 *
 * ⚠️ **2026-11-23 两次扩面**（都是先红过一次再收编，见 commit）：
 * ① 原先只数 `function isPlainObject(` 一种声明形态，于是 `src/workflow/knowledge-order.js` 与
 *   `src/workflow/knowledge-map-orphans.js` 里的两份「`const isPlainObject = (value) => …`」
 *   箭头抄件一直绿着 ⇒ 三种顶格声明形态都数。
 * ② 原先只数**同名**定义，于是 `src/domain-rules.js` 的 `isPlainRecord`、
 *   `src/ui/card-book-derive.js` 与 `src/workbench-projection.js` 的 `isRecord`、
 *   `src/workflow/actions/chapters.js` 的 `isAuditRecord` 四份**逐字同构**的抄件一直绿着
 *   ——判据声称「单点」，实际只守住了名字。⇒ 现在**按函数体文本**认（引号归一后逐字比），
 *   名字不同照样算第 2 份。**这才是这一格真正守的东西**：「同一件事被写成几种样子」。
 *
 * ⚠️ **为什么是独立叶子，而不是塞进 `domain-rules.js`**：那是「两侧都必须知道的**领域规则**」的
 * 面（前端 bundle 真的 import 它，头部写着「只放两侧都必须知道的规则」），一个通用对象判据不是
 * 领域规则；塞进去等于给共享面白加一格 interface。本文件与它**同目录**、零 import、零 node
 * 内置依赖——谁 import 它都不会把 I/O 或第三方拖进自己的依赖闭包。
 *
 * ⚠️ **2026-11-23 第三次扩面**（先红过一次再收编）：原先两格只数**声明**（`function`／`const x = (v) =>`
 * 几种写法），于是同一段三段式**不声明、直接内联**进 `if`／`filter`／三元里的那 16 处一直绿着。
 * 判据 §6g 现在按「语句窗口里的三块」认——`p !== null`、`typeof p === 'object'`、
 * `!Array.isArray(p)` 三块顺序任意、落在同一条语句里即可；声明体里的那一处按区间排除（归 §6c 管）。
 * 那 16 处已全部改从本叶子取 `isPlainObject`。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：判据认的是**文本**（§6c 函数体、§6g 语句窗口）、不建 AST，
 * 所以**同义不同写法**看不见——`Object.getPrototypeOf`、`Array.isArray(x) === false`、
 * 跨语句拼出来的三段（`a = x !== null; b = typeof x === 'object'`）、包一层再判都不在面内；
 * §6c 只认顶格声明，缩进的内层函数不进面。
 */

/**
 * 「纯对象」判据：非 `null`、`typeof === 'object'`、且不是数组。
 *
 * ⚠️ 它**不**判「原型是不是 `Object.prototype`」——`Object.create(null)` 与类实例都会返回 `true`。
 * 收编前那 7 份抄件逐字都是这一条口径，收编**只归一写处、不改口径**；要收紧成「原型必须恰好是
 * `Object.prototype`」是另一张票的事（那会改变既有判定的边界）。
 *
 * @param {unknown} value
 * @returns {boolean}
 */
export function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}
