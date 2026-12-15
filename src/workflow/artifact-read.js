/**
 * 只读产物工具的核心。
 *
 * ## 它接住哪三类站内读盘动作
 *
 * 1. **列**：给定阶段（或书内某个目录），列出该站产物的书夹相对路径、字节数、在不在。
 *    目录只读一层，⛔ 不递归整盘；每一条都先过书夹边界判定。
 * 2. **按锚点读**：给定文件 ＋ 小节标题/锚点，只回那一段（含 1 基行号区间）。
 *    Markdown 按标题层级切；JSON 按点号路径取值（行号给顶层键那一块，够用时就不必再写 python）。
 *    锚点找不到回**空段**，不回整篇；文件不在回 `{ found:false, reason:'missing' }`，不抛。
 * 3. **校验形状**：对已知产物（分片／审计／outline／style-spec／正文／前言）给
 *    「在不在、空不空、必带节有没有、JSON 解不解得开」的布尔读数，外加字数/行数读数。
 *    ⛔ 不判内容质量：这里没有「写得好不好」这一档。
 *
 * ## 边界（这是本票最要紧的那一半）
 *
 * - 所有路径必须是**书夹相对路径**。`..` 段、绝对路径、盘符路径一律在词法层拒；
 *   已存在的落点再按 `realpathSync` 判一次，符号链接逃逸到书夹外同样拒。
 * - 尚不存在的落点按**最近已存在的祖先**做第二道（`path-guard.js` 落点协议里写明的那种做法）。
 * - 本模块**只 import 读用的 fs 函数**，没有任何写/删/改名的调用；工具本身也不发写请求。
 *
 * ## 它不证明什么
 *
 * - 不证明站卡／派单已经改用它；那要在真机上取调用数（本票只做工具面与判据）。
 * - 不证明读到的内容对——只证明「那一段/那一块在不在、形状能不能认」。
 * - 不证明符号链接在 Windows 上同样被拒——判据跑在当前平台；路径判定本体是跨平台的。
 */
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { dirname, isAbsolute, join, resolve } from 'node:path'

import { isWithin } from '../path-guard.js'
import { escapeRegExpLiteral } from '../regex-text.js'
import {
  CHAPTER_SHARD_DIR_REL,
  PROPOSAL_DIR_REL,
  countHanzi,
  manifestRowsFor,
  parseChapterShardName,
  productFamilyPath,
  auditRel,
  chapterRel,
  chapterShardRel,
  outlineRel,
  posixSlashes,
  prefaceRel,
  styleSpecMissingSections,
  styleSpecRequiredSections,
} from '../domain-rules.js'

/** 三个阶段各看哪些产物族。 */
export const STAGE_ARTIFACT_FAMILIES = Object.freeze({
  explore: Object.freeze(['探查报告', '知识地图', '细目', '知识地图分片', '材料判定']),
  goal: Object.freeze(['探查报告', '知识地图', '应用目标']),
  gate: Object.freeze([]),
  outline: Object.freeze(['知识地图', '探查报告', '章节安排']),
  gold: Object.freeze(['章节安排', '章节正文', '章节正文分片', '章审计']),
  chapters: Object.freeze(['写作规范', '章节安排', '章节正文', '章节正文分片', '章审计']),
  merge: Object.freeze(['章节安排', '成品', '前言', '跨章审计']),
  final: Object.freeze(['成品', '报告']),
})

/** `check` 认得的产物种类。 */
export const CHECK_KINDS = Object.freeze(['shard', 'audit', 'outline', 'style-spec', 'chapter', 'preface'])

/** 越界/非法路径的错误码：调用方（工具面／判据）只认这个码，不靠文案。 */
export const ARTIFACT_PATH_ERROR = 'ARTIFACT_PATH_OUTSIDE'

/** 目录族的尾串。⛔ 不写成字面量 `斜杠星`：仓里的注释剥离器看不懂字符串里的那种两字序列。 */
const DIR_GLOB_SUFFIX = '/' + '*'

function pathError(message) {
  const error = new Error(message)
  error.code = ARTIFACT_PATH_ERROR
  return error
}

/**
 * 书夹相对路径的**词法**收窄：`..` 段、绝对路径、盘符路径一律拒。
 *
 * ⚠️ 这一步先于 HTTP 也能跑（工具面用它做错参早退）；但它**不碰盘**，
 * 「符号链接逃逸」要等 {@link resolveInsideBook} 对真实落点再判一次。
 *
 * @param {unknown} value
 * @returns {string} 归一后的书夹相对路径
 */
export function normalizeBookRel(value) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw pathError('路径必须是本书夹内的相对路径（不能为空）')
  }
  const raw = posixSlashes(value.trim())
  if (raw.startsWith('/') || raw.startsWith('//') || isAbsolute(raw) || /^[A-Za-z]:\//u.test(raw)) {
    throw pathError(`路径越界：${value} 是绝对路径；只收本书夹内的相对路径`)
  }
  const segments = raw.split('/')
  if (segments.includes('..')) {
    throw pathError(`路径越界：${value} 带 .. 段；只收本书夹内的相对路径`)
  }
  const clean = segments.filter((segment) => segment !== '' && segment !== '.').join('/')
  if (clean === '') throw pathError('路径不能指向书夹根')
  return clean
}

/** 两份路径的规范化形态：`realpath` 之后判「在不在书夹里」。 */
function realBookRoot(bookDir) {
  if (typeof bookDir !== 'string' || bookDir === '') throw new Error('拿不到这本书的书夹目录')
  const root = realpathSync(bookDir)
  if (!statSync(root).isDirectory()) throw new Error(`书夹不是目录：${bookDir}`)
  return root
}

/**
 * 书夹相对路径 → 绝对落点，并做**两道**越界判定。
 *
 * 第一道：`resolve` 归一后按字符串判；第二道：对已存在落点（或最近已存在祖先）做 `realpath` 再判。
 * 第二道是符号链接逃逸的唯一防线——第一道只看名字。
 *
 * @param {string} bookDir 书夹绝对路径（可以是符号链接，内部先化成 realpath）
 * @param {string} rel 书夹相对路径（用户可造）
 * @returns {string} 可安全读的绝对路径（文件可能尚不存在）
 */
export function resolveInsideBook(bookDir, rel) {
  const root = realBookRoot(bookDir)
  const clean = normalizeBookRel(rel)
  const target = resolve(root, clean)
  if (!isWithin(root, target)) {
    throw pathError(`路径越界：${rel} 落在书夹之外`)
  }
  let probe = target
  while (!existsSync(probe)) {
    const parent = dirname(probe)
    if (parent === probe) break
    probe = parent
  }
  if (!isWithin(root, realpathSync(probe))) {
    throw pathError(`路径越界：${rel} 的真实落点（符号链接解开后）在书夹之外`)
  }
  if (existsSync(target)) {
    if (!isWithin(root, realpathSync(target))) {
      throw pathError(`路径越界：${rel} 的真实落点（符号链接解开后）在书夹之外`)
    }
    return realpathSync(target)
  }
  return target
}

/** 按盘上签名判这本书的契约代：有 `书.json` 是新契约，否则按老契约。 */
export function contractOfBookDir(bookDir) {
  try {
    return existsSync(join(bookDir, '书.json')) ? 'new' : 'legacy'
  } catch {
    return 'legacy'
  }
}

function sortRows(rows) {
  return rows.sort((left, right) => (left.path < right.path ? -1 : left.path > right.path ? 1 : 0))
}

function fileRow(root, rel) {
  const clean = normalizeBookRel(rel)
  const abs = resolveInsideBook(root, clean)
  let stat
  try {
    stat = statSync(abs)
  } catch {
    return { path: clean, type: null, exists: false, size: null }
  }
  const type = stat.isDirectory() ? 'dir' : stat.isFile() ? 'file' : 'other'
  return {
    path: clean,
    type,
    exists: true,
    size: type === 'file' ? stat.size : null,
    ...(type === 'dir' ? { entries: safeReaddir(abs)?.length ?? 0 } : {}),
  }
}

function safeReaddir(abs) {
  try {
    return readdirSync(abs).sort()
  } catch {
    return null
  }
}

/** 符号链接逃逸的占位行（三个列目录点共用这一份形状）。 */
function escapedRow(path) {
  return { path, type: 'symlink', exists: false, size: null, escaped: true }
}

/**
 * `fileRow()` 的「逃逸照实列、别的错误照抛」包装。
 *
 * 三个列目录点（根、单层目录、模板目录）原先各写一遍同一个 `catch ARTIFACT_PATH_ERROR`；
 * 收成这一处之后，`escaped:true` 的行形状只在这里定义。
 */
function safeFileRow(root, path) {
  try {
    return fileRow(root, path)
  } catch (error) {
    if (error?.code === ARTIFACT_PATH_ERROR) return escapedRow(path)
    throw error
  }
}

function listRoot(root) {
  const names = safeReaddir(root)
  if (names === null) return []
  return sortRows(names.map((name) => safeFileRow(root, name)))
}

function listSinglePath(root, rel) {
  const clean = normalizeBookRel(rel)
  const abs = resolveInsideBook(root, clean)
  let stat
  try {
    stat = statSync(abs)
  } catch {
    return [{ path: clean, type: null, exists: false, size: null }]
  }
  if (!stat.isDirectory()) return [fileRow(root, clean)]
  const names = safeReaddir(abs) ?? []
  const rows = [{ path: clean, type: 'dir', exists: true, size: null, entries: names.length }]
  for (const name of names) rows.push(safeFileRow(root, `${clean}/${name}`))
  return sortRows(rows)
}

function isChapterTemplate(template) {
  return /chapter-\{n\}|第\{n\}章|audit-\{n\}/u.test(template)
}

function withChapterNumber(template, chapter) {
  return template.replace(/\{n\}/gu, String(Number(chapter)).padStart(2, '0'))
}

/**
 * 阶段 → 该站产物的**声明路径**。路径全部从产物清单那一份派生（`manifestRowsFor`），
 * ⛔ 不在这里手写 `工作区/chapter-NN.md` 之类的第二份模板。
 *
 * @param {string} stage 阶段名
 * @param {{contract?: 'new'|'legacy', bookName?: string}} options
 * @returns {string[]} 书夹相对路径；目录族以 `/*` 结尾、序号族带 `{n}`
 */
export function stageArtifactTemplates(stage, { contract = 'legacy', bookName = '' } = {}) {
  if (!Object.prototype.hasOwnProperty.call(STAGE_ARTIFACT_FAMILIES, stage)) {
    throw new Error(`list 的 stage 不认识：${stage}（只能是 ${Object.keys(STAGE_ARTIFACT_FAMILIES).join('|')}）`)
  }
  if (stage === 'gate') return [`${PROPOSAL_DIR_REL}${DIR_GLOB_SUFFIX}`]
  const familyNames = STAGE_ARTIFACT_FAMILIES[stage]
  // ⚠️ 列**声明路径**时按有源那一档取：无源书也要能列出「这一族本该在哪」，
  // 由 exists 回 false，⛔ 不因为 onlyWhen 过滤掉整族而抛。
  const rows = manifestRowsFor({ hasSources: true }, { contract, bookName })
  const byFamily = new Map(rows.filter((row) => row.scope !== 'reference').map((row) => [row.family, row]))
  const templates = []
  for (const family of familyNames) {
    const row = byFamily.get(family)
    if (row === undefined) throw new Error(`产物清单里没有「${family}」这一族`)
    if (!templates.includes(row.path)) templates.push(row.path)
  }
  return templates
}

function listTemplate(root, template, { chapter = null } = {}) {
  if (template.endsWith(DIR_GLOB_SUFFIX)) {
    const dirRel = template.slice(0, -DIR_GLOB_SUFFIX.length)
    const abs = resolveInsideBook(root, dirRel)
    const names = safeReaddir(abs)
    if (names === null) return [{ path: normalizeBookRel(dirRel), type: 'dir', exists: false, size: null }]
    const selected = chapter !== null && dirRel === CHAPTER_SHARD_DIR_REL
      ? names.filter((name) => parseChapterShardName(name)?.n === Number(chapter))
      : names
    const rows = [{ path: normalizeBookRel(dirRel), type: 'dir', exists: true, size: null, entries: selected.length }]
    for (const name of selected) rows.push(safeFileRow(root, `${dirRel}/${name}`))
    return sortRows(rows)
  }
  if (template.includes('{n}')) {
    if (chapter !== null && isChapterTemplate(template)) {
      return [fileRow(root, withChapterNumber(template, chapter))]
    }
    const parent = template.slice(0, template.lastIndexOf('/'))
    const pattern = new RegExp(`^${escapeRegExpLiteral(template.slice(parent.length + 1)).replace(/\\\{n\\\}/gu, '(\\d+)')}$`, 'u')
    const abs = resolveInsideBook(root, parent)
    const names = safeReaddir(abs) ?? []
    const matched = names.filter((name) => pattern.test(name))
    if (matched.length === 0) {
      return [{ path: normalizeBookRel(template), type: null, exists: false, size: null }]
    }
    return sortRows(matched.map((name) => fileRow(root, `${parent}/${name}`)))
  }
  return [fileRow(root, template)]
}

/**
 * 列产物。
 *
 * @param {{bookDir: string, contract?: string, bookName?: string}} book
 * @param {{stage?: string|null, path?: string|null, chapter?: number|null}} query
 * @returns {{action: 'list', scope: {stage: string|null, path: string|null}, artifacts: object[], missing: string[]}}
 */
export function listArtifacts(book, { stage = null, path = null, chapter = null } = {}) {
  const root = realBookRoot(book?.bookDir)
  const chapterNumber = Number.isSafeInteger(Number(chapter)) && Number(chapter) >= 1 ? Number(chapter) : null
  let artifacts
  if (path !== null && path !== undefined && path !== '') {
    artifacts = listSinglePath(root, String(path))
  } else if (stage !== null && stage !== undefined && stage !== '') {
    const templates = stageArtifactTemplates(String(stage), {
      contract: book?.contract === 'new' ? 'new' : 'legacy',
      bookName: typeof book?.bookName === 'string' ? book.bookName : '',
    })
    const seen = new Map()
    for (const template of templates) {
      for (const row of listTemplate(root, template, { chapter: chapterNumber })) {
        if (!seen.has(row.path)) seen.set(row.path, row)
      }
    }
    artifacts = sortRows([...seen.values()])
  } else {
    artifacts = listRoot(root)
  }
  return {
    action: 'list',
    scope: { stage: stage ?? null, path: path ?? null },
    artifacts,
    missing: artifacts.filter((row) => row.exists !== true).map((row) => row.path),
  }
}

/** 去掉锚点前面的 `#` 与空白；查询用同一套归一。 */
function normalizeAnchor(anchor) {
  return String(anchor ?? '').trim().replace(/^#+/u, '').trim()
}

function slugifyHeading(title) {
  return normalizeAnchor(title)
    .toLowerCase()
    .replace(/[^\p{Letter}\p{Number}]+/gu, '-')
    .replace(/^-+|-+$/gu, '')
}

function findMarkdownSection(lines, anchor) {
  const wanted = normalizeAnchor(anchor)
  if (wanted === '') return null
  const headings = []
  for (let index = 0; index < lines.length; index += 1) {
    const match = /^(#{1,6})\s+(.+?)\s*#*\s*$/u.exec(lines[index])
    if (match !== null) headings.push({ line: index, level: match[1].length, title: match[2].trim() })
  }
  const lowered = wanted.toLowerCase()
  const chosen = headings.find((heading) => normalizeAnchor(heading.title).toLowerCase() === lowered)
    ?? headings.find((heading) => normalizeAnchor(heading.title).toLowerCase().includes(lowered))
    ?? headings.find((heading) => slugifyHeading(heading.title) === lowered)
  if (chosen === undefined) return null
  let end = lines.length
  for (const heading of headings) {
    if (heading.line > chosen.line && heading.level <= chosen.level) { end = heading.line; break }
  }
  while (end > chosen.line + 1 && lines[end - 1].trim() === '') end -= 1
  return {
    text: lines.slice(chosen.line, end).join('\n'),
    fromLine: chosen.line + 1,
    toLine: end,
  }
}

function jsonValueAt(value, anchor) {
  const raw = normalizeAnchor(anchor).replace(/^\$?\.?/u, '').replace(/\[(\d+)\]/gu, '.$1')
  const segments = raw.split('.').map((segment) => segment.trim()).filter((segment) => segment !== '')
  if (segments.length === 0) return { found: false }
  let current = value
  for (const segment of segments) {
    if (Array.isArray(current) && /^\d+$/u.test(segment)) {
      const index = Number(segment)
      if (index < 0 || index >= current.length) return { found: false }
      current = current[index]
      continue
    }
    if (current !== null && typeof current === 'object' && Object.prototype.hasOwnProperty.call(current, segment)) {
      current = current[segment]
      continue
    }
    return { found: false }
  }
  return { found: true, value: current }
}

function jsonLineRange(lines, firstKey) {
  if (typeof firstKey !== 'string' || firstKey === '') return { fromLine: null, toLine: null }
  const pattern = new RegExp(`^(\\s*)"${escapeRegExpLiteral(firstKey)}"\\s*:`, 'u')
  let start = -1
  let indent = ''
  for (let index = 0; index < lines.length; index += 1) {
    const match = pattern.exec(lines[index])
    if (match !== null) { start = index; indent = match[1]; break }
  }
  if (start < 0) return { fromLine: null, toLine: null }
  let end = lines.length
  const sibling = /^(\s*)"[^"]+"\s*:/u
  for (let index = start + 1; index < lines.length; index += 1) {
    const match = sibling.exec(lines[index])
    if (match !== null && match[1].length <= indent.length) { end = index; break }
  }
  return { fromLine: start + 1, toLine: end }
}

/**
 * 按锚点读一段。
 *
 * @param {{bookDir: string}} book
 * @param {string} rel 书夹相对路径
 * @param {string} anchor 小节标题/锚点（Markdown 标题文本或 JSON 点号路径）
 * @returns {{path: string, anchor: string, found: boolean, reason: string|null, fromLine: number|null, toLine: number|null, lines: number, totalLines: number, text: string}}
 */
export function readArtifactSection(book, rel, anchor) {
  const clean = normalizeBookRel(rel)
  const absolute = resolveInsideBook(book?.bookDir, clean)
  let stat
  try {
    stat = statSync(absolute)
  } catch {
    return {
      path: clean, anchor: String(anchor ?? ''), found: false, reason: 'missing',
      fromLine: null, toLine: null, lines: 0, totalLines: 0, text: '',
    }
  }
  if (!stat.isFile()) {
    return {
      path: clean, anchor: String(anchor ?? ''), found: false, reason: 'not-a-file',
      fromLine: null, toLine: null, lines: 0, totalLines: 0, text: '',
    }
  }
  const text = readFileSync(absolute, 'utf8')
  const lines = text.split('\n')
  const trimmed = text.trim()
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    let parsed = null
    try { parsed = JSON.parse(text) } catch { parsed = null }
    if (parsed !== null) {
      const hit = jsonValueAt(parsed, anchor)
      if (hit.found) {
        const firstSegment = normalizeAnchor(anchor).replace(/^\$?\.?/u, '').split(/[.\[]/u)[0]
        const range = jsonLineRange(lines, firstSegment)
        const sectionText = JSON.stringify(hit.value, null, 2)
        return {
          path: clean, anchor: String(anchor ?? ''), found: true, reason: null,
          fromLine: range.fromLine, toLine: range.toLine,
          lines: sectionText.split('\n').length, totalLines: lines.length, text: sectionText,
        }
      }
    }
  }
  const section = findMarkdownSection(lines, anchor)
  if (section === null) {
    return {
      path: clean, anchor: String(anchor ?? ''), found: false, reason: 'anchor-not-found',
      fromLine: null, toLine: null, lines: 0, totalLines: lines.length, text: '',
    }
  }
  return {
    path: clean, anchor: String(anchor ?? ''), found: true, reason: null,
    fromLine: section.fromLine, toLine: section.toLine,
    lines: section.toLine - section.fromLine + 1, totalLines: lines.length, text: section.text,
  }
}

function requireChapter(chapter, kind) {
  const n = Number(chapter)
  if (!Number.isSafeInteger(n) || n < 1) throw new Error(`check ${kind} 需要 chapter（第几章，1 基）`)
  return n
}

function checkPath({ kind, path, chapter, shard, contract }) {
  if (path !== null && path !== undefined && path !== '') return normalizeBookRel(String(path))
  switch (kind) {
    case 'shard': {
      const n = requireChapter(chapter, 'shard')
      const m = Number(shard)
      if (!Number.isSafeInteger(m) || m < 1) throw new Error('check shard 需要 shard（分片号，1 基）')
      return chapterShardRel(n, m)
    }
    case 'audit':
      return auditRel(requireChapter(chapter, 'audit'))
    case 'chapter':
      return chapterRel(requireChapter(chapter, 'chapter'), contract === 'new' ? 'new' : 'legacy')
    case 'outline':
      return outlineRel(contract === 'new' ? 'new' : 'legacy')
    case 'style-spec':
      return productFamilyPath('写作规范')
    case 'preface':
      return prefaceRel(contract === 'new' ? 'new' : 'legacy')
    default:
      throw new Error(`check 的 kind 不认识：${kind}（只能是 ${CHECK_KINDS.join('|')}）`)
  }
}

function textStats(text, bytes) {
  return {
    bytes,
    chars: [...text].length,
    lines: text === '' ? 0 : text.split('\n').length,
    hanzi: countHanzi(text),
    headings: (text.match(/^#{1,6}\s+/gmu) ?? []).length,
  }
}

function blankCheck(kind, rel) {
  return {
    action: 'check',
    kind,
    path: rel,
    exists: false,
    nonEmpty: false,
    nonBlank: false,
    checks: {},
    missingSections: [],
    requiredSections: kind === 'style-spec' ? [...styleSpecRequiredSections()] : [],
    stats: null,
    shapeOk: false,
  }
}

/**
 * 校验一份已知产物的**形状**（不是内容质量）。
 *
 * @param {{bookDir: string, contract?: string}} book
 * @param {{kind: string, path?: string|null, chapter?: number|null, shard?: number|null}} query
 * @returns {object}
 */
export function checkArtifact(book, { kind, path = null, chapter = null, shard = null } = {}) {
  if (!CHECK_KINDS.includes(kind)) {
    throw new Error(`check 的 kind 不认识：${kind}（只能是 ${CHECK_KINDS.join('|')}）`)
  }
  const contract = book?.contract === 'new' ? 'new' : 'legacy'
  const rel = checkPath({ kind, path, chapter, shard, contract })
  const absolute = resolveInsideBook(book?.bookDir, rel)
  let stat
  try {
    stat = statSync(absolute)
  } catch {
    return blankCheck(kind, rel)
  }
  if (!stat.isFile()) return blankCheck(kind, rel)
  const text = readFileSync(absolute, 'utf8')
  const nonEmpty = stat.size > 0
  const nonBlank = text.trim() !== ''
  const stats = textStats(text, stat.size)
  const checks = {
    hasHeading: /^#{1,6}\s+/mu.test(text),
    parsedJson: false,
    hasPassed: false,
    hasIssues: false,
    hasChapters: false,
    chaptersNonEmpty: false,
    hasAllRequiredSections: false,
  }
  let missingSections = []
  let requiredSections = []
  if (kind === 'audit' || kind === 'outline') {
    let parsed = null
    try { parsed = JSON.parse(text) } catch { parsed = null }
    checks.parsedJson = parsed !== null && typeof parsed === 'object'
    if (checks.parsedJson && kind === 'audit') {
      checks.hasPassed = typeof parsed.passed === 'boolean'
      checks.hasIssues = Array.isArray(parsed.issues)
    }
    if (checks.parsedJson && kind === 'outline') {
      checks.hasChapters = Array.isArray(parsed.chapters)
      checks.chaptersNonEmpty = checks.hasChapters && parsed.chapters.length > 0
    }
  }
  if (kind === 'style-spec') {
    requiredSections = [...styleSpecRequiredSections()]
    missingSections = styleSpecMissingSections(text)
    checks.hasAllRequiredSections = missingSections.length === 0
  }
  let shapeOk = false
  if (nonBlank) {
    if (kind === 'audit') shapeOk = checks.parsedJson && checks.hasPassed && checks.hasIssues
    else if (kind === 'outline') shapeOk = checks.parsedJson
      ? checks.hasChapters && checks.chaptersNonEmpty
      : checks.hasHeading
    else if (kind === 'style-spec') shapeOk = checks.hasHeading && checks.hasAllRequiredSections
    else shapeOk = checks.hasHeading
  }
  return {
    action: 'check',
    kind,
    path: rel,
    exists: true,
    nonEmpty,
    nonBlank,
    checks,
    missingSections,
    requiredSections,
    stats,
    shapeOk,
  }
}
