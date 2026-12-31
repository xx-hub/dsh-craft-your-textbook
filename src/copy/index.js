/**
 * 造书工作台 · 文案目录取文接口
 *
 * 组件与后端只从这里取用户可见文本：`copyText(键, 槽位)`。
 * 目录数据住 `./catalogue.js`；键形如 `<概念>.<用途>.<分支>`。
 *
 * 取文接口的三条硬规矩：
 *   1. 键不存在就抛错（不静默回退到空串或键名）；
 *   2. 文本里的每个 `{name}` 都要由 `slots` 提供，缺一个就抛错（不把裸槽位印上屏）；
 *   3. 槽位值只做字符串替换，不解释、不拼句子、不拼词序。
 */

import { COPY_ENTRIES, COPY_USES } from './catalogue.js'

const BY_KEY = new Map(COPY_ENTRIES.map((entry) => [entry.key, entry]))

/** 文本里的具名槽位（按出现顺序去重）。 */
export function slotsOf(text) {
  const out = []
  for (const match of String(text).matchAll(/\{([A-Za-z][A-Za-z0-9_]*)\}/g)) {
    if (!out.includes(match[1])) out.push(match[1])
  }
  return out
}

/** 一条槽位值必须是可上屏的标量；对象／数组／undefined 都拒。 */
function slotTextOf(value, key, name) {
  if (typeof value === 'string') return value
  if (typeof value === 'number' && Number.isFinite(value)) return String(value)
  throw new Error(`文案槽位不合法：${key} 的 {${name}} 必须是字符串或有限数字（实得 ${typeof value}）`)
}

/** 按槽位填文本。缺槽位、残余花括号都抛错。 */
export function renderCopy(text, slots = {}, key = '<inline>') {
  const template = String(text)
  // 模板自身的花括号只许出现在具名槽位里；槽位值里的花括号是数据，不在此判。
  if (/[{}]/.test(template.replace(/\{[A-Za-z][A-Za-z0-9_]*\}/g, ''))) {
    throw new Error(`文案模板有裸花括号：${key} 的 ${JSON.stringify(template)}`)
  }
  const given = slots ?? {}
  let out = template
  for (const name of slotsOf(template)) {
    if (!Object.hasOwn(given, name)) {
      throw new Error(`文案缺少槽位：${key} 需要 {${name}}`)
    }
    out = out.split(`{${name}}`).join(slotTextOf(given[name], key, name))
  }
  return out
}

/** 键 → 目录条目（不存在返回 undefined）。 */
export function copyEntry(key) {
  return BY_KEY.get(key)
}

/** 键是否存在。 */
export function hasCopy(key) {
  return BY_KEY.has(key)
}

/** 取文：键 ＋ 槽位 → 用户能读到的文本。 */
export function copyText(key, slots = {}) {
  const entry = BY_KEY.get(key)
  if (entry === undefined) throw new Error(`文案键不存在：${String(key)}`)
  return renderCopy(entry.text, slots, key)
}

/** 全部键（排序稳定，供判据与测试用）。 */
export function copyKeys() {
  return COPY_ENTRIES.map((entry) => entry.key)
}

/** 按用途模式取全部条目。 */
export function copyEntriesByUse(use) {
  return COPY_ENTRIES.filter((entry) => entry.use === use)
}

/** 按概念取全部条目。 */
export function copyEntriesByConcept(concept) {
  return COPY_ENTRIES.filter((entry) => entry.concept === concept)
}

export { COPY_ENTRIES, COPY_USES }
