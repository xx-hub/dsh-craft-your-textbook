/**
 * 派单入口：**按档读盘 → 拼装 → 失败分档**收进一扇门。
 *
 * 它只导出**一个**入口 {@link buildDispatchPrompt}。动作层（`actions/chapters.js`）只剩
 * 「结果 → HTTP 码 ＋ 落账」，不再自己逐位读盘、也不再从错误消息文本里认「这是预算档」。
 *
 * ## 三件事的分工
 *
 * - **读什么**：`DISPATCH_SPECS[kind].inputs`（唯一一处声明）。入口按**声明序**逐位调
 *   `readers[name]()`；reader 表由调用方递进来（生产表留在动作层，测试注入假表）。
 *   缺 reader ⇒ `DispatchShapeError`，文案与动作层今天那一句逐字相同。
 * - **拼什么**：reader 的返回**当值**并进 `dispatchValues` 的输入（键名逐字＝ `spec.inputs`
 *   的写法），再调 `assembleDispatchPrompt`。缺返回由值层的 `requireDeclaredInputs` 点名
 *   （⚠️ 是 `undefined`／`null` 才算缺；reader 返回别的坏形状归值层各分支自己判）。
 * - **怎么分失败**：只看错误对象的 `reason` 字段（决定 1／3）——`reason === 'budget'` ⇒
 *   返回封闭结果 `{ok:false, reason, chars, limit, message}`；其余**原样抛**（非预算
 *   `DispatchShapeError` 仍由动作层按 500 处理，其余仍按 400）。⛔ 不解析 message。
 *
 * ## 纪律
 *
 * - ⛔ 不 import `actions/chapters.js`（reader 表一律由调用方递进来，避免生产环）。
 * - ⛔ 不碰盘、不读时钟、不写随机数（与 `dispatchValues` 同一条纪律；拼装器仍不碰盘）。
 * - `ok:true` 另带 `values`：「封闭」指**失败面**只长 `reason` 这一档，不是把调用点还要用的值
 *   藏掉（审计轮次闸要 `values.auditRound`）。
 */

import {
  DispatchShapeError,
  assembleDispatchPrompt,
  dispatchKindSpec,
  dispatchValues,
} from './dispatch-assembly.js'

/**
 * 声明了却没有读法时的那一句（逐字搬自 `actions/chapters.js` 的读盘循环）。
 *
 * ⚠️ 只在这里写一次：动作层不再保留第二份同样的文案。
 *
 * @param {string} kind
 * @param {string} name
 * @returns {string}
 */
function missingReaderMessage(kind, name) {
  return `${kind} 声明了要输入「${name}」，但动作层读盘表（DISPATCH_INPUT_READERS）里没有这一位的读法——`
    + '声明面与读盘表不同键：加一位输入时两处都要动'
}

/**
 * 按档读盘 → 值层 → 拼装，并把**预算**这一档失败收成封闭结果。
 *
 * @param {{
 *   kind: string,
 *   input?: object,
 *   readers?: Record<string, () => unknown>,
 *   shapeText?: string,
 * }} request
 *   `input` 收调用方输入：`meta`／`brief`／`chapter`／`shard`／`material`／`scope`／`note`／
 *   `contract`；`shapeText` 是调用方已读出的模板原文（⛔ 入口不读盘）；
 *   `readers` 是「这一位怎么读」的零参闭包表（读盘归调用方）。
 * @returns {{ok: true, prompt: string, values: object}
 *   | {ok: false, reason: 'budget', chars: number, limit: number, message: string}}
 * @throws {DispatchShapeError} 缺 reader（声明面与读盘表不同键）或值层／拼装层的形状错
 * @throws {Error} 值层／拼装层抛出的非形状错（调用方按 400 处理），原样抛
 */
export function buildDispatchPrompt({ kind, input = {}, readers = {}, shapeText = '' } = {}) {
  const spec = dispatchKindSpec(kind)
  try {
    const collected = {}
    // 声明面就是读盘面：按 spec.inputs 的**声明序**逐位取（不是读盘表的键序，也不是 kind 分支）。
    if (spec !== null) {
      for (const name of spec.inputs) {
        const read = readers[name]
        if (typeof read !== 'function') {
          throw new DispatchShapeError(missingReaderMessage(spec.kind, name))
        }
        // reader 的返回**当值**并进值层；缺返回（undefined／null）交给 requireDeclaredInputs 点名。
        collected[name] = read()
      }
    }
    // 值层的 `requireDeclaredInputs` 是「缺件」的唯一措辞处；入口⛔ 不另写第二份。
    // `shapeText` 一并递进值层：提示词包的预算要量「模板填完后的正文」（与动作层原来的调用同一份口径）。
    const values = dispatchValues(kind, { ...input, ...collected, shapeText })
    const prompt = assembleDispatchPrompt(kind, { shapeText, values })
    return { ok: true, prompt, values }
  } catch (error) {
    // 失败面**封闭**：只长 `reason: 'budget'` 这一档，字段从错误对象读（⛔ 不解析 message）。
    if (error?.reason === 'budget') {
      return { ok: false, reason: 'budget', chars: error.chars, limit: error.limit, message: error.message }
    }
    throw error
  }
}
