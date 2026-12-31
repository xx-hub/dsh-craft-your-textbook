/**
 * 章审计的**通过语义**。
 *
 * ## 病（票面）
 *
 * 逐章审计产物 `工作区/audit-NN.md` 的 `passed` 由审计小助手**自报**：真机上 `passed:true`
 * 同时列着 14／17 条未改问题，其中一条自己写着「（上一轮第 2 条，**未改**）」——下游读到
 * `passed:true` 就放行。`issues[].level` 有「错误／警告／提示」之分，但闸门不看级别；
 * 每条 issue 也没有「改没改」的状态。
 *
 * ## 现在的契约（级别 → 效力，一条计算、一处输出）
 *
 * 1. 每条 `issues[]` 必须带 `status ∈ {open, fixed, accepted-risk}`。
 *    `accepted-risk` 还必须写 `reason`（为什么可以接受）与 `confirmedBy`（谁确认的）。
 * 2. 每条 issue 带 `scope ∈ {chapter, book}`（缺省 `chapter`）与 `tracked`（缺省 `true`）。
 *    **级别定效力**：`错误`／`警告` 阻断，`提示` 只报不拦。
 *    `tracked:false` 只在 `提示` 级合法；它只表示「这条提示连账都不进」，**不再改变任何一章
 *    算不算通过**（提示级本来就不拦，于是它不是第三条通过态）。对 `错误`／`警告` 写
 *    `tracked:false` 仍是形状问题，交工那一刻 400 点名那一处。
 * 3. `passed` **只在一个地方算**：`auditVerdict(audit, { ledger })`。
 *    `blockingOpen` ＝ 报告里 `错误`／`警告` 的 open ∪ 跨轮账里同一档的 open
 *    （按 key／同一处文本面去重）；`promptsOpen` ＝ 提示级那一份（只进读数、不进判据）。
 *    `open` 保留为**阻断级**那一个数（⛔ 不新造第二个「总数」字段当判据）。
 *    `passed = problems 空 && blockingOpen === 0 && crossRoundProblems 空`。
 * 4. 审计员自报的 `passed` 只作为 `declaredPassed` 回显；机器一个字都不采信。
 *    报告缺 `passed` 不算形状问题（机器不采信它，只回显 `null`）——「通过」由
 *    `blockingOpen` 决定，不由那个自报布尔决定。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里（`AGENTS.md` 窄处纪律）
 *
 * - 只判 **issues 的形状与状态**：`text` 是否说清「哪份文件哪一节、为什么、怎么改」、
 *   `level` 判得对不对、`status` 标得诚不诚实，机器一个字都不读（那是审计员与人的判断）。
 * - 不判「审计员真读过正文」「L1–L5 逐层做没做」「试教触发没触发」——那几条仍是只有承诺的一半。
 * - 老记录**没有 `issues` 数组**时按「零条」读（`test-style-spec-unfrozen-record` 那类老夹具的
 *   形状）：没有条目就没有可 open 的条目，这一层不凭空判红。**有** `issues` 数组时逐条严判。
 * - `accepted-risk` 的 `reason`／`confirmedBy` 只判「非空字符串」，不判理由是否成立、
 *   确认人是否真的是用户。
 * - 报告与账本的去重认 **key**（`k:` 那一路）或**规范化后的同一处文本面**；审计员换一种说法
 *   重写同一处问题、又没沿用 key 时，会被算成两条（多算，不多放过）。
 * - ⛔ 不判「账本里的 key 是不是审计员自己编的稳定标识」——机器只认它跨轮一致。
 */

/** 审计条目的级别闭集（契约：`错误／警告／提示` 三选一）。 */
import { isPlainObject } from './plain-object.js'

/** 审计条目的级别闭集（契约：`错误／警告／提示` 三选一）。 */
const AUDIT_LEVELS = Object.freeze(['错误', '警告', '提示'])

/**
 * **阻断级**：`错误`／`警告`。
 *
 * 级别定效力：只有这两级让一章「算不算通过」为否；`提示` 只进读数（`promptsOpen`）。
 * ⚠️ 枚举面窄处：机器只认 `level` 字段本身，判得准不准归审计员与人（见文件头「窄处」）。
 */
const AUDIT_BLOCKING_LEVELS = Object.freeze(['错误', '警告'])

/**
 * 这个级别是不是**阻断级**（`错误`／`警告`）——ADR-0068 决策 1 的那把尺子，**只此一处**。
 *
 * 未知／缺失的级别按**阻断**读（保守：不知道它有多重 ⇒ 不放过）；`提示` 不是阻断级。
 * `auditVerdict` 的读数分轴与「终止条件只认新增阻断级」（`chapter-audit-rounds.js` 的
 * `auditFollowUpVerdict`）共用这一份，⛔ 不各写一遍「哪几个级别拦」。
 *
 * @param {unknown} level 审计条目的 `level` 字段
 * @returns {boolean}
 */
export function auditLevelBlocks(level) {
  return !(AUDIT_LEVELS.includes(level) && !AUDIT_BLOCKING_LEVELS.includes(level))
}

/** 审计条目的状态闭集（票面 A3：每条都必须有 status）。 */
const AUDIT_STATUSES = Object.freeze(['open', 'fixed', 'accepted-risk'])

/** 审计条目的作用域闭集（票面：章级进返工队列，书级进书级 lane）。 */
export const AUDIT_SCOPES = Object.freeze(['chapter', 'book'])

/** 读数行的键（票面「要的做法」第 3 条）——顺序即人读顺序。 */
export const AUDIT_READING_KEYS = Object.freeze(['errors_open', 'warnings_open', 'prompts_open', 'fixed', 'accepted'])

/** `issues` 数组（缺失／null 按零条；非数组由 {@link auditIssueProblems} 点名）。 */
function auditIssuesOf(audit) {
  return Array.isArray(audit?.issues) ? audit.issues : []
}

/** 一条 issue 的作用域（缺省 `chapter`；坏值由形状判据点名，这里按 chapter 读）。 */
export function auditScopeOf(issue) {
  return issue?.scope === 'book' ? 'book' : 'chapter'
}

/**
 * 这条 issue 是不是「阻断级却写了 `tracked:false`」——`tracked:false` 只许提示级。
 *
 * 形状判据（{@link auditIssueProblems}）与交工那一跳的 400 点名（`chapterAuditGateProblem`）
 * **共用这一把尺子**，⛔ 不各写一份判断。
 *
 * @param {unknown} issue
 * @returns {boolean}
 */
export function auditUntrackedBlockingIssue(issue) {
  return isPlainObject(issue) && issue.tracked === false && issue.level !== '提示'
}

/**
 * 一条 issue 的**跨轮身份文本**：去行号、折空白、NFKC 归一（同一处文本面的两种写法尽量并成一处）。
 *
 * ⚠️ 纯函数、零依赖——`chapter-audit-rounds.js` 的兜底 key（sha256）与本模块的「报告／账本按
 * 文本面对上」共用这一把尺子，⛔ 不各写一份。
 *
 * @param {unknown} text
 * @returns {string}
 */
export function auditIssueIdentity(text) {
  return String(text ?? '')
    .normalize('NFKC')
    .trim()
    // `文件:行｜问题…` 里的行号会随修订漂：只把「路径:数字」里的数字去掉（后面必须还有分隔符，
    // 免得把「第 3 章」这类正文里的数字也吃掉）。
    .replace(/([^\s｜|:：]+):\d+(?=\s*[｜|:：])/gu, '$1')
    .replace(/\s+/gu, ' ')
}

/**
 * 审计条目**形状**的问题清单（空数组＝合格）。每条都点名第几条、缺什么。
 *
 * ⚠️ 它只判形状，不判 `passed`；`passed` 的现算在 {@link auditVerdict}。
 * ⚠️ `scope` 只判**本条**的条目：章报告里混进来的 `scope:"book"` 条目归书级 lane，
 *    在这里不产生章级形状问题（由 {@link auditVerdict} 按 scope 过滤后再调本函数）。
 *
 * @param {unknown} audit 解析后的审计 JSON
 * @param {'chapter'|'book'} [scope] 只判这一层的条目
 * @returns {string[]}
 */
function auditIssueProblems(audit, scope = 'chapter') {
  const problems = []
  const raw = audit?.issues
  if (raw !== undefined && raw !== null && !Array.isArray(raw)) {
    problems.push('issues 不是数组（契约要求 issues: [] 或每条 issue 的数组）')
    return problems
  }
  const issues = auditIssuesOf(audit)
  issues.forEach((issue, index) => {
    if (!isPlainObject(issue)) {
      // 不是对象的条目没有 scope 可读：只在章级那一遍报（免得同一条坏形状被两层各报一次）。
      if (scope === 'chapter') problems.push(`第 ${index + 1} 条 issue 不是对象`)
      return
    }
    if (auditScopeOf(issue) !== scope) return
    const at = `第 ${index + 1} 条 issue`
    if (issue.scope !== undefined && issue.scope !== null && !AUDIT_SCOPES.includes(issue.scope)) {
      problems.push(`${at}的 scope 是 ${JSON.stringify(issue.scope)}（只能是 ${AUDIT_SCOPES.join('／')}；不写按 chapter）`)
    }
    if (issue.tracked !== undefined && issue.tracked !== null && typeof issue.tracked !== 'boolean') {
      problems.push(`${at}的 tracked 是 ${JSON.stringify(issue.tracked)}（只能是 true／false；不写按 true）`)
    }
    if (typeof issue.text !== 'string' || issue.text.trim() === '') {
      problems.push(`${at}缺 text（要写清哪份文件哪一节、什么问题、为什么、建议怎么改）`)
    }
    if (!AUDIT_LEVELS.includes(issue.level)) {
      problems.push(`${at}的 level 是 ${JSON.stringify(issue.level)}（只能是 ${AUDIT_LEVELS.join('／')}）`)
    }
    if (!AUDIT_STATUSES.includes(issue.status)) {
      problems.push(`${at}缺 status（每条必须写 status=${AUDIT_STATUSES.join('|')}）`)
    }
    if (auditUntrackedBlockingIssue(issue)) {
      problems.push(`${at}写了 tracked:false，但级别是 ${JSON.stringify(issue.level)}——`
        + 'tracked:false 只许提示级；错误／警告一律进账本、一律阻断（交工会 400）')
    }
    if (issue.status === 'accepted-risk') {
      if (typeof issue.reason !== 'string' || issue.reason.trim() === '') {
        problems.push(`${at}是 accepted-risk，必须写 reason（为什么可以接受这个风险）`)
      }
      if (typeof issue.confirmedBy !== 'string' || issue.confirmedBy.trim() === '') {
        problems.push(`${at}是 accepted-risk，必须写 confirmedBy（谁确认接受这个风险）`)
      }
    }
  })
  return problems
}

/**
 * 审计读数的**唯一算法**（票面 A2「可复算」、第 3 条读数行）：
 * `errors_open`／`warnings_open`／`prompts_open`／`fixed`／`accepted`。
 *
 * - `errors_open`：`level=错误 且 status=open`
 * - `warnings_open`：`level=警告 且 status=open`
 * - `prompts_open`：`level=提示 且 status=open`（**只进读数**；阻断数见 {@link auditVerdict}
 *   的 `promptsOpen`，它与 `blockingOpen` 分轴）
 * - `fixed`：`status=fixed`（不论级别）
 * - `accepted`：`status=accepted-risk`（不论级别）
 *
 * @param {unknown} audit
 * @param {'chapter'|'book'} [scope]
 * @returns {{errors_open: number, warnings_open: number, prompts_open: number, fixed: number, accepted: number}}
 */
function auditReadings(audit, scope = 'chapter') {
  // `appendix: true`（检查期冻结后的新发现，见 `checking-liveness/02`）留在账本与报告里，
  // 但不进阻断计数：它不拦这一期、不参与成功终态。缺省／false 与旧书一字不变。
  const issues = auditIssuesOf(audit)
    .filter((issue) => isPlainObject(issue) && auditScopeOf(issue) === scope && issue.appendix !== true)
  const count = (level, status) => issues.filter((issue) => issue?.level === level && issue?.status === status).length
  return {
    errors_open: count('错误', 'open'),
    warnings_open: count('警告', 'open'),
    prompts_open: count('提示', 'open'),
    fixed: issues.filter((issue) => issue?.status === 'fixed').length,
    accepted: issues.filter((issue) => issue?.status === 'accepted-risk').length,
  }
}

/** 读数行的人读形态（拒收文案／答复读数共用，⛔ 不各拼一份键名）。 */
export function readingsLine(readings) {
  return AUDIT_READING_KEYS.map((key) => `${key}=${Number.isSafeInteger(readings?.[key]) ? readings[key] : '?'}`).join('、')
}

/** 账本里这一层的 open 条目（坏 status 按 open 记：不知道修没修 ⇒ 未处置）。 */
function ledgerOpenIssues(ledger, scope) {
  const entries = Array.isArray(ledger?.issues) ? ledger.issues : []
  return entries.filter((entry) => entry?.appendix !== true
    && entry?.scope !== 'book' === (scope === 'chapter')
    && (AUDIT_STATUSES.includes(entry?.status) ? entry.status : 'open') === 'open')
}

/** 账本 key 想去掉书级前缀再比（`b:` 只用于防撞，不是身份的一部分）。 */
function normalizedKey(key) {
  return typeof key === 'string' ? key.replace(/^b:/u, '') : ''
}

/**
 * 报告的 open 条目里，账本**没有**收下的那些（按 key 或同一处文本面认；多算 ≠ 放过）。
 *
 * @param {object[]} reportIssues 已经按 scope 滤过的报告条目
 * @param {object[]} ledgerOpen 同层的账本 open 条目
 * @returns {number}
 */
function reportOnlyOpenCount(reportIssues, ledgerOpen) {
  const keys = new Set(ledgerOpen.map((entry) => normalizedKey(entry?.key)).filter((key) => key !== ''))
  const identities = new Set(ledgerOpen.map((entry) => auditIssueIdentity(entry?.text)).filter((text) => text !== ''))
  let extra = 0
  for (const issue of reportIssues) {
    if (!isPlainObject(issue)) continue
    if (issue.status !== 'open') continue
    // `tracked:false` 只许标在提示级（形状上别的级别会 400）：那条观察不进账本，
    // 于是在**提示级**的记账里也不重复算一份（它到不了 `open` 那一个阻断数）。
    if (issue.tracked === false && issue.level === '提示') continue
    const raw = typeof issue.key === 'string' && issue.key.trim() !== '' ? `k:${issue.key.trim()}` : ''
    if (raw !== '' && keys.has(raw)) continue
    const identity = auditIssueIdentity(issue.text)
    if (identity !== '' && identities.has(identity)) continue
    extra += 1
  }
  return extra
}

/**
 * 一条审计记录的完整裁决——**`passed` 的唯一计算点**。
 *
 * @param {unknown} audit 解析后的审计 JSON
 * @param {{ledger?: object|null, scope?: 'chapter'|'book'}} [options]
 *   `ledger`＝跨轮账（没有账本传 `null`：只算报告 open，⛔ 不炸）；
 *   `scope`＝只裁决这一层的条目（缺省 chapter）。
 * @returns {{
 *   problems: string[],
 *   readings: {errors_open: number, warnings_open: number, prompts_open: number, fixed: number, accepted: number},
 *   declaredPassed: boolean|null,
 *   open: number,
 *   blockingOpen: number,
 *   promptsOpen: number,
 *   crossRoundProblems: string[],
 *   blocked: boolean,
 *   computedPassed: boolean,
 *   passed: boolean,
 * }}
 *   `blockingOpen`＝报告里 `错误`／`警告` 的 open ∪ 跨轮账里同一档的 open（按 key／同一处文
 *   本面去重）；`open` **保留为同一个数**（阻断级，不新造第二套总数）；`promptsOpen`＝提示级
 *   那一份（只进读数）；
 *   `passed`＝形状无问题 ∧ `blockingOpen === 0` ∧ 跨轮判据无问题（所有闸门只读它）；
 *   `declaredPassed` 只是审计员自报值的回显。
 */
export function auditVerdict(audit, { ledger = null, scope = 'chapter' } = {}) {
  // 报告里被标成 `appendix: true` 的新发现同样不进阻断计数（账本那条在 `ledgerOpenIssues` 排掉）。
  const issues = auditIssuesOf(audit)
    .filter((issue) => isPlainObject(issue) && auditScopeOf(issue) === scope && issue.appendix !== true)
  const problems = auditIssueProblems(audit, scope)
  const readings = auditReadings(audit, scope)
  const declaredPassed = audit?.passed === true ? true : (audit?.passed === false ? false : null)
  const ledgerOpen = ledgerOpenIssues(ledger, scope)
  // 级别分轴：只有合法且非阻断的级别（即 `提示`）进提示轴；未知级别按阻断读
  // （保守：不知道它有多重 ⇒ 不放过），形状问题另由 `problems` 点名。
  const isPrompt = (entry) => auditLevelBlocks(entry?.level) === false
  const ledgerBlockingOpen = ledgerOpen.filter((entry) => !isPrompt(entry))
  const ledgerPromptOpen = ledgerOpen.filter(isPrompt)
  const reportBlockingOpen = issues.filter((entry) => entry.status === 'open' && !isPrompt(entry))
  const reportPromptOpen = issues.filter((entry) => entry.status === 'open' && isPrompt(entry))
  const blockingOpen = ledgerBlockingOpen.length + reportOnlyOpenCount(reportBlockingOpen, ledgerBlockingOpen)
  const promptsOpen = ledgerPromptOpen.length + reportOnlyOpenCount(reportPromptOpen, ledgerPromptOpen)
  // `open` 是阻断级那一个数：旧消费者（拒收句、结算行）读它，读数里另给 `promptsOpen`。
  const open = blockingOpen
  const crossRound = Array.isArray(ledger?.shapeProblems) ? ledger.shapeProblems : []
  const blocked = ledger?.blocked === true
  const passed = problems.length === 0 && blockingOpen === 0 && crossRound.length === 0
  return {
    problems,
    readings,
    declaredPassed,
    open,
    blockingOpen,
    promptsOpen,
    crossRoundProblems: crossRound,
    blocked,
    computedPassed: passed,
    passed,
  }
}

/**
 * 章审计被拒时**唯一那一句**（票面判据 1「文案只有一个数」）。
 *
 * 只报一个数：**按 key／同一处文本面去重后的未处置条数**。⛔ 不再并列报告自己有 N 条、
 * 账本自己有 M 条——那正是「两套真相」上屏的样子（`docs/测试信任边界.md` 总纲）。
 *
 * @param {ReturnType<typeof auditVerdict>} verdict
 * @param {{chapter?: number|null}} [options]
 * @returns {string}
 */
export function auditRejectLine(verdict, { chapter = null } = {}) {
  const who = Number.isSafeInteger(chapter) ? `第 ${chapter} 章` : '本章'
  const declared = verdict?.declaredPassed === true
    ? '；报告自报 passed=true 不采信'
    : ''
  const blocked = verdict?.blocked === true ? '；已到轮数上限标 blocked（⛔ 到上限不是通过）' : ''
  return `${who}审计未通过：未处置 ${Number.isSafeInteger(verdict?.open) ? verdict.open : '?'} 条`
    + `（阻断级：错误／警告；报告与跨轮账按 key 去重${declared}）${blocked}`
}

/**
 * 形状问题的拒收文案（章交工／范例章提审共用同一句，⛔ 不各写一份）。
 *
 * @param {string[]} problems {@link auditIssueProblems} 的结果
 * @returns {string}
 */
export function auditShapeRejectReason(problems) {
  const shown = problems.slice(0, 3).join('；')
  const more = problems.length > 3 ? `；另有 ${problems.length - 3} 条同类问题` : ''
  return `审计记录不合契约：${shown}${more}。每条 issue 必须写 {level: 错误|警告|提示, status: open|fixed|accepted-risk, text: …}；`
    + 'accepted-risk 还要写 reason（为什么可以接受）与 confirmedBy（谁确认的）；'
    + 'scope 写 chapter|book（不写按 chapter），tracked 缺省 true（只有提示级可写 false）。'
}
