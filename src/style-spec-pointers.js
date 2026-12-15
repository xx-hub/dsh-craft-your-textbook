/**
 * 写作规范里的**悬空指针**与**第 2 项自指**·纯扫描器（commit e27c02c1）。
 *
 * ## 它判什么
 *
 * ① 全篇：命中「提示语 ＋ 40 字内 ＋ 一个反引号里的 `.md`／`.json` 文件名」的句式后，
 *    把那个文件名交给调用方注入的 `exists(ref)`；判不存在 ⇒ `{kind:'missing'}`。
 * ② 第 2 项（节标题 `章内板块语法`）：这一节**必须点名书夹里的章形态件**
 *    （`章节形态.md` 或「章形态件」）；一个都没有 ⇒ `{kind:'self-reference'}`。
 *    这条是反「把悬空指针改成本节自指」的那一半：改指向不算补文件。
 *
 * ## 硬边界
 *
 * - **零 I/O、不抛**：本文件不 import 任何 `node:fs`／`node:path`，也不碰工程；文件在不在
 *   只由调用方注入的 `exists(ref)` 回答。
 * - 提示语闭集**只有一份**：{@link PROPOSAL_POINTER_HINTS} 从 `decision-record.js` 取，
 *   ⛔ 本文件不抄第二份。文件名的形状也只认反引号里的 `.md`／`.json`（不复用方案文件的
 *   `PROPOSAL_FILE_REF_RE`——那是另一条判据的语义）。
 * - 书夹路径怎么落到盘上**不在本文件**：裸名与带目录两种写法由调用方按书夹口径解析
 *   （`stage-submit(gold)` 那一处是 `workFile()`／`bookRelOnDisk()`，⛔ 本文件不拼第二份书夹路径表）。
 *
 * ## 输出
 *
 * 每条 `{ref, line, kind}`：`line` 是 1 基行号；`ref` 是指针里的文件名（`missing`）或命中的
 * 自指短语（`self-reference`；第 2 项一个文件都没点名且没有自指短语时是空串）。
 * 按行号升序；同一（kind／行／ref）只记一次。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里
 *
 * ① 第 2 项按**节标题词形**认（`章内板块语法`，与 `engine.js` 的 `parseDesignBoards` 锚同一节）——
 *    把第 2 项改名成别的标题，这一节找不到（其中的悬空指针仍由全篇扫描报 `missing`；
 *    节标题在场另有 `styleSpecMissingSections` 那道软验）。
 * ② 「专件」只认 `章节形态.md` 与「章形态件」两种字面写法；不加反引号的散文指针、表外提示语、
 *    行内多于 40 字的指针，都扫不到（票面「证明不了什么」逐条登记）。
 * ③ 只判**文件在不在**，不判内容；`exists()` 抛错按「不在」处理（扫描器不抛，不许把一次坏的
 *    路径解析放大成交工 500）。
 * ④ 自指短语只认 `见本规范第 N 项`／`见上文`／`见本节`／`本项`；「见第 7 项」这类跨项引用不算自指。
 */
import { PROPOSAL_POINTER_HINTS } from './workflow/decision-record.js'
import { escapeRegExpLiteral } from './regex-text.js'

/**
 * 指针句式：提示语 ＋ 40 字内（不跨句、不跨行）＋ 一个反引号里的文件名。
 *
 * 提示语那一半从 {@link PROPOSAL_POINTER_HINTS} 现拼——表改了这里跟着改，⛔ 不手抄。
 * 文件名只认 `.md`／`.json` 结尾的反引号段（写作规范里的指针指的就是这两类书夹文件）。
 * `g` 是为了 `matchAll()` 逐条取；每条都重新读 `lastIndex`，不跨行复用实例状态。
 */
const POINTER_RE = new RegExp(
  '(?:' + PROPOSAL_POINTER_HINTS.map(escapeRegExpLiteral).join('|') + ')'
  + '[^。\\n]{0,40}?`([^`\\n]+\\.(?:md|json))`',
  'g',
)

/** 第 2 项里「把 pointer 指回本节」的那几种写法（跨项引用如「见第 7 项」不算）。 */
const SELF_REFERENCE_RE = /见本规范第\s*[0-9一二三四五六七八九十]+\s*项|见上文|见本节|本项/g

/** 第 2 项的节标题（`## 2. **章内板块语法**`——与 `parseDesignBoards` 同一节）。 */
const ITEM2_HEADING_RE = /^#{1,6}\s*(?:\d+\.\s*)?\*{0,2}章内板块语法\*{0,2}/

/** 第 2 项必须点名的「章形态件」两种字面写法。 */
const FORM_FILE_RE = /章节形态\.md|章形态件/

/**
 * 扫一份写作规范里的指针问题（**纯函数**：不读盘、不抛）。
 *
 * @param {unknown} text 写作规范全文
 * @param {{exists?: (ref: string) => boolean}} [options] `exists(ref)` 由调用方注入：
 *   入参是指针里那个文件名（裸名或书夹相对路径），返回盘上有没有。
 *   不传／抛错一律按「不在」处理——扫描器只出判断，不让异常冒出来改变交工的形状。
 * @returns {{ref: string, line: number, kind: 'missing'|'self-reference'}[]}
 */
export function scanStyleSpecPointers(text, { exists } = {}) {
  const source = typeof text === 'string' ? text : ''
  if (source === '') return []
  const check = typeof exists === 'function' ? exists : null
  const lines = source.split('\n')
  const findings = []
  const seen = new Set()
  const push = (entry) => {
    const key = `${entry.kind}\u0000${entry.line}\u0000${entry.ref}`
    if (seen.has(key)) return
    seen.add(key)
    findings.push(entry)
  }

  // ① 全篇：指向书夹里不存在的文件。
  for (let i = 0; i < lines.length; i += 1) {
    for (const match of lines[i].matchAll(POINTER_RE)) {
      const ref = match[1].trim()
      if (ref === '') continue
      let onDisk = false
      if (check !== null) {
        try { onDisk = check(ref) === true } catch { onDisk = false }
      }
      if (!onDisk) push({ ref, line: i + 1, kind: 'missing' })
    }
  }

  // ② 第 2 项：必须点名章形态件；一个都没有 ⇒ 自指（改指向不算补文件）。
  const section = item2Section(lines)
  if (section !== null) {
    const sectionText = lines.slice(section.start, section.end).join('\n')
    if (!FORM_FILE_RE.test(sectionText)) {
      const phrase = firstSelfReference(lines, section.start, section.end)
      push({
        ref: phrase === null ? '' : phrase.text,
        line: phrase === null ? section.start + 1 : phrase.line + 1,
        kind: 'self-reference',
      })
    }
  }

  return findings.sort((a, b) => a.line - b.line)
}

/**
 * 第 2 项在行数组里的区间（`start` 是标题行，`end` 是下一节标题之前的行，半开）。
 * 找不到这一节时返回 `null`（**不**在这里报「缺节」——那是 `styleSpecMissingSections` 的判据）。
 *
 * @param {string[]} lines
 * @returns {{start: number, end: number}|null}
 */
function item2Section(lines) {
  const start = lines.findIndex((line) => ITEM2_HEADING_RE.test(line))
  if (start === -1) return null
  let end = lines.length
  for (let i = start + 1; i < lines.length; i += 1) {
    if (/^#{1,6}\s+/.test(lines[i])) { end = i; break }
  }
  return { start, end }
}

/**
 * 第 2 项里第一处自指短语（行号 0 基，`text` 是命中的原文）；没有就返回 `null`。
 *
 * @param {string[]} lines
 * @param {number} start
 * @param {number} end
 * @returns {{text: string, line: number}|null}
 */
function firstSelfReference(lines, start, end) {
  for (let i = start; i < end; i += 1) {
    SELF_REFERENCE_RE.lastIndex = 0
    const match = SELF_REFERENCE_RE.exec(lines[i])
    if (match !== null) return { text: match[0], line: i }
  }
  return null
}
