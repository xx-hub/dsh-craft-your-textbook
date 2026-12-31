/**
 * 章级审计的**跨轮账**（诊断见 `.scratch/chapter-audit-loop/diagnosis.md`）。
 *
 * ## 病
 *
 * 2026-12-02 那本真书第 1 章在站 10 被重拼 9 次、四小时没出站；112 条 finding 里 82 条 repeat、
 * 116/116 条 `status:"open"`——**没有销账面、没有跨轮状态、没有轮数上限**。审计每轮整份覆盖
 * `工作区/audit-NN.md`，上一轮的 `fixed` 没人替它说话；同一处文本面下一轮被重新枚举时只能记成
 * 「新 finding」，于是「每轮都能挑出新的」成了枚举面的必然。
 *
 * ## 本模块装三件事
 *
 * 1. **跨轮身份**：每条 issue 有一个跨轮稳定的 `key`（报告自己写，缺了就按「文件＋问题」的
 *    规范化文本兜底）。同一处文本面在后续轮次沿用同一个 key ⇒ 上一轮 `fixed` 的项再出现时
 *    记成**回归**，⛔ 不再以 `new` 出现。
 * 2. **交接材料**：审计派单前算出两块正文——① 上一轮 findings（含每条状态）② 本轮正文相对
 *    上一轮审计快照的 diff。读盘与渲染都在本模块，派单拼装器只收**当值**。
 * 3. **轮数上限**：默认 {@link DEFAULT_AUDIT_ROUND_LIMIT} 轮、可按书配置；到顶且仍有未处置项
 *    ⇒ 停（账本记 `auditRounds`、未处置清单与停因），AFK 按 `afk-stop.js` 的停条件停住。
 *    ⛔ 到上限不是「通过」。
 *
 * ## ⚠️ 枚举面比现实窄在哪里
 *
 * - `key` 的兜底是**文本规范化后的 hash**：同一处问题被审计员换一种说法重写，兜底认不出是同一条
 *   （那要语义判断）；报告自己写 `key` 时不受这条限制。
 * - diff 是**行级**的：句内改几个字会整行标成删＋加，不证明「改的就是审计点名的那一句」。
 * - 只判「有没有跨轮状态、有没有停」；finding 判得对不对、审计员真读没读正文，一个字都不判。
 * - 轮数按**派单次数**计（有旧报告 ⇒ 下一轮），不按「审计员真的交了几份不同报告」计；
 *   审计失败没落盘的那一轮也算一轮（保守，提前停）。
 *
 * ## 依赖方向
 *
 * 纯函数（key／合并／diff／上限判定）不碰盘、不读时钟，判据可以直接喂合成报告；
 * 只有 `readAuditRoundInput()`／`snapshotAuditRound()`／`settleAuditRound()` 这三处碰盘，
 * 且都只被动作层（`actions/chapters.js`）调用。⛔ 拼装器（`dispatch-assembly.js`）不 import 本模块。
 */
import { createHash } from 'node:crypto'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { appendEvent, readMeta, updateMeta, workFile } from './engine.js'
import { contentRevision } from './chapter-assembly.js'
// 账本的**读侧**（三态读数、落点、形状归一）与「这一章审计过了没有」的**唯一读数**都住在
// `./chapter-audit-reading.js`：那一份只依赖纯模块 ＋ 盘，⛔ 不 import 本文件也不 import
// `engine.js` ⇒ 不成环。本文件只留**写侧**（合并／结算／轮次账）。
import {
  AUDIT_LEDGER_FILE_NAME,
  AUDIT_ROUNDS_META_KEY,
  auditLedgerPath,
  auditRoundsRowOf,
  chapterAuditReading,
  normalizeLedger,
  readAuditLedger,
  readAuditLedgerReading,
  unresolvedAuditIssues,
} from './chapter-audit-reading.js'
import { chapterArtifacts } from './engine/paths.js'
import { auditIssueIdentity, auditLevelBlocks, auditScopeOf, auditVerdict, readingsLine } from '../audit-semantics.js'
import { isPlainObject } from '../plain-object.js'
import { auditName } from '../domain-rules.js'
import { afkOn } from './afk.js'
import { AFK_STOP_SHAPE, stopAfk } from './afk-stop.js'

/** 每章审计轮数的**默认硬上限**（票面：默认 3，可配置）。 */
export const DEFAULT_AUDIT_ROUND_LIMIT = 3

/** 可配置范围的上界。⚠️ 这是实现选择，不是宿主限制；留出「人工决定多审几轮」的口子。 */
export const AUDIT_ROUND_LIMIT_CEILING = 20

/**
 * `meta` 上「机器自己发起的那一轮重审」那一格（书级账本，按章号索引）。
 *
 * 键住在这里而不在 `stale-reaudit.js`：**写它的是那个模块、清它与读它的是动作层**
 * （`actions/chapters.js` 的结算钩子），两边都 import 本模块 ⇒ 常量不落进任何一边，免得动作层
 * 反向 import 那个模块（那会成环）。
 *
 * 形状：`{ [章号]: { at, round, trigger } }`（在飞）或 `{ [章号]: { at, round, blocked, trigger } }`
 * （轮次用满、不可重审）。⛔ 它不是轮次账本身（那是 `AUDIT_ROUNDS_META_KEY`），只是「这一轮是谁派的」。
 */
export const STALE_REAUDIT_META_KEY = 'staleReaudit'

// 兼容面：这些读侧出口原先从本模块导出；账本的读法已搬进 `./chapter-audit-reading.js`，
// 这里**再导出**同一份实现（⛔ 不是第二份），免得既有读者（`test-audit-convergence.mjs` 那一族）断线。
// `AUDIT_LEDGER_FILE_NAME`（`工作区/audit-NN/ledger.json` 的文件名）与 `AUDIT_ROUNDS_META_KEY`
// （`meta.auditRounds` 那一格）也随读法一起搬过去了。
export {
  AUDIT_LEDGER_FILE_NAME,
  AUDIT_ROUNDS_META_KEY,
  auditLedgerPath,
  auditRoundsRowOf,
  readAuditLedger,
  readAuditLedgerReading,
  unresolvedAuditIssues,
}

/** 书级 lane 的目录（`工作区/audit-book/`；`b:` 前缀的 key 只住这里，⛔ 不进章账）。 */
export const AUDIT_BOOK_DIR_NAME = 'audit-book'

/** 审计条目状态闭集（与 `audit-semantics.js` 同一份；这里只在合并时做容错归一）。 */
const AUDIT_STATUSES = Object.freeze(['open', 'fixed', 'accepted-risk'])

/**
 * 读一个「每章最多审几轮」的输入（与 `workbench-knobs.readMaxConcurrentSubagents` 同一种三态出口）。
 *
 * @param {unknown} raw 书字段 `meta.auditRoundsMax`
 * @returns {{ok: true, value: number}|{ok: false}|null} `null` ＝没配（走默认）
 */
export function readAuditRoundLimit(raw) {
  if (raw === undefined || raw === null || raw === '') return null
  const n = Number(raw)
  if (!Number.isSafeInteger(n) || n < 1 || n > AUDIT_ROUND_LIMIT_CEILING) return { ok: false }
  return { ok: true, value: n }
}

/**
 * 这本书的审计轮数上限（默认 3）。配坏了**响亮失败**：⛔ 不静默夹到边界、⛔ 不静默回落默认。
 *
 * @param {object|null|undefined} meta 书的 `project.json`（或 `书.json`）
 * @returns {number}
 */
export function auditRoundLimitOf(meta) {
  const read = readAuditRoundLimit(meta?.auditRoundsMax)
  if (read === null) return DEFAULT_AUDIT_ROUND_LIMIT
  if (read.ok !== true) {
    throw new Error(`这本书的审计轮数上限（auditRoundsMax=${JSON.stringify(meta?.auditRoundsMax)}）不合法：`
      + `要是 1-${AUDIT_ROUND_LIMIT_CEILING} 之间的整数（不配就是默认 ${DEFAULT_AUDIT_ROUND_LIMIT} 轮）`)
  }
  return read.value
}

// 身份尺子（去行号／折空白／NFKC）住在 `audit-semantics.js`——通过语义与兜底 key 共用同一份，
// ⛔ 本文件不再抄第二份。这里再导出，是因为此前本模块的读者从这一处取它。
export { auditIssueIdentity }

/** 兜底 key：身份文本的短 hash（报告自己写 `key` 时不用它）。 */
function textKeyOf(text) {
  return createHash('sha256').update(auditIssueIdentity(text), 'utf8').digest('hex').slice(0, 16)
}

/**
 * 一条 issue 的跨轮 key：报告写的 `key` 优先，缺了就按文本兜底。
 *
 * @param {{key?: unknown, text?: unknown}} issue
 * @returns {string}
 */
export function auditIssueKey(issue) {
  if (isPlainObject(issue) && typeof issue.key === 'string' && issue.key.trim() !== '') {
    return `k:${issue.key.trim()}`
  }
  return `t:${textKeyOf(issue?.text)}`
}

/** 报告里 `issues` 这一格（缺／坏 ⇒ 空数组；形状问题归 `auditVerdict` 点，不在这里重复判）。 */
function issuesOf(report) {
  return Array.isArray(report?.issues) ? report.issues : []
}

/** 一条 issue 的状态（坏值按 `open` 记：不知道修没修 ⇒ 未处置，⛔ 不洗成 fixed）。 */
function statusOf(issue) {
  return AUDIT_STATUSES.includes(issue?.status) ? issue.status : 'open'
}

/**
 * 上一轮 findings 的**人读正文**（派单槽 `{{上一轮 findings（含每条状态）}}` 的值）。
 *
 * 全量给，不筛：`fixed`／`accepted-risk` 恰恰是这一块存在的理由——它们是**销账面**，不是噪声。
 * 超长保护只防「报告被塞爆」：截到 10,000 字符时**明说截了**，并指向完整报告。
 *
 * @param {object|null} ledger 跨轮账（优先；它带着「本轮报告没再提、但上一轮已修」的条目）
 * @param {object|null} [report] 上一轮报告（账本还没有时的回落）
 * @returns {string}
 */
export function formatPreviousFindings(ledger, report = null) {
  const issues = Array.isArray(ledger?.issues)
    ? ledger.issues
    : issuesOf(report).filter((issue) => isPlainObject(issue)).map((issue) => ({
      key: auditIssueKey(issue),
      text: issue.text,
      level: issue.level,
      status: statusOf(issue),
      reason: issue.reason,
      confirmedBy: issue.confirmedBy,
    }))
  if (issues.length === 0) {
    return '（上一轮审计报告没有 findings 条目——这不等于「全部修好了」，只说明上一轮没落条目；按当前正文判。）'
  }
  const counts = { open: 0, fixed: 0, 'accepted-risk': 0, other: 0 }
  const lines = []
  for (const issue of issues) {
    const status = AUDIT_STATUSES.includes(issue.status) ? issue.status : 'open'
    counts[status] += 1
    const level = typeof issue.level === 'string' ? issue.level : '（级别缺）'
    const risk = status === 'accepted-risk'
      ? `（reason：${issue.reason ?? '（缺）'}；confirmedBy：${issue.confirmedBy ?? '（缺）'}）`
      : ''
    const regressed = issue.regressedFromFixed === true ? '（上一轮标 fixed、这一轮又出现：按回归处理，⛔ 不许当新 finding）' : ''
    // 打印**裸 key**（盘上账里的 `k:` 前缀是内部命名空间）——审计员照抄这一串回来，合账按 `k:<key>` 认。
    const displayKey = typeof issue.key === 'string' && issue.key.startsWith('k:') ? issue.key.slice(2) : issue.key
    lines.push(`- [${displayKey}] ${level}／${status}${regressed}：${issue.text}${risk}`)
  }
  const summary = `（共 ${issues.length} 条：open=${counts.open}、fixed=${counts.fixed}、accepted-risk=${counts['accepted-risk']}；`
    + '这些状态跨轮沿用——`fixed` 的项这一轮不许再报成新问题，`accepted-risk` 必须带 reason 与 confirmedBy。）'
  let body = lines.join('\n')
  if (body.length > 10000) {
    let kept = 0
    let used = 0
    const clipped = []
    for (const line of lines) {
      if (used + line.length > 10000) break
      clipped.push(line)
      used += line.length + 1
      kept += 1
    }
    body = `${clipped.join('\n')}\n- …（还有 ${lines.length - kept} 条没显示：完整清单见上一轮报告与 \`工作区/audit-NN/round-K.md\` 快照）`
  }
  return `${summary}\n${body}`
}

/**
 * 行级 diff（派单槽 `{{本轮正文改动（相对上一轮）}}` 的值）。
 *
 * 形状固定成 `@@ 旧 12-14 → 新 12-15 @@` 加 `+`／`-` 行，够审计员定位「这句是不是改过的」；
 * ⛔ 不判改动对不对。超 6,000 字符时**明说截到哪**（完整正文仍在 `工作区/chapter-NN.md`）。
 *
 * @param {string|null} previousText 上一轮审计时那一份正文快照
 * @param {string|null} currentText 本轮要审的正文
 * @returns {string}
 */
export function formatChapterDiff(previousText, currentText) {
  if (typeof previousText !== 'string') {
    return '（这是第 1 轮审计：没有上一轮正文快照可比。按当前正文从零判。）'
  }
  if (typeof currentText !== 'string') {
    return '（当前章正文读不出来——先让机器按分片拼好正文再派审计；⛔ 不许拿旧稿审出 passed。）'
  }
  if (previousText === currentText) {
    return '（正文与上一轮审计时逐字相同：上一轮没有改动。上一轮 findings 里标 fixed 的项若还在正文里，按回归报，⛔ 不许当成新问题。）'
  }
  const a = previousText.split(/\r?\n/u)
  const b = currentText.split(/\r?\n/u)
  const n = a.length
  const m = b.length
  // LCS 表（章正文 <200 行；n×m > 250k 时退回「整段替换」摘要，⛔ 不拼一张会爆的表）。
  if (n * m > 250000) {
    return `（正文改动过大（旧 ${n} 行／新 ${m} 行），这里不给逐行 diff：完整正文见 \`工作区/chapter-NN.md\`，上一轮快照见 \`工作区/audit-NN/body-K.md\`。）`
  }
  const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1))
  for (let i = n - 1; i >= 0; i -= 1) {
    for (let j = m - 1; j >= 0; j -= 1) {
      dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1])
    }
  }
  const ops = []
  let i = 0
  let j = 0
  while (i < n && j < m) {
    if (a[i] === b[j]) {
      ops.push({ kind: 'same', text: a[i], oldLine: i + 1, newLine: j + 1 })
      i += 1
      j += 1
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      ops.push({ kind: 'del', text: a[i], oldLine: i + 1, newLine: null })
      i += 1
    } else {
      ops.push({ kind: 'add', text: b[j], oldLine: null, newLine: j + 1 })
      j += 1
    }
  }
  while (i < n) { ops.push({ kind: 'del', text: a[i], oldLine: i + 1, newLine: null }); i += 1 }
  while (j < m) { ops.push({ kind: 'add', text: b[j], oldLine: null, newLine: j + 1 }); j += 1 }

  // 只保留改动附近 1 行上下文，并合并成 hunk。
  const keep = new Set()
  ops.forEach((op, index) => {
    if (op.kind === 'same') return
    for (let at = Math.max(0, index - 1); at <= Math.min(ops.length - 1, index + 1); at += 1) keep.add(at)
  })
  const hunks = []
  let run = null
  ops.forEach((op, index) => {
    if (!keep.has(index)) {
      run = null
      return
    }
    if (run === null) {
      run = { ops: [], oldStart: op.oldLine ?? '', newStart: op.newLine ?? '' }
      hunks.push(run)
    }
    run.ops.push(op)
  })
  const lines = []
  let used = 0
  let clipped = false
  for (const hunk of hunks) {
    const oldNumbers = hunk.ops.filter((op) => op.oldLine !== null).map((op) => op.oldLine)
    const newNumbers = hunk.ops.filter((op) => op.newLine !== null).map((op) => op.newLine)
    const head = `@@ 旧 ${oldNumbers[0] ?? '—'}-${oldNumbers[oldNumbers.length - 1] ?? '—'}`
      + ` → 新 ${newNumbers[0] ?? '—'}-${newNumbers[newNumbers.length - 1] ?? '—'} @@`
    const block = [head]
    for (const op of hunk.ops) {
      block.push(`${op.kind === 'same' ? ' ' : op.kind === 'del' ? '-' : '+'}${op.text}`)
    }
    const text = block.join('\n')
    if (used + text.length > 6000) { clipped = true; break }
    lines.push(text)
    used += text.length + 1
  }
  const body = lines.join('\n\n')
  return clipped
    ? `${body}\n\n（diff 只给到 6,000 字符：完整正文见 \`工作区/chapter-NN.md\`，上一轮快照见 \`工作区/audit-NN/body-K.md\`。）`
    : body
}

/**
 * 把本轮报告合进跨轮账（**纯函数**：不读盘、不读时钟；`at` 由调用方给）。
 *
 * 三条规则：
 * 1. 先按 `key` 认，再按**规范化文本**认——报告没沿用 key 时，同一处文本面仍并回老条目；
 * 2. 上一轮 `fixed`、这一轮 `open` ⇒ `regressedFromFixed: true`，`firstRound` 保持老轮次
 *    ⇒ 它**不是 new**；
 * 3. 本轮报告没再提的老条目**不丢**：`fixed`／`accepted-risk` 原样留着（销账面），
 *    `open` 原样留着（未处置），并记 `absentRounds`。
 *
 * 另存一格机器原样搬运的字段：本轮报告里的 `matrix`（范例章审计的文档矩阵）**逐字**进账本——
 * 它是 `工作区/audit-NN.md` 的渲染源之一（见 {@link renderAuditReport}），不算第四条规则，
 * 只是「报告是账本的视图」缺的那一步落盘。
 *
 * @param {object|null} previous 上一轮账（首轮传 `null`）
 * @param {object|null} report 本轮审计报告（`{issues:[...]}`）
 * @param {{round: number, chapter: number, at: number, limit: number}} input
 * @returns {object} 新账
 */
export function mergeAuditLedger(previous, report, { round, chapter, at, limit }) {
  // 章账只收 `scope:"chapter"` 且 `tracked !== false` 的条目：书级项归书级 lane（`b:` 前缀），
  // 提示级的「不进账本」观察（`tracked:false`）在这里被挡掉——⛔ 不是第三条通过态。
  const prevIssues = (Array.isArray(previous?.issues) ? previous.issues : [])
    .filter((entry) => isPlainObject(entry) && auditScopeOf(entry) !== 'book' && entry.tracked !== false)
  const prevByKey = new Map(prevIssues.map((entry) => [entry.key, entry]))
  const prevByText = new Map()
  for (const entry of prevIssues) {
    const identity = auditIssueIdentity(entry.text)
    // 同文本两条老条目 ⇒ 认不出是哪一条，⛔ 不猜（留给 key 那一半）。
    prevByText.set(identity, prevByText.has(identity) ? null : entry)
  }
  const nextIssues = []
  const seenKeys = new Set()
  for (const raw of issuesOf(report)) {
    if (!isPlainObject(raw)) continue
    if (auditScopeOf(raw) === 'book') continue
    if (raw.tracked === false) continue
    const key = auditIssueKey(raw)
    const identity = auditIssueIdentity(raw.text)
    const byText = identity === '' ? undefined : prevByText.get(identity)
    const prev = prevByKey.get(key) ?? (byText ?? undefined)
    const entryKey = typeof prev?.key === 'string' && prev.key !== '' ? prev.key : key
    if (seenKeys.has(entryKey)) continue
    seenKeys.add(entryKey)
    const status = statusOf(raw)
    // 检查期冻结后的新发现把 `appendix: true` 落在报告 issue 上（`checking-liveness/02`）：
    // 合账必须原样保留这一格（含 `previous` 继承／回归），否则账本重写会把「不阻断」洗回阻断。
    const appendix = raw.appendix === true || prev?.appendix === true
    nextIssues.push({
      key: entryKey,
      scope: 'chapter',
      tracked: true,
      text: raw.text,
      level: raw.level,
      status,
      ...(appendix ? { appendix: true } : {}),
      reason: typeof raw.reason === 'string' && raw.reason !== '' ? raw.reason : (prev?.reason ?? null),
      confirmedBy: typeof raw.confirmedBy === 'string' && raw.confirmedBy !== ''
        ? raw.confirmedBy
        : (prev?.confirmedBy ?? null),
      firstRound: Number.isSafeInteger(prev?.firstRound) ? prev.firstRound : round,
      lastRound: round,
      lastSeenRound: round,
      reportedRounds: [...(Array.isArray(prev?.reportedRounds) ? prev.reportedRounds : []), round],
      absentRounds: [],
      previousStatus: prev?.status ?? null,
      regressedFromFixed: prev?.status === 'fixed' && status === 'open',
      history: [...(Array.isArray(prev?.history) ? prev.history : []), { round, status, at }],
    })
  }
  for (const prev of prevIssues) {
    if (seenKeys.has(prev.key)) continue
    seenKeys.add(prev.key)
    nextIssues.push({
      ...prev,
      scope: 'chapter',
      tracked: true,
      status: AUDIT_STATUSES.includes(prev.status) ? prev.status : 'open',
      lastSeenRound: Number.isSafeInteger(prev.lastSeenRound) ? prev.lastSeenRound : prev.firstRound,
      absentRounds: [...(Array.isArray(prev.absentRounds) ? prev.absentRounds : []), round],
    })
  }
  const fresh = nextIssues.filter((entry) => entry.firstRound === round)
  const regressions = nextIssues.filter((entry) => entry.regressedFromFixed === true)
  const rounds = Array.isArray(previous?.rounds) ? previous.rounds.slice() : []
  rounds.push({
    round,
    at,
    chapter,
    limit,
    reported: issuesOf(report).filter((raw) => isPlainObject(raw) && auditScopeOf(raw) !== 'book' && raw.tracked !== false).length,
    new: fresh.length,
    regressions: regressions.length,
    fixed: nextIssues.filter((entry) => entry.status === 'fixed').length,
    acceptedRisk: nextIssues.filter((entry) => entry.status === 'accepted-risk').length,
    open: nextIssues.filter((entry) => entry.status === 'open').length,
  })
  return {
    version: 2,
    scope: 'chapter',
    chapter,
    limit,
    currentRound: round,
    updatedAt: at,
    // 到上限仍 open ⇒ `blocked`（`stopped` 是兼容别名）；这里先继承上一轮，结算处按本轮裁决重写。
    blocked: previous?.blocked === true,
    // ── 范例章审计的**文档矩阵**原样存住（2026-12-19 那次真机交工打回的形状）──────────
    // 病：`工作区/audit-NN.md` 是账本的**渲染件**，而 `checkGoldAudit()` 要读的 `matrix` 从来没进过
    // 账本 ⇒ 机器每渲染一次就把闸要的那个字段抹掉一次（这一章再交一次必被「缺文档矩阵」打回）。
    // 这里把它**原样**存住：⛔ 不逐项搬运（`{file, quote}` 之外的键也是审计员交的东西，机器不裁）。
    // ⚠️ 只认**本轮报告**里那一份：这一轮报告没给 `matrix` ⇒ 账本里就没有它，⛔ 不拿上一轮的顶替
    //    （顶替会让「这一轮没交矩阵」悄悄过闸，`checkGoldAudit` 的强度就变了）。
    ...(Array.isArray(report?.matrix) ? { matrix: report.matrix } : {}),
    rounds,
    issues: nextIssues,
  }
}

/**
 * 跨轮判据：空数组＝这一轮的报告把上一轮的状态接住了；非空＝**不许落盘／不许放行**的那种坏形状。
 *
 * 两条：
 * 1. `accepted-risk` 必须带非空 `reason` 与 `confirmedBy`（这一条与 `audit-semantics` 同口径，
 *    这里再判一次是为了让「拿掉跨轮状态」的变异体能被同一条判据咬住）；
 * 2. 本轮记为 new（`firstRound === currentRound`）的条目，若上一轮同一处文本面是 `fixed`
 *    ⇒ 报「fixed 以 new 出现」。上一轮账是 `null` 时这一条判不了（首轮没有历史）——那正是
 *    「整份覆盖」变异体要露出来的地方：变异体拿 `null` 去合并，检测器拿**真上一轮账**来对。
 *
 * @param {object} ledger 本轮合并后的账
 * @param {object|null} previous 上一轮账（首轮 `null`）
 * @returns {string[]}
 */
export function crossRoundProblems(ledger, previous) {
  const problems = []
  for (const entry of Array.isArray(ledger?.issues) ? ledger.issues : []) {
    if (entry?.status === 'accepted-risk') {
      if (typeof entry.reason !== 'string' || entry.reason.trim() === '') {
        problems.push(`[${entry.key}] accepted-risk 缺 reason（为什么可以接受这个风险）`)
      }
      if (typeof entry.confirmedBy !== 'string' || entry.confirmedBy.trim() === '') {
        problems.push(`[${entry.key}] accepted-risk 缺 confirmedBy（谁确认接受这个风险）`)
      }
    }
  }
  if (previous === null || previous === undefined) return problems
  const prevIssues = Array.isArray(previous.issues) ? previous.issues : []
  const prevByText = new Map()
  for (const entry of prevIssues) prevByText.set(auditIssueIdentity(entry.text), entry)
  const currentRound = Number.isSafeInteger(ledger?.currentRound) ? ledger.currentRound : null
  for (const entry of Array.isArray(ledger?.issues) ? ledger.issues : []) {
    if (currentRound === null || entry.firstRound !== currentRound) continue
    const prev = prevByText.get(auditIssueIdentity(entry.text))
    if (prev?.status === 'fixed') {
      problems.push(`[${entry.key}] 上一轮标 fixed 的项这一轮以 new 出现（同一处文本面）——`
        + '跨轮状态没接住：覆盖时也要带旧状态，或改成追加')
    }
  }
  return problems
}

/**
 * 轮数上限的判定（纯函数）。
 *
 * 到上限就算**停**，不管未处置清单空不空：账本不合法／报告形状坏也可能让 `passed=false`
 * 而 `open=0`，那一档同样不许静默进站 11。
 *
 * ⚠️ 2026-12-14：`round` 是**本循环**里的第几轮（不是这一生的第几轮）——
 * 额度按收敛循环算，见 {@link auditCycleOf}。同一次循环里不通过就照旧累加、撞上限照旧停在站 10 等人；
 * 这一条**不放宽**。
 *
 * @param {{round: number, limit: number, passed: boolean, unresolved?: object[]}} input
 * @returns {{stop: boolean, reason: string}} `stop:false` 时 `reason` 为空串
 */
export function auditRoundLimitVerdict({ round, limit, passed, unresolved = [] }) {
  if (passed === true) return { stop: false, reason: '' }
  if (!Number.isSafeInteger(round) || !Number.isSafeInteger(limit) || round < limit) {
    return { stop: false, reason: '' }
  }
  const list = Array.isArray(unresolved) ? unresolved : []
  const names = list.slice(0, 5).map((entry) => (typeof entry?.text === 'string' ? entry.text : entry?.key)).filter(Boolean)
  const tail = names.length === 0 ? '没有可列的未处置条目（报告形状／读数没过）' : names.join('；')
  return {
    stop: true,
    // 文案里「本循环」是有意的：账本上要能看出这是**这一次收敛循环**用满了额度，
    // 而不是这一章一生审了多少轮。⚠️ 既有断言按 `N 轮上限` 匹配，这一段逐字保留。
    reason: `章级审计本循环已到 ${limit} 轮上限，仍未通过：未处置 ${list.length} 条（${tail}）——`
      + '按设计停在站 10 等人，⛔ 不静默进站 11',
  }
}

/**
 * 本轮结算之后「该不该再开一轮／再派一次重审」的**唯一判据**（纯函数，契约 2）。
 *
 * 只认两件事：
 *   · **回归**：某个 key 曾经 `fixed`／`accepted-risk`，本轮报告又把它报回 `open`
 *     （`mergeAuditLedger` 的 `regressedFromFixed`／`previousStatus` 记的事实，限本轮报回来的条目）；
 *   · **新增阻断级**：本轮报告里出现账本中**没有**的 `错误`／`警告` 级 `open`
 *     （`firstRound === 本轮`，级别按 {@link auditLevelBlocks} 那把尺子）。
 *
 * ⛔ 提示级新增、提示级重报、以及「同一阻断级仍未修（非新增）」都**不构成**再派一次的理由——
 * 后者由「这一轮没过 ⇒ 在这一轮循环里继续」承接（返工／重做那一路），⛔ 不许长出第二台派单机。
 * `lastPassed` 交回调用方（消费点：`stale-reaudit.js` 只在「上一轮没过、又没有这两件事」时不派）。
 *
 * @param {object|null} ledger 合并后的跨轮账（`settleAuditRound` 落的那一份）
 * @returns {{again: boolean, regressions: object[], newBlocking: object[],
 *   lastRound: number|null, lastPassed: boolean|null}}
 */
export function auditFollowUpVerdict(ledger) {
  const issues = (Array.isArray(ledger?.issues) ? ledger.issues : [])
    .filter((entry) => isPlainObject(entry) && auditScopeOf(entry) !== 'book')
  const rounds = Array.isArray(ledger?.rounds) ? ledger.rounds.filter(isPlainObject) : []
  const lastEntry = rounds.length > 0 ? rounds[rounds.length - 1] : null
  const lastRound = Number.isSafeInteger(ledger?.currentRound)
    ? ledger.currentRound
    : (Number.isSafeInteger(lastEntry?.round) ? lastEntry.round : null)
  const lastPassed = lastEntry === null ? null : auditRoundPassedOf(lastEntry)
  if (lastRound === null) return { again: false, regressions: [], newBlocking: [], lastRound, lastPassed }
  // 只看**本轮报回来的**条目（`lastRound === 本轮`）：账上留着的老回归不是「本轮又回到 open」。
  const reported = issues.filter((entry) => entry.lastRound === lastRound)
  const regressions = reported.filter((entry) => entry.status === 'open'
    && (entry.regressedFromFixed === true
      || entry.previousStatus === 'fixed'
      || entry.previousStatus === 'accepted-risk'))
  const newBlocking = reported.filter((entry) => entry.status === 'open'
    && entry.firstRound === lastRound
    && auditLevelBlocks(entry.level))
  return {
    again: regressions.length > 0 || newBlocking.length > 0,
    regressions,
    newBlocking,
    lastRound,
    lastPassed,
  }
}

/**
 * 判「轮数上限被拿掉」的反证：账本已经超过默认轮数、却没有任何 `stopped` 记录 ⇒ 这是坏账。
 *
 * ⚠️ 只给判据用（生产不调用它做判停）；它把「没有上限」这种变异体变成一条可读的问题。
 *
 * ⚠️ 2026-12-14：**上一轮通过**的账不算坏账——上限管的是「收敛不了的循环」，
 * 一轮审计通过了就是收口了；那之后正文又改过（检查记录变旧）再开的轮次不是同一圈循环
 * （同 {@link auditRoundLimitVerdict} 与 {@link auditDispatchRoundVerdict} 的口径）。
 * 所以这一条的病变面收窄成「跑了超过上限、既没有停、也没有通过」。
 *
 * @param {object} ledger 跨轮账
 * @param {object|null} metaRow `meta.auditRounds[章号]`
 * @returns {string[]}
 */
export function auditRoundLedgerProblems(ledger, metaRow = null) {
  const problems = []
  const rounds = Array.isArray(ledger?.rounds) ? ledger.rounds.length : 0
  // ⚠️ 2026-12-14：自动跑自己把上限调高之后，**本书的上限**才是尺子——
  // 拿默认 3 去量一本上限已调到 5 的书，会把「按新额度正常跑」误判成「上限没生效」。
  // 上行没读取数／没配过 ⇒ 仍按默认 3 量（与改造前逐字同值）。
  const configured = Number.isSafeInteger(metaRow?.max) && metaRow.max > 0 ? metaRow.max : DEFAULT_AUDIT_ROUND_LIMIT
  if (rounds > configured && metaRow?.stopped !== true && metaRow?.passed !== true) {
    problems.push(`审计已经跑了 ${rounds} 轮（这本书的上限 ${configured}），账本里却没有 stopped 记录：`
      + '轮数上限没生效（⛔ 到上限不是「继续审」）')
  }
  if (metaRow?.stopped === true && !Array.isArray(metaRow.unresolved)) {
    problems.push('到上限停住的账本缺「未处置清单」（unresolved）')
  }
  if (metaRow?.stopped === true && (typeof metaRow.stopReason !== 'string' || metaRow.stopReason.trim() === '')) {
    problems.push('到上限停住的账本缺停因（stopReason）')
  }
  return problems
}

/**
 * 一轮审计是不是**通过**了（读侧口径，新老账同一份）。
 *
 * 新账的轮次条目带 `passed`；老账只有 `open`（本轮未处置条数）⇒ 按 `open === 0` 认通过——
 * 这一点是**读侧前向兼容**，不是第二套判据：`passed` 本来的定义就是「open 清零 ∧ 形状 ∧ 跨轮判据」，
 * 而形状问题在老账里没有留痕（那是结算那一刻的读数）。⚠️ 窄处：老账里「0 条 open 但形状坏」
 * 的那一轮会被认成通过——真书上没有这种轮次（形状坏会落 `shapeProblems`，且 hint 已点名）。
 *
 * @param {{round?: number, passed?: boolean|null, open?: number}|null} entry 账本 `rounds[]` 的一条
 * @returns {boolean}
 */
function auditRoundPassedOf(entry) {
  if (typeof entry?.passed === 'boolean') return entry.passed === true
  return Number(entry?.open) === 0
}

/**
 * 一次**收敛循环**的读数（纯函数）。
 *
 * ## 这一格为什么要有（维护者 2026-12-14 的裁决）
 *
 * 轮次上限的口径是「这一章**一生**用了几轮」，而它该管的是「**一次收敛循环**用了几轮」：
 * 真书第 5 章第 1–7 轮全部通过（收口），终检期正文又被合法改过 ⇒ 机器派第 8 轮（01 票的例外）
 * ⇒ 第 8 轮抓到真问题 ⇒ 改稿重拼 ⇒ 要开第 9 轮 ⇒ 撞上「一生上限 7」被判死。
 * 那一次循环其实只用了 **2 轮**。于是「通过之后又被改过」这种终检期最常见的事，每次都要吃掉
 * 一生额度 ⇒ 第三次改正文就把自己堵死，又回到「只能靠人」。
 *
 * ## 判据（`AGENTS.md`：判据只此一处）
 *
 * 循环起点 ＝ **最近一次通过**的下一轮；一次都没通过 ⇒ 从第 1 轮起（老书这一支与旧行为等价）。
 * `cycleRoundsUsed` ＝ 起点之后已结算的轮数；`nextCycleRound` ＝ 下一轮在本循环里的序号。
 * ⛔ 本函数**不改** `meta.auditRounds` 的任何既有字段语义（`rounds` / `max` / `passed` / `open` /
 * `blocked` / `stopped` / `stopReason` / `unresolved` 全部照旧），只多算出循环视图。
 *
 * @param {{ledger?: object|null, lifetimeRounds?: number, passedRounds?: number[]}} input
 *   `ledger`＝跨轮账（`rounds[]` 里带 `passed` 的条目是**第一事实源**）；
 *   `lifetimeRounds`＝这一生已结算到第几轮（调用方给：`meta.auditRounds[章号].rounds`／
 *   账本 `currentRound`／快照现算三者的最大值）；
 *   `passedRounds`＝**账本读不出时**从别处回推出来的「通过过的轮次」：
 *   `meta.auditRounds[ch].passed === true` 那一格给 `rounds`，`工作区/audit-NN/round-K.md`
 *   快照里的 `passed:true` 给 K。⛔ 「通过过」不许只活在跨轮账这一个派生件里。
 * @returns {{cycleStartedAtRound: number, cycleRoundsUsed: number}}
 */
export function auditCycleOf({ ledger = null, lifetimeRounds = 0, passedRounds = [] } = {}) {
  const rounds = Array.isArray(ledger?.rounds) ? ledger.rounds : []
  let cycleStartedAtRound = 1
  for (const entry of rounds) {
    const round = Number(entry?.round)
    if (!Number.isSafeInteger(round) || round < 1) continue
    if (auditRoundPassedOf(entry)) cycleStartedAtRound = round + 1
  }
  // 账本读不出时的回推：外来的「通过过的轮次」按同一个口径并入（取最大者 +1）。
  for (const value of Array.isArray(passedRounds) ? passedRounds : []) {
    const round = Number(value)
    if (!Number.isSafeInteger(round) || round < 1) continue
    if (round + 1 > cycleStartedAtRound) cycleStartedAtRound = round + 1
  }
  const done = Number.isSafeInteger(lifetimeRounds) && lifetimeRounds > 0 ? lifetimeRounds : 0
  return { cycleStartedAtRound, cycleRoundsUsed: Math.max(0, done - cycleStartedAtRound + 1) }
}

/**
 * 从 `工作区/audit-NN/round-K.md` 快照回推「通过过的轮次」。
 *
 * 快照是**派单前**那份 `audit-NN.md` 的副本，而 `audit-NN.md` 是机器按账本渲染的
 * （`{passed, issues}`）⇒ 每份快照都带着**那一轮**的通过结论。账本读不出时，这是「通过过」
 * 唯一还活着的机器证据（另一条是 `meta.auditRounds[ch].passed`，只覆盖最后一轮）。
 *
 * ⚠️ 读不出／形状坏的快照跳过（它们本来就不带结论）；⛔ 不把「读不出」当「通过」。
 *
 * @param {string} project 书夹 id
 * @param {number} n 章号
 * @returns {number[]} 通过过的轮次（升序去重）
 */
function passedRoundsFromSnapshots(project, n) {
  const dir = workFile(project, auditName(n).replace(/\.md$/u, ''))
  if (!existsSync(dir)) return []
  let names = []
  try { names = readdirSync(dir) } catch { return [] }
  const passed = new Set()
  for (const name of names) {
    const match = /^round-(\d+)\.md$/u.exec(name)
    if (match === null) continue
    try {
      const parsed = JSON.parse(readFileSync(join(dir, name), 'utf8'))
      if (parsed?.passed === true) passed.add(Number(match[1]))
    } catch { /* 这份快照读不出：它不提供结论，⛔ 不当通过也不当未通过 */ }
  }
  return [...passed].sort((left, right) => left - right)
}

/**
 * 某一章此刻的**循环读数 ＋ 本轮额度的有效 `blocked`**（读盘：跨轮账 ＋ `meta.auditRounds`）。
 *
 * `blocked` 是**派生的**：本循环已用满 `limit` 轮且没有通过 ⇒ 停（照旧停在站 10 等人处置）。
 * ⚠️ **不再信 `meta.auditRounds[章号].blocked` 这个存下来的布尔**：01 票那版按「一生轮次」判停，
 * 真书第 5 章的 `blocked:true`（第 8 轮 >= 一生上限 7）在新口径下其实只用了 1 轮——信旧布尔
 * 就是让旧 bug 的结论继续把人挡在门外。⛔ 这里不改写那一格：它是历史结算的读数，等下一次结算
 * 由 `settleAuditRound()` 按新口径重写（自愈）。
 *
 * ⚠️ `auditRoundLimitOf()` 配坏时**照它自己的响亮失败抛**（不在这里夹边界）；读它的调用点自己决定。
 *
 * @param {string} project 书夹 id
 * @param {number} n 1 起的章号
 * @param {object|null} [meta] 已读的账本（省一次读盘）
 * ⚠️ 账本**读不出**时：
 *   · `cycleStartedAtRound` 用 `meta.auditRounds[ch].passed` ＋ `round-K.md` 快照回推（⛔ 不退回「一次都没通过」）；
 *   · 返回 `ledgerStatus`／`ledgerProblem`，调用方据此**点名**，⛔ 不许静默。
 *
 * @returns {{limit: number, lifetimeRounds: number, cycleStartedAtRound: number,
 *   cycleRoundsUsed: number, nextCycleRound: number, blocked: boolean,
 *   ledgerStatus: 'ok'|'absent'|'unreadable', ledgerProblem: string|null}}
 */
export function auditCycleReading(project, n, meta = null) {
  const bookMeta = meta ?? readMeta(project)
  const limit = auditRoundLimitOf(bookMeta)
  const row = auditRoundsRowOf(bookMeta, n)
  const reading = readAuditLedgerReading(project, n)
  const ledger = reading.ledger
  const lifetimeRounds = Math.max(
    Number.isSafeInteger(row?.rounds) ? row.rounds : 0,
    Number.isSafeInteger(ledger?.currentRound) ? ledger.currentRound : 0,
    auditRoundNumber(project, n) - 1,
  )
  // 账本不在／读不出 ⇒ 「通过过」从别处回推（⛔ 不许退回「一次都没通过」——那会把账本一坏变成 blocked）。
  const passedRounds = reading.status === 'ok'
    ? []
    : [
      ...(row?.passed === true && Number.isSafeInteger(row?.rounds) ? [row.rounds] : []),
      ...passedRoundsFromSnapshots(project, n),
    ]
  const { cycleStartedAtRound, cycleRoundsUsed } = auditCycleOf({ ledger, lifetimeRounds, passedRounds })
  return {
    limit,
    lifetimeRounds,
    cycleStartedAtRound,
    cycleRoundsUsed,
    nextCycleRound: cycleRoundsUsed + 1,
    blocked: cycleRoundsUsed >= limit,
    ledgerStatus: reading.status,
    ledgerProblem: reading.problem,
  }
}

/**
 * **派单那一刻**的轮数判定（纯函数）：这一章还能不能再开一轮审计。
 *
 * 与 {@link auditRoundLimitVerdict} 同一条口径（上限管的是**收敛不了的循环**，不是「审计总次数」）：
 * 一轮审计**通过了**就是收口 ⇒ 下一轮从**新循环的第 1 轮**起算（见 {@link auditCycleOf}）；
 * 同一个循环里没通过，就照旧累加、撞上限照旧停（那一档由 {@link auditCycleReading} 的 `blocked` 说）。
 *
 * 沿革：2026-12-14之前派单那一跳用的是裸比较 `round > limit`（推的是
 * **一生**轮次）；01 票补了一条「`lastPassed === true` 时照派」的例外，但一生轮次仍在涨——真书第 5 章
 * 第 7 轮通过后第 8 轮抓到真问题，第 9 轮又撞上「一生上限 7」（真机读数）。把轮次预算
 * 整体改成按循环算 ⇒ 那条「上一轮通过就照派」的例外被**更强的规则**吸收（通过后本来就从第 1 轮起算），
 * 本函数不再需要、也不再接受 `lastPassed` 这个口子（⛔ 留一个没人用的参数就是第二套口径）。
 *
 * @param {{round?: number, limit?: number}} input
 *   `round`＝**本循环**里下一轮的序号（{@link auditCycleReading} 的 `nextCycleRound`）；
 *   `limit`＝本书当前上限（`auditRoundsMax`，⛔ 本函数不动那个旋钮）。
 * @returns {{refuse: boolean, reason: string}} `refuse:false` 时 `reason` 为空串
 */
export function auditDispatchRoundVerdict({ round, limit } = {}) {
  if (!Number.isSafeInteger(round) || !Number.isSafeInteger(limit) || round <= limit) return { refuse: false, reason: '' }
  return {
    refuse: true,
    reason: `章级审计本循环已到 ${limit} 轮上限（下一轮是第 ${round} 轮，不再派）：按设计停在站 10 等人处置`,
  }
}

// ── 碰盘的那一半：快照、读交接材料、结算 ─────────────────────────────────────

// 跨轮账的落点（`auditLedgerPath`／`auditLedgerRel`）、形状归一（`normalizeLedger`）与三态读数
// （`readAuditLedgerReading`／`readAuditLedger`）都搬进了 `./chapter-audit-reading.js`——
// 它们与「这一章审计过了没有」是同一份判据的读侧，⛔ 本文件不再留第二份。

/** 写跨轮账（派生件；写不进去返回 false，⛔ 不拖垮派单／结算）。 */
function writeAuditLedger(project, n, ledger) {
  try {
    const path = auditLedgerPath(project, n)
    mkdirSync(join(workFile(project, auditName(n).replace(/\.md$/u, ''))), { recursive: true })
    writeFileSync(path, JSON.stringify(ledger, null, 2), 'utf8')
    return true
  } catch {
    return false
  }
}

/** 书级 lane 的落点（`工作区/audit-book/ledger.json`；⛔ 不写任何 `audit-NN/` 目录）。 */
export function auditBookLedgerPath(project) {
  return join(workFile(project, AUDIT_BOOK_DIR_NAME), AUDIT_LEDGER_FILE_NAME)
}

/** 读书级账；没有／读不出 ⇒ `null`（老书没有这一份，不炸）。 */
export function readAuditBookLedger(project) {
  try {
    const parsed = normalizeLedger(JSON.parse(readFileSync(auditBookLedgerPath(project), 'utf8')))
    return parsed === null ? null : { ...parsed, scope: 'book' }
  } catch {
    return null
  }
}

/** 写书级账（派生件；写不进去返回 false，⛔ 不拖垮结算）。 */
function writeAuditBookLedger(project, ledger) {
  try {
    mkdirSync(workFile(project, AUDIT_BOOK_DIR_NAME), { recursive: true })
    writeFileSync(auditBookLedgerPath(project), JSON.stringify(ledger, null, 2), 'utf8')
    return true
  } catch {
    return false
  }
}

/**
 * 把本轮报告里的**书级**条目并进书级账（**纯函数**：不读盘、不读时钟）。
 *
 * 书级 key 带 `b:` 前缀（`b:k:…`／`b:t:…`）——跨章审计与章账的 key 各有各的命名空间，
 * 同一处问题在别的章再被提一次时按 key／规范化文本认回同一条，⛔ 不按章重复记。
 *
 * @param {object|null} previous 上一轮书级账
 * @param {object|null} report 本轮审计报告
 * @param {{round: number, chapter?: number|null, at: number}} input
 * @returns {object} 新书级账
 */
export function mergeAuditBookLedger(previous, report, { round, chapter = null, at = 0 }) {
  const prevIssues = (Array.isArray(previous?.issues) ? previous.issues : []).filter(isPlainObject)
  const prevByKey = new Map(prevIssues.map((entry) => [entry.key, entry]))
  const prevByText = new Map()
  for (const entry of prevIssues) {
    const identity = auditIssueIdentity(entry.text)
    prevByText.set(identity, prevByText.has(identity) ? null : entry)
  }
  const nextIssues = []
  const seenKeys = new Set()
  const bookIssues = issuesOf(report).filter((raw) => isPlainObject(raw)
    && auditScopeOf(raw) === 'book' && raw.tracked !== false)
  for (const raw of bookIssues) {
    const key = `b:${auditIssueKey(raw)}`
    const identity = auditIssueIdentity(raw.text)
    const byText = identity === '' ? undefined : prevByText.get(identity)
    const prev = prevByKey.get(key) ?? (byText ?? undefined)
    const entryKey = typeof prev?.key === 'string' && prev.key !== '' ? prev.key : key
    if (seenKeys.has(entryKey)) continue
    seenKeys.add(entryKey)
    const status = statusOf(raw)
    // 检查期冻结后的新发现（`appendix:true`）在书级 lane 里同样只记附录、不拦交付：
    // 合账必须保留这一格（含上一轮继承），否则书级交付闸会把它当未清条目。
    const appendix = raw.appendix === true || prev?.appendix === true
    nextIssues.push({
      key: entryKey,
      scope: 'book',
      tracked: true,
      text: raw.text,
      level: raw.level,
      status,
      ...(appendix ? { appendix: true } : {}),
      reason: typeof raw.reason === 'string' && raw.reason !== '' ? raw.reason : (prev?.reason ?? null),
      confirmedBy: typeof raw.confirmedBy === 'string' && raw.confirmedBy !== ''
        ? raw.confirmedBy
        : (prev?.confirmedBy ?? null),
      firstRound: Number.isSafeInteger(prev?.firstRound) ? prev.firstRound : round,
      lastRound: round,
      lastSeenRound: round,
      reportedRounds: [...(Array.isArray(prev?.reportedRounds) ? prev.reportedRounds : []), round],
      absentRounds: [],
      previousStatus: prev?.status ?? null,
      regressedFromFixed: prev?.status === 'fixed' && status === 'open',
      history: [...(Array.isArray(prev?.history) ? prev.history : []), { round, status, at, chapter }],
    })
  }
  for (const prev of prevIssues) {
    if (seenKeys.has(prev.key)) continue
    seenKeys.add(prev.key)
    nextIssues.push({
      ...prev,
      scope: 'book',
      tracked: true,
      status: AUDIT_STATUSES.includes(prev.status) ? prev.status : 'open',
      lastSeenRound: Number.isSafeInteger(prev.lastSeenRound) ? prev.lastSeenRound : prev.firstRound,
      absentRounds: [...(Array.isArray(prev.absentRounds) ? prev.absentRounds : []), round],
    })
  }
  const rounds = Array.isArray(previous?.rounds) ? previous.rounds.slice() : []
  rounds.push({
    round,
    at,
    chapter,
    reported: bookIssues.length,
    new: nextIssues.filter((entry) => entry.firstRound === round).length,
    open: nextIssues.filter((entry) => entry.status === 'open').length,
  })
  // 书级条目的形状问题也留档：它们不拦章 done，但交付闸要能看见「书级 lane 的形状坏了」。
  const shapeProblems = auditVerdict(report, { ledger: null, scope: 'book' }).problems
  return {
    version: 2,
    scope: 'book',
    currentRound: round,
    updatedAt: at,
    rounds,
    issues: nextIssues,
    shapeProblems,
  }
}

/** 跨轮账里**仍未处置**的书级条目（`open`；交付闸列清单用）。 */
export function unresolvedBookAuditIssues(ledger) {
  return unresolvedAuditIssues(ledger).filter((entry) => auditScopeOf(entry) === 'book')
}

/** `工作区/audit-NN/` 里 `prefix-<K>.md` 的份数（K 从 1 起数连续的那一族）。 */
function snapshotCount(project, n, prefix) {
  const dir = workFile(project, auditName(n).replace(/\.md$/u, ''))
  if (!existsSync(dir)) return 0
  return readdirSync(dir).filter((name) => new RegExp(`^${prefix}-\\d+\\.md$`, 'u').test(name)).length
}

/**
 * 本轮是第几轮（与 `snapshotAuditRound()` 同一份算法）。
 *
 * `prior` 数的是已存**报告**快照；旧报告还在盘上 ⇒ 它前面还有「旧报告那一轮」没留档，
 * 所以是 `prior + 2`；没有旧报告 ⇒ `prior + 1`。
 */
export function auditRoundNumber(project, n) {
  const hasPriorReport = existsSync(workFile(project, auditName(n)))
  const fromFiles = snapshotCount(project, n, 'round') + (hasPriorReport ? 2 : 1)
  // 轮数**也认跨轮账**。快照文件被删／被搬走时，文件面会把轮数算回
  // 第 1 轮——那等于给硬上限开一个「删文件就重置」的后门。账本里记着上一轮是第几轮，取两者较大者。
  // （账本只在结算时写；审计失败没落盘的那一轮仍由文件面 +1，保守。）
  const ledgerRound = readAuditLedger(project, n)?.currentRound
  let fromLedger = Number.isSafeInteger(ledgerRound) && ledgerRound > 0 ? ledgerRound + 1 : 0
  // 账本读不出时用 `meta.auditRounds[ch].rounds` 兜底——
  // ⛔ 不许让「账本坏了」把轮次编号重置回 1（那等于给硬上限开一个「弄坏派生件就重置」的后门）。
  if (fromLedger <= 0) {
    let row = null
    try { row = auditRoundsRowOf(readMeta(project), n) } catch { row = null }
    if (Number.isSafeInteger(row?.rounds) && row.rounds > 0) fromLedger = row.rounds + 1
  }
  return Math.max(fromFiles, fromLedger)
}

/** 章正文快照的文件名（`body-<轮>.md`，与 `round-<轮>.md` 同族）。 */
function chapterSnapshotName(round) {
  return `body-${round}.md`
}

/**
 * 派审计**之前**留档：上一轮报告 → `round-<K>.md`，本轮正文 → `body-<本轮>.md`。
 *
 * ⚠️ 正文快照是给**下一轮**算 diff 用的：本轮审计看的是这一份，下一轮拿它与新正文比。
 * ⚠️ 必须在 `startActivation` 之前调：审计员一开跑就可能覆盖同一个 `audit-NN.md`。
 *
 * @returns {{round: number, before: {mtimeMs: number, size: number}|null}}
 */
export function snapshotAuditRound(project, n, { round: reservedRound = null, reportPath = null } = {}) {
  const { auditPath, chapterPath } = chapterArtifacts(project, n)
  const stem = auditName(n).replace(/\.md$/u, '')
  const dir = workFile(project, stem)
  // 轮号可由调用方预留（检查期发现双审：同一份正文两路并发，必须各占一个互不相同的普通轮号）；
  // 没给就沿既有算法。
  const round = Number.isSafeInteger(reservedRound) && reservedRound > 0
    ? reservedRound
    : auditRoundNumber(project, n)
  // 发现双审的另一路写各自的报告文件（`reportPath`），「旧报告有没有变」这一格比它、不比共享的
  // `audit-NN.md`——否则两路并发时后路的 mtime 会被前路结算的渲染件误判。
  const statPath = typeof reportPath === 'string' && reportPath !== '' ? reportPath : auditPath
  const hasPriorReport = existsSync(statPath)
  const before = hasPriorReport ? auditStatOf(statPath) : null
  const priorAudit = existsSync(auditPath)
  if (priorAudit) {
    mkdirSync(dir, { recursive: true })
    copyFileSync(auditPath, join(dir, `round-${snapshotCount(project, n, 'round') + 1}.md`))
  }
  if (existsSync(chapterPath)) {
    mkdirSync(dir, { recursive: true })
    copyFileSync(chapterPath, join(dir, chapterSnapshotName(round)))
  }
  // `reportPath` 回带：结算钩子按它读本轮报告（发现双审的另一路不写共享的 `audit-NN.md`）。
  return { round, before, ...(typeof reportPath === 'string' && reportPath !== '' ? { reportPath } : {}) }
}

/** 报告文件的 `mtimeMs + size`；读不到返回 `null`（结算钩子只在这两值都读得到时说话）。 */
export function auditStatOf(path) {
  try {
    const stat = statSync(path)
    return { mtimeMs: stat.mtimeMs, size: stat.size }
  } catch {
    return null
  }
}

/** 上一轮审计时那一份正文快照（取比 `round` 小的最大一份；没有 ⇒ `null`）。 */
function previousChapterSnapshot(project, n, round) {
  const dir = workFile(project, auditName(n).replace(/\.md$/u, ''))
  if (!existsSync(dir)) return null
  const candidates = readdirSync(dir)
    .map((name) => /^body-(\d+)\.md$/u.exec(name))
    .filter((match) => match !== null)
    .map((match) => Number(match[1]))
    .filter((value) => Number.isSafeInteger(value) && value < round)
    .sort((left, right) => right - left)
  if (candidates.length === 0) return null
  try {
    return readFileSync(join(dir, chapterSnapshotName(candidates[0])), 'utf8')
  } catch {
    return null
  }
}

/** 读一份文件；读不出 ⇒ `null`。 */
function readTextOrNull(path) {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}

/**
 * 审计派单要的两块交接材料（**读盘只住这里**：动作层按 `DISPATCH_INPUT_READERS` 调它）。
 *
 * @param {string} project
 * @param {number} n 章号
 * @param {object|null} [meta] 已读的 `meta`（省一次读盘）
 * @returns {{round: number, limit: number, previousFindingsText: string, diffText: string,
 *   previousReport: object|null, previousChapter: boolean}}
 */
export function readAuditRoundInput(project, n, meta = null, { round: reservedRound = null } = {}) {
  const bookMeta = meta ?? readMeta(project)
  // ⚠️ 两个「轮次」不是同一个数：
  //   · `snapshotRound`＝**这一生**的第几轮（快照文件名 `round-K.md`／`body-K.md` 的 K，派单前留档用它）；
  //   · `round`＝**本循环**的第几轮（额度、派单守卫、交办件上那句「本章审计轮次」都用它）。
  // `reservedRound` 是「下一轮至少到几」的地板（检查期发现双审：另一路已占走的轮号 +1）。
  const snapshotRound = Math.max(
    auditRoundNumber(project, n),
    Number.isSafeInteger(reservedRound) && reservedRound > 0 ? reservedRound : 0,
  )
  const cycle = auditCycleReading(project, n, bookMeta)
  const round = cycle.nextCycleRound
  const limit = cycle.limit
  const { auditPath, chapterPath } = chapterArtifacts(project, n)
  let previousReport = null
  try {
    previousReport = JSON.parse(readFileSync(auditPath, 'utf8'))
  } catch {
    previousReport = null
  }
  const ledger = readAuditLedger(project, n)
  const previousFindingsText = formatPreviousFindings(ledger, previousReport)
  const currentText = readTextOrNull(chapterPath)
  const previousText = previousChapterSnapshot(project, n, snapshotRound)
  return {
    round,
    limit,
    // 循环视图也进去（交办件与排障都读得到「这是新循环的第 1 轮」）；⛔ 不参与拼装器的槽位渲染。
    cycleStartedAtRound: cycle.cycleStartedAtRound,
    cycleRoundsUsed: cycle.cycleRoundsUsed,
    lifetimeRound: snapshotRound,
    previousFindingsText,
    diffText: formatChapterDiff(previousText, currentText),
    previousReport,
    previousChapter: previousText !== null,
  }
}

/**
 * 跨轮账里**还有未处置项**时的点名句（没有账／已清零 ⇒ `null`）。
 *
 * 章交工与合稿／终检两道闸都读它：报告按 issues 现算通过 **且** 跨轮账清零才算过——
 * 否则「整份覆盖时把老 open 不写」就能悄悄把一条未修的问题洗掉。
 *
 * @param {string} project
 * @param {number} n
 * @returns {string|null}
 */
export function auditLedgerUnresolvedProblem(project, n) {
  // 判据读**同一份读数**（`engine/stage-facts.js`／`deliveryReadings`／交付闸读的都是它）：
  // 条数与「账本可不可读」都从 `chapterAuditReading` 取，⛔ 本函数不再自己数一遍 open。
  const reading = chapterAuditReading(project, n)
  // 读不出 ⇒ 未处置条数**不可知**，⛔ 不许当「已清零」。
  if (reading.ledgerStatus === 'unreadable') {
    return `${reading.ledgerProblem}：跨轮账的未处置条数不可知——⛔ 不能当「已清零」放行`
  }
  if (reading.ledgerStatus !== 'ok') return null
  if (reading.blockingOpen === 0) return null
  const names = unresolvedAuditIssues(reading.ledger).slice(0, 5).map((entry) => entry.text).filter(Boolean)
  return `跨轮账还有 ${reading.blockingOpen} 条未处置（${names.join('；')}）：`
    + '审计报告整份重写时也要把上一轮的条目改成 fixed／accepted-risk，⛔ 不许默默不写'
}

/**
 * 把账本渲染成审计报告全文（**报告是账本的渲染**；`audit-NN.md` 由机器在结算时覆写）。
 *
 * 只渲染**章级**条目：书级条目住在 `工作区/audit-book/ledger.json`，⛔ 不混进章头。
 * 形状仍是旧读侧认得的那一份 `{passed, issues:[{key,level,status,text,...}]}`——旧读侧零改。
 *
 * ⚠️ **账本里那一格 `matrix` 要原样带出来**：`checkGoldAudit()` 读的就是
 * 渲染件里的 `matrix`——少了它，机器每渲染一次就把范例章审计闸要的字段抹掉一次。这里逐字抄账本
 * 那一份（⛔ 不重排、不裁键、不补默认值）；账本里没有 ⇒ 渲染件里也没有（闸照旧红，强度不变）。
 *
 * @param {object} ledger 章级跨轮账
 * @param {{passed?: boolean}} [options]
 * @returns {string} 严格 JSON 文本
 */
export function renderAuditReport(ledger, { passed = false } = {}) {
  const issues = (Array.isArray(ledger?.issues) ? ledger.issues : [])
    .filter((entry) => isPlainObject(entry) && auditScopeOf(entry) !== 'book')
    .map((entry) => ({
      // 盘上账的 key 带 `k:`／`t:` 命名空间前缀；报告里给审计员读裸 key（与 `formatPreviousFindings` 同一口径）。
      key: typeof entry.key === 'string' ? entry.key.replace(/^k:/u, '') : entry.key,
      level: entry.level,
      status: entry.status,
      scope: 'chapter',
      text: entry.text,
      // 冻结后新发现标记必须随账本渲染回报告：否则读回的报告里它又变回「阻断级 open」
      // （`audit-semantics` 只认 `appendix: true` 才排除它）。
      ...(entry.appendix === true ? { appendix: true } : {}),
      ...(typeof entry.reason === 'string' && entry.reason !== '' ? { reason: entry.reason } : {}),
      ...(typeof entry.confirmedBy === 'string' && entry.confirmedBy !== '' ? { confirmedBy: entry.confirmedBy } : {}),
    }))
  return `${JSON.stringify({
    passed: passed === true,
    renderedFrom: `${AUDIT_LEDGER_FILE_NAME}（机器渲染：报告是账本的视图，审计员原始 JSON 见 report-<轮>.md）`,
    round: Number.isSafeInteger(ledger?.currentRound) ? ledger.currentRound : null,
    ...(Array.isArray(ledger?.matrix) ? { matrix: ledger.matrix } : {}),
    issues,
  }, null, 2)}\n`
}

/**
 * 结算时**先备份审计员原始报告**（`audit-NN/report-<轮>.md`），再用账本覆写 `audit-NN.md`。
 * 写不进去不抛（内务件）：覆写失败时旧报告留着，读侧照旧按账本判。
 *
 * @param {string} project
 * @param {number} n
 * @param {{round: number, passed: boolean}} input
 */
function overwriteReportFromLedger(project, n, { round, passed, reportPath = null }) {
  try {
    const { auditPath } = chapterArtifacts(project, n)
    const dir = workFile(project, auditName(n).replace(/\.md$/u, ''))
    const sourcePath = typeof reportPath === 'string' && reportPath !== '' ? reportPath : auditPath
    mkdirSync(dir, { recursive: true })
    if (existsSync(sourcePath)) {
      copyFileSync(sourcePath, join(dir, `report-${round}.md`))
    }
    const ledger = readAuditLedger(project, n)
    if (ledger !== null) writeFileSync(auditPath, renderAuditReport(ledger, { passed }), 'utf8')
  } catch { /* 派生件：写不进去不拖垮结算 */ }
}

/**
 * 把当前跨轮账重新渲染成 `工作区/audit-NN.md`（账本是报告的唯一事实源）。
 * 到界收下回写 accepted-risk 后必须走这一条，否则报告里仍留着旧 `open`，审计读数会再计一次。
 */
export function publishAuditReportFromLedger(project, n, { passed = false } = {}) {
  try {
    const ledger = readAuditLedger(project, n)
    if (ledger === null) return false
    const { auditPath } = chapterArtifacts(project, n)
    writeFileSync(auditPath, renderAuditReport(ledger, { passed }), 'utf8')
    return true
  } catch {
    return false
  }
}

function nextLedgerHistoryRound(ledger, issue) {
  const historyRounds = (Array.isArray(issue?.history) ? issue.history : [])
    .map((row) => Number(row?.round))
    .filter((round) => Number.isSafeInteger(round) && round > 0)
  if (historyRounds.length > 0) return Math.max(...historyRounds) + 1
  return Number.isSafeInteger(ledger?.currentRound) && ledger.currentRound > 0 ? ledger.currentRound + 1 : 1
}

/**
 * 到界收下：把章审计跨轮账里对应 key 落成 `accepted-risk`，再重新渲染报告。
 * 章账的写与报告渲染仍归本模块（账本所有者），`checking-readings` 只调这一处。
 */
export function acceptChapterAuditRisk(project, n, keys, { reason, confirmedBy = 'user', at = Date.now() } = {}) {
  const keySet = new Set((Array.isArray(keys) ? keys : []).filter((key) => typeof key === 'string' && key !== ''))
  if (keySet.size === 0) return { changed: false, ledger: null }
  const reading = readAuditLedgerReading(project, n)
  if (reading.status !== 'ok' || reading.ledger === null) return { changed: false, ledger: null }
  const ledger = reading.ledger
  let changed = false
  for (const issue of Array.isArray(ledger.issues) ? ledger.issues : []) {
    if (!isPlainObject(issue) || !keySet.has(issue.key)) continue
    issue.status = 'accepted-risk'
    issue.reason = reason
    issue.confirmedBy = confirmedBy
    const history = Array.isArray(issue.history) ? issue.history.slice() : []
    history.push({ round: nextLedgerHistoryRound(ledger, issue), status: 'accepted-risk', at })
    issue.history = history
    changed = true
  }
  if (!changed) return { changed: false, ledger: null }
  if (!writeAuditLedger(project, n, ledger)) return { changed: false, ledger: null }
  const lastRound = Array.isArray(ledger.rounds) && ledger.rounds.length > 0
    ? ledger.rounds[ledger.rounds.length - 1]
    : null
  publishAuditReportFromLedger(project, n, { passed: lastRound?.passed === true })
  return { changed: true, ledger }
}

/**
 * 到界收下：把书级账里对应 key 落成 `accepted-risk`（书级没有渲染报告，账本就是视图）。
 */
export function acceptBookAuditRisk(project, items, { reason, confirmedBy = 'user', at = Date.now() } = {}) {
  const chapterByKey = new Map()
  for (const item of Array.isArray(items) ? items : []) {
    if (typeof item === 'string') {
      if (item !== '') chapterByKey.set(item, null)
      continue
    }
    if (typeof item?.key !== 'string' || item.key === '') continue
    chapterByKey.set(item.key, Number.isSafeInteger(item.chapter) ? item.chapter : null)
  }
  if (chapterByKey.size === 0) return { changed: false, ledger: null }
  const ledger = readAuditBookLedger(project)
  if (ledger === null) return { changed: false, ledger: null }
  let changed = false
  for (const issue of Array.isArray(ledger.issues) ? ledger.issues : []) {
    if (!isPlainObject(issue) || !chapterByKey.has(issue.key)) continue
    issue.status = 'accepted-risk'
    issue.reason = reason
    issue.confirmedBy = confirmedBy
    const history = Array.isArray(issue.history) ? issue.history.slice() : []
    const chapter = chapterByKey.get(issue.key)
    history.push({
      round: nextLedgerHistoryRound(ledger, issue),
      status: 'accepted-risk',
      at,
      ...(chapter === null ? {} : { chapter }),
    })
    issue.history = history
    changed = true
  }
  if (!changed) return { changed: false, ledger: null }
  if (!writeAuditBookLedger(project, ledger)) return { changed: false, ledger: null }
  return { changed: true, ledger }
}

/**
 * 这本书「待写 / 待返工 / 待重审 / 已 blocked」的章队列（派单用；**返工优先**）。
 *
 * ## 四档各收谁（准入＝`chapterAuditReading().blocks`，⛔ 不再只是「open > 0」）
 *
 * | 档 | 收谁 | 下游 |
 * | --- | --- | --- |
 * | `blocked` | 本循环额度用满且仍未通过（`chapterBlockedNow`） | 跳过后面的派单，交付闸列清单 |
 * | `rework` | 有**阻断级**未处置条目（要改正文的那一档） | 返工优先、`writing` 派单拒单 |
 * | `stale` | **正文在、阻断级零、检查记录不覆盖当前这份正文**（旧稿／缺件／形状不过） | 等重审（机器自派，见 `stale-reaudit.js`） |
 * | `fresh` | 正文不在盘上（还没写） | 待写 |
 *
 * ⚠️ `stale` 就是「站 10 两个队列同时消失」那一刀：旧实现只在 `open > 0` 时进 `rework`，于是一份
 * 「旧稿＋零阻断」的章既不返工、也不待写、也不 blocked——它从写队列里整章消失，只能靠
 * `chapterDoneOnDisk`（只看文件在不在）被当成「写完了」。现在它的准入是 `blocks`：那三档之外，
 * 剩下的这一种必须有一档收。
 */
export function chapterWriteQueue(project, meta = null) {
  const current = meta ?? readMeta(project)
  const chapters = Array.isArray(current?.outline?.chapters) ? current.outline.chapters : []
  const rework = []
  const fresh = []
  const blocked = []
  const stale = []
  for (let n = 1; n <= chapters.length; n += 1) {
    const row = auditRoundsRowOf(current, n)
    // 章的「审过了没有」读**同一份读数**（与章闸／章卡／交付数／终检同一份）：
    // `blockingOpen` 是阻断级那一份数（提示级只进读数，⛔ 不进返工准入）；
    // 账本读不出时它按「至少 1 条」保守交出（⛔ 不许当 0 滑过去）。
    const reading = chapterAuditReading(project, n, current)
    const open = reading.blockingOpen
    // `blocked` 的章跳过继续（⛔ 不再派返工）；它照旧留在交付闸的清单里。
    // ⚠️ 判停按**收敛循环**的额度（`auditCycleReading`），⛔ 不再信
    // `row.blocked` 这个按「一生轮次」存下来的旧布尔——真书第 5 章的旧 `blocked:true` 在新口径下
    // 只用了 1 轮，信它就把改稿那一路也一起挡住。下一次结算会把那一格按新口径重写（自愈）。
    if (chapterBlockedNow(project, n, current, row)) {
      blocked.push({ n, open })
      continue
    }
    // 返工准入＝`blocks` 里「未处置」那一档：有阻断级条目就算（`promptsOpen` 只进读数）。
    if (reading.blocks && open > 0) {
      rework.push({ n, open })
      continue
    }
    const bodyOnDisk = existsSync(chapterArtifacts(project, n).chapterPath)
    // 待重审那一档：正文在、阻断级零，但检查记录**不覆盖**当前这份正文（旧稿／缺件／形状不过）。
    // `cause` 直接取那份读数的 `blocksCause`（`stale`／`absent`／`open`），⛔ 不在这里另判一遍。
    if (reading.blocks && bodyOnDisk) {
      stale.push({ n, cause: reading.blocksCause })
      continue
    }
    if (bodyOnDisk) continue
    fresh.push({ n })
  }
  // 返工按 open 降序（问题多的先修）；同 open 按章号。
  rework.sort((left, right) => right.open - left.open || left.n - right.n)
  // 待重审按章号（重审是「等账本自己变新鲜」，没有优先级之分）。
  stale.sort((left, right) => left.n - right.n)
  return { rework, fresh, blocked, stale, wip: rework.length + fresh.length + stale.length }
}

/**
 * 这一章此刻**该不该停**（读盘的唯一实现：`chapterWriteQueue` 与 `deliveryReadings` 共用这一份）。
 *
 * 判据＝{@link auditCycleReading} 的 `blocked`（本循环用满 `limit` 轮仍未通过）。
 * ⚠️ `auditRoundsMax` 配坏时 `auditRoundLimitOf` 会响亮失败：这里**退回存下来的旧布尔**
 * （`row.blocked`／`row.stopped`）——那条失败归它自己的读点，不让「读数坏了」变成「队列/交付数炸掉」。
 *
 * @param {string} project 书夹 id
 * @param {number} n 章号
 * @param {object|null} meta 已读账本
 * @param {object|null} row `meta.auditRounds[章号]`
 * @returns {boolean}
 */
export function chapterBlockedNow(project, n, meta = null, row = null) {
  try {
    return auditCycleReading(project, n, meta).blocked === true
  } catch {
    return row?.blocked === true || row?.stopped === true
  }
}

/**
 * 书级 lane 里**仍未处置**的条目（交付闸列清单用；不入章账、不拦章 done）。
 * @param {string} project
 * @returns {object[]}
 */
export function bookAuditOpenIssues(project) {
  return unresolvedBookAuditIssues(readAuditBookLedger(project))
}

/**
 * 本书此刻**已封顶**的章（本循环额度用满、仍未通过）——封顶打包停那份清单的**唯一来源**。
 *
 * 判据不加第二份：逐章问 {@link chapterBlockedNow}（与写队列／交付数同一个），轮次读
 * {@link auditCycleReading}（额度口径仍归 `retro-1214-stale/02`，⛔ 本函数不改它一个数）。
 *
 * @param {string} project 书夹 id
 * @param {object|null} [meta] 已读账本（省一次读盘）
 * @returns {{n: number, cycleRound: number|null, limit: number|null}[]} 按章号升序
 */
export function cappedChapterRows(project, meta = null) {
  const current = meta ?? readMeta(project)
  const chapters = Array.isArray(current?.outline?.chapters) ? current.outline.chapters : []
  const rows = []
  for (let n = 1; n <= chapters.length; n += 1) {
    if (!chapterBlockedNow(project, n, current)) continue
    let cycle = null
    try { cycle = auditCycleReading(project, n, current) } catch { cycle = null }
    rows.push({
      n,
      cycleRound: Number.isSafeInteger(cycle?.cycleRoundsUsed) ? cycle.cycleRoundsUsed : null,
      limit: Number.isSafeInteger(cycle?.limit) ? cycle.limit : null,
    })
  }
  return rows
}

/**
 * 封顶那一停的**文案**（唯一出处：`afk-stop.js` 只把它当 `reason`／`nextStep` 落账，
 * ⛔ 不另拼一份清单——这一条正是「逐章停」留下的第二个拼装点要删掉的东西）。
 *
 * 三件事按顺序说清：① 哪些章同时封顶（**全部**，不只触发的那一章）；② 机器先花了哪种预算、
 * 为什么停（2026-12-29 裁决撤掉自动加轮，撞满不再有预算可花，直接交回人）；③ 恢复后
 * 计数**不重置**、要接着审只有「调高本书的 `auditRoundsMax` 或人工处置」。
 *
 * @param {{chapters?: {n: number, cycleRound: number|null, limit: number|null}[],
 *   why?: string}} [input]
 * @returns {{reason: string, nextStep: string}}
 */
export function auditCapStopText({ chapters = [], why = '' } = {}) {
  const list = (Array.isArray(chapters) ? chapters : []).map((row) => (
    `第 ${row.n} 章（本循环 ${row.cycleRound ?? '?'}/${row.limit ?? '?'} 轮）`
  )).join('、')
  const count = Array.isArray(chapters) ? chapters.length : 0
  const whyText = String(why ?? '').trim().replace(/[。．！!？?]+$/u, '')
  return {
    reason: `章级审计撞满上限：本书**同时**封顶 ${count} 章——`
      + `${list === '' ? '（清单读不出来）' : list}。这一次是**打包停站**（⛔ 不逐章各停一次）：`
      + '自动跑不会替你调高本书的审计轮数上限，这一站停下交回给你'
      + (whyText === '' ? '' : `（${whyText}）`)
      + '；恢复自动跑**不重置计数**：这几章的下一次结算照旧接着数。',
    nextStep: '要接着审这几章：把本书的 `auditRoundsMax` 调高，或人工逐章处置——'
      + '重开自动跑不会重置计数',
  }
}

/**
 * 审计结算：合账 → 落账 → 写 `meta.auditRounds` → 到上限则停（AFK 走 `afk-stop` 的唯一停实现）。
 *
 * ⚠️ 本函数**不抛**（结算钩子是内务）：读盘／落账坏了返回 `{error}`，由调用方打日志。
 *
 * 结算只做「合账 → 落账 → 写 meta → 到上限则停」；「这一章算不算通过」的唯一求值住
 * `auditVerdict()`。**求值只在合并后的账本上算一次**：
 * - 生产调用方（`actions/chapters.js`）递 `evaluate(mergedLedger)`，拿回同一次求值结果，结算行读它；
 * - 直接调用方不递 `evaluate` 时，本函数用同一句 `auditVerdict(report, { ledger: merged })` 求一次
 *   （⛔ 不另写第二套 passed 判据，也⛔ 不再像旧实现那样先算一遍 `preVerdict` 再算一遍 `verdict`）。
 *
 * @param {string} project
 * @param {number} n
 * @param {{round: number, report: object|null, at?: number,
 *   evaluate?: (mergedLedger: object) => object}} input
 *   `evaluate`＝调用方在**合并后的账本**上算一次裁决（返回 `auditVerdict()` 的形状）；
 *   `rounds[].passed`、`row.open` 与结算行都读这一次的结果。
 * @returns {{ledger: object|null, row: object|null, verdict: object|null, blocked: boolean,
 *   stopped: boolean, problems: string[]}|{error: Error}}
 */
export function settleAuditRound(project, n, { round, report, reportPath = null, at = Date.now(), evaluate = null }) {
  try {
    const meta = readMeta(project)
    if (meta === null) return { error: new Error('项目不存在') }
    const limit = auditRoundLimitOf(meta)
    // ── 跨轮账**读不出**时不许当「没有上一轮」结算 ────────────────────
    // 病（真机 2026-12-14）：把账本写成坏 JSON 之后，`previous` 变成 `null` ⇒ 合账从零开始，
    // 上一轮那些 open 条目当场被洗掉（「一次读不到写成没有」）。⇒ 这一轮**不落账**，
    // 把坏文件原样留给下一手（结算钩子会落一条点名 hint，闸门那边也按「不可知」保守处理）。
    const reading = readAuditLedgerReading(project, n)
    if (reading.status === 'unreadable') {
      return {
        error: new Error(`第 ${n} 章跨轮账读不出（${reading.problem}）——`
          + '⛔ 不拿「读不到」当「没有未处置」：先修好这一份（或删掉它让下一轮从零重来）再结算'),
      }
    }
    const previous = reading.ledger
    // ── 这一轮属于**哪一次收敛循环**、是这次循环的第几轮 ────────────
    // 循环判据只住 `auditCycleOf()`（⛔ 不在这里另算一份「上次通过是第几轮」）。`round` 仍是
    // **这一生**的第几轮（落 `rounds`／快照文件名／账本 `currentRound` 都用它，⛔ 不改语义）；
    // 额度判定（`blocked`）改用本循环的轮次。
    const previousRow = auditRoundsRowOf(meta, n)
    const previousLifetime = Math.max(
      Number.isSafeInteger(previousRow?.rounds) ? previousRow.rounds : 0,
      Number.isSafeInteger(previous?.currentRound) ? previous.currentRound : 0,
      Number.isSafeInteger(round) ? round - 1 : 0,
    )
    const cycle = auditCycleOf({ ledger: previous, lifetimeRounds: previousLifetime })
    const cycleRound = cycle.cycleRoundsUsed + 1
    const merged = mergeAuditLedger(previous, report, { round, chapter: n, at, limit })
    const problems = crossRoundProblems(merged, previous)
    merged.shapeProblems = problems
    // ── 新鲜度基线（commit 7821def2）：把**审计那一刻**章正文的内容指纹写进机器账 ──
    // 取本轮派审计前的正文快照（`body-<轮>.md`）——审计员读的就是这一份；快照不在才退回当前正文。
    // 读数缺（两处都读不出）⇒ 不记（`null`），新鲜度判据退回 mtime 兜底，⛔ 不拿空串的 hash 冒充。
    const stem = auditName(n).replace(/\.md$/u, '')
    const auditedText = readTextOrNull(join(workFile(project, stem), chapterSnapshotName(round)))
      ?? readTextOrNull(chapterArtifacts(project, n).chapterPath)
    const bodyRevision = typeof auditedText === 'string' ? contentRevision(auditedText) : null
    merged.bodyRevision = bodyRevision
    const currentRoundRow = merged.rounds[merged.rounds.length - 1]
    if (isPlainObject(currentRoundRow)) currentRoundRow.bodyRevision = bodyRevision
    // ── 书级 lane：`scope:"book"` 的条目只进 `工作区/audit-book/ledger.json`（`b:` 前缀）──
    // 它们不进章账、不拦章 done；写不进去不拖垮结算（派生件）。
    const bookPrevious = readAuditBookLedger(project)
    const bookMerged = mergeAuditBookLedger(bookPrevious, report, { round, chapter: n, at })
    if (!writeAuditBookLedger(project, bookMerged)) {
      try { console.error('[textbook-workflow] 书级审计账落账失败') } catch { /* 日志出口坏了也不外泄 */ }
    }
    const unresolved = unresolvedAuditIssues(merged)
    // **求值只算一次**：合并后的账本交出去（生产调用方经 `evaluate`），没有回调才用同一句
    // `auditVerdict(report, { ledger: merged })` 求一次。⛔ 旧实现先算 `preVerdict` 判 passed、
    // 落账后又算一遍 `verdict` 取 open／读数——同一份账、同一套判据不许算两次。
    const verdict = typeof evaluate === 'function'
      ? evaluate(merged)
      : auditVerdict(report, { ledger: merged })
    if (!isPlainObject(verdict)) {
      return { error: new Error('审计结算没有拿到求值结果（evaluate 必须返回 auditVerdict 的形状）') }
    }
    const passed = verdict.passed === true
    // 本轮是哪一次循环的第几轮：写进账本 `rounds[]` 那一条（新账读侧直接可判，老账退回 `open === 0`）。
    if (isPlainObject(currentRoundRow)) {
      currentRoundRow.passed = passed
      currentRoundRow.cycleRound = cycleRound
    }
    const limitVerdict = auditRoundLimitVerdict({ round: cycleRound, limit, passed, unresolved })
    // ── 撞满就是停：AFK 开着也不自动调高上限（2026-12-29 裁决 6 ／ checking-liveness/05）──
    // 机器不再花任何预算「自动加轮」；AFK 开着时照既有打包停站路径停下交回人（见下面的 `stopAfk`）。
    const stop = limitVerdict.stop
    merged.blocked = stop
    writeAuditLedger(project, n, merged)
    // 报告是账本的渲染：先把审计员原始 JSON 备份到 `audit-NN/report-<轮>.md`，再用账本覆写
    // `audit-NN.md`（旧读侧零改：它读到的仍是同一形状的 {passed, issues[]}）。
    overwriteReportFromLedger(project, n, { round, passed, reportPath })
    const row = {
      rounds: round,
      // 本书当时的额度（读侧拿它当「本书现在的尺子」，见 `auditRoundLedgerProblems`）；
      // 撞满时机器不再自动改它，要接着审由人/动作面调高 `auditRoundsMax`。
      max: limit,
      passed,
      open: verdict.open,
      // ── 循环视图（既有字段语义一个字不改，只多这两格）──────────────
      // `cycleRound`＝本轮是该循环的第几轮；`cycleStartedAtRound`＝该循环从**这一生**的第几轮起算
      // （＝最近一次通过的下一轮；一次都没通过就是 1）。读侧不必再自己推。
      cycleRound,
      cycleStartedAtRound: cycle.cycleStartedAtRound,
      blocked: stop,
      // `stopped` 是兼容别名（旧读侧／旧判据按它读）；语义与 `blocked` 同一条：到上限仍 open。
      stopped: stop,
      stopReason: stop ? limitVerdict.reason : null,
      unresolved: unresolved.map((entry) => ({ key: entry.key, level: entry.level, text: entry.text })),
      at,
    }
    updateMeta(project, (state) => {
      const current = isPlainObject(state[AUDIT_ROUNDS_META_KEY]) ? state[AUDIT_ROUNDS_META_KEY] : {}
      state[AUDIT_ROUNDS_META_KEY] = { ...current, [String(n)]: row }
    })
    // 只在「停」或「跨轮判据有话说」时落一条人读账；正常轮次的读数已由结算那一条 hint 给了。
    if (row.blocked || problems.length > 0) {
      appendEvent(project, 'textbook/hint', {
        text: `第 ${n} 章审计第 ${round} 轮（本循环第 ${cycleRound}/${limit} 轮）：${row.passed ? '通过' : '未通过'}——${readingsLine(verdict.readings)}；`
          + `跨轮账 ${unresolved.length} 条未处置。`
          + (problems.length > 0 ? `跨轮判据：${problems.join('；')}。` : '')
          + (row.blocked ? `⏹ ${row.stopReason}。` : ''),
        auditRounds: row,
      })
    }
    if (row.blocked && afkOn(readMeta(project))) {
      // ── 契约 6：封顶**打包停一次**────────────────────────────────
      // 这一次停站把**全部**已封顶的章列出来（不只触发的那一章），⛔ 不再一章一章各停一次。
      // 清单与文案只在 `auditCapStopText()` 一处拼（⛔ `afk-stop.js` 不另拼一份）；
      // 撞满不再自动加轮，直接停下交回人（2026-12-29 裁决 6 ／ checking-liveness/05）。
      const capped = cappedChapterRows(project)
      const stopText = auditCapStopText({
        chapters: capped,
        why: row.stopReason,
      })
      stopAfk(project, {
        station: 10,
        reason: stopText.reason,
        nextStep: stopText.nextStep,
        // 结构化那一份清单也一起落账（复盘与判据都读得到，不靠匹配上面对中文）。
        chapters: capped.map((entry) => entry.n),
        shape: AFK_STOP_SHAPE.AWAIT,
      })
    }
    return { ledger: merged, row, verdict, blocked: row.blocked, stopped: row.blocked, problems }
  } catch (error) {
    return { error: error instanceof Error ? error : new Error(String(error)) }
  }
}
