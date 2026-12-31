/**
 * 产品侧 · 单一 campaign deadline 的读取与取小（无人值守 trial 的 deadline 传播）
 *
 * eval 实例启动时通过环境变量 `TEXTBOOK_DEADLINE_AT=<epoch ms>` 把整趟硬预算交给产品；
 * **未设／非法值 ⇒ 全部函数退回配置常量**（正常有人模式行为一字不变）。
 *
 * 传递的是**绝对** `deadlineAt` 而不是 `remainingMs`：等待点每次现算
 * `remaining = deadlineAt - now()`，避免经过多次调用后剩余时间被重复扣减。
 */

/** eval 隔离实例注入的环境变量名。 */
export const TRIAL_DEADLINE_ENV = 'TEXTBOOK_DEADLINE_AT'

/**
 * 解析 deadline 值：只认正的安全整数（数字或纯数字字符串）；其余一律 `null`（当作未设）。
 * @param {unknown} value
 * @returns {number|null}
 */
export function parseTrialDeadline(value) {
  if (typeof value === 'number') return Number.isSafeInteger(value) && value > 0 ? value : null
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  if (!/^\d+$/.test(trimmed)) return null
  const parsed = Number(trimmed)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : null
}

/** 当前进程的 trial deadline（每次现读 env；未设／非法回 `null`）。 */
export function trialDeadlineAt(env = process.env) {
  return parseTrialDeadline(env?.[TRIAL_DEADLINE_ENV])
}

/** 剩余毫秒；未设 deadline 回 `null`，已过回 0（⛔ 负数）。 */
export function remainingTrialMs({ env = process.env, now = Date.now, deadlineAt = null } = {}) {
  const deadline = parseTrialDeadline(deadlineAt) ?? trialDeadlineAt(env)
  if (deadline === null) return null
  return Math.max(0, deadline - now())
}

/**
 * 一次等待的**有效上限**：`min(configuredMs, deadlineAt - now - reserveMs)`。
 * 未设 deadline ⇒ `ms === configuredMs` 且 `cappedBy:'configured'`（调用方无需分支）。
 *
 * @param {number} configuredMs
 * @param {{env?: Record<string,string|undefined>, now?: () => number, deadlineAt?: unknown,
 *   reserveMs?: number}} [options]
 * @returns {{configuredMs: number, ms: number, cappedBy: 'deadline'|'configured', deadlineAt: number|null,
 *   remainingMs: number|null}}
 */
export function effectiveWaitOf(configuredMs, { env = process.env, now = Date.now, deadlineAt = null, reserveMs = 0 } = {}) {
  const configured = Number.isFinite(configuredMs) && configuredMs >= 0 ? configuredMs : 0
  const deadline = parseTrialDeadline(deadlineAt) ?? trialDeadlineAt(env)
  if (deadline === null) {
    return { configuredMs: configured, ms: configured, cappedBy: 'configured', deadlineAt: null, remainingMs: null }
  }
  const clock = now()
  const remainingMs = Math.max(0, deadline - clock)
  const cappedMs = Math.max(0, deadline - clock - Math.max(0, reserveMs))
  if (cappedMs < configured) {
    return { configuredMs: configured, ms: cappedMs, cappedBy: 'deadline', deadlineAt: deadline, remainingMs }
  }
  return { configuredMs: configured, ms: configured, cappedBy: 'configured', deadlineAt: deadline, remainingMs }
}

/**
 * 派单／子会话 prompt 末尾的**咨询性**截止行；未设 deadline 回 `null`（prompt 原样）。
 * 只是提醒，⛔ 不是取消机制——取消靠父侧 timer（`dispose()`／`interrupt()`）。
 *
 * @param {{env?: Record<string,string|undefined>, now?: () => number, deadlineAt?: unknown}} [options]
 * @returns {string|null}
 */
export function deadlineAdvisoryOf({ env = process.env, now = Date.now, deadlineAt = null } = {}) {
  const deadline = parseTrialDeadline(deadlineAt) ?? trialDeadlineAt(env)
  if (deadline === null) return null
  const remainingMs = Math.max(0, deadline - now())
  const iso = new Date(deadline).toISOString()
  return `⏳ 本趟硬预算截止 ${iso}（epoch ms ${deadline}，剩余约 ${Math.ceil(remainingMs / 1000)} 秒）；到点会被取消，请优先收口已有产物。`
}

/** 把截止行附到 prompt 末尾（幂等：已经带同一 epoch ms 的不重复加）；未设 deadline 原样返回。 */
export function appendDeadlineAdvisory(prompt, options = {}) {
  if (typeof prompt !== 'string') return prompt
  const advisory = deadlineAdvisoryOf(options)
  if (advisory === null) return prompt
  const deadline = parseTrialDeadline(options.deadlineAt) ?? trialDeadlineAt(options.env ?? process.env)
  if (prompt.includes(`epoch ms ${deadline}`)) return prompt
  return `${prompt}\n\n${advisory}`
}
