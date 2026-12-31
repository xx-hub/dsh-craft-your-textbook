/**
 * 造书工作台 · 对话侧工具（agent 预设行）
 *
 * 让"造书模式"的主笔 AI 真正执行流水线：
 *  - workbench_status：只读，查看当前进度/交办任务/关卡/材料/抽查意见/章节状态
 *  - workbench_act：
 *       · stage-brief   —— 领取机器派给主 AI 的阶段任务（说明 + 方法论 + 产物要求）
 *       · stage-submit  —— 交工（机器逐项验货，合格才放行）
 *       · progress      —— 只为对账（进度已由机器自动派生，不是上报通道）
 *       · 其余为用户代操作（改名/改目标/建书/拍板/回退/重试/删除），
 *         人设要求"用户明确同意后才调用"。
 *
 * 与宿主交互走**两个载体、同一份行为**（0.3.0 起；见下面 `resolveLink` 那段前因）：
 *   - 0.3.0 起优先走 `ctx.get('textbookApi').transport`——进程内直连 `/textbook/*` 那 10 个 handler，
 *     不出进程、不经过宿主从 0.2.2 起默认 `required` 的 HTTP 认证围栏；
 *   - 拿不到那个可选服务（0.2.2、或服务还没提供）就回落到本地 `fetch` 打 webServer 的
 *     `/textbook/*`（与前端同一通道，老路逐字保留）。
 * 两条路走的是**同一批 handler**，所以行为没有第二份。
 * 不 import @deepseek-ai/dsh-tools：agent 上下文可能解析不到，这里自带
 * 参数简写 → JSON Schema 的转换（与 defineTool 等价的最小实现）。
 */
import { appendFileSync } from 'node:fs'
import { join } from 'node:path'
import { CHAPTER_PROGRESS_STAGES, ACT_STAGES, convertedState, progressFieldProblem, CHAPTER_COUNT_POLICY_TEXT, posixSlashes } from './domain-rules.js'
import { resolveAgentAction, listAgentActionInputs } from './contract-actions.js'
import { artifactDataForGate } from './workflow/artifact-fields.js'
// 站内读盘动作（列／按锚点读／验形状）收进**只读**工具。
// ⚠️ 工具只调这三个读函数；写侧仍归 `workbench_act` 的既有动作。
import {
  ARTIFACT_PATH_ERROR,
  CHECK_KINDS,
  STAGE_ARTIFACT_FAMILIES,
  checkArtifact,
  contractOfBookDir,
  listArtifacts,
  normalizeBookRel,
  readArtifactSection,
} from './workflow/artifact-read.js'
// `agent-assign` 的档位枚举**逐字从拼装器的数据表派生**——
// 在这里手抄一份「十档」就是第二份会漂的清单（与下面动作名枚举同一条纪律）。
// ⚠️ 2026-10-14 两条 effort 合并：`main` 当时的 `material-survey` 与本 effort
// 当时的 `alignment`、当时的 `graph-review` **三档都在**（十档）。
import { dispatchKinds } from './workflow/dispatch-assembly.js'
// `values.boards` 那一格的形状判据**只有一份**（新叶子，
// 零 I/O 零 import）。工具面、服务端写点、读侧的历史坏值点名都读它——⛔ 别在这里再拼一半。
import { valuesBoardsProblems } from './board-values-contract.js'
// 期二实施：`values.form`（选中的体式）这一格的**形状**那一半也只有一份
// （纯叶子 `src/form-asset.js`）。⚠️ 这里只判形状：工具面读不到 `resources/` 那几份体式文件，
// 「查得到那份文件／`supports` 覆不覆盖这本书」是**服务端写点**的活（`formSelectionProblems`）。
import { formCellProblems, packValueProblems } from './form-asset.js'
import { isNonEmptyText } from './plain-text.js'
import { isPlainObject } from './plain-object.js'
import {
  ownUnavailableProjects,
  selectableProjects,
  unavailableStateLabel,
} from './project-list-view.js'
// 书里 `meta.route` 的默认出口只有一处（ADR-0066）：缺这一格时落 `human`。
import { routeOf } from './workflow/route-default.js'

// ── `action` 取值的**枚举骨架从契约面动作目录派生**───────────────
//
// 病：一个工具里并存两份动作清单。顶层 `description` 是提到 28 项的**散文**，而 `action`
// 参数那一格（**模型选值时真正读的那一格**）曾是一份**手写的 16 项**枚举——目录有 28 个
// `agentInput`，两份清单之间**零闭包检查**，目录加一个动作它不会自己长出来。
//
// 「**派生骨架 + 手写散文注解**」两段，注解**留在原处、不在这里重抄**：
//   · 骨架 = 下面这个 join（逐字来自 `agentCallable` 全集，**不写死条数**：
//     那格数字后来已经漂过一次——`final-approve` 退出闭包）；
//     ⚠️ 这一行的数**曾经漂过**：`gold-draft-approve` 进闭包时它没跟着改，一直写着 33；
//     当时把 `graph-opinion` 放进闭包时一并订正（33→35：+`gold-draft-approve`、+`graph-opinion`）；
//     那一轮再加 `final-redo-items`（驳回意见拆条落账）⇒ 36；commit d13612df 加
//     `reader-questionnaire-analyze` ⇒ 37；commit 24437c90 加 `map`
//     （只读操作地图）⇒ 38。
//   · 注解 = 工具顶层 `description` 里的两类用法与各动作语义 ＋ 下面各字段自己的说明。
// ⚠️ **不要把它改成别的东西**：派生让「漏抄」不可能，但那**不替代**闸门——
//   `test-agent-tool.mjs` 读**注册后的 def**（不是源码文本）断闭包项数，
//   有人把手写的换回去、或目录加了动作，那道闸当场红。派生与闸门**两道都要**。
// ⚠️ 走查那一轮（2026-10-06）另补了**反方向**那一道：描述里**点名的**动作，要么在闭包里、
//   要么在同一处明写「需用户操作，AI 不可调用」——「gold 定稿类」那种含糊点名就是漏过
//   它的形状（同一份判据也在 `test-agent-tool.mjs`）。
const AGENT_ACTION_NAMES = Object.freeze([...listAgentActionInputs()])

/** `agent-assign` 的档位取值（十档；逐字来自拼装器的表，见上面的 import 注释）。参数名 `dispatchKind`。 */
const DISPATCH_KIND_ENUM = dispatchKinds().join('|')

/**
 * `stage-brief`/`stage-submit` 的阶段名（**派生，不是权威源**）。
 *
 * 它此前在本文件里**逐字写了两遍**（`:275` 的参数描述与 `:394` 的早退文案各一份），
 * 改一处忘另一处、模型看到的两句话就会对不上——那次只做了**纯去重**。
 *
 * ⚠️ **权威源今天在 `domain-rules.js`**：7 项的唯一手写处是
 *   那边导出的 `ACT_STAGES`，本文件的 `ACT_STAGES`／`ACT_STAGE_ENUM` 都从它派生。
 *   ⚠️ 这里原来那句「**它还不是权威源**」已删——它描述的成因（`domain-rules.js` 里没有可共享
 *   声明、`gate` 归属未定）**今天不成立**；留着会字面变真但仍在说谎。
 *   **别把清单抄回来**：`test-agent-tool.mjs` 那道闸扫整个 `src/**`，第二份手写处当场红
 *   （那道闸的位置与「它够不着什么」写在 `domain-rules.js` 的 `ACT_STAGES` 上面）。
 */
const ACT_STAGE_ENUM = ACT_STAGES.join('|')

export const name = 'textbook-agent-tool'
// ⚠️ 宿主地址那一格读的是**可选**服务 `ctx.get('webApp')`，
// **不**写进 inject：纯 CLI／headless 面没有它，进了 inject 会让整行工具等一个永远不来的服务、
// 工具直接从模型目录里消失（同一平面纪律见 `src/workflow/actions/books.js` 的 `sessionTitle`）。
export const inject = ['tools']

/** 诊断日志：设置 TEXTBOOK_TOOL_DEBUG=1 时写入 $DSH_HOME/tool-debug.log。 */
function debugLog(payload) {
  try {
    if (typeof process === 'undefined' || process.env === undefined || process.env.TEXTBOOK_TOOL_DEBUG !== '1') return
    const home = process.env.DSH_HOME
    if (typeof home !== 'string' || home === '') return
    appendFileSync(join(home, 'tool-debug.log'), `${new Date().toISOString()} ${JSON.stringify(payload)}\n`)
  } catch { /* 诊断失败不影响功能 */ }
}

/** 参数简写（{ key: {type, required?, description?, enum?, items?} }）→ JSON Schema。 */
function shorthandToJsonSchema(spec) {
  const properties = {}
  const required = []
  for (const [key, def] of Object.entries(spec ?? {})) {
    const prop = { type: def.type }
    if (def.description !== undefined) prop.description = def.description
    if (def.enum !== undefined) prop.enum = def.enum
    if (def.items !== undefined) prop.items = def.items
    properties[key] = prop
    if (def.required === true) required.push(key)
  }
  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: false,
  }
}

/** 与 defineTool 等价的最小注册形态。 */
function defineToolLocal(options) {
  const userExecute = options.execute
  const userRender = options.output.render
  return {
    name: options.name,
    description: options.description,
    parameters: shorthandToJsonSchema(options.parameters),
    output: {
      schema: options.output.schema,
      render(args, value) { return userRender(args, value) },
    },
    async execute(args, exec) { return userExecute(args, exec) },
  }
}
/**
 * 工作台 base 从哪来：`DSH_WEB_URL`（**只在它与本宿主广告地址同源、或本宿主没有广告地址时**）
 * > 预设行 `config.baseUrl` > 宿主 `webApp` 服务的 `getAdvertisedUrl()`
 * > **不知道**。
 *
 * ⚠️ **那一轮（2026-11-14 真机改）**：`DSH_WEB_URL` 原来是**无条件**
 * 第一优先，而它是**受管 shell 的变量**、会被**子进程继承**。在「dsh 会话里再起一台 dsh 宿主」时，
 * 新宿主的 env 里带的是**上一台**的地址（实测：3090 那台宿主 env 里逐字 `http://127.0.0.1:44893`），
 * 于是插件把本宿主的 session id 发给另一台宿主 ⇒ 工具恒 `hasBook:false`。
 * ⇒ 今天 env 只在**与本宿主 `getAdvertisedUrl()` 同源**时才用；不同源一律用本宿主的。
 * 判据：`test-agent-tool.mjs`「那一轮」那一节（三种组合各一格 ＋ 不同源时不用 env）。
 *
 * ⚠️ **那一轮（2026-10-29 改）**：第三段原来是**写死的
 * `http://127.0.0.1:3080`**。在 `dsh web` 默认端口那台宿主上它恰好是对的（所以一路活着），
 * 在**非 3080** 的宿主上它会把请求静默发给**另一个宿主或死端口**。桌面版的宿主端口是系统
 * 随机分配的（`--port 0`），2026-10-29 一条造书会话里 `workbench_status` 回的就是
 * `Error: fetch failed`（`fetch` 打到死端口 3080）。
 *
 * ⚠️ **那一轮（2026-10-31）**：08 之后桌面版不再静默发错，但**工具整条不可用**——
 * 因为 `process.env.DSH_WEB_URL` 在宿主进程里**从来没有值**（当时的根因表：它是 web-app 行
 * 注册进 `shellEnv` 的受管 shell 变量，每次 shell 调用才解析），而预设行也没有 `baseUrl`。
 * 宿主其实**知道自己的地址**：Web 面由 `web-runtime` 行
 * `ctx.provide('webApp', { getAdvertisedUrl })`（dsh `0.2.1-rc.5`，
 * `resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-web-app/lib/index.js`；
 * 取值 `publicUrl ?? webServer.getOrigin()`，与 `DSH_WEB_URL` **同源**）⇒ 第三段改读它。
 *
 * ⇒ 今天**不再猜端口**：三段都拿不到就返回 `null`，由 `requireBaseUrl` 响亮失败。
 * ⛔ 不是「改成 3080 的另一个默认值」，是**承认自己不知道**——判据见 `test-agent-tool.mjs`
 * 「票08／票14」两节（没有 base 时零请求 ＋ 一句说得清的原因）。
 *
 * @param {object} [config] 预设行配置（宿主给的 `config`）
 * @param {object} [ctx] 宿主 ctx（只读 `ctx.get`；可选服务见 {@link advertisedBaseUrl}）
 * @returns {string|null} 去掉尾部斜杠的 base，或 `null`（不知道工作台在哪）
 */
function resolveBaseUrl(config, ctx) {
  const advertised = advertisedBaseUrl(ctx)
  const env = envBaseUrl()
  // ⚠️ **那一轮（2026-11-14 真机）**：`DSH_WEB_URL` 是**受管 shell
  // 的变量**，会被**子进程继承**——在「dsh 会话里再起一台 dsh 宿主」时，新宿主的 env 里带的是
  // **上一台**的地址（实测：3090 那台宿主的 env 里逐字是 `http://127.0.0.1:44893`）。于是插件把
  // **本宿主**的 session id 发给**另一台宿主**，那台不认识 ⇒ 工具恒 `hasBook:false`，AI 花了 50+ 步
  // 去查地址、阶段二停摆 12 分钟。
  // ⇒ **本宿主自己报的地址（`webApp.getAdvertisedUrl()`）才是事实源**：env 与它**同源**时才信 env；
  //   两者都有而**不同源**时，用本宿主的、丢掉 env（⛔ 不静默用继承来的地址）。
  // 只在**拿不到**本宿主地址时才退回 env（纯 CLI／headless 面没有 webApp 服务，那时 env 是唯一来源）。
  if (env !== null && (advertised === null || sameOrigin(env, advertised))) return env
  if (config !== undefined && typeof config.baseUrl === 'string' && config.baseUrl.trim() !== '') {
    return config.baseUrl.trim().replace(/\/+$/, '')
  }
  return advertised
}

/** `DSH_WEB_URL`（受管 shell 变量）——**可能是继承来的**，用之前必须过 {@link sameOrigin} 那道核对。 */
function envBaseUrl() {
  if (typeof process === 'undefined' || process.env === undefined) return null
  const raw = process.env.DSH_WEB_URL
  if (typeof raw !== 'string' || raw.trim() === '') return null
  const clean = raw.trim().replace(/\/+$/, '')
  return /^https?:\/\//.test(clean) ? clean : null
}

/** 两个 base 是不是**同一台宿主**（protocol ＋ host ＋ port）。解析不出来一律判不同源。 */
function sameOrigin(a, b) {
  try {
    const left = new URL(a)
    const right = new URL(b)
    return left.protocol === right.protocol && left.host === right.host
  } catch {
    return false
  }
}

/**
 * 宿主自己报出的地址：`webApp.getAdvertisedUrl()`。
 *
 * ⚠️ `webApp` 是**可选**宿主服务（Web／桌面面有，纯 CLI／headless 面没有）：⛔ 不进插件的
 * `inject` 声明——与 `sessionTitle`（`src/workflow/actions/books.js:83`）同一条纪律：
 * 进了 inject，整行工具会等一个可能永远不来的服务，工具直接消失。服务缺席、抛错、
 * 或给出的不是 http(s) 地址 ⇒ 返回 `null`，交回 {@link requireBaseUrl} 响亮失败。
 *
 * ⚠️ **两拍解析**：`apply` 那一刻先读一次（离线夹具与探针依赖这一点把请求钉在闭端口上）；
 * 那次没拿到，才在每次 `execute` 重读——服务可能在 preset 行激活之后才就绪。
 *
 * @param {object} [ctx] 宿主 ctx（只读 `ctx.get`）
 * @returns {string|null} 去掉尾部斜杠的 base，或 `null`
 */
function advertisedBaseUrl(ctx) {
  try {
    if (typeof ctx?.get !== 'function') return null
    const webApp = ctx.get('webApp')
    if (webApp === undefined || webApp === null) return null
    const url = typeof webApp.getAdvertisedUrl === 'function' ? webApp.getAdvertisedUrl() : null
    if (typeof url !== 'string' || url.trim() === '') return null
    const clean = url.trim().replace(/\/+$/, '')
    return /^https?:\/\//.test(clean) ? clean : null
  } catch {
    // 宿主服务读失败不许盖过「没配置宿主地址」这句：两种都是「不知道工作台在哪」。
    return null
  }
}

/** 没有 base 时那一句：说清「没配置宿主地址」＋ 三个来源都没给，并点明这不是书的问题。 */
function noBaseUrlMessage() {
  return '没配置宿主地址：宿主进程没有给出 DSH_WEB_URL，宿主 webApp 服务也没有给出地址，预设行也没有配 baseUrl。'
    + '⛔ 不再回落到写死的默认端口 —— 在非默认端口的宿主上那是另一个宿主或死端口。'
    + '这是宿主／配置层的缺口，不是这本书的问题：请把这句话转告维护者。'
}

/** 取 base；拿不到就**响亮失败**（⛔ 不回落到任何端口）。 */
function requireBaseUrl(base) {
  if (base === null) throw new Error(noBaseUrlMessage())
  return base
}

/**
 * 一次工具调用的**连接方式**：进程内通道优先，取不到才回落到 HTTP。
 *
 * ## 为什么不再默认走 HTTP（2026-12-13）
 *
 * 0.2.2 起宿主的 WebServer 路由默认 `auth: 'required'`（升级指南
 * `docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer/guide.zh.md` §变更／§迁移 2）：`/`、`/api/*`
 * 与我们的 `/textbook/*` 不带 `dsh-auth-*` cookie 一律 401。浏览器的请求带，进程内的 `fetch` 不带
 * ⇒ 0.3.0 上「面板正常、工具全线 401」。上游的方向是「免凭据资源显式 `anonymous`，可信的
 * **进程内**读取走进程内通道」；本仓不声明匿名、不自造凭据，而是让工具的请求**不出进程**：
 * `src/workflow.js` 把同一批 handler 挂到 `ctx.provide('textbookApi', { transport })` 上，
 * 这里拿它直连。
 *
 * ## 三段优先级，逐段有理由
 *
 * 1. **`ctx.get('textbookApi')?.transport`**——0.3.0 的正常路。它是**可选**服务：
 *    ⛔ 不进 `inject`（同 `webApp`），否则 0.2.2 或服务没就绪时整行工具会消失。
 * 2. **`deps.fetchImpl`**——internal seam（测试把自己那张传输递进来）。⚠️ 它排在服务之后，
 *    因为「有没有进程内通道」是**宿主的形状**，测试接缝不该反过来把它盖住；而服务缺席时
 *    （0.2.2、单测里的假 ctx）它照旧是唯一那条路——所有既有 fetchImpl 判据一个字不改。
 * 3. **`globalThis.fetch`**——两条都没有时的最后一段。
 *
 * ⚠️ **有进程内通道时不再解析 baseUrl**（`base` 给空串）：URL 只借它拼 pathname，主机名没有
 * 意义。`resolveBaseUrl` 与它那条「env（同源才信）> config.baseUrl > 宿主 webApp」的回落故事
 * **一个字节都没删**——2／3 两段仍然走它，拿不到照样**零请求 ＋ 响亮失败**。
 * 判据：`test-agent-tool.mjs` 里「有通道时不走 fetch、没有时回落」那一节。
 *
 * @returns {{transport: Function, base: string, inProcess: boolean}}
 */
function resolveLink(ctx, config, baseUrlAtApply, deps) {
  let service
  try {
    service = typeof ctx?.get === 'function' ? ctx.get('textbookApi') : undefined
  } catch {
    // 宿主服务读失败不算「有通道」：交给下面两段，与 `advertisedBaseUrl` 同一条兜底口径。
    service = undefined
  }
  if (service !== null && typeof service === 'object' && typeof service.transport === 'function') {
    return { transport: service.transport, base: '', inProcess: true }
  }
  const fetchImpl = deps?.fetchImpl ?? ((url, options) => globalThis.fetch(url, options))
  return { transport: fetchImpl, base: requireBaseUrl(baseUrlAtApply ?? resolveBaseUrl(config, ctx)), inProcess: false }
}

// ── 协作动作的参数规则：**一张表 ＋ 一组取值函数**──────────────
//
// 病（票面）：下面那个 `preValidate` 自称「协作动作参数的**单一校验落点**」，而 `stage-submit`
// 六个分支与建书／改名／改目标／拍板／回退五个动作仍把参数校验内联写在 `execute` 的 switch 里。
// 那段代码跑在 `GET /textbook/projects`（switch **之前**那一行）**之后**，于是两件事同时成立：
//   ① 错参要付一次网络往返才失败——「离线早退」在这几类动作上不成立（报错更晚，还白花一次往返）；
//   ② 同一份参数规则写在两处（`preValidate` 的表 ＋ switch 内联），**改一处漏一处是结构性的**。
//
// 现在：**表说「哪些字段必填／可选」，取值函数说「这一格怎么取、怎么归一、不合法抛哪句」**，
// 而这一段**只有一处实现、被调两次**：
//   · `preValidate` 调一次（产物丢掉）——**校验就是「把同一段组装跑一遍」**；
//   · `execute` 的 switch 调一次——组 body。
// ⇒「校验过了但组包缺项」没有第二处可漏（不是纪律，是没有第二个地方可写）。
//
// ⚠️ **报错文案逐字保留**（本票一句都没改）：文案住在各格的 `msg` 里，是从 switch 里搬过来的原文。
// ⚠️ **本表的枚举面比现实窄**，写在这里免得下一个人把它当成全量参数契约：
//   · 只登记**本票从 switch 收上来的**那一族：`stage-submit` 的各分支 ＋ 建书／改名／改目标／
//     拍板／回退。其余动作的校验**早已**住在下面 `preValidate` 的 switch 里
//     （条件必填那种「一张字段清单表达不了的形状」也在那半），本票不动。
//   · `stage-submit` 的 stage 键**就是 switch 今天那几个分支**（`goal` 那一格由票
//     后来补进来；加它之前 `goals` 在工具这一层根本不存在，见 `fields.goals`
//     那段注记）。`ACT_STAGES` 有 7 项，服务端 `gold` 那一支也是 stage-submit 分支（它不收章节号，
//     只收 `uses`）——评审修补补上 `byStage.gold` 之后，**七个 stage 都登记了**。
//     未登记的 stage 仍照旧**不拦**、原样转发给服务端判（表故意比现实窄的那一半保留）。
//   · 表只管**必填／可选与归一**，不管 JSON Schema 的型别声明：那在 `parameters` 那一格，是另一个面。
//   · 服务端那份校验**不删**：离线早退是给 AI 的延迟与引导特性，服务端才是唯一权威（已定案的分层）。
//
// 一格 = `{ msg?, write(body, args) }`：
//   · `write` **合法**时把要转发的值写进 `body`；可选字段缺席时**什么都不写**（＝不进 body）；
//   · 必填那一格缺席／不合法**由运行器按 `msg` 抛**——于是「哪些字段必填」只在 `required` 里说一次，
//     那句原文只在这格的 `msg` 里说一次；
//   · ⚠️ 少数格子**在写但型别不对**要当场抛（`handledReviews`／`styleCheck`／`uses`）：那是型别错、不是缺席，
//     运行器分不出来，所以它们自己抛。
/**
 * 「一段文本参数」这一格的**同一段判据**（收口 review 规范轴 #6）：谓词 `typeof x === 'string'`
 * ＋ `trim() !== ''`、写法 `trim()` 后赋值，只在这里写一遍；表里那十格与下面 `preValidate` 的
 * 几处都从它派生——原先这一串手抄了 10+ 遍（`git grep -c "trim() !== ''" src/agent-tool.js` ⇒ 21），
 * 改一处漏一处是结构性的。
 *
 * ⚠️ **报错文案逐字不变**：这里只产出一个**写**函数（合法时写进 body、非法时**什么都不写**），
 * 文案仍住在各格自己的 `msg` 里、由 `runParamRow` 按 `required` 抛——本函数一个字都不抛，
 * 免得同一句文案在这里与表里各有一份（那正是这次要消掉的东西）。
 * ⚠️ 判据的实现强度没动：非字符串（数字、对象）依旧不合法；`String()` 那种「先转再看」的写法
 * 会把 `123` 收成 `'123'`，比原先**宽**，所以刻意不这么写。
 */
function trimmedText(body, args, key) {
  const value = args[key]
  // 谓词就一次：复用 {@link isNonEmptyText}，所以「什么算一段文本」在这里与 `preValidate` 同源。
  if (!isNonEmptyText(value)) return
  body[key] = value.trim()
}

/**
 * 一格的取值函数：`write(body, args)` 就是 {@link trimmedText} 那一格（表里的十处共用同一段）。
 * 与 `field.write` 的形状逐字同形，直接放进表里；`required` 那一格缺席／不合法时
 * `body[key]` 仍是 `undefined` ⇒ `runParamRow` 按 `msg` 抛（文案一个字未动）。
 */
function textField(key) {
  return { write: (body, args) => trimmedText(body, args, key) }
}

const ACTION_PARAM_RULES = Object.freeze({
  // ── stage-submit：一张 `stage → { required, optional }` 表（分支逐行见下）＋ 一组取值函数 ──────
  'stage-submit': {
    required: ['stage'],
    fields: {
      stage: {
        msg: `stage-submit 需要 stage（${ACT_STAGE_ENUM}）`,
        write(body, args) {
          const stage = String(args.stage ?? '')
          if (stage !== '') body.stage = stage
        },
      },
      // ──：站 3 那 3–5 条「学完能做到什么」──────────────────────
      // 病（真宿主 2026-10-26 实测）：服务端 `actions/chapters.js` 的 `case 'goal'` 从
      // `body.goals` 收内容，而**这一张表**（`byStage`）与 `parameters` 里都没有 `goals`
      // ⇒ 工具把它从请求体里丢干净 ⇒ 服务端只看到「没拿到 goals」而 400。主笔在同一格上
      // 重试 37 分钟、145 步、16.2M tokens；另一条独立证据是演示书第 3 站也是 0 条。
      // 强度＝**只验形状**：写了的型别错当场抛（同 `handledReviews`／`styleCheck`，⛔ 不静默不带）；
      // 「一条一句」「够不够可检验」归服务端与人，这里一个字不读。
      goals: {
        msg: '交工 goal 需要 goals（字符串数组，一条一句：学完要能做到什么）',
        write(body, args) {
          if (args.goals === undefined) return
          if (!Array.isArray(args.goals)) {
            throw new Error('goals 需要数组（一条一句的字符串数组，⛔ 不是 JSON 串）')
          }
          body.goals = args.goals
        },
      },
      teachingFocus: {
        msg: '交工 explore 需要 teachingFocus（书级教学重点/难点，纯字符串一条一句）',
        write(body, args) {
          if (Array.isArray(args.teachingFocus) && args.teachingFocus.length > 0) body.teachingFocus = args.teachingFocus
        },
      },
      // 主笔只交**书级键**（合并件由机器按各分片拼装，它不是交工输入）。
      // 两件都要非空：本地先拦一次、省一轮往返，并把「该交什么」当场说清（服务端同样 400）。
      chapterSuggestion: {
        msg: `交工 explore 需要 chapterSuggestion（书级章节建议 [{title, source, points}]，${CHAPTER_COUNT_POLICY_TEXT}）`,
        write(body, args) {
          if (Array.isArray(args.chapterSuggestion) && args.chapterSuggestion.length > 0) body.chapterSuggestion = args.chapterSuggestion
        },
      },
      // 第 4 个书级键「片」（拼接族）。**可选**——
      // 主笔没产也合法（老书／没产那一档 ⇒ 消费侧退化成整书一片，⛔ 不在这里 400）；
      // 但**写了的型别错当场抛**（同 `handledReviews`／`styleCheck` 的先例）：静默不带会让 AI
      // 以为自己交成功了，而片上那条「读者情况」问卷就永远拿不到输入。
      readerSlices: {
        write(body, args) {
          if (args.readerSlices === undefined) return
          if (!Array.isArray(args.readerSlices)) {
            throw new Error('readerSlices（片）需要数组 [{name, description?, members:[知识点 title]}]（每本 ≥1 片、片级非空；成员按 title 引用）')
          }
          body.readerSlices = args.readerSlices
        },
      },
      // 读者问卷的**题面**（AI 写的那一份）。
      // **可选**——不交也合法（卷子退回今天的确定性版）；但**写了的型别错当场抛**（同上面那几格）：
      // 静默不带会让 AI 以为自己交成功了，而卷上那一问就永远还是机器印的干清单。
      // ⚠️ 这里**只判「是不是对象」**；片名／成员／字数／纸面暗示／禁问项那七条判据住服务端那份
      // 形状闸（`workflow/reader-questionnaire-text.js` 的 `readerQuestionnaireProblems`，**唯一出处**）
      // ——工具面看不到合并件，重不起那份量法，⛔ 不在这里另写一半。
      readerQuestionnaire: {
        write(body, args) {
          if (args.readerQuestionnaire === undefined) return
          const value = args.readerQuestionnaire
          if (value === null || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('readerQuestionnaire（问卷题面）需要对象 {estimate?, slices:[{slice, lead?, items:[{title, ask, why, hint?}]}]}（⛔ 不是字符串、不是数组；不写就整格别带）')
          }
          body.readerQuestionnaire = value
        },
      },
      // ── 书级边与对齐结论：对齐小助手带回来的两格 ────────────────────────────
      // 病（真机 book-mxle087e，2026-12-13）：服务端 `actions/chapters.js` 的 `case 'explore'`
      // 从 `body.edges`／`body.alignment` 收这两样（后者经 `applyKnowledgeMapMerge` 那道闸：
      // 合并件里有 cards 就**必须**交对齐结论），而**这一张表**（`fields`／`byStage`）与
      // `parameters` 里都没有它们 ⇒ 工具按白名单组 body 时整格丢掉 ⇒ 主笔两次交工都被 400
      // 「主笔没交对齐结论（body.alignment）」打回，而 `engine.js` 的 explore 交办里写着
      // 「交工时把它的 `edges` 与 `alignment` 两个参数**原样**带上」——工具面根本没有这条通道。
      // 强度＝**只验形状**（同 `goals`／`uses`／`values`）：写了的型别错当场抛，缺席什么都不写
      // （老书合并件里没有图键，缺席合法——那一条由服务端按合并件现判）。
      // 「边的两端在不在、有没有环、该并的漏并了没有」归服务端（`knowledge-map-merge.js` 的
      // `alignmentProblems()` 是**唯一出处**），⛔ 这里不另写一半。
      edges: {
        write(body, args) {
          if (args.edges === undefined) return
          if (!Array.isArray(args.edges)) {
            throw new Error('edges（跨材料边）需要数组 [{from, to, …}]（⛔ 不是字符串、不是对象；不写就整格别带）')
          }
          body.edges = args.edges
        },
      },
      alignment: {
        write(body, args) {
          if (args.alignment === undefined) return
          const value = args.alignment
          if (!isPlainObject(value)) {
            throw new Error('alignment（对齐结论）需要对象 {merges:[{survivor, absorbed, reason?}], noMerges:[{a, b, reason}]}（⛔ 不是字符串、不是数组；不写就整格别带）')
          }
          body.alignment = value
        },
      },
      // ──：第 2 关交工时那一格**可选**的结构化值 ────────────
      // 病（本票面第 1 条）：服务端 `actions/chapters.js` 的 `case 'gate'` 从 `body.values` 收内容
      // （`actions/chapters.js` 的 `case 'gate'` 读 `isPlainObject(body.values)` 那一处），而**这一张表**
      // 与 `parameters` 里都没有 `values`
      // ⇒ 工具把它从请求体里丢干净 ⇒ 主笔交不出这一格，`决策/05.json` 的 `values.boards` 永远空着，
      // 期一那条上线判据（「第 2 关拍板后基线里至少一块来自结构化值」）也永远不成立。
      // 强度＝**只验形状**，而且形状判断**只有一份**（`src/board-values-contract.js`，
      // `valuesBoardsProblems()`）：服务端写点读的是同一份 ⇒ ⛔ 这里不另拼一半。
      // ⚠️ **不写就整格别带**（那一轮决定 2／11）：`args.values === undefined`
      // 时**一个键都不写**——⛔ 不许填空数组／`null` 占位（`[]` 会被读成「这本书一块都不要」）。
      // ⚠️ 「内容对不对」不在这里判：编号查不到名字是交付期那一项 `fail`（翻译点），不是入参闸。
      values: {
        write(body, args) {
          if (args.values === undefined) return
          const value = args.values
          if (value === null || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('values（这一站的结构化值）需要对象 {boards?: [板块编号…], form?: "<体式 slug>", style?: "<风格 slug>", size?: "<体量 slug>"}（⛔ 不是字符串、不是数组；不写就整格别带）')
          }
          const problems = valuesBoardsProblems(value)
          if (problems.length > 0) throw new Error(`values 写坏了：${problems.join('；')}`)
          // 期二实施：`values.form` 的**形状**也在这道闸上说清（存在性与支持矩阵归服务端写点）。
          const formProblems = formCellProblems(value)
          if (formProblems.length > 0) throw new Error(`values 写坏了：${formProblems.join('；')}`)
          // `values.style`／`values.size` 的**形状**也在这道闸上说清。
          // 工具面看不到包登记表，所以只判 slug 形状；「未知值 400 并点名可选值」归服务端写点。
          const packProblems = packValueProblems(value)
          if (packProblems.length > 0) throw new Error(`values 写坏了：${packProblems.join('；')}`)
          // ADR-0067：第 3 关的教学点预算也走 `values` 这一格进工具，落到服务端的 `body.budget`
          // （服务端 `case 'gate'` 读的是 `body.budget`，不是 `values.budget`）。
          if (value.budget !== undefined) {
            const budget = value.budget
            if (budget === null || typeof budget !== 'object' || Array.isArray(budget)) {
              throw new Error('values.budget（教学点预算）需要对象 {version:1, chapters, perChapterMax:20, budget, required, reference, cut}（⛔ 不是字符串、不是数组）')
            }
            body.budget = budget
            const { budget: _dropped, ...rest } = value
            body.values = rest
            return
          }
          body.values = value
        },
      },
      // gate 三段共用一句文案（今天就是一句：缺哪一段报的都是它）。
      title: { msg: '交工 gate 需要 title/summary/detail 三段', ...textField('title') },
      summary: { msg: '交工 gate 需要 title/summary/detail 三段', ...textField('summary') },
      detail: { msg: '交工 gate 需要 title/summary/detail 三段', ...textField('detail') },
      chaptersJson: {
        msg: '交工 outline 需要 chaptersJson（JSON 数组字符串）',
        ...textField('chaptersJson'),
      },
      // 服务端收 JSON 字符串；样例章建议与理由（下面两格）一并带上。
      // ⚠️ `goldChapter`／`goldChapterReason` 是**可选**（票面曾把这两格写成必填，盘上不是）：
      // 不成形状就整格不转发——**今天就是「静默不带」**，本票不动它（收严＝行为变化）。
      goldChapter: {
        write(body, args) {
          if (Number.isSafeInteger(Number(args.goldChapter))) body.goldChapter = Number(args.goldChapter)
        },
      },
      goldChapterReason: textField('goldChapterReason'),
      // ⚠️ 这里**没有** `>= 1`：同形的 `chapter-assemble`／`gold-chapter-set` 两处有下界，而交工
      // chapters 这一格今天只判「是不是安全整数」。**按现状保留**——收紧是一次行为变化，不在本票。
      chapter: {
        msg: '交工 chapters 需要 chapter（第几章）',
        write(body, args) {
          if (Number.isSafeInteger(Number(args.chapter))) body.chapter = Number(args.chapter)
        },
      },
      handledReviews: {
        // 交工点名销号——把 handledReviews **原样**透传给服务端（机器只给点名的置为已处置）。
        // 必须是真数组：服务端按 `Array.isArray` 判真假，字符串会被当成「一条都没点名」⇒
        // 这一格**在写但型别不对当场抛**，不是静默不带（缺席才是「不点名」，那是合法的）。
        write(body, args) {
          if (args.handledReviews === undefined) return
          if (!Array.isArray(args.handledReviews)) {
            throw new Error('handledReviews 需要数组 [{id, how}]（每条点名一条抽查意见）')
          }
          body.handledReviews = args.handledReviews
        },
      },
      preface: {
        msg: '交工 merge 需要 preface（前言文本）',
        ...textField('preface'),
      },
      report: {
        msg: '交工 final 需要 report（自查报告）',
        ...textField('report'),
      },
      styleCheck: {
        // 终检交工转发 styleCheck——这是这条契约的**产品侧唯一发送点**（此前只有测试会写它）。
        // 判据一个字不放宽：漏一条 active 风格线照样由服务端 400 打回；型别不对当场抛（同 handledReviews）。
        write(body, args) {
          if (args.styleCheck === undefined) return
          if (!Array.isArray(args.styleCheck)) {
            throw new Error('styleCheck 需要数组 [{id, status, note?, chapter?}]（每条生效中的风格线一条去向）')
          }
          body.styleCheck = args.styleCheck
        },
      },
      redoCheck: {
        // 驳回意见的**逐条交代**（与 `styleCheck` 同一形状、同一强度）。
        // 与 styleCheck 一样：缺席不在这里判（拆条没落账时由服务端点名拒收），但**写了的型别错当场抛**
        // ——静默不带会让 AI 以为自己交代过了，而服务端报的是另一件事。
        write(body, args) {
          if (args.redoCheck === undefined) return
          if (!Array.isArray(args.redoCheck)) {
            throw new Error('redoCheck 需要数组 [{item, status, note?, where?}]（对落账的每条驳回意见一条去向）')
          }
          body.redoCheck = args.redoCheck
        },
      },
      // ── 评审修补 · 那一轮收口：`stage-submit` 的 must 包依据 ────────────────
      // 病（只读评审）：服务端 `actions/chapters.js` 的 `case 'gold'`／`case 'chapters'` 从
      // `body.uses` 收「本阶段 must 包各报一行原文」，而**这一张表**（fields／byStage）与
      // `parameters` 里都没有 `uses` ⇒ 工具按白名单组 body 时整格丢掉：小说书在 gold／chapters
      // 缺 uses **必然** 400（「本阶段有 must 包没报依据」），AI 连补报都传不上去。
      // 强度＝**只验形状**（同 `handledReviews`／`styleCheck`）：写了的型别错当场抛；缺席合法
      // （服务端按 manifest 判要不要报）。quote 是否真是包里的整行、id 在不在本阶段 manifest，
      // 归服务端 `submitUsesProblem()`（唯一语义出处），⛔ 这里不另读包、不另判一遍。
      uses: {
        write(body, args) {
          if (args.uses === undefined) return
          const value = args.uses
          if (!Array.isArray(value)) {
            throw new Error('uses 需要数组 [{id, quote}]（一包一行；不写就整格别带）')
          }
          for (let index = 0; index < value.length; index += 1) {
            const row = value[index]
            if (!isPlainObject(row)) throw new Error(`uses 第 ${index + 1} 条不是对象（要 {id, quote}）`)
            if (!isNonEmptyText(row.id)) {
              throw new Error(`uses 第 ${index + 1} 条的 id 不是非空字符串（要包 \`## 机器面.id\`）`)
            }
            if (!isNonEmptyText(row.quote)) {
              throw new Error(`uses 第 ${index + 1} 条（${row.id}）的 quote 不是非空字符串（要从包文件里逐字抄一整行）`)
            }
          }
          body.uses = value
        },
      },
    },
    // `stage → { required, optional }`：**这一张表**同时决定校验哪几格与组 body 时取哪几格。
    byStage: {
      // `readerSlices`（片）是**可选**书级键——
      // 「主笔没产」合法（退化归消费侧现算），所以不进 `required`；交了的形状由服务端 400。
      // `readerQuestionnaire`（题面）同一条口径——
      // **可选**（不交就发今天的确定性卷），交了的形状由服务端那一道闸 400 点名。
      // `edges`／`alignment`（对齐小助手带回的两件）也是**可选**——老书合并件里没有图键时缺席合法；
      // 交了的语义由服务端 `knowledge-map-merge.js` 判（见 `fields.alignment` 那段注记）。
      explore: { required: ['teachingFocus', 'chapterSuggestion'], optional: ['readerSlices', 'readerQuestionnaire', 'edges', 'alignment'] },
      gate: { required: ['title', 'summary', 'detail'], optional: ['values'] },
      // 站 7 交工那一格**可选**的结构化值（组合：boards／perChapter／rejected／
      // cardHash）。⛔ 不交也合法（老书／没有组合的书走老路）；交了就必须是好形状（服务端 400 点名）。
      outline: { required: ['chaptersJson'], optional: ['goldChapter', 'goldChapterReason', 'values'] },
      // **站 3 这一格此前整行缺席**（`byStage` 里没有 `goal`）
      // ⇒ `body.goals` 既不校验也不转发，服务端永远收不到。它与 `explore` 同一条形状：
      // 内容是主笔唯一的产物，缺了就是「没得可落盘」，必须本地先拦、并把该交什么说清。
      goal: { required: ['goals'] },
      chapters: { required: ['chapter'], optional: ['handledReviews', 'uses'] },
      merge: { required: ['preface'] },
      final: { required: ['report'], optional: ['styleCheck', 'redoCheck'] },
      // 评审修补：gold 站**有** stage-submit 分支（`actions/chapters.js` 的 `case 'gold'`），它同样
      // 收 `uses`。此前这里整行缺席 ⇒ `stageSubmitBody()` 只转发 `stage`，gold 站的 must 包依据
      // 永远交不上去。gold 站没有章节号参数（`goldN(subMeta)` 自己算），所以这一行只有可选 uses。
      gold: { required: [], optional: ['uses'] },
    },
  },
  // ── 代用户操作：本票从 switch 收上来的五条 ──────────────────────────────────────────────
  'book-create': {
    required: ['name', 'goal'],
    fields: {
      name: { msg: '建书需要书名 name', ...textField('name') },
      goal: { msg: '建书需要学习目标 goal', ...textField('goal') },
    },
  },
  'book-rename': {
    required: ['name'],
    fields: {
      name: { msg: '改名需要新书名 name', ...textField('name') },
    },
  },
  'book-set-goal': {
    required: ['goal'],
    fields: {
      goal: { msg: '改目标需要 goal', ...textField('goal') },
    },
  },
  'gate-decide': {
    required: ['gate', 'version', 'approved'],
    fields: {
      gate: {
        msg: '拍板需要 gate 拍板序号',
        write(body, args) {
          if (args.gate !== undefined && args.gate !== null && args.gate !== '') body.gate = String(args.gate)
        },
      },
      version: {
        msg: '拍板需要 version 版本号',
        write(body, args) {
          if (typeof args.version === 'number') body.version = args.version
        },
      },
      approved: {
        msg: '拍板需要 approved（true=通过/false=驳回）',
        write(body, args) {
          if (typeof args.approved === 'boolean') body.approved = args.approved
        },
      },
    },
  },
  rollback: {
    required: ['snapshot'],
    fields: {
      snapshot: {
        msg: '回退需要 snapshot 序号',
        write(body, args) {
          if (Number.isSafeInteger(Number(args.snapshot))) body.snapshot = Number(args.snapshot)
        },
      },
    },
  },
  // ──：驳回意见的拆条落账 ──────────────────────────────────────
  // 只做**参数形状**（`redoItems` 必须是数组）；「每段是不是意见原文的连续一段」「顺序对不对」
  // 由服务端那一处判（`src/workflow/final-redo.js`）——⛔ 不在这里手抄第二份判据。
  'final-redo-items': {
    required: ['redoItems'],
    fields: {
      redoItems: {
        msg: 'final-redo-items 需要 redoItems（数组：把用户那句意见拆成若干段，每段是意见原文的连续一段）',
        write(body, args) {
          if (args.redoItems === undefined) return
          if (!Array.isArray(args.redoItems)) {
            throw new Error('redoItems 需要数组（每段是意见原文里的连续一段）')
          }
          body.redoItems = args.redoItems
        },
      },
    },
  },
  // ──：图上「意见」通路进 AI 闭包的那一格 ────────────────
  // 只做**参数形状**（必填 `key`／`verdict`）：取值域（`不讲`／`要讲`、两档理由）仍由服务端那
  // 唯一一处判（`actions/chapters.js` 的 `case 'graph-opinion'`）——⛔ 不在这里手抄第二份闭集。
  // ⚠️ 理由档那一格**叫 `verdictReason`**（映回载荷的 `reason`）：`reason` 今天归 `pause`，
  //    复用会把「中断原因」与「排除理由」记成同一个词（`GLOSSARY.md` 一号三用那条纪律）。
  'graph-opinion': {
    // 两组载荷二选一：图上意见 `{key, verdict, verdictReason?}`；或选材判簇交回 `selectionResult`。
    required: [],
    optional: ['key', 'verdict', 'verdictReason', 'selectionResult'],
    fields: {
      key: { msg: '图上意见需要 key（知识地图上那张卡的卡键）', ...textField('key') },
      verdict: {
        msg: '图上意见需要 verdict（不讲／要讲）',
        write(body, args) {
          if (isNonEmptyText(args.verdict)) body.verdict = args.verdict.trim()
        },
      },
      verdictReason: {
        // 可选：不写＝服务端按缺省那一档（`不需要`）记；代笔那一跳**必须**显式写 `已经会`。
        write(body, args) {
          if (isNonEmptyText(args.verdictReason)) body.reason = args.verdictReason.trim()
        },
      },
      selectionResult: {
        // 选材判簇（ADR-0070）：主笔把子助手交回的严格 JSON 走这一格交回，机器校验后落盘。
        write(body, args) {
          if (args.selectionResult === undefined) return
          const value = args.selectionResult
          if (value === null || typeof value !== 'object' || Array.isArray(value)) {
            throw new Error('selectionResult（选材判簇 JSON）需要对象（⛔ 不是字符串/数组；不交就整格别带）')
          }
          body.selectionResult = value
        },
      },
    },
  },
})

/**
 * 跑一行的字段规则：`required` 里的格子缺席／不合法 ⇒ 按该格的 `msg` 抛；
 * `optional` 里的格子缺席就**不进 body**（＝今天那些 `...(cond ? { k: v } : {})`）。
 */
function runParamRow(fields, row, body, args) {
  for (const key of [...row.required, ...(row.optional ?? [])]) fields[key].write(body, args)
  for (const key of row.required) {
    if (body[key] === undefined) throw new Error(fields[key].msg)
  }
  return body
}

/** 组一条代用户操作动作的 body（值全由表给；`preValidate` 跑的就是这一段）。 */
function actionParamsBody(actionName, args) {
  const rule = ACTION_PARAM_RULES[actionName]
  if (rule === undefined) throw new Error(`参数规则表里没有登记的动作: ${actionName}`)
  const body = runParamRow(rule.fields, rule, {}, args)
  if (actionName === 'graph-opinion' && args.selectionResult === undefined) {
    // 老载荷（图上意见）照旧必填 key／verdict；选材判簇那一组只交 selectionResult。
    if (!isNonEmptyText(args.key)) throw new Error(rule.fields.key.msg)
    if (!isNonEmptyText(args.verdict)) throw new Error(rule.fields.verdict.msg)
  }
  return body
}

/** 组 `stage-submit` 的 body：先 `stage`（必填），再按 stage 那一行取字段（同一张表的第二层）。 */
function stageSubmitBody(args) {
  const rule = ACTION_PARAM_RULES['stage-submit']
  const body = runParamRow(rule.fields, rule, {}, args)
  const row = rule.byStage[body.stage]
  // 未登记的 stage：**照今天**——不拦、原样转发给服务端判（表故意比现实窄）。
  return row === undefined ? body : runParamRow(rule.fields, row, body, args)
}

/**
 * 协作动作的本地预校验：不联网即可拦下明显错参（也便于测试；错误信息要能指导 AI 下一步怎么引导用户）。
 * 这是协作动作参数的**单一校验落点**：execute switch 只负责组 body、不再重复校验——改参数规则只改这一处。
 *
 * ⚠️ 那一轮**之前**这句话不成立：`stage-submit` 六个分支与建书／改名／
 *   改目标／拍板／回退把参数校验内联写在 switch 里（跑在 `GET /textbook/projects` **之后**）。
 *   那几族现在收进上面那张 `ACTION_PARAM_RULES` 表——本函数跑的就是 switch 组 body 的**同一段**。
 * ⚠️ 仍住在本函数下面那个 switch 里的：`gold-opinion` 的枚举、`waive` 的「其他」点名等条件必填。
 * ⚠️ **状态**错不在这里：`这个会话还没有书` 在 `execute` 里、projects 查询**之后**报出——
 *   它是状态错不是参数错，本票没动它（离线早退只覆盖参数错）。
 */
function preValidate(actionName, args) {
  // 表驱动的那一族：跑的就是 execute 组 body 的**同一段代码**
  // ——产物丢掉、校验留下。所以「校验过了但组包缺项」在这里没有第二处可漏。
  if (actionName === 'stage-submit') { stageSubmitBody(args); return }
  if (ACTION_PARAM_RULES[actionName] !== undefined) { actionParamsBody(actionName, args); return }
  const need = (cond, msg) => { if (!cond) throw new Error(msg) }
  switch (actionName) {
    case 'agent-assign': {
      // 派单的形状与本书实际值都由机器代填 ⇒ 缺档位／缺对应的号
      // 必须在**发出第一个请求之前**就被拦下（服务端同样会拒，但那一轮往返是白花的）。
      // ⚠️ 参数名是 `dispatchKind`（**不是** `kind`）：`kind` 已被 `gold-opinion` 占（意见类型），
      // 一词两义正是这里要治的病（code-review 规范轴 findings ⑦）。
      const kinds = dispatchKinds()
      need(typeof args.dispatchKind === 'string' && kinds.includes(args.dispatchKind),
        `agent-assign 需要 dispatchKind（${kinds.join('|')}）`)
      const positive = (value) => Number.isSafeInteger(Number(value)) && Number(value) >= 1
      if (args.dispatchKind === 'writing' || args.dispatchKind === 'audit') {
        need(positive(args.chapter), `agent-assign(dispatchKind=${args.dispatchKind}) 需要 chapter（第几章，1 起）`)
      }
      // ⚠️ `shard` 是**可选**的，但填了就必须合法：它决定落盘分片号，静默归一成 1 会把两路
      // 写进同一片（服务端同样按「缺＝1、填错＝400」断，这里是同一个口径的本地早退）。
      if (args.shard !== undefined && args.shard !== null && args.dispatchKind === 'writing') {
        need(positive(args.shard), 'agent-assign(shard) 需要第几号分片（1 起；不拆成多路就不用填）')
      }
      if (args.dispatchKind === 'close-reading') need(positive(args.material), 'agent-assign(dispatchKind=close-reading) 需要 material（材料序号，1 起）')
      if (args.dispatchKind === 'final-check') need(positive(args.scope), 'agent-assign(dispatchKind=final-check) 需要 scope（分路序号，1 起）')
      break
    }
    case 'progress': {
      // 那一轮 · 债-11：越界 `chapter`／枚举外 `stage` 以前**静默丢**
      // （展开成 `{}` 不转发），AI 看不见自己写错了。今天**离线拒收并点名**——
      // 判据的单一出处是 `domain-rules.progressFieldProblem`（上限那一半要读书，这里读不到，
      // 所以工具面只判形状、上限由服务端在同一条判据上补）。一个请求都不发。
      const problem = progressFieldProblem(args.chapter, args.stage)
      need(problem === null, problem ?? '')
      break
    }
    case 'style-note':
      need(isNonEmptyText(args.text), 'style-note 需要 text（风格意见内容）')
      break
    case 'intervene':
      // `source` 有两档（commit d3446817）：缺省／`chat`＝用户自己在对话里说的；`ask_user_question`
      // ＝AI 把提问卡上的选择代记进账（不算人开口、不停自动跑）。这里**只断形状不拦枚举**：
      // 服务端按「不是 `ask_user_question` 就按用户那一档」收，老调用方一个字不改——⛔ 不新增 400。
      need(isNonEmptyText(args.text), 'intervene 需要 text（留言内容）')
      break
    case 'waive':
      // ⚠️ 工具面**只判形状**：这一格能不能建由服务端按 `decisionRightsOf()` 判（票
      // `audit-convergence/05`）——AFK 关着时 agent 通道一律 400，撤销过的格也不许由 AI 重登记。
      // ⛔ 别在这里再判一遍「AFK 开没开」：那是第二份口径，且工具面拿不到书账本。
      need(typeof args.item === 'string' && args.item !== '', 'waive 需要 item（豁免项）')
      need(isNonEmptyText(args.userNote),
        '豁免必须由用户手输原因（userNote）才能放行；请用户在对话里直接说明，你转交后再调用')
      // 2026-10-06 裁决：豁免作用域＝**哪一条检查／哪本书／哪一章**。
      // `item=other` 时机器不知道该放行哪一条 ⇒ 本地先拦（不联网、一个请求都不发），
      // 理由与 `explore-confirm` 那一格同：缺参的服务端行为要么静默、要么让人多跑一趟。
      need(args.item !== 'other' || isNonEmptyText(args.note),
        '豁免「其他」必须点名放行的是哪一条检查（note，如「块组重复」）——一次只放行点名的那一条，不知道是哪一条就别用它')
      break
    case 'style-note-revoke':
    case 'waive-revoke':
    case 'intervene-done':
    case 'gold-opinion-revoke':
      need(typeof args.id === 'string' && args.id !== '', `${actionName} 需要 id`)
      break
    case 'gold-opinion':
      need(['dislike', 'drop', 'change'].includes(args.kind), 'gold-opinion 需要 kind（dislike|drop|change）')
      need(isNonEmptyText(args.wish), 'gold-opinion 需要 wish（一句话说明）')
      break
    case 'gold-chapter-set':
      need(Number.isSafeInteger(Number(args.chapter)) && Number(args.chapter) >= 1, 'gold-chapter-set 需要 chapter（目标样例章章号，1 基）')
      break
    case 'outline-confirm':
      need(typeof args.approved === 'boolean', 'outline-confirm 需要 approved（true/false）')
      break
    case 'explore-confirm':
      // 走查：探查结果确认（true=进设计；false=归档重做、可带一句哪里不满意）。
      // ⚠️ 这一格**必须**有：服务端 `gates.js` 那一支是 `body.approved === true`，
      // 缺参**静默按「驳回重做」**走——本地先拦，免得 AI 漏参把用户的探查结果归档掉。
      // ⚠️ code-review 规格轴 C1（2026-10-06）：这里**只断 `approved`**，`note` 是**可选**的
      // ——工作台那条路故意允许不填（`src/ui/confirm-cards.js` 逐字写着「不填也能重做」，
      // `client-entry.js` 也照旧发 `note: ""`）。所以**文案必须与这条实现等强**：
      // 原先那句「必带一句哪里不满意」是**声称比实现强**（code-review 的 C1）。
      // ⛔ 没有把它改成「真拦」：那要服务端也把 note 断成非空，等于**收掉一条界面已承诺的通路**。
      need(typeof args.approved === 'boolean', 'explore-confirm 需要 approved（true=满意继续，false=让 AI 重做；note 是可选的一句哪里不满意，不填也能重做）')
      break
    case 'gold-draft-approve':
      // 站 8「这一稿行不行」的表态
      // （true=「这一稿行，下一步定字数」；false=「不满意，重写这一章」）。两支都落 `工作区/决策/08.json`，
      // ⛔ 都不推进阶段——定稿仍是 `gold-approve`（站 9 之后那一下）。
      need(typeof args.approved === 'boolean', 'gold-draft-approve 需要 approved（true=这一稿行，false=不满意，重写这一章）')
      break
    case 'gold-approve':
      // 走查：范例章定稿确认（true=继续写全书；false=推翻重写）。
      need(typeof args.approved === 'boolean', 'gold-approve 需要 approved（true=定稿继续，false=推翻重写）')
      break
    case 'chapters-review-confirm':
      need(typeof args.approved === 'boolean', 'chapters-review-confirm 需要 approved（true=都过了，开始合并）')
      break
    case 'deep-modify':
      need(typeof args.segment === 'string' && args.segment !== '', 'deep-modify 需要 segment（历史段 key，如 outline/chapter-2）')
      need(isNonEmptyText(args.note), 'deep-modify 需要 note（这次要改什么）')
      break
    case 'audit-submit':
      // 不带 auditJson 就验书里那份 工作区/audit-NN.md；带了必须是 JSON 字符串（服务端按字符串判真假）。
      need(args.auditJson === undefined || typeof args.auditJson === 'string',
        'audit-submit 的 auditJson 必须是 JSON 字符串（或省略——机器直接验书里的 工作区/audit-NN.md）')
      break
    case 'chapter-assemble': {
      // 机器拼章正文（commit 7821def2）：
      // · 省略 chapter ⇒ 批量：把大纲内所有「分片比正文新」的章一次拼完（落一条汇总事件）；
      // · 单个章号 ⇒ 单章显式拼（覆盖语义，原样不动）。
      // ⚠️ 章号数组只在**服务端动作**那一层收（`actions/chapters.js`）：本工具的参数 schema 与
      //   冻结基线逐项对齐（`test-agent-tool-baseline.mjs`），`chapter` 仍是 `number` —— 那一格
      //   是冻结基线的契约面，这次不放宽它。AI 侧一次的入口就是「省略」。
      const raw = args.chapter
      need(raw === undefined || raw === null
        || (Number.isSafeInteger(Number(raw)) && Number(raw) >= 1),
        'chapter-assemble 的 chapter 可以省略（一次拼全书所有「分片比正文新」的章），也可以给一个章号（1 基）')
      break
    }
    default:
      break
  }
}

async function fetchJson(fetchImpl, url, options) {
  debugLog({ stage: 'fetch', url })
  let res
  try {
    res = await fetchImpl(url, options ?? { headers: { Accept: 'application/json' } })
  } catch (error) {
    debugLog({ stage: 'fetch-error', url, message: String(error?.message ?? error) })
    throw error
  }
  let json = null
  try { json = await res.json() } catch { json = null }
  debugLog({ stage: 'fetch-done', url, status: res.status, json })
  if (!res.ok) throw new Error((json !== null && typeof json.error === 'string' ? json.error : '') || `HTTP ${res.status}`)
  return json
}

function sessionIdOf(exec) {
  const id = exec?.agent?.session?.id
  if (typeof id !== 'string' || id === '') throw new Error('拿不到当前会话，请确认在造书模式会话里使用')
  return id
}

function renderText(args, value) {
  return [{ type: 'text', text: JSON.stringify(value, null, 1) }]
}

// ── `workbench_status` 按工序切片（spec 实现决策 15）──────────────
//
// 病：这一份返回把整本书的快照每次都整份回给主笔 AI。15 次调用的回包**正文**合计 70,178 字符，
// 而单次最大那一回里「整份关卡方案」与「整份自查报告」两件**一旦定下就不再变**的东西占了
// 65.6%–66.5%。数字与三档口径（正文／整条消息／字段级 pretty+compact）见
// `.scratch/context-budget/evidence/workbench-status-session-98d830e6.json`。
//
// 下面三件事各改一刀：**大件改指针**（`gateDetailPointer`）、**按工序投影**（`STATUS_SLICE`）、
// **顺手按条目状态过滤**（`liveItems`）。其余 19 个键常驻。
//
// ⚠️ **判定用阶段号，不用 `pendingStage`**：后者只是「机器此刻派了哪一步活」，等用户拍板／
//   等机器跑的时候它是 null，而切片要答的是「这本书现在走到哪一段」——阶段号在那一刻照样在
//   （六阶段的权威表是 `domain-rules.PHASES`，状态返回里已有 `project.phase`）。
const STATUS_SLICE = Object.freeze([
  { key: 'sources', phases: [1, 2], why: '材料清单只在材料准备／读材料挑重点这两段要用来派精读；后面几段的交办说明自己带 `materials`' },
  { key: 'pendingReviews', phases: [5], why: '要销号的工序是章交工（写完整本），机器也只在这一步按 status 为 pending 的那批拦' },
  { key: 'styleNotes', phases: [5, 6], why: '写完整本要转达、最后检查要交代去向，两段都按 status 为 active 的那批给' },
])

/** 当前阶段用不用某个切片键。表里没有登记的键一律当常驻键（漏登记＝照旧给，不是照旧不给）。 */
function sliceIncludes(key, phase) {
  const row = STATUS_SLICE.find((entry) => entry.key === key)
  return row !== undefined && row.phases.includes(phase)
}

/**
 * 按条目 `status` 取「还活着的那一批」。
 *
 * ⚠️ **过滤只能按条目状态，不能按「读过没读过」**：`ADR-0010` 明写状态面永远不会有
 * 「用户看没看过」字段，全仓也没有读取游标 ⇒ 引入「已读」语义就是凭空造一个不存在的事实。
 */
function liveItems(list, status) {
  return (Array.isArray(list) ? list : []).filter((item) => item?.status === status)
}

/**
 * 关卡方案改**指针**：路径 ＋ 字符数，不再把整份 Markdown 内联回主笔 AI 的上下文。
 *
 * 路径**不在本文件手写**——它从 `artifactDataForGate`（账本事件产物字段的单一出处）派生，
 * 再拼到读通道随包给的那个真实书夹目录上，所以主笔 AI 可以直接拿它去 `read` 全文。
 * ⚠️ 拿不到书夹目录、或提案号／版次不成形状（老书／坏数据）时给 `null`：
 *   返回一个自己并不存在的地址，比不给更坏（那正是「指针指向不存在的文件」这个病的形状）。
 */
function gateDetailPointer(gate, bookDir) {
  const text = typeof gate.detail === 'string' ? gate.detail : ''
  if (text === '') return null
  if (typeof bookDir !== 'string' || bookDir === '') return null
  const { path: rel } = artifactDataForGate(gate.gate, gate.version)
  if (rel === undefined) return null
  // 反斜杠归一只有一个出处（`domain-rules.posixSlashes`，判据 `test-book-shape.mjs` §6j）。
  return { path: posixSlashes(join(bookDir, rel)), chars: text.length }
}

/**
 * 最后检查的自查报告改**指针** ＋ 摘要（那一轮 · 承接那一轮让出的那一步）。
 *
 * ⚠️ **顺序不能反**（当时的原话）：这份指针指向的是**机器拼出来的那份条目并集**，
 * 落盘发生在 `stage-submit final`／`stage-brief` 两个面（`final-audit-summary.js`）——
 * 那一轮若先改，它会指向一个还不存在的文件。
 *
 * 三档形状，**逐档说清**（判据逐条点名，不合并成一句「形状不对」）：
 * · `null` —— 还没到最后检查这一步（`meta.finalReport` 是空的）。
 * · 指针 —— `{ path, chars, summary }`。`path` 是**书夹相对路径**（逐字取自
 *   `domain-rules.finalAuditSummaryRel`，本文件不手写文件名）；`chars` 是那份文件的字符数；
 *   `summary` 是人话摘要（**不含全文**）。
 * · 老书那一档 —— 此前 `meta.finalReport` 是**整份全文字符串**。那一份全文仍在账本事件
 *   `textbook/ai-report` 里（那本来就是展示面的来源），所以这里给一个 `path: null` 的指针 ＋ 一句
 *   「全文在账本事件里」的摘要，**不把老书那份全文又内联回上下文**——那正是这一刀要砍掉的东西。
 *
 * @param unknown stored `meta.finalReport`
 * @returns {{path: string|null, chars: number|null, summary: string}|null}
 */
function finalReportPointer(stored) {
  if (stored === null || stored === undefined) return null
  if (typeof stored === 'object' && !Array.isArray(stored)) {
    const path = typeof stored.path === 'string' && stored.path !== '' ? stored.path : null
    const chars = Number.isSafeInteger(stored.chars) ? stored.chars : null
    const summary = typeof stored.summary === 'string' ? stored.summary : ''
    return { path, chars, summary }
  }
  return {
    path: null,
    chars: null,
    summary: '最后检查自查报告（这本书交工时还没有拼装条目并集那份；全文在账本事件里）',
  }
}

/** 从 events 接口取项目详情（含交办/章节/探查摘要等）。 */
async function fetchProjectDetail(fetchImpl, base, sessionId, projectId) {
  return fetchJson(
    fetchImpl,
    `${base}/textbook/events?session=${encodeURIComponent(sessionId)}&project=${encodeURIComponent(projectId)}`)
}

/**
 * `/textbook/projects` 的**本会话视图**（判据的唯一出处是 `project-list-view.js`）：
 * 可用书才参与「当前书／点名」的选择，本会话自己的不可用桩单独拿来做一句明确提示。
 */
function projectsViewOf(payload, sessionId) {
  return {
    projects: selectableProjects(payload),
    unavailable: ownUnavailableProjects(payload, sessionId),
  }
}

/** 本会话自己的书夹失效时，给 AI 的那一句人话（⛔ 不把别的会话／无归属的桩算进来）。 */
function unavailableBookMessage(entry) {
  const state = unavailableStateLabel(entry?.unavailable)
  const reason = typeof entry?.unavailable?.reason === 'string' ? entry.unavailable.reason : 'unknown'
  return `这个会话的${state}：${entry.id}（${reason}）。先让用户把书夹放回原位或删掉这条登记，再继续。`
}

/**
 * 取「本会话的那本书 ＋ 它的书夹绝对路径」——只读产物工具的唯一入口事实。
 *
 * `book` 参数是可选的**指认**（书号／书名／文件夹名），不是检索通道：一个会话只有一本书，
 * 传了就必须对得上，对不上就报错（⛔ 不静默换成另一本）。
 *
 * @returns {Promise<{project: object, dir: string}|null>} 没有书时 `null`
 */
async function bookContextOf(fetchImpl, base, sessionId, book) {
  const list = await fetchJson(fetchImpl, `${base}/textbook/projects?session=${encodeURIComponent(sessionId)}`)
  const projects = projectsViewOf(list, sessionId).projects
  if (projects.length === 0) return null
  // 2026-12-12 会话收口那一轮：default 取「当前书」（`current` 由服务端一处判定），⛔ 不再默认第一行。
  let project = projects.find((candidate) => candidate.current === true) ?? projects[0]
  if (isNonEmptyText(book)) {
    const wanted = book.trim()
    const matched = projects.find((candidate) => candidate.id === wanted
      || candidate.name === wanted
      || candidate.folder === wanted)
    if (matched === undefined) {
      throw new Error(`书号对不上：本会话当前的书是「${project.name ?? project.id}」，不是「${wanted}」`)
    }
    project = matched
  }
  const detail = await fetchProjectDetail(fetchImpl, base, sessionId, project.id)
  if (typeof detail?.dir !== 'string' || detail.dir === '') {
    throw new Error('拿不到这本书的书夹目录：没有目录就没法读产物（不是产物本身的问题）')
  }
  return { project, dir: detail.dir }
}

/**
 * 注册本插件的工具行。
 *
 * @param ctx 宿主 ctx（只读 `ctx.tools`；另读**可选**服务 `ctx.get('webApp')`，见 {@link advertisedBaseUrl}）。
 * @param config 宿主给的配置；`baseUrl` 是**回落链的一环**，不是唯一出处。
 * @param deps **internal seam**：`deps.fetchImpl` 让测试把自己那张
 *   传输递进来，而不是替换 `globalThis.fetch`。**不进任何 caller 要知道的 interface**——
 *   照 `src/ui/artifact-read.js:35-36` 的既有口径（`createArtifactReader({ fetchImpl })`）。
 *
 *   ⚠️ **`resolveBaseUrl` 的优先级链今天是 `DSH_WEB_URL`（**仅当它与本宿主广告地址同源，或本宿主
 *   没有广告地址时**）> `config.baseUrl` > 宿主 `webApp.getAdvertisedUrl()` > 响亮失败**
 *   （2026-10-29；第三段由那一轮补上；
 *   第一段那个「同源」条件是那一轮 2026-11-14 加的——
 *   env 会被子进程继承，不同源时它是**另一台宿主**的地址）：最后那句「回落到写死的 `3080`」不再有了——
 *   那在桌面版（随机端口）上是另一个宿主／死端口。拿不到 base 时**一次请求都不发**、回一句说清原因
 *   的错误。判据是 `test-agent-tool.mjs` 「票08／票14」两节（零请求 ＋ 原因句）与「那一轮」那一节。
 *
 *   ⚠️ **地址分两拍解析**：`apply` 时先解析一次（探针／离线夹具靠这一刻的 env 把请求
 *   钉在闭端口上）；**那一刻拿不到**才在每次 `execute` 重试——宿主 `webApp` 服务可能比 preset 行
 *   晚就绪，抓一次会把地址永久冻成 `null`。两拍都拿不到 ⇒ 零请求 ＋ 响亮失败。
 *
 *   ⚠️ **`workbench_act` 里目录认得的动作先跑本地入参校验、再取 base**：
 *   地址缺失不许把「缺 userNote」这类本地错参遮住；反过来「入参合法 ＋ 地址缺失」仍是零请求的
 *   响亮失败。那一格同时钉在 `test-agent-tool.mjs`「票08」第 ⑦ 条与 `test-collab-backend.mjs` 的两条原判据上。
 *
 *   ⚠️ **每次调用时才解析连接方式**（`resolveLink`），不是在 `apply` 里抓一次：进程内服务可能
 *   比 preset 行晚就绪，而 `fetch(...)` 读的也是**调用那一刻**的全局。若在这里抓一次引用，
 *   `apply` 之后才提供 `textbookApi`／才替换 `globalThis.fetch` 的那批测试会全部失灵
 *   ——那正是本仓最常见的那种替换（`test-agent-tool.mjs` 的 fetchImpl 族依赖它）。
 */
function apply(ctx, config, deps) {
  // 地址先在这里解析一次：探针／离线夹具靠「apply 那一刻的 env」把请求钉在闭端口上
  //（`dev/host-contract-gate/web-target.js` 那一段就是读完立刻恢复 env 的）。apply 那一刻
  // 拿不到（null）才在每次 `execute` 重试——宿主 `webApp` 服务可能比 preset 行晚就绪。
  const baseUrlAtApply = resolveBaseUrl(config, ctx)

  ctx.tools.register(defineToolLocal({
    name: 'workbench_status',
    description: '查看造书工作台当前的真实状态：有没有书、进行到第几步、机器在等谁、当前交给你 AI 的任务（pendingStage）、是否在等你拍板、抽查意见、各章进度、书文件夹在哪。回答用户关于"现在进行到哪一步/面板上是什么"的问题前必查（尤其交工前查一遍有没有新抽查意见），不要凭记忆猜。⚠️ 返回按**当前工序**切片：sources 只在材料准备／读材料挑重点给，pendingReviews 只在写完整本给，styleNotes 在全章写作与最后检查给——某个键缺席说明这一段用不到它，不是读取失败，也不要为了找它反复调本工具。gate.detail 是指针（{path, chars}），要方案全文自己 read 那个 path。',
    parameters: {
      project: {
        type: 'string',
        description: '可选：书号或书名；不传用当前书',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: renderText,
    },
    async execute(args, exec) {
      const sessionId = sessionIdOf(exec)
      const link = resolveLink(ctx, config, baseUrlAtApply, deps)
      debugLog({ stage: 'status-start', base: link.base, inProcess: link.inProcess, sessionId, agent: exec?.agent?.id ?? exec?.agent?.session?.id })
      const list = await fetchJson(link.transport, `${link.base}/textbook/projects?session=${encodeURIComponent(sessionId)}`)
      const view = projectsViewOf(list, sessionId)
      const projects = view.projects
      debugLog({ stage: 'status-projects', count: projects.length })
      if (projects.length === 0) {
        if (view.unavailable.length > 0) {
          const gone = view.unavailable[0]
          const out = {
            hasBook: false,
            sessionId,
            unavailable: {
              id: gone.id,
              state: gone.unavailable.state ?? null,
              reason: gone.unavailable.reason ?? null,
            },
            message: unavailableBookMessage(gone),
          }
          debugLog({ stage: 'status-return', out })
          return out
        }
        const out = { hasBook: false, sessionId, message: '这个会话还没有书，工作台已打开建档向导（书名 + 学习目标必填），引导用户在向导里建书或先建演示书。' }
        debugLog({ stage: 'status-return', out })
        return out
      }
      // 2026-12-12 会话收口那一轮：default 取「当前书」（同会话可以有多本）；`project` 入参可显式点名。
      // 点名认不出来 ⇒ 响亮失败（⛔ 不静默换成另一本——那正是「A 的提示落进 B」的同一条病）。
      const wanted = isNonEmptyText(args.project) ? String(args.project).trim() : null
      const current = projects.find((candidate) => candidate.current === true) ?? projects[0]
      const meta = wanted === null
        ? current
        : (projects.find((candidate) => candidate.id === wanted || candidate.name === wanted || candidate.folder === wanted) ?? null)
      if (meta === null) {
        throw new Error(`书号对不上：本会话当前的书是「${current.name ?? current.id}」，不是「${wanted}」`)
      }
      const detail = await fetchProjectDetail(link.transport, link.base, sessionId, meta.id)
      const events = detail.events ?? []
      const last = events.length > 0 ? events[events.length - 1] : null
      const gate = detail.gate ?? null
      const bookDir = detail.dir ?? null
      const phase = Number.isSafeInteger(meta.phase) ? meta.phase : 1
      return {
        hasBook: true,
        sessionId,
        project: {
          id: meta.id,
          name: meta.name,
          goal: meta.goal ?? '',
          phase,
          status: meta.status ?? 'active',
          route: routeOf(meta),
          science: meta.science === true,
          folder: meta.folder ?? null,
          dir: bookDir,
        },
        // 切片 ①：材料清单只在材料准备／读材料挑重点（理由见 STATUS_SLICE）。
        // ⚠️ 这里**不再下发 `role`**——角色的唯一住处是探查段开头那一趟
        // 书级材料判定产出的 `工作区/材料判定.json`（⛔ 不回落 `meta.sources[].role`：老书留下的
        // 老值只读、不冒充新事实）。主笔拿到角色有两条路：自己读那份判定产物，或看 brief 的
        // `materials[].role`／`parallelReads[].role`（都由机器按判定产物并进去）。
        ...(sliceIncludes('sources', phase) ? {
          sources: (meta.sources ?? []).map((source) => ({
            file: source.file,
            // 三值枚举投影：主笔 AI 看得见「转失败了」这件事，
            // 不再像从前那样只拿到一个「转没转成」的真假。老书布尔由 convertedState 只读归一。
            converted: convertedState(source),
          })),
        } : {}),
        // 机器在等谁：pendingStage != null → 等你 AI 动手；awaiting-explore/awaiting-gold/awaiting-chapters-review/awaiting-final-approval/awaiting-final-decision → 等用户；关卡 awaiting → 等用户拍板。
        // ⚠️ 关卡那一支还要**再减一格** `skipped`：AFK 代拍跳过某一关时 `afk-takeover.takeGate()`
        // **不落 `textbook/gate-decision`**（走 `markUnverified`），`foldGate` 于是永远折出
        // `status:'awaiting'`——不加这一格，主笔会一直等一个**不会来的**用户拍板
        // （2026-12-11 真书 `book-mxivz72t` 屏卡死）。判据与服务端 `foldGate.skipped` 同一格。
        pendingStage: detail.pendingStage ?? null,
        pendingGate: detail.pendingGate ?? null,
        stageLabel: detail.pendingStage ?? null,
        awaitingUser: ['awaiting-explore', 'awaiting-gold', 'awaiting-chapters-review', 'awaiting-final-approval', 'awaiting-final-decision'].includes(meta.status)
          || (gate !== null && gate.status === 'awaiting' && gate.skipped !== true),
        gate: gate === null ? null : {
          gate: gate.gate,
          version: gate.version,
          status: gate.status,
          title: gate.title ?? '',
          // 摘要原样保留：它就是给「要不要读全文」这一句判断用的（那一轮决策 15「大件改摘要＋路径」）。
          summary: gate.summary ?? '',
          // 方案全文改指针 `{ path, chars }`：要全文自己 `read` 那个路径。
          detail: gateDetailPointer(gate, bookDir),
          awaiting: gate.status === 'awaiting' && gate.skipped !== true,
          // 第五态：这一关是**自动跑记成「未验」**、机器已经越过去的（`meta.skippedSteps` 那一格）。
          // 主笔据此知道「不是用户在拖、也别去点补拍」——补拍归人。
          skipped: gate.skipped === true,
          rejected: gate.status === 'rejected',
          reasons: gate.decision?.reasons ?? [],
          note: gate.decision?.note ?? '',
        },
        // 切片 ②：抽查意见只在写完整本（要销号的那一步），且只给**待处置**那批。
        ...(sliceIncludes('pendingReviews', phase) ? {
          pendingReviews: liveItems(detail.pendingReviews, 'pending'),
        } : {}),
        chapterStatus: Array.isArray(detail.chapterStatus) ? detail.chapterStatus : [],
        // 交付四数（几章通过／几条未处置／哪些章 blocked／哪些交付物在盘上）：**原样透传**服务端由
        // `workflow/delivery-readings.js` 的 `deliveryReadings()` 现算的那一格（与交付卡读的是同一个
        // 函数的同一份结果）。⚠️ AI 只许**引用**这四个数，⛔ 不许自己另算／另报一份。
        delivery: detail.meta?.delivery ?? null,
        exploreSummary: detail.exploreSummary ?? null,
        // ⚠️ `finalReport` **已指针化**（承接上一轮让出的那一步）：
        // 回包只给「路径 ＋ 字符数 ＋ 摘要」，要全文自己去 `read` 那个路径。
        // 指向的是**机器拼的那份条目并集**（五份分查的点名条目，去重不丢不重），
        // 不是自查报告本身——自查报告全文随交工上送、逐字进账本事件 `textbook/ai-report`，
        // 而给用户看的那份仍然是五份的汇总（`GLOSSARY.md`「终检结果认可」，用户故事 36）。
        finalReport: finalReportPointer(detail.finalReport ?? null),
        lastEvent: last === null ? null : { type: last.type, text: last.data?.text ?? last.data?.label ?? last.data?.title ?? '' },
        paused: detail.meta?.pause != null ? { ...detail.meta.pause } : null,
        // 当时的载体：**按下暂停时还有几条子会话在跑**这个事实（暂停那一刻记下的）。
        // 只有那个数，不含名字/编号——要看是哪几个，你自己有 list_agents。
        // ⚠️ 那一轮查实的口径：这个数**比「小助手」宽**——它**含编排脚本
        // 的成员**（脚本成员在宿主的 `listDescendants` 眼里与小助手同形：同 `parentSession`、
        // 同 `origin: 'subagent'`、活的时候同 `activity: 'running'`），而 `interrupt_agent` 对脚本成员
        // 是**静默空操作**。从那一轮起暂停自己会 kill 掉那些脚本（连带 abort 成员），所以对着这个数去
        // `list_agents` 时看到脚本成员**不必**去收（口径见 `GLOSSARY.md`「暂停」词条）。它记的是
        // kill **之前**那一刻的数（「先数、再 kill」是口径的一部分）。
        // 取值只有两种：**0**＝数出来了、确实一条都没在跑；**null**＝没暂停过，或**当时数不出来**
        // （宿主小助手服务缺席 / 调用抛错，见 `workflow/actions/collab-signals.js` 的 `countRunningSubagents`）。
        // 拿不准就查一遍 `list_agents`，别把「没显示」当「没有」。
        // ⚠️ 它**常驻**：暂停时该不该收回小助手是判据，当时的切片不许碰它（handoff §5.4 第 ③ 条）。
        pausedSubagentsRunning: detail.meta?.pause?.subagentsRunning ?? null,
        // 切片 ③：风格线只在最后检查（要逐条交代去向的那一步），且只给**生效中**那批——
        // 机器的终检验货也是按 `status === 'active'` 点名要交代的那几条（`chapters.js` 的 final 分支），
        // 两边同口径，AI 照这一份点名就够。`superseded`（用户收回）与已翻转的 `adopted`／`conflict` 挡掉。
        ...(sliceIncludes('styleNotes', phase) ? {
          styleNotes: liveItems(detail.meta?.styleNotes, 'active')
            .map((n) => ({ id: n.id, text: n.text, status: n.status, note: n.note ?? null })),
        } : {}),
        waivers: detail.meta?.waivers ?? [],
        // ⚠️ 留言**常驻**：它是「许愿级的协作信号」，交办说明（brief.hints）在铺章与最后检查两段
        // 都要靠它提醒「先处理再继续」（`engine.js` 的两处 hint），而那是状态返回之外的载体。
        // 读通道那一侧已经按 `status === 'pending'` 过滤过（`workflow.js` 的 `/textbook/events`），
        // 本工具原样透传，不自己再写一份口径。
        pendingInterventions: detail.pendingInterventions ?? [],
        outline: { awaiting: detail.meta?.status === 'awaiting-outline', redoNote: detail.meta?.outlineRedoNote ?? null },
        gold: {
          awaiting: detail.meta?.status === 'awaiting-gold',
          opinions: (detail.meta?.goldOpinions ?? []).filter((o) => o.status !== 'revoked'),
          sealed: detail.meta?.goldSealed ?? null,
        },
        // 全章过目闸门（F18）：全章写完后等用户过目；chaptersReviewed 旧书无字段按 false 兜底。
        chapters: {
          awaitingReview: detail.meta?.status === 'awaiting-chapters-review',
          reviewed: (detail.meta?.chaptersReviewed ?? false) === true,
        },
      }
    },
  }))

  ctx.tools.register(defineToolLocal({
    name: 'workbench_act',
    // ⚠️ **恒载预算**（ADR-0061 决策 7，`test-prompt-budget.mjs`）：每次请求都付这一段。清单里的
    // 动作名已由 `action` 参数的枚举列全，这里只留**流程关键、光看名字看不出来**的那几条；
    // 其余（CRUD／gold 各档／读卷…）的用法归站卡与 brief——别再把同一串名字抄第二遍。
    // 两句纯名单（四个 `*-confirm` 的「四确认」与 `style-note／pause／intervene`）
    // 为压恒载删过；后来把那五个名字压成一句「动作含…」补回（测试要求它们仍在
    // 工具描述里），同时删掉「其余动作见 action 名单。」并把「以下动作需用户操作，AI 不可调用」压成
    // 「仅用户可调」，净增仍是正预算内。
    // `waive` 那一句补一个**光看名字看不出来**的边界（AFK 关着时
    // agent 通道建不了豁免，见 `collab-signals.js` 的 `decisionRightsOf()` 判据）。
    description: '与造书工作台交互。① 内务直接调；② 代用户操作须明确同意；③ 代笔只用 graph-opinion 勾「已经会」的条目。何时用：stage-brief 开工；progress 只为对账，不是上报进度；stage-submit 交工；agent-assign 派小助手；chapter-assemble 机器自动拼，只有手改正文后要强制重拼才调；audit-submit 交审计；final-redo-items 终检驳回；deep-modify/deep-undo 改历史；waive 豁免（关着自动跑时建不了）；gold-opinion／gold-revise／gold-chapter-set 范例章。style-note/pause/intervene/outline-confirm/chapters-review-confirm。以下动作需用户操作，AI 不可调用：review、review-revoke、gold-target-words-set。',
    parameters: {
      action: {
        type: 'string', required: true,
        // 33 项**逐字从契约面动作目录派生**（见文件头那节）。两个用法分两类、每个动作要带哪些
        // 参数，见工具顶层说明与下面各字段自己的说明——**枚举那一格不重抄一遍**。
        description: `${AGENT_ACTION_NAMES.join('|')}`,
      },
      stage: { type: 'string', description: `阶段名 ${ACT_STAGE_ENUM}；progress：${CHAPTER_PROGRESS_STAGES.join('|')}（配 chapter）` },
      segment: { type: 'string', description: 'deep-modify：段 key（explore|gate-1..3|outline|gold|chapter-N|merge|final）' },
      // —— stage-submit 各阶段的交付内容 ——
      title: { type: 'string', description: '交工 gate：一句话标题' },
      summary: { type: 'string', description: '交工 gate：给用户看的人话摘要（约 300 字）' },
      // ⚠️ 这一格原来还有一句「（你自己要回看就按有界读法去读那一份，
      //     别把整份方案再内联一遍进上下文）」——2026-11-25 收口时删掉：它是**写给读代码的人的设计理由**
      //     （同一件事在 ADR-0030「三刀」与 `audit-and-testing.md §九` 回灌三件套里都有），模型读它零收益。
      detail: { type: 'string', description: '交工 gate 必填：页面全文（可写「见文件」）；progress 可选：细化说明' },
      // —— stage-submit goal 的交付内容——
      //    站 3「学完能做到什么」那 3–5 条：**它们的载体是 `工作区/目标-vM.md`，而写侧是机器**
      //    （交工那一刻按 `nextGoalDocVersion()` 现算版本号再落盘）。所以这一格交的是**内容**，
      //    ⛔ 不是文件名、也不是版本号——AI 不指定落点，也就无从指着上一版。
      goals: {
        type: 'array',
        items: { type: 'string' },
        // ⚠️ 2026-12-13 · 恒载预算（ADR-0061 决策 7，resident ≤8,000）给 `edges`／`alignment`
        //    两格让位：原句尾「；机器落 工作区/目标-v<版本>.md」删掉（落点由机器现算，AI 不指定，
        //    见下面 `fields.goals` 那段注记；等价事实住在站卡）。
        description: '交工 goal：3–5 条「学完能做到什么」，一条一句',
      },
      // —— stage-submit explore 的交付内容（合并件改机器拼装，主笔只交书级键）——
      //    从那一轮起书级聚合是**三件**：teachingFocus／chapterSuggestion
      //    （逐字搬运族）＋ readerSlices（片，拼接族、**可选**）。
      teachingFocus: {
        type: 'array',
        items: { type: 'string' },
        // ⚠️ 同一笔让位：原句尾「；机器叠进 工作区/knowledge-map.json」删掉（机器侧落点，模型读它零收益）。
        description: '交工 explore：书级教学重点/难点，一条一句',
      },
      chapterSuggestion: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            source: { type: 'string' },
            points: { type: 'array', items: { type: 'string' } },
          },
          required: ['title'],
          additionalProperties: false,
        },
        description: `交工 explore：章节建议 [{title,source,points}]（${CHAPTER_COUNT_POLICY_TEXT}）`,
      },
      readerSlices: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string' },
            description: { type: 'string' },
            members: { type: 'array', items: { type: 'string' } },
          },
          required: ['name', 'members'],
          additionalProperties: false,
        },
        description: '交工 explore：语域片 [{name,description?,members}]；members 按知识点 title',
      },
      // 读者问卷的**题面**（AI 写的那一份）。
      // 形状的七条判据（片名在册、title 是片成员、字数、why 必填、纸面暗示、禁问项、不交也合法）
      // 住服务端那一道闸（唯一出处）；这里只说「交什么」，⛔ 不把七条再抄一遍。
      //
      // ⚠️ **声明面只有两格**（`type: 'object'` ＋ 那一句 description）：七条判据里有四条
      // （片名在册／title 是片成员／字数上限／why 必填）**要拿合并件与你交的片比**，工具面看不到
      // 合并件、重不起那份量法；把形状在 schema 里抄一遍只会多出一份会漂的副本
      // （`shorthandToJsonSchema` 只搬 `type`／`description`／`enum`／`items` 四个键，嵌套 properties
      // 本来也搬不进去）。⇒ 形状的唯一出处是服务端那道闸，本格只声明「这一格是对象」。
      readerQuestionnaire: {
        type: 'object',
        description: '交工 explore：问卷题面 {estimate?,slices:[{slice,lead?,items:[{title,ask,why,hint?}]}]}；ask≤60、why≤25、hint≤60',
      },
      // ── stage-submit explore：对齐小助手带回的两格（书级边 ＋ 合并结论）──────────
      // ⚠️ 声明面只这两行（`type` ＋ 一句话）：形状的唯一出处是服务端
      // `knowledge-map-merge.js` 的 `alignmentProblems()`（工具面看不到合并件，重不起那份量法）；
      // 这里⛔ 不抄第二份形状——抄一份就是会漂的副本。
      // ⚠️ 两句说明合计 70 字符，**其中 68 是从四格既有说明里砍出来的**（`goals`／`teachingFocus`
      //   尾部的机器落点、`verdictReason` 与顶层说明 ③ 重复的括注、`note` 开头的「按动作：」）——
      //   恒载两条线都贴着（`workbench_act` ≤3,500／`tools＋人设` ≤8,000，`test-prompt-budget` 盯着），
      //   ⛔ 不是把预算线抬上去；也别再往这两格上加字。
      edges: { type: 'array', items: { type: 'object' }, description: '交工 explore：跨材料边（原样带上；不写别带）' },
      alignment: { type: 'object', description: '交工 explore：合并结论 {merges,noMerges}（原样带上；不写别带）' },
      // ── stage-submit gate：那一格**可选**的结构化值──────
      // 形状的唯一出处是 `src/board-values-contract.js`（工具面只声明「这一格是对象」＋ 交什么）；
      // ⚠️ 嵌套 `properties` 本来也搬不进 schema（`shorthandToJsonSchema` 只搬 type／description／
      // enum／items 四个键），所以这里⛔ 不抄第二份形状——抄一份就是会漂的副本。
      values: {
        type: 'object',
        // 那一轮（spec D7）：`byStage` 里 `outline` 那一格仍是**可选**（AFK 开着时
        // 允许延后给选卡回路补，见 D15），所以这句话必须把**人跑必交**说清——工具面只能声明、判不了
        // AFK 开没开（那要读书夹）；真正的 400 在服务端 `actions/chapters.js` 的 `case 'outline'`。
        // ⚠️ 描述**只能给一句**（`workbench_act` 的恒载面 ≤3,500 字符，`test-prompt-budget` 盯着）：
        //    AFK 那半句让位给代码注释与站卡（那一档由机器代跑，主笔没有这一格要交）。
        // ADR-0067：第 3 关的 `budget` 也走这一格（工具面把它剥到 `body.budget`，见 `write`）——
        // 不新开参数，是因为恒载预算（ADR-0061 决策 7）已经贴着线；服务端收的仍是 `body.budget`。
        description: 'gate3:chapters/volumes/budget；outline:boards',
      },
      chaptersJson: { type: 'string', description: 'outline：[{title,outline,source,targetWords,points,volumeReason,boards?}]；boards 是这一章在全书基线之外追加的板块编号平表（⛔ 不写中文名；不交就整格别带）' },
      goldChapter: { type: 'number', description: '交工 outline：样例章号（1 基）；outline-confirm：改选章号' },
      goldChapterReason: { type: 'string', description: 'outline：一句选章理由' },
      // ⚠️ 「交工 chapters 时机器现算 passed／验脚手架／数字数」那一段**故意不写进描述**（2026-11-25 收口）：
      //     等价处是 `engine.js` 的 chapters brief（「字数兜底下限」「审不过就停」那几条）与 stage-submit 的 400 报错
      //     （拒收时逐条点名哪一项没过）——错的时候看得到，不必每轮请求都背 152 字符。
      // ⚠️ `chapter` 仍是 `number`：拼章可以**省略**这一格（＝批量拼过期章，票
      //    `retro-2026-12-09/05`），但没有第二种类型——schema 与冻结基线逐项对齐。
      chapter: { type: 'number', description: '章号（1 基）：交工 chapters/outline、拼章、agent-assign writing/audit、progress' },
      shard: { type: 'number', description: 'agent-assign(writing)：分片号（1 基，默认 1；非法即 400）' },
      material: { type: 'number', description: 'agent-assign(close-reading)：材料序号（1 基）' },
      scope: { type: 'number', description: 'agent-assign(final-check)：分查路号（1 基）' },
      handledReviews: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'string' }, how: { type: 'string' } },
          required: ['id', 'how'],
          additionalProperties: false,
        },
        description: '交工 chapters：处置过的抽查意见 [{id,how}]；没点名的继续拦',
      },
      // ⚠️ 跨章审计那一段**故意不写进描述**（2026-11-25 收口）：它是流程知识，等价处已有一份
      //     ——`engine.js` 的 merge brief（`facts.task` 逐字写着「合并前先派跨章审计小助手…五项核对每项都要有交代」）
      //     与 `cross-audit-prompt.md`（五项判定词的唯一出处）。描述里再写一遍＝第二份事实源，
      //     而且这 182 字符是**每次请求**都付的。
      preface: { type: 'string', description: '交工 merge：前言/使用说明（约 300 字）' },
      auditJson: { type: 'string', description: 'audit-submit：审计 JSON 正文（省略则验 工作区/audit-NN.md）' },
      report: { type: 'string', description: '交工 final：最后检查报告（人话）' },
      // 驳回意见的**拆条**与**逐条交代**（两件事、两个字段，别混）。
      redoItems: {
        type: 'array',
        items: { type: 'string' },
        description: 'final-redo-items：把驳回意见拆成若干段（逐字、按原序）；编造/改写/重复 400',
      },
      redoCheck: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            item: { type: 'number' },
            status: { type: 'string', enum: ['done', 'not-done', 'superseded'] },
            note: { type: 'string' },
            where: { type: 'string' },
          },
          required: ['item', 'status'],
          additionalProperties: false,
        },
        description: '交工 final：驳回意见逐条去向 [{item,status,note?,where?}]；漏一条 400',
      },
      styleCheck: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            status: { type: 'string', enum: ['adopted', 'conflict', 'superseded'] },
            note: { type: 'string' },
            chapter: { type: 'string' },
          },
          required: ['id', 'status'],
          additionalProperties: false,
        },
        description: '交工 final：风格线逐条去向 [{id,status,note?,chapter?}]；漏一条或找不回原文 400',
      },
      // —— progress ——
      label: { type: 'string', description: 'progress：正在做什么' },
      // —— 代用户操作 ——
      name: { type: 'string', description: 'create/rename：书名' },
      goal: { type: 'string', description: 'create/set_goal：学习目标' },
      route: { type: 'string', description: 'create：human=给人读（默认）；blueprint=教学蓝本，仅当用户明说喂 AI 苏格拉底平台' },
      science: { type: 'boolean', description: 'create：理科内容为 true' },
      // ⚠️ 原先还有一个 `length`（篇幅档位：速览/标准/精读）
      // ——三档删除，这一格随之撤掉（建书不再问、书里不再有那个字段；章节数改由站 6 拍板）。
      maxConcurrentSubagents: { type: 'number', description: 'create/set-knobs：并发上限 1-8（默认 5）' },
      // 章级审计每循环的轮数预算。**纪律写在描述里**（工具面是 AI 唯一读得到的地方）：
      // 只在用户明确要求「多审几轮」时调；⛔ 不许因为「审计老不过」自己调高——那等于替用户改验收强度。
      auditRoundsMax: {
        type: 'number',
        description: 'set-knobs：章级审计**每循环**轮数上限 1-20（默认 3）。只在用户明确要求「多审几轮」时调；⛔ 不要自己调高',
      },
      gate: { type: 'string', description: 'gate：拍板序号' },
      version: { type: 'number', description: 'gate：版本号' },
      approved: { type: 'boolean', description: 'gate/confirm：true=通过/满意/定稿，false=驳回/重做' },
      snapshot: { type: 'number', description: 'rollback：快照序号' },
      // ──：读回卷件代笔（既有那条图上「意见」通路）────────
      // ⚠️ 名字有意**不叫 `reason`**：那一格今天归 `pause`（中断原因）。一词一义 ⇒ 排除理由档这一格
      // 另起名 `verdictReason`，落地时由适配层映回服务端载荷的 `reason`（HTTP 体一个字不改）。
      key: { type: 'string', description: 'graph-opinion：卡键 cards[].key（不是 title/id）' },
      verdict: { type: 'string', description: 'graph-opinion：不讲|要讲' },
      // ⚠️ 同一笔让位：括注「（代笔落回卷件一律填「已经会」）」删掉——它逐字重复顶层说明 ③
      //    （「代笔只用 graph-opinion 落回卷件勾「已经会」的条目」），同一句话不付两次恒载。
      verdictReason: { type: 'string', description: 'graph-opinion：不需要|已经会' },
      selectionResult: { type: 'object', description: 'graph-opinion：选材判簇 JSON' },
      // -- 协作动作 --
      text: { type: 'string', description: 'style-note/intervene/nudge：内容或催办语' },
      source: { type: 'string', description: 'style-note：wizard|ui|chat；intervene：ask_user_question（代记提问卡答案，不算人开口、不停自动跑；用户自己的话不写）' },
      // 2026-12-11 Amendment（`ADR-0049` 决策 10 改口）：这条留言是**批准／委托**还是**反对／改方向**。
      // ⚠️ 缺省 `object` ⇒ 照旧停自动跑；只有用户**明确批准或委托**时才传 `approve`。
      // 拿不准一律不传：把一条反对标成 `approve`，自动跑会继续，而工作台不再停手。
      // ⚠️ 加工前恒载面只剩 **1 字符**余量（`test-prompt-budget` 的「全部工具＋人设」7999／8000）：
      //    这一格的说明是从别处**等量砍出来的**——砍掉的都是 schema 已声明的必填／可省、或与枚举
      //    重复的括号，⛔ 不是把预算线抬上去（`AGENTS.md`：恒载是每请求都付的成本）。
      intent: {
        type: 'string',
        enum: ['approve', 'object'],
        description: 'intervene：只有用户明确批准/委托才传 approve；缺省 object（反对/改方向停）；拿不准一律不传',
      },
      id: { type: 'string', description: '撤销/处置动作：条目 id' },
      item: { type: 'string', description: 'waive：gate-skip|outline-skip|gold-skip|audit-skip|scaffold-keep|progress-skip|other（须在 note 点名）' },
      userNote: { type: 'string', description: 'waive：用户界面手输的原因（放行必要条件）' },
      // 逐点豁免那一格。裁决：「豁免必须结构化到点」——书级那条只写散文的
      // 记录**一条点也放行不了**，要少收哪几条知识点就必须在这里逐条点名（title 与工作区/outline.md
      // 的 points 同一写法；形状 `{id?, title, chapter?}` 或纯 title 字符串都收）。
      waivedPoints: {
        // ⚠️ **schema 必须与实现同宽**：服务端两种写法都收（纯 title 字符串、`{id?, title, chapter?}`），
        // 所以这里不能只声明 `items: {type:'string'}` —— 那会让模型拿不到 `chapter`，而面板与「哪一章被
        // 减负」都按条目上的章号认（`items` 收窄过一次，症状是「闸门放行、面板印 0」）。
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            title: { type: 'string' },
            chapter: { type: 'number' },
          },
          required: ['title'],
          additionalProperties: false,
        },
        description: 'waive+other：逐点放弃 [{title,id?,chapter?}]；没点名的照旧拒收',
      },
      reason: { type: 'string', description: 'pause：中断原因' },
      target: { type: 'string', description: 'intervene：留言指向（如「第4章」）' },
      kind: { type: 'string', description: 'gold-opinion：dislike|drop|change' },
      dispatchKind: { type: 'string', description: `${DISPATCH_KIND_ENUM}` },
      // 那一轮（ADR-0061 决策 4）：skill 名做**一致性闸**，不替换 `dispatchKind`——
      // `final-check` 的 shapeRel 指向共享文档，没有一一对应的独立模板。传了就必须等于该档的
      // 语料 skill 名，不等当场 400（服务端是唯一判定点；工具面只转发）。
      skill: { type: 'string', description: 'agent-assign：传了必须等于该档语料 skill 名，不等当场拒收' },
      wish: { type: 'string', description: 'gold-opinion：一句话说明' },
      para: { type: 'number', description: 'gold-opinion：段落序号' },
      hint: { type: 'string', description: 'gold-opinion：段落描述' },
      // ⚠️ 同一笔让位：开头「按动作：」删掉（下面五项自己就带着动作名，前缀只是复述）。
      note: { type: 'string', description: 'gate 驳回；confirm 不满/改进；deep-modify 必填；agent-assign 叮嘱；waive+other 点名' },
      // 评审修补：`stage-submit` 的 must 包逐行依据（服务端 `submitUsesProblem()` 的入参通道）。
      // ⚠️ 只在 gold／chapters 两站有 must 包时才必报；这里声明为**可选**——缺报由服务端点名拒收，
      // 工具面不替它猜 manifest（选择面与包文件都在服务端那一侧）。
      uses: {
        type: 'array',
        items: {
          type: 'object',
          properties: { id: { type: 'string' }, quote: { type: 'string' } },
          required: ['id', 'quote'],
          additionalProperties: false,
        },
        description: '交工 gold/chapters：must 包依据 [{id,quote}]，体裁＋路线各一份；quote 逐字抄包文件一整行',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: renderText,
    },
    async execute(args, exec) {
      const sessionId = sessionIdOf(exec)
      const inputName = String(args.action ?? '')
      // 契约面动作目录：主笔 AI 认哪 31 个输入名、哪 5 个是
      // 别名，全部由目录说了算，这里只做一次单向解析。别名只在主笔 AI 这一侧解析——
      // 目录里存在 canonical name 不会让工具多收一个输入名，HTTP 也不因此接受别名。
      const action = resolveAgentAction(inputName)
      // ⚠️ 顺序是判据（病因见 git 历史里那一轮的收口记录）：**先**跑目录认得的动作的本地
      // 入参校验，**再**取 base——反过来会让「没配置宿主地址」遮住「缺 userNote」这类本地错参。
      // 地址缺失仍是**零请求 ＋ 响亮失败**（下一行），只是不再抢在错参前面。
      if (action !== null) preValidate(action.name, args)
      // 取 base 仍在**任何网络之前**：拿不到就零请求地响亮失败（
      // 第三来源宿主 `webApp` 见那一轮）。
      const link = resolveLink(ctx, config, baseUrlAtApply, deps)
      const projects = await fetchJson(link.transport, `${link.base}/textbook/projects?session=${encodeURIComponent(sessionId)}`)
      const projectView = projectsViewOf(projects, sessionId)
      const meta = projectView.projects[0]
      // 建书是主笔 AI 能调的动作里唯一不需要已有书的那一个（目录的 projectScope 事实）。
      const createsBook = action?.projectScope === 'no-book'
      if (!createsBook && meta === undefined) {
        if (projectView.unavailable.length > 0) {
          throw new Error(unavailableBookMessage(projectView.unavailable[0]))
        }
        throw new Error('这个会话还没有书：要么先让用户在工作台建书，要么用 create 直接建')
      }
      const project = createsBook ? undefined : meta.id
      let body
      // 分支标签一律是规范动作名：主笔 AI 写下的输入名（create / rename / set_goal / gate /
      // delete 等 5 个别名）在上面已经单向解析过来，解析不出这个动作就进不了任何分支。
      switch (action?.name) {
        // ── 流水线内务（不需要征求用户同意） ─────────────────────────────
        case 'map':
          // **只读操作地图**（commit 24437c90）：零参数，回包四项事实（谁动手／凭据／
          // 失败看哪／可用通道）＋ 当前语料条目名单。路由与服务端事实全部现算，
          // ⛔ 这里不替它拼任何字段（`body` 只有 action）。
          body = { action: 'map' }
          break
        case 'stage-brief':
          body = {
            action: 'stage-brief',
            ...(typeof args.stage === 'string' && args.stage !== '' ? { stage: args.stage } : {}),
          }
          break
        case 'progress':
          // 契约面审计（2026-08-26）：补转发 chapter/stage。之前只转 label/detail，
          // 后端 meta.chapterPipeline 永远收不到结构化数据（休眠），前端章节卡只能靠事件兜底推导。
          // ⚠️ 那一轮（2026-10-15）：那一格现在**真书与演示书都写**——写入抽成
          // `engine.recordChapterStage` 单一出口（演示支铺章那几步也调它）。上面那句「休眠」说的是
          // 2026-08-26 补转发**之前**的状态，留作历史，⛔ 别读成「今天还没有人写这一格」。
          // ⚠️ 那一轮 · 债-11：这两个键以前是**静默丢**（越界就展开成 `{}`），
          // 今天非法值在 `preValidate` 就被点名拒收（判据单一出处 `progressFieldProblem`）⇒
          // 这一支只做归一化，不再自己判一次（第二份判据必然与第一份漂）。
          body = {
            action: 'progress',
            label: typeof args.label === 'string' ? args.label : '',
            detail: typeof args.detail === 'string' ? args.detail : '',
            ...(args.chapter === undefined || args.chapter === null ? {} : { chapter: Number(args.chapter) }),
            ...(args.stage === undefined || args.stage === null ? {} : { stage: args.stage }),
          }
          break
        case 'audit-submit':
          // 写入侧校验：范例章审计结论先交这里让机器即时验形状。
          // 不带 auditJson 就验书里那份 工作区/audit-NN.md；带了原样转发进 HTTP 体，由服务端验并落盘。
          body = {
            action: 'audit-submit',
            ...(isNonEmptyText(args.auditJson) ? { auditJson: args.auditJson } : {}),
          }
          break
        case 'chapter-assemble':
          // 写作小助手只落分片，**章正文由机器拼**。
          // 主笔在「分片落齐之后、派审计小助手之前」叫这一步；也可以一次叫全量：
          // 省略 chapter ⇒ 批量拼「分片比正文新」的章（形状校验在 `preValidate`，这里只转发）。
          body = {
            action: 'chapter-assemble',
            ...(args.chapter === undefined || args.chapter === null ? {} : { chapter: Number(args.chapter) }),
          }
          break
        case 'agent-assign':
          // 派单正文改**机器代填**——主笔只给「哪一档 ＋ 章号 ＋ 一句叮嘱」，
          // 机器按九份派发模板（＋ 终检那一节）拼好整份 prompt 并起子代理，把 `agentId` 回给主笔。
          // 参数校验的单一落点仍是 preValidate（缺档位／缺章号在**发出第一个请求之前**就被拦下）。
          // ⚠️ `dispatchKind`（不是 `kind`）：`kind` 是 gold-opinion 的意见类型，两者互不相干。
          // ⚠️ `shard` 原样转发（**不在这里悄悄丢**）：丢了它服务端就按「没填＝1」收下，
          // 而「填了 0／小数」本该是 400——早退在 preValidate，这里不替服务端做归一化。
          body = {
            action: 'agent-assign',
            dispatchKind: String(args.dispatchKind),
            ...(Number.isSafeInteger(Number(args.chapter)) ? { chapter: Number(args.chapter) } : {}),
            ...(args.shard === undefined || args.shard === null ? {} : { shard: args.shard }),
            ...(Number.isSafeInteger(Number(args.material)) ? { material: Number(args.material) } : {}),
            ...(Number.isSafeInteger(Number(args.scope)) ? { scope: Number(args.scope) } : {}),
            ...(isNonEmptyText(args.skill) ? { skill: args.skill.trim() } : {}),
            ...(isNonEmptyText(args.note) ? { note: args.note.trim() } : {}),
          }
          break
        case 'stage-submit': {
          // 参数规则只有一处（`ACTION_PARAM_RULES`）：`preValidate` 刚才跑的就是这一段，
          // 这里再跑一次是**取组包要用的值**——校验过的值就是转发的值，两处不可能对不上。
          body = { action: 'stage-submit', ...stageSubmitBody(args) }
          break
        }
        // ── 代用户操作（必须先得到用户明确同意） ────────────────────────
        // 分支标签是规范动作名：主笔 AI 那边写的输入名（create / rename / set_goal / gate /
        // delete）由目录单向解析过来，解析不出这个动作就进不了这里。
        // ⚠️ 下面五条的**参数校验与取值都在 `ACTION_PARAM_RULES` 那一张表里**（当时从本 switch
        // 收上去的）：`action.name` 就是本 case 的标签
        // （switch 判的就是它），所以表键与分支标签不会各写一遍。
        case 'book-create':
          body = {
            action: 'book-create',
            ...actionParamsBody(action.name, args),
            route: routeOf({ route: args.route }),
            science: args.science === true,
          }
          break
        case 'book-rename':
          body = { action: 'book-rename', ...actionParamsBody(action.name, args) }
          break
        case 'book-set-goal':
          body = { action: 'book-set-goal', ...actionParamsBody(action.name, args) }
          break
        // 那一轮②：并发上限那个旋钮（代用户操作）。
        // ⚠️ 从那一轮起只剩它一个（篇幅档位三档删除）：
        // **不在这里替产品编字段**——并发数原样转发，合法性由服务端那一处判。
        // 这一格现在收**两个**旋钮（至少给一个）——
        // 并发上限，以及「章级审计每循环轮数上限」（真机上唯一能解「一个循环用满 7 轮」的那一格，
        // 此前工具面没有它 ⇒ 主笔只能教用户去手改 `书.json`）。
        // ⚠️ 合法性一律由服务端那一处判（`readMaxConcurrentSubagents`／`readAuditRoundLimit`），
        // 本层⛔ 不替产品编边界。
        case 'book-set-knobs':
          body = {
            action: 'book-set-knobs',
            ...(args.maxConcurrentSubagents === undefined || args.maxConcurrentSubagents === null
              ? {} : { maxConcurrentSubagents: args.maxConcurrentSubagents }),
            ...(args.auditRoundsMax === undefined || args.auditRoundsMax === null
              ? {} : { auditRoundsMax: args.auditRoundsMax }),
          }
          if (body.maxConcurrentSubagents === undefined && body.auditRoundsMax === undefined) {
            throw new Error('改旋钮：要给 maxConcurrentSubagents 或 auditRoundsMax（至少一个；篇幅档位已删除）')
          }
          break
        case 'gate-decide':
          body = {
            action: 'gate-decide',
            ...actionParamsBody(action.name, args),
            note: typeof args.note === 'string' ? args.note : '',
          }
          break
        case 'rollback':
          body = { action: 'rollback', ...actionParamsBody(action.name, args) }
          break
        // ── 协作动作 ──────────────────────────────────────────────────────
        case 'style-note':
          body = { action: 'style-note', text: args.text.trim(), source: typeof args.source === 'string' ? args.source : 'chat' }
          break
        case 'style-note-revoke':
          body = { action: 'style-note-revoke', id: args.id }
          break
        case 'waive': {
          // 豁免记录必须带作用域（哪一条检查／哪本书／哪一章）。
          // `note` 这一格就是「哪一条检查」——`other` 点名到具体那一条（服务端按它逐条放行）；
          // 非 other 的豁免项由服务端按 item 派生，这里不另填。章号只在 `other` 上适用，不填＝全书。
          const namedCheck = args.item === 'other' && typeof args.note === 'string' ? args.note.trim() : ''
          const waiveChapter = Number(args.chapter)
          const scope = namedCheck === ''
            ? undefined
            : {
              check: namedCheck,
              ...(args.item === 'other' && Number.isSafeInteger(waiveChapter) && waiveChapter >= 1 ? { chapter: waiveChapter } : {}),
            }
          // 逐点豁免**原样透传**（形状校验在服务端——那里是唯一权威；
          // 这里只挡「写了个非数组」这种一眼错的，与 `handledReviews` 同一强度）。
          // ⚠️ 空数组**也转发**：那不是「忘了带」，是「一条都不点名」——服务端把它当没点名处理，
          // 与缺席同一条路（⛔ 不在这里替它编一个默认值）。
          if (args.waivedPoints !== undefined && !Array.isArray(args.waivedPoints)) {
            throw new Error('waivedPoints 需要数组：[{title, id?, chapter?}]（逐条点名要放弃的那几条；title 必填）')
          }
          body = {
            action: 'waive', item: args.item, userNote: args.userNote.trim(), source: 'chat',
            ...(scope === undefined ? {} : { scope }),
            ...(Array.isArray(args.waivedPoints) ? { waivedPoints: args.waivedPoints } : {}),
          }
          break
        }
        case 'waive-revoke':
          body = { action: 'waive-revoke', id: args.id }
          break
        case 'pause':
          body = { action: 'pause', reason: typeof args.reason === 'string' ? args.reason : '主 AI 侧发起的中断' }
          break
        case 'intervene':
          body = {
            action: 'intervene', text: args.text.trim(),
            ...(typeof args.target === 'string' ? { target: args.target } : {}),
            // 只有代记提问卡答案那一档转发；缺省那一档不带这一格（老账形状不变）。
            ...(args.source === 'ask_user_question' ? { source: 'ask_user_question' } : {}),
            // 2026-12-11 Amendment：**只把枚举内的值转出去**；不传就不带这一格
            // （服务端按 `object` 处置，账上如实记 `intent:'object'`）。
            ...(args.intent === 'approve' || args.intent === 'object' ? { intent: args.intent } : {}),
          }
          break
        case 'intervene-done':
          body = { action: 'intervene-done', id: args.id }
          break
        case 'outline-confirm':
          body = {
            action: 'outline-confirm', approved: args.approved,
            ...(typeof args.note === 'string' ? { note: args.note } : {}),
            ...(Number.isSafeInteger(Number(args.goldChapter)) ? { goldChapter: Number(args.goldChapter) } : {}),
          }
          break
        case 'explore-confirm':
          // 走查那一轮（裁决①：漏登记，补进 AI 闭包）：用户在探查结果卡点「满意，继续设计」
          // 时由 AI 代点。approved=false 就是「让 AI 重做」，服务端把产物归档后重新交办。
          body = {
            action: 'explore-confirm', approved: args.approved,
            ...(typeof args.note === 'string' ? { note: args.note } : {}),
          }
          break
        case 'gold-draft-approve':
          // 站 8 那一屏的两颗键（「✅ 这一稿行，下一步定字数」／
          // 「🔁 不满意，重写这一章」）走这一支。⚠️ 它**不**替用户顺手定稿：定稿是站 9
          // 之后那一下（`gold-approve`），两件事拆开正是这张票要的形状。
          body = { action: 'gold-draft-approve', approved: args.approved }
          break
        case 'gold-approve':
          // 走查那一轮（裁决①：漏登记，补进 AI 闭包）：范例章定稿的唯一放行键——此前它
          // 只能在工作台谈判桌上点，界面一旦不可用，AI 又没这条通路，整条流水线停住。
          // ⚠️ 只转 approved，**不替产品代码编字段**：`targetWords`（旧单值兜底）在工作台上
          // 由谈判桌那一格发；AI 这条路的目标字数走交工 outline 的 `chaptersJson[].targetWords`
          // （ADR-0026 决策 5），这里不另开第二个入口。
          body = { action: 'gold-approve', approved: args.approved }
          break
        case 'chapters-review-confirm':
          body = { action: 'chapters-review-confirm', approved: args.approved }
          break
        // ⚠️ `final-approve`（交付那一刻的最后认可）**没有分支**，且⛔ 别再补一个：
        // 它是 `agentCallable:false`，`resolveAgentAction()` 解析不出它
        // ⇒ 走到下面 `未知操作` 那一行。AFK 开着时的机器代拍走 `afk-takeover.js` 的
        // `takeFinalApprove`（内部直调 gates 的 handler），⛔ 不经本工具。
        // 驳回意见的拆条落账（驳回那一刻先做这一步，再动正文）。
        case 'final-redo-items':
          body = { action: 'final-redo-items', ...actionParamsBody(action.name, args) }
          break
        case 'deep-modify':
          // 定点修改（改历史）：用户在界面上点定点修改时走这条；对话里说改历史也必须
          // 引导用户去工作台点定点修改，不要自己动账本/产物。需用户明确同意后才调用。
          body = { action: 'deep-modify', segment: args.segment, note: args.note.trim() }
          break
        case 'deep-undo':
          body = { action: 'deep-undo' }
          break
        case 'gold-opinion':
          body = {
            action: 'gold-opinion', kind: args.kind, wish: args.wish.trim(),
            ...(Number.isSafeInteger(args.para) ? { para: args.para } : {}),
            ...(typeof args.hint === 'string' ? { hint: args.hint } : {}),
          }
          break
        case 'gold-opinion-revoke':
          body = { action: 'gold-opinion-revoke', id: args.id }
          break
        // ──：读回卷件代笔（**既有**那条图上「意见」通路）──
        // ⚠️ **不新开动作**：载荷就是服务端那支既有动作认的那三格（`{key, verdict, reason?}`），
        //    参数规则与校验都在 `ACTION_PARAM_RULES['graph-opinion']`（上面那张表：`key`／`verdict`
        //    必填、`verdictReason` 可选并映回 `reason`）。
        // ⚠️ 「谁划的＝用户」那半没变：`by` 仍由服务端写成 `user`——AI 这一路是**代笔**
        //    （把人回卷件上的勾选读进来），不是替人做判断。
        case 'graph-opinion':
          body = { action: 'graph-opinion', ...actionParamsBody(action.name, args) }
          break
        case 'gold-revise':
          body = { action: 'gold-revise', ...(typeof args.note === 'string' ? { note: args.note } : {}) }
          break
        case 'gold-chapter-set':
          body = { action: 'gold-chapter-set', chapter: Number(args.chapter), ...(typeof args.reason === 'string' ? { reason: args.reason } : {}) }
          break
        case 'resume':
          body = { action: 'resume' }
          break
        // ──：读卷那一路的派单（零参数）──────────────
        // 主笔先试冷恢复 `meta.questionnaireAgentId` 那一个子助手，唤不醒就新起一路上下文干净的读卷子代理。
        // ⚠️ 不带任何参数：三件注入由机器现算（提示词原文重建 ＋ 两份盘上件），档位由服务端写 `meta`。
        // ⚠️ **不新开“收卷人”那一格**：收卷人仍由回卷动作 `reader-questionnaire-submit` 写。
        case 'reader-questionnaire-analyze':
          body = { action: 'reader-questionnaire-analyze' }
          break
        case 'nudge':
          // 催办：把用户的一句话以 notice 唤醒主 AI（不中断、不 cancel）；留空则用默认催办语。
          body = { action: 'nudge', ...(isNonEmptyText(args.text) ? { text: args.text.trim().slice(0, 200) } : {}) }
          break
        case 'book-delete':
          body = { action: 'book-delete', confirm: true }
          break
        default:
          // 解析不出来的输入名（拼错的、AI 没暴露的动作名、canonical name 本身）
          // 都在这里被拒——报错说的是主笔 AI 写下的那个输入名。
          throw new Error(`未知操作: ${inputName}`)
      }
      const json = await fetchJson(link.transport, `${link.base}/textbook/action`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ session: sessionId, ...(project !== undefined ? { project } : {}), ...body }),
      })
      return json
    },
  }))

  // ──：只读产物工具 ────────────────────────────────────────────────
  //
  // 站内 `bash` 的读盘动作分三类：`ls`/`wc -c`/存在性、`sed -n`/`grep -A` 那类按节读、
  // `python -c json.load` 那类验形状/取字段。三格对应 `list`/`read`/`check`，一个工具三动作。
  // ⚠️ **写侧不在这里**：写产物仍归 `workbench_act` 的既有动作；本工具一次写盘都不做。
  ctx.tools.register(defineToolLocal({
    name: 'workbench_artifacts',
    description: '只读查看本书产物：list 列产物（给 stage 或 path）；read 按小节标题/锚点只取一段（path+anchor）；check 验已知产物形状（kind：分片/审计/outline/style-spec/正文/前言）。路径限本书夹：..、绝对路径、符号链接逃逸一律拒。本工具不写盘；改写仍走既有动作。',
    parameters: {
      action: {
        type: 'string', required: true,
        enum: ['list', 'read', 'check'],
        description: 'list 列产物；read 按锚点读一段；check 验形状',
      },
      stage: {
        type: 'string',
        enum: Object.keys(STAGE_ARTIFACT_FAMILIES),
        description: 'list 用：阶段名；不给 path 时按这一站列',
      },
      path: {
        type: 'string',
        description: 'list/read/check 用：书夹相对路径（不越界；不给 path 时 check 按 kind 推导落点）',
      },
      anchor: {
        type: 'string',
        description: 'read 用：小节标题或锚点；找不到回空段，不回整篇',
      },
      kind: {
        type: 'string',
        enum: [...CHECK_KINDS],
        description: 'check 用：产物种类',
      },
      chapter: {
        type: 'number',
        description: 'check/list 用：章号（1 基）',
      },
      shard: {
        type: 'number',
        description: 'check shard 用：分片号（1 基）',
      },
      book: {
        type: 'string',
        description: '可选：书号或书名；不传用本会话当前书',
      },
    },
    output: {
      schema: { type: 'object', additionalProperties: true },
      render: renderText,
    },
    async execute(args, exec) {
      const sessionId = sessionIdOf(exec)
      const action = String(args.action ?? '')
      if (!['list', 'read', 'check'].includes(action)) {
        throw new Error(`workbench_artifacts 的 action 只能是 list|read|check，实得「${action}」`)
      }
      // 错参在联网之前就拦（与既有工具同一纪律）：绝对路径／`..` 不需要先知道书夹在哪。
      if (action === 'read') {
        if (!isNonEmptyText(args.path)) {
          throw new Error('read 需要 path（书夹相对路径）')
        }
        normalizeBookRel(args.path)
        if (!isNonEmptyText(args.anchor)) {
          throw new Error('read 需要 anchor（小节标题或锚点）')
        }
      }
      if (action === 'check') {
        if (!CHECK_KINDS.includes(args.kind)) {
          throw new Error(`check 的 kind 只能是 ${CHECK_KINDS.join('|')}，实得「${String(args.kind)}」`)
        }
        if (isNonEmptyText(args.path)) normalizeBookRel(args.path)
      }
      if (action === 'list' && isNonEmptyText(args.path)) {
        normalizeBookRel(args.path)
      }

      const link = resolveLink(ctx, config, baseUrlAtApply, deps)
      debugLog({ stage: 'artifacts-start', action, sessionId, inProcess: link.inProcess })
      const context = await bookContextOf(link.transport, link.base, sessionId, args.book)
      if (context === null) {
        return {
          ok: true,
          hasBook: false,
          action,
          sessionId,
          message: '这个会话还没有书：先在对话里说清书名与学习目标建书，或等用户在向导里建书。',
        }
      }
      const book = {
        bookDir: context.dir,
        contract: contractOfBookDir(context.dir),
        bookName: typeof context.project.name === 'string' ? context.project.name : '',
      }
      const bookInfo = {
        id: context.project.id,
        name: context.project.name ?? '',
        folder: context.project.folder ?? null,
      }
      try {
        if (action === 'list') {
          const result = listArtifacts(book, {
            stage: isNonEmptyText(args.stage) ? args.stage : null,
            path: isNonEmptyText(args.path) ? args.path : null,
            chapter: Number.isSafeInteger(Number(args.chapter)) ? Number(args.chapter) : null,
          })
          return { ok: true, hasBook: true, book: bookInfo, ...result }
        }
        if (action === 'read') {
          const result = readArtifactSection(book, args.path, args.anchor)
          return { ok: true, hasBook: true, action, book: bookInfo, ...result }
        }
        const result = checkArtifact(book, {
          kind: args.kind,
          path: isNonEmptyText(args.path) ? args.path : null,
          chapter: Number.isSafeInteger(Number(args.chapter)) ? Number(args.chapter) : null,
          shard: Number.isSafeInteger(Number(args.shard)) ? Number(args.shard) : null,
        })
        return { ok: true, hasBook: true, book: bookInfo, ...result }
      } catch (error) {
        // 越界是**可解释的拒**，不是工具坏：把边界那句话原样交给模型，别包成 HTTP/IO 失败。
        if (error?.code === ARTIFACT_PATH_ERROR) throw new Error(error.message)
        throw error
      }
    },
  }))
}

export { apply }
