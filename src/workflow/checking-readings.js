/**
 * 检查期的**唯一读数出口**（`checking-liveness/01` 起；02 加冻结义务集、新发现附录与成功终态）。
 *
 * 这个模块同时拥有检查期对象的开期、计波、章正文指纹现算、发现进度、冻结义务集 O 与
 * 读数小工具；门、界面、账本以后都只读 `checkingReadings(project, meta)`，⛔ 不另算一份
 * 燃料、义务集、「已经用了几波」或「报告新鲜不新鲜」。
 *
 * ## 口径（票面 ＋ spec §1／§2／§3／§4）
 *
 * - 持久状态只住 `meta.checkingState`（经 `updateMeta`）。
 * - 开期唯一写点 `openCheckingPeriod()`：`period + 1`、`status='discovering'`、
 *   `fuel={total:3, used:0}`、`discovery.rounds={}`、`obligations=[]`、`appendix=[]`、`frozenAt=null`、
 *   `stopReason=null`、`accepted=null`、`lastWaveRevision` 取开期那一刻的章正文指纹；演示书不进检查期。
 * - 燃料唯一写点 `noteCheckingWave()`（01 语义不变）。
 * - 发现：每章当前稿两次独立章审计（`discovery.rounds[章]` 记录占用的轮号）；跨章/终检报告
 *   存在、可读且**不早于最新一次章正文改动**才算到齐。三路到齐才 `freezeCheckingDiscovery()`
 *   冻结：阻断级并集写 O，非阻断写附录；`frozenAt`、`status='verifying'`。
 * - O 的条目只存身份（`key`／`origin`／`chapter`／`level`／`text`），**状态在读数里现算**：
 *   章来源只看冻结后（轮号 > 该章发现轮最大号）的跨轮账；跨章/终检来源看当前新鲜报告。
 *   账本读不出／报告不新鲜 ⇒ open（不洗成已清）。`obligations`／`appendix` 按 `origin + key`
 *   去重、只增不删。
 * - 冻结后新捞到的阻断项只进附录（章账条目由结算钩子标 `appendix:true`，`audit-semantics`
 *   的阻断计数排除它）；不参与成功终态、不增加「还剩」。
 * - 成功终态的三件事实：O 清空、机器检查全过（由 `stage-submit(final)` 提供）、五份终检报告
 *   存在可读且每份不早于最新一次章改。`status='converged'` 只在前两件＋第三件同时成立时写入。
 *
 * ## 证明不了什么（窄处）
 *
 * - 指纹只看章正文；写作规范、章节安排等输入的变化不算本票的「改稿」。
 * - 发现双审只证「当前稿有两个本期发现轮、两路在任一路结算前都派出」；不证审计模型内部
 *   真的隔离、不证审计员只审当前稿（那是审计员与真机层）。
 * - 跨章/终检条目的 key 由归类后的文本派生：措辞改写会被当新发现进附录（宁可多记）。
 * - 报告新鲜度只断 mtime 不早于最新章改；不证 `touch` 不可伪造。
 * - 到界等待态、STOP、AFK 停与「还剩 N」上屏由 03/04 落地；本文件仍是它们的唯一读数
 *   出口（`remaining` 只在这里算一次：「还剩 N」＝剩余波次＋未清义务条数）。
 */
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { FINAL_AUDIT_SCOPES, auditName, chapterRel, finalAuditReportRel, WORK_DIR_NAME } from '../domain-rules.js'
import { auditIssueIdentity, auditLevelBlocks } from '../audit-semantics.js'
import { CROSS_AUDIT_REPORT_REL, crossAuditFindingItemsOf } from './cross-audit.js'
import { finalAuditItemsOf, finalAuditItemSeverityOf } from './final-audit-summary.js'
import { chapterPath, projectDir, workFile, bookRelOnDisk } from './engine/paths.js'
import { readMeta, updateMeta } from './engine/store.js'
import { appendEvent, waived } from './engine.js'
import { contentRevision } from './chapter-assembly.js'
import { readAuditLedgerReading } from './chapter-audit-reading.js'
import {
  acceptBookAuditRisk,
  acceptChapterAuditRisk,
  auditCycleReading,
  auditDispatchRoundVerdict,
  readAuditBookLedger,
} from './chapter-audit-rounds.js'
import { activeChapterDispatches } from './midrun-channel.js'
import { AFK_STOP_SHAPE, stopAfk } from './afk-stop.js'
import { isPlainObject } from '../plain-object.js'

/** 检查期燃料的默认总波数（2026-12-29 裁决值：书级一个数，默认 3 波）。 */
export const CHECKING_FUEL_TOTAL = 3

/** 到界停手文案的唯一出口（服务端三处共用；界面侧走 `src/ui/view-rules.js` 的同一份词）。 */
export const CHECKING_STOP_TITLE = '检查停在这里'
export const CHECKING_DECISION_TITLE = '检查停在这里，等你决定'
export const CHECKING_DECISION_NEXT_STEP = '要不要收下这本书，还是写一句意见再开一期，由你决定'

/** 到界停因人话；缺 `stopReason.text` 时退回给定那句（默认 `检查停在这里`）。 */
export function checkingStopTextOf(meta, fallback = CHECKING_STOP_TITLE) {
  const text = meta?.checkingState?.stopReason?.text
  return typeof text === 'string' && text.trim() !== '' ? text : fallback
}

const ACTIVE_STATUSES = new Set(['discovering', 'verifying'])
const AUDIT_STATUSES = new Set(['open', 'fixed', 'accepted-risk'])

function readingOfActiveStatus(status) {
  return ACTIVE_STATUSES.has(String(status ?? ''))
}

function safeArray(value) {
  return Array.isArray(value) ? value : []
}

function statusOfIssue(issue) {
  return normalizedAuditStatus(issue?.status)
}

function normalizedAuditStatus(status) {
  return AUDIT_STATUSES.has(status) ? status : 'open'
}

/**
 * 这一本书此刻是不是在一个**活动**检查期里。
 * 阶段 6 之前不读新语义；已交付与两个等待态都不算活动期（spec §1「起止」）。
 *
 * @param {object|null|undefined} meta
 * @returns {boolean}
 */
export function checkingPeriodIsActive(meta) {
  if (meta === null || typeof meta !== 'object') return false
  if (meta?.demo) return false
  const state = meta.checkingState
  if (state === null || state === undefined || typeof state !== 'object') return false
  if (!readingOfActiveStatus(state.status)) return false
  if (Number(meta.phase) < 6) return false
  if (meta.status === 'delivered') return false
  if (meta.status === 'awaiting-final-approval') return false
  if (meta.status === 'awaiting-final-decision') return false
  return true
}

/** 某一章当前能读到的那份正文的路径（先按本书签名那一份，再找另一代路径；都取不到回 null）。 */
function chapterBodySourcePath(project, n) {
  const primary = chapterPath(project, n)
  const candidates = [primary, join(projectDir(project), chapterRel(n, 'new')), join(projectDir(project), chapterRel(n, 'legacy'))]
  const seen = new Set()
  for (const path of candidates) {
    if (seen.has(path)) continue
    seen.add(path)
    if (!existsSync(path)) continue
    return path
  }
  return null
}

/** 某一章当前能读到的那份正文（读不出回 null）。 */
function readChapterBody(project, n) {
  const path = chapterBodySourcePath(project, n)
  if (path === null) return null
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

function readTextOrNull(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

function chapterCountOf(meta) {
  return Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters.length : 0
}

/**
 * 全书章正文指纹（按章号排序后的内容哈希；取不到的文件跳过）。
 *
 * ⚠️ 现算，不缓存：派发/交工那一刻调它，正文真变了指纹才变。
 *
 * @param {string} project 书号
 * @param {object|null} [meta] 同一刻的 meta（缺则现读）
 * @returns {string} 16 位十六进制
 */
export function checkingBodyRevision(project, meta = null) {
  const current = meta ?? readMeta(project)
  const hash = createHash('sha256')
  for (let n = 1; n <= chapterCountOf(current); n += 1) {
    const text = readChapterBody(project, n)
    if (text === null) continue
    hash.update(String(n), 'utf8')
    hash.update('\u0000', 'utf8')
    hash.update(text, 'utf8')
    hash.update('\u0000', 'utf8')
  }
  return hash.digest('hex').slice(0, 16)
}

/**
 * 开一期检查期。**唯一**的开期写点：进入最后检查的转换都调它。
 * 演示书不进入检查期（不写状态、不发燃料）；阶段 6 之前不写新语义。
 *
 * @param {string} project 书号
 * @param {object|null} [meta] 同一刻的 meta（缺则现读）
 * @returns {object|null} 新写的 `meta.checkingState`（未开期时回 null）
 */
export function openCheckingPeriod(project, meta = null) {
  const current = meta ?? readMeta(project)
  if (current === null || typeof current !== 'object') return null
  if (current?.demo) return null
  if (Number(current.phase) < 6) return null
  const revision = checkingBodyRevision(project, current)
  let opened = null
  updateMeta(project, (state) => {
    if (state?.demo) return
    const previous = state.checkingState
    const previousPeriod = previous !== null && previous !== undefined && Number.isSafeInteger(previous.period)
      ? previous.period
      : 0
    const period = previousPeriod > 0 ? previousPeriod + 1 : 1
    state.checkingState = {
      version: 1,
      period,
      status: 'discovering',
      startedAt: Date.now(),
      fuel: { total: CHECKING_FUEL_TOTAL, used: 0 },
      discovery: { rounds: {} },
      frozenAt: null,
      obligations: [],
      appendix: [],
      lastWaveRevision: revision,
      stopReason: null,
      accepted: null,
    }
    opened = state.checkingState
  })
  return opened
}

/**
 * 记一波「改稿→复核」：活动期里当前正文指纹与 `lastWaveRevision` 不同才扣 1 波；
 * 同一份指纹批里的并行多路复核只扣一次。不退还、不重复扣。
 *
 * @param {string} project 书号
 * @returns {{counted: boolean, period?: number, wave?: number, remaining?: number, reason?: string}}
 */
export function noteCheckingWave(project) {
  const current = readMeta(project)
  if (current === null || typeof current !== 'object') return { counted: false, reason: 'no-book' }
  if (!checkingPeriodIsActive(current)) return { counted: false, reason: 'inactive' }
  const revision = checkingBodyRevision(project, current)
  if (current.checkingState.lastWaveRevision === revision) return { counted: false, reason: 'same-revision' }
  let wave = null
  let exhausted = false
  updateMeta(project, (state) => {
    if (!checkingPeriodIsActive(state)) return
    const checking = state.checkingState
    if (checking.lastWaveRevision === revision) return
    const total = Number.isFinite(checking.fuel?.total) ? checking.fuel.total : CHECKING_FUEL_TOTAL
    const used = Number.isFinite(checking.fuel?.used) ? checking.fuel.used : 0
    // 燃料 0 之后又改稿：没有波可扣 —— 不把 used 记账成第 4 波，交到界判定去停（03）。
    if (used >= total) {
      exhausted = true
      return
    }
    checking.fuel = { total, used: used + 1 }
    checking.lastWaveRevision = revision
    wave = { period: checking.period, wave: used + 1, remaining: Math.max(0, total - (used + 1)) }
  })
  if (exhausted) {
    const terminal = settleCheckingTerminal(project)
    return { counted: false, reason: 'fuel-exhausted', stopped: terminal.stopped === true }
  }
  if (wave === null) return { counted: false, reason: 'noop' }
  appendEvent(project, 'textbook/hint', {
    text: `检查期第 ${wave.period} 期：正文改过，进入第 ${wave.wave} 波复核；还剩 ${wave.remaining} 波。`,
    checkingWave: wave,
  })
  return { counted: true, ...wave }
}

// ── 发现：记录、进度、章来源发现 ─────────────────────────────────────────────

function discoveryRoundsOf(state, chapter) {
  return safeArray(state?.discovery?.rounds?.[String(chapter)])
    .filter((round) => Number.isSafeInteger(round) && round > 0)
}

function discoveryStem(n) {
  return auditName(n).replace(/\.md$/u, '')
}

function auditBodySnapshotPath(project, n, round) {
  return join(workFile(project, discoveryStem(n)), `body-${round}.md`)
}

/** 一条跨轮账条目的状态在「某一轮之后」是什么（读 `history`；老账缺 `history` 时按字段兜底）。 */
function issueStatusAtRound(issue, round) {
  const history = safeArray(issue?.history)
    .filter((row) => row !== null && typeof row === 'object' && Number.isSafeInteger(row.round))
  if (history.length === 0) {
    const first = Number(issue?.firstRound)
    if (Number.isSafeInteger(first) && first > round) return null
    return statusOfIssue(issue)
  }
  const at = history.filter((row) => row.round === round).sort((a, b) => a.round - b.round).pop()
  if (at !== undefined) return normalizedAuditStatus(at.status)
  const first = Math.min(...history.map((row) => row.round))
  const declaredFirst = Number.isSafeInteger(Number(issue?.firstRound)) ? Number(issue.firstRound) : first
  if (declaredFirst > round) return null
  const prior = history.filter((row) => row.round < round).sort((a, b) => a.round - b.round).pop()
  if (prior === undefined) return null
  return normalizedAuditStatus(prior.status)
}

/**
 * 每章当前稿的发现进度（读盘现算，不写盘）：
 * `valid`＝审过**当前这份正文**的发现轮；`pending`＝已派出、尚未结算且审的是当前稿的轮号。
 * 停用 `audit-skip` 时不做章审计要求（章来源 O 视为空）。
 */
function chapterDiscoveryProgress(project, n, state) {
  const rounds = discoveryRoundsOf(state, n)
  const currentRevision = readChapterBody(project, n) === null ? null : contentRevision(readChapterBody(project, n))
  const ledgerReading = readAuditLedgerReading(project, n)
  const ledger = ledgerReading.status === 'ok' ? ledgerReading.ledger : null
  const roundRows = new Map(safeArray(ledger?.rounds)
    .filter((row) => row !== null && typeof row === 'object' && Number.isSafeInteger(row.round))
    .map((row) => [row.round, row]))
  const valid = []
  const pending = []
  for (const round of rounds) {
    const row = roundRows.get(round)
    if (row !== undefined) {
      const revision = row.bodyRevision
      if (currentRevision !== null && typeof revision === 'string' && revision === currentRevision) valid.push(round)
      continue
    }
    // 还没结算：只有审的是当前稿才算「在飞」。旧稿的未结算轮不算数（发现期间改过稿要重派）。
    const snapshotText = readTextOrNull(auditBodySnapshotPath(project, n, round))
    const snapshotRevision = snapshotText === null ? null : contentRevision(snapshotText)
    if (snapshotRevision === null || (currentRevision !== null && snapshotRevision === currentRevision)) pending.push(round)
  }
  return { rounds, valid, pending, currentRevision, ledgerStatus: ledgerReading.status }
}

/** 五份终检报告 ＋ 跨章审计报告的存在／可读／不早于最新章改。 */
function inspectReports(project, meta) {
  const latest = latestChapterModifiedAt(project, meta)
  const final = { fresh: true, missing: [], paths: [], reports: [] }
  for (const row of FINAL_AUDIT_SCOPES) {
    const rel = finalAuditReportRel(row.n)
    const path = bookRelOnDisk(project, rel)
    const text = readTextOrNull(path)
    let mtimeMs = null
    try { mtimeMs = statSync(path).mtimeMs } catch { mtimeMs = null }
    const freshFile = text !== null && mtimeMs !== null && mtimeMs >= latest
    if (!freshFile) {
      final.fresh = false
      final.missing.push(`${rel}${text === null ? '（缺失或读不出）' : '（早于最新一次章改）'}`)
    }
    const entry = { n: row.n, rel, path, text, mtimeMs, fresh: freshFile }
    final.reports.push(entry)
    final.paths.push(path)
  }
  const cross = { rel: CROSS_AUDIT_REPORT_REL, path: bookRelOnDisk(project, CROSS_AUDIT_REPORT_REL), text: null, mtimeMs: null, fresh: false, missing: [] }
  cross.text = readTextOrNull(cross.path)
  try { cross.mtimeMs = statSync(cross.path).mtimeMs } catch { cross.mtimeMs = null }
  cross.fresh = cross.text !== null && cross.mtimeMs !== null && cross.mtimeMs >= latest
  if (!cross.fresh) cross.missing.push(`${CROSS_AUDIT_REPORT_REL}${cross.text === null ? '（缺失或读不出）' : '（早于最新一次章改）'}`)
  return { latest, final, cross }
}

/** 最新一次章正文改动（当前正文文件的 mtime 最大值；没有章正文回 0）。 */
function latestChapterModifiedAt(project, meta) {
  let latest = 0
  for (let n = 1; n <= chapterCountOf(meta); n += 1) {
    const path = chapterBodySourcePath(project, n)
    if (path === null) continue
    try {
      const mtime = statSync(path).mtimeMs
      if (mtime > latest) latest = mtime
    } catch { /* 读不出 mtime 的章跳过 */ }
  }
  return latest
}

/**
 * 发现是否到齐＋缺什么。
 *
 * @param {string} project
 * @param {object|null} [meta]
 * @param {{inspections?: object}} [options]
 */
export function checkingDiscoveryProgress(project, meta = null, { inspections = null } = {}) {
  const current = meta ?? readMeta(project)
  const state = current?.checkingState
  const skipChapters = current !== null && current.demo !== true && waived(project, 'audit-skip')
  const chapters = {}
  const missing = []
  let chaptersOk = true
  for (let n = 1; n <= chapterCountOf(current); n += 1) {
    const info = chapterDiscoveryProgress(project, n, state)
    chapters[String(n)] = info
    if (skipChapters) continue
    if (info.valid.length < 2) {
      chaptersOk = false
      const need = 2 - info.valid.length
      missing.push(`第 ${n} 章当前稿的发现双审还差 ${need} 次（已审当前稿 ${info.valid.length} 次，在飞 ${info.pending.length} 次）`)
    }
  }
  const reportState = inspections ?? inspectReports(project, current)
  if (!reportState.cross.fresh) missing.push(`跨章审计报告未到齐：${reportState.cross.missing.join('、')}`)
  if (!reportState.final.fresh) missing.push(`五份终检报告未到齐：${reportState.final.missing.join('、')}`)
  const complete = chaptersOk && reportState.cross.fresh && reportState.final.fresh
  return {
    complete,
    missing,
    chapters,
    chaptersOk,
    crossFresh: reportState.cross.fresh,
    finalFresh: reportState.final.fresh,
    inspections: reportState,
  }
}

/** 下一轮预留轮号的「地板」：本发现期已记录的发现轮最大号 + 1（不在发现期回 0）。 */
export function discoveryRoundFloor(meta, chapter) {
  const state = meta?.checkingState
  if (state === null || state === undefined) return 0
  if (!checkingPeriodIsActive(meta) || state.status !== 'discovering') return 0
  const rounds = discoveryRoundsOf(state, chapter)
  if (rounds.length === 0) return 0
  return Math.max(...rounds) + 1
}

/**
 * 这一章此刻的审计派单是不是**发现轮双审**，以及下一轮的预留地板。
 * 发现期里当前稿的「已审当前稿 ＋ 在飞」还不足两次 ⇒ 是发现轮。
 *
 * @param {string} project
 * @param {number} chapter
 * @param {object|null} meta
 * @returns {{discovery: boolean, floor: number}}
 */
export function discoveryDispatchPlacement(project, chapter, meta) {
  const state = meta?.checkingState
  if (state === null || state === undefined || !checkingPeriodIsActive(meta) || state.status !== 'discovering') {
    return { discovery: false, floor: 0 }
  }
  const info = chapterDiscoveryProgress(project, chapter, state)
  const floor = discoveryRoundFloor(meta, chapter)
  return { discovery: info.valid.length + info.pending.length < 2, floor }
}

/** 发现双审的另一路报告落点（书夹相对路径；与共享的 `工作区/audit-NN.md` 分开）。 */
export function discoveryAuditReportRel(chapter, round) {
  return `${WORK_DIR_NAME}/${discoveryStem(chapter)}/discovery-${round}.md`
}

/** 发现双审另一路报告的绝对落点。 */
export function discoveryAuditReportPath(project, chapter, round) {
  return workFile(project, join(discoveryStem(chapter), `discovery-${round}.md`))
}

/**
 * 派单成功后登记一个发现轮号（只在 `status='discovering'` 且当前稿还缺发现轮时记）。
 * 返回是否真的记上（重复轮号／当前稿已够两路／不在发现期都回 false）。
 */
export function recordDiscoveryRound(project, chapter, round) {
  if (!Number.isSafeInteger(round) || round < 1) return false
  const current = readMeta(project)
  if (current === null || current.demo === true) return false
  const state = current.checkingState
  if (state === null || state === undefined || state.status !== 'discovering') return false
  if (discoveryRoundsOf(state, chapter).includes(round)) return false
  const info = chapterDiscoveryProgress(project, chapter, state)
  if (info.valid.length + info.pending.length >= 2) return false
  let recorded = false
  updateMeta(project, (draft) => {
    const checking = draft?.checkingState
    if (checking === null || checking === undefined || checking.status !== 'discovering') return
    const rounds = discoveryRoundsOf(checking, chapter)
    if (rounds.includes(round)) return
    const discovery = isPlainObject(checking.discovery) ? { ...checking.discovery } : {}
    const all = isPlainObject(discovery.rounds) ? { ...discovery.rounds } : {}
    all[String(chapter)] = [...rounds, round]
    discovery.rounds = all
    checking.discovery = discovery
    recorded = true
  })
  return recorded
}

// ── 跨章／终检报告条目 → 身份（key 由归类后的文本派生） ─────────────────────

function reportItemKey(origin, text) {
  const prefix = origin === 'final' ? 'f' : 'c'
  return `${prefix}:${createHash('sha256').update(auditIssueIdentity(text), 'utf8').digest('hex').slice(0, 16)}`
}

function reportItemsOf(origin, inspections) {
  const texts = origin === 'final'
    ? inspections.final.reports.map((report) => report.text).filter((text) => typeof text === 'string')
    : [inspections.cross.text].filter((text) => typeof text === 'string')
  const raw = []
  for (const text of texts) {
    if (origin === 'final') {
      for (const item of finalAuditItemsOf(text)) raw.push({ text: item })
    } else {
      for (const item of crossAuditFindingItemsOf(text)) raw.push({ text: item.text })
    }
  }
  const grouped = new Map()
  for (const item of raw) {
    const body = String(item.text ?? '').trim()
    if (body === '') continue
    const severity = finalAuditItemSeverityOf(body)
    const key = reportItemKey(origin, body)
    const previous = grouped.get(key)
    if (previous === undefined) {
      grouped.set(key, { key, origin, chapter: null, level: severity.level, text: body, blocking: severity.blocking })
    } else if (severity.blocking && previous.blocking !== true) {
      previous.blocking = true
      previous.level = severity.level
    }
  }
  return grouped
}

// ── 冻结：三路发现 → O ＋ 附录 ──────────────────────────────────────────────

function entryIdentity(entry) {
  return `${entry?.origin ?? ''}|${entry?.key ?? ''}`
}

function mergeEntries(existing, incoming, { firstSeenAt = null } = {}) {
  const next = safeArray(existing).slice()
  const seen = new Set(next.map(entryIdentity))
  let added = 0
  for (const entry of safeArray(incoming)) {
    if (entry === null || typeof entry !== 'object') continue
    const identity = entryIdentity(entry)
    if (identity === '|' || seen.has(identity)) continue
    seen.add(identity)
    const row = {
      key: entry.key,
      origin: entry.origin,
      chapter: entry.chapter ?? null,
      level: entry.level ?? null,
      text: entry.text ?? '',
    }
    if (firstSeenAt !== null) row.firstSeenAt = firstSeenAt
    next.push(row)
    added += 1
  }
  return { entries: next, added }
}

function chapterDiscoveryFindings(project, n, info) {
  const ledgerReading = readAuditLedgerReading(project, n)
  if (ledgerReading.status !== 'ok') return { blocking: [], all: [] }
  const valid = safeArray(info?.valid)
  const issues = safeArray(ledgerReading.ledger?.issues)
    .filter((issue) => isPlainObject(issue) && issue.scope !== 'book' && issue.tracked !== false)
  const blocking = []
  const all = []
  for (const issue of issues) {
    if (typeof issue.key !== 'string' || issue.key === '') continue
    const states = valid.map((round) => issueStatusAtRound(issue, round))
    const anyOpen = states.includes('open')
    const observed = states.some((status) => status !== null)
    if (!observed && !anyOpen) continue
    const entry = {
      key: issue.key,
      origin: 'chapter',
      chapter: n,
      level: issue.level ?? null,
      text: issue.text ?? '',
    }
    if (anyOpen && auditLevelBlocks(issue.level)) blocking.push(entry)
    all.push(entry)
  }
  return { blocking, all }
}

/**
 * `scope:"book"` 的条目住书级账（章账里没有它们）。发现轮里按「这本书这一章的发现轮」
 * 找到书级账的历史行：该章有效发现轮里曾报成 open 的阻断项也按章审计来源进 O。
 */
function bookDiscoveryFindings(project, n, info) {
  const ledger = readAuditBookLedger(project)
  if (ledger === null) return { blocking: [], all: [] }
  const valid = safeArray(info?.valid)
  if (valid.length === 0) return { blocking: [], all: [] }
  const rounds = safeArray(ledger.rounds)
  const blocking = []
  const all = []
  for (const issue of safeArray(ledger.issues)) {
    if (!isPlainObject(issue) || issue.tracked === false) continue
    if (typeof issue.key !== 'string' || issue.key === '') continue
    const states = []
    for (const round of valid) {
      const rows = rounds.filter((row) => row?.chapter === n && row?.round === round)
      for (const row of rows) {
        const histories = safeArray(issue.history).filter((history) => isPlainObject(history)
          && history.round === round
          && (history.chapter === undefined
            ? (history.at === undefined || row.at === undefined || history.at === row.at)
            : (history.chapter === n && (history.at === undefined || row.at === undefined || history.at === row.at))))
        for (const history of histories) states.push(normalizedAuditStatus(history.status))
      }
    }
    const anyOpen = states.includes('open')
    const observed = states.length > 0
    if (!observed && !anyOpen) continue
    const entry = {
      key: issue.key,
      origin: 'chapter',
      chapter: n,
      level: issue.level ?? null,
      text: issue.text ?? '',
    }
    if (anyOpen && auditLevelBlocks(issue.level)) blocking.push(entry)
    all.push(entry)
  }
  return { blocking, all }
}

function freezePayload(project, current, progress) {
  const state = current.checkingState
  const skipChapters = current.demo !== true && waived(project, 'audit-skip')
  const obligations = []
  const appendix = []
  if (!skipChapters) {
    for (let n = 1; n <= chapterCountOf(current); n += 1) {
      const info = progress.chapters[String(n)]
      if (info === undefined) continue
      const found = chapterDiscoveryFindings(project, n, info)
      const bookFound = bookDiscoveryFindings(project, n, info)
      const blockingEntries = [...found.blocking, ...bookFound.blocking]
      const allEntries = [...found.all, ...bookFound.all]
      for (const entry of blockingEntries) obligations.push(entry)
      const blockingIds = new Set(blockingEntries.map(entryIdentity))
      for (const entry of allEntries) {
        if (blockingIds.has(entryIdentity(entry))) continue
        appendix.push(entry)
      }
    }
  }
  const inspections = progress.inspections
  if (inspections.cross.fresh) {
    for (const entry of reportItemsOf('cross', inspections).values()) {
      if (entry.blocking) obligations.push(entry)
      else appendix.push(entry)
    }
  }
  if (inspections.final.fresh) {
    for (const entry of reportItemsOf('final', inspections).values()) {
      if (entry.blocking) obligations.push(entry)
      else appendix.push(entry)
    }
  }
  return { obligations, appendix, state }
}

/**
 * 三路发现到齐且对应当前稿 ⇒ 冻结义务集 O。写 `frozenAt`、`status='verifying'`；
 * O 存阻断级并集，非阻断与未进 O 的进附录；两者按 `origin + key` 去重、只增不删。
 *
 * @param {string} project
 * @param {object|null} [meta]
 * @returns {boolean} 这次调用是否真的冻结了
 */
export function freezeCheckingDiscovery(project, meta = null) {
  const current = meta ?? readMeta(project)
  if (current === null || current.demo === true) return false
  const state = current.checkingState
  if (state === null || state === undefined || state.status !== 'discovering') return false
  const progress = checkingDiscoveryProgress(project, current)
  if (progress.complete !== true) return false
  const now = Date.now()
  const payload = freezePayload(project, current, progress)
  let frozen = false
  updateMeta(project, (draft) => {
    if (draft?.demo) return
    const checking = draft.checkingState
    if (checking === null || checking === undefined || checking.status !== 'discovering') return
    const obligations = mergeEntries(checking.obligations, payload.obligations).entries
    const appendix = mergeEntries(checking.appendix, payload.appendix, { firstSeenAt: now }).entries
    checking.obligations = obligations
    checking.appendix = appendix
    checking.frozenAt = now
    checking.status = 'verifying'
    frozen = true
  })
  if (!frozen) return false
  const chapterRounds = Object.values(progress.chapters).reduce((total, info) => total + safeArray(info?.valid).length, 0)
  appendEvent(project, 'textbook/hint', {
    text: `检查期第 ${state.period ?? '?'} 期：全量发现已冻结——`
      + `章审计 ${chapterCountOf(current)} 章共 ${chapterRounds} 个发现轮（每章当前稿两次）；`
      + `义务集 O 共 ${mergeEntries([], payload.obligations).entries.length} 条，附录 ${mergeEntries([], payload.appendix).entries.length} 条。`
      + '此后只在 O 里核未清的与回归；新捞出的阻断项只记进附录、不拦这一期。',
    checkingFrozen: {
      period: state.period ?? null,
      chapters: chapterCountOf(current),
      chapterRounds,
      obligations: mergeEntries([], payload.obligations).entries.length,
      appendix: mergeEntries([], payload.appendix).entries.length,
    },
  })
  return true
}

/**
 * 追加附录条目（只在已冻结后）。按 `origin + key` 去重、只增不删；返回新增条数。
 *
 * @param {string} project
 * @param {Array<{key: string, origin: string, chapter?: number|null, level?: string|null, text?: string}>} entries
 * @param {object|null} [meta]
 */
export function appendCheckingAppendix(project, entries, meta = null) {
  const list = safeArray(entries).filter((entry) => entry !== null && typeof entry === 'object' && typeof entry.key === 'string')
  if (list.length === 0) return 0
  const current = meta ?? readMeta(project)
  const state = current?.checkingState
  if (state === null || state === undefined || state.frozenAt === null || state.frozenAt === undefined) return 0
  const now = Date.now()
  let added = 0
  updateMeta(project, (draft) => {
    const checking = draft?.checkingState
    if (checking === null || checking === undefined || checking.frozenAt === null || checking.frozenAt === undefined) return
    const merged = mergeEntries(checking.appendix, list, { firstSeenAt: now })
    checking.appendix = merged.entries
    added = merged.added
  })
  if (added > 0) {
    appendEvent(project, 'textbook/hint', {
      text: `检查期新发现 ${added} 条只记进附录（新发现不拦这一期、不生成新义务）。`,
      checkingAppendix: { added },
    })
  }
  return added
}

// ── O 的状态：读数现算 ───────────────────────────────────────────────────────

function chapterObligationStatus(project, item, progress) {
  // 书级 lane 的条目住 `工作区/audit-book/ledger.json`（key 带 `b:` 前缀），状态从那一份现算。
  if (typeof item.key === 'string' && item.key.startsWith('b:')) {
    const ledger = readAuditBookLedger(project)
    if (ledger === null) return 'open'
    const entry = safeArray(ledger.issues).find((row) => row?.key === item.key)
    if (entry === undefined) return 'open'
    const n = Number(item.chapter)
    if (!Number.isSafeInteger(n) || n < 1) return statusOfIssue(entry)
    const rounds = safeArray(progress?.chapters?.[String(n)]?.rounds)
    const maxRound = rounds.length === 0 ? 0 : Math.max(...rounds)
    const history = safeArray(entry.history)
      .filter((row) => isPlainObject(row) && Number.isSafeInteger(row.round)
        && (row.chapter === undefined || row.chapter === n))
    if (history.length === 0) return statusOfIssue(entry)
    // 与章来源同一口径：只看该章冻结发现轮之后的轮次；冻结后没被报到的仍算 open。
    const later = history.filter((row) => row.round > maxRound).sort((a, b) => a.round - b.round)
    if (later.length === 0) return 'open'
    return normalizedAuditStatus(later[later.length - 1].status)
  }
  const n = Number(item.chapter)
  if (!Number.isSafeInteger(n) || n < 1) return 'open'
  const reading = readAuditLedgerReading(project, n)
  if (reading.status !== 'ok' || reading.ledger === null) return 'open'
  const issues = safeArray(reading.ledger.issues)
  const entry = issues.find((row) => row?.key === item.key)
  if (entry === undefined) return 'open'
  const rounds = safeArray(progress.chapters[String(n)]?.rounds)
  const maxRound = rounds.length === 0 ? 0 : Math.max(...rounds)
  const history = safeArray(entry.history)
    .filter((row) => row !== null && typeof row === 'object' && Number.isSafeInteger(row.round))
  // 老账／合成账没有 `history` 时退回字段（只此兜底；真账一律看冻结后的轮次）。
  if (history.length === 0) return statusOfIssue(entry)
  const later = history.filter((row) => row.round > maxRound).sort((a, b) => a.round - b.round)
  if (later.length === 0) return 'open'
  const last = later[later.length - 1]
  return normalizedAuditStatus(last.status)
}

function reportObligationStatus(item, inspections) {
  if (item.origin === 'final') {
    if (inspections.final.fresh !== true) return 'open'
    const group = reportItemsOf('final', inspections).get(item.key)
    return group !== undefined && group.blocking ? 'open' : 'fixed'
  }
  if (item.origin === 'cross') {
    if (inspections.cross.fresh !== true) return 'open'
    const group = reportItemsOf('cross', inspections).get(item.key)
    return group !== undefined && group.blocking ? 'open' : 'fixed'
  }
  return 'open'
}

// ── 同步：冻结／冻结后的报告新发现追加附录 ─────────────────────────────────

/**
 * 推进检查期的发现面（写盘小工具）：`discovering` 且三路到齐 ⇒ 冻结；
 * 已冻结 ⇒ 把当前新鲜报告里不在 O 的条目追加进附录（只增不删）。
 * 不推进到界（03）、不写 `awaiting-*`（成功终态由 `stage-submit(final)` 写）。
 *
 * @param {string} project
 * @param {{meta?: object|null}} [options]
 * @returns {{frozen: boolean, appended: number}}
 */
export function syncCheckingState(project, { meta = null } = {}) {
  let current = meta ?? readMeta(project)
  if (current === null || current.demo === true) return { frozen: false, appended: 0 }
  const state = current.checkingState
  if (state === null || state === undefined || typeof state !== 'object') return { frozen: false, appended: 0 }
  let frozen = false
  if (state.status === 'discovering') {
    frozen = freezeCheckingDiscovery(project, current)
    if (frozen) current = readMeta(project)
  }
  const after = current?.checkingState
  if (after === null || after === undefined || after.frozenAt === null || after.frozenAt === undefined) {
    return { frozen, appended: 0 }
  }
  const inspections = inspectReports(project, current)
  const oKeys = new Set(safeArray(after.obligations).map(entryIdentity))
  const entries = []
  if (inspections.cross.fresh) {
    for (const entry of reportItemsOf('cross', inspections).values()) {
      if (!oKeys.has(entryIdentity(entry))) entries.push(entry)
    }
  }
  if (inspections.final.fresh) {
    for (const entry of reportItemsOf('final', inspections).values()) {
      if (!oKeys.has(entryIdentity(entry))) entries.push(entry)
    }
  }
  const appended = entries.length === 0 ? 0 : appendCheckingAppendix(project, entries, current)
  return { frozen, appended }
}

// ── 成功终态的三件事实 ───────────────────────────────────────────────────────

/**
 * 成功终态不齐时的点名（只含检查期负责的两件半：发现已冻结＋O 清空＋五份报告新鲜；
 * 机器检查全过由 `stage-submit(final)` 用既有 `runQualityChecks` 判）。
 *
 * 旧书（没有 `checkingState`）／演示书返回空数组（行为不变）。
 *
 * @param {string} project
 * @param {object|null} [meta]
 * @returns {string[]}
 */
export function checkingConvergenceProblems(project, meta = null) {
  const current = meta ?? readMeta(project)
  if (current === null || current.demo === true) return []
  const state = current.checkingState
  if (state === null || state === undefined || typeof state !== 'object') return []
  const problems = []
  if (state.frozenAt === null || state.frozenAt === undefined || state.status === 'discovering') {
    const progress = checkingDiscoveryProgress(project, current)
    const why = progress.complete ? '发现已到齐但尚未冻结' : progress.missing.join('；')
    problems.push(`检查期义务集还没冻结：${why}。补齐全量发现（每章当前稿两次独立审计＋跨章＋五份终检报告）后再交工`)
  }
  const reading = checkingReadings(project, current)
  const open = reading.obligations?.open ?? 0
  if (open > 0) {
    const texts = safeArray(reading.obligations?.items)
      .filter((item) => item.status === 'open')
      .slice(0, 3)
      .map((item) => item.text)
      .filter((text) => typeof text === 'string' && text.trim() !== '')
    problems.push(`检查期义务集还有 ${open} 条未清（阻断级）：${texts.join('；')}${open > texts.length ? `；另有 ${open - texts.length} 条` : ''}。先逐条处置（修完回写 fixed 或按规则 accepted-risk）再交工`)
  }
  if (reading.reportsFresh !== true) {
    const inspections = inspectReports(project, current)
    const missing = [...inspections.final.missing]
    problems.push(`五份终检报告不齐或不早于最新一次章改：${missing.join('、')}。补齐五份报告并让每一份都晚于最新章改再交工`)
  }
  return problems
}

/**
 * 把检查期落到成功终态（`status='converged'`）。三件事实都在这一处复核：
 * O 清空、机器检查全过（由调用方当值给）、五份终检报告存在可读且不早于最新章改。
 * 条件不齐回 `false`（⛔ 不置）。
 *
 * @param {string} project
 * @param {{machineChecksPassed?: boolean, meta?: object|null}} [options]
 * @returns {boolean}
 */
export function markCheckingConverged(project, { machineChecksPassed = false, meta = null } = {}) {
  const current = meta ?? readMeta(project)
  if (current === null || current.demo === true) return false
  const state = current.checkingState
  if (state === null || state === undefined || typeof state !== 'object') return false
  if (machineChecksPassed !== true) return false
  if (state.frozenAt === null || state.frozenAt === undefined || state.status === 'discovering') return false
  const reading = checkingReadings(project, current)
  if ((reading.obligations?.open ?? 1) !== 0) return false
  if (reading.reportsFresh !== true) return false
  let changed = false
  updateMeta(project, (draft) => {
    const checking = draft?.checkingState
    if (checking === null || checking === undefined) return
    if (checking.frozenAt === null || checking.frozenAt === undefined) return
    if (checking.status === 'converged') return
    checking.status = 'converged'
    changed = true
  })
  if (changed) {
    appendEvent(project, 'textbook/hint', {
      text: `检查期第 ${reading.period ?? '?'} 期：义务集 O 已清空、机器检查全过、五份终检报告不早于最新章改——检查通过，书停在「待你收下」。`,
      checkingConverged: { period: reading.period ?? null, open: 0 },
    })
  }
  return changed
}

// ── 到界：停手、人只做收下/提意见（03） ─────────────────────────────────────

/** 在飞的检查派发（章审计两档；写作两档不算复核）。 */
function activeReviewAudits(meta) {
  return activeChapterDispatches(meta)
    .filter((record) => record.kind === 'audit' || record.kind === 'gold-audit')
}

function terminalStopText({ code, period, open, remainingWaves, stuckChapters = [] }) {
  const tail = `（第 ${period} 期，还剩 ${remainingWaves} 波）。${CHECKING_DECISION_NEXT_STEP}。`
  if (code === 'obligations-stuck') {
    const where = stuckChapters.length > 0 ? `第 ${stuckChapters.join('、')} 章` : '有一章'
    return `${CHECKING_STOP_TITLE}：${where}的单章检查轮数已经用满，义务集里还有 ${open} 条清不掉`
      + tail
  }
  if (open <= 0) {
    return `${CHECKING_STOP_TITLE}：这一期的复核波次用完了，正文又改过、没有可扣的复核波次了${tail}`
  }
  return `${CHECKING_STOP_TITLE}：这一期的复核波次用完了，义务集里还有 ${open} 条没清`
    + tail
}

/**
 * 到界判定＋落停（**唯一出口**，由结算/交工/派发前调用，不等任何人点）。
 *
 * 两个停因：
 * - `fuel-exhausted`：燃料用满、O 还有 open、且没有在飞复核（无待结算章审计派发、无待交终检）；
 * - `obligations-stuck`：存在 open 的章来源 O，清它必须靠的那一章下一次审计被单章连续失败守卫
 *   拒派（`auditDispatchRoundVerdict`），且该章没有在飞审计。
 *
 * 停手：写 `stopReason`、`meta.status='awaiting-final-decision'`、清 `pendingStage/pendingGate`、
 * 关 AFK、落一条过程记录。不自动开新期、不自动重试、不自动代收。
 *
 * @param {string} project
 * @param {{ignorePendingFinal?: boolean, meta?: object|null}} [options]
 * @returns {{stopped: boolean, reason?: {code: string, text: string}, period?: number|null,
 *   open?: number, cause?: string}}
 */
export function settleCheckingTerminal(project, { ignorePendingFinal = false, meta = null } = {}) {
  const current = meta ?? readMeta(project)
  if (current === null || typeof current !== 'object') return { stopped: false, cause: 'no-book' }
  if (current.demo === true) return { stopped: false, cause: 'demo' }
  const state = current.checkingState
  if (state === null || state === undefined || typeof state !== 'object') {
    return { stopped: false, cause: 'no-checking' }
  }
  if (state.status === 'stopped') return { stopped: false, cause: 'already-stopped' }
  if (!readingOfActiveStatus(state.status)) return { stopped: false, cause: 'inactive' }
  if (current.status === 'delivered' || current.status === 'awaiting-final-approval'
    || current.status === 'awaiting-final-decision') {
    return { stopped: false, cause: 'already-waiting' }
  }
  const reading = checkingReadings(project, current)
  const openItems = safeArray(reading.obligations?.items).filter((item) => item.status === 'open')
  const fuelExhausted = reading.fuel !== null && reading.fuel.used >= reading.fuel.total
  const revisionChanged = typeof state.lastWaveRevision === 'string'
    && checkingBodyRevision(project, current) !== state.lastWaveRevision
  // 燃料 0 之后又改稿：没有波可扣，即使 O 已清空也立即到界（不能回「义务清空」放着不管）。
  if (openItems.length === 0 && !(fuelExhausted && revisionChanged)) {
    return { stopped: false, cause: 'obligations-clear' }
  }
  const audits = activeReviewAudits(current)
  const pendingFinal = current.pendingStage === 'final' && ignorePendingFinal !== true
  let code = null
  let stuckChapters = []
  if (fuelExhausted && pendingFinal !== true && audits.length === 0) {
    code = 'fuel-exhausted'
  } else {
    const stuck = new Set()
    for (const item of openItems) {
      if (item.origin !== 'chapter') continue
      const n = Number(item.chapter)
      if (!Number.isSafeInteger(n) || n < 1) continue
      if (audits.some((record) => record.chapter === n)) continue
      try {
        const cycle = auditCycleReading(project, n, current)
        const verdict = auditDispatchRoundVerdict({ round: cycle.nextCycleRound, limit: cycle.limit })
        if (verdict.refuse) stuck.add(n)
      } catch { /* 轮次读数坏了：不拿「读不出」当清不掉 */ }
    }
    if (stuck.size > 0) {
      code = 'obligations-stuck'
      stuckChapters = [...stuck].sort((a, b) => a - b)
    }
  }
  if (code === null) return { stopped: false, cause: 'not-terminal' }
  const period = reading.period ?? (Number.isSafeInteger(state.period) ? state.period : null)
  const remainingWaves = reading.fuel === null ? 0 : reading.fuel.remaining
  const stopReason = {
    code,
    text: terminalStopText({
      code,
      period: period ?? '?',
      open: openItems.length,
      remainingWaves,
      stuckChapters,
    }),
  }
  const wasAfk = current.afk?.on === true
  let stopped = false
  updateMeta(project, (draft) => {
    if (draft === null || draft === undefined || draft.demo === true) return
    const checking = draft.checkingState
    if (checking === null || checking === undefined || typeof checking !== 'object') return
    if (!readingOfActiveStatus(checking.status)) return
    if (draft.status === 'delivered' || draft.status === 'awaiting-final-approval'
      || draft.status === 'awaiting-final-decision') return
    checking.status = 'stopped'
    checking.stopReason = stopReason
    draft.status = 'awaiting-final-decision'
    draft.pendingStage = null
    draft.pendingGate = null
    stopped = true
  })
  if (stopped !== true) return { stopped: false, cause: 'race' }
  appendEvent(project, 'textbook/hint', {
    text: `检查期第 ${period ?? '?'} 期：${stopReason.text}`,
    checkingStopped: {
      period,
      code,
      open: openItems.length,
      remainingWaves,
      ...(stuckChapters.length > 0 ? { chapters: stuckChapters } : {}),
    },
  })
  if (wasAfk) {
    stopAfk(project, {
      station: 11,
      reason: stopReason.text,
      shape: AFK_STOP_SHAPE.AWAIT,
      nextStep: CHECKING_DECISION_NEXT_STEP,
    })
  }
  return { stopped: true, reason: stopReason, period, open: openItems.length, cause: code }
}

/**
 * 派发/交工前的闸：燃料 0 之后又改稿（本轮无波可扣）⇒ 立即到界、不派发。
 * 到界态本身也一律拒（检查停在这里等你在收下/提意见之间选，机器不再往前派）。
 *
 * @param {string} project
 * @param {object|null} [meta]
 * @returns {{blocked: boolean, stopped: boolean, message: string}|null} null＝可以继续
 */
export function checkingDispatchBlocked(project, meta = null) {
  const current = meta ?? readMeta(project)
  if (current === null || typeof current !== 'object') return null
  const state = current.checkingState
  if (state === null || state === undefined || typeof state !== 'object') return null
  if (current.status === 'awaiting-final-decision') {
    const why = checkingStopTextOf(current)
    return { blocked: true, stopped: true, message: why }
  }
  if (!checkingPeriodIsActive(current)) return null
  const reading = checkingReadings(project, current)
  if (reading.fuel !== null && reading.fuel.remaining > 0) return null
  const revision = checkingBodyRevision(project, current)
  if (state.lastWaveRevision === revision) return null
  const terminal = settleCheckingTerminal(project, { ignorePendingFinal: true })
  if (terminal.stopped === true) {
    return { blocked: true, stopped: true, message: terminal.reason.text }
  }
  return {
    blocked: true,
    stopped: false,
    message: '检查期这一期的复核波次已经用完，这次不派发；等在飞复核交回后再判。',
  }
}

/**
 * 到界收下：把 O 里仍 open 的条目落成 accepted-risk——
 * 章审计来源回写章账（`reason`/`confirmedBy` 写清是此刻收下确认，不写成 fixed）；
 * 跨章/终检来源不伪造报告，由读数里的 `accepted` 覆盖。`stopReason` 保留。
 *
 * @param {string} project
 * @param {{meta?: object|null}} [options]
 * @returns {{at: number, openBefore: number, openItems: object[], chapters: number[]}|null}
 */
export function acceptCheckingResidual(project, { meta = null } = {}) {
  const current = meta ?? readMeta(project)
  if (current === null || typeof current !== 'object') return null
  const state = current.checkingState
  if (state === null || state === undefined || typeof state !== 'object') return null
  const reading = checkingReadings(project, current)
  const openItems = safeArray(reading.obligations?.items).filter((item) => item.status === 'open')
  const at = Date.now()
  const period = reading.period ?? (Number.isSafeInteger(state.period) ? state.period : null)
  const stopWord = state.stopReason?.code === 'fuel-exhausted'
    ? '复核波次用完'
    : (state.stopReason?.code === 'obligations-stuck' ? '义务清不掉' : CHECKING_STOP_TITLE)
  const reason = `你在检查期第 ${period ?? '?'} 期到界时选择收下，接受这个风险（停在哪里：${stopWord}）`
  const byChapter = new Map()
  const bookItems = []
  for (const item of openItems) {
    if (item.origin !== 'chapter') continue
    if (typeof item.key === 'string' && item.key.startsWith('b:')) {
      bookItems.push({ key: item.key, chapter: Number(item.chapter) })
      continue
    }
    const n = Number(item.chapter)
    if (!Number.isSafeInteger(n) || n < 1) continue
    if (!byChapter.has(n)) byChapter.set(n, [])
    byChapter.get(n).push(item)
  }
  const chapters = []
  const acceptedBook = bookItems.length > 0
    ? acceptBookAuditRisk(project, bookItems, { reason, confirmedBy: 'user', at })
    : { changed: false }
  for (const [n, items] of byChapter) {
    const result = acceptChapterAuditRisk(project, n, items.map((item) => item.key), {
      reason,
      confirmedBy: 'user',
      at,
    })
    if (result.changed === true) chapters.push(n)
  }
  updateMeta(project, (draft) => {
    const checking = draft?.checkingState
    if (checking === null || checking === undefined || typeof checking !== 'object') return
    checking.accepted = { at, mode: 'residual', openBefore: openItems.length }
  })
  return { at, openBefore: openItems.length, openItems, chapters, acceptedBook: acceptedBook.changed === true }
}

// ── 唯一读数出口 ─────────────────────────────────────────────────────────────

function emptyReadings() {
  return {
    active: false,
    period: null,
    status: null,
    fuel: null,
    lastWaveRevision: null,
    startedAt: null,
    bookState: null,
    obligations: null,
    appendix: null,
    remaining: null,
    discovery: null,
    reportsFresh: null,
    terminal: null,
    stopReason: null,
    accepted: null,
  }
}

/**
 * 检查期读数（唯一出口）。旧书没有 `meta.checkingState` ⇒ `active:false`、新字段为 null。
 *
 * @param {string} project 书号
 * @param {object|null} [meta] 同一刻的 meta（缺则现读）
 * @returns {{
 *   active: boolean, period: number|null, status: string|null,
 *   fuel: {total: number, used: number, remaining: number}|null,
 *   lastWaveRevision: string|null, startedAt: number|null,
 *   bookState: 'checking'|'waiting'|'done'|null,
 *   obligations: {total: number, open: number, items: object[]}|null,
 *   appendix: {count: number, items: object[]}|null,
 *   remaining: number|null,
 *   discovery: {complete: boolean, missing: string[]}|null,
 *   reportsFresh: boolean|null,
 *   terminal: 'running'|'converged'|'stopped'|null,
 *   stopReason: object|null, accepted: object|null,
 * }}
 */
export function checkingReadings(project, meta = null) {
  const current = meta ?? readMeta(project)
  const state = current?.checkingState
  if (current === null || state === null || state === undefined || typeof state !== 'object') {
    return emptyReadings()
  }
  const total = Number.isFinite(state.fuel?.total) ? state.fuel.total : 0
  const used = Number.isFinite(state.fuel?.used) ? state.fuel.used : 0
  const fuel = { total, used, remaining: Math.max(0, total - used) }
  const inspections = inspectReports(project, current)
  const progress = checkingDiscoveryProgress(project, current, { inspections })
  const frozen = state.frozenAt !== null && state.frozenAt !== undefined
  const accepted = state.accepted !== null && state.accepted !== undefined
  const obligations = safeArray(state.obligations).map((item) => {
    let status = 'open'
    if (item.origin === 'chapter') status = chapterObligationStatus(project, item, progress)
    else if (item.origin === 'final' || item.origin === 'cross') status = reportObligationStatus(item, inspections)
    // 到界收下：跨章/终检来源不伪造报告，只在读数里记「已由人收下」的覆盖。
    if (accepted && status === 'open' && (item.origin === 'final' || item.origin === 'cross')) {
      status = 'accepted-risk'
    }
    return {
      key: item.key,
      origin: item.origin,
      chapter: item.chapter ?? null,
      level: item.level ?? null,
      text: item.text ?? '',
      status,
    }
  })
  const open = obligations.filter((item) => item.status === 'open').length
  const appendixItems = safeArray(state.appendix).map((entry) => ({ ...entry }))
  const finalReportsFresh = inspections.final.fresh === true
  const bookState = current.status === 'delivered'
    ? 'done'
    : (current.status === 'awaiting-final-approval' || current.status === 'awaiting-final-decision' || state.status === 'converged' || state.status === 'stopped')
      ? 'waiting'
      : (checkingPeriodIsActive(current) ? 'checking' : null)
  // 「还剩 N」（检查期 04）：唯一算式＝剩余波次 ＋ 未清义务条数；读数里算一次，界面只取这一格。
  // 检查期不在「进行中／等待」态（旧书、无状态、交付后）⇒ null，调用方不显示、不猜。
  const remaining = bookState === 'checking' || bookState === 'waiting' ? fuel.remaining + open : null
  const terminal = state.status === 'converged'
    ? 'converged'
    : state.status === 'stopped'
      ? 'stopped'
      : 'running'
  return {
    active: checkingPeriodIsActive(current),
    period: Number.isSafeInteger(state.period) ? state.period : null,
    status: typeof state.status === 'string' ? state.status : null,
    fuel,
    lastWaveRevision: typeof state.lastWaveRevision === 'string' ? state.lastWaveRevision : null,
    startedAt: Number.isFinite(state.startedAt) ? state.startedAt : null,
    bookState,
    obligations: { total: obligations.length, open, items: obligations },
    appendix: { count: appendixItems.length, items: appendixItems },
    remaining,
    discovery: {
      complete: frozen || progress.complete === true,
      missing: frozen ? [] : progress.missing,
    },
    reportsFresh: finalReportsFresh,
    terminal,
    stopReason: state.stopReason ?? null,
    accepted: state.accepted ?? null,
  }
}
