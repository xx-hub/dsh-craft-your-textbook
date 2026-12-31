/**
 * `/textbook/projects` 回包的**本会话视图**：可用书归「可发现 / 可选作当前书」那一格，
 * 不可用书桩归「本会话自己的失效信号」那一格。
 *
 * 为什么需要这一层（2026-12-27 真机：会话 `session-f2c18341-…` 停在加载态）：
 * registry 里一条目录已不在的 `demo-mxvdj7o4` 被旧 `listProjects` 当成**所有会话**的
 * `projects[0]` 下发；工作台按发现顺序把它当当前书去读 `/textbook/events`，回
 * `409 书夹不在：demo-mxvdj7o4（not-found）`。那条桩没有归属，根本不该进入任何会话的
 * 发现列表。
 *
 * 判据只住这一处（服务端路由、投影、agent-tool 共用）：
 * · **可发现列表只含可用书**（没有 `unavailable` 的条目）；
 * · 不可用书桩只有**明确带着本会话 `session`** 时才进入本会话视图；
 *   `session` 缺失／为 `null`（旧形状）或指向别的会话 ⇒ 不进本会话发现列表，也不产生失效信号。
 *
 * 服务端 `listProjects` 现在只为书夹读不出的条目保留登记时的归属（registry 行里的 `session`）；
 * 读得出来的书仍以书夹内 `meta.session` 为归属唯一出处。两处口径在服务端汇合后才下发。
 */
import { isPlainObject } from './plain-object.js'

/** 本会话的可发现书：只留可用条目（不可用桩不是书）。 */
export function selectableProjects(payload) {
  const source = isPlainObject(payload) && Array.isArray(payload.projects) ? payload.projects : []
  return source.filter((entry) => isPlainObject(entry)
    && typeof entry.id === 'string' && entry.id !== ''
    && (entry.unavailable === undefined || entry.unavailable === null))
}

/** 本会话自己的不可用书桩：只认明确归本会话的，去重后按出现顺序给出。 */
export function ownUnavailableProjects(payload, sessionId) {
  if (!isPlainObject(payload)) return []
  const out = []
  const seen = new Set()
  const candidates = [
    ...(Array.isArray(payload.unavailableProjects) ? payload.unavailableProjects : []),
    ...(Array.isArray(payload.projects) ? payload.projects : []),
  ]
  for (const entry of candidates) {
    if (!isPlainObject(entry) || typeof entry.id !== 'string' || entry.id === '') continue
    if (!isPlainObject(entry.unavailable)) continue
    if (entry.session !== sessionId || seen.has(entry.id)) continue
    seen.add(entry.id)
    out.push(entry)
  }
  return out
}

/** 失效桩的机器状态 → 投影的身份信号 kind（`missing` 走 not-found，其余是「书夹不可用」）。 */
export function unavailableIdentityKind(unavailable) {
  return unavailable?.state === 'missing' ? 'not-found' : 'unavailable'
}

/** 失效桩的机器状态 → 给用户／AI 看的中文档名（两档只在这里翻译一次）。 */
export function unavailableStateLabel(unavailable) {
  return unavailable?.state === 'missing' ? '书夹不在' : '书夹不可用'
}
