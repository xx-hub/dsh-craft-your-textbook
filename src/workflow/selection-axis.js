/**
 * 文海拾贝选材轴（ADR-0070）的**纯判据叶子**：`meta.selection` 的读侧、选材记录
 * （`工作区/选材.json`）的形状与机器校验、有效范围（选中簇 − 人已划掉的）与交办措辞。
 *
 * ## 边界
 *
 * · **做**：纯函数——不读盘、不写盘、不读时钟。读盘那一半住 `selection-record.js` 与
 *   `knowledge-map-exclusions.js`（`readCoverageCollection()` 是唯一读侧入口）；写盘那一半住
 *   `engine.js` 的 `writeSelectionRecord()`（同目录暂存件 + 改名，原子落盘）。
 * · **不做**：⛔ 不写 `knowledge-map.json`、⛔ 不写 `knowledge-map-exclusions.json`、⛔ 不判
 *   「哪一簇才是精华」或分打得对不对（只归 AI，机器只验形状、成员、最高分与 ≤20）。
 *
 * ## 缺省与非法存量值
 *
 * `meta.selection` 缺键 ⇒ `full`（老书一律按整本读，不迁移、不追溯）。闭集复用
 * `form-asset.js` 的 `FORM_SELECTION_VALUES`，⛔ 这里不另抄第二份清单；非法存量值不按
 * `excerpt` 处理（折回 `full`，只有显式合法值 `excerpt` 才进入文海拾贝的闸门）。
 */
import { FORM_SELECTION_VALUES } from '../form-asset.js'
import {
  effectiveKnowledgePoints,
  normalizeKnowledgePointTitle,
  volumeStructureProblems,
} from '../domain-rules.js'
import { isPlainObject } from '../plain-object.js'

/** 选材记录文件名（`工作区/选材.json` 的唯一出处）。 */
export const SELECTION_RECORD_FILE_NAME = '选材.json'
/** 选材记录的书夹相对路径（读侧点名与模板取值用它，⛔ 别在调用点手拼）。 */
export const SELECTION_RECORD_REL = `工作区/${SELECTION_RECORD_FILE_NAME}`

/** 选中簇成员数的机器上限（ADR-0070 决策 1／4；机器只验这一条，不判簇划得好不好）。 */
export const SELECTED_CLUSTER_MAX = 20

/** 选材记录里 AI 交工那份严格 JSON 的顶层字段（机器校验与输出契约共用一份）。 */
export const EXCERPT_PICK_CONTRACT_KEYS = Object.freeze(['selection', 'clusters', 'selectedCluster'])

/**
 * 书的现行选材模式（读侧唯一出口）。
 *
 * 缺键 ⇒ `full`；闭集复用 `FORM_SELECTION_VALUES`（⛔ 不另抄一份清单）；非法存量值不按
 * `excerpt` 处理——折回 `full`。
 *
 * @param {object|null|undefined} meta 书账本
 * @returns {'full'|'excerpt'}
 */
export function selectionOf(meta) {
  const raw = meta?.selection
  if (typeof raw !== 'string' || !FORM_SELECTION_VALUES.includes(raw)) return 'full'
  return raw === 'excerpt' ? 'excerpt' : 'full'
}

/**
 * 选材模式写点的形状问题（请求体写错是 400，⛔ 不静默折成默认值）。
 *
 * @param {unknown} raw 要写入的 `selection`
 * @returns {string|null} 问题串；`null` ＝ 成立
 */
export function selectionValueProblem(raw) {
  if (typeof raw === 'string' && FORM_SELECTION_VALUES.includes(raw)) return null
  return `选材只能是「整本」（full）或「文海拾贝」（excerpt）——收到 ${JSON.stringify(raw)}`
}

/**
 * AI 交回的选材记录（严格 JSON）的机器校验。
 *
 * 机器只验四件（ADR-0070 决策 1／4／7）：形状、成员都在当前知识点图上、选中簇＝候选里分值
 * 最高的那一簇、选中簇成员数不超过 20。⛔ 不判「哪一簇才是精华」。
 *
 * @param {unknown} record 解析后的选材记录对象
 * @param {{knowledgePoints?: unknown[]}} [input] 当前知识点图（合并件的 `knowledgePoints`）
 * @returns {string[]} 逐条点名的问题（空数组＝成立）
 */
export function selectionRecordProblems(record, { knowledgePoints = [] } = {}) {
  if (!isPlainObject(record)) return ['选材记录必须是一个 JSON 对象']
  const problems = []
  if (record.selection !== 'excerpt') {
    problems.push(`选材记录的 selection 必须是 "excerpt"（实为 ${JSON.stringify(record.selection)}）`)
  }
  const mapTitles = new Set()
  for (const point of Array.isArray(knowledgePoints) ? knowledgePoints : []) {
    const key = normalizeKnowledgePointTitle(point?.title)
    if (key !== '') mapTitles.add(key)
  }
  const clusters = Array.isArray(record.clusters) ? record.clusters : null
  if (clusters === null || clusters.length === 0) {
    problems.push('选材记录的 clusters 必须是非空数组（全部候选簇都要交回来）')
    return problems
  }
  const seenIds = new Set()
  const scoreOf = new Map()
  const membersOf = new Map()
  for (let i = 0; i < clusters.length; i += 1) {
    const cluster = clusters[i]
    const where = `clusters[${i}]`
    if (!isPlainObject(cluster)) {
      problems.push(`${where} 不是对象（形状：{id, name, reason, score, members}）`)
      continue
    }
    const id = typeof cluster.id === 'string' ? cluster.id.trim() : ''
    if (id === '') problems.push(`${where}.id 必须是非空字符串（候选簇 id，选中簇按它指回）`)
    else if (seenIds.has(id)) problems.push(`${where}.id「${id}」重复——每个候选簇的 id 要唯一`)
    else seenIds.add(id)
    if (typeof cluster.name !== 'string' || cluster.name.trim() === '') {
      problems.push(`${where}.name 必须是非空字符串（簇名）`)
    }
    if (typeof cluster.reason !== 'string' || cluster.reason.trim() === '') {
      problems.push(`${where}.reason 必须是非空字符串（这一簇的一句理由）`)
    }
    if (typeof cluster.score !== 'number' || !Number.isFinite(cluster.score)) {
      problems.push(`${where}.score 必须是一个有限的数（机器只验它是数，不判分打得对不对；实为 ${JSON.stringify(cluster.score)}）`)
    }
    const members = Array.isArray(cluster.members) ? cluster.members : null
    if (members === null || members.length === 0) {
      problems.push(`${where}.members 必须是非空的 title 字符串数组（只用当前知识点图上已有的 title 原词）`)
    } else {
      const names = []
      for (let j = 0; j < members.length; j += 1) {
        const raw = members[j]
        if (typeof raw !== 'string' || raw.trim() === '') {
          problems.push(`${where}.members[${j}] 必须是非空 title 字符串（实为 ${JSON.stringify(raw)}）`)
          continue
        }
        const trimmed = raw.trim()
        names.push(trimmed)
        const key = normalizeKnowledgePointTitle(trimmed)
        if (key === '' || !mapTitles.has(key)) {
          problems.push(`${where}.members[${j}]「${trimmed}」不在当前知识点图上（成员必须逐字取图上已有 title）`)
        }
      }
      membersOf.set(id, names)
    }
    if (id !== '' && typeof cluster.score === 'number' && Number.isFinite(cluster.score)) {
      scoreOf.set(id, cluster.score)
    } else if (id !== '') {
      scoreOf.set(id, null)
    }
  }
  const selected = typeof record.selectedCluster === 'string' ? record.selectedCluster.trim() : ''
  if (selected === '') {
    problems.push('选材记录的 selectedCluster 必须是非空字符串（选中簇的 id）')
    return problems
  }
  if (!seenIds.has(selected)) {
    problems.push(`selectedCluster「${selected}」不是候选簇里的 id（候选：${[...seenIds].join('、') || '（无）'}）`)
    return problems
  }
  const selectedScore = scoreOf.get(selected)
  if (typeof selectedScore === 'number' && Number.isFinite(selectedScore)) {
    for (const [id, score] of scoreOf) {
      if (id === selected || typeof score !== 'number' || !Number.isFinite(score)) continue
      if (score > selectedScore) {
        problems.push(`选中的簇「${selected}」不是候选里分值最高的：它 ${selectedScore}，簇「${id}」是 ${score}`)
        break
      }
    }
  } else {
    problems.push(`选中簇「${selected}」的 score 不是有效的数——机器没法确认它就是最高分那一簇`)
  }
  const selectedMembers = membersOf.get(selected)
  if (Array.isArray(selectedMembers) && selectedMembers.length > SELECTED_CLUSTER_MAX) {
    problems.push(`选中簇「${selected}」有 ${selectedMembers.length} 个成员，超过上限 ${SELECTED_CLUSTER_MAX}（只造精华，最多挑 ${SELECTED_CLUSTER_MAX} 个知识点）`)
  }
  return problems
}

/**
 * 选材记录 + 读盘结果 → 选材轴问题清单（`selection !== 'excerpt'` 时恒空——老书不触发）。
 *
 * @param {'full'|'excerpt'} selection `selectionOf(meta)` 的结果
 * @param {{recordRead?: {present?: boolean, problems?: string[], record?: unknown}|null, knowledgePoints?: unknown[]}} [input]
 * @returns {string[]}
 */
export function selectionAxisProblems(selection, { recordRead = null, knowledgePoints = [] } = {}) {
  if (selection !== 'excerpt') return []
  const read = recordRead ?? { present: false, problems: [], record: null }
  if (read.present !== true) {
    return [`${SELECTION_RECORD_REL} 缺失（选材是文海拾贝时必须有这份选材记录：先选一簇精华再往下走）`]
  }
  const readProblems = Array.isArray(read.problems) ? read.problems : []
  if (readProblems.length > 0) return readProblems
  const shapeProblems = selectionRecordProblems(read.record, { knowledgePoints })
  if (shapeProblems.length > 0) {
    return shapeProblems.map((problem) => `${SELECTION_RECORD_REL}：${problem}`)
  }
  return []
}

/** 选中簇在当前知识点图上的那一批知识点条目（原样条目、保持图序）。 */
export function selectionScopePoints(record, knowledgePoints) {
  const selectedId = record?.selectedCluster
  const cluster = Array.isArray(record?.clusters)
    ? record.clusters.find((row) => row?.id === selectedId)
    : null
  if (cluster === null || cluster === undefined) return []
  const keys = new Set()
  for (const raw of Array.isArray(cluster.members) ? cluster.members : []) {
    const key = normalizeKnowledgePointTitle(raw)
    if (key !== '') keys.add(key)
  }
  const points = Array.isArray(knowledgePoints) ? knowledgePoints : []
  return points.filter((point) => keys.has(normalizeKnowledgePointTitle(point?.title)))
}

/**
 * 有效范围（唯一判据）：`excerpt` ＝ 选中簇 − 人已划掉的（仍然算数的剔除）；`full` ＝ 全量 − 人已划掉的。
 * 覆盖闸门、教学点预算与交办都只喂这一份（`effectiveKnowledgePoints` 的减法规则一个字不动）。
 *
 * @param {'full'|'excerpt'} selection
 * @param {{points?: unknown[], record?: unknown, live?: unknown[]}} input
 * @returns {unknown[]}
 */
export function effectiveSelectionPoints(selection, { points = [], record = null, live = [] } = {}) {
  const all = Array.isArray(points) ? points : []
  const liveRows = Array.isArray(live) ? live : []
  if (selection !== 'excerpt') return effectiveKnowledgePoints(all, liveRows)
  if (selectionRecordProblems(record, { knowledgePoints: all }).length > 0) return []
  return effectiveKnowledgePoints(selectionScopePoints(record, all), liveRows)
}

/**
 * 交办注入那一行（ADR-0070 决策 7 的第二处）：只在 `excerpt` 书上下发；整本返回 `null`。
 *
 * @param {{selection?: 'full'|'excerpt', record?: unknown, effectiveTitles?: string[]}} [input]
 * @returns {string|null}
 */
export function selectionAxisLineOf({ selection = 'full', record = null, effectiveTitles = null } = {}) {
  if (selection !== 'excerpt') return null
  const selectedId = record?.selectedCluster
  const cluster = Array.isArray(record?.clusters)
    ? record.clusters.find((row) => row?.id === selectedId)
    : null
  const name = typeof cluster?.name === 'string' && cluster.name.trim() !== '' ? cluster.name.trim() : ''
  const reason = typeof cluster?.reason === 'string' && cluster.reason.trim() !== '' ? cluster.reason.trim() : ''
  const titles = Array.isArray(effectiveTitles)
    ? effectiveTitles.filter((title) => typeof title === 'string' && title.trim() !== '')
    : (Array.isArray(cluster?.members) ? cluster.members : []).filter((title) => typeof title === 'string' && title.trim() !== '')
  let line = '- 本书选材＝文海拾贝：范围＝选中簇，只造一章。'
  if (name !== '') line += `选中簇「${name}」${reason === '' ? '' : `：${reason}`}`
  if (titles.length > 0) {
    line += `${name === '' ? '' : '；'}有效范围（选中簇 − 人已划掉的）${titles.length} 个知识点：${titles.join('、')}`
  }
  return line
}

/** 选材判簇的输出契约 JSON 对象（模板槽与值块共用一份字段名）。 */
export function excerptPickContractObject() {
  return {
    selection: 'excerpt',
    clusters: [
      { id: 'c1', name: '簇名', reason: '这一簇的一句理由', score: 0, members: ['知识点 title'] },
    ],
    selectedCluster: 'c1',
  }
}

/** 输出契约 JSON 的紧凑单行（值块那一行用）。 */
export function excerptPickContractLine() {
  return JSON.stringify(excerptPickContractObject())
}

/** 输出契约 JSON 的漂亮多行（模板槽 `{{输出契约JSON}}` 用）。 */
export function excerptPickContractJson() {
  return JSON.stringify(excerptPickContractObject(), null, 2)
}

/**
 * 从宿主的结算 `output`（`ContentBlock[]`）里取**最后一个可解析的 ```json 围栏对象**。
 * 解析不出／不是对象 ⇒ `null`（由调用方按「这一路没交」或形状问题处理，⛔ 不静默编一份）。
 *
 * @param {unknown} output
 * @returns {object|null}
 */
export function selectionPickFromOutput(output) {
  const blocks = Array.isArray(output) ? output : []
  const text = blocks
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n')
  const bodies = [...text.matchAll(/```json\s*\n([\s\S]*?)```/gu)].map((match) => match[1])
  for (let i = bodies.length - 1; i >= 0; i -= 1) {
    try {
      const parsed = JSON.parse(bodies[i])
      if (isPlainObject(parsed)) return parsed
    } catch { /* 这一格不是 JSON：接着看前一格 */ }
  }
  return null
}

/**
 * 第 3 关（站 6）拍板值对 `excerpt` 书的硬规则（ADR-0070 决策 2／5）：只造一章、
 * `chapters === 1`、`volumes` 恰好一卷覆盖 1..1。
 *
 * @param {unknown} values 第 3 关的 `values`
 * @returns {string[]} 问题串（空数组＝成立）
 */
export function excerptThirdGateProblems(values) {
  if (!isPlainObject(values)) {
    return ['选材是文海拾贝时只造一章：第 3 关必须带结构化值 values{chapters:1, volumes:[{name,from:1,to:1}]}']
  }
  const problems = []
  if (values.chapters !== 1) {
    problems.push(`选材是文海拾贝时只造一章：第 3 关的 values.chapters 必须是 1（实为 ${JSON.stringify(values.chapters)}）`)
  }
  if (!Array.isArray(values.volumes) || values.volumes.length !== 1) {
    problems.push('选材是文海拾贝时只造一章：values.volumes 必须恰好一卷（覆盖 1..1）')
  }
  const volumeProblems = volumeStructureProblems(values.volumes, 1)
  if (Array.isArray(values.volumes) && values.volumes.length === 1 && volumeProblems.length > 0) {
    problems.push(...volumeProblems.map((problem) => `volumes：${problem}`))
  }
  return problems
}
