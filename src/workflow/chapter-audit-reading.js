/**
 * 章审计的**一份读数**：写完没有／审的是不是当前这份正文／算不算通过／拦不拦交付。
 *
 * ## 病（那张票）
 *
 * 「这一章审计过了没有」曾经有四五份各自计算的判据，读的字段集合**互不相等**：一处要交工事件
 * ＋新鲜＋账本零 open，一处只要那个 `.md` 文件在，一处只看新鲜（而且只比 mtime），一处只看账本里
 * 存下来的那个布尔。最刺眼的一对是交付清单那一行与终检硬条件各看一半——一个只判「旧稿」、
 * 一个只判「未清零」，两半都被称作「这一章通过了」。
 *
 * ## 契约（维护者已拍板；措辞可改，语义不许改）
 *
 * 四问由 {@link chapterAuditReading} **一次交出**：
 *
 * | 字段 | 含义 |
 * | --- | --- |
 * | `present` | 同号检查件在不在盘上 |
 * | `fresh` | 检查记录审的是不是**当前这一份正文**（内容指纹优先、指纹缺才退 mtime；账本的 `bodyRevision` 是「审的是哪一份」的唯一机器事实） |
 * | `blockingOpen` | 阻断级未处置条数（`错误`／`警告`，见 `audit-semantics.js` 与 ADR-0068） |
 * | `promptsOpen` | 提示级条数（只报，不拦） |
 * | `passed` | 审计这一层过没过：`blockingOpen === 0` ∧ 记录形状无问题 ∧ 跨轮账无形状问题 |
 * | `blocks` | **这一章现在能不能过闸／能不能交**：`!present ‖ !fresh ‖ 账本不可读 ‖ !passed` |
 *
 * 六处消费点（章闸、章卡、步清单、写队列、交付清单、结算行）只读这一份，⛔ 不再自己 ∧ 一次那四件
 * ——∧ 的位置一多就又是四五份判据。账本**读不出**不许当「没有未处置」：三态读数
 * （`absent`＝首轮合法／`unreadable`＝不可知＝拦）随这份读数一起搬进来，读侧不再留第二份。
 *
 * ## 为什么住在这里
 *
 * 判据原先住在 `engine/stage-facts.js`（引擎子模块簇，「对 engine 之外零导出」），而六处消费点里
 * 有一半**够不到**它。⇒ 它上移到 `src/workflow/` 这一层：**只依赖纯模块 ＋ 盘**
 * （`domain-rules`／`audit-semantics`／`chapter-assembly`／`engine/paths`／`engine/store`），
 * ⛔ 不 import `chapter-audit-rounds.js`、也⛔ 不 import `engine.js`——那两份互相 import，
 * 本模块要是接进去就成环。账本的**读**在这里、账本的**写**（`mergeAuditLedger`／`settleAuditRound`）
 * 仍住 `chapter-audit-rounds.js`；那一份从这里 import 读法，⛔ 不另抄一份。
 *
 * ## 窄处（这份读数证明不了什么）
 *
 * - ⛔ 不证 `present`／`fresh`／账本可读这四件的**盘上事实**本身对不对（那是 `domain-rules` 的
 *   `auditCoversProduct` 与文件系统的活）；本模块只证**它们被算一次**。
 * - ⛔ 不判审计员「审得准不准」：`level`／`status` 写得诚不诚实是人的判断（ADR-0068 不证明面）。
 * - ⛔ 不证轮次额度（`auditCycleReading`／`chapterBlockedNow` 住 `chapter-audit-rounds.js`）——
 *   本读数只说「这一章此刻过不过」，不说「还能再审几轮」。
 * - ⛔ 不判板块／章节形态那一格（归 `retro-2026-12-14/03` 的射程）。
 * - `fresh` 在**两枚指纹都缺**的老书上退回 mtime：`touch` 改时间会让同一份正文的审计「变旧」，
 *   那是 `auditCoversProduct` 早就写明的兜底口径，不是本模块的分歧。
 */
import { existsSync, readFileSync, statSync } from 'node:fs'
import { join } from 'node:path'

import { auditCoversProduct, auditName, chapterRel, pairedAuditRels } from '../domain-rules.js'
import { auditUntrackedBlockingIssue, auditVerdict } from '../audit-semantics.js'
import { isPlainObject } from '../plain-object.js'
import { contentRevision } from './chapter-assembly.js'
import { bookRelOnDisk, chapterArtifacts, contract, workFile } from './engine/paths.js'
import { readMeta } from './engine/store.js'

/** 跨轮账的文件名（住在 `工作区/audit-NN/` 目录里，与 `round-K.md` 同族）。 */
export const AUDIT_LEDGER_FILE_NAME = 'ledger.json'

/** `meta` 上「每章审计轮数账」那一格（书级账本，按章号索引）。 */
export const AUDIT_ROUNDS_META_KEY = 'auditRounds'

/** 审计条目状态闭集（与 `audit-semantics.js` 同一份；这里只在读侧做容错归一）。 */
const AUDIT_STATUSES = Object.freeze(['open', 'fixed', 'accepted-risk'])

// ── 跨轮账：落点、形状归一、三态读 ────────────────────────────────────────────

/** 跨轮账的落点（`工作区/audit-NN/ledger.json`）。 */
export function auditLedgerPath(project, n) {
  const stem = auditName(n).replace(/\.md$/u, '')
  return join(workFile(project, stem), AUDIT_LEDGER_FILE_NAME)
}

/** 跨轮账的**书夹相对**路径（点名用；与 {@link auditLedgerPath} 同一处派生）。 */
export function auditLedgerRel(n) {
  return `工作区/${auditName(n).replace(/\.md$/u, '')}/${AUDIT_LEDGER_FILE_NAME}`
}

/** `meta.auditRounds` 里这一章那一格（没有 ⇒ `null`）。 */
export function auditRoundsRowOf(meta, n) {
  const row = (meta?.[AUDIT_ROUNDS_META_KEY] ?? {})[String(n)]
  return isPlainObject(row) ? row : null
}

/**
 * 账本条目的形状归一（**读侧前向兼容**）：
 * - v1 老账没有 `scope`／`tracked` ⇒ 按 `chapter`／`true` 读（旧账全部是章级 blocking 条目）；
 * - `version` 一律报 2（形状是升过的，不是内容被改写）。
 */
export function normalizeLedger(parsed) {
  if (!isPlainObject(parsed) || !Array.isArray(parsed.issues)) return null
  return {
    ...parsed,
    version: 2,
    issues: parsed.issues.filter(isPlainObject).map((entry) => ({
      ...entry,
      scope: entry.scope === 'book' ? 'book' : 'chapter',
      tracked: entry.tracked !== false,
    })),
  }
}

/**
 * 跨轮账的**三态读数**：`ok`／`absent`／`unreadable`。
 *
 * ## 为什么必须分开（真机 2026-12-14 审计员 `dead-end-audit` 的只读清单）
 *
 * 原实现把「文件不在」与「读不出／坏 JSON」都折成 `null`，于是同一个 bug 在两个方向上害人：
 * - **误判 blocked**：账本一坏就退回「一次都没通过」（通过历史只活在账本里）。
 * - **洗白未处置**：未处置条数拿到 `null` ⇒ 0，把账本写成坏 JSON 就能把一条 open 洗白。
 *
 * 判据（⛔ 不许把两种形状折回一种）：
 * - 文件不在 **且** `meta.auditRounds` 里这一章没有轮次账 ⇒ `absent`：**首轮本来就没有**，合法；
 * - 文件不在、但 `meta.auditRounds` 记着这一章审过 ⇒ `unreadable`：账本被删了（派生件丢了也是事实）；
 * - 文件在、读不出／不是 JSON／形状不对 ⇒ `unreadable`，`problem` 是**点名的那一句**。
 *
 * @param {string} project 书夹 id
 * @param {number} n 章号
 * @param {object|null} [meta] 已读账本（省一次读盘）
 * @returns {{status: 'ok'|'absent'|'unreadable', ledger: object|null, problem: string|null}}
 */
export function readAuditLedgerReading(project, n, meta = null) {
  const path = auditLedgerPath(project, n)
  if (!existsSync(path)) {
    // 「不在」有两种：首轮没有（合法）／审过却丢了（派生件丢失，也是要说的那件事）。
    let row = null
    try { row = auditRoundsRowOf(meta ?? readMeta(project), n) } catch { row = null }
    const rounds = Number.isSafeInteger(row?.rounds) ? row.rounds : 0
    if (rounds === 0) return { status: 'absent', ledger: null, problem: null }
    return {
      status: 'unreadable',
      ledger: null,
      problem: `${auditLedgerRel(n)} 不在，但 meta.auditRounds 记着这一章审过 ${rounds} 轮——跨轮账被删了`,
    }
  }
  let parsed = null
  try {
    parsed = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    return {
      status: 'unreadable',
      ledger: null,
      problem: `${auditLedgerRel(n)} 读不出（不是合法 JSON：${String(error instanceof Error ? error.message : error)}）`,
    }
  }
  const normalized = normalizeLedger(parsed)
  if (normalized === null) {
    return {
      status: 'unreadable',
      ledger: null,
      problem: `${auditLedgerRel(n)} 形状不对（不是对象或缺 issues 数组）`,
    }
  }
  return { status: 'ok', ledger: normalized, problem: null }
}

/**
 * 读跨轮账（**兼容面**：`ok` 给账本，`absent`／`unreadable` 给 `null`）。
 *
 * ⚠️ 判据（闸门／队列／交付数）⛔ **不许**再用这一枚——它们读 {@link chapterAuditReading}；
 * 这一枚只剩「读交接材料」这类**读不到就退化**的调用点用（`readAuditRoundInput` 那一族）。
 */
export function readAuditLedger(project, n) {
  return readAuditLedgerReading(project, n).ledger
}

// ── 审计报告：唯一解析点 ─────────────────────────────────────────────────────

/**
 * 章审计 JSON 的**唯一解析点**（读取侧、交工验货、过程图谱摘要都从这里走）。
 *
 * `scope`／`tracked` 的读侧归一也在这里：缺省补成 `chapter`／`true`（老报告没有这两格）。
 * ⚠️ 写坏的值原样留着，由 `auditIssueProblems` 点名拒收——⛔ 不在这里静默折成一个合法值。
 *
 * @param {string} raw 盘上那份 JSON 文本
 * @returns {{audit: object|null, error: unknown}} JSON 坏 ⇒ `{audit: null, error}`
 */
export function parseAuditJson(raw) {
  try {
    const audit = JSON.parse(raw)
    if (isPlainObject(audit) && Array.isArray(audit.issues)) {
      audit.issues = audit.issues.map((issue) => {
        if (!isPlainObject(issue)) return issue
        return {
          ...issue,
          scope: issue.scope === undefined || issue.scope === null ? 'chapter' : issue.scope,
          tracked: issue.tracked === undefined || issue.tracked === null ? true : issue.tracked,
        }
      })
    }
    return { audit, error: null }
  } catch (error) {
    return { audit: null, error }
  }
}

/**
 * 读取一章的审计记录。文件不存在、读不到或 JSON 不合法时一律 null——
 * 调用方据 {@link chapterAuditReading} 的 `reportReadable` 区分「还没有结论」与「读不出」。
 */
export function readChapterAudit(project, n) {
  try {
    const raw = readFileSync(chapterArtifacts(project, n).auditPath, 'utf8')
    return parseAuditJson(raw).audit
  } catch {
    return null
  }
}

// ── 新鲜度：同一份算法（章级与产物行共用）────────────────────────────────────

/** 盘上那份文件的内容指纹；读不出 ⇒ `null`（新鲜判定退回 mtime）。 */
function fileRevision(path) {
  try {
    return contentRevision(readFileSync(path, 'utf8'))
  } catch {
    return null
  }
}

/** mtime（毫秒）；读不出返回 `null`（`auditCoversProduct` 把「读不出」判成「不判旧」）。 */
function safeMtimeMs(path) {
  try {
    return statSync(path).mtimeMs
  } catch {
    return null
  }
}

/**
 * 一对（或一组）「产物 ＋ 检查件」的**同一份**读数：指纹优先、mtime 兜底。
 *
 * ⚠️ 这是「审的是不是当前这份」的**唯一实现**：章级（{@link chapterAuditReading}）与产物行
 * （{@link productRowAuditFresh}）都走它。原先产物行那一支另有一份 `auditReadingOf`，**只比 mtime**
 * ——两份算法在 `git checkout`／复制推后 mtime 时会给出相反答案，那一份已删除。
 *
 * 多份检查件（例如成品书 ↔ 五份分报告）的「齐」＝每一份都在；「新」＝**最旧的那一份**也不早于产物
 * （与逐份比较等价，取最小 mtime 一次判完）。
 *
 * @param {{productPath: string, auditPaths: string[], productRevision?: string|null,
 *   auditedRevision?: string|null}} input
 * @returns {{present: boolean, fresh: boolean, productModifiedAt: number|null,
 *   auditedModifiedAt: number|null, productRevision: string|null, auditedRevision: string|null}}
 */
export function auditCoverageOf({ productPath, auditPaths, productRevision = null, auditedRevision = null }) {
  const productModifiedAt = safeMtimeMs(productPath)
  const revision = typeof productRevision === 'string' && productRevision !== ''
    ? productRevision
    : fileRevision(productPath)
  const times = auditPaths.map(safeMtimeMs)
  const present = auditPaths.length > 0 && times.every((time) => time !== null)
  const auditedModifiedAt = present ? Math.min(...times) : null
  const audited = typeof auditedRevision === 'string' && auditedRevision !== '' ? auditedRevision : null
  return {
    present,
    fresh: present && auditCoversProduct({
      productRevision: revision,
      auditedRevision: audited,
      productModifiedAt,
      auditedModifiedAt,
    }),
    productModifiedAt,
    auditedModifiedAt,
    productRevision: revision,
    auditedRevision: audited,
  }
}

/** 账本里记着「审的是哪一份正文」的那枚指纹（唯一机器事实）；缺 ⇒ `null`（退回 mtime）。 */
function auditedRevisionOfLedger(ledgerReading) {
  if (ledgerReading.status !== 'ok') return null
  const revision = ledgerReading.ledger?.bodyRevision
  return typeof revision === 'string' && revision !== '' ? revision : null
}

// ── 那一份读数 ───────────────────────────────────────────────────────────────

/**
 * 章审计的**唯一读数**（四问一次交出；六处消费点只读它）。
 *
 * `blocks` 是给闸门／交付用的那**一个**结论：`!present ‖ !fresh ‖ 账本不可读 ‖ !passed`。
 * ⛔ 消费点不许自己再 ∧ 一次那四件——∧ 的位置一多就又是四五份判据。
 *
 * @param {string} projectId 书夹 id
 * @param {number} n 1 起的章号
 * @param {object|null} [meta] 已读账本（省一次读盘；不传则现读）
 * @param {object|null|undefined} [reportInput] 调用方已解析好的审计报告（`readChapterAudit` 的返回值）；
 *   `undefined` ＝本函数现读，`null` ＝读过了但读不出（⛔ 不重复读盘）
 * @returns {{
 *   n: number, present: boolean, fresh: boolean, reportReadable: boolean,
 *   ledgerStatus: 'ok'|'absent'|'unreadable', ledgerProblem: string|null,
 *   blockingOpen: number, promptsOpen: number, passed: boolean, blocks: boolean,
 *   blocksCause: 'absent'|'stale'|'ledger'|'open'|null,
 *   shapeProblems: string[], crossRoundProblems: string[],
 *   readings: object, declaredPassed: boolean|null,
 *   untrackedBlocking: {index: number, level: unknown}[],
 *   productModifiedAt: number|null, auditedModifiedAt: number|null,
 *   productRevision: string|null, auditedRevision: string|null,
 *   report: object|null, ledger: object|null,
 * }}
 */
export function chapterAuditReading(projectId, n, meta = null, reportInput = undefined) {
  const { chapterPath, auditPath } = chapterArtifacts(projectId, n)
  const ledgerReading = readAuditLedgerReading(projectId, n, meta)
  // 报告只解析一次：调用方已经读过那份 JSON 时把它递进来（省一次读盘、也保证「同一份报告」），
  // `undefined` ＝本函数现读（`null` 是「读过了，文件不存在／不是 JSON」——⛔ 不拿它当「没给」再读一次）。
  const report = reportInput === undefined ? readChapterAudit(projectId, n) : reportInput
  const reportReadable = isPlainObject(report)
  const coverage = auditCoverageOf({
    productPath: chapterPath,
    auditPaths: [auditPath],
    auditedRevision: auditedRevisionOfLedger(ledgerReading),
  })
  const verdict = auditVerdict(reportReadable ? report : null, {
    // 账本读不出 ⇒ 不拿它当「没有上一轮」：欠账条数不可知（下面按至少 1 条保守交出）。
    ledger: ledgerReading.status === 'ok' ? ledgerReading.ledger : null,
  })
  const ledgerUnknown = ledgerReading.status === 'unreadable'
  // 账本读不出 ⇒ 未处置条数**不可知**，按至少 1 条算（保守：这一章不算完成，⛔ 不洗成 0）。
  const blockingOpen = ledgerUnknown ? Math.max(1, verdict.blockingOpen) : verdict.blockingOpen
  const shapeProblems = verdict.problems
  const crossRoundProblems = verdict.crossRoundProblems
  // ⚠️ `passed` 只看**枚举得出来的**那三件（形状／阻断级 open／跨轮形状）——报告**解析不了**时
  // 机器枚举不出任何条目，这一格按空集读；「读不出」是另一个事实（`reportReadable`），由交付闸
  // 与章卡摘要各自点名（`chapterAuditGateProblem`／`readChapterAuditSummary`），⛔ 不塞进 `blocks`
  // ——那一格的四项由契约写死（`!present ‖ !fresh ‖ 账本不可读 ‖ !passed`）。
  const passed = shapeProblems.length === 0 && blockingOpen === 0 && crossRoundProblems.length === 0
  const blocks = !coverage.present || !coverage.fresh || ledgerUnknown || !passed
  return {
    n,
    present: coverage.present,
    fresh: coverage.fresh,
    reportReadable,
    ledgerStatus: ledgerReading.status,
    ledgerProblem: ledgerReading.problem,
    blockingOpen,
    promptsOpen: verdict.promptsOpen,
    passed,
    blocks,
    // 「拦在哪一档」：闸门那一句要说清是旧稿、未清零还是账本读不出（三档）。
    blocksCause: blocks
      ? (ledgerUnknown
        ? 'ledger'
        : (!coverage.present
          ? 'absent'
          : (!coverage.fresh ? 'stale' : 'open')))
      : null,
    shapeProblems,
    crossRoundProblems,
    readings: verdict.readings,
    declaredPassed: verdict.declaredPassed,
    untrackedBlocking: (Array.isArray(report?.issues) ? report.issues : [])
      .map((entry, index) => ({ entry, index }))
      .filter(({ entry }) => entry?.scope !== 'book' && auditUntrackedBlockingIssue(entry))
      .map(({ entry, index }) => ({ index, level: entry?.level })),
    productModifiedAt: coverage.productModifiedAt,
    auditedModifiedAt: coverage.auditedModifiedAt,
    productRevision: coverage.productRevision,
    auditedRevision: coverage.auditedRevision,
    report: reportReadable ? report : null,
    ledger: ledgerReading.status === 'ok' ? ledgerReading.ledger : null,
  }
}

/**
 * 产物行那一格「审的是不是当前这份」：同一份读数。
 *
 * 两条路，都不按文件名猜：
 * - 这一行**就是某一章正文**（按 `domain-rules.chapterRel` 的规范投影对出章号）⇒ 直接取章级那一份，
 *   于是「步清单说旧稿、章闸说新鲜」这种分歧在结构上不可能出现；
 * - 其余行（成品书 ↔ 五份分报告等）⇒ 配对仍走 `pairedAuditRels`（⛔ 不按文件名猜），
 *   新鲜判定走 {@link auditCoverageOf} 的同一份算法（没有章级指纹 ⇒ 退回 mtime 那一档）。
 *
 * 空数组＝结构上没有配对检查件 ⇒ 这一项**不适用**（`true`，不是「判过且绿」）。
 *
 * @param {string} projectId
 * @param {string} stage 分段机器键（配对检查件那张表按它分档）
 * @param {string} productRel 产物行的书夹相对形状
 * @returns {boolean}
 */
export function productRowAuditFresh(projectId, stage, productRel, auditRels) {
  const chapterNo = chapterNoOfProductRel(projectId, productRel)
  if (chapterNo !== null) return chapterAuditReading(projectId, chapterNo).fresh
  const rels = Array.isArray(auditRels) ? auditRels : pairedAuditRels(stage, productRel)
  if (rels.length === 0) return true
  const coverage = auditCoverageOf({
    productPath: bookRelOnDisk(projectId, productRel),
    auditPaths: rels.map((rel) => bookRelOnDisk(projectId, rel)),
  })
  return coverage.present && coverage.fresh
}

/**
 * 这一行产物是不是某章正文（是 ⇒ 章号）。**不是按文件名猜**：走 `domain-rules.chapterRel` 的规范
 * 投影，与 `workflow.js` 的 `artifactFacts` 认章正文用的是同一份落点契约。
 */
function chapterNoOfProductRel(projectId, productRel) {
  if (typeof productRel !== 'string' || productRel === '') return null
  let count = 0
  try {
    count = (readMeta(projectId)?.outline?.chapters ?? []).length
  } catch {
    count = 0
  }
  if (count === 0) return null
  const contractValue = contract(projectId) ?? 'legacy'
  for (let n = 1; n <= count; n += 1) {
    if (chapterRel(n, contractValue) === productRel) return n
  }
  return null
}

/**
 * 账本里「仍未处置」的条目（`open`；含本轮报告没再提的老 open——它们没被修，也没被接受）。
 *
 * ⚠️ 它是**账本形状**的读法，只归写侧（`settleAuditRound` 的轮次行）用；判据面（闸门／队列／交付数）
 * 一律读 {@link chapterAuditReading} 的 `blockingOpen`，⛔ 不许在这里自己再数一遍当判据。
 */
export function unresolvedAuditIssues(ledger) {
  return (Array.isArray(ledger?.issues) ? ledger.issues : [])
    .filter((entry) => entry?.appendix !== true
      && (AUDIT_STATUSES.includes(entry?.status) ? entry.status : 'open') === 'open')
}
