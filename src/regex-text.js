/**
 * 「正则元字符转义」· **零依赖叶子**。
 *
 * 所谓「正则元字符转义」：把一段用户／AI 写出来的**字面文本**（书里的章名、声明的脚手架标题、
 * 声明面的通配路径、由文件名拼出来的形状样本）变成「拿去 `new RegExp()` 只会按字面匹配」的串。
 * 不转义就出事：`## 备注（草稿` 直接进 `new RegExp` 抛 `SyntaxError`，一次交工被打成 500；
 * `.*` 声明不转义会匹配整本书。两条都实测撞过（`test-scaffold-declaration.mjs` 有那两格反证）。
 *
 * ## 收编前是什么形状
 *
 * 同一件事在 `src/**` 里被写了 **5 遍**（2 份私有函数 ＋ 3 处行内）：
 *   · `src/workflow/engine.js` 的私有 `escapeRegExp(text)`（`String(text).replace(class, '\\$&')`）；
 *   · `src/workflow/actions/gates.js` 的私有 `escapeRegExp(literal)`——**同一件事的第二种写法**：
 *     字符类里多一个 `-`（`[.*+?^${}()|[\]\\-]`）、替换用回调 `` `\\${c}` ``；
 *   · `src/domain-rules.js` 三处**行内**：`specRowFor` 的通配段、`manifestPathMatches` 的 `{n}` 段、
 *     `parseChapterShardName` 的形状样本。
 * 多一个 `-` 不是**语义**分歧（`-` 在字符类外本来就按字面，转不转义都匹配同一个字符），
 * 但它是「同一件事被写成几种样子」的典型样本：改一处漏一处时，谁也不会报红。
 *
 * ## ⚠️ 为什么是独立叶子，而不是塞进 `domain-rules.js`
 *
 * 那是「两侧都必须知道的**领域规则**」的面（前端 bundle 真的 import 它），一段通用的正则文本
 * 转义不是领域规则；塞进去等于给共享面白加一格 interface。本文件与它**同目录**、零 import、
 * 零 node 内置依赖——谁 import 它都不会把 I/O 或第三方拖进自己的依赖闭包。
 *
 * ## ⚠️ 口径：只转义正则的**语法元字符**
 *
 * 字符类 `[.*+?^${}()|[\]\\]` 之外的一律不动（数字、汉字、`-`、`/` 都原样留下）。这条「不转义
 * 数字」是承重的：`gates.js` 的派生把转义后的文件名里的 `01` 换成 `\d{2}` 来认序号位，
 * 要是转义把数字也吃掉，那条派生就静默失配（`escapeRegExp 不转义数字` 那句话的判据在
 * `test-flow-transitions-matrix.mjs`）。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里
 *
 * 判据住在 `test/test-book-shape.mjs` §6k，认的是**这一段字符类字面量**的文本：
 * 只认逐字 `/[.*+?^${}()|[\]\\]` 与它的 `-` 变体，别处再出现即逐条点名。于是：
 * ① `replaceAll`／`split`＋`join`／手写 `indexOf` 循环这类同义改写不在面内；
 * ② 只扫 `src/**`——`scripts/`／`dev/`／`test/` 里同名的那几份不在面内（它们不是产品源码）；
 * ③ 文本口径、不建 AST；扫的是**原文**（`stripComments` 在这类正则字面量上会被字符串里的 `/*`
 *   骗过去，实测丢过一处），代价是**注释行里写一遍**会被误报 ⇒ 方向是假红不是假绿，人看一眼即知。
 *
 * @param {unknown} text 要转义的字面文本（非字符串按 `String()` 归一，与收编前两份同口径）
 * @returns {string} 只含字面语义的正则源串
 */
export function escapeRegExpLiteral(text) {
  return String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}
