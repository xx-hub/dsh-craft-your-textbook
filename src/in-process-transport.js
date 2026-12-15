/**
 * 进程内 transport：把 fetch 形状的 `(url, options)` 直接分派给**同一批 HTTP handler**。
 *
 * ## 为什么要有它（2026-12-13）
 *
 * 0.2.2 起 DSH 把「默认 Token 验证与 HTTP 登录交换」收进
 * `@deepseek-ai/dsh-host-authentication-token`，**WebServer 路由默认 `auth: 'required'`**
 * （升级指南 `docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer/guide.zh.md` §变更／§迁移 2）。
 * 0.3.0 实测：`GET /`、`/api/*` 与我们的 `/textbook/*` 不带 `dsh-auth-*` cookie 一律 `401`，
 * 而浏览器的请求带（这就解释了「面板正常、工具 401」）。
 *
 * 上游给的出路写在 §迁移 3：**免凭据资源显式声明 `anonymous`，可信的进程内读取走
 * 进程内通道**（`readResource(request, peer)` 不查 cookie／来源）。本仓选的是后者的同一条
 * 方向、但更窄的一刀——**不注册第二套路由**：工具的请求本来就不必出进程，直接在进程内
 * 分派给那 10 个 handler，于是
 *
 *   - HTTP 面（浏览器）保持 `required`，**不声明匿名、不加自造凭据**；
 *   - 行为面仍然只有一份（`src/workflow.js` 那 10 个 handler），本模块只是**载体**；
 *   - 0.2.2 或服务没挂上时 `agent-tool` 回落到 `fetch`（那条老路逐字保留）。
 *
 * ## 它断什么／不断什么
 *
 * 断：同一条 URL ＋ 同一份 body 在进程内走到的就是 HTTP 那条 handler（`req.url`／`req.headers`／
 * `req.on('data'|'end')` 与 `res.writeHead`／`res.end` 这五个触点，`src/workflow.js` 全文件只用这五个）。
 * 不断：handler 自己的语义（那是那 10 个函数的事）、流式回包的分块时序（这里一次性收齐）、
 * 「没写过响应」在真 HTTP 上是挂起而在这里是 204（见下）。
 *
 * ## 两条刻意的口径
 *
 * 1. **只按 pathname 精确匹配**，与宿主 `register({ kind: 'exact', path })` 同一语义
 *    （那 10 条路由本来就不按方法分流）。匹配不上回 404，不回落、不猜。
 * 2. **handler 一个字节都没写**（例如动作族里没有这个 case）时回 `204`：真 HTTP 上那是
 *    socket 挂着，进程内**没有 socket 可挂**——挂住就等于让工具永远不返回。204 是「什么都没有」，
 *    与「回了个空」在调用侧读出来都是 `json() === null`（`fetchJson` 随后按 `!ok` 报 HTTP 204）。
 */

import { EventEmitter } from 'node:events'

/** 进程内解析用的假 origin：URL 只借它拆 pathname／search，不出进程。 */
const IN_PROCESS_ORIGIN = 'http://in-process.textbook.invalid'

function isRecord(value) {
  return value !== null && typeof value === 'object'
}

/** 请求头规范化：Node 的 `req.headers` 是**小写键**，垫片照抄那个形状。 */
function normalizeHeaders(headers) {
  const out = {}
  if (!isRecord(headers)) return out
  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined || value === null) continue
    out[String(key).toLowerCase()] = Array.isArray(value) ? value.map(String).join(', ') : String(value)
  }
  return out
}

/** 请求体 → Buffer（`body` 只认字符串与 Buffer/typed array；流式上传不走这条路）。 */
function bodyBufferOf(body) {
  if (body === undefined || body === null) return Buffer.alloc(0)
  if (typeof body === 'string') return Buffer.from(body)
  if (Buffer.isBuffer(body)) return body
  if (ArrayBuffer.isView(body)) return Buffer.from(body.buffer, body.byteOffset, body.byteLength)
  if (body instanceof ArrayBuffer) return Buffer.from(body)
  return Buffer.from(String(body))
}

/**
 * 最小请求垫片：形状取自 `src/workflow.js` 全文件用到的三个触点
 * （`req.url`／`req.headers`／`req.on`），与测试夹具 `mkReq`（`test/test-flow-harness-fixtures.mjs`）同形。
 */
function makeRequest(url, options) {
  const req = new EventEmitter()
  req.method = String(options.method ?? 'GET').toUpperCase()
  req.url = `${url.pathname}${url.search}`
  req.headers = normalizeHeaders(options.headers)
  const body = bodyBufferOf(options.body)
  if (body.length > 0) req.headers['content-length'] = String(body.length)
  // 与 Node 的 IncomingMessage 同样的时序：监听器先挂（handler 在同一轮同步里调 `readBody`），
  // 数据在下一轮微任务里出。`readBody` 在两个事件上都只认 `on`，不认 `once`。
  process.nextTick(() => {
    if (body.length > 0) req.emit('data', body)
    req.emit('end')
  })
  return req
}

/**
 * 最小响应垫片：只实现 `writeHead`／`setHeader`／`write`／`end`（`src/workflow.js` 用的全部），
 * 收齐之后包成 fetch 的 `Response` 形状（`ok`／`status`／`headers.get`／`json`／`text`／`arrayBuffer`）。
 */
function makeResponse() {
  let status = 0
  let finished = false
  const headers = new Map()
  const chunks = []
  const res = {
    writeHead(code, values) {
      status = Number(code)
      for (const [key, value] of Object.entries(values ?? {})) headers.set(String(key).toLowerCase(), String(value))
    },
    setHeader(name, value) {
      headers.set(String(name).toLowerCase(), String(value))
    },
    write(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk))
    },
    end(chunk) {
      if (chunk !== undefined && chunk !== null) chunks.push(Buffer.from(chunk))
      finished = true
    },
  }
  res.finished = () => finished
  res.toResponse = () => {
    const buffer = Buffer.concat(chunks)
    // 一个字节都没写 ⇒ 204（见文件头「两条刻意的口径」）。
    const code = status !== 0 ? status : 204
    return {
      ok: code >= 200 && code < 300,
      status: code,
      statusText: '',
      headers: {
        get: (name) => headers.get(String(name).toLowerCase()) ?? null,
        has: (name) => headers.has(String(name).toLowerCase()),
        forEach: (callback) => { for (const [key, value] of headers) callback(value, key, headers) },
      },
      async text() { return buffer.toString('utf8') },
      async json() { return JSON.parse(buffer.toString('utf8') === '' ? 'null' : buffer.toString('utf8')) },
      async arrayBuffer() { return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) },
    }
  }
  return res
}

function responded(code, value) {
  const body = JSON.stringify(value)
  const buffer = Buffer.from(body, 'utf8')
  const headers = new Map([['content-type', 'application/json; charset=utf-8']])
  return {
    ok: code >= 200 && code < 300,
    status: code,
    statusText: '',
    headers: {
      get: (name) => headers.get(String(name).toLowerCase()) ?? null,
      has: (name) => headers.has(String(name).toLowerCase()),
      forEach: (callback) => { for (const [key, item] of headers) callback(item, key, headers) },
    },
    async text() { return body },
    async json() { return JSON.parse(body) },
    // ⚠️ 必须按 `byteOffset`／`byteLength` 切：小 Buffer 在 Node 里是从共享池里切的，
    // `buffer.buffer` 是那一整块 8KB 池子（实测 `Buffer.from('…').buffer.byteLength === 65600`）。
    async arrayBuffer() { return buffer.buffer.slice(buffer.byteOffset, buffer.byteOffset + buffer.byteLength) },
  }
}

/**
 * 造一个 fetch 形状的 transport。
 *
 * @param {readonly {path: string, handler: Function}[]} routes 与 `ctx.webServer.register` 同一份表
 * @returns {(input: string|URL|{url: string}, options?: object) => Promise<object>} `Response` 形状
 */
export function createInProcessTransport(routes) {
  const table = new Map(routes.map((route) => [route.path, route.handler]))
  return async function transport(input, options = {}) {
    const raw = typeof input === 'string' ? input : String(input?.url ?? '')
    let url
    try {
      url = new URL(raw, IN_PROCESS_ORIGIN)
    } catch {
      return responded(400, { ok: false, error: `进程内通道拿到了一个读不出的地址: ${raw}` })
    }
    const handler = table.get(url.pathname)
    if (handler === undefined) {
      return responded(404, { ok: false, error: `进程内通道没有这条路由: ${url.pathname}` })
    }
    const req = makeRequest(url, options ?? {})
    const res = makeResponse()
    try {
      await handler(req, res)
      // 同步 handler 把回包安排在 `req.on('end')` 里（`handleProjects` 那类只读 req.url 的不用等）：
      // 请求体是在 `process.nextTick` 里发出的，而 `await` 的续体会抢在它之前——用一次 `setImmediate`
      // 把这一轮（nextTick ＋ 微任务）排干再取回包。异步 handler（`handleAction` 那类）在 `await` 里
      // 已经等到自己写完，这里不再多等。
      if (!res.finished()) await new Promise((resolve) => setImmediate(resolve))
    } catch (error) {
      // handler 自己抛（不是它写的 500）：如实变成一条 500，⛔ 不把异常漏给工具层去猜。
      return responded(500, { ok: false, error: String(error instanceof Error ? error.message : error) })
    }
    return res.toResponse()
  }
}
