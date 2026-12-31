/**
 * 过期检查记录 ⇒ **机器自己把那一章重审一遍**（引入点：commit 9a3d018e）。
 *
 * ## 病（真机 2026-12-14 · 书 `book-mxle087e`）
 *
 * 终检阶段主笔按分查点名改了 10 章正文——**合法动作**（P1/P2 就是要改）⇒ 那 10 章的
 * `工作区/audit-NN.md` 当场比 `书稿/第NN章.md` 旧。机器的验货判据 `chapterGateMiss`
 * 第二条（检查记录不比正文旧）当场判这些章未完成——**那条判据是对的、一个字不放宽**——
 * 但「重审」这一个动作没有门：
 *   · `agent-assign(dispatchKind=audit)` 的 spec 钉死 `stage:'chapters'`，终检那一段派出去 409；
 *   · 豁免（`audit-skip`）只许人点，而界面上从来没有建豁免的入口。
 * ⇒ 只剩「登记一条豁免」这一条路，而维护者的裁决是「没有豁免就是不需要或者不可以豁免，
 *   应该修正规则让卡死不再发生」。
 *
 * ## 这一条路（维护者选的是 **(b) 该段可派审计**，见票面「没选 (a) 的理由」）
 *
 * 规则改两处，都是**规则本身**、不是新豁免通路：
 *   ① `audit` 这一档在终检那一段也能派（`actions/chapters.js` 的 stage 守卫收窄成一条：
 *      那一档的值一条都不来自终检 brief）；
 *   ② 轮数上限按它自己的口径判「派单这一刻还能不能开新一轮」（`auditDispatchRoundVerdict`）。
 * 本模块是**谁去派**的那一半：不用等主笔 AI 想起来，机器在自己的节拍上把重审派出去。
 *
 * ## 三个触发点（开机就能自己走）
 *
 * 引擎在 `runLoop` 的**检查点 C**（`kick` 起的那一趟）、启动恢复链的 `resumeOne`、
 * 终检闸门求值那一次（`stage-submit(final)` 判红之后）各调一次。三处都走
 * `engine.runStaleReaudit()`（引擎只存一个函数指针，`src/workflow.js` 装配时把本模块接进去——
 * 引擎⛔ 不 import 本模块：本模块要 import `actions/chapters.js`，反着 import 就是环）。
 *
 * ## 账上留下什么（谁让它重新变新鲜的）
 *
 * · 派出去那一刻：`meta.staleReaudit[章号] = { at, round, trigger }` ＋ 一条 `textbook/hint`
 *   （「机器自己重审：第 N 章……已派第 R 轮」）；`textbook/agent-start` 那一笔的 `by` 是 `machine`
 *   （由动作层按 `machine:true` 落，⛔ 不冒充主笔派的）。
 * · 审计员交回：既有的结算钩子照旧落 `工作区/audit-NN/ledger.json`（含被审正文的指纹＝新鲜度基线）
 *   ＋ `meta.auditRounds[章号]`；本模块的标记在这一刻被清掉，结算那条 hint 会写明「机器自动重审」。
 * · 下游（`chapterDone`／进度／闸门读数）**没有第二套口径**：它们读的仍是
 *   `chapterAuditReading().fresh`（`domain-rules.auditCoversProduct` 那一份），审计一落账就自己变绿，
 *   ⛔ 本模块一个字都不改那些读数。
 *
 * ## 判据只有一份（六个阶段同源）
 *
 * 「该不该派重审」＝ `chapterAuditReading()` 的 `present === true ∧ fresh === false`（正文改过、
 * 检查记录审的是旧稿；缺记录那一档走同一个 `present === false`，与终检闸门「所有章节都有审计记录」
 * 同一条红）。⛔ 不看 `meta.pendingStage`：站 10、终检、启动恢复与状态机检查点走的是**同一份** plan。
 *
 * 两个**单元资格**（收窄，不是第二套判据）：
 *   · 这一章**交过工**（`chapterHasSubmitEvent`）——没交过工的章还在写，机器不去抢它的正文；
 *   · 上一轮**没过**时，只有「回归」或「新增阻断级」才再派一次（`auditFollowUpVerdict`）：
 *     提示级新增／重报、同一阻断级仍未修（非新增）都不构成再派一次的理由，那一路由
 *     「这一轮没过 ⇒ 在这一轮循环里继续」承接（返工队列）。⛔ 这是同一台派单机上的闸，不是第二台。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里（`AGENTS.md` 窄处纪律）
 *
 * · 判「旧」**不自己算**：逐章调 `chapterAuditReading()`（与 `chapterDone` 同一个读点，指纹优先、
 *   mtime 兜底）。⛔ 不在这里另写一份「怎么算旧」。
 * · 节流仍是既有的在飞标记／TTL／一趟 3 路（⛔ 不新增「重派次数」的第二个计数器）。候选资格只收
 *   「交过工」的章 ⇒ ⛔ 不证明铺章期不会「过于勤快地派重审」：真嫌密那是节流参数的事，
 *   ⛔ 不许拿阶段白名单解决（那样又会回到「两条路」）。
 * · 派单**不自己拼 prompt**：走动作层同一个 `agent-assign`（`actChapters`），模板与值的拼装、
 *   并发上限、轮数守卫都在那一份实现里，⛔ 本模块不抄第二份。
 * · **轮次用满的章不派**：`auditDispatchRoundVerdict()` 说不能派就不派，只落一句人话（见 {@link holdTextOf}）——
 *   ⛔ 不静默卡住、也⛔ 不把 `passed` 改回 true 了事。
 * · 审计员真读没读正文、改得对不对——一个字都不判（那是真机层，ADR-0005）。
 */
import { existsSync } from 'node:fs'

import { appendEvent, chapterHasSubmitEvent, readEvents, readMeta, updateMeta, waived } from './engine.js'
import { chapterArtifacts } from './engine/paths.js'
import { chapterAuditReading } from './engine/stage-facts.js'
import { isPlainObject } from '../plain-object.js'
import {
  STALE_REAUDIT_META_KEY,
  auditCycleReading,
  auditDispatchRoundVerdict,
  auditFollowUpVerdict,
  auditRoundLimitOf,
} from './chapter-audit-rounds.js'
import { actChapters } from './actions/chapters.js'
import { checkingDiscoveryProgress, checkingPeriodIsActive, syncCheckingState } from './checking-readings.js'

/** `meta` 上「机器正在重审/已判不可重审」那一格——键的单一出处是 `chapter-audit-rounds.js`（写读两侧都 import 它）。 */
export { STALE_REAUDIT_META_KEY }

/**
 * 一趟最多派几路重审。
 *
 * ⚠️ 这是**机器的发车节奏**，不是新判据：派单那一跳自己还有一条硬上限（WIP ≤ 3，见
 * `actions/chapters.js` 的 `cap`）。这里只保证「一趟不把十路全放出去」；真正的并发守卫仍在那一份实现里。
 */
const MAX_REAUDIT_IN_FLIGHT = 3

/** 在飞标记的有效期：审计员跑 13–17 分钟是常态，超过这个时长还没结算的标记按「这条已经没人在跑」处理。 */
const IN_FLIGHT_TTL_MS = 45 * 60 * 1000

/** 「这一章不能重审」那句人话的重印间隔（不许每轮状态机都往账本里灌一遍）。 */
const HOLD_HINT_TTL_MS = 6 * 60 * 60 * 1000

/** 「检查记录变旧」那条人读账的去重指纹表（机器内务；只记过哪一份正文＋哪一次检查已经说过）。 */
const STALE_FRESHNESS_NOTICE_KEY = 'auditStaleNotices'

/** 机器派单时给审计员的那一句叮嘱（会逐字进派单的 `note` 槽）。 */
const MACHINE_NOTE = '这一路由机器自动派：本章正文在上一轮检查之后又改过（那份检查记录审的是旧稿），'
  + '所以按「检查记录不比正文旧」这条判据重审一遍当前正文。按模板从零判，⛔ 不要沿用上一轮的结论。'

/** 发现轮双审的派单叮嘱（检查期进入后每章当前稿两次独立审计；只走既有 `agent-assign(audit)`）。 */
const MACHINE_DISCOVERY_NOTE = '这一路由机器自动派：这是进入检查期后的**全量发现轮**（每章当前稿两次独立审计之一）。'
  + '只按当前这份正文判；两路各自独立，另一路看不到你的报告。按模板从零判，写完落你自己的审计报告文件。'

/** 冻结后复核轮的派单叮嘱（只核 O 仍 open、O 里 fixed/accepted-risk 的回归、本轮改动处；新发现只进附录）。 */
const MACHINE_REVIEW_NOTE = '这一路由机器自动派：本章正文在上一轮检查之后又改过，这是检查期冻结后的**复核轮**。'
  + '先核 O 里仍 open 的条目、O 里 fixed/accepted-risk 的回归、以及本轮改动处；新捞出的问题照常写进报告，'
  + '机器按 key 是否在 O 归类（不在 O 的只进附录、不拦这一期）。按模板从零判，⛔ 不要沿用上一轮的结论。'

/** 读那一格（没有／形状坏 ⇒ `{}`）。 */
function marksOf(meta) {
  const raw = meta?.[STALE_REAUDIT_META_KEY]
  return isPlainObject(raw) ? raw : {}
}

function markAtOf(mark) {
  const at = Number(mark?.at)
  return Number.isFinite(at) ? at : 0
}

/**
 * 逐章算出「正文改过、检查记录是旧稿」的章（**只取事实，不判**）。
 *
 * @param {string} projectId 书夹 id
 * @param {object} meta 书的账本
 * @returns {{candidates: {n: number, reason: 'stale'|'missing', ledgerStatus: string,
 *   lastPassed: boolean|null, again: boolean, regressions: number, newBlocking: number}[],
 *   unreadable: number[]}}
 *   `candidates[].reason`：`stale`＝检查记录在、但审的是旧稿；`missing`＝这一章压根没有检查记录
 *   （两者在终检闸门上是同一条红：「所有章节都有审计记录」）。`unreadable`＝正文文件不在，
 *   派审计没有对象，留给「成品文件齐全」那一格说话。另外三格是**上一轮账本**的交待
 *   （`auditFollowUpVerdict`：回归／新增阻断级），判在 {@link staleReauditPlan}。
 */
export function staleChapterCandidates(projectId, meta) {
  const chapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : []
  const candidates = []
  const unreadable = []
  for (let n = 1; n <= chapters.length; n += 1) {
    const reading = chapterAuditReading(projectId, n)
    // 契约 4 的那一条：`present === true ∧ fresh === false`（正文改过、记录是旧稿）。
    if (reading.fresh === true && reading.present === true) continue
    if (!existsSync(chapterArtifacts(projectId, n).chapterPath)) {
      unreadable.push(n)
      continue
    }
    // 上一轮账本的交待（`absent`／`unreadable` ⇒ 账本 `null`：这两档都按「没有可判的上一轮」派，
    // 结算那一跳会按既有口径点名「跨轮账读不出」）。
    const followUp = auditFollowUpVerdict(reading.ledger)
    candidates.push({
      n,
      reason: reading.present === true ? 'stale' : 'missing',
      ledgerStatus: reading.ledgerStatus,
      lastPassed: followUp.lastPassed,
      again: followUp.again,
      regressions: followUp.regressions.length,
      newBlocking: followUp.newBlocking.length,
      // 上一次检查的时刻与轮次（《过程记录》里那句「上次检查在什么时候」从这里取）。
      auditedModifiedAt: Number.isFinite(reading.auditedModifiedAt) ? reading.auditedModifiedAt : null,
      productModifiedAt: Number.isFinite(reading.productModifiedAt) ? reading.productModifiedAt : null,
      lastRound: Number.isSafeInteger(reading.ledger?.currentRound) ? reading.ledger.currentRound : null,
    })
  }
  return { candidates, unreadable }
}

/**
 * 「这一趟会派谁、会拦谁」的**同步**读数（启动恢复链那一格要它：判与派分两步，见下）。
 *
 * 为什么单独有一个同步版本：启动恢复链有一条**既有不变量**——`startupRecovery()` 返回之前
 * `handoff` 的叫醒已经落地（`src/workflow.js` `resumeOne` 头上那段注释；判据
 * `test-startup-recovery.mjs` 的「主 AI 被唤醒恰好一次」就在 `startupRecovery()` 之后**同步**读）。
 * ⇒ 恢复链**不能用 `await` 去问「有没有过期的章」**：那一下会把叫醒推到下一个微任务。
 * 所以判（读盘／读轮次账，全是同步的）与派（async）分成两步：先问这一份，再决定要不要 await。
 *
 * 五个出口都在这一个函数里，⛔ 派单那一路不重算：
 * · `dispatchable`：这一趟可以派的章（含算好的轮次）；
 * · `held`：轮次用满、不能派（人话见 {@link holdTextOf}）；
 * · `queued`：同一章在飞（标记未过期），这一趟不重复派；
 * · `skipped`：够不上再派一次的理由（没交过工／上一轮没过且没有回归与新增阻断级）；
 * · `limit === null`：本书的 `auditRoundsMax` 配坏了 ⇒ 一个都不派（那个响亮失败归它自己的读点）。
 *
 * @param {string} projectId 书夹 id
 * @param {object|null} meta 书的账本
 * @returns {{candidates: number[], unreadable: number[], dispatchable: {n: number, round: number, reason: string}[],
 *   held: {n: number, round: number, reason: string}[], queued: number[],
 *   skipped: {n: number, reason: 'not-submitted'|'no-new'}[], limit: number|null}}
 */
export function staleReauditPlan(projectId, meta) {
  const plan = {
    candidates: [], unreadable: [], dispatchable: [], held: [], queued: [], skipped: [], limit: null, stale: [],
  }
  if (meta === null || meta === undefined) return plan
  // 演示通道不派真小助手（与 `agent-assign` 的既有边界同一条）；交付过的书不再动。
  if (meta.demo === true || meta.status === 'delivered') return plan
  // ⛔ 不再看 `meta.pendingStage`：六个阶段同源（判据见文件头「判据只有一份」）。
  if (meta.pause !== null && meta.pause !== undefined) return plan
  const { candidates, unreadable } = staleChapterCandidates(projectId, meta)
  plan.candidates = candidates.map((row) => row.n)
  plan.unreadable = unreadable
  if (candidates.length === 0) return plan
  try {
    plan.limit = auditRoundLimitOf(meta)
  } catch {
    plan.limit = null // 上限配坏了：`readAuditRoundLimit` 的响亮失败留给它自己的读点，这里不派也不猜
    return plan
  }
  // 交工那一枚事实读一次账本就够（逐章各读一遍会把同一份时间线读 N 次）。
  let events = null
  try { events = readEvents(projectId) } catch { events = null }
  const marks = marksOf(meta)
  const now = Date.now()
  for (const candidate of candidates) {
    const { n } = candidate
    if (candidate.reason === 'stale') {
      plan.stale.push({
        n,
        lastAt: candidate.auditedModifiedAt ?? null,
        lastRound: candidate.lastRound ?? null,
        fingerprint: freshnessFingerprintOf(candidate),
      })
    }
    // ── 单元资格 ①：只收**交过工**的章（还在写的章不抢正文；⛔ 不是「看阶段」的第二条路）──
    if (chapterHasSubmitEvent(projectId, n, meta, events) !== true) {
      plan.skipped.push({ n, reason: 'not-submitted' })
      continue
    }
    const mark = marks[String(n)]
    if (mark !== undefined && mark?.blocked === undefined && now - markAtOf(mark) < IN_FLIGHT_TTL_MS) {
      plan.queued.push(n)
      continue
    }
    // 额度按**收敛循环**算（`auditCycleReading` 是那一份判据的唯一出口，commit d55e1fdc）——
    // `round` 是本循环里的下一轮，不是这一生的第几轮。⛔ 不再读 `row.blocked` 这个按一生轮次存的旧布尔。
    const cycle = auditCycleReading(projectId, n, meta)
    const round = cycle.nextCycleRound
    const verdict = auditDispatchRoundVerdict({ round, limit: cycle.limit })
    if (verdict.refuse) {
      plan.held.push({
        n,
        round,
        reason: verdict.reason,
        lastAt: candidate.auditedModifiedAt ?? null,
        lastRound: candidate.lastRound ?? null,
      })
      continue
    }
    // ── 单元资格 ②：上一轮**没过**时，只认「回归」与「新增阻断级」（{@link auditFollowUpVerdict}）──
    // 提示级新增／重报、同一阻断级仍未修（非新增）⇒ 不再派一次：这一章留在返工队列里，
    // 由「这一轮没过 ⇒ 在这一轮循环里继续」承接。上一轮通过（或没有可判的上一轮）⇒ 正文一改照旧派。
    if (candidate.lastPassed === false && candidate.again !== true) {
      plan.skipped.push({ n, reason: 'no-new' })
      continue
    }
    plan.dispatchable.push({
      n,
      round,
      reason: candidate.reason,
      lastAt: candidate.auditedModifiedAt ?? null,
      lastRound: candidate.lastRound ?? null,
    })
  }
  return plan
}

function timeText(at) {
  return Number.isFinite(at) ? new Date(at).toLocaleString('zh-CN', { hour12: false }) : '时间读不出'
}

function roundText(round) {
  return Number.isSafeInteger(round) ? ` 第 ${round} 轮` : ''
}

/** 这条新鲜度账的指纹（同一份正文＋同一次检查只记一次；变了才再记）。 */
function freshnessFingerprintOf(candidate) {
  return `${candidate.auditedModifiedAt ?? ''}|${candidate.productModifiedAt ?? ''}`
}

/** 派单那一句人话（账本 hint 与回包共用同一句，⛔ 不各写一份说法）。 */
function dispatchedTextOf({ n, round, limit, reason, lastAt = null, lastRound = null }) {
  const why = reason === 'missing'
    ? '这一章还没有检查记录'
    : `这一章的正文在检查之后又改过（那份检查记录审的是旧稿；上次检查在 ${timeText(lastAt)}${roundText(lastRound)}）`
  return `🤖 机器自己重审：第 ${n} 章${why} ⇒ 已派章级审计本循环第 ${round} 轮（上限 ${limit}）。`
    + '这一条不需要谁点豁免：审计交回后机器账自动刷新，闸门读数跟着变绿。'
}

/**
 * 「不能重审」那句人话（**照 `chapter-audit-rounds.js` 的既有口径**：到上限不是通过、停在站 10 等人）。
 *
 * @param {{n: number, round: number, limit: number, reason: string}} input
 */
function holdTextOf({ n, round, limit, reason, lastAt = null, lastRound = null }) {
  return `⏹ 第 ${n} 章正文在检查之后又改过（上次检查在 ${timeText(lastAt)}${roundText(lastRound)}），`
    + `但章级审计本循环已用满 ${limit} 轮（这次要开的是本循环第 ${round} 轮）：`
    + `${reason}。这一章**不会自己变新鲜**——按既有口径停在站 10 等人处置：`
    + '要么把本书的 `auditRoundsMax` 调高之后重审，要么人工处置这一章；⛔ 不拿豁免或改 `passed` 代替重审。'
}

/**
 * 派一轮重审（走动作层同一个 `agent-assign`）。
 *
 * ⚠️ **只写这一格标记 + 调动作**：不拼 prompt、不加并发判据、不改轮次账（都归 `agent-assign`）。
 *
 * @returns {Promise<{ok: boolean, round: number, error?: string, concurrency?: boolean}>}
 */
async function requestAuditAssignment(ctx, projectId, sessionId, n, note) {
  let reply
  try {
    reply = await actChapters({
      ctx, action: 'agent-assign', sessionId, project: projectId,
      body: { dispatchKind: 'audit', chapter: n, note },
      // 机器自己发起的动作（账本那一笔 `by` 是 `machine`，⛔ 不冒充主笔派的）。
      machine: true,
    })
  } catch (error) {
    return { ok: false, error: String(error instanceof Error ? error.message : error) }
  }
  if (reply === undefined || reply === null) return { ok: false, error: '动作层没有回包' }
  if (reply.status !== 200) {
    const message = String(reply.json?.error ?? '')
    return { ok: false, error: message, concurrency: /并发上限/.test(message) }
  }
  return { ok: true }
}

async function dispatchOne(ctx, projectId, meta, n, trigger) {
  // 标记与 hint 上的轮次都取**本循环**的下一轮（commit d55e1fdc；这一生第几轮归快照文件名）。
  const round = auditCycleReading(projectId, n, meta).nextCycleRound
  const sessionId = typeof meta?.session === 'string' ? meta.session : ''
  if (sessionId === '') return { ok: false, round, error: '这本书没有记下会话 id' }
  // 先落标记再派：派成功之后状态机可能在结算之前再跑一趟，标记挡住重复派单。
  updateMeta(projectId, (state) => {
    const marks = marksOf(state)
    state[STALE_REAUDIT_META_KEY] = { ...marks, [String(n)]: { at: Date.now(), round, trigger: trigger.kind } }
  })
  const note = meta?.checkingState?.status === 'verifying' ? MACHINE_REVIEW_NOTE : MACHINE_NOTE
  const attempted = await requestAuditAssignment(ctx, projectId, sessionId, n, note)
  if (attempted.ok !== true) return { ...attempted, round }
  return { ok: true, round }
}

/**
 * 发现轮的一路派单：只走既有 `agent-assign(dispatchKind='audit')`，由动作层记 `discovery.rounds`
 * 与分配独立报告文件；不写 `staleReaudit` 标记（那一格是复核轮「谁让它变新鲜」的账）。
 */
async function dispatchDiscoveryOne(ctx, projectId, n) {
  const meta = readMeta(projectId)
  const sessionId = typeof meta?.session === 'string' ? meta.session : ''
  if (sessionId === '') return { ok: false, error: '这本书没有记下会话 id' }
  return requestAuditAssignment(ctx, projectId, sessionId, n, MACHINE_DISCOVERY_NOTE)
}

/**
 * 检查期发现双审的派发（与 `reauditStaleChapters` 同一个节拍）。
 * 每章当前稿要两个发现轮：同一章的两路在任一路结算前一起派出（槽不够就整章等下一趟），
 * 这样两路各自占一个普通章审计轮号、各写自己的报告文件。
 */
async function dispatchDiscoveryRounds(ctx, projectId, meta, trigger) {
  const summary = {
    dispatched: [], held: [], queued: [], skipped: [], refused: [], unreadable: [], candidates: [],
  }
  // 演示书由调用方的 `checkingPeriodIsActive` 排除（这里不再重复一条 demo 守卫）。
  if (meta === null || meta === undefined || meta.status === 'delivered') return summary
  if (meta.pause !== null && meta.pause !== undefined) return summary
  if (waived(projectId, 'audit-skip')) return summary
  const progress = checkingDiscoveryProgress(projectId, meta)
  try { auditRoundLimitOf(meta) } catch { return summary }
  const chapterNumbers = Object.keys(progress.chapters).map((key) => Number(key)).sort((a, b) => a - b)
  summary.candidates = chapterNumbers.filter((n) => {
    const info = progress.chapters[String(n)]
    return info !== undefined && info.valid.length + info.pending.length < 2
  })
  const inFlight = Object.values(progress.chapters)
    .reduce((total, info) => total + (Array.isArray(info?.pending) ? info.pending.length : 0), 0)
  let slots = Math.max(0, MAX_REAUDIT_IN_FLIGHT - inFlight)
  for (const n of summary.candidates) {
    const info = progress.chapters[String(n)]
    if (info === undefined || info.currentRevision === null) {
      summary.unreadable.push(n)
      continue
    }
    const need = Math.max(0, 2 - (info.valid.length + info.pending.length))
    if (need === 0) continue
    // 两路都要派时少一个槽都不起：两路必须在任一路结算前都派出。
    if (slots < need) {
      summary.queued.push(n)
      continue
    }
    const cycle = auditCycleReading(projectId, n, meta)
    const verdict = auditDispatchRoundVerdict({ round: cycle.nextCycleRound, limit: cycle.limit })
    if (verdict.refuse) {
      summary.held.push({ n, round: cycle.nextCycleRound, reason: verdict.reason, lastAt: null, lastRound: null })
      continue
    }
    for (let index = 0; index < need; index += 1) {
      const attempted = await dispatchDiscoveryOne(ctx, projectId, n, trigger)
      if (attempted.ok !== true) {
        summary.refused.push({ n, error: String(attempted.error ?? '派单被拒') })
        break
      }
      slots -= 1
      const rounds = readMeta(projectId)?.checkingState?.discovery?.rounds?.[String(n)]
      const round = Array.isArray(rounds) && Number.isSafeInteger(rounds[rounds.length - 1])
        ? rounds[rounds.length - 1]
        : null
      summary.dispatched.push({ n, round })
    }
  }
  return summary
}

/**
 * 把「正文改过、检查记录是旧稿」的章**由机器自己**重审一遍（所有调用点共用的唯一入口）。
 *
 * 幂等：同一章在飞时不重复派（标记 ＋ 有效期），已经新鲜的章不动，轮次用满的章只留一句人话，
 * 够不上「回归／新增阻断级」的章**不派**（`skipped`，⛔ 不静默也⛔ 不灌一句 hint）。
 *
 * @param {object} ctx 宿主上下文（`ctx.subagents`／`ctx.agents` 缺席 ⇒ 派不出去，只落一句人话）
 * @param {string} projectId 书夹 id
 * @param {{meta?: object|null, trigger?: {kind: string, reason?: string}}} [options]
 * @returns {Promise<{dispatched: {n: number, round: number}[], held: {n: number, round: number, reason: string}[],
 *   queued: number[], skipped: {n: number, reason: string}[], refused: {n: number, error: string}[],
 *   unreadable: number[], candidates: number[]}>}
 */
export async function reauditStaleChapters(ctx, projectId, { meta = null, trigger = { kind: 'unknown' } } = {}) {
  const summary = { dispatched: [], held: [], queued: [], skipped: [], refused: [], unreadable: [], candidates: [] }
  let current = meta ?? readMeta(projectId)
  // 检查期：先同步发现（到齐就冻结）；还在发现期时用同一个节拍派发现轮双审。
  try { syncCheckingState(projectId, { meta: current }) } catch { /* 检查期同步是内务 */ }
  current = readMeta(projectId) ?? current
  if (current?.checkingState && checkingPeriodIsActive(current) && current.checkingState.status === 'discovering') {
    return await dispatchDiscoveryRounds(ctx, projectId, current, trigger)
  }
  const plan = staleReauditPlan(projectId, current)
  summary.candidates = plan.candidates
  summary.unreadable = plan.unreadable
  summary.queued = [...plan.queued]
  summary.skipped = [...plan.skipped]
  const marks = marksOf(current)
  const now = Date.now()
  // 「检查记录变旧」本身留一条《过程记录》可读的账：哪章、上次检查在什么时候／哪一轮、
  // 当前正文还没被检查、要重审过才算检查通过。同一份正文＋同一次检查只记一次。
  const notices = isPlainObject(current?.[STALE_FRESHNESS_NOTICE_KEY]) ? { ...current[STALE_FRESHNESS_NOTICE_KEY] } : {}
  let noticeChanged = false
  for (const stale of plan.stale) {
    const key = String(stale.n)
    if (notices[key] === stale.fingerprint) continue
    notices[key] = stale.fingerprint
    noticeChanged = true
    appendEvent(projectId, 'textbook/hint', {
      // 检查记录变旧那一刻的人读账（补在《过程记录》里；⛔ 不是上屏句——界面不再印这些）。
      text: `🕘 第 ${stale.n} 章正文在检查之后又改过：上次检查在 ${timeText(stale.lastAt)}${roundText(stale.lastRound)}，`
        + '当前正文还没被检查；要重审过才算检查通过。',
      auditStale: { chapter: stale.n, lastCheckedAt: stale.lastAt, lastRound: stale.lastRound },
    })
  }
  if (noticeChanged) {
    updateMeta(projectId, (state) => {
      state[STALE_FRESHNESS_NOTICE_KEY] = notices
    })
  }
  if (plan.limit === null) return summary
  const limit = plan.limit
  // 发车节奏：减去「已经在飞」的那几路（本模块自己的标记）。
  const inFlight = Object.entries(marks)
    .filter(([, mark]) => mark?.blocked === undefined && now - markAtOf(mark) < IN_FLIGHT_TTL_MS)
  let slots = Math.max(0, MAX_REAUDIT_IN_FLIGHT - inFlight.length)
  // 「不能重审」那句人话：每一章每种理由只印一次（有效期见 `HOLD_HINT_TTL_MS`）。
  for (const hold of plan.held) {
    summary.held.push(hold)
    const mark = marks[String(hold.n)]
    const heldBefore = typeof mark?.blocked === 'string' ? mark.blocked : null
    if (heldBefore === hold.reason && now - markAtOf(mark) < HOLD_HINT_TTL_MS) continue
    updateMeta(projectId, (state) => {
      state[STALE_REAUDIT_META_KEY] = {
        ...marksOf(state),
        [String(hold.n)]: { at: now, round: hold.round, blocked: hold.reason, trigger: trigger.kind },
      }
    })
    appendEvent(projectId, 'textbook/hint', {
      text: holdTextOf({
        n: hold.n,
        round: hold.round,
        limit,
        reason: hold.reason,
        lastAt: hold.lastAt ?? null,
        lastRound: hold.lastRound ?? null,
      }),
      staleReaudit: { chapter: hold.n, round: hold.round, limit, held: true, reason: hold.reason },
    })
  }
  for (const candidate of plan.dispatchable) {
    if (slots <= 0) {
      summary.queued.push(candidate.n)
      continue
    }
    const attempted = await dispatchOne(ctx, projectId, current, candidate.n, trigger)
    if (attempted.ok !== true) {
      // 派不出去：把标记撤掉（否则「在飞」会把这一章永远挡在门外）。
      updateMeta(projectId, (state) => {
        const marksNow = { ...marksOf(state) }
        delete marksNow[String(candidate.n)]
        state[STALE_REAUDIT_META_KEY] = marksNow
      })
      summary.refused.push({ n: candidate.n, error: String(attempted.error ?? '派单被拒') })
      if (attempted.concurrency === true) {
        // 并发到顶：这一趟到此为止，剩下的排下次（结算那一跳会再 kick 一次）。
        summary.queued.push(...plan.dispatchable.filter((row) => row.n > candidate.n).map((row) => row.n))
        break
      }
      continue
    }
    slots -= 1
    summary.dispatched.push({ n: candidate.n, round: attempted.round })
    appendEvent(projectId, 'textbook/hint', {
      text: dispatchedTextOf({
        n: candidate.n,
        round: attempted.round,
        limit,
        reason: candidate.reason,
        lastAt: candidate.lastAt ?? null,
        lastRound: candidate.lastRound ?? null,
      }),
      staleReaudit: { chapter: candidate.n, round: attempted.round, limit, by: 'machine', trigger: trigger.kind },
    })
  }
  return summary
}
