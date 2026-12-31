/**
 * AFK（无人值守）下**机器自己往下走的预算**——这张表是**唯一出处**。
 *
 * ## 这一格治什么
 *
 * 2026-12-14 维护者口径：「**AFK 开着 ＝ 用户声明不介入。这一档必须能自己走到 `status:'delivered'`，
 * 中途不许出现『停下来等人点』的停点**；只有物理上不可能才允许停，而且停的时候必须把
 * 『人到底能做什么』说清。」
 *
 * 真机反证（真书 `book-mxle087e`）：AFK 自 13:12 起基本开着，**却在 10:24:03 自己停了**——
 * 「第 10 站：章级审计已到 7 轮上限，仍未通过」。而人类当时唯一做的动作是「把 `auditRoundsMax`
 * 调高一个数」——**那是机器自己能做的事**（`book-set-knobs` 早已收这一格）。⇒ 那条路当时没兑现承诺。
 *
 * ## 预算的形状（为什么只有一个文件）
 *
 * 六个停点各自要一个上界：同一站最多自己再试几次、选卡最多再派几路、
 * 定稿重拼几次、交付重拼几次、预选重选几次、卡死最多催几次；另有一类是「主 AI 结束了本轮
 * 却没动手」时的再叫醒。**全部数字只写在本文件的 {@link AFK_ESCAPE_BUDGET} 里**——判据与
 * 票面都指向这里，⛔ 不许在各处再写一份同义常量。
 *
 * 盘上账：`meta.afkEscapes = { <kind>: { <scope>: { used, budget, at, lastWhat } } }`。
 *   · `kind` 取 {@link AFK_ESCAPE} 的闭集；
 *   · `scope` 是「这一步管谁」——站号（`'7'`）／章号（`'3'`）／空串（整本书一件事）；
 *   · 重开自动跑时**整格清零**（{@link resetAfkEscapes}，与 `meta.afkRetries` 同一档口径）。
 *
 * ## 每一次自动续跑都落一条账
 *
 * 落账走**既有**事件通道 `textbook/hint`（⛔ 不新开事件类型），结构化载荷
 * `data.afkEscape = { kind, scope, attempt, budget, remaining, by: 'machine', what, detail }`：
 * 「谁代做的、做了第几次、预算还剩几次」三件都读得到，⛔ 不靠匹配中文。
 *
 * ## 窄处（照 `AGENTS.md` 的「枚举面比现实窄」纪律）
 *
 * · 预算**只压机器自己的动作**：它不判「这一站为什么没过」，也不压实内容后 AI 该不该返工——
 *   那些归各自的判据。
 * · `used` 是**累计**的：中途条件一度变好又变坏，预算不会退还（退还等于无限自转）。
 * · 账落在书夹里，**不跨书**：两本书各有一格。
 */
import { appendEvent, readMeta, updateMeta } from './engine.js'

/** `meta` 上这一格的名字（读侧／写侧唯一的字面量）。 */
export const AFK_ESCAPE_META_KEY = 'afkEscapes'

/**
 * 机器自己续跑的**种类**闭集（六个停点各归一档，另加「主 AI 结束本轮却没动手」的再叫醒；
 * 一档可以被多个停点共用，见票面那张表）。
 */
export const AFK_ESCAPE = Object.freeze({
  /** 同一站驳回次数越过 `AFK_REJECT_LIMIT` ⇒ 隔一会儿再看一次（条件齐了就重试）。 */
  STATION_RETRY: 'station-retry',
  /** 第 7 站选卡：规定路数都不过 ⇒ 再派几路。 */
  PATTERN_RESELECT: 'pattern-reselect',
  /** 第 9 站范例章定稿没过 ⇒ 机器重拼一次再定。 */
  GOLD_RETRY: 'gold-retry',
  /** 第 11 站交付那一刻重算红 ⇒ 机器把成品按各章正文重拼一次再交。 */
  DELIVERY_REPAIR: 'delivery-repair',
  /** 第 5 关按预选体裁落实没过 ⇒ 从体式库里换一个落得了地的。 */
  PRESET_RESELECT: 'preset-reselect',
  /** 催过之后仍没进展 ⇒ 再催（窗口拉长），催满才停。 */
  STALL_NUDGE: 'stall-nudge',
  /** 主 AI 结束了本轮却没有动手 ⇒ 按既有交办再叫醒它一次（有界，⛔ 不自动重派）。 */
  NO_ACTION_WAKE: 'no-action-wake',
})

/**
 * **预算的唯一出处**：每个 `kind` 最多许机器自己走几步。
 *
 * ⚠️ 这些是**实现选择**，不是宿主限制：取值口径是「够把一次常见的瞬态挡住，又不会无限自转」。
 * 调大／调小只改这一张表（判据从这张表读，⛔ 不写死第二份）。
 */
export const AFK_ESCAPE_BUDGET = Object.freeze({
  [AFK_ESCAPE.STATION_RETRY]: 2,
  [AFK_ESCAPE.PATTERN_RESELECT]: 2,
  [AFK_ESCAPE.GOLD_RETRY]: 2,
  [AFK_ESCAPE.DELIVERY_REPAIR]: 2,
  [AFK_ESCAPE.PRESET_RESELECT]: 1,
  [AFK_ESCAPE.STALL_NUDGE]: 3,
  [AFK_ESCAPE.NO_ACTION_WAKE]: 2,
})

/**
 * 每一种「机器试的是什么」的人话（停下来的文案要能说出「机器已经自己试过几次、试的是什么」，
 * 那句「试的是什么」只有这一份）。
 */
const TRIED_TEXT = Object.freeze({
  [AFK_ESCAPE.STATION_RETRY]: '隔一会儿再看一次这一站，条件齐了就重试',
  [AFK_ESCAPE.PATTERN_RESELECT]: '重新派一路选卡小助手',
  [AFK_ESCAPE.GOLD_RETRY]: '让机器按分片重拼一次范例章再定稿',
  [AFK_ESCAPE.DELIVERY_REPAIR]: '把成品按各章正文重拼一次再交一次',
  [AFK_ESCAPE.PRESET_RESELECT]: '从体式库里换一个落得了地的体裁',
  [AFK_ESCAPE.STALL_NUDGE]: '催 AI 一次',
  [AFK_ESCAPE.NO_ACTION_WAKE]: '再叫醒一次结束了本轮却没动手的主 AI',
})

/**
 * 每一种「预算用完、必须停下来时，人到底能做什么」的人话（停的文案里那半句的唯一出处）。
 */
const NEXT_STEP_TEXT = Object.freeze({
  [AFK_ESCAPE.STATION_RETRY]: '按上面那条账点名的缺件补上，再重新打开自动跑',
  [AFK_ESCAPE.PATTERN_RESELECT]: '在第 7 站这一屏看着改写组合，或按「重做这一站」让它重新选',
  [AFK_ESCAPE.GOLD_RETRY]: '看范例章的正文／写作规范／检查记录哪一份不在盘上，补齐后重新打开自动跑',
  [AFK_ESCAPE.DELIVERY_REPAIR]: '按上面点名的几项改好，再交一次终检',
  [AFK_ESCAPE.PRESET_RESELECT]: '在站 1 重选一个能落地的体裁（或关掉自动跑，自己拍这一关）',
  [AFK_ESCAPE.STALL_NUDGE]: '看这本书卡在哪儿（上面那条账点过名），处理好再重新打开自动跑',
  [AFK_ESCAPE.NO_ACTION_WAKE]: '看这一站缺什么，让主 AI 按上一条派单把这一站做完，或重新打开自动跑',
})

/** 一种 `kind` 的预算（⛔ 调用方不自己写数字；表里没有就是 0，等于「这一类不许机器自己走」）。 */
export function afkEscapeBudgetOf(kind) {
  const value = AFK_ESCAPE_BUDGET[String(kind)]
  return Number.isSafeInteger(value) && value > 0 ? value : 0
}

/** 这一格（形状不对 ⇒ 空对象：坏格子不当「已经用过」也不当「还能用」之外的任何东西）。 */
function rowsOf(meta) {
  const raw = meta?.[AFK_ESCAPE_META_KEY]
  return raw !== null && typeof raw === 'object' && Array.isArray(raw) === false ? raw : {}
}

/** 某一 `kind`／`scope` 的格子读数（⛔ 不改任何状态）。 */
function rowOf(meta, kind, scope) {
  const row = rowsOf(meta)?.[String(kind)]?.[String(scope ?? '')]
  const used = Number(row?.used)
  return {
    used: Number.isSafeInteger(used) && used > 0 ? used : 0,
    budget: afkEscapeBudgetOf(kind),
    lastWhat: typeof row?.lastWhat === 'string' ? row.lastWhat : '',
  }
}

/**
 * 只读：这一类／这一步还剩几次。
 *
 * @param {object|null} meta 书的账本
 * @param {string} kind {@link AFK_ESCAPE} 的取值
 * @param {string|number} [scope] 站号／章号；整本书一件事就省略
 * @returns {{used: number, budget: number, remaining: number}}
 */
export function afkEscapeReading(meta, kind, scope = '') {
  const row = rowOf(meta, kind, scope)
  return { used: row.used, budget: row.budget, remaining: Math.max(0, row.budget - row.used) }
}

/**
 * 花一次预算：还有余额就 `used += 1` 并**落一条账**；余额用尽则**一个字节都不写**。
 *
 * ⚠️ 调用方必须在「机器真的做了那一步」之后／同时调它——它不替调用方判断条件是否成熟，
 * 只记账与限界（判据是调用方那一格的事）。
 *
 * @param {string} projectId
 * @param {string} kind {@link AFK_ESCAPE} 的取值
 * @param {object} [input]
 * @param {string|number} [input.scope] 站号／章号；整本书一件事就省略
 * @param {string} [input.what] 这一次机器具体做了什么（进账本正文；省略用那一类的人话）
 * @param {string} [input.detail] 现场细节（为什么走到这一步）
 * @returns {{allowed: boolean, used: number, budget: number, remaining: number, attempt: number}}
 *   `allowed:false` ＝ 预算已用完（这一次不记账、不改盘）
 */
export function spendAfkEscape(projectId, kind, { scope = '', what = '', detail = '' } = {}) {
  const key = String(kind)
  const scopeKey = String(scope ?? '')
  const budget = afkEscapeBudgetOf(key)
  let snapshot = { allowed: false, used: 0, budget, remaining: 0, attempt: 0 }
  if (budget <= 0) return snapshot
  const meta = readMeta(projectId)
  if (meta === null) return snapshot
  const current = rowOf(meta, key, scopeKey)
  if (current.used >= budget) {
    return { allowed: false, used: current.used, budget, remaining: 0, attempt: current.used }
  }
  const attempt = current.used + 1
  const remaining = budget - attempt
  const action = String(what ?? '').trim() === '' ? TRIED_TEXT[key] : String(what).trim()
  updateMeta(projectId, (state) => {
    const rows = rowsOf(state)
    const group = rows[key] !== null && typeof rows[key] === 'object' && Array.isArray(rows[key]) === false
      ? rows[key]
      : {}
    state[AFK_ESCAPE_META_KEY] = {
      ...rows,
      [key]: {
        ...group,
        [scopeKey]: { used: attempt, budget, at: Date.now(), lastWhat: action },
      },
    }
  })
  appendEvent(projectId, 'textbook/hint', {
    text: `🤖 自动跑自己往下走了一步（第 ${attempt} 次，本类最多 ${budget} 次、还剩 ${remaining} 次）：`
      + `${action}。这一步是机器代做的，不需要你点任何键。`
      + (String(detail ?? '').trim() === '' ? '' : `（因为：${String(detail).trim()}）`),
    afkEscape: {
      kind: key,
      scope: scopeKey,
      attempt,
      budget,
      remaining,
      by: 'machine',
      what: action,
      detail: String(detail ?? ''),
    },
  })
  snapshot = { allowed: true, used: attempt, budget, remaining, attempt }
  return snapshot
}

/**
 * 重开自动跑时整格清零（与 `meta.afkRetries` 同一档：那是「这一次自动跑里机器试了几次」）。
 *
 * @param {string} projectId
 */
export function resetAfkEscapes(projectId) {
  updateMeta(projectId, (state) => { delete state[AFK_ESCAPE_META_KEY] })
}

/**
 * 预算用完时的**停因**（人话）：「机器已经自己试过 N 次、试的是什么、现在需要你做什么」三件齐。
 *
 * @param {object} input
 * @param {string} input.kind 哪一类预算
 * @param {number} input.used 已经试过几次
 * @param {number} [input.budget] 上界（省略读表）
 * @param {string} [input.why] 为什么这次没成（现场细节，通常就是各站自己的那句话）
 * @returns {string}
 */
export function afkEscapeStopReason({ kind, used, budget = undefined, why = '' }) {
  const key = String(kind)
  const cap = Number.isSafeInteger(budget) && budget > 0 ? budget : afkEscapeBudgetOf(key)
  const times = Number.isSafeInteger(used) && used > 0 ? used : 0
  const tried = TRIED_TEXT[key] ?? '自己试了几次'
  const next = NEXT_STEP_TEXT[key] ?? '看一眼这一站缺什么，补齐之后重新打开自动跑'
  const whyText = String(why ?? '').trim().replace(/[。．！!？?]+$/u, '')
  // `used === 0` 也是合法的一档（例如本书的上限一开始就已是实现上界、一次都调不动）：
  // 这时说「试过 0 次」是假话，如实说「这一条自动兜底用不上」。
  const head = times <= 0
    ? `机器这一条自动兜底用不上（${tried}：${cap <= 0 ? '这一类没开预算' : '没有可用的余地'}）`
    : `机器已经自己试过 ${times} 次（每次${tried}，上限 ${cap} 次），都没成`
  return head
    + (whyText === '' ? '' : `：${whyText}`)
    + `——接下来需要你：${next}`
}

/**
 * 某一种 `kind` 的「接下来需要你做什么」那句（停的文案之外，别的调用点要用同一份口径）。
 *
 * @param {string} kind
 * @returns {string}
 */
export function afkEscapeNextStepText(kind) {
  return NEXT_STEP_TEXT[String(kind)] ?? '看一眼这一站缺什么，补齐之后重新打开自动跑'
}

/**
 * 某一种 `kind` 的「机器试的是什么」那句（判据与文案共用一份；⛔ 不许调用方各写一份）。
 *
 * @param {string} kind
 * @returns {string}
 */
export function afkEscapeTriedText(kind) {
  return TRIED_TEXT[String(kind)] ?? '自己试了几次'
}
