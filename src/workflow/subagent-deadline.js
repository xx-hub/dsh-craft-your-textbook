/**
 * 产品侧 · 子会话的 deadline 跟踪与取消（无人值守 trial 的 deadline 传播）
 *
 * 宿主 `startActivation`／`sendMessage` 都没有「子代理寿命 deadline」参数：`signal` 只覆盖
 * 入队握手（`Cancellation before publication; callers own later cancellation through dispose`）。
 * 所以这里在父进程里按绝对 `TEXTBOOK_DEADLINE_AT` 自己 arm 一个 timer：
 *
 * - 有 `started` handle 且带 `dispose()` ⇒ 到点 `dispose()`（精确取消这一次 activation）；
 * - 没有 handle（冷恢复 `sendMessage` 的 childId／只拿到 childId）但父 Agent 活着 ⇒
 *   `ctx.subagents.interrupt(childId, { kind: 'ancestor', agent: parent })`；
 * - 两者都做不到 ⇒ 只能靠 prompt 里的咨询性截止行，记录 `stoppedVia:'prompt-only'`。
 *
 * 每次到点取消都回调 `onCapped({ cappedBy:'deadline', stoppedVia, label, deadlineAt, at })`，
 * 由调用方落成书账本证据（⛔ 不在 `childId` 写进任何用户可见事件）。
 *
 * ⚠️ `interrupt` 只停当前轮、不释放 activation/容量；trial 收尾仍由外层停实例兜底。
 * ⚠️ 未设 `TEXTBOOK_DEADLINE_AT` 时 `track()` 直接回 `null`，不 arm 任何 timer、行为不变。
 */
import { appendDeadlineAdvisory, parseTrialDeadline, trialDeadlineAt } from './deadline.js'

/**
 * 建一个 tracker（可注入时钟／定时器；生产用下面的默认单例）。
 *
 * @param {{env?: Record<string,string|undefined>, now?: () => number,
 *   setTimeoutImpl?: Function, clearTimeoutImpl?: Function}} [options]
 */
export function createSubagentDeadlineTracker({
  env = process.env,
  now = Date.now,
  setTimeoutImpl = setTimeout,
  clearTimeoutImpl = clearTimeout,
} = {}) {
  const entries = new Map()

  const forget = (id, entry) => {
    const current = entries.get(id)
    if (current === entry) {
      if (current.timer !== null) {
        try { clearTimeoutImpl(current.timer) } catch { /* 清表失败不影响取消判定 */ }
      }
      entries.delete(id)
    }
  }

  const fire = (entry) => {
    if (entry.fired) return
    entry.fired = true
    let stoppedVia = 'prompt-only'
    if (entry.started !== null && entry.started !== undefined && typeof entry.started.dispose === 'function') {
      stoppedVia = 'host-dispose'
      try {
        Promise.resolve(entry.started.dispose()).catch(() => { /* teardown 失败由宿主报，不拖垮派单 */ })
      } catch { /* 同步抛同样吞掉 */ }
    } else if (typeof entry.childId === 'string' && entry.childId !== ''
      && entry.parent !== null && entry.parent !== undefined
      && typeof entry.ctx?.subagents?.interrupt === 'function') {
      stoppedVia = 'host-interrupt'
      try {
        entry.ctx.subagents.interrupt(entry.childId, { kind: 'ancestor', agent: entry.parent })
      } catch { /* 非祖先／目标已结束：留给外层收尾 */ }
    }
    const record = {
      cappedBy: 'deadline',
      stoppedVia,
      label: entry.label ?? null,
      deadlineAt: entry.deadlineAt,
      at: now(),
    }
    entries.delete(entry.id)
    if (typeof entry.onCapped === 'function') {
      try { entry.onCapped(record) } catch { /* 落账失败不影响取消 */ }
    }
  }

  return {
    /**
     * 跟踪一次子会话。未设 deadline ⇒ `null`。
     * @param {{ctx?: object, started?: object|null, childId?: string|null, parent?: object|null,
     *   label?: string|null, key?: string|null, deadlineAt?: unknown,
     *   onCapped?: (record: object) => void}} input
     */
    track({
      ctx = null,
      started = null,
      childId = null,
      parent = null,
      label = null,
      key = null,
      deadlineAt = null,
      onCapped = null,
    } = {}) {
      const deadline = parseTrialDeadline(deadlineAt) ?? trialDeadlineAt(env)
      if (deadline === null) return null
      const id = key ?? (typeof childId === 'string' && childId !== '' ? childId : label) ?? `subagent-${entries.size + 1}`
      if (entries.has(id)) return entries.get(id)
      const entry = {
        id,
        ctx,
        started,
        childId: typeof childId === 'string' && childId !== '' ? childId : null,
        parent,
        label,
        deadlineAt: deadline,
        onCapped,
        fired: false,
        timer: null,
      }
      entries.set(id, entry)
      const remaining = Math.max(0, deadline - now())
      entry.timer = setTimeoutImpl(() => { fire(entry) }, remaining)
      if (typeof entry.timer?.unref === 'function') entry.timer.unref()
      // 结算后不再需要取消：清表（不触发 onCapped）。
      if (started !== null && started !== undefined && started.result !== null
        && started.result !== undefined && typeof started.result.then === 'function') {
        const settle = () => { forget(id, entry) }
        Promise.resolve(started.result).then(settle, settle).catch(() => { /* 结算钩子内务 */ })
      }
      return entry
    },
    /** 取消一个跟踪（例如收尾时）；不触发 onCapped。 */
    forget(id) {
      const entry = entries.get(id)
      if (entry !== undefined) forget(id, entry)
    },
    /** 清空全部跟踪；测试收尾用。 */
    dispose() {
      for (const entry of entries.values()) {
        if (entry.timer !== null) {
          try { clearTimeoutImpl(entry.timer) } catch { /* ignore */ }
        }
      }
      entries.clear()
    },
    pending() { return entries.size },
  }
}

/** 生产默认 tracker（跟随 `process.env.TEXTBOOK_DEADLINE_AT`）。 */
export const defaultSubagentDeadlineTracker = createSubagentDeadlineTracker()

/** 给派单／冷恢复 prompt 追加咨询性截止行（未设 deadline 时原样返回）。 */
export function promptWithDeadline(prompt, options = {}) {
  return appendDeadlineAdvisory(prompt, options)
}
