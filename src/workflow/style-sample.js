/**
 * 样式样例：**由现有卡拼成、由机器验形状**（ADR-0061 决策 7）。
 *
 * ## 它是什么／不是什么
 *
 * **是**「站 5 用户选卡 → 子 AI 拼一份 600–1000 汉字的样例 → 机器验形状 → 挂回站 5 卡」这一条链的
 * 唯一判据出处：卡面读法、版本号、形状闸（长度／选中卡逐个在场／不抄源）、钉版推导都住这里。
 * **不是**第四种卡资产：选中卡只从三处现有文件来——`references/styles/*.md`（风格包）、
 * `references/patterns/boards.json`（板块卡的身份表）、`references/forms/*.md`（体式）。
 *
 * ## 形状闸的三条判据（每条都给可复算的阈值）
 *
 * 1. **长度 600–1000 汉字**：`countHanzi()`（全仓唯一的汉字计数口径）；中英文标点与 Markdown
 *    标记不计。
 * 2. **选中卡逐个在场**：风格卡与体式卡按 H1、板块卡按 `boards.json` 的 `label`，逐条做**整词**
 *    子串检查（不是模糊匹配）。
 * 3. **不抄源材料原文**：只比汉字。把样例与本章材料小节都归一成纯汉字串，切 12 字滑窗：
 *    ① 命中源材料的 12-gram 占比 ≤ 10%；② 最长逐字重合 < 24 汉字。两条任一越线即判抄源。
 *    ⚠️ 这是**可判阈值**，不是「看着像抄」；它不判「改写得好不好」。
 *
 * ## 钉版语义（只影响未派出的章）
 *
 * 派单带 `样式样例-vN`。某一章一旦被派过（账本里有带 `styleSample.version` 的 `agent-start`），
 * 它从此钉在那一版；**换样例不会改写已派出的章**（也不会重派已写完的章——`nextUnitOf()` 只看
 * 盘上产物）。未派过的章拿最新一版。判据本体是 {@link styleSamplePinOf}（纯函数）。
 *
 * ## 读盘边界
 *
 * 本模块**读盘**（书夹、卡文件、账本），但⛔ 不写盘：写侧在动作层（`actions/gates.js` 的
 * `case 'style-sample'` 记选卡、`actions/chapters.js` 的 `agent-assign` 起子代理）。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import {
  WORK_DIR_NAME,
  convertedSourceRel,
  countHanzi,
  okMaterialShards,
} from '../domain-rules.js'
import { RESOURCES_DIR, readResource } from '../content-lib.js'
import { projectDir, timelinePath, workDir } from './engine/paths.js'

/** 样例文件名前缀（书内 `工作区/样式样例-vN.md`）。 */
export const STYLE_SAMPLE_PREFIX = '样式样例-v'
/** 样例长度的上下限（汉字）。 */
export const STYLE_SAMPLE_MIN_HANZI = 600
export const STYLE_SAMPLE_MAX_HANZI = 1000
/** 抄源判据：12 字滑窗命中占比上限 10%、最长逐字重合上限 24 汉字。 */
export const STYLE_SAMPLE_NGRAM = 12
export const STYLE_SAMPLE_COPY_RATIO_MAX = 0.1
export const STYLE_SAMPLE_COPY_RUN_MAX = 24
/** 交给样例小助手的本章材料小节长度（字符；取转换稿开头这一段，截到段落边界）。 */
export const STYLE_SAMPLE_MATERIAL_CHARS = 1200
/** 三处现有资产的资源根相对目录。 */
const STYLE_DIR = 'references/styles/'
const BOARD_IDENTITY_REL = 'references/patterns/boards.json'
const FORM_DIR = 'references/forms/'

/** 书内样例路径（`工作区/样式样例-vN.md`）。 */
export function styleSampleRel(version) {
  return `${WORK_DIR_NAME}/${STYLE_SAMPLE_PREFIX}${version}.md`
}

/** 从文件名认版次；不是样例文件名 ⇒ `null`。 */
export function styleSampleVersionOf(name) {
  const match = new RegExp(`^${STYLE_SAMPLE_PREFIX}(\\d+)\\.md$`, 'u').exec(String(name ?? ''))
  return match === null ? null : Number(match[1])
}

/** 盘上已有的样例版次（升序）。 */
export function styleSampleVersions(projectId) {
  let names = []
  try { names = readdirSync(workDir(projectId)) } catch { return [] }
  return names.map(styleSampleVersionOf).filter((n) => Number.isSafeInteger(n) && n >= 1).sort((a, b) => a - b)
}

/** 最新一版样例的版次；一份都没有 ⇒ `0`。 */
export function styleSampleLatestVersion(projectId) {
  const versions = styleSampleVersions(projectId)
  return versions.length === 0 ? 0 : versions[versions.length - 1]
}

/** 读某一版样例正文；不在盘 ⇒ `null`。 */
export function readStyleSample(projectId, version) {
  const n = Number(version)
  if (!Number.isSafeInteger(n) || n < 1) return null
  try {
    return {
      version: n,
      rel: styleSampleRel(n),
      text: readFileSync(join(workDir(projectId), `${STYLE_SAMPLE_PREFIX}${n}.md`), 'utf8'),
    }
  } catch {
    return null
  }
}

/** 最新一版样例（没有 ⇒ `null`）。 */
export function latestStyleSample(projectId) {
  return readStyleSample(projectId, styleSampleLatestVersion(projectId))
}

// ── 选中的卡（三种现有资产，⛔ 不造第四种）────────────────────────────────────

/** 卡的 H1（人话名）；读不出 H1 时回文件名去扩展名。 */
function humanNameOf(text, fallback) {
  const match = /^#\s+(.+)$/mu.exec(String(text ?? ''))
  if (match === null) return fallback
  return match[1].trim()
}

/** 一张卡的第一段说明（H1 之后、下一个标题之前的第一行非空文字）。 */
function descriptionOf(text) {
  const lines = String(text ?? '').split('\n')
  let afterHeading = false
  for (const line of lines) {
    if (!afterHeading) {
      if (/^#\s+/u.test(line)) afterHeading = true
      continue
    }
    if (line.trim() === '') continue
    if (/^#{1,6}\s+/u.test(line)) break
    return line.trim()
  }
  return ''
}

/** 从盘上读一张 md 卡的 `{label, description, text, rel}`；读不出 ⇒ `null`。 */
export function readCardAsset(rel) {
  const read = readResource(rel)
  if (!read || read.ok !== true) return null
  const fallback = String(rel).split('/').pop().replace(/\.md$/u, '')
  return { rel, text: read.text, label: humanNameOf(read.text, fallback), description: descriptionOf(read.text) }
}

/** `resources/references/patterns/boards.json` 的身份表（id → label）；读不出 ⇒ 空表。 */
export function readBoardIdentity() {
  const read = readResource(BOARD_IDENTITY_REL)
  if (!read || read.ok !== true) return []
  try {
    const parsed = JSON.parse(read.text)
    return Array.isArray(parsed)
      ? parsed.filter((row) => typeof row?.id === 'string' && typeof row?.label === 'string')
        .map((row) => ({ id: row.id, label: row.label }))
      : []
  } catch {
    return []
  }
}

/** 规范化选卡（只认三格；字符串 trim，boards 去重保序）。 */
export function normalizeStyleSampleSelection(selection) {
  const style = typeof selection?.style === 'string' ? selection.style.trim() : ''
  const form = typeof selection?.form === 'string' ? selection.form.trim() : ''
  const boards = Array.isArray(selection?.boards)
    ? [...new Set(selection.boards.filter((id) => typeof id === 'string' && id.trim() !== '').map((id) => id.trim()))]
    : []
  return { style, form, boards }
}

/** 选卡是否合法：风格／体式各一份且存在，板块至少一张且都在身份表里。 */
export function styleSampleSelectionProblems(projectId, selection) {
  const normalized = normalizeStyleSampleSelection(selection)
  const problems = []
  if (normalized.style === '') problems.push('没选风格卡（references/styles/ 里的一份）')
  else if (readCardAsset(`${STYLE_DIR}${normalized.style}.md`) === null) problems.push(`风格卡「${normalized.style}」在 references/styles/ 里不存在`)
  if (normalized.form === '') problems.push('没选体式卡（references/forms/ 里的一份）')
  else if (readCardAsset(`${FORM_DIR}${normalized.form}.md`) === null) problems.push(`体式卡「${normalized.form}」在 references/forms/ 里不存在`)
  if (normalized.boards.length === 0) problems.push('没选板块卡（至少一张；见 references/patterns/boards.json）')
  const identity = new Map(readBoardIdentity().map((row) => [row.id, row.label]))
  for (const id of normalized.boards) {
    if (!identity.has(id)) problems.push(`板块卡「${id}」在 references/patterns/boards.json 里查不到`)
  }
  return problems
}

/** 选中的卡（带人话名；供样例模板与卡片预览，⛔ 不露 `cyt-*`）。 */
export function styleSampleCardsOf(selection) {
  const normalized = normalizeStyleSampleSelection(selection)
  const cards = []
  const style = normalized.style === '' ? null : readCardAsset(`${STYLE_DIR}${normalized.style}.md`)
  if (style !== null) cards.push({ kind: 'style', id: normalized.style, label: style.label, description: style.description, rel: style.rel, text: style.text })
  const identity = new Map(readBoardIdentity().map((row) => [row.id, row.label]))
  for (const id of normalized.boards) {
    if (!identity.has(id)) continue
    cards.push({ kind: 'board', id, label: identity.get(id), description: '', rel: null, text: '' })
  }
  const form = normalized.form === '' ? null : readCardAsset(`${FORM_DIR}${normalized.form}.md`)
  if (form !== null) cards.push({ kind: 'form', id: normalized.form, label: form.label, description: form.description, rel: form.rel, text: form.text })
  return cards
}

/** 站 5 卡上的可选卡（三组；名字全是 H1／身份表里的人话，⛔ 不出现 `cyt-*`）。 */
export function styleSampleCardOptions() {
  const styles = []
  const forms = []
  // 目录枚举只读仓内资源根（`content-lib.RESOURCES_DIR` 是那一处的唯一出口）。
  for (const name of safeReaddir(join(RESOURCES_DIR, 'references/styles'))) {
    if (!name.endsWith('.md') || name === 'README.md') continue
    const card = readCardAsset(`${STYLE_DIR}${name.replace(/\.md$/u, '')}.md`)
    if (card !== null) styles.push({ id: name.replace(/\.md$/u, ''), label: card.label })
  }
  for (const name of safeReaddir(join(RESOURCES_DIR, 'references/forms'))) {
    if (!name.endsWith('.md') || name === 'README.md') continue
    const card = readCardAsset(`${FORM_DIR}${name.replace(/\.md$/u, '')}.md`)
    if (card !== null) forms.push({ id: name.replace(/\.md$/u, ''), label: card.label })
  }
  return { styles, forms, boards: readBoardIdentity().map((row) => ({ id: row.id, label: row.label })) }
}

function safeReaddir(dir) {
  try { return readdirSync(dir) } catch { return [] }
}

/** 第 2 关结论件（`工作区/决策/05.json`）里的选卡；没拍板／没值 ⇒ 空选。 */
export function styleSampleSelectionFromDecision(projectId) {
  try {
    const record = JSON.parse(readFileSync(join(workDir(projectId), '决策', '05.json'), 'utf8'))
    const values = record?.values
    return normalizeStyleSampleSelection({ style: values?.style, form: values?.form, boards: values?.boards })
  } catch {
    return normalizeStyleSampleSelection(null)
  }
}

/** 本书眼下该用的选卡：用户换卡后记在 `meta.styleSample`；没换过 ⇒ 第 2 关结论件。 */
export function styleSampleSelectionOf(meta, projectId) {
  const fromMeta = meta?.styleSample
  if (fromMeta !== undefined && fromMeta !== null && typeof fromMeta === 'object') {
    return normalizeStyleSampleSelection(fromMeta)
  }
  return styleSampleSelectionFromDecision(projectId)
}

// ── 本章材料小节 ─────────────────────────────────────────────────────────────

/** 从一份转换稿里取「本章材料小节」：开头 N 字符，截到最近的段落边界。 */
export function materialSectionOf(text, limit = STYLE_SAMPLE_MATERIAL_CHARS) {
  const source = String(text ?? '').trim()
  if (source === '') return ''
  if (source.length <= limit) return source
  const head = source.slice(0, limit)
  const cut = head.lastIndexOf('\n\n')
  return (cut > limit / 2 ? head.slice(0, cut) : head).trim()
}

/** 本书底本（没有 `底本` 角色时取第一份 ok 源）的转换稿路径与开头一段。 */
export function styleSampleMaterial(meta, projectId) {
  const sources = okMaterialShards(meta?.sources)
  if (sources.length === 0) return { path: null, text: '', note: '本书没有转换完成的源材料' }
  const chosen = sources.find(({ source }) => source?.role === '底本') ?? sources[0]
  const rel = convertedSourceRel(chosen.source.md)
  try {
    const text = readFileSync(join(projectDir(projectId), ...rel.split('/')), 'utf8')
    return { path: rel, text: materialSectionOf(text), note: null }
  } catch {
    return { path: rel, text: '', note: `转换稿读不出来：${rel}` }
  }
}

// ── 抄源判据（可复算的阈值）──────────────────────────────────────────────────

/** 只留汉字（标点／Markdown 标记／拉丁字母都不参与抄源比较）。 */
export function hanziOnly(text) {
  return String(text ?? '').match(/[\u4e00-\u9fff]/gu)?.join('') ?? ''
}

/** 最长逐字重合的汉字数（滑动窗口 DP；样例 ≤1000、材料小节 ≤1200，成本可接受）。 */
export function longestCommonHanziRun(a, b) {
  const left = hanziOnly(a)
  const right = hanziOnly(b)
  if (left === '' || right === '') return 0
  let previous = new Array(right.length + 1).fill(0)
  let best = 0
  for (let i = 1; i <= left.length; i += 1) {
    const current = new Array(right.length + 1).fill(0)
    for (let j = 1; j <= right.length; j += 1) {
      if (left[i - 1] === right[j - 1]) {
        current[j] = previous[j - 1] + 1
        if (current[j] > best) best = current[j]
      }
    }
    previous = current
  }
  return best
}

/**
 * 抄源读数（机器可复算）。
 *
 * @returns {{ratio: number, matched: number, total: number, longestRun: number, copied: boolean, checked: boolean}}
 */
export function styleSampleCopyReading(sampleText, sourceText) {
  const sample = hanziOnly(sampleText)
  const source = hanziOnly(sourceText)
  const checked = source !== '' && sample !== ''
  if (!checked) return { ratio: 0, matched: 0, total: 0, longestRun: 0, copied: false, checked: false }
  const sourceGrams = new Set()
  for (let i = 0; i + STYLE_SAMPLE_NGRAM <= source.length; i += 1) {
    sourceGrams.add(source.slice(i, i + STYLE_SAMPLE_NGRAM))
  }
  let total = 0
  let matched = 0
  for (let i = 0; i + STYLE_SAMPLE_NGRAM <= sample.length; i += 1) {
    total += 1
    if (sourceGrams.has(sample.slice(i, i + STYLE_SAMPLE_NGRAM))) matched += 1
  }
  const ratio = total === 0 ? 0 : matched / total
  const longestRun = longestCommonHanziRun(sample, source)
  return {
    ratio,
    matched,
    total,
    longestRun,
    copied: ratio > STYLE_SAMPLE_COPY_RATIO_MAX || longestRun >= STYLE_SAMPLE_COPY_RUN_MAX,
    checked: true,
  }
}

// ── 形状闸（唯一的判据本体）─────────────────────────────────────────────────

/**
 * 样例形状判据（真件与坏件喂**同一段**）。
 *
 * @param {string} text 样例正文
 * @param {{selection: object, sourceText?: string, cards?: object[]}} input
 *   `selection` 是选卡；`sourceText` 是本章材料小节（判抄源）；`cards` 可省，省了按 selection 现读。
 * @returns {string[]} 空数组＝过闸
 */
export function styleSampleProblems(text, input = {}) {
  const problems = []
  const body = String(text ?? '')
  if (body.trim() === '') return ['样式样例是空的（空文本上「长度够」恒真）']
  const cards = Array.isArray(input.cards) ? input.cards : styleSampleCardsOf(input.selection)
  if (cards.length === 0) problems.push('选中的卡是空的——样例没法证明它照着哪几张卡写')
  const chars = countHanzi(body)
  if (chars < STYLE_SAMPLE_MIN_HANZI) problems.push(`样例只有 ${chars} 汉字（下限 ${STYLE_SAMPLE_MIN_HANZI}）`)
  if (chars > STYLE_SAMPLE_MAX_HANZI) problems.push(`样例 ${chars} 汉字（上限 ${STYLE_SAMPLE_MAX_HANZI}）`)
  for (const card of cards) {
    if (typeof card?.label !== 'string' || card.label === '') {
      problems.push(`选中的卡「${String(card?.id ?? '?')}」读不出人话名——样例没法逐个核对`)
      continue
    }
    // 体式卡的 H1 带括注（「小说体（Novel）」）：样例里写「小说体」也算认得这张卡——
    // 判据要的是「这张卡被落实了」，不是「括注必须逐字抄上屏」。
    const variants = [card.label, card.label.replace(/（[^）]*）/gu, '').trim()].filter((one) => one !== '')
    if (!variants.some((one) => body.includes(one))) problems.push(`选中卡「${card.label}」没有在样例里出现`)
  }
  const copy = styleSampleCopyReading(body, input.sourceText ?? '')
  if (copy.checked && copy.copied) {
    problems.push(`样例抄了源材料：12 字滑窗命中 ${copy.matched}/${copy.total}（${(copy.ratio * 100).toFixed(1)}%，上限 ${(STYLE_SAMPLE_COPY_RATIO_MAX * 100).toFixed(0)}%），最长逐字重合 ${copy.longestRun} 汉字（上限 <${STYLE_SAMPLE_COPY_RUN_MAX}）`)
  }
  return problems
}

/** 给站 5 卡与动作层用的完整读数（版本、形状问题、选中卡、抄源读数）。 */
export function styleSampleValidation(projectId, meta) {
  const selection = styleSampleSelectionOf(meta, projectId)
  const selectionProblems = styleSampleSelectionProblems(projectId, selection)
  const cards = styleSampleCardsOf(selection)
  const sample = latestStyleSample(projectId)
  const material = styleSampleMaterial(meta, projectId)
  const problems = sample === null
    ? []
    : styleSampleProblems(sample.text, { selection, sourceText: material.text, cards })
  return {
    version: sample?.version ?? null,
    rel: sample?.rel ?? null,
    text: sample?.text ?? '',
    chars: sample === null ? 0 : countHanzi(sample.text),
    selection,
    selectionProblems,
    cards,
    materialPath: material.path,
    materialNote: material.note,
    problems,
    valid: sample !== null && selectionProblems.length === 0 && problems.length === 0,
    copy: sample === null ? null : styleSampleCopyReading(sample.text, material.text),
  }
}

/**
 * 站 5 卡上的预览（人话名；⛔ 不出现 `cyt-*`）。
 *
 * 只发一份摘要 ＋ 全文（`text` 供卡上展开）＋ 三项选卡与候选表；`options` 里的 label 是卡自己的
 * H1／身份表中文名——`cyt-*` 是机器名，界面一个都不该看见（ADR-0049 决策 14）。
 */
export function styleSampleView(projectId, meta) {
  const validation = styleSampleValidation(projectId, meta)
  const summary = validation.text === ''
    ? ''
    : `${[...validation.text.replace(/\s+/gu, ' ').trim()].slice(0, 80).join('')}${[...validation.text].length > 80 ? '…' : ''}`
  return {
    version: validation.version,
    path: validation.rel,
    text: validation.text,
    summary,
    chars: validation.chars,
    valid: validation.valid,
    problems: [...validation.selectionProblems, ...validation.problems],
    selected: validation.selection,
    selectedLabels: validation.cards.map((card) => card.label),
    cards: validation.cards.map((card) => ({ kind: card.kind, id: card.id, label: card.label })),
    options: styleSampleCardOptions(),
    materialPath: validation.materialPath,
  }
}

/**
 * 写作面派单前的那道闸：**最新一版样例存在且不过形状闸 ⇒ 拒派**（驳回重拼由用户换卡／重拼触发，
 * 机器不自己无限重试）；一份样例都没有 ⇒ 不拦（老书照旧按提示词包铁律写）。
 *
 * @returns {string|null} 非空即拒派理由
 */
export function styleSampleGateProblem(projectId, meta) {
  const validation = styleSampleValidation(projectId, meta)
  if (validation.version === null) return null
  const problems = [...validation.selectionProblems, ...validation.problems]
  if (problems.length === 0) return null
  return `样式样例 v${validation.version} 没过形状闸（${problems.join('；')}）——先在站 5 换卡重拼（workbench_act(action=style-sample-rebuild)），`
    + '过闸后再派写作／范例章小助手'
}

// ── 钉版（只影响未派出的章）──────────────────────────────────────────────────

/**
 * 某一章该用哪一版样例：**派过就钉住派单那一刻那一版**，没派过用最新版。
 *
 * @param {{latestVersion: number, dispatched?: Array<{chapter: number, version: number}>, chapter: number}} input
 * @returns {{version: number, pinned: boolean}}
 */
export function styleSamplePinOf({ latestVersion, dispatched = [], chapter } = {}) {
  const latest = Number.isSafeInteger(Number(latestVersion)) && Number(latestVersion) >= 1 ? Number(latestVersion) : 0
  const n = Number(chapter)
  const matches = (Array.isArray(dispatched) ? dispatched : [])
    .filter((row) => Number(row?.chapter) === n && Number.isSafeInteger(Number(row?.version)) && Number(row.version) >= 1)
  if (matches.length > 0) {
    const last = matches[matches.length - 1]
    return { version: Number(last.version), pinned: true }
  }
  return { version: latest === 0 ? 1 : latest, pinned: false }
}

/** 账本里已带样例版次的派单记录（只有 `agent-assign` 那一跳会写 `styleSample.version`）。 */
export function styleSampleDispatches(projectId) {
  let events = []
  try {
    const path = timelinePath(projectId)
    const lines = readFileSync(path, 'utf8').split('\n').filter((line) => line.trim() !== '')
    for (const line of lines) {
      try { events.push(JSON.parse(line)) } catch { /* 单行损坏跳过（与引擎同一口径） */ }
    }
  } catch {
    return []
  }
  return events
    .filter((event) => event?.type === 'textbook/agent-start')
    .map((event) => ({
      chapter: Number(event?.data?.chapter),
      version: Number(event?.data?.styleSample?.version),
    }))
    .filter((row) => Number.isSafeInteger(row.chapter) && row.chapter >= 1 && Number.isSafeInteger(row.version) && row.version >= 1)
}

/** 派单输入：`styleSample` 这一位（读盘在动作层；拼装器只消费当值）。 */
export function readStyleSampleInput(projectId, meta, kind, chapter = null) {
  const latestVersion = styleSampleLatestVersion(projectId)
  const pin = styleSamplePinOf({
    latestVersion,
    dispatched: styleSampleDispatches(projectId),
    chapter: chapter ?? 0,
  })
  const version = pin.version
  const sample = readStyleSample(projectId, version)
  const selection = styleSampleSelectionOf(meta, projectId)
  const cards = styleSampleCardsOf(selection)
  const material = styleSampleMaterial(meta, projectId)
  return {
    version,
    path: styleSampleRel(version),
    latestVersion,
    pinned: pin.pinned,
    available: sample !== null,
    text: sample?.text ?? '',
    selection,
    cards,
    material,
    // 按域管优先级：结构／覆盖／不变量走体式铁律＋写作规范；声音／节奏走风格线 > 样例 > 范例章。
    precedence: '结构／覆盖／不变量：体式铁律＋写作规范；声音／节奏：风格线 > 样式样例 > 范例章（范例章只作声音参考）',
    kind,
  }
}
