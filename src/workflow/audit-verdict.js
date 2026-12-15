/**
 * 体裁判决书的信封（`spec.md` §7.3／`ADR-0059` 决策 4、7）。
 *
 * ## 它是什么
 *
 * 一份**纯校验**：把审计小助手交回的判决书对象（`工作区/报告/小说审计-<NN|全书>.json` 的
 * `JSON.parse` 结果）按 `checkScope[unit]` 那几键核对，返回**问题清单**与**行号漂移读数**。
 * 它自己**不读盘**：证据文件的正文由调用方用 `readText(file)` 给（`chapters.js` 里按书夹根拼绝对路径）——
 * 与 `dispatch-assembly.js` 的「纯函数不碰盘」同一条纪律，也便于判据把同一段喂给正反例。
 *
 * ## 机器守六件（第 6 件 `coverage` 自从那一轮起在本模块）
 *
 * 1. `unit ∈ {chapter, book}`；chapter 单必须有整数 `chapter`，book 单不许有。
 * 2. `items` 的 key 集合**逐字等于** `checkScope[unit]`（缺一项＝不通过；多一项＝坏）。
 * 3. `verdict ∈ {pass, fail, uncertain}`；`pass` 至少一条 evidence，`fail` 至少一条反例，
 *    `uncertain` 必须写 `reason`。
 * 4. 每条 evidence 的 `file` 必须存在；`quote` 必须与文件里某一行归一空白后**整行相等**；
 *    `line` 必须是整数，但**只作定位提示**——对不上不拒收，只进 `lineDrift`（§9 缺口 7）。
 * 5. 同一 key 两行＝坏。
 * 6. `coverage`（只章级）：`point` 集合**逐字等于**该章 `chapterPoints`；`covered:true` 至少一条
 *    evidence、且至少一条 quote 的**实际行**落在 `### 讲什么` 节内；`covered:false` 必须写 `reason`
 *    且本章判决不通过；全书单不要求 `coverage`。旧书签名（`legacyBook`）整段跳过（⛔ 不追溯）。
 *
 * ## ⚠️ 枚举面比现实窄在哪里
 *
 * - 「整行相等」沿用 `hasVerbatimLine` 的同一把尺子：两个文件里**都有一模一样的整行**时，
 *   字符串层面分不清 quote 抄自哪一份（不证明审计员真读了）。
 * - `line` 只判「是不是安全整数（≥1）」：它不是身份，行号错位只记读数，不判红。
 * - 不判内容对不对（「这条判得准不准」是 LLM 层，维护者抽 `pass` 复核）。
 * - `checkScope` 的良构（两桶并集＝`checks`、不重叠）由 `src/form-asset.js` 在加载期判，
 *   这里只读 `[unit]` 那一桶；桶缺失按「包的判据面坏了」判红。
 * - **「讲什么」只认逐字的 `### 讲什么`**：`#### 讲什么`、`### 讲什么（补充）`、写成段落的一行
 *   都**不算这一节**——机器只守槽在，标题词形漂了就是没槽（窄处如实写在这里）。
 * - `coverage` 的**内容**（这个点是不是真讲了）归 LLM；机器只证「点集对、那句原文在节内」。
 *
 * @module workflow/audit-verdict
 */

// 报告目录的**唯一出口**在 `domain-rules.REPORT_DIR_REL`（`test-product-path-literals` 守着：
// 产品族路径不许在 `src/` 里再写一处字面量）。
import { REPORT_DIR_REL } from '../domain-rules.js'

/** 允许的单元（闭集）。 */
const AUDIT_VERDICT_UNITS = Object.freeze(['chapter', 'book'])

/** 允许的结论（闭集）。 */
const AUDIT_VERDICT_VALUES = Object.freeze(['pass', 'fail', 'uncertain'])

/**
 * 章末教学区里「这一章讲什么」那一节的标题（`spec.md` §7.4／§7.5 逐字）。
 *
 * ⚠️ 只认三级标题的**逐字**词形（见文件头窄处）；判定本体与边界槽共用
 * {@link teachingSectionRange}，⛔ 不在调用点各写一份「节怎么切」。
 */
export const NOVEL_TEACHING_SECTION_TITLE = '讲什么'

/** 章末「边界」槽的行首（全角冒号；`spec.md` §7.5 逐字）。 */
export const NOVEL_BOUNDARY_PREFIX = '边界：'

/** 「边界：」冒号后至少要有的字符数（`spec.md` §7.5）。 */
export const NOVEL_BOUNDARY_MIN_CHARS = 8

/** 判决书报告族的目录（书夹相对；`spec.md` §7.3 逐字）。 */
const AUDIT_VERDICT_REPORT_DIR_REL = REPORT_DIR_REL

/** 全书判决书的基名（`spec.md` §7.3 逐字）。 */
const AUDIT_VERDICT_BOOK_FILE_NAME = '小说审计-全书.json'

/**
 * 章级判决书的基名：`小说审计-<NN>.json`（NN 两位补零，与 `audit-NN.md` 同形）。
 *
 * @param {number|string} chapter 章号（1 起）
 * @returns {string}
 */
export function novelAuditReportName(unit, chapter) {
  if (unit === 'book') return AUDIT_VERDICT_BOOK_FILE_NAME
  const n = Number(chapter)
  if (!Number.isSafeInteger(n) || n < 1) {
    throw new Error(`章级判决书的章号必须是从 1 起的整数（收到 ${JSON.stringify(chapter)}）`)
  }
  return `小说审计-${String(n).padStart(2, '0')}.json`
}

/**
 * 判决书的**书夹相对路径**（唯一的拼法；写点与判据都从这里取）。
 *
 * @param {'chapter'|'book'} unit
 * @param {number} [chapter] 章级必填
 * @returns {string} 形如 `工作区/报告/小说审计-03.json`
 */
export function novelAuditReportRel(unit, chapter) {
  return `${AUDIT_VERDICT_REPORT_DIR_REL}/${novelAuditReportName(unit, chapter)}`
}

/** 普通对象（不是 `null`／数组）。 */
function isPlainObject(value) {
  return value !== null && typeof value === 'object' && Array.isArray(value) === false
}

/** 一行的空白归一（含全角空格）；与 `chapters.js` 的 `hasVerbatimLine` 同一口径。 */
function normalizeLine(value) {
  return String(value).replace(/[\s\u3000]+/g, ' ').trim()
}

/** 一行标题的形状（`{level, title}`；不是标题回 `null`）。 */
function headingOfLine(line) {
  const match = /^(#{1,6})[ \t]+(.*)$/.exec(line)
  if (match === null) return null
  return { level: match[1].length, title: match[2].trim() }
}

/**
 * 「`### 讲什么` 那一节」的行区间：`{start, end}`（`start` 是标题行，`end` 是下一个同级或
 * 更高级标题的**行号**；节内正文是 `start+1 … end-1`）。没有这一节回 `null`。
 *
 * `lines` 是 `text.split(/\r?\n/)` 的结果（0 基）。⛔ 两处读点（coverage 与边界槽）共用这一份。
 */
function teachingSectionRange(lines) {
  let start = -1
  for (let index = 0; index < lines.length; index += 1) {
    const heading = headingOfLine(lines[index])
    if (heading !== null && heading.level === 3 && heading.title === NOVEL_TEACHING_SECTION_TITLE) {
      start = index
      break
    }
  }
  if (start < 0) return null
  for (let index = start + 1; index < lines.length; index += 1) {
    const heading = headingOfLine(lines[index])
    if (heading !== null && heading.level <= 3) return { start, end: index }
  }
  return { start, end: lines.length }
}

/** 某一行（0 基）是否落在「讲什么」那一节的**正文**里（标题行本身不算节内）。 */
function lineInTeachingSection(lines, index) {
  const range = teachingSectionRange(lines)
  return range !== null && index > range.start && index < range.end
}

/**
 * 章末「边界」槽的机器判定（`spec.md` §7.5）：`### 讲什么` 存在，该节**最后一条非空行**以
 * `边界：` 开头且冒号后 ≥{@link NOVEL_BOUNDARY_MIN_CHARS} 个字符。
 *
 * 同一份函数被**章交工**与**合并前**两处调用（`actions/chapters.js`）；旧书签名由调用方跳过。
 * 返回 `null` ＝槽在；返回字符串 ＝缺槽/槽太短的问题（调用方直接把它拼进拒收文案）。
 *
 * ⚠️ 它只判**槽在不在**：内容空不空洞、这一划成不成立仍归 LLM（`chapter-three`）与 ④。
 */
export function chapterBoundaryProblem(text) {
  const lines = String(text ?? '').split(/\r?\n/)
  const range = teachingSectionRange(lines)
  if (range === null) return `章末教学区里没有「### ${NOVEL_TEACHING_SECTION_TITLE}」这一节（边界槽住在那节的末行）`
  const body = lines.slice(range.start + 1, range.end)
  const last = [...body].reverse().find((line) => line.trim() !== '')
  if (last === undefined) return `「### ${NOVEL_TEACHING_SECTION_TITLE}」这一节是空的（末行要写「${NOVEL_BOUNDARY_PREFIX}…」）`
  const trimmed = last.trim()
  if (!trimmed.startsWith(NOVEL_BOUNDARY_PREFIX)) {
    return `「### ${NOVEL_TEACHING_SECTION_TITLE}」最后一条非空行不是以「${NOVEL_BOUNDARY_PREFIX}」开头（实得「${trimmed.slice(0, 24)}」）`
  }
  const rest = trimmed.slice(NOVEL_BOUNDARY_PREFIX.length).trim()
  if ([...rest].length < NOVEL_BOUNDARY_MIN_CHARS) {
    return `「${NOVEL_BOUNDARY_PREFIX}」冒号后只有 ${[...rest].length} 个字符（要 ≥${NOVEL_BOUNDARY_MIN_CHARS} 个字符）`
  }
  return null
}

/**
 * 一条 evidence 的形状与「整行原文」判定（`items` 与 `coverage` 共用同一段，那一轮）。
 *
 * @returns {{problems: string[], foundAt: number, foundAts: number[], lines: string[]|null}}
 *   `foundAt` 是第一个命中（0 基；-1＝没定位到），`foundAts` 是**全部**命中的行号；
 *   `lines` 是那份文件的整行（调用方判「在不在讲什么节内」用）。
 *   ⚠️ 评审修补：此前只有 `foundAt`（`findIndex` 的首次命中）——同一句在节外也出现时，节内
 *   那一处永远轮不到，`coverage` 会误判「没有一条 evidence 落在节内」并记假 `lineDrift`。
 */
function evidenceProblems(row, where, { readText, lineDrift, key }) {
  const problems = []
  if (!isPlainObject(row)) {
    problems.push(`${where} 不是对象（要 {file, line, quote}）`)
    return { problems, foundAt: -1, foundAts: [], lines: null }
  }
  if (typeof row.file !== 'string' || row.file.trim() === '') {
    problems.push(`${where} 没有非空字符串 file`)
    return { problems, foundAt: -1, foundAts: [], lines: null }
  }
  if (typeof row.quote !== 'string' || normalizeLine(row.quote) === '') {
    problems.push(`${where} 没有非空字符串 quote（${row.file}）`)
    return { problems, foundAt: -1, foundAts: [], lines: null }
  }
  if (!Number.isSafeInteger(row.line) || row.line < 1) {
    problems.push(`${where} 的 line 必须是整数（${row.file}；实得 ${JSON.stringify(row.line)}）`)
    return { problems, foundAt: -1, foundAts: [], lines: null }
  }
  const text = readText === null ? null : readText(row.file)
  if (typeof text !== 'string') {
    problems.push(`${where} 的文件不存在：${row.file}`)
    return { problems, foundAt: -1, foundAts: [], lines: null }
  }
  const lines = text.split(/\r?\n/)
  const wanted = normalizeLine(row.quote)
  const foundAts = []
  lines.forEach((line, index) => { if (normalizeLine(line) === wanted) foundAts.push(index) })
  if (foundAts.length === 0) {
    problems.push(`${where} 的 quote 在 ${row.file} 里找不到整行原文（quote 是主键、line 只作提示）`)
    return { problems, foundAt: -1, foundAts, lines }
  }
  const foundAt = foundAts[0]
  // 同一句出现多处时，`line` 命中**任何一处**都算对：⛔ 不因为首次命中在别处就记假 drift。
  if (!foundAts.includes(row.line - 1)) {
    lineDrift.push({ key, file: row.file, line: row.line, quote: row.quote, actualLine: foundAt + 1 })
  }
  return { problems, foundAt, foundAts, lines }
}

/**
 * `coverage` 一段的问题清单（只章级；`spec.md` §7.4）。
 *
 * @param {unknown} coverage 判决书的 `coverage` 那一格
 * @param {string[]} expectedPoints 该章 `outline.chapters[n-1].points`（调用方给；非数组按空集合）
 */
function coverageProblems(coverage, expectedPoints, { readText, lineDrift, chapterFileRel = null }) {
  const problems = []
  const expected = [...new Set(expectedPoints)]
  if (!Array.isArray(coverage)) {
    return ['章级判决书缺 `coverage`（要 [{point, covered, evidence?, reason?}]，逐条答本章每个知识点有没有落点）']
  }
  const seen = new Map()
  const entries = []
  for (const [index, row] of coverage.entries()) {
    if (!isPlainObject(row)) {
      problems.push(`coverage 第 ${index + 1} 条不是对象（要 {point, covered, evidence?, reason?}）`)
      continue
    }
    if (typeof row.point !== 'string' || row.point.trim() === '') {
      problems.push(`coverage 第 ${index + 1} 条没有非空字符串 point`)
      continue
    }
    const point = row.point
    seen.set(point, (seen.get(point) ?? 0) + 1)
    if (typeof row.covered !== 'boolean') {
      problems.push(`coverage 的「${point}」没有布尔 covered（要 true 或 false）`)
      continue
    }
    entries.push(row)
  }
  for (const [point, count] of seen) {
    if (count > 1) problems.push(`coverage 里同一个 point 报了两行：「${point}」（一点一行）`)
  }
  for (const point of seen.keys()) {
    if (!expected.includes(point)) {
      problems.push(`coverage 多出本章 points 里没有的点：「${point}」（本章 points：${expected.join('、') || '（空）'}）`)
    }
  }
  const missing = expected.filter((point) => !seen.has(point))
  if (missing.length > 0) {
    problems.push(`coverage 缺本章 points 里的点：${missing.join('、')}（本章 points：${expected.join('、') || '（空）'}）`)
  }
  for (const row of entries) {
    const point = row.point
    const evidence = Array.isArray(row.evidence) ? row.evidence : []
    if (row.covered === false) {
      if (typeof row.reason !== 'string' || row.reason.trim() === '') {
        problems.push(`covered:false 的点「${point}」必须写 reason（为什么这一点本章不覆盖）`)
      }
      problems.push(`covered:false 的点「${point}」：本章判决不通过（改骨架或改章，再重判）`)
      continue
    }
    if (evidence.length === 0) {
      problems.push(`covered:true 的点「${point}」至少要一条 evidence（证据在章末教学区）`)
      continue
    }
    let inSection = false
    for (const [at, item] of evidence.entries()) {
      const where = `coverage「${point}」的第 ${at + 1} 条 evidence`
      const checked = evidenceProblems(item, where, { readText, lineDrift, key: `coverage:${point}` })
      problems.push(...checked.problems)
      const inChapterFile = typeof chapterFileRel !== 'string' || chapterFileRel === '' || item?.file === chapterFileRel
      // 评审修补：**任一**命中落在节内即可——同一句在节外也有（标题、练习、跨章回扣）时，
      // 只认首次出现会把节内那一处判没。
      if (checked.foundAts.length > 0 && checked.lines !== null && inChapterFile
        && checked.foundAts.some((at) => lineInTeachingSection(checked.lines, at))) {
        inSection = true
      }
    }
    if (!inSection) {
      problems.push(`covered:true 的点「${point}」没有一条 evidence 落在「### ${NOVEL_TEACHING_SECTION_TITLE}」节内`
        + '（机器按 quote 在文件里的实际行定位，不看 line 字段）')
    }
  }
  return problems
}

/**
 * 判决书的信封问题清单（纯函数：不读盘、不写盘、不改入参）。
 *
 * @param {unknown} report `JSON.parse` 之后的判决书
 * @param {{checkScope: {chapter?: string[], book?: string[]}, readText?: (file: string) => (string|null),
 *   chapterPoints?: string[], chapterFileRel?: string, legacyBook?: boolean}} context
 *   `checkScope` ＝ 体裁包机器面那一格；`readText(file)` 返回书夹内那份证据文件的正文（读不到回 `null`）；
 *   `chapterPoints` ＝ 该章 `outline.chapters[n-1].points`（章级 coverage 的期望点集）；
 *   `chapterFileRel` ＝ 该章正文的书夹相对路径（给了就只认**这一份文件**里的「讲什么」节）；
 *   `legacyBook` ＝ 这本书按老契约签名（旧书不跑 coverage，⛔ 不追溯）。
 * @returns {{problems: string[], lineDrift: Array<{key: string, file: string, line: number, quote: string, actualLine: number}>}}
 *   `problems` 非空＝拒收；`lineDrift` 非空但 `problems` 为空＝**放行并记读数**。
 */
export function auditVerdictProblems(report, context = {}) {
  const problems = []
  const lineDrift = []
  if (!isPlainObject(report)) {
    return { problems: ['判决书顶层不是对象（要 {unit, chapter?, items}）'], lineDrift }
  }
  const unit = report.unit
  if (!AUDIT_VERDICT_UNITS.includes(unit)) {
    return { problems: [`unit 必须是 chapter 或 book（实得 ${JSON.stringify(unit)}）`], lineDrift }
  }
  // ① 单元与章号：chapter 单必须有整数 chapter，book 单不许有。
  if (unit === 'chapter') {
    if (!Number.isSafeInteger(report.chapter) || report.chapter < 1) {
      problems.push(`chapter 单必须有整数 chapter（1 起；实得 ${JSON.stringify(report.chapter)}）`)
    }
  } else if (Object.prototype.hasOwnProperty.call(report, 'chapter')) {
    problems.push('book 单不许有 chapter 字段（全书没有章号）')
  }
  const checkScope = isPlainObject(context.checkScope) ? context.checkScope : null
  const scope = checkScope === null ? undefined : checkScope[unit]
  if (!Array.isArray(scope)) {
    problems.push(`包的 checkScope 里没有 ${unit} 这一桶（判决书该判哪几键无从查起——先修包的机器面）`)
    return { problems, lineDrift }
  }
  const expected = scope.filter((key) => typeof key === 'string' && key !== '')
  const items = report.items
  if (!Array.isArray(items) || items.length === 0) {
    problems.push('items 得是非空数组（一 key 一行）')
    return { problems, lineDrift }
  }
  // ② 键集合：逐字等于 checkScope[unit]；同一 key 两行＝坏。
  const counts = new Map()
  for (const [index, item] of items.entries()) {
    if (!isPlainObject(item)) {
      problems.push(`items 第 ${index + 1} 行不是对象（要 {key, verdict, evidence}）`)
      continue
    }
    if (typeof item.key !== 'string' || item.key.trim() === '') {
      problems.push(`items 第 ${index + 1} 行没有非空字符串 key`)
      continue
    }
    counts.set(item.key, (counts.get(item.key) ?? 0) + 1)
    if (!expected.includes(item.key)) {
      problems.push(`判决书多出本单元不该判的 key：「${item.key}」（本单元只判：${expected.join('、') || '（无）'}）`)
    }
  }
  for (const [key, count] of counts) {
    if (count > 1) problems.push(`同一个 key 报了两行：「${key}」（一 key 一行）`)
  }
  const missing = expected.filter((key) => !counts.has(key))
  if (missing.length > 0) {
    problems.push(`判决书缺本单元该判的 key：${missing.join('、')}（本单元只判：${expected.join('、') || '（无）'}）`)
  }
  // ③④ 逐条：verdict 闭集、证据在场、证据逐字整行、line 只记漂移。
  const readText = typeof context.readText === 'function' ? context.readText : null
  for (const [index, item] of items.entries()) {
    if (!isPlainObject(item) || typeof item.key !== 'string' || item.key.trim() === '') continue
    const key = item.key
    const verdict = item.verdict
    if (!AUDIT_VERDICT_VALUES.includes(verdict)) {
      problems.push(`「${key}」的 verdict 不在闭集 {pass, fail, uncertain}（实得 ${JSON.stringify(verdict)}）`)
      continue
    }
    if (verdict === 'uncertain' && (typeof item.reason !== 'string' || item.reason.trim() === '')) {
      problems.push(`uncertain 必须写 reason（「${key}」没写）`)
    }
    const evidence = Array.isArray(item.evidence) ? item.evidence : []
    if ((verdict === 'pass' || verdict === 'fail') && evidence.length === 0) {
      problems.push(`${verdict} 至少要一条${verdict === 'fail' ? '反例' : ''} evidence（证据；「${key}」没有）`)
    }
    for (const [at, row] of evidence.entries()) {
      const where = `「${key}」的第 ${at + 1} 条 evidence`
      const checked = evidenceProblems(row, where, { readText, lineDrift, key })
      problems.push(...checked.problems)
    }
  }
  // ⑥ `coverage`（只章级；旧书签名整段跳过——⛔ 不追溯）。
  if (unit === 'chapter' && context.legacyBook !== true) {
    const chapterPoints = Array.isArray(context.chapterPoints)
      ? context.chapterPoints.filter((point) => typeof point === 'string' && point.trim() !== '')
      : []
    problems.push(...coverageProblems(report.coverage, chapterPoints, {
      readText,
      lineDrift,
      chapterFileRel: typeof context.chapterFileRel === 'string' ? context.chapterFileRel : null,
    }))
  }
  return { problems, lineDrift }
}
