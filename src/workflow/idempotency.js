/**
 * 造书工作台 · 写动作幂等键与 durable 重放记录
 *
 * ## 这一层是什么
 *
 * 给会改状态的动作边界（`POST /textbook/action` 与 `POST /textbook/question`）一个统一请求键：
 * 请求可带 `idempotencyKey`（body）或 `Idempotency-Key`（header）。服务端把每个 key 的
 * `pending → done` 两阶段记录追加到 `$DSH_HOME/textbook/state/idempotency.jsonl`（每行一条、
 * `fsync` 后返回）：
 *
 * - 同 key 同 body（按规范化 JSON 的 sha256 比对，**不含** key 字段本身）且已完成 ⇒ 重放首次结果；
 * - 同 key 不同 body ⇒ `409 IDEMPOTENCY_CONFLICT`；
 * - 同 key 仍在处理中 ⇒ `409 IDEMPOTENCY_IN_FLIGHT`（不盲执行第二遍）；
 * - 不带 key ⇒ 调用方完全绕过本层，旧行为与自然键保护（`gate+version`、question key 等）原样保留。
 *
 * ## 为什么记录不放进 `书.json`／书夹
 *
 * 书夹四层准入对 `过程/` 只认账本／记录／存档／登记，塞新文件会把书夹形状判红；`书.json` 会被
 * 回退快照整份换掉，也会被 `book-delete`／改名搬走。动作边界还包括 `book-create`（此刻还没有书）
 * 与 `book-delete`（做完书就没了），所以记录落在 home 级 state 文件，按 key 全局去重；书号（project id）
 * 记在记录里并可对账。窄处：换一个 DSH_HOME 不认旧 key；TTL／清理不在本票范围。
 *
 * ## 与账本的边界
 *
 * `done` 记录带 `ledgerSeq`（完成后账本末条 seq，无账本时为 null），供调用方与账本对账；
 * 本模块不写账本、不碰 meta，也不替代任何业务自然键保护。
 */
import { closeSync, existsSync, fsyncSync, mkdirSync, openSync, readFileSync, truncateSync, writeSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { dirname, join } from 'node:path'

import { isPlainObject } from '../plain-object.js'
import { dshHome } from './engine/paths.js'

/** 持久化记录文件名（落在 `$DSH_HOME/textbook/state/` 下）。 */
export const IDEMPOTENCY_FILE_NAME = 'idempotency.jsonl'

/** 对外错误码（写进 409/400 回包的 `code` 字段，也供驱动折成报告证据 token）。 */
export const IDEMPOTENCY_CODES = Object.freeze({
  invalid: 'INVALID_IDEMPOTENCY_KEY',
  conflict: 'IDEMPOTENCY_CONFLICT',
  inFlight: 'IDEMPOTENCY_IN_FLIGHT',
})

const MAX_KEY_LENGTH = 200

/** 记录文件路径（只算路径；目录在第一次追加时按需创建）。 */
export function idempotencyStorePath() {
  return join(dshHome(), 'textbook', 'state', IDEMPOTENCY_FILE_NAME)
}

/** 大小写不敏感地读一个 header（Node 的 `req.headers` 已是小写，测试夹具可能给混合大小写）。 */
function headerValue(headers, name) {
  if (headers === null || typeof headers !== 'object') return null
  const wanted = name.toLowerCase()
  for (const [key, value] of Object.entries(headers)) {
    if (String(key).toLowerCase() !== wanted) continue
    if (Array.isArray(value)) return value.length > 0 ? String(value[0]) : null
    return value === undefined || value === null ? null : String(value)
  }
  return null
}

function normalizeKey(value) {
  if (value === undefined || value === null) return { key: null }
  if (typeof value !== 'string') return { key: null, error: 'idempotencyKey 必须是字符串' }
  const trimmed = value.trim()
  if (trimmed === '') return { key: null, error: 'idempotencyKey 不能为空' }
  if (trimmed.length > MAX_KEY_LENGTH) {
    return { key: null, error: `idempotencyKey 不能超过 ${MAX_KEY_LENGTH} 字符` }
  }
  if (/[\r\n]/.test(trimmed)) return { key: null, error: 'idempotencyKey 不能包含换行' }
  return { key: trimmed }
}

/**
 * 解析一次请求的幂等键：header `Idempotency-Key` 或 body `idempotencyKey`。
 * 两处都给且不同、或值非法 ⇒ `{ key: null, error }`（调用方回 400）。
 * @returns {{key: string|null, error?: string}}
 */
export function resolveIdempotencyKey(req, body) {
  const fromHeader = normalizeKey(headerValue(req?.headers, 'idempotency-key'))
  const rawBody = isPlainObject(body) ? body.idempotencyKey : undefined
  const fromBody = normalizeKey(rawBody)
  if (fromHeader.error !== undefined) return { key: null, error: `header Idempotency-Key 非法：${fromHeader.error}` }
  if (fromBody.error !== undefined) return { key: null, error: `body idempotencyKey 非法：${fromBody.error}` }
  if (fromHeader.key !== null && fromBody.key !== null && fromHeader.key !== fromBody.key) {
    return { key: null, error: 'header Idempotency-Key 与 body idempotencyKey 不一致' }
  }
  return { key: fromHeader.key ?? fromBody.key }
}

/** 去掉 body 里的 `idempotencyKey`（动作实现看到的请求体与加 key 之前逐字相同）。 */
export function withoutIdempotencyKey(body) {
  if (!isPlainObject(body)) return body
  if (!Object.hasOwn(body, 'idempotencyKey')) return body
  const copy = { ...body }
  delete copy.idempotencyKey
  return copy
}

/** 规范化 JSON：对象键排序，保证同一逻辑 body 不同键序得到同一 hash。 */
function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value !== null && typeof value === 'object') {
    const out = {}
    for (const key of Object.keys(value).sort()) {
      if (value[key] === undefined) continue
      out[key] = canonicalize(value[key])
    }
    return out
  }
  return value
}

/** 请求体（去掉 key 后）的稳定请求指纹；路由也进 hash，避免 action／question 同 key 混用。 */
export function idempotencyRequestHash(route, body) {
  const digest = createHash('sha256')
    .update(JSON.stringify(canonicalize({ route, body: body === undefined ? null : body })), 'utf8')
    .digest('hex')
  return `sha256:${digest}`
}

function readStoreText(path) {
  if (!existsSync(path)) return null
  try {
    return readFileSync(path, 'utf8')
  } catch (error) {
    throw new Error(`幂等记录读不出：${path}：${String(error)}`)
  }
}

/**
 * 解析 store 文本。**末尾 torn line**（崩溃留下的未完成半行）跳过并记入 `tornTail`，
 * 后续 append 前会截断它；**中间坏行**仍 fail-closed 抛错（不能静默丢已处理 key）。
 */
function parseStoreText(text, path) {
  const records = new Map()
  let tornTail = false
  const lines = text.split('\n')
  const nonEmpty = []
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].trim() !== '') nonEmpty.push(index)
  }
  const lastIndex = nonEmpty.length === 0 ? -1 : nonEmpty[nonEmpty.length - 1]
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index]
    if (line.trim() === '') continue
    let record
    try {
      record = JSON.parse(line)
    } catch {
      if (index === lastIndex) {
        tornTail = true
        continue
      }
      throw new Error(`幂等记录损坏（第 ${index + 1} 行）：${path}`)
    }
    if (record === null || typeof record !== 'object' || Array.isArray(record)) {
      if (index === lastIndex) { tornTail = true; continue }
      throw new Error(`幂等记录损坏（第 ${index + 1} 行）：${path}`)
    }
    if (typeof record.key !== 'string') continue
    records.set(record.key, record)
  }
  return { records, tornTail }
}

function readRecords() {
  const path = idempotencyStorePath()
  const text = readStoreText(path)
  if (text === null) return new Map()
  return parseStoreText(text, path).records
}

/**
 * append 前把末尾 torn 字节截到最后一个完整合法行之后，返回被截掉的字节数。
 * 只有末尾 torn 才截；中间损坏不碰（readRecords 已 fail-closed）。
 */
function repairTornTail(path) {
  const text = readStoreText(path)
  if (text === null || text === '') return 0
  const lines = text.split('\n')
  let nonEmptyLast = -1
  for (let index = 0; index < lines.length; index += 1) {
    if (lines[index].trim() !== '') nonEmptyLast = index
  }
  if (nonEmptyLast === -1) return 0
  const hasTrailingNewline = text.endsWith('\n')
  let tailValid = false
  try {
    const parsed = JSON.parse(lines[nonEmptyLast])
    tailValid = isPlainObject(parsed)
  } catch { tailValid = false }
  if (tailValid && hasTrailingNewline) return 0
  if (tailValid && !hasTrailingNewline) {
    // 完整一行只是少了换行：补一枚换行再 append，不丢这条记录。
    const fd = openSync(path, 'a')
    try { writeSync(fd, '\n'); fsyncSync(fd) } finally { closeSync(fd) }
    return 0
  }
  // 末尾行不是合法 JSON（torn tail）：截到最后一个完整合法行之后。
  let validEnd = 0
  let offset = 0
  for (let index = 0; index <= nonEmptyLast; index += 1) {
    const line = lines[index]
    const lineBytes = Buffer.byteLength(line, 'utf8') + 1
    if (line.trim() === '') { offset += lineBytes; continue }
    let ok = false
    try {
      const parsed = JSON.parse(line)
      ok = isPlainObject(parsed)
    } catch { ok = false }
    if (!ok) break
    validEnd = offset + lineBytes
    offset += lineBytes
  }
  const total = Buffer.byteLength(text, 'utf8')
  if (validEnd >= total) return 0
  truncateSync(path, validEnd)
  return total - validEnd
}

function appendRecord(record) {
  const path = idempotencyStorePath()
  mkdirSync(dirname(path), { recursive: true })
  const repairedBytes = repairTornTail(path)
  const fd = openSync(path, 'a')
  try {
    if (repairedBytes > 0) {
      writeSync(fd, `${JSON.stringify({
        type: 'idempotency-torn-tail-repaired',
        skippedBytes: repairedBytes,
        repairedAt: Date.now(),
      })}\n`)
    }
    writeSync(fd, `${JSON.stringify(record)}\n`)
    fsyncSync(fd)
  } finally {
    closeSync(fd)
  }
}

/**
 * 尝试占用一个 key（同步完成：读文件 → 追加 pending → 返回，中间没有任何 await）。
 *
 * 返回三档：
 * - `{kind:'pending', requestHash}`：首次见到这个 key，调用方执行动作后必须调 {@link completeIdempotency}；
 * - `{kind:'replay', record}`：同 key 同 body 已完成 ⇒ 直接回首次结果，不再执行动作；
 * - `{kind:'conflict', code, message}`：同 key 不同 body 或仍在处理中 ⇒ 409。
 *
 * @param {{key:string, route:string, action?:string|null, project?:string|null, body:unknown}} input
 */
export function beginIdempotency({ key, route, action = null, project = null, body }) {
  const requestHash = idempotencyRequestHash(route, body)
  const existing = readRecords().get(key)
  if (existing !== undefined) {
    if (existing.requestHash !== requestHash) {
      return {
        kind: 'conflict',
        code: IDEMPOTENCY_CODES.conflict,
        message: '同 idempotencyKey 已用于不同的请求体（拒绝执行，不改状态）',
      }
    }
    if (existing.state === 'pending') {
      return {
        kind: 'conflict',
        code: IDEMPOTENCY_CODES.inFlight,
        message: '同 idempotencyKey 的请求仍在处理中（拒绝并发执行第二遍）',
      }
    }
    if (existing.state === 'done') return { kind: 'replay', record: existing }
    return {
      kind: 'conflict',
      code: IDEMPOTENCY_CODES.conflict,
      message: `同 idempotencyKey 的记录处于未知状态：${String(existing.state)}`,
    }
  }
  const record = {
    key,
    route,
    action,
    project,
    requestHash,
    state: 'pending',
    createdAt: Date.now(),
    ledgerSeq: null,
  }
  appendRecord(record)
  return { kind: 'pending', requestHash, record }
}

/** 动作完成后写入 `done` 记录（含首次回包与账本末条 seq），供重放与对账。 */
export function completeIdempotency({
  key,
  route,
  action = null,
  project = null,
  requestHash,
  status,
  response,
  ledgerSeq = null,
}) {
  const existing = readRecords().get(key)
  const createdAt = typeof existing?.createdAt === 'number' ? existing.createdAt : Date.now()
  const record = {
    key,
    route,
    action,
    project,
    requestHash,
    state: 'done',
    status,
    response: response === undefined ? null : response,
    ledgerSeq: Number.isSafeInteger(ledgerSeq) ? ledgerSeq : null,
    createdAt,
    completedAt: Date.now(),
  }
  appendRecord(record)
  return record
}
