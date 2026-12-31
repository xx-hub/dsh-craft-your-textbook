/**
 * AFK 的**停与恢复**（口径的权威出处＝`ADR-0049` 决策 5／6 与
 * `.scratch/afk/spec.md` 决定 5）。
 *
 * ## 五类「看起来该停」的条件，以及机器先自己走的那一步
 *
 * 2026-12-14 维护者口径：「**AFK 开着 ＝ 用户声明不介入。这一档必须
 * 能自己走到 `status:'delivered'`，中途不许出现『停下来等人点』的停点**；只有物理上不可能才允许停，
 * 而且停的时候必须把『人到底能做什么』说清。」⇒ 下表每一行都多了一层「机器先自己试，试不动才停」，
 * 次数与落账的唯一出处是 `afk-escape.js`。
 *
 * | # | 条件 | 机器先自己走的那一步 | 判据出处 |
 * | --- | --- | --- | --- |
 * | 1 | 某站驳回两次仍不过（含铺章同一章两次） | 隔一会儿再看一次（`STATION_RETRY`） | 本站驳回计数（`meta.afkRetries`）＋ `meta.afkEscapes` |
 * | 2 | 一份材料都没转成 | **物理不可能**（没有可用材料就没有可写的书）：保持停，文案说清「再传一份能转成功的材料」 | `meta.sources` 全 `failed` 且有源 |
 * | 3 | 交付闸门当场重跑红 | 机器把成品按各章正文重拼再交（`DELIVERY_REPAIR`）；修不动的交给主笔，**不停** | `final-approve` 非 200（`afk-takeover.js` 的 `takeFinalApprove`） |
 * | 4 | 卡死判定触发 | **有界催办**（`STALL_NUDGE`，每次窗口拉长），催满仍无进展才停 | {@link stallVerdict} |
 * | 5 | 章级审计到轮数上限仍未通过 | ⛔ 不自动调高（2026-12-29 撤掉自动加轮）：按既有打包停站路径停下交回人 | `chapter-audit-rounds.js` 的 `settleAuditRound()` |
 *
 * 另有三处同族（不住本文件，但共用同一张预算表）：站 7 选卡重派（`PATTERN_RESELECT`）、
 * 站 9 范例章定稿重拼（`GOLD_RETRY`）、站 5 预选体裁代选（`PRESET_RESELECT`）。
 * 它们都在 `afk-takeover.js` 各自的接管支里，预算仍读 `afk-escape.js`。
 *
 * ## 一个必须想清楚的边界：条件 4 不许拿 `deriveStallJudgment` 当「判停凭据」
 *
 * `deriveStallJudgment` 自陈「只说可见事实、不下诊断」（`src/ui/rules.js` 的注释），
 * 而且它住在 `src/ui/**`（服务端不许 import，`dev/ui-source-gates.mjs` 挡着）。
 * ⇒ 本模块**不搬它、不复制它**：
 *   · 「那本书多久没动静」这一格，引擎自己就说得出（账本最后一条事件的时刻）；
 *   · 「有没有人在跑」那一格，宿主服务在引擎里取（`ctx.get('subagents')`），取不到就**不判**
 *     （「不知道」不是「没人在跑」——与那条既有口径同向）。
 * 判据 ({@link stallVerdict}) 只有三档：`still`（有进展）／`nudge`（第一次像卡住 ⇒ **只催办**）／
 * `stop`（催过之后**仍**像卡住 ⇒ 停）。⛔ 「一次触发就停」这个形状在本模块里**构造不出来**。
 *
 * ## 「停」的三个动作（三件都要落，缺一件第二天回来的人就看不懂）
 *
 * 1. **落档位**——分两种（原型推出来的，ADR 没写死，见 `.scratch/afk/map.md` 的
 *    `Not yet specified`）：**有稿可拍**（条件 1）留在 `awaiting-*`；**无稿可拍**（条件 2／3）落回
 *    普通态（`status:'active'`，阶段不动——重跑才是下一步）。
 * 2. **关这本书的 AFK**——走 `afk.js` 的 `setAfk`（⛔ 这里不另写一份写 `meta.afk` 的代码）。
 * 3. **账上留一条**：停在第几站、为什么、驳回了几次、最后一次的理由原文。
 *
 * ## ⛔ 不自动重开
 *
 * 再开必须显式（`book-set-afk {on:true}`）；重开时那一站的驳回计数清零（{@link resetAfkRetries}）。
 */
import {
  afkStopHandoverBlock,
  appendEvent,
  countRunningSubagents,
  deliverWake,
  listProjects,
  noticeMessage,
  readEvents,
  readMeta,
  updateMeta,
  wakeMainAI,
} from './engine.js'
// 「暂停」与「停手」**同一份** kill 实现：它住在 `actions/collab-signals.js`（宿主契约闸门把
// `ctx.jobs.list`／`kill` 两个消费点钉在那份文件里），⛔ 不在这里复制第二份。方向是
// `afk-stop.js → actions/collab-signals.js`：对面只在**调用时**用本文件的 `pauseAfkOnUserVoice`
// （函数声明，不进模块初始化路径），所以这条环不会在加载期求值到未初始化的绑定。
import { stopRunningWorkflowJobs } from './actions/collab-signals.js'
// 催办、停手与末轮未动作再叫醒的正文唯一出处（纯函数、零 import）；形状契约量它。
import { afkStopNoticeText, afkNudgeText, injectionShapeProblems, noActionNoticeText, wakeFailureReasonText } from './notice-text.js'
// 材料三态的唯一读法（老书布尔只读归一）——⛔ 不在这里手写第二份判据。
import { convertedState } from '../domain-rules.js'
import { AFK_EVENT_SOURCE, AFK_NO_JUDGE_REASON, AFK_SKIP_REASON, afkEventField, afkLeaseActive, afkOn, setAfk } from './afk.js'
// 重开自动跑：机器自己续跑的预算也清零（与 `afkRetries` 同一档——那是「这一次自动跑里试了几次」）。
import {
  AFK_ESCAPE,
  afkEscapeBudgetOf,
  afkEscapeReading,
  afkEscapeStopReason,
  resetAfkEscapes,
  spendAfkEscape,
} from './afk-escape.js'

/** 同一站最多驳回几次仍不过就停（`ADR-0049` 决策 6 第 1 条那个数：两次）。 */
export const AFK_REJECT_LIMIT = 2

/** 卡死门槛（与 `src/ui/rules.js` 的 `STALL_THRESHOLD_MS` **同值**，但⛔ 不从 `src/ui/**` import）。 */
export const AFK_STALL_MS = 5 * 60 * 1000

/** 催办之后还要再等多久才算「仍无进展」——给主 AI 一个真正动起来的机会。 */
export const AFK_STALL_AFTER_NUDGE_MS = 5 * 60 * 1000

/** 停的档位（`awaiting` ＝有稿可拍；`idle` ＝无稿可拍）。 */
export const AFK_STOP_SHAPE = Object.freeze({ AWAIT: 'awaiting', IDLE: 'idle' })

/**
 * 记一次驳回（同站累加）。
 *
 * ⚠️ **计数只活在 `meta.afkRetries` 一处**：⛔ 不拿结论件的 `version` 当驳回次数——那一格是
 * 「这一站第几次拍板」（通过也 ＋1，见 `decision-record.js`），两者不是一回事。
 *
 * @param {string} projectId
 * @param {number} station
 * @param {string} [reason] 最后一次的理由原文（进停的那条账）
 * @returns {number} 累计到第几次
 */
export function recordAfkReject(projectId, station, reason = '') {
  let count = 0
  updateMeta(projectId, (state) => {
    const retries = state.afkRetries ?? {}
    const next = Number(retries[String(station)]?.count ?? 0) + 1
    count = next
    retries[String(station)] = { count: next, lastReason: String(reason ?? ''), at: Date.now() }
    state.afkRetries = retries
  })
  return count
}

/** 这一站累计驳回了几次。 */
export function afkRetryCount(meta, station) {
  const row = (meta?.afkRetries ?? {})[String(station)]
  const count = Number(row?.count)
  return Number.isSafeInteger(count) && count > 0 ? count : 0
}

/**
 * 重开时**清零**：那一站的驳回计数从零算（`ADR-0049` 决策 6 末句）。
 * ⚠️ 只清被重开时点名的那些站；不点名就全清（「这本书重新开始自动跑」的语义）。
 *
 * @param {string} projectId
 * @param {number[]} [stations]
 */
export function resetAfkRetries(projectId, stations = []) {
  updateMeta(projectId, (state) => {
    if (!Array.isArray(state.afkRetries)) { delete state.afkRetries; return }
    if (stations.length === 0) { delete state.afkRetries; return }
    for (const station of stations) delete state.afkRetries[String(station)]
    if (Object.keys(state.afkRetries).length === 0) delete state.afkRetries
  })
}

/**
 * 条件 2：**一份材料都没转成**。
 *
 * ⚠️ 「有源」是前提：零源的书连上传都没发生，那不是「材料全废」而是「还没传」
 * （`runPhase1` 对零源的做法是 `waiting`，不是 `error`）。
 *
 * @param {object} meta
 * @returns {boolean}
 */
export function allSourcesFailed(meta) {
  const sources = meta?.sources ?? []
  if (!Array.isArray(sources) || sources.length === 0) return false
  // 三值枚举的读法一律经 `domain-rules.convertedState` 那个唯一入口（老书布尔只读归一）。
  return sources.every((source) => convertedState(source) === 'failed')
}

/**
 * 条件 4 的**判据本体**（三档，⛔ 一次触发就停这个形状在这里造不出来）。
 *
 * @param {object} input
 * @param {number|null} input.idleMs 账本多久没动静（`null` ＝ 一个读数都没有 ⇒ **不判**）
 * @param {boolean} input.somethingRunning 这一侧有人/有子助手在跑吗（取不到就传 `true` —— 不许翻案）
 * @param {number|null} input.lastNudgedAt 上一轮催办的时刻（`null` ＝ 还没催过）
 * @param {number} [input.now]
 * @returns {'still'|'nudge'|'stop'}
 */
export function stallVerdict({
  idleMs,
  somethingRunning,
  lastNudgedAt,
  nudgeCount = 0,
  nudgeBudget = afkEscapeBudgetOf(AFK_ESCAPE.STALL_NUDGE),
  now = Date.now(),
}) {
  if (!Number.isFinite(idleMs) || idleMs === null) return 'still'
  if (idleMs < AFK_STALL_MS) return 'still'
  if (somethingRunning === true) return 'still'
  const done = Number.isSafeInteger(nudgeCount) && nudgeCount > 0 ? nudgeCount : 0
  const cap = Number.isSafeInteger(nudgeBudget) && nudgeBudget > 0 ? nudgeBudget : 0
  const nudgedAt = Number.isFinite(lastNudgedAt) && lastNudgedAt > 0 ? lastNudgedAt : null
  if (nudgedAt === null) return cap > 0 ? 'nudge' : 'stop'
  // 窗口**逐次拉长**：第一次催完再等 5 分钟，第二次催完再等 10 分钟……
  // 理由：一本书越到后面「一条事件都没有」越可能是一次长活在飞（全书合稿／五路分查），
  // 每次都按 5 分钟判停会把「慢」读成「死」。
  const windowMs = AFK_STALL_AFTER_NUDGE_MS * Math.max(1, done)
  if (now - nudgedAt < windowMs) return 'still'
  return done < cap ? 'nudge' : 'stop'
}

/** 账本最后一条事件的时刻（读不出来 ⇒ `null`，**不判**）。 */
function lastEventAt(projectId) {
  try {
    const events = readEvents(projectId)
    const last = events[events.length - 1]
    const at = Number(last?.time)
    return Number.isFinite(at) && at > 0 ? at : null
  } catch {
    return null
  }
}

/**
 * 子助手的活性取数（**唯一一处**）——`ctx.get('subagents')` 的 `countRunning`／`runningCount`。
 *
 * 两格分开报，是为了让两个消费者各取所需而**不改**各自的判据：
 *   · {@link afkStallVerdict} 要的是「服务在不在」：服务缺席／调用抛错时**维持原判**（`true`），
 *     服务在但答不出数时维持原判（`false`）——这与改造前逐格同值。
 *   · 站 8 的「审计还没落盘」要的是「有没有人在跑」：取不到一律**不判**为在跑（`running !== true`）。
 *
 * @param {object} ctx
 * @param {string} [sessionId]
 * @returns {{service: boolean, running: boolean|null}} `service` ＝ 宿主服务在不在（调用抛错按缺席算）；
 *   `running` ＝ 明确有人跑 / 明确没人跑 / `null` 取不到
 */
export function subagentActivity(ctx, sessionId) {
  try {
    const subagents = typeof ctx?.get === 'function' ? ctx.get('subagents') : ctx?.subagents
    if (subagents === undefined || subagents === null) return { service: false, running: null }
    const count = typeof subagents.countRunning === 'function'
      ? subagents.countRunning(sessionId)
      : (typeof subagents.runningCount === 'function' ? subagents.runningCount(sessionId) : null)
    return {
      service: true,
      // 与改造前逐字同义：数字 ⇒ `> 0`；非数字 ⇒ 「服务在、但答不出有谁在跑」。
      running: typeof count === 'number' ? count > 0 : null,
    }
  } catch {
    return { service: false, running: null }
  }
}

/**
 * 条件 4 的**取数**：把「多久没动静」「有没有人在跑」「催过没有」三件凑齐，交给
 * {@link stallVerdict}。⛔ 本函数不改任何状态。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {object} meta
 * @param {() => number} [now]
 * @returns {'still'|'nudge'|'stop'}
 */
export function afkStallVerdict(ctx, projectId, meta, now = () => Date.now()) {
  const at = lastEventAt(projectId)
  const clock = now()
  // 2026-12-12 会话收口那一轮：租约还活着 ⇒ 转换在飞，这一格**不催也不停**（账本没事件不等于卡住）。
  if (afkLeaseActive(meta, clock)) return 'still'
  // 「有没有人在跑」：宿主有 `subagents` 服务就问一句；**服务缺席／抛错 ⇒ true（维持原判据）**。
  // 主笔自己 `status === 'running'` 也算在跑（LLM 在飞不写租约，读这一格）。
  const activity = subagentActivity(ctx, meta?.session)
  const mainAgentStatus = typeof ctx?.get === 'function' ? ctx.get('agents')?.get?.(meta?.session)?.status : undefined
  const somethingRunning = mainAgentStatus === 'running' || (activity.service === true ? activity.running === true : true)
  return stallVerdict({
    idleMs: at === null ? null : Math.max(0, clock - at),
    somethingRunning,
    lastNudgedAt: meta?.afkNudgedAt ?? null,
    // 催过几次只读预算账（`afk-escape.js`）：它是「这一次自动跑里机器催了几次」的唯一来源。
    nudgeCount: afkEscapeReading(meta, AFK_ESCAPE.STALL_NUDGE).used,
    now: clock,
  })
}

/**
 * 催办一次（条件 4 的中间那一步）。⛔ 不 cancel、不改账本状态（照既有 `nudge` 的口径）。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {object} meta
 * @returns {boolean} 催出去了没有（没活的主 AI ⇒ `false`，那一格**不算催过**）
 */
export function nudgeOnce(ctx, projectId, meta, now = () => Date.now()) {
  // 租约还活着 ⇒ 转换在飞，**不催**（`guardAfk` 会把它当 'ok'，账上不写 nudgedAt）。
  if (afkLeaseActive(meta, now())) return false
  // 催办**有界**（次数读 `afk-escape.js` 的唯一预算表）——
  // 预算用尽还继续催，就成了「无限自转」，而那正是本票要根治的形状。
  if (afkEscapeReading(meta, AFK_ESCAPE.STALL_NUDGE).remaining <= 0) return false
  const agent = typeof ctx?.get === 'function' ? ctx.get('agents')?.get?.(meta?.session) : ctx?.agents?.get?.(meta?.session)
  // 投递口是 `deliverWake`（`steer` 优先，旧宿主回退 `followup`）——两个能力有一个能投就算「有活的主 AI」。
  const canWake = typeof agent?.steer === 'function' || typeof agent?.followup === 'function'
  if (agent === undefined || agent === null || canWake === false) return false
  try {
    // 催办也只发「一行 · 一个指针」，不再把「再等一轮就停」写进正文。
    const text = afkNudgeText(AFK_STALL_MS / 60000, meta?.name)
    // 第 4 条：发出前量一次；非空只 warn、仍然发（叫醒堵死的代价比一条超长消息大）。
    const shapeProblems = injectionShapeProblems(text)
    if (shapeProblems.length > 0) {
      ctx.logger.warn(`textbook: 催办消息形状不合契约（${shapeProblems.join('；')}；项目 ${projectId}）`)
    }
    // ⚠️ 交给宿主的必须是**消息对象**，⛔ 不是裸字符串：宿主写日志时不校验形状，读日志时
    // （`dsh-session-format-v3-to-v4` 的 `mapEventMessages`）才按「`agent/inbox/spliced` 只收
    // 消息对象」抛 `SessionFormatError` ⇒ 整份会话打不开（2026-12-08 事故）。造法与另外两条
    // 叫醒（`wakeMainAI`／`resume`）同一处 `noticeMessage`；正文仍只从 `afkNudgeText()` 取。
    const message = noticeMessage({
      idPrefix: 'tb-nudge',
      text,
      summary: '工作台：自动跑看起来卡住了（机器催办）',
      projectId,
      bookName: meta?.name ?? null,
    })
    // 去重吞掉时**不算催过**：账上不写 `afkNudgedAt`，也不落「机器催了 AI 一次」那条 hint
    // （否则屏上与账本会说一件没发生的事）。
    if (deliverWake(agent, message) === false) return false
    updateMeta(projectId, (state) => { state.afkNudgedAt = now() })
    // 催了几次、还剩几次：走同一份预算账（`afk-escape.js`），⛔ 不在本文件另记一个计数。
    spendAfkEscape(projectId, AFK_ESCAPE.STALL_NUDGE, {
      what: '催 AI 一次（这本书看起来卡住了）',
      detail: `已经 ${Math.round(AFK_STALL_MS / 60000)} 分钟没有新动静`,
    })
    return true
  } catch {
    return false
  }
}

/**
 * 主 AI 的「拿到派单 → 结束本轮」观察面（2026-12-25 试跑现场）。
 *
 * 病：AFK 开着时，工作台把一站交办以 `tb-task` 提示 `steer` 进主 AI 正在跑的回合；
 * 主 AI 没动手（一个工具调用都没有）就结束了本轮。派单已经进过对话流，没有任何调度
 * 在等这一站，于是书停住直到外层看门狗判 stalled。这里补的是**同一次派单的再叫醒**：
 * 主 AI 结束本轮时，若上一轮拿到派单之后没有调用过任何工具，就按既有 `wakeMainAI`
 * 把同一站再叫一次。⛔ 不 `handoff`、不重派小助手、不碰审计轮次上限与 AFK 停因。
 *
 * 判据只活在进程里（`noActionWatch`）：主会话 → 一张还没被「动手」的派单。
 *   · `user/message` 的 id 以 `tb-task-` 开头 ⇒ 记下这一张派单（`messageSeq`／当站／`wakeToken`）；
 *   · `tool/call` 且 `seq > messageSeq` ⇒ 这张派单已经被主 AI 动过手，本轮结束不叫醒；
 *   · `turn/end` 且 `reason.kind === 'completed'` 且没动过手 ⇒ 排一次再叫醒
 *     （必须在 `queueMicrotask` 里做：宿主明写「session append 不能在发布中重入」，
 *     观察者跑在 `entry.appending === true` 期间，当场 `steer` 会撞那条闸）。
 *
 * ⚠️ 叫醒**有界**：次数走 `afk-escape.js` 的 `NO_ACTION_WAKE` 预算（每次 AFK 开启内有限），
 * 花完就只留原样等外层看门狗；⛔ 不在这里再叫一次、也不新造一个停因。
 * ⚠️ 整段 try/catch：它是挂了 `session/event` 的观察者，失败不许拖垮宿主的 append，
 * 也不许拖垮同一批事件里的其它书。
 *
 * @param {object} ctx
 * @param {{id?: string}|null|undefined} session 主会话（工作台的 `meta.session`）
 * @param {{type?: string, seq?: number, data?: object}} event 宿主 durable 事件
 * @returns {boolean} 是否命中本观察面
 */
export function observeAfkNoActionTurnEnd(ctx, session, event) {
  try {
    const sessionId = typeof session?.id === 'string' ? session.id : ''
    if (sessionId === '') return false
    const type = event?.type
    if (type === 'user/message') return armNoActionWatch(sessionId, event)
    if (type === 'tool/call') return noteNoActionToolCall(sessionId, event)
    if (type === 'turn/end') return scheduleNoActionWake(ctx, sessionId, event)
    return false
  } catch {
    return false
  }
}

/** 派单提示的 id 前缀（`wakeMainAI` 的默认 `tb-task` 与重启续跑共用）。 */
const TASK_WAKE_MESSAGE_PREFIX = 'tb-task-'
/** 再叫醒自己的前缀：⛔ 不能以 `tb-task-` 开头，否则观察面会把它当成新派单重记。 */
const NO_ACTION_WAKE_MESSAGE_PREFIX = 'tb-afk-wake'

/** 主会话 → 一张还没过「动手」这一步的派单。只在进程内活（重启后由启动恢复链接手）。 */
const noActionWatch = new Map()

function wakeTokenOf(meta) {
  return Number.isSafeInteger(meta?.wakeToken) ? meta.wakeToken : 0
}

function noActionWakeApplies(meta) {
  if (meta === null || meta === undefined) return false
  if (afkOn(meta) === false) return false
  if (meta.demo === true) return false
  if (meta.pause !== null && meta.pause !== undefined) return false
  return true
}

function armNoActionWatch(sessionId, event) {
  const data = event?.data ?? {}
  const messageId = typeof data.id === 'string' ? data.id : ''
  if (messageId.startsWith(TASK_WAKE_MESSAGE_PREFIX) === false) return false
  const seq = Number(event?.seq)
  if (Number.isSafeInteger(seq) === false) return false
  let projectId = typeof data.projectId === 'string' ? data.projectId : ''
  if (projectId === '') {
    try {
      projectId = listProjects(sessionId).find((row) => row?.pendingStage !== null && row?.pendingStage !== undefined)?.id ?? ''
    } catch { projectId = '' }
  }
  if (projectId === '') return false
  let meta
  try { meta = readMeta(projectId) } catch { return false }
  if (meta === null || meta.session !== sessionId) return false
  if (noActionWakeApplies(meta) === false) return false
  const stage = typeof meta.pendingStage === 'string' && meta.pendingStage !== '' ? meta.pendingStage : null
  if (stage === null) return false
  noActionWatch.set(sessionId, {
    projectId,
    messageId,
    messageSeq: seq,
    token: wakeTokenOf(meta),
    stage,
    actedSeq: null,
    wakeScheduled: false,
  })
  return true
}

function noteNoActionToolCall(sessionId, event) {
  const entry = noActionWatch.get(sessionId)
  if (entry === undefined) return false
  const seq = Number(event?.seq)
  if (Number.isSafeInteger(seq) === false || seq <= entry.messageSeq) return false
  if (entry.actedSeq !== null) return false
  entry.actedSeq = seq
  return true
}

function scheduleNoActionWake(ctx, sessionId, event) {
  const entry = noActionWatch.get(sessionId)
  if (entry === undefined) return false
  if (event?.data?.reason?.kind !== 'completed') {
    noActionWatch.delete(sessionId)
    return false
  }
  if (entry.actedSeq !== null) {
    noActionWatch.delete(sessionId)
    return false
  }
  if (entry.wakeScheduled === true) return true
  entry.wakeScheduled = true
  // 宿主在 `entry.appending === true` 期间调观察者；当场 steer 会撞「append 不能重入」那条闸。
  // 转成微任务，等这一次 append 发布完再投——空闲时它会起一个新回合，在跑时落到下一个步边界。
  queueMicrotask(() => {
    entry.wakeScheduled = false
    try {
      driveNoActionWake(ctx, sessionId, entry)
    } catch (error) {
      try {
        ctx?.logger?.warn?.(`textbook: 主 AI 末轮未动作再叫醒失败: ${String(error instanceof Error ? error.message : error)}`)
      } catch { /* 日志出口坏了也不外泄 */ }
    }
  })
  return true
}

function driveNoActionWake(ctx, sessionId, entry) {
  // 微任务之间状态可能已经变了（新派单、主 AI 已经动手、AFK 被关）：每次现读、现判。
  if (noActionWatch.get(sessionId) !== entry) return false
  let meta
  try { meta = readMeta(entry.projectId) } catch { return false }
  if (meta === null || meta.session !== sessionId || noActionWakeApplies(meta) === false) {
    noActionWatch.delete(sessionId)
    return false
  }
  if (meta.pendingStage !== entry.stage || wakeTokenOf(meta) !== entry.token) {
    noActionWatch.delete(sessionId)
    return false
  }
  if (entry.actedSeq !== null) {
    noActionWatch.delete(sessionId)
    return false
  }
  const budget = afkEscapeReading(meta, AFK_ESCAPE.NO_ACTION_WAKE)
  if (budget.remaining <= 0) {
    noActionWatch.delete(sessionId)
    return false
  }
  const wake = wakeMainAI(ctx, entry.projectId, {
    text: noActionNoticeText(meta.name),
    summary: '工作台：上一轮结束了却没动手，再叫一次',
    idPrefix: NO_ACTION_WAKE_MESSAGE_PREFIX,
  })
  if (wake.woke !== true) return false
  const spent = spendAfkEscape(entry.projectId, AFK_ESCAPE.NO_ACTION_WAKE, {
    scope: '',
    what: '主 AI 结束了本轮却没动手，再叫醒它一次',
    detail: `还没执行刚交办的派单（这一站：${entry.stage}；上一轮结束时没有工具调用）`,
  })
  if (spent.allowed !== true || spent.remaining <= 0) noActionWatch.delete(sessionId)
  return true
}

/**
 * **停**（三个动作一次落齐）。这是本版**唯一**的「停」实现：`afk-takeover.js` 的交付闸门红那一支
 * 也调它（⛔ 不各写一份）。
 *
 * @param {string} projectId
 * @param {object} input
 * @param {number|null} input.station 停在第几站
 * @param {string} input.reason 为什么停（人话，进账与 `offReason`）
 * @param {'awaiting'|'idle'} [input.shape] 落哪一档（缺省 `idle`：无稿可拍）
 * @param {number} [input.rejects] 驳回了几次（缺省读 `meta.afkRetries`）
 * @param {string} [input.lastRejectReason] 最后一次驳回的理由原文
 * @param {string} [input.nextStep] 「人到底能做什么」那一句（
 *   材料全废那一档不能再说「再打开一次即可」——那只会在下一轮被同一条拦住。省略用通用那一句）
 * @param {number[]} [input.chapters] 这次停站涉及的全部章号（封顶打包停那一档用；**清单本身**
 *   由调用方拼好递进来——本处只落账，⛔ 不另拼一份清单，见 `chapter-audit-rounds.js` 的
 *   `auditCapStopText()`）
 */
export function stopAfk(projectId, {
  station = null,
  reason,
  shape = AFK_STOP_SHAPE.IDLE,
  rejects = undefined,
  lastRejectReason = '',
  nextStep = '',
  chapters = [],
}) {
  const meta = readMeta(projectId)
  if (meta === null) return null
  // ⚠️ `Number(null) === 0`：不先把 `null`／`undefined` 分出来，「不按站停」会印成「第 0 站」
  // （端到端读数实撞：材料全废那条账写成「停下来了（第 0 站）」）。
  const stationNo = station === null || station === undefined
    ? null
    : (Number.isSafeInteger(Number(station)) ? Number(station) : null)
  const count = Number.isSafeInteger(Number(rejects)) ? Number(rejects) : (stationNo === null ? 0 : afkRetryCount(meta, stationNo))
  const sentence = String(reason ?? '').trim().replace(/[。．！!？?]+$/u, '')
  // ① 落档位：`awaiting-*` 那一档**不动**（有稿可拍，人直接对着它拍板）；
  //    `idle` 那一档落回普通态（`active`＋阶段不动）——重跑才是下一步。
  // ⚠️ 但 **`error` 不许被这里盖掉**：「材料全废」那一格，`runPhase1` 自己已经把书置成 `error`
  // 并写明了 `lastErrorHuman`（那是「出错了」的正确档，也是既有错误卡读的那一格）。停 AFK
  // 只关自动跑，⛔ 不把机器判定的错误态伪装成「正常态」——否则屏上会变成「一切正常、轮到你了」。
  // ⚠️ 判据 3 与 4 那两格都撞过这一处（`error` 被改成 `active`／`awaiting-*` 被改成 `active`）。
  const keepStatus = meta.status === 'error' || meta.status === 'needs-config' || meta.status === 'delivered'
  if (shape === AFK_STOP_SHAPE.IDLE && !keepStatus) {
    updateMeta(projectId, (state) => {
      state.status = 'active'
      state.pendingStage = null
      state.pendingGate = null
    })
  }
  // ② 关 AFK（走那一轮那个唯一写点）＋ ③ 账上留一条（四件齐：站、为什么、几次、最后那句原文）。
  const closed = setAfk(projectId, { on: false, reason: `afk-stop:${sentence}` })
  const where = stationNo === null ? '当前这一步' : `第 ${stationNo} 站`
  appendEvent(projectId, 'textbook/hint', {
    text: `⏹ 自动跑停下来了（${where}）：${sentence}。`
      + (count > 0 ? `停之前共驳回 ${count} 次${lastRejectReason === '' ? '' : `，最后一次的理由是「${lastRejectReason}」`}。` : '')
      + '这本书的自动跑已关闭，之后的确认点恢复由你拍板；已经代拍过的不追溯。'
      // 「人到底能做什么」那一句：默认是「再打开一次」；材料全废那一档由调用方换成
      // 「再传一份能转成功的材料」（那句「再打开一次即可」在那里是假话）。
      + (String(nextStep ?? '').trim() === ''
        ? '要接着自动跑，在界面上再打开一次即可（那一站的驳回计数从零算）。'
        : String(nextStep).trim().replace(/[。．！!？?]+$/u, '') + '。'),
    afkStop: {
      station: stationNo,
      reason: sentence,
      rejects: count,
      shape,
      // 只有调用方递了清单才写（其它停点没有「章」这一轴，别凭空长一个空数组冒充清单）。
      ...(Array.isArray(chapters) && chapters.length > 0 ? { chapters: [...chapters] } : {}),
    },
    // 读数只认这一格（commit 6afd024e）；⛔ 不靠匹配上面那句中文。
    ...afkEventField(closed, AFK_EVENT_SOURCE.STOP),
  })
  return readMeta(projectId)?.afk ?? null
}

/**
 * 判「这一刻该不该停」，该停就停（不该停时**一个字都不动**）。
 *
 * 五条条件在这里**汇总**（⛔ 不散在五处）：
 *   1. 驳回两次仍不过：由调用方在**驳回那一刻**调（{@link recordAfkReject} 之后问
 *      `afkRetryCount >= AFK_REJECT_LIMIT`）。⚠️ 本函数只管 2／4 两条「自己会发生的」。
 *   2. 一份材料都没转成；
 *   4. 卡死判定（先催办一次，催完仍无进展才停）；
 *   5. 章级审计到轮数上限：由审计结算那一跳（`chapter-audit-rounds.js` 的 `settleAuditRound()`）
 *      判出来后调 {@link stopAfk}——与条件 1 同形，由**事件发生处**判，不在本函数轮询；
 *      AFK 开着也一样停下交回人（⛔ 不自动调高 `auditRoundsMax`，2026-12-29 撤掉自动加轮）。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {object} meta
 * @param {() => number} [now]
 * @returns {'ok'|'nudged'|'stopped'}
 */
export function guardAfk(ctx, projectId, meta, now = () => Date.now()) {
  if (!afkOn(meta)) return 'ok'
  if (allSourcesFailed(meta)) {
    // ⚠️ 材料全废时**书自己的状态机已经在跑**（`runPhase1` 会把书置成 `error`）。停 AFK 这一下
    // ⛔ 不 `kick`——那一趟 runLoop 还在，再来一趟是第二条状态机（`kick` 不幂等）。
    // ── 这一档是**物理不可能**，保持停；但文案必须说清「人到底能做什么」──
    // 改造前那句「在界面上再打开一次即可」在这里是假话（重开会在下一轮被同一条拦住），
    // 所以换成「再传一份能转成功的材料」。⛔ 不许把它改成自动重试——那只会把真问题藏起来。
    stopAfk(projectId, {
      station: null,
      reason: '一份材料都没转成——没有可用的材料，自动跑不再往下走',
      shape: AFK_STOP_SHAPE.IDLE,
      nextStep: '要接着自动跑：再上传一份**能转成功**的材料（看它转成「已就绪」），然后重新打勾开启自动跑；'
        + '只重开、不加新材料会被同一条拦住',
    })
    updateMeta(projectId, (state) => { state.afkGuardedAt = now() })
    return 'stopped'
  }
  const stall = afkStallVerdict(ctx, projectId, meta, now)
  if (stall === 'nudge') {
    return nudgeOnce(ctx, projectId, meta, now) ? 'nudged' : 'ok'
  }
  if (stall === 'stop') {
    // 停的文案要说清「机器催过几次」。次数只读预算账（唯一出处）。
    const nudges = afkEscapeReading(meta, AFK_ESCAPE.STALL_NUDGE).used
    stopAfk(projectId, {
      station: null,
      reason: afkEscapeStopReason({
        kind: AFK_ESCAPE.STALL_NUDGE,
        used: nudges,
        why: '这一站催过之后仍然没有进展',
      }),
      shape: AFK_STOP_SHAPE.AWAIT,
    })
    return 'stopped'
  }
  return 'ok'
}

/** AFK 的代拍落账用的两个 `skipReason`（重导出，供判据与别的模块取**同一份**取值）。 */
export { AFK_SKIP_REASON, AFK_NO_JUDGE_REASON }

/** 重开时清零（`book-set-afk {on:true}` 那一支调它）。 */
export function onAfkReopened(projectId) {
  resetAfkRetries(projectId)
  resetAfkEscapes(projectId)
  updateMeta(projectId, (state) => { delete state.afkNudgedAt; delete state.afkGuardedAt })
}

/**
 * 重开之后**要不要把那本书重新推起来**（`book-set-afk` 那个动作问它）。
 *
 * ⚠️ 两格说「不要」：
 *   · AFK 仍停在 `error`／`needs-config`（材料全废、待配置）：重开会在下一轮被**同一条**守卫
 *     再停一次，`kick` 那一趟只会空转一遍（判据 3 的「再开也是当场停」正是这一格）；
 *   · 已经交付（终态）。
 * ⛔ 不在本函数里 `kick`（调不调由动作层决定；`kick` 不幂等）。
 *
 * @param {object|null} meta
 * @returns {boolean}
 */
export function afkReopenDrives(meta) {
  if (!afkOn(meta)) return false
  if (meta?.status === 'error' || meta?.status === 'needs-config' || meta?.status === 'delivered') return false
  return true
}

/** 给判据与调用方一个「此刻这本书的 AFK 账」的只读视图（⛔ 不改任何状态）。 */
export function afkBookView(meta, station = null) {
  return {
    on: afkOn(meta),
    retries: Object.fromEntries(Object.entries(meta?.afkRetries ?? {}).map(([key, row]) => [key, Number(row?.count ?? 0)])),
    nudgedAt: Number.isFinite(Number(meta?.afkNudgedAt)) ? Number(meta.afkNudgedAt) : null,
    station: Number.isSafeInteger(Number(station)) ? Number(station) : null,
  }
}

/**
 * **写意见 ⇒ 自动暂停**（那一轮决定 6；三条意见通路共用这一处，⛔ 三处各写一遍）。
 *
 * 理由（ADR-0049 决策 10）：人开口就说明他想接手。⛔ 不做「不暂停、意见照常入账」——
 * 那会让他以为意见被采纳，其实自动跑已经跑过去了。
 *
 * ⚠️ 只在**此刻开着**时暂停：已经停过的书再写一条意见，不该再造第二个 `offAt`
 * （否则「关过几次」在账上数不清）。
 *
 * ⚠️ **只接「用户自己的话」**：AI 把提问卡上的选择代记进账（`intervene` 带
 * `source:'ask_user_question'`）**不调本函数**；明确批准/委托（`intent:'approve'`）也不调
 * ——那不是人开口反对，调了会打断他刚委托的那一轮。判别在调用点（`collab-signals.js` 的
 * intervene 分支），本函数仍是「被调了就暂停」——⛔ 别在这里再猜一次来源。
 *
 * ## 2026-12-11 Amendment 的停手语义（同一条 Amendment 的补记）
 *
 * 「停」不再只是关一个开关：人开口反对之后，这本书要**真的停干净**，而主笔只在醒着时才动得了手。
 * 所以这一处按固定次序落五步（**次序是契约的一部分**）：
 *
 *   1. **先数**（`engine.countRunningSubagents`）——`listDescendants` 里活性位是 `running`
 *      的那些；数不出来记 `null`，⛔ **不折成 0**（「不知道」与「一个都没在跑」是两件事）；
 *   2. **再 kill** 这本书 owner 名下在跑的编排脚本（`stopRunningWorkflowJobs`，与暂停**同一份**
 *      实现）——编排脚本成员在 `listDescendants` 眼里与小助手同形，kill 会连带 abort 它们；
 *      次序反了，账上那个数就变成「kill 之后还剩几个」；
 *   3. **再关 AFK**（`setAfk` 那一处唯一写点）；
 *   4. **再叫醒主笔**（`wakeMainAI`）并投一条指令：按 `resources/references/audit-and-testing.md`
 *      §十二 收回**会写产物**的小助手、只读的让它跑完、处置完报告收了谁；消息里带 §十二 正文与
 *      那一刻的在跑数。叫不醒照实记「没叫醒」，⛔ 不假装成功；
 *   5. **最后落账**（既有 `textbook/hint`，`data.afkStop` 记 `{source, runningSubagents,
 *      fragmentsKept: true}`；⛔ 不新开事件类型）。
 *
 * **Q7=A：只有「用户开口」走这条**。材料全失败、两次没过、交付重算红、没进展这些停因走
 * `stopAfk`／`guardAfk`，它们**不叫醒、不收回**。
 *
 * **Q8=A：不删任何分片、不清目录、不回滚**。半成品留着，「被收回，需重做」只落在账本／hint／
 * 叫醒消息里，⛔ 不写第二个文件标记。
 *
 * **没有宿主能力或没有会话时按「做不到」处置**：仍然关 AFK、仍然落账，但数是 `null`、
 * 叫醒记「没有可叫醒的主笔」，⛔ 不许因此整件事跳过。
 *
 * @param {string} projectId
 * @param {object} deps
 * @param {string} [deps.source] 哪条通路（`intervene`／`style-note`／`review`，进 `offReason` 便于复盘）
 * @param {object|null} [deps.ctx] 宿主能力（数小助手／kill 编排脚本／叫醒主笔都要它）。由调用点递进来：
 *   本模块不 import 宿主，也不反向 import 动作层以外的东西。
 * @param {string|null} [deps.sessionId] 本书会话 id（＝job 的 owner）。缺省读 `meta.session`。
 * @returns {Promise<boolean>} 真的暂停了没有
 */
export async function pauseAfkOnUserVoice(projectId, { source = 'user-voice', ctx = null, sessionId = null } = {}) {
  const meta = readMeta(projectId)
  if (!afkOn(meta)) return false
  const session = typeof sessionId === 'string' && sessionId !== '' ? sessionId : meta?.session
  // 「宿主能力齐不齐」与「有没有会话」是两件事：没有会话就不能拿 `null` 去 `jobs.list(null)`
  // （那会看见 unowned job，越过 owner fence）⇒ 一律按「做不到」处置，数记 `null`。
  const hostReady = ctx !== null && ctx !== undefined && typeof ctx === 'object'
    && typeof session === 'string' && session !== ''
  // ① 先数：这一刻「有几个小助手在跑」是账本与叫醒消息都要用的事实（数不出来 ⇒ null）。
  const runningSubagents = hostReady ? await countRunningSubagents(ctx, session) : null
  // ② 再 kill 本书 owner 名下在跑的编排脚本（与暂停同一份实现，⛔ 不复制第二份）。
  if (hostReady) stopRunningWorkflowJobs(ctx, session, '用户在造书工作台留言，自动跑停手')
  // ③ 关 AFK（走那一轮那个唯一写点）。
  const closed = setAfk(projectId, { on: false, reason: `user-voice:${source}` })
  // ④ 叫醒主笔并投指令：指针行（`afkStopNoticeText`）＋ 交接块（在跑数 ＋ §十二 正文）。
  // 叫不醒也照旧落账：账本要说实话，⛔ 不假装「已经让主笔去收了」。
  let wake = { woke: false, reason: 'no-host' }
  if (hostReady) {
    try {
      const text = `${afkStopNoticeText(meta?.name)}\n\n${afkStopHandoverBlock(runningSubagents)}`
      // 形状契约在这里也量一次（`wakeMainAI` 自己会 warn，判据的红归测试）。
      const shapeProblems = injectionShapeProblems(text)
      if (shapeProblems.length > 0) {
        ctx?.logger?.warn?.(`textbook: 停手叫醒消息形状不合契约（${shapeProblems.join('；')}；项目 ${projectId}）`)
      }
      wake = wakeMainAI(ctx, projectId, {
        text,
        summary: '工作台：不再替你拍板了，先按 §十二 处置在跑的 AI',
        idPrefix: 'tb-afk-stop',
      })
    } catch (e) {
      ctx?.logger?.warn?.(`textbook: 停手时叫醒主笔失败: ${String(e instanceof Error ? e.message : e)}`)
      wake = { woke: false, reason: 'deliver-failed' }
    }
  }
  // ⑤ 账本：不新开事件类型（`EVENT_TYPES` 面不动），仍是 `textbook/hint`。三档说实话：
  // 已叫醒／没叫醒／没有可叫醒的主笔（`wakeMainAI` 的失败原因里那四条都属第三档）。
  const runningPhrase = typeof runningSubagents === 'number'
    ? `停手那一刻有 ${runningSubagents} 路 AI 在忙`
    : '停手那一刻在跑的 AI 没数出来（不知道几个，不是 0）'
  const noMainAgent = wake.reason === 'no-meta' || wake.reason === 'demo'
    || wake.reason === 'no-session' || wake.reason === 'no-agent'
  const recallPhrase = !hostReady
    ? '这台工作台没拿到宿主能力，没有可叫醒的主笔——收回 AI 仍归主笔'
    : (wake.woke === true
      ? '已经叫醒主笔，让它按 §十二 收回会写产物的（只读的让它跑完）'
      : (noMainAgent
        ? `没有可叫醒的主笔（${wakeFailureReasonText(wake.reason)}），收回 AI 仍归主笔`
        : `没能叫醒主笔（${wakeFailureReasonText(wake.reason)}），收回 AI 仍归主笔`))
  appendEvent(projectId, 'textbook/hint', {
    text: `⏸ 你开口之后这里不再替你拍板：之后的确认点交回给你，这条意见已经记下，不会丢。`
      + `${runningPhrase}，${recallPhrase}；`
      + '写了一半的分片一件没删，留在 工作区/分片/ 并按「被收回，需重做」记——接着写还是重写，由主笔判断。',
    afkPausedBy: source,
    // Q8=A 的机器读数：分片一件都没删、目录没清、没回滚。
    afkStop: { source, runningSubagents, fragmentsKept: true },
    ...afkEventField(closed, AFK_EVENT_SOURCE.USER_VOICE),
  })
  return true
}
