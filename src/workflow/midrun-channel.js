/**
 * 写章途中中断通道（engine 拥有的 durable channel）。
 *
 * ## 它管什么
 *
 * - 持久状态住书 meta 的 `meta.midrun` 命名空间：`signals`（durable signal）、`dispatches`
 *   （章／分片→写作小助手的派发映射）与 `batches`（每个收件人的投递批次）。旧书没有这个键按
 *   空状态处理；写只在真正落信号／派单／投递时发生，⛔ 不批量回填。
 * - PEP 幂等键由来源 id 派生并作为 signal id：review 是 `mr-review:<reviewId>`，风格线新增是
 *   `mr-style-note:<styleNoteId>`，收回是独立 kind `style-note-revoke` 与键
 *   `mr-style-note-revoke:<styleNoteId>`；同一来源重复经过 PEP 只留一条 signal、一条创建账。
 * - 路由：review 按章取该章每个分片**最新**的写作小助手（`writing`／`gold-writing`，排除已替换／
 *   失败的旧记录）；style-note／收回是书级广播，取此刻运行中（`state === 'assigned'`）的写作
 *   小助手——审计、已替换／失败／已结算的小助手零收件；两者都＋主笔（`meta.session`）。
 *   一个写作小助手都没有时只记主笔，并记 `awaitingWriter: true` 留待以后按映射补投。
 * - 投递：沿 `ctx.subagents.sendMessage(parentAgent, childId, [{type:'text', text}], {signal})`
 *   投到写作小助手的 mailbox（宿主 next-step 边界）；引导正文 forward-looking、带批次 id 与
 *   `MIDRUN_ACK:<batchId>` 指示；同一收件人的未投 signal 合成一个批次（正文逐条列出），批次 id
 *   由收件人＋该批 signal id 排序稳定派生。批次按可配的条数／字符上限切分，超出留 pending 不丢
 *   不截断；收件人已有在途未 ack 批次时新 signal 进下一批排队，ack 后再投（不并发发送）。
 * - safepoint 确认：`observeMidrunSessionEvent` 按子会话 durable 事件认领
 *   `user/message`（message id 命中 `sendMessage` 返回值 ⇒ `claimedAt`）与
 *   `assistant/message` 的 `MIDRUN_ACK:<batchId>`（⇒ `ackedAt`）。
 * - 重投：超时未 ack 按可配退避重投同一批次（同 batchId／signal id；正文声明已处理过同一批次
 *   时只重发 ack 行、不重复修改）；尝试次数达上限标记 `unconfirmed` 并把事实留给主笔 inbox。
 *   失败（无宿主方法／抛错／父 agent 不可用）如实记 `lastError` 并保留 pending。
 * - 主笔 inbox：走既有 `announceToSession` 安全通道（运行中 `agent.inject`／空闲落会话），
 *   每次只陈述事实、不含内部编号、不要求主笔再调 `send_message`。
 * - 生命周期账：复用既有 `textbook/hint`（`machine:'midrun'` 静默 ＋ 结构化 `midrun` 字段，
 *   人话文本不写内部编号），⛔ 不新增事件类型／动作。
 * - 补偿重拼：小助手 ack 一个批次后，对该批涉及的章（review 的章号；风格线 batch 取 ack 小助手
 *   在派发映射里负责的章）调既有机器重拼（`chapter-auto-assemble.js` 的批量重拼入口，复用同一
 *   拼章判据，只重拼分片比正文新的章）。不删除／回滚分片或正文、不调用 deep-modify／deep-undo、
 *   不截账本；暂停中的书保留 `batch.compensation.state = 'pending'`，等恢复后由推进／清扫补做；
 *   演示书标 `skipped` 不碰盘；补偿状态与时间记在批次上，重拼的既有 `chapter-assemble` hint 照旧
 *   落账。重复 ack／重复清扫在终态后不再重拼（幂等）。
 * - 验收读数：`computeMidrunReadings(meta, ledgerEvents)` 是纯函数（由 `scripts/midrun-readings.mjs`
 *   读盘后调用），输出每条 signal／batch 的创建／受理／进入步骤／ack 时间与延迟、delivery latency
 *   （创建→claimed）、ack latency（创建→ack）、ack 率、重投次数、每来源 signal／ack 数、
 *   队列／背压状态与 only-once 判定；零信号旧书输出零值。
 *
 * ⛔ 不覆盖直接手改 `工作区/style-line.md` 绕过写点的风格线变动。
 * ⛔ `engine.js` 不反向 import 本模块（避免环）；它只被动作族与装配层使用。
 */
import { createHash } from 'node:crypto'
import { assembleStaleChaptersAndRecord } from './chapter-auto-assemble.js'
import { effectiveWaitOf } from './deadline.js'
import {
  appendEvent,
  announceToSession,
  ensureSessionAgent,
  readMeta,
  readRegistry,
  updateMeta,
  PROJECT_ID_RE,
} from './engine.js'

/** 写作小助手的两档派单（只有这两档进派发映射；审计及其它档位不进）。 */
export const WRITER_DISPATCH_KINDS = Object.freeze(new Set(['writing', 'gold-writing']))

/**
 * 章级派发记录收的档位：写两档 ＋ 检查两档。
 *
 * ⚠️ 与 `WRITER_DISPATCH_KINDS` 分工：写作两档另进收件人解析（`chapterWritersOf`／
 * `runningWritersOf` 只认那两档），审计两档**只进派发记录**、不进收件人。两档检查由
 * `agent-assign` 成功拿到 childId 后落，结算／失败／替换更新状态；界面只用它判「这一章
 * 有没有活跃的检查／写作派发」，⛔ 不拿 `running` 驻留位或自报阶段冒充。
 */
export const CHAPTER_DISPATCH_KINDS = Object.freeze(new Set(['writing', 'gold-writing', 'audit', 'gold-audit']))

/** 这一档是写作档（写／改正文）还是检查档（读正文出检查记录）；其它档位返回 null。 */
export function chapterDispatchKindOf(kind) {
  if (!CHAPTER_DISPATCH_KINDS.has(kind)) return null
  return WRITER_DISPATCH_KINDS.has(kind) ? 'writing' : 'auditing'
}

/** `textbook/hint` 上区分本通道的机器标记（`announceText` 按它静默）。 */
export const MIDRUN_HINT_MARKER = 'midrun'

/** 生产默认（`workflow.apply` 的 config 可逐项注入，见 `bindMidrunConfig`）。 */
const MIDRUN_DEFAULTS = Object.freeze({
  sweepIntervalMs: 30000,
  retryBackoffMs: 120000,
  maxAttempts: 3,
  sendTimeoutMs: 30000,
  maxBatchSignals: 8,
  maxBatchChars: 4000,
})

const configByCtx = new WeakMap()

function normalizeDelay(value, fallback) {
  if (Array.isArray(value) && value.length > 0) {
    return value.map((ms) => (Number.isFinite(ms) && ms >= 0 ? ms : 0))
  }
  if (Number.isFinite(value) && value >= 0) return value
  return fallback
}

function normalizeMidrunConfig(config = {}) {
  const raw = config !== null && typeof config === 'object' ? config : {}
  const nested = raw.midrun !== null && typeof raw.midrun === 'object' ? raw.midrun : null
  const pick = (key, alt) => {
    if (nested !== null && nested[key] !== undefined) return nested[key]
    if (nested !== null && alt !== undefined && nested[alt] !== undefined) return nested[alt]
    if (raw[key] !== undefined) return raw[key]
    if (alt !== undefined && raw[alt] !== undefined) return raw[alt]
    return undefined
  }
  const sweep = Number(pick('midrunSweepIntervalMs', 'sweepIntervalMs'))
  const maxAttempts = Number(pick('midrunMaxAttempts', 'maxAttempts'))
  const sendTimeout = Number(pick('midrunSendTimeoutMs', 'sendTimeoutMs'))
  const maxBatchSignals = Number(pick('midrunMaxBatchSignals', 'maxBatchSignals'))
  const maxBatchChars = Number(pick('midrunMaxBatchChars', 'maxBatchChars'))
  return {
    sweepIntervalMs: Number.isFinite(sweep) && sweep > 0 ? sweep : MIDRUN_DEFAULTS.sweepIntervalMs,
    retryBackoffMs: normalizeDelay(pick('midrunRetryBackoffMs', 'retryBackoffMs'), MIDRUN_DEFAULTS.retryBackoffMs),
    maxAttempts: Number.isFinite(maxAttempts) && maxAttempts >= 1 ? Math.floor(maxAttempts) : MIDRUN_DEFAULTS.maxAttempts,
    sendTimeoutMs: Number.isFinite(sendTimeout) && sendTimeout > 0 ? sendTimeout : MIDRUN_DEFAULTS.sendTimeoutMs,
    maxBatchSignals: Number.isFinite(maxBatchSignals) && maxBatchSignals >= 1
      ? Math.floor(maxBatchSignals)
      : MIDRUN_DEFAULTS.maxBatchSignals,
    maxBatchChars: Number.isFinite(maxBatchChars) && maxBatchChars >= 1
      ? Math.floor(maxBatchChars)
      : MIDRUN_DEFAULTS.maxBatchChars,
  }
}

/**
 * 装配期把 `workflow.apply` 的配置绑到这份 ctx 上（只在 apply 绑一次；测试可直调注入小值）。
 * @param {object} ctx
 * @param {object} [config]
 * @returns {{sweepIntervalMs: number, retryBackoffMs: number|number[], maxAttempts: number, sendTimeoutMs: number}}
 */
export function bindMidrunConfig(ctx, config = {}) {
  const normalized = normalizeMidrunConfig(config)
  if (ctx !== null && typeof ctx === 'object') configByCtx.set(ctx, normalized)
  return normalized
}

function configFor(ctx) {
  if (ctx !== null && typeof ctx === 'object' && configByCtx.has(ctx)) return configByCtx.get(ctx)
  return normalizeMidrunConfig({})
}

function retryDelayOf(config, attempts) {
  const backoff = config.retryBackoffMs
  const n = Number.isFinite(attempts) && attempts >= 1 ? attempts : 1
  const configured = Array.isArray(backoff)
    ? backoff[Math.min(n - 1, backoff.length - 1)]
    : (Number.isFinite(backoff) ? backoff : MIDRUN_DEFAULTS.retryBackoffMs)
  // 设了 `TEXTBOOK_DEADLINE_AT` 就把退避也 cap 到剩余预算（未设行为不变）。
  return effectiveWaitOf(configured).ms
}

/** 幂等键：由 reviewId 稳定派生，并直接当 signal id。 */
export function reviewSignalId(reviewId) {
  return `mr-review:${String(reviewId)}`
}

/** 风格线相关 signal 的 kind：新增与收回是两条独立来源。 */
export const STYLE_NOTE_SIGNAL_KIND = 'style-note'
export const STYLE_NOTE_REVOKE_SIGNAL_KIND = 'style-note-revoke'

/** 风格线新增 signal 幂等键：由 styleNote id 稳定派生。 */
export function styleNoteSignalId(styleNoteId) {
  return `mr-style-note:${String(styleNoteId)}`
}

/** 风格线收回 signal 幂等键：与新增用不同前缀。 */
export function styleNoteRevokeSignalId(styleNoteId) {
  return `mr-style-note-revoke:${String(styleNoteId)}`
}

function isStyleSignalKind(kind) {
  return kind === STYLE_NOTE_SIGNAL_KIND || kind === STYLE_NOTE_REVOKE_SIGNAL_KIND
}

/**
 * 批次 id：由批次内 signal id 排序后稳定派生（同一收件人 + 同一组 signal ⇒ 同一 id）。
 * 带上收件人是为了多分片各自一批时 id 不撞（重投沿用同一批，id 不变）。
 */
function deriveBatchId(childId, signalIds) {
  const digest = createHash('sha1')
    .update(`${childId}\n${signalIds.slice().sort().join('\n')}`)
    .digest('hex')
    .slice(0, 12)
  return `mr-batch:${digest}`
}

/**
 * 读侧归一：旧书缺 `meta.midrun`（或形状坏）⇒ 空状态；⛔ 不改传入的 meta、⛔ 不写盘。
 * @param {object|null|undefined} meta
 * @returns {{signals: object[], dispatches: object[], batches: object[]}}
 */
export function midrunStateOf(meta) {
  const raw = meta !== null && typeof meta === 'object' ? meta.midrun : null
  const signals = raw !== null && typeof raw === 'object' && Array.isArray(raw.signals) ? raw.signals : []
  const dispatches = raw !== null && typeof raw === 'object' && Array.isArray(raw.dispatches) ? raw.dispatches : []
  const batches = raw !== null && typeof raw === 'object' && Array.isArray(raw.batches) ? raw.batches : []
  return { signals, dispatches, batches }
}

/** 写侧归一：只有真要写时才把命名空间建起来。 */
function writableStateOf(state) {
  if (state.midrun === null || typeof state.midrun !== 'object' || Array.isArray(state.midrun)) state.midrun = {}
  if (!Array.isArray(state.midrun.signals)) state.midrun.signals = []
  if (!Array.isArray(state.midrun.dispatches)) state.midrun.dispatches = []
  if (!Array.isArray(state.midrun.batches)) state.midrun.batches = []
  return state.midrun
}

/**
 * 某章每个分片最新的写作小助手（已替换／失败的旧记录不算收件人）。
 * 多个分片各取最新一条，按分片号升序返回；同一分片按数组顺序取最后一条（重派时旧记录也已标
 * `replaced`，这里是双保险）。
 */
export function chapterWritersOf(meta, chapter) {
  const { dispatches } = midrunStateOf(meta)
  const byShard = new Map()
  for (const record of dispatches) {
    if (record === null || typeof record !== 'object') continue
    if (!WRITER_DISPATCH_KINDS.has(record.kind)) continue
    if (record.chapter !== chapter) continue
    if (record.state === 'replaced' || record.state === 'failed') continue
    if (typeof record.childId !== 'string' || record.childId === '') continue
    byShard.set(record.shard ?? null, record)
  }
  const shardOrder = (shard) => (Number.isSafeInteger(shard) ? shard : Number.MAX_SAFE_INTEGER)
  return [...byShard.values()]
    .sort((a, b) => shardOrder(a.shard ?? null) - shardOrder(b.shard ?? null))
    .map((record) => ({
      childId: record.childId,
      kind: record.kind,
      shard: record.shard ?? null,
      label: typeof record.label === 'string' ? record.label : '',
    }))
}

/**
 * 当前仍在运行中的写作小助手（派发映射里 `state === 'assigned'` 的 `writing`／`gold-writing`）。
 * 风格线是书级广播：只投给此刻在跑的写作小助手——已替换／失败／已结算的旧记录不收，
 * 审计与其它档位从不进派发映射、天然不在收件人里。同一 childId 只算一次。
 */
export function runningWritersOf(meta) {
  const { dispatches } = midrunStateOf(meta)
  const seen = new Set()
  const writers = []
  for (const record of dispatches) {
    if (record === null || typeof record !== 'object') continue
    if (!WRITER_DISPATCH_KINDS.has(record.kind)) continue
    if (record.state !== 'assigned') continue
    if (typeof record.childId !== 'string' || record.childId === '') continue
    if (seen.has(record.childId)) continue
    seen.add(record.childId)
    writers.push({
      childId: record.childId,
      kind: record.kind,
      shard: record.shard ?? null,
      label: typeof record.label === 'string' ? record.label : '',
    })
  }
  return writers
}

/** 某章已解析的收件人：该章最新写作小助手（多分片则各分片各一位）＋ 主笔。 */
export function recipientsForChapter(meta, chapter) {
  const main = typeof meta?.session === 'string' && meta.session !== '' ? meta.session : null
  return { writers: chapterWritersOf(meta, chapter), main }
}

/** 书级风格线变化的收件人：此刻运行中的写作小助手＋主笔。 */
function recipientsForStyle(meta) {
  const main = typeof meta?.session === 'string' && meta.session !== '' ? meta.session : null
  return { writers: runningWritersOf(meta), main }
}

/**
 * 当前收件人：review 按章取最新写作小助手；style-note／收回按当前派发映射取运行中的写作
 * 小助手（等接手的小助手出现后可补投）；其它 kind 先按 signal 里已解析的 writers。
 */
function targetWritersOf(meta, signal) {
  if (signal.kind === 'review' && Number.isSafeInteger(signal.chapter) && signal.chapter >= 1) {
    return chapterWritersOf(meta, signal.chapter)
  }
  if (isStyleSignalKind(signal.kind)) return runningWritersOf(meta)
  const writers = signal.recipients?.writers
  return Array.isArray(writers)
    ? writers.filter((writer) => writer !== null && typeof writer === 'object'
      && typeof writer.childId === 'string' && writer.childId !== '')
    : []
}

/** 人话文本（用户可见；⛔ 不写 childId／reviewId／signal id 等内部编号）。 */
export function midrunCreatedHintText(signal) {
  const hasWriter = Array.isArray(signal.recipients?.writers) && signal.recipients.writers.length > 0
  if (signal.kind === STYLE_NOTE_SIGNAL_KIND) {
    return hasWriter
      ? '已记下你对全书风格的新要求，会交给正在写的 AI 照新要求调整后续写法（已写正文不回滚）；主笔也会收到通知。'
      : '已记下你对全书风格的新要求；此刻没有 AI 在写，先记着，等接手的 AI 出现再补上；主笔也会收到通知。'
  }
  if (signal.kind === STYLE_NOTE_REVOKE_SIGNAL_KIND) {
    return hasWriter
      ? '已记下你要收回的一条风格要求，会交给正在写的 AI：从现在起不再按这条写，已写部分不用回滚，后续按补偿规则局部调整；主笔也会收到通知。'
      : '已记下你要收回的一条风格要求；此刻没有 AI 在写，先记着，等接手的 AI 出现再补上；主笔也会收到通知。'
  }
  const chapter = signal.chapter
  return hasWriter
    ? `已记下你对第 ${chapter} 章的意见，会交给正在写这一章的 AI 照新要求做局部修订（已写正文不回滚）；主笔也会收到通知。`
    : `已记下你对第 ${chapter} 章的意见；这一章此刻没有 AI 在写，先记着，等接手的 AI 出现再补上；主笔也会收到通知。`
}

/** 本通道唯一的 `textbook/hint` 落账口（所有生命周期共用，锚点只认这一处）。 */
function appendMidrunHint(project, midrun, text) {
  appendEvent(project, 'textbook/hint', {
    machine: MIDRUN_HINT_MARKER,
    midrun,
    text,
  })
}

function listSignals(signals) {
  return Array.isArray(signals)
    ? signals.filter((signal) => signal !== null && typeof signal === 'object')
    : []
}

function signalLooksOf(signals) {
  const list = listSignals(signals)
  const hasStyle = list.some((signal) => isStyleSignalKind(signal.kind))
  const hasChapter = list.some((signal) => Number.isSafeInteger(signal.chapter) && signal.chapter >= 1)
  const hasRevoke = list.some((signal) => signal.kind === STYLE_NOTE_REVOKE_SIGNAL_KIND)
  return { hasStyle, hasChapter, hasRevoke, styleOnly: hasStyle && !hasChapter }
}

/** 人话里的地点/范围：章节号列表与「全书风格」按实际批内条目拼出（⛔ 不含内部 id）。 */
function midrunWhereOf(signals) {
  const list = listSignals(signals)
  const { hasStyle } = signalLooksOf(list)
  const nums = [...new Set(list
    .map((signal) => signal.chapter)
    .filter((chapter) => Number.isSafeInteger(chapter) && chapter >= 1))]
  const parts = []
  if (nums.length === 1) parts.push(`第 ${nums[0]} 章`)
  else if (nums.length > 1) parts.push(`第 ${nums.join('、')} 章`)
  if (hasStyle) parts.push('全书风格')
  return parts.length > 0 ? parts.join('和') : '这本书'
}

function midrunPendingNoticeText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  const gap = styleOnly ? '此刻' : '这一章此刻'
  return `${where}有 ${signals.length} 条${styleOnly ? '新要求' : '新意见'}先记着；${gap}没有 AI 在写，等接手的 AI 出现会自动转达；你不用再转达。`
}

function midrunSentNoticeText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  if (styleOnly) {
    return `${where}的 ${signals.length} 条新要求已经直接交给正在写的 AI 照新要求调整后续写法（已写正文不回滚）；你不用再转达。`
  }
  return `${where}的 ${signals.length} 条新意见已经直接交给正在写这一章的 AI 照新要求做局部修订（已写正文不回滚）；你不用再转达。`
}

function midrunUnconfirmedNoticeText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  const noun = styleOnly ? '新要求' : '新意见'
  const thing = styleOnly ? '要求' : '意见'
  return `${where}的 ${signals.length} 条${noun}，AI 迟迟没有确认收到，账上已记为未确认；交工时请照常交代这条${thing}的去向。`
}

function midrunSentHintText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  return styleOnly
    ? `${where}的风格变化已交给正在写的 AI（会在它的下一个步骤边界看到）。`
    : `${where}的意见已交给正在写这一章的 AI（会在它的下一个步骤边界看到）。`
}

function midrunRedeliveredHintText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  return `${where}的${styleOnly ? '风格变化' : '意见'}过了约定时间还没确认，已按同一批次再交给 AI 一次。`
}

function midrunFailedHintText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  return `${where}的${styleOnly ? '风格变化' : '意见'}暂时没能交给 AI，先留着稍后再试；主笔也会收到情况。`
}

function midrunUnconfirmedHintText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  return `${where}的${styleOnly ? '风格变化' : '意见'}多次投递后 AI 仍未确认收到，已记为未确认并留给主笔在交工时交代。`
}

function midrunClaimedHintText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  return `${where}的 AI 已经在它的步骤边界领取了${styleOnly ? '新的风格要求' : '新的意见'}。`
}

function midrunAckedHintText(signals) {
  const where = midrunWhereOf(signals)
  const { styleOnly } = signalLooksOf(signals)
  return styleOnly
    ? `${where}的 AI 已经确认按新要求调整后续写法。`
    : `${where}的 AI 已经确认按新要求做局部修订。`
}

const TERMINAL_SIGNAL_STATES = new Set(['acked', 'unconfirmed', 'failed', 'superseded'])
const ACTIVE_BATCH_STATES = new Set(['pending', 'sent'])

function isTerminalSignal(signal) {
  return TERMINAL_SIGNAL_STATES.has(signal.state)
}

function messageIdOf(result) {
  if (typeof result === 'string' && result !== '') return result
  if (result !== null && typeof result === 'object' && typeof result.messageId === 'string' && result.messageId !== '') {
    return result.messageId
  }
  if (result !== null && typeof result === 'object' && typeof result.id === 'string' && result.id !== '') {
    return result.id
  }
  return null
}

/** 一个批次受理过的所有消息 id（`messageIds[]` 是重投前的历史，`messageId` 是最新一条的兼容字段）。 */
function batchMessageIdsOf(batch) {
  const ids = []
  if (Array.isArray(batch?.messageIds)) {
    for (const id of batch.messageIds) {
      if (typeof id === 'string' && id !== '' && !ids.includes(id)) ids.push(id)
    }
  }
  if (typeof batch?.messageId === 'string' && batch.messageId !== '' && !ids.includes(batch.messageId)) {
    ids.push(batch.messageId)
  }
  return ids
}

function errorTextOf(error) {
  return error instanceof Error ? error.message : String(error)
}

function midrunGuidanceText(batch, signals, { retry }) {
  const lines = []
  lines.push('从现在起，请按下面新的用户意见做局部修订；已写部分不回滚，也不要重写整章或回退已写步骤，只对已经写好的分片做局部修订，改完由机器重拼回章正文。')
  lines.push(`本批引导（批次 ${batch.id}）：`)
  for (const signal of signals) {
    const where = Number.isSafeInteger(signal.chapter) && signal.chapter >= 1 ? `第 ${signal.chapter} 章` : '全书'
    const body = String(signal.text ?? '').trim() || '（无正文）'
    if (signal.kind === STYLE_NOTE_REVOKE_SIGNAL_KIND) {
      lines.push(`- [工作台引导 ${signal.id}] ${where}风格线（收回）：从现在起不再按这条写，已写部分不用回滚，后续按补偿规则局部调整：${body}`)
    } else if (signal.kind === STYLE_NOTE_SIGNAL_KIND) {
      lines.push(`- [工作台引导 ${signal.id}] ${where}风格线：${body}`)
    } else {
      lines.push(`- [工作台引导 ${signal.id}] ${where}：${body}`)
    }
  }
  if (retry) {
    lines.push(`同一批次（${batch.id}）此前已经发过：如果你已经处理过这一批，不要重复修改，只需在回复末尾输出一行完成标记即可。`)
  }
  lines.push(`处理完成后请在回复末尾单独输出一行：MIDRUN_ACK:${batch.id}`)
  return lines.join('\n')
}

function assistantMessageText(data) {
  const msg = data?.message ?? data
  if (typeof msg?.content === 'string') return msg.content
  if (Array.isArray(msg?.content)) {
    return msg.content
      .map((block) => (typeof block === 'string' ? block : (typeof block?.text === 'string' ? block.text : '')))
      .join('\n')
  }
  if (typeof data?.text === 'string') return data.text
  if (typeof msg?.text === 'string') return msg.text
  return ''
}

/**
 * review 写点的 PEP：为一条意见生成 durable signal（带幂等键），并按需记一条创建账。
 */
export function recordReviewSignal(project, input = {}) {
  const reviewId = typeof input.reviewId === 'string' ? input.reviewId : ''
  if (reviewId === '') return null
  const chapter = Number(input.chapter)
  if (!Number.isSafeInteger(chapter) || chapter < 1) return null
  const text = typeof input.text === 'string' ? input.text : ''
  const meta = readMeta(project)
  if (meta === null || meta.demo || meta.phase !== 5) return null
  const id = reviewSignalId(reviewId)
  const existing = midrunStateOf(meta).signals.find((signal) => signal !== null && typeof signal === 'object' && signal.id === id)
  if (existing !== undefined) return existing
  const recipients = recipientsForChapter(meta, chapter)
  if (recipients.writers.length === 0 && recipients.main === null) return null
  let created = null
  updateMeta(project, (state) => {
    if (state.demo || state.phase !== 5) return
    const midrun = writableStateOf(state)
    if (midrun.signals.some((signal) => signal !== null && typeof signal === 'object' && signal.id === id)) return
    const fresh = recipientsForChapter(state, chapter)
    if (fresh.writers.length === 0 && fresh.main === null) return
    const signal = {
      id,
      kind: 'review',
      sourceId: reviewId,
      chapter,
      text,
      createdAt: Date.now(),
      recipients: fresh,
      awaitingWriter: fresh.writers.length === 0,
      state: 'pending',
    }
    midrun.signals.push(signal)
    created = signal
  })
  if (created === null) {
    return midrunStateOf(readMeta(project)).signals.find((signal) => signal !== null && typeof signal === 'object' && signal.id === id) ?? null
  }
  appendMidrunHint(project, {
    event: 'created',
    signalId: created.id,
    kind: created.kind,
    sourceId: created.sourceId,
    chapter: created.chapter,
    state: created.state,
    awaitingWriter: created.awaitingWriter,
    recipients: created.recipients,
  }, midrunCreatedHintText(created))
  return created
}

/**
 * style-note／收回写点的 PEP：为一条风格线变化生成 durable signal（带幂等键）。
 * - 新增风格线：kind `style-note`，键 `mr-style-note:<styleNoteId>`；
 * - 收回风格线：独立 kind `style-note-revoke`，独立键 `mr-style-note-revoke:<styleNoteId>`；
 * - 收件人＝此刻运行中的写作小助手（assigned 的 writing／gold-writing）＋主笔；不投审计、
 *   已替换、失败、已结算的小助手；没有在跑写作小助手时只记主笔并标 awaitingWriter。
 * 同一来源重复经过只回已有 signal、不重记创建账。
 */
export function recordStyleNoteSignal(project, input = {}) {
  const kind = input.kind === STYLE_NOTE_REVOKE_SIGNAL_KIND ? STYLE_NOTE_REVOKE_SIGNAL_KIND : STYLE_NOTE_SIGNAL_KIND
  const styleNoteId = typeof input.styleNoteId === 'string' ? input.styleNoteId : ''
  if (styleNoteId === '') return null
  const text = typeof input.text === 'string' ? input.text : ''
  const meta = readMeta(project)
  if (meta === null || meta.demo || meta.phase !== 5) return null
  const id = kind === STYLE_NOTE_REVOKE_SIGNAL_KIND
    ? styleNoteRevokeSignalId(styleNoteId)
    : styleNoteSignalId(styleNoteId)
  const existing = midrunStateOf(meta).signals.find((signal) => signal !== null && typeof signal === 'object' && signal.id === id)
  if (existing !== undefined) return existing
  const recipients = recipientsForStyle(meta)
  if (recipients.writers.length === 0 && recipients.main === null) return null
  let created = null
  updateMeta(project, (state) => {
    if (state.demo || state.phase !== 5) return
    const midrun = writableStateOf(state)
    if (midrun.signals.some((signal) => signal !== null && typeof signal === 'object' && signal.id === id)) return
    const fresh = recipientsForStyle(state)
    if (fresh.writers.length === 0 && fresh.main === null) return
    const signal = {
      id,
      kind,
      sourceId: styleNoteId,
      chapter: null,
      text,
      createdAt: Date.now(),
      recipients: fresh,
      awaitingWriter: fresh.writers.length === 0,
      state: 'pending',
    }
    midrun.signals.push(signal)
    created = signal
  })
  if (created === null) {
    return midrunStateOf(readMeta(project)).signals.find((signal) => signal !== null && typeof signal === 'object' && signal.id === id) ?? null
  }
  appendMidrunHint(project, {
    event: 'created',
    signalId: created.id,
    kind: created.kind,
    sourceId: created.sourceId,
    chapter: null,
    state: created.state,
    awaitingWriter: created.awaitingWriter,
    recipients: created.recipients,
  }, midrunCreatedHintText(created))
  return created
}

/**
 * `agent-assign` 成功拿到 `started.childId` 之后写派发映射。
 * 只收 `writing`／`gold-writing`；同章同片重派时把旧记录标成 `replaced`。
 */
export function recordWriterDispatch(project, input = {}) {
  const childId = typeof input.childId === 'string' ? input.childId : ''
  const kind = typeof input.kind === 'string' ? input.kind : ''
  const chapter = Number(input.chapter)
  if (childId === '' || !WRITER_DISPATCH_KINDS.has(kind)) return null
  if (!Number.isSafeInteger(chapter) || chapter < 1) return null
  const shard = Number.isSafeInteger(input.shard) ? input.shard : null
  let recorded = null
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    for (const old of midrun.dispatches) {
      if (old === null || typeof old !== 'object') continue
      if (old.chapter !== chapter || (old.shard ?? null) !== shard) continue
      if (old.state !== 'replaced') old.state = 'replaced'
    }
    recorded = {
      childId,
      kind,
      chapter,
      shard,
      label: typeof input.label === 'string' ? input.label : '',
      state: 'assigned',
      assignedAt: Date.now(),
    }
    midrun.dispatches.push(recorded)
  })
  return recorded
}

/**
 * `started.result` 结算／失败时更新对应派发记录（只动还在 `assigned` 的那条）。
 */
export function recordWriterDispatchOutcome(project, childId, outcome) {
  if (typeof childId !== 'string' || childId === '') return null
  if (outcome !== 'settled' && outcome !== 'failed') return null
  const meta = readMeta(project)
  if (meta === null || meta.midrun === null || typeof meta.midrun !== 'object' || Array.isArray(meta.midrun)) return null
  const existing = midrunStateOf(meta).dispatches.find((record) => record !== null && typeof record === 'object' && record.childId === childId)
  if (existing === undefined) return null
  if (existing.state !== 'assigned') return existing
  let updated = null
  updateMeta(project, (state) => {
    const record = midrunStateOf(state).dispatches.find((entry) => entry !== null && typeof entry === 'object' && entry.childId === childId)
    if (record === undefined) return
    if (record.state === 'assigned') record.state = outcome
    updated = record
  })
  return updated
}

/**
 * `agent-assign` 成功拿到 `childId` 之后为**所有章级档位**落一条派发记录
 * （写两档 ＋ 检查两档）：`{ childId, chapter, kind, state, assignedAt }`。
 *
 * 写两档仍走上面 `recordWriterDispatch` 的同一条记录形状（同章同片重派把旧记录标 `replaced`）；
 * 检查两档按「同章同检查档」替换。只作机器字段：⛔ 不上屏、⛔ 不进用户可见文案。
 */
export function recordChapterDispatch(project, input = {}) {
  const childId = typeof input.childId === 'string' ? input.childId : ''
  const kind = typeof input.kind === 'string' ? input.kind : ''
  const chapter = Number(input.chapter)
  if (childId === '' || !CHAPTER_DISPATCH_KINDS.has(kind)) return null
  if (!Number.isSafeInteger(chapter) || chapter < 1) return null
  const shard = Number.isSafeInteger(input.shard) ? input.shard : null
  const isWriter = WRITER_DISPATCH_KINDS.has(kind)
  let recorded = null
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    for (const old of midrun.dispatches) {
      if (old === null || typeof old !== 'object') continue
      if (old.chapter !== chapter) continue
      if (isWriter) {
        // 写作两档沿用原口径：同章同片重派才替换（另一片还在写）。
        if (!WRITER_DISPATCH_KINDS.has(old.kind)) continue
        if ((old.shard ?? null) !== shard) continue
      } else {
        // 检查两档：同章同检查面重派即替换（审计没有分片）。
        if (WRITER_DISPATCH_KINDS.has(old.kind) || !CHAPTER_DISPATCH_KINDS.has(old.kind)) continue
      }
      if (old.state !== 'replaced') old.state = 'replaced'
    }
    recorded = {
      childId,
      kind,
      chapter,
      shard,
      label: typeof input.label === 'string' ? input.label : '',
      state: 'assigned',
      assignedAt: Date.now(),
    }
    midrun.dispatches.push(recorded)
  })
  return recorded
}

/**
 * 章级派发记录结算／失败（写两档与检查两档共用；只动还在 `assigned` 的那条）。
 */
export function recordChapterDispatchOutcome(project, childId, outcome) {
  if (typeof childId !== 'string' || childId === '') return null
  if (outcome !== 'settled' && outcome !== 'failed') return null
  const meta = readMeta(project)
  if (meta === null || meta.midrun === null || typeof meta.midrun !== 'object' || Array.isArray(meta.midrun)) return null
  const existing = midrunStateOf(meta).dispatches.find((record) => record !== null && typeof record === 'object' && record.childId === childId)
  if (existing === undefined) return null
  if (existing.state !== 'assigned') return existing
  let updated = null
  updateMeta(project, (state) => {
    const record = midrunStateOf(state).dispatches.find((entry) => entry !== null && typeof entry === 'object' && entry.childId === childId)
    if (record === undefined) return
    if (record.state === 'assigned') record.state = outcome
    updated = record
  })
  return updated
}

/**
 * 章的未结算派发记录（供 `/textbook/process` 下发；界面据此配宿主会话摘要判「活跃」）。
 * 只收章级四档里 `state === 'assigned'` 且持有 childId 的那几条；只读。
 */
export function activeChapterDispatches(meta) {
  const { dispatches } = midrunStateOf(meta)
  const out = []
  for (const record of dispatches) {
    if (record === null || typeof record !== 'object') continue
    if (!CHAPTER_DISPATCH_KINDS.has(record.kind)) continue
    if (record.state !== 'assigned') continue
    if (typeof record.childId !== 'string' || record.childId === '') continue
    if (!Number.isSafeInteger(record.chapter) || record.chapter < 1) continue
    out.push({
      childId: record.childId,
      chapter: record.chapter,
      kind: record.kind,
      state: record.state,
      assignedAt: Number.isFinite(record.assignedAt) ? record.assignedAt : null,
    })
  }
  return out
}

// ── 投递、safepoint 观察与重投 ────────────────────────────────────────────────

/** 已投递过的子会话 → 书号（session/event 的先按 session id 过滤面）。 */
const watchedChildren = new Map()

function watchChild(project, childId) {
  if (typeof childId !== 'string' || childId === '') return
  let projects = watchedChildren.get(childId)
  if (projects === undefined) {
    projects = new Set()
    watchedChildren.set(childId, projects)
  }
  projects.add(project)
}

function signalsOfBatch(state, batch) {
  const ids = new Set(Array.isArray(batch?.signalIds) ? batch.signalIds : [])
  return state.signals.filter((signal) => signal !== null && typeof signal === 'object' && ids.has(signal.id))
}

function batchesOfSignal(state, signalId) {
  return state.batches.filter((batch) => batch !== null && typeof batch === 'object'
    && Array.isArray(batch.signalIds) && batch.signalIds.includes(signalId))
}

/**
 * 主笔 inbox 事实通知（既有安全通道；运行中 inject／空闲落会话）。按 signal 幂等：
 * `kind: 'sent'` 用 `mainNotifiedAt`，`kind: 'unconfirmed'` 用 `unconfirmedNotifiedAt`。
 * ⛔ 不误用 `announceToSession` 的 60 秒正文去重（显式 `repeat: false`）。
 */
function notifyMainForSignals(ctx, project, meta, signals, kind, clock) {
  if (meta === null || typeof meta.session !== 'string' || meta.session === '') return false
  const marker = kind === 'unconfirmed' ? 'unconfirmedNotifiedAt' : 'mainNotifiedAt'
  const pending = signals.filter((signal) => signal !== null && typeof signal === 'object'
    && signal[marker] === undefined)
  if (pending.length === 0) return false
  const text = kind === 'unconfirmed'
    ? midrunUnconfirmedNoticeText(pending)
    : (kind === 'pending' ? midrunPendingNoticeText(pending) : midrunSentNoticeText(pending))
  let delivered = false
  try {
    delivered = announceToSession(ctx, meta.session, text, { projectId: project, bookName: meta.name }, { repeat: false }) === true
  } catch {
    delivered = false
  }
  if (!delivered) return false
  const stamp = clock()
  updateMeta(project, (state) => {
    const midrun = midrunStateOf(state)
    for (const signal of pending) {
      const record = midrun.signals.find((entry) => entry !== null && typeof entry === 'object' && entry.id === signal.id)
      if (record !== undefined && record[marker] === undefined) record[marker] = stamp
    }
  })
  return true
}

function recordBatchFailure(ctx, project, batchId, errorText, config, clock, attemptsAfter) {
  const now = clock()
  let affected = []
  let target = null
  let stateAfter = 'pending'
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    const batch = midrun.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
    if (batch === undefined || batch.state === 'acked' || batch.state === 'unconfirmed') return
    batch.lastError = errorText
    batch.lastAttemptAt = now
    batch.nextAttemptAt = now + retryDelayOf(config, attemptsAfter)
    if (batch.sentAt === null || batch.sentAt === undefined) batch.state = 'pending'
    stateAfter = batch.state
    target = batch.targetChildId
    affected = signalsOfBatch(midrun, batch)
    for (const signal of affected) {
      if (!isTerminalSignal(signal)) signal.lastError = errorText
    }
  })
  if (affected.length === 0) return
  appendMidrunHint(project, {
    event: 'failed',
    batchId,
    signalIds: affected.map((signal) => signal.id),
    chapter: affected.length === 1 ? affected[0].chapter ?? null : null,
    target,
    attempt: attemptsAfter,
    state: stateAfter,
    lastError: errorText,
  }, midrunFailedHintText(affected))
}

async function sendBatch(ctx, project, batchId, { config, clock, retry }) {
  const meta = readMeta(project)
  if (meta === null) return
  const initialState = midrunStateOf(meta)
  const initialBatch = initialState.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
  if (initialBatch === undefined) return
  const now = clock()
  let attemptsAfter = 0
  let active = false
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    const batch = midrun.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
    if (batch === undefined || batch.state === 'acked' || batch.state === 'unconfirmed') return
    batch.attempts = (batch.attempts ?? 0) + 1
    batch.lastAttemptAt = now
    attemptsAfter = batch.attempts
    active = true
  })
  if (!active) return
  const signals = signalsOfBatch(initialState, initialBatch)
  const sendMessage = ctx.subagents?.sendMessage
  let parent = typeof ctx.agents?.get === 'function' ? ctx.agents.get(meta.session) : undefined
  let resolveCode = null
  let resolveError = null
  if ((parent === undefined || parent === null) && typeof meta.session === 'string' && meta.session !== '') {
    try {
      const resolved = await ensureSessionAgent(ctx, meta.session)
      if (resolved?.agent !== undefined && resolved?.agent !== null) parent = resolved.agent
      else if (typeof resolved?.code === 'string') resolveCode = resolved.code
    } catch (error) {
      resolveError = errorTextOf(error)
    }
  }
  let failure = null
  if (typeof sendMessage !== 'function') failure = '宿主没有 AI 服务（ctx.subagents.sendMessage 不可用）'
  else if (parent === undefined || parent === null) {
    failure = resolveCode !== null
      ? `主笔会话不可用（找不到活着的父 agent；载回失败：${resolveCode}）`
      : (resolveError !== null
        ? `主笔会话不可用（找不到活着的父 agent；载回异常：${resolveError}）`
        : '主笔会话不可用（找不到活着的父 agent）')
  }
  if (failure !== null) {
    recordBatchFailure(ctx, project, batchId, failure, config, clock, attemptsAfter)
    return
  }
  const content = [{ type: 'text', text: midrunGuidanceText(initialBatch, signals, { retry }) }]
  let result
  try {
    const timeoutMs = Math.max(1, Math.floor(effectiveWaitOf(config.sendTimeoutMs).ms))
    result = await sendMessage.call(ctx.subagents, parent, initialBatch.targetChildId, content, {
      signal: AbortSignal.timeout(timeoutMs),
    })
  } catch (error) {
    recordBatchFailure(ctx, project, batchId, errorTextOf(error), config, clock, attemptsAfter)
    return
  }
  const messageId = messageIdOf(result)
  const acceptedAt = clock()
  let acceptedSignals = []
  let accepted = false
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    const batch = midrun.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
    if (batch === undefined || batch.state === 'acked' || batch.state === 'unconfirmed') return
    batch.state = 'sent'
    if (!Array.isArray(batch.messageIds)) batch.messageIds = []
    if (typeof messageId === 'string' && messageId !== '' && !batch.messageIds.includes(messageId)) {
      batch.messageIds.push(messageId)
    }
    batch.messageId = messageId
    if (batch.sentAt === null || batch.sentAt === undefined) batch.sentAt = acceptedAt
    batch.lastSentAt = acceptedAt
    batch.nextAttemptAt = acceptedAt + retryDelayOf(config, batch.attempts)
    batch.lastError = null
    accepted = true
    for (const signal of signalsOfBatch(midrun, batch)) {
      if (isTerminalSignal(signal)) continue
      if (signal.state === 'pending' || signal.state === 'sent') signal.state = 'sent'
      if (signal.sentAt === null || signal.sentAt === undefined) signal.sentAt = acceptedAt
      signal.batchId = batch.id
      signal.lastError = null
      acceptedSignals.push(signal)
    }
  })
  if (!accepted) return
  appendMidrunHint(project, {
    event: retry ? 'redelivered' : 'sent',
    batchId,
    signalIds: acceptedSignals.map((signal) => signal.id),
    chapter: acceptedSignals.length === 1 ? acceptedSignals[0].chapter ?? null : null,
    target: initialBatch.targetChildId,
    attempt: attemptsAfter,
    messageId,
    state: 'sent',
    sentAt: acceptedAt,
    latencyMs: acceptedAt - initialBatch.createdAt,
  }, retry ? midrunRedeliveredHintText(acceptedSignals) : midrunSentHintText(acceptedSignals))
  const fresh = readMeta(project)
  if (fresh !== null) notifyMainForSignals(ctx, project, fresh, acceptedSignals, 'sent', clock)
}

function markUnconfirmed(ctx, project, batchId, { config: _config, clock }) {
  const now = clock()
  let affected = []
  let target = null
  let attempts = 0
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    const batch = midrun.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
    if (batch === undefined || batch.state === 'acked' || batch.state === 'unconfirmed') return
    batch.state = 'unconfirmed'
    batch.unconfirmedAt = now
    target = batch.targetChildId
    attempts = batch.attempts ?? 0
    affected = signalsOfBatch(midrun, batch)
    for (const signal of affected) {
      if (signal.state === 'acked') continue
      const rows = batchesOfSignal(midrun, signal.id)
      if (rows.length > 0 && rows.every((row) => row.state === 'unconfirmed')) {
        signal.state = 'unconfirmed'
        signal.unconfirmedAt = now
      }
    }
  })
  if (affected.length === 0) return
  appendMidrunHint(project, {
    event: 'unconfirmed',
    batchId,
    signalIds: affected.map((signal) => signal.id),
    chapter: affected.length === 1 ? affected[0].chapter ?? null : null,
    target,
    attempts,
    state: 'unconfirmed',
  }, midrunUnconfirmedHintText(affected))
  const fresh = readMeta(project)
  if (fresh !== null) notifyMainForSignals(ctx, project, fresh, affected, 'unconfirmed', clock)
}

function batchCharCount(signal) {
  return typeof signal.text === 'string' ? signal.text.length : 0
}

/**
 * 按可配的条数与字符上限从候选 signal 里切出本批：按到达顺序（createdAt、id）稳定累加。
 * 超出上限的留在 pending（不进本批、不截断）。单条自身超过字符上限时仍单独成批投递
 * ——不丢意见、不截断正文。
 */
function pickBatchSignals(candidates, config) {
  if (candidates.length === 0) return []
  const picked = []
  let chars = 0
  for (const signal of candidates) {
    const length = batchCharCount(signal)
    if (picked.length > 0 && (picked.length >= config.maxBatchSignals || chars + length > config.maxBatchChars)) break
    picked.push(signal)
    chars += length
  }
  return picked
}

async function advanceTarget(ctx, project, childId, { config, clock }) {
  watchChild(project, childId)
  const meta = readMeta(project)
  if (meta === null) return
  const state = midrunStateOf(meta)
  let active = state.batches.find((batch) => batch !== null && typeof batch === 'object'
    && batch.targetChildId === childId && ACTIVE_BATCH_STATES.has(batch.state))
  if (active === undefined) {
    const existingForChild = state.batches.filter((batch) => batch !== null && typeof batch === 'object'
      && batch.targetChildId === childId)
    const candidates = []
    for (const signal of state.signals) {
      if (signal === null || typeof signal !== 'object' || isTerminalSignal(signal)) continue
      const writers = targetWritersOf(meta, signal)
      if (!writers.some((writer) => writer.childId === childId)) continue
      if (existingForChild.some((batch) => Array.isArray(batch.signalIds) && batch.signalIds.includes(signal.id))) continue
      candidates.push(signal)
    }
    candidates.sort((a, b) => {
      const byTime = (Number.isFinite(a.createdAt) ? a.createdAt : 0) - (Number.isFinite(b.createdAt) ? b.createdAt : 0)
      if (byTime !== 0) return byTime
      return String(a.id).localeCompare(String(b.id))
    })
    const picked = pickBatchSignals(candidates, config)
    if (picked.length === 0) return
    const sortedIds = picked.map((signal) => signal.id).sort()
    const batchId = deriveBatchId(childId, sortedIds)
    const now = clock()
    let created = null
    updateMeta(project, (st) => {
      const midrun = writableStateOf(st)
      const existing = midrun.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
      if (existing !== undefined) {
        created = existing
        return
      }
      const batchSignals = midrun.signals.filter((signal) => signal !== null && typeof signal === 'object' && sortedIds.includes(signal.id))
      const chapters = [...new Set(batchSignals
        .map((signal) => signal.chapter)
        .filter((chapter) => Number.isSafeInteger(chapter) && chapter >= 1))]
      created = {
        id: batchId,
        targetChildId: childId,
        signalIds: sortedIds,
        chapter: chapters.length === 1 ? chapters[0] : null,
        createdAt: now,
        state: 'pending',
        messageId: null,
        messageIds: [],
        attempts: 0,
        sentAt: null,
        lastSentAt: null,
        claimedAt: null,
        ackedAt: null,
        nextAttemptAt: 0,
        lastError: null,
      }
      midrun.batches.push(created)
      for (const signal of batchSignals) {
        if (!isTerminalSignal(signal) && (signal.batchId === undefined || signal.batchId === null)) signal.batchId = batchId
      }
    })
    active = created
  }
  if (active === null || active === undefined) return
  const now = clock()
  if (active.state === 'acked' || active.state === 'unconfirmed') return
  if (active.ackedAt !== null && active.ackedAt !== undefined) return
  if (now < (active.nextAttemptAt ?? 0)) return
  if ((active.attempts ?? 0) >= config.maxAttempts) {
    markUnconfirmed(ctx, project, active.id, { config, clock })
    return
  }
  await sendBatch(ctx, project, active.id, {
    config,
    clock,
    retry: active.state === 'sent' || (active.attempts ?? 0) > 0,
  })
}

async function advanceMidrunNow(ctx, project, options = {}) {
  const config = configFor(ctx)
  const clock = () => (Number.isFinite(options.now) ? options.now : Date.now())
  let meta = readMeta(project)
  if (meta === null) return
  const initial = midrunStateOf(meta)
  if (initial.signals.length === 0 && initial.batches.length === 0) return
  // 1) 按当前派发映射更新 awaitingWriter 并给「没有写作小助手」的 signal 通知主笔（幂等）。
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    for (const signal of midrun.signals) {
      if (signal === null || typeof signal !== 'object' || isTerminalSignal(signal)) continue
      const hasWriter = targetWritersOf(state, signal).length > 0
      if (signal.awaitingWriter !== !hasWriter) signal.awaitingWriter = !hasWriter
    }
  })
  meta = readMeta(project)
  if (meta === null) return
  const state = midrunStateOf(meta)
  const awaitingSignals = state.signals.filter((signal) => signal !== null && typeof signal === 'object'
    && !isTerminalSignal(signal) && signal.awaitingWriter === true)
  if (awaitingSignals.length > 0) notifyMainForSignals(ctx, project, meta, awaitingSignals, 'pending', clock)
  // 2) 按收件人分头推进。
  const targets = new Set()
  const freshMeta = readMeta(project)
  if (freshMeta === null) return
  const freshState = midrunStateOf(freshMeta)
  for (const signal of freshState.signals) {
    if (signal === null || typeof signal !== 'object' || isTerminalSignal(signal)) continue
    for (const writer of targetWritersOf(freshMeta, signal)) {
      if (typeof writer.childId !== 'string' || writer.childId === '') continue
      targets.add(writer.childId)
    }
  }
  // 在途批次的目标不一定还在当前派发映射里（投出后小助手结算／重派），仍按持久 target 推进与观察。
  for (const batch of freshState.batches) {
    if (batch === null || typeof batch !== 'object' || !ACTIVE_BATCH_STATES.has(batch.state)) continue
    if (typeof batch.targetChildId !== 'string' || batch.targetChildId === '') continue
    targets.add(batch.targetChildId)
  }
  for (const childId of targets) {
    try {
      await advanceTarget(ctx, project, childId, { config, clock })
    } catch (error) {
      ctx.logger?.warn?.(`textbook: 中途引导投递失败（${project}）：${errorTextOf(error)}`)
    }
  }
  // 3) 补做／重试待补偿的机器重拼（暂停中保留待补偿；演示书跳过；终态幂等）。
  const compMeta = readMeta(project)
  if (compMeta !== null) {
    const pendingCompensations = midrunStateOf(compMeta).batches.filter((batch) => batch !== null && typeof batch === 'object'
      && batch.ackedAt !== null && batch.ackedAt !== undefined
      && (batch.compensation === null || batch.compensation === undefined
        || (typeof batch.compensation === 'object'
          && (batch.compensation.state === 'pending' || batch.compensation.state === 'failed'))))
    for (const batch of pendingCompensations) {
      try {
        compensateBatch(ctx, project, batch.id, { clock })
      } catch (error) {
        ctx.logger?.warn?.(`textbook: 中途引导补偿重拼失败（${project}）：${errorTextOf(error)}`)
      }
    }
  }
}

const advancing = new Map()

/**
 * 推进一本书的投递状态机（同一本书串行，避免并发投递唤醒风暴）。
 * @param {object} ctx
 * @param {string} project
 * @param {{now?: number}} [options]
 * @returns {Promise<void>}
 */
export function advanceMidrun(ctx, project, options = {}) {
  const previous = advancing.get(project) ?? Promise.resolve()
  const next = previous.catch(() => {}).then(() => advanceMidrunNow(ctx, project, options))
  advancing.set(project, next)
  return next.finally(() => {
    if (advancing.get(project) === next) advancing.delete(project)
  })
}

/**
 * 清扫所有在册书的投递状态（启动恢复与周期计时器共用；单本失败不影响别的书）。
 * @param {object} ctx
 * @param {{now?: number}} [options]
 * @returns {Promise<void>}
 */
export async function sweepMidrun(ctx, options = {}) {
  let ids = []
  try {
    ids = Object.keys(readRegistry()).filter((id) => PROJECT_ID_RE.test(id))
  } catch (error) {
    ctx?.logger?.warn?.(`textbook: 中途引导清扫读不到注册表：${errorTextOf(error)}`)
    return
  }
  for (const project of ids) {
    try {
      const meta = readMeta(project)
      if (meta === null) continue
      const state = midrunStateOf(meta)
      if (state.signals.length === 0 && state.batches.length === 0) continue
      await advanceMidrun(ctx, project, options)
    } catch (error) {
      ctx?.logger?.warn?.(`textbook: 中途引导清扫失败（${project}）：${errorTextOf(error)}`)
    }
  }
}

function scheduleAdvance(ctx, project) {
  queueMicrotask(() => {
    void advanceMidrun(ctx, project).catch((error) => {
      ctx?.logger?.warn?.(`textbook: 中途引导推进失败（${project}）：${errorTextOf(error)}`)
    })
  })
}

// ── 补偿重拼（ack 后的局部修订合回章正文；不回滚、不深改、不截账本）────────────────

const TERMINAL_COMPENSATION_STATES = new Set(['done', 'skipped', 'noop'])

/** 该批涉及的章：signal 自带的章号 ＋ 风格线批次取 ack 小助手在派发映射里负责的章。 */
function compensationChaptersOf(meta, batch) {
  const state = midrunStateOf(meta)
  const signals = signalsOfBatch(state, batch)
  const chapters = new Set()
  for (const signal of signals) {
    if (Number.isSafeInteger(signal.chapter) && signal.chapter >= 1) chapters.add(signal.chapter)
  }
  const hasStyle = signals.some((signal) => isStyleSignalKind(signal.kind))
  if (hasStyle && typeof batch.targetChildId === 'string' && batch.targetChildId !== '') {
    for (const record of state.dispatches) {
      if (record === null || typeof record !== 'object') continue
      if (record.childId !== batch.targetChildId) continue
      if (Number.isSafeInteger(record.chapter) && record.chapter >= 1) chapters.add(record.chapter)
    }
  }
  return [...chapters].sort((left, right) => left - right)
}

function recordBatchCompensation(project, batchId, patch) {
  let recorded = null
  updateMeta(project, (state) => {
    const midrun = writableStateOf(state)
    const batch = midrun.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
    if (batch === undefined) return
    const previous = batch.compensation !== null && typeof batch.compensation === 'object' ? batch.compensation : {}
    batch.compensation = { ...previous, ...patch }
    recorded = batch.compensation
  })
  return recorded
}

/**
 * 批次 ack 后的补偿重拼（幂等）。
 *
 * 只调既有 `assembleStaleChaptersAndRecord(project, chapters)`（与 `reconcileReadyChapters` 共用
 * `autoAssembleChapter` 判据：只重拼分片比正文新的章、同输入零写盘）。暂停中的书不改盘、批次上
 * 保留 `pending`，恢复后由推进／清扫补做；演示书标 `skipped`；没有可补偿的章标 `skipped`。
 * 不删除／回滚分片或正文、不调用 deep-modify／deep-undo、不截账本。
 */
function compensateBatch(ctx, project, batchId, { clock = () => Date.now() } = {}) {
  const meta = readMeta(project)
  if (meta === null) return null
  const state = midrunStateOf(meta)
  const batch = state.batches.find((entry) => entry !== null && typeof entry === 'object' && entry.id === batchId)
  if (batch === undefined) return null
  if (batch.ackedAt === null || batch.ackedAt === undefined) return null
  const existing = batch.compensation !== null && typeof batch.compensation === 'object' ? batch.compensation : null
  if (existing !== null && TERMINAL_COMPENSATION_STATES.has(existing.state)) return existing
  const chapters = Array.isArray(existing?.chapters) ? existing.chapters : compensationChaptersOf(meta, batch)
  const recordedAt = Number.isFinite(existing?.recordedAt) ? existing.recordedAt : clock()
  const paused = meta.pause !== null && meta.pause !== undefined
  if (paused) {
    if (existing !== null && existing.state === 'pending' && existing.reason === 'paused') return existing
    return recordBatchCompensation(project, batchId, {
      state: 'pending',
      reason: 'paused',
      chapters,
      recordedAt,
      attemptedAt: clock(),
    })
  }
  if (meta.demo === true) {
    return recordBatchCompensation(project, batchId, {
      state: 'skipped',
      reason: 'demo',
      chapters,
      recordedAt,
      completedAt: clock(),
    })
  }
  const outline = Array.isArray(meta.outline?.chapters) ? meta.outline.chapters : []
  const validChapters = chapters.filter((n) => Number.isSafeInteger(n) && n >= 1 && n <= outline.length)
  if (outline.length === 0 || validChapters.length === 0) {
    return recordBatchCompensation(project, batchId, {
      state: 'skipped',
      reason: outline.length === 0 ? 'no-outline' : 'no-chapters',
      chapters: validChapters,
      recordedAt,
      completedAt: clock(),
    })
  }
  let outcome = null
  try {
    outcome = assembleStaleChaptersAndRecord(project, validChapters)
  } catch (error) {
    const failure = errorTextOf(error)
    ctx?.logger?.warn?.(`textbook: 中途引导补偿重拼失败（${project}）：${failure}`)
    return recordBatchCompensation(project, batchId, {
      state: 'failed',
      reason: 'error',
      chapters: validChapters,
      recordedAt,
      attemptedAt: clock(),
      lastError: failure,
    })
  }
  const wrote = Array.isArray(outcome?.chapters)
    ? outcome.chapters.filter((row) => row !== null && typeof row === 'object' && row.wrote === true)
      .map((row) => row.chapter)
    : []
  return recordBatchCompensation(project, batchId, {
    state: 'done',
    chapters: validChapters,
    recordedAt,
    attemptedAt: clock(),
    completedAt: clock(),
    wrote,
    lastError: null,
  })
}

/**
 * `workflow.apply` 挂的 `session/event` 观察者（同步、幂等、先按 session id 过滤）。
 * @param {object} ctx
 * @param {{id?: string}|null|undefined} session
 * @param {{type?: string, data?: object}} event
 * @returns {boolean} 是否命中本通道关心的事件
 */
export function observeMidrunSessionEvent(ctx, session, event) {
  const sessionId = typeof session?.id === 'string' ? session.id : ''
  if (sessionId === '') return false
  const projects = watchedChildren.get(sessionId)
  if (projects === undefined || projects.size === 0) return false
  const type = event?.type
  if (type !== 'user/message' && type !== 'assistant/message') return false
  const data = event?.data ?? {}
  let hit = false
  if (type === 'user/message') {
    const messageId = typeof data.id === 'string' ? data.id : (typeof data.messageId === 'string' ? data.messageId : '')
    if (messageId === '') return false
    for (const project of [...projects]) {
      try {
        const meta = readMeta(project)
        if (meta === null) continue
        const state = midrunStateOf(meta)
        const batch = state.batches.find((entry) => entry !== null && typeof entry === 'object'
          && entry.targetChildId === sessionId && entry.state === 'sent'
          && batchMessageIdsOf(entry).includes(messageId)
          && (entry.claimedAt === null || entry.claimedAt === undefined))
        if (batch === undefined) continue
        const now = Date.now()
        let affected = []
        let changed = false
        updateMeta(project, (st) => {
          const midrun = writableStateOf(st)
          const found = midrun.batches.find((entry) => entry !== null && typeof entry === 'object'
            && entry.id === batch.id && batchMessageIdsOf(entry).includes(messageId)
            && (entry.claimedAt === null || entry.claimedAt === undefined))
          if (found === undefined) return
          found.claimedAt = now
          changed = true
          for (const signal of signalsOfBatch(midrun, found)) {
            if (signal.claimedAt === null || signal.claimedAt === undefined) signal.claimedAt = now
            affected.push(signal)
          }
        })
        if (!changed) continue
        hit = true
        const freshBatch = midrunStateOf(readMeta(project)).batches.find((entry) => entry?.id === batch.id)
        appendMidrunHint(project, {
          event: 'claimed',
          batchId: batch.id,
          signalIds: batch.signalIds,
          chapter: batch.chapter ?? null,
          target: sessionId,
          claimedAt: now,
          sentAt: freshBatch?.sentAt ?? null,
          deliveryLatencyMs: freshBatch?.sentAt != null ? now - freshBatch.sentAt : null,
        }, midrunClaimedHintText(affected))
        scheduleAdvance(ctx, project)
      } catch { /* 观察者失败被宿主吞，不阻塞其它书 */ }
    }
    return hit
  }
  const text = assistantMessageText(data)
  if (text === '') return false
  for (const project of [...projects]) {
    try {
      const meta = readMeta(project)
      if (meta === null) continue
      const state = midrunStateOf(meta)
      const matching = state.batches.filter((entry) => entry !== null && typeof entry === 'object'
        && entry.targetChildId === sessionId && entry.state === 'sent'
        && (entry.ackedAt === null || entry.ackedAt === undefined)
        && text.includes(`MIDRUN_ACK:${entry.id}`))
      for (const batch of matching) {
        const now = Date.now()
        let affected = []
        let changed = false
        updateMeta(project, (st) => {
          const midrun = writableStateOf(st)
          const found = midrun.batches.find((entry) => entry !== null && typeof entry === 'object'
            && entry.id === batch.id && (entry.ackedAt === null || entry.ackedAt === undefined))
          if (found === undefined) return
          found.ackedAt = now
          found.state = 'acked'
          changed = true
          for (const signal of signalsOfBatch(midrun, found)) {
            affected.push(signal)
            const rows = batchesOfSignal(midrun, signal.id)
            if (rows.length > 0 && rows.every((row) => row.state === 'acked')) {
              signal.state = 'acked'
              signal.ackedAt = now
              signal.latencyMs = now - signal.createdAt
            } else if (signal.state !== 'acked') {
              signal.state = 'sent'
            }
          }
        })
        if (!changed) continue
        hit = true
        const fresh = midrunStateOf(readMeta(project))
        const freshBatch = fresh.batches.find((entry) => entry?.id === batch.id)
        const freshSignals = signalsOfBatch(fresh, batch)
        appendMidrunHint(project, {
          event: 'acked',
          batchId: batch.id,
          signalIds: batch.signalIds,
          chapter: batch.chapter ?? null,
          target: sessionId,
          ackedAt: now,
          sentAt: freshBatch?.sentAt ?? null,
          claimedAt: freshBatch?.claimedAt ?? null,
          latencyMs: freshSignals.length === 1 ? now - freshSignals[0].createdAt : null,
          deliveryLatencyMs: freshBatch?.sentAt != null && freshBatch?.claimedAt != null
            ? freshBatch.claimedAt - freshBatch.sentAt
            : null,
        }, midrunAckedHintText(affected))
        scheduleAdvance(ctx, project)
      }
    } catch { /* 观察者失败被宿主吞，不阻塞其它书 */ }
  }
  return hit
}

// ── 验收读数（纯函数；scripts/midrun-readings.mjs 读盘后调用）─────────────────────

function finiteTimeOrNull(value) {
  return Number.isFinite(value) ? value : null
}

function deltaOrNull(later, earlier) {
  return Number.isFinite(later) && Number.isFinite(earlier) ? later - earlier : null
}

function latencyStats(values) {
  const nums = values.filter((value) => Number.isFinite(value))
  if (nums.length === 0) return { count: 0, min: 0, max: 0, avg: 0 }
  const sum = nums.reduce((total, value) => total + value, 0)
  return {
    count: nums.length,
    min: Math.min(...nums),
    max: Math.max(...nums),
    avg: sum / nums.length,
  }
}

/**
 * 从书 meta（`meta.midrun`）与账本事件算验收读数（纯函数、不写盘、不吞错）。
 *
 * 延迟口径：
 * - `deliveryLatencyMs`＝创建→进入步骤（`createdAt`→`claimedAt`，票面口径）；
 * - `ackLatencyMs`＝创建→ack（`createdAt`→`ackedAt`，与 `signal.latencyMs` 同口径）；
 * - 另给受理分段 `acceptedLatencyMs`（创建→受理）、`acceptedToClaimedMs`（受理→进入步骤）、
 *   `claimedToAckedMs`（进入步骤→ack），全部由 meta 时间差现算。
 *
 * `onlyOnce` 判：signal id 唯一、batch id 唯一、每条 batch 至多一条 ack 账、每 signal 至多一条
 * 创建账、ack 后零重投（账本 seq 顺序与 meta `lastSentAt <= ackedAt`）。广播给多个写作小助手的
 * 风格线 signal 按批次各有一份 ack，不算重复 ack。
 *
 * 零信号／旧书（缺 `meta.midrun` 或字段坏）输出零值，不崩。
 *
 * @param {object|null|undefined} meta 书 meta（或从 meta 文件读出的对象）
 * @param {object[]} [ledgerEvents] 账本事件数组（可空）
 * @param {{metaPath?: string|null, ledgerPath?: string|null, ledgerAvailable?: boolean}} [options]
 * @returns {object}
 */
export function computeMidrunReadings(meta, ledgerEvents = [], options = {}) {
  const sourceMeta = meta !== null && typeof meta === 'object' ? meta : {}
  const state = midrunStateOf(sourceMeta)
  const rawSignals = listSignals(state.signals)
  const rawBatches = Array.isArray(state.batches)
    ? state.batches.filter((batch) => batch !== null && typeof batch === 'object')
    : []
  const signalBatches = new Map()
  for (const batch of rawBatches) {
    for (const signalId of Array.isArray(batch.signalIds) ? batch.signalIds : []) {
      let list = signalBatches.get(signalId)
      if (list === undefined) {
        list = []
        signalBatches.set(signalId, list)
      }
      list.push(batch)
    }
  }
  const signals = rawSignals.map((signal) => {
    const batches = signalBatches.get(signal.id) ?? []
    const attempts = batches.reduce((max, batch) => (
      Number.isFinite(batch.attempts) ? Math.max(max, batch.attempts) : max
    ), 0)
    const redeliveryCount = batches.reduce((sum, batch) => (
      sum + Math.max(0, (Number.isFinite(batch.attempts) ? batch.attempts : 0) - 1)
    ), 0)
    const createdAt = finiteTimeOrNull(signal.createdAt)
    const acceptedAt = finiteTimeOrNull(signal.sentAt)
    const claimedAt = finiteTimeOrNull(signal.claimedAt)
    const ackedAt = finiteTimeOrNull(signal.ackedAt)
    return {
      id: signal.id,
      kind: signal.kind ?? null,
      sourceId: signal.sourceId ?? null,
      chapter: Number.isSafeInteger(signal.chapter) ? signal.chapter : null,
      state: signal.state ?? null,
      batchId: signal.batchId ?? (batches.length === 1 ? batches[0].id : null),
      awaitingWriter: signal.awaitingWriter === true,
      createdAt,
      acceptedAt,
      claimedAt,
      ackedAt,
      acceptedLatencyMs: deltaOrNull(acceptedAt, createdAt),
      deliveryLatencyMs: deltaOrNull(claimedAt, createdAt),
      ackLatencyMs: deltaOrNull(ackedAt, createdAt),
      acceptedToClaimedMs: deltaOrNull(claimedAt, acceptedAt),
      claimedToAckedMs: deltaOrNull(ackedAt, claimedAt),
      attempts,
      redeliveryCount,
      lastError: signal.lastError ?? null,
    }
  })
  const batches = rawBatches.map((batch) => {
    const createdAt = finiteTimeOrNull(batch.createdAt)
    const acceptedAt = finiteTimeOrNull(batch.sentAt)
    const lastAcceptedAt = finiteTimeOrNull(batch.lastSentAt)
    const claimedAt = finiteTimeOrNull(batch.claimedAt)
    const ackedAt = finiteTimeOrNull(batch.ackedAt)
    const attempts = Number.isFinite(batch.attempts) ? batch.attempts : 0
    const rawCompensation = batch.compensation !== null && typeof batch.compensation === 'object'
      ? batch.compensation
      : null
    const compensation = rawCompensation === null ? null : {
      state: rawCompensation.state ?? null,
      reason: rawCompensation.reason ?? null,
      chapters: Array.isArray(rawCompensation.chapters) ? [...rawCompensation.chapters] : [],
      recordedAt: finiteTimeOrNull(rawCompensation.recordedAt),
      attemptedAt: finiteTimeOrNull(rawCompensation.attemptedAt),
      completedAt: finiteTimeOrNull(rawCompensation.completedAt),
      wrote: Array.isArray(rawCompensation.wrote) ? [...rawCompensation.wrote] : [],
      lastError: rawCompensation.lastError ?? null,
    }
    return {
      id: batch.id,
      targetChildId: batch.targetChildId ?? null,
      chapter: Number.isSafeInteger(batch.chapter) ? batch.chapter : null,
      state: batch.state ?? null,
      signalIds: Array.isArray(batch.signalIds) ? [...batch.signalIds] : [],
      createdAt,
      acceptedAt,
      lastAcceptedAt,
      claimedAt,
      ackedAt,
      acceptedLatencyMs: deltaOrNull(acceptedAt, createdAt),
      deliveryLatencyMs: deltaOrNull(claimedAt, createdAt),
      ackLatencyMs: deltaOrNull(ackedAt, createdAt),
      acceptedToClaimedMs: deltaOrNull(claimedAt, acceptedAt),
      claimedToAckedMs: deltaOrNull(ackedAt, claimedAt),
      attempts,
      redeliveryCount: Math.max(0, attempts - 1),
      messageId: batch.messageId ?? null,
      nextAttemptAt: finiteTimeOrNull(batch.nextAttemptAt),
      lastError: batch.lastError ?? null,
      compensation,
    }
  })
  const sourceBuckets = new Map()
  for (const signal of signals) {
    const kind = signal.kind ?? 'unknown'
    const sourceId = typeof signal.sourceId === 'string' ? signal.sourceId : ''
    const key = `${kind}:${sourceId}`
    let bucket = sourceBuckets.get(key)
    if (bucket === undefined) {
      bucket = {
        key,
        kind,
        sourceId,
        signalCount: 0,
        ackCount: 0,
        batchIds: new Set(),
        signalIds: [],
      }
      sourceBuckets.set(key, bucket)
    }
    bucket.signalCount += 1
    bucket.signalIds.push(signal.id)
    if (signal.state === 'acked') bucket.ackCount += 1
    for (const batch of signalBatches.get(signal.id) ?? []) bucket.batchIds.add(batch.id)
  }
  const sources = [...sourceBuckets.values()].map((bucket) => {
    let redeliveryCount = 0
    for (const batch of rawBatches) {
      if (!bucket.batchIds.has(batch.id)) continue
      redeliveryCount += Math.max(0, (Number.isFinite(batch.attempts) ? batch.attempts : 0) - 1)
    }
    return {
      key: bucket.key,
      kind: bucket.kind,
      sourceId: bucket.sourceId,
      signalCount: bucket.signalCount,
      ackCount: bucket.ackCount,
      batchCount: bucket.batchIds.size,
      redeliveryCount,
      signalIds: bucket.signalIds,
    }
  }).sort((left, right) => left.key.localeCompare(right.key))
  const activeBatches = batches.filter((batch) => batch.state === 'pending' || batch.state === 'sent')
  const activeTargets = new Set(activeBatches
    .map((batch) => batch.targetChildId)
    .filter((childId) => typeof childId === 'string' && childId !== ''))
  const pendingSignals = signals.filter((signal) => signal.state === 'pending')
  const backpressured = pendingSignals.filter((signal) => {
    const raw = rawSignals.find((entry) => entry.id === signal.id)
    const writers = Array.isArray(raw?.recipients?.writers) ? raw.recipients.writers : []
    return writers.some((writer) => writer !== null && typeof writer === 'object' && activeTargets.has(writer.childId))
  })
  const queue = {
    activeBatches: activeBatches.length,
    pendingBatches: batches.filter((batch) => batch.state === 'pending').length,
    inFlightBatches: batches.filter((batch) => batch.state === 'sent').length,
    unconfirmedBatches: batches.filter((batch) => batch.state === 'unconfirmed').length,
    ackedBatches: batches.filter((batch) => batch.state === 'acked').length,
    pendingSignals: pendingSignals.length,
    sentSignals: signals.filter((signal) => signal.state === 'sent').length,
    ackedSignals: signals.filter((signal) => signal.state === 'acked').length,
    unconfirmedSignals: signals.filter((signal) => signal.state === 'unconfirmed').length,
    awaitingWriterSignals: signals.filter((signal) => signal.awaitingWriter
      && signal.state !== 'acked' && signal.state !== 'unconfirmed'
      && signal.state !== 'failed' && signal.state !== 'superseded').length,
    queuedSignals: pendingSignals.filter((signal) => signal.batchId === null || signal.batchId === undefined).length,
    backpressuredSignalCount: backpressured.length,
    backpressured: backpressured.length > 0,
    activeTargets: [...activeTargets].sort(),
  }
  const events = Array.isArray(ledgerEvents)
    ? ledgerEvents.filter((event) => event !== null && typeof event === 'object')
    : []
  const midrunEvents = events.filter((event) => event.type === 'textbook/hint'
    && event.data?.machine === MIDRUN_HINT_MARKER
    && event.data?.midrun !== null && typeof event.data?.midrun === 'object')
  const eventsByType = {}
  const createdSignalIds = []
  const ackByBatch = new Map()
  const firstAckSeq = new Map()
  for (const event of midrunEvents) {
    const midrun = event.data.midrun
    const type = typeof midrun.event === 'string' ? midrun.event : 'unknown'
    eventsByType[type] = (eventsByType[type] ?? 0) + 1
    if (type === 'created' && typeof midrun.signalId === 'string') createdSignalIds.push(midrun.signalId)
    if (type === 'acked' && typeof midrun.batchId === 'string') {
      ackByBatch.set(midrun.batchId, (ackByBatch.get(midrun.batchId) ?? 0) + 1)
      if (!firstAckSeq.has(midrun.batchId) && Number.isFinite(event.seq)) {
        firstAckSeq.set(midrun.batchId, event.seq)
      }
    }
  }
  const redeliveredAfterAck = []
  for (const event of midrunEvents) {
    const midrun = event.data.midrun
    const type = midrun.event
    const batchId = typeof midrun.batchId === 'string' ? midrun.batchId : null
    if (batchId === null || (type !== 'sent' && type !== 'redelivered')) continue
    if (!firstAckSeq.has(batchId)) continue
    if (Number.isFinite(event.seq) && event.seq > firstAckSeq.get(batchId)) {
      redeliveredAfterAck.push({
        batchId,
        event: type,
        seq: event.seq,
        ackSeq: firstAckSeq.get(batchId),
      })
    }
  }
  const violations = []
  const signalIdCounts = new Map()
  for (const signal of rawSignals) {
    const id = String(signal.id)
    signalIdCounts.set(id, (signalIdCounts.get(id) ?? 0) + 1)
  }
  for (const [signalId, count] of signalIdCounts) {
    if (count > 1) violations.push({ code: 'duplicate-signal', signalId, count })
  }
  const batchIdCounts = new Map()
  for (const batch of rawBatches) {
    const id = String(batch.id)
    batchIdCounts.set(id, (batchIdCounts.get(id) ?? 0) + 1)
  }
  for (const [batchId, count] of batchIdCounts) {
    if (count > 1) violations.push({ code: 'duplicate-batch', batchId, count })
  }
  for (const [batchId, count] of ackByBatch) {
    if (count > 1) violations.push({ code: 'duplicate-ack', batchId, count })
  }
  const createdCounts = new Map()
  for (const signalId of createdSignalIds) {
    createdCounts.set(signalId, (createdCounts.get(signalId) ?? 0) + 1)
  }
  for (const [signalId, count] of createdCounts) {
    if (count > 1) violations.push({ code: 'duplicate-created-event', signalId, count })
  }
  for (const after of redeliveredAfterAck) {
    violations.push({ code: 'redelivery-after-ack', ...after })
  }
  for (const batch of rawBatches) {
    if (batch.state !== 'acked') continue
    if (Number.isFinite(batch.lastSentAt) && Number.isFinite(batch.ackedAt) && batch.lastSentAt > batch.ackedAt) {
      violations.push({
        code: 'redelivery-after-ack',
        batchId: batch.id,
        event: 'meta-lastSentAt',
        lastSentAt: batch.lastSentAt,
        ackedAt: batch.ackedAt,
      })
    }
  }
  const ackedSignalCount = signals.filter((signal) => signal.state === 'acked').length
  const ackedBatchCount = batches.filter((batch) => batch.state === 'acked').length
  const redeliveryCount = batches.reduce((sum, batch) => sum + batch.redeliveryCount, 0)
  const summary = {
    signalCount: signals.length,
    batchCount: batches.length,
    ackedSignalCount,
    ackedBatchCount,
    ackRate: signals.length > 0 ? ackedSignalCount / signals.length : 0,
    batchAckRate: batches.length > 0 ? ackedBatchCount / batches.length : 0,
    redeliveryCount,
    deliveryLatencyMs: latencyStats(signals.map((signal) => signal.deliveryLatencyMs)),
    ackLatencyMs: latencyStats(signals.map((signal) => signal.ackLatencyMs)),
  }
  return {
    schema: 'midrun-readings/v1',
    projectId: typeof sourceMeta.id === 'string' ? sourceMeta.id : null,
    project: {
      name: typeof sourceMeta.name === 'string' ? sourceMeta.name : null,
      phase: Number.isFinite(sourceMeta.phase) ? sourceMeta.phase : null,
      demo: sourceMeta.demo === true,
      paused: sourceMeta.pause !== null && sourceMeta.pause !== undefined,
    },
    source: {
      metaPath: typeof options.metaPath === 'string' ? options.metaPath : null,
      ledgerPath: typeof options.ledgerPath === 'string' ? options.ledgerPath : null,
    },
    summary,
    queue,
    signals,
    batches,
    sources,
    ledger: {
      available: options.ledgerAvailable === true,
      path: typeof options.ledgerPath === 'string' ? options.ledgerPath : null,
      totalEvents: events.length,
      midrunEventCount: midrunEvents.length,
      eventsByType,
      createdSignalIds: [...new Set(createdSignalIds)],
    },
    onlyOnce: {
      ok: violations.length === 0,
      violations,
    },
  }
}
