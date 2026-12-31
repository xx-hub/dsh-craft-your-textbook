/**
 * 服务端用户可见消息 · 过程记录人话行（唯一取文出口）
 *
 * 账本事件 → 目录键＋槽位。文本本身一律住 `catalogue.js`；本文件只做
 * 「事件字段 → 槽位」的映射、节流与特殊原样印规则，不写用户可见句子。
 *
 * 两个出口：
 *   - `processLogEntryOf(event)` → `{ key, slots } | null`（键＋槽位；null 表示不值得记）
 *   - `processLogText(event)` → 渲染后的文本（`logEntryText` 读它）
 */

import { copyText } from './index.js'
import { gateHuman, stageLabelHuman, segmentHuman } from '../domain-rules.js'
import { WAIVER_ITEMS } from '../workflow/engine/labels.js'

const PHASE_NAME_KEYS = Object.freeze({
  1: 'phase.fact.name1',
  2: 'phase.fact.name2',
  3: 'wholeBook.fact.sectionPlan',
  4: 'chapters.fact.goldMark',
  5: 'phase.fact.name5',
  6: 'phase.fact.name6',
})

/** 阶段事件的主体：材料准备（阶段 1）是你，其余阶段是 AI。 */
function phaseActorOf(data) {
  return Number(data?.phase) === 1 ? copyText('common.fact.you') : copyText('common.fact.ai')
}

/** 阶段事件的人读说法。 */
export function phaseCopyName(data) {
  const phase = Number(data?.phase)
  if (Number.isSafeInteger(phase) && PHASE_NAME_KEYS[phase] !== undefined) {
    return copyText(PHASE_NAME_KEYS[phase])
  }
  return stageLabelHuman(data?.label ?? data?.phase ?? '')
}

/** 阶段/工序 label → 用户词（样章、读材料……）。 */
function stageTextOf(label) {
  const sample = copyText('chapters.fact.goldMark')
  return stageLabelHuman(label)
    .replaceAll('最佳范例章', sample)
    .replaceAll('范例章', sample)
}

/** 转换进度的中间心跳：只滤同一份／同一轮的细碎进度，里程碑与异常照旧记。 */
const MINERU_PROGRESS_HEARTBEATS = [
  /^转换中（/,
  /^上传材料（/,
  /^下载结果（/,
  /^解压整理（/,
]

/** 暂停时真停掉了几条编排脚本（正整数，或 null＝没有这件事实）。 */
export function stoppedJobsOf(data) {
  const stopped = data?.jobsStopped
  return Number.isSafeInteger(stopped) && stopped > 0 ? stopped : null
}

/** 写作规范改动那一笔的「哪一版变了、写了几章」。 */
export function styleSpecChangeWhen(data) {
  const from = typeof data?.from === 'string' && data.from !== '' ? data.from : copyText('record.record.unreadable')
  const to = typeof data?.to === 'string' && data.to !== '' ? data.to : copyText('record.record.unreadableGone')
  const n = Number.isSafeInteger(data?.chapters) ? data.chapters : null
  return n === null
    ? copyText('record.record.styleSpecFromTo', { from, to })
    : copyText('record.record.styleSpecFromToWritten', { from, to, n })
}

/**
 * 「这一次选择没进过程记录」那句话的唯一措辞出处（落账时录进 data.text；读时没带
 * data.text 的老账也走这里）。
 */
export function questionUnrecordedText(question) {
  const asked = Array.isArray(question)
    ? question.filter((text) => typeof text === 'string' && text.trim() !== '')
    : []
  if (asked.length === 0) return copyText('record.record.questionUnrecordedNoQuestion')
  return copyText('record.record.questionUnrecordedAsked', { question: asked.join('；').slice(0, 60) })
}

const trimText = (value) => (typeof value === 'string' ? value.trim() : '')

/**
 * 账本事件 → 目录键＋槽位。
 * @param {object} event `{ type, data }`
 * @returns {{ key: string, slots: Record<string, string|number> } | null}
 */
export function processLogEntryOf(event) {
  const data = event?.data ?? {}
  switch (event?.type) {
    case 'textbook/phase-start': {
      return {
        key: 'record.record.phaseStart',
        slots: { who: phaseActorOf(data), phase: phaseCopyName(data) },
      }
    }
    case 'textbook/phase-end': {
      return {
        key: 'record.record.phaseEnd',
        slots: { who: phaseActorOf(data), phase: phaseCopyName(data) },
      }
    }
    case 'textbook/agent-start':
      return { key: 'record.record.agentStart', slots: { stage: stageTextOf(data.label) } }
    case 'textbook/agent-end':
      return { key: 'record.record.agentEnd', slots: { stage: stageTextOf(data.label) } }
    case 'textbook/gate-proposal': {
      const summary = trimText(data.summary)
      return {
        key: summary === '' ? 'record.record.proposalNoSummary' : 'record.record.proposal',
        slots: {
          g: gateHuman(data.gate),
          version: data.version ?? '',
          summary,
        },
      }
    }
    case 'textbook/gate-decision': {
      const note = trimText(data.note)
      const reasons = Array.isArray(data.reasons)
        ? data.reasons.filter((one) => typeof one === 'string' && one.trim() !== '').join('、')
        : ''
      if (data.approved === true) {
        return note === ''
          ? { key: 'record.record.gateApproved', slots: { g: gateHuman(data.gate), version: data.version ?? '' } }
          : { key: 'record.record.gateApprovedNote', slots: { g: gateHuman(data.gate), version: data.version ?? '', note } }
      }
      const base = { g: gateHuman(data.gate), version: data.version ?? '' }
      if (reasons !== '' && note !== '') {
        return { key: 'record.record.gateRejectedBoth', slots: { ...base, reasons, note } }
      }
      if (reasons !== '') return { key: 'record.record.gateRejectedReasons', slots: { ...base, reasons } }
      if (note !== '') return { key: 'record.record.gateRejectedNote', slots: { ...base, note } }
      return { key: 'record.record.gateRejected', slots: base }
    }
    case 'textbook/mineru-progress': {
      const stage = typeof data.stage === 'string' ? data.stage : ''
      if (stage === '') return null
      if (MINERU_PROGRESS_HEARTBEATS.some((re) => re.test(stage))) return null
      // 人话层只记「转成了」这一个里程碑；逐轮中间进度与逐份异常留机器诊断层。
      return stage === '完成' ? { key: 'record.record.convertProgress', slots: {} } : null
    }
    case 'textbook/rollback': {
      const note = trimText(data.note)
      return note === ''
        ? { key: 'record.record.rollback', slots: {} }
        : { key: 'record.record.rollbackNote', slots: { note } }
    }
    case 'textbook/source-added':
      return { key: 'record.record.sourceAdded', slots: { file: data.file ?? '' } }
    case 'textbook/hint':
      return { key: 'record.record.hint', slots: { text: data.text ?? '' } }
    case 'textbook/question-unrecorded': {
      const asked = Array.isArray(data.question)
        ? data.question.filter((text) => typeof text === 'string' && text.trim() !== '')
        : []
      return asked.length === 0
        ? { key: 'record.record.questionUnrecordedNoQuestion', slots: {} }
        : { key: 'record.record.questionUnrecordedAsked', slots: { question: asked.join('；').slice(0, 60) } }
    }
    case 'textbook/error':
      return {
        key: 'record.record.error',
        slots: { stage: stageTextOf(data.task), message: data.message ?? '' },
      }
    case 'textbook/quality': {
      const checks = Array.isArray(data.checks) ? data.checks : []
      const passed = checks.filter((check) => check.ok === true).length
      return { key: 'record.record.quality', slots: { passed, total: checks.length } }
    }
    case 'textbook/delivery':
      return { key: 'record.record.delivery', slots: {} }
    case 'textbook/stage-start':
      return { key: 'record.record.stageStart', slots: { stage: stageTextOf(data.label ?? data.stage ?? '') } }
    case 'textbook/progress': {
      const detail = trimText(data.detail)
      return detail === ''
        ? { key: 'record.record.progress', slots: { label: data.label ?? '' } }
        : { key: 'record.record.progressDetail', slots: { label: data.label ?? '', detail } }
    }
    case 'textbook/review':
      return {
        key: 'record.record.review',
        slots: {
          chapter: data.chapter ?? '',
          title: data.title ?? '',
          comment: data.comment ?? '',
        },
      }
    case 'textbook/ai-report':
      return { key: 'record.record.aiReport', slots: { report: data.report ?? '' } }
    case 'textbook/style-note': {
      const note = data.styleNote ?? {}
      const text = note.text ?? ''
      if (data.revoked === true) return { key: 'record.record.styleNoteRevoked', slots: { text } }
      return note.status === 'superseded'
        ? { key: 'record.record.styleNoteAddedSuperseded', slots: { text } }
        : { key: 'record.record.styleNoteAdded', slots: { text } }
    }
    case 'textbook/intervention':
      return { key: 'record.record.intervention', slots: { text: data.text ?? '' } }
    case 'textbook/intervention-done':
      return { key: 'record.record.interventionDone', slots: { text: data.text ?? '' } }
    case 'textbook/waiver': {
      const item = WAIVER_ITEMS[data.item]?.label ?? data.item ?? ''
      const note = trimText(data.userNote)
      return note === ''
        ? { key: 'record.record.waiver', slots: { item } }
        : { key: 'record.record.waiverNote', slots: { item, note } }
    }
    case 'textbook/waiver-revoke': {
      const item = WAIVER_ITEMS[data.item]?.label ?? data.item ?? ''
      return { key: 'record.record.waiverRevoke', slots: { item } }
    }
    case 'textbook/pause': {
      const stopped = stoppedJobsOf(data)
      return stopped === null
        ? { key: 'record.record.pause', slots: {} }
        : { key: 'record.record.pauseStopped', slots: {} }
    }
    case 'textbook/resume':
      return { key: 'record.record.resume', slots: {} }
    case 'textbook/outline-decision': {
      const note = trimText(data.note)
      if (data.approved === true) {
        return note === ''
          ? { key: 'record.record.outlineApproved', slots: {} }
          : { key: 'record.record.outlineApprovedNote', slots: { note } }
      }
      return note === ''
        ? { key: 'record.record.outlineRejected', slots: {} }
        : { key: 'record.record.outlineRejectedNote', slots: { note } }
    }
    case 'textbook/gold-opinion': {
      if (data.revoked === true) {
        const chapter = Number.isSafeInteger(data.chapter) ? data.chapter : null
        return chapter === null
          ? { key: 'record.record.goldOpinionRevokedNoChapter', slots: {} }
          : { key: 'record.record.goldOpinionRevoked', slots: { chapter } }
      }
      const o = data.opinion ?? {}
      const no = data.seq ?? o.id
      const hasNo = no !== undefined && no !== null && no !== ''
      const verb = GOLD_OPINION_VERB_KEY[o.kind] !== undefined ? copyText(GOLD_OPINION_VERB_KEY[o.kind]) : (o.kind ?? '')
      const wish = trimText(o.wish)
      const target = o.target ?? copyText('goldOpinion.fact.genericTarget')
      const base = { target, verb }
      if (hasNo && wish !== '') return { key: 'record.record.goldOpinion', slots: { ...base, no, wish } }
      if (hasNo) return { key: 'record.record.goldOpinionNoWish', slots: { ...base, no } }
      if (wish !== '') return { key: 'record.record.goldOpinionNoNo', slots: { ...base, wish } }
      return { key: 'record.record.goldOpinionNoNoWish', slots: base }
    }
    case 'textbook/gold-seal':
      return {
        key: 'record.record.goldSeal',
        slots: { version: data.version ?? '', count: data.count ?? 0 },
      }
    case 'textbook/gold-chapter': {
      const reason = trimText(data.reason)
      return reason === ''
        ? { key: 'record.record.goldChapter', slots: { chapter: data.chapter ?? '' } }
        : { key: 'record.record.goldChapterReason', slots: { chapter: data.chapter ?? '', reason } }
    }
    case 'textbook/chapters-review':
      return data.approved === true
        ? { key: 'record.record.chaptersReviewApproved', slots: {} }
        : { key: 'record.record.chaptersReviewRejected', slots: {} }
    case 'textbook/final-approve': {
      if (data.approved === true) return { key: 'record.record.finalApproved', slots: {} }
      const note = trimText(data.note)
      return note === ''
        ? { key: 'record.record.finalRejected', slots: {} }
        : { key: 'record.record.finalRejectedNote', slots: { note } }
    }
    case 'textbook/deep-modify': {
      const note = trimText(data.note)
      const segment = segmentHuman(data.segment)
      return note === ''
        ? { key: 'record.record.deepModify', slots: { segment } }
        : { key: 'record.record.deepModifyNote', slots: { segment, note } }
    }
    case 'textbook/deep-undo':
      return { key: 'record.record.deepUndo', slots: { segment: segmentHuman(data.segment) } }
    case 'textbook/pattern-added':
      return { key: 'record.record.patternAdded', slots: { name: data.name ?? '' } }
    case 'textbook/submit-rejected':
      return { key: 'record.record.submitRejected', slots: { reason: data.reason ?? '' } }
    case 'textbook/style-spec-change':
      return { key: 'record.record.styleSpecChange', slots: { when: styleSpecChangeWhen(data) } }
    default:
      return null
  }
}

const GOLD_OPINION_VERB_KEY = Object.freeze({
  dislike: 'goldOpinion.fact.verbDislike',
  drop: 'goldOpinion.fact.verbDrop',
  change: 'goldOpinion.fact.verbChange',
})


/**
 * 事件 → 过程记录人话行（已渲染）。返回 null 表示这一型不值得记。
 * `textbook/question-unrecorded` 带 `data.text` 时原样印（老账是它自己那一天的话）。
 */
export function processLogText(event) {
  if (event?.type === 'textbook/question-unrecorded') {
    const recorded = trimText(event.data?.text)
    if (recorded !== '') return event.data.text
  }
  const entry = processLogEntryOf(event)
  if (entry === null) return null
  return copyText(entry.key, entry.slots)
}
