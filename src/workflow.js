/**
 * 造书工作台 · 后端流程插件（宿主侧）——Web 壳
 *
 * 本文件保留：插件元数据（name/inject）、HTTP handlers、启动恢复链、
 * apply（路由注册 + 时机）、动作族 dispatch 表（HANDLER_OF_FAMILY + 由目录构造的
 * ACTION_FAMILY_OF，那一轮）。
 * 领域引擎（六阶段状态机核心 + 共享工具）在 ./workflow/engine.js；
 * 9 个动作族在 ./workflow/actions/*.js；动作身份与动作族 metadata 在 ./contract-actions.js。
 */
import {
  GATE_LABELS,
  PROJECT_ID_RE,
  BriefAssemblyError,
  appendEvent,
  appendHumanActionEvent,
  assertSessionOwned,
  bindAnnounce,
  bindContextOccupancy,
  chapterArtifacts,
  chapterWordReading,
  chapterDone,
  // 章级判据的「界面那一份」读数（`chapterDone` 的同一份判据 ＋ 判旧稿时的两个时刻）——
  // `/textbook/process` 的章段带它，章卡「机器检查结论」那一行只读它。
  chapterGateReading,
  // 「两份产物在不在 ＋ 审的是不是当前这一份」的唯一读数（`artifactFacts[].freshness` 由它算，
  // 与闸门同一份）。
  chapterAuditReading,
  noteStyleSpecChange,
  deepAffected,
  dshHome,
  foldGate,
  flushMeta,
  gateApproved,
  goldN,
  handoff,
  kick,
  listProjects,
  logEntryText,
  // 「提问没记上」那一句的唯一措辞出处（`logEntryText` 与
  // 本文件 `handleQuestion` 共用，⛔ 不在这里手抄第二份）。
  questionUnrecordedText,
  moveAcrossDevices,
  processLogPath,
  projectDir,
  // 书夹根解析层（ADR-0056 决策 6／7）。
  // `resolveBookRoot` 判「这本书现在可不可用」；`assertBookWritePath` 是写口的 canonical 边界。
  resolveBookRoot,
  assertBookWritePath,
  registryPath,
  proposalFilesOnDisk,
  readEvents,
  readMeta,
  readRegistry,
  isRunning,
  snapshotsDir,
  sourcesDir,
  waived,
  bookRelOnDisk,
  legacyDirConflicts,
  workDir,
  // 交付物目录（`书稿/`）的**读口**：新契约给书夹根下那一层，老契约给工作区（零副作用）。
  // `/textbook/work` 的清单只拿它列新契约的四族交付物，⛔ 不自己拼 `join(bookRoot, '书稿')`。
  deliverableDir,
  workFile,
  updateMeta,
  // ── 2026-12-12 崩溃恢复那一轮（崩溃自动恢复）从引擎借的原语 ─────────────────────────────
  // 会话载回（`sessionController` 那一跳）、逐本锁、恢复状态与幂等键。
  // ⛔ 这几件都**不**在 `inject` 里：`sessionController` 是可选服务，见 engine 里那一段头注。
  withBookLock,
  recordRecovery,
  recordDeliveredWake,
  wakeAlreadyDelivered,
  wakeAfterNoAgent,
  wakeOnce,
  restartResumeInstruction,
  // 答案型终态码（not-found／agent-busy）不再一次判死：先花重检预算（2026-12-14 `retro-1214-wake/04`）。
  isTerminalAnswerCode,
  TERMINAL_RECHECK_ATTEMPTS,
  // 「这个宿主有没有叫醒能力」的三档与它的唯一判据（2026-12-14 `retro-1214-wake/01`）。
  // ⛔ 别在 `resumeOne` 里现读 `ctx.get('sessionController')` 再自己判一遍——那会长出第二份口径。
  HOST_WAKE_CAPABILITY,
  hostWakeCapability,
  RECOVERY_STATES,
  RESOLVE_CODES,
  LOCAL_WAKE_CODES,
  WAKE_REASONS,
  // `.redo` 标记那一步（本文件唯一的归档点）走 engine 那一份原语
  // ——「归档成没成」的判据六条路径只许有一份，本文件不再内联 renameSync。
  archiveWorkArtifacts,
  // 范例章旧稿清单与「现在是第几稿」的唯一出处
  // （原先那一段内联实现搬进 `engine.js`，站 8 的结论件要写同一个「第几稿」）。
  goldDraftsOf,
  goldDraftVersionOf,
  // `meta.boardLabels` 要读本书自定义模式卡那张卡的 H1
  // （名字来源与 `engine.qualityContractLayers` 的翻译点同一份）。
  // ⚠️ 收口 review A2／A3：⛔ **不许**走 `listCustomPatterns`——它会 `mkdirSync`（读侧写盘，而这一格挂在
  // `/textbook/events` 的 2 秒轮询上），且无 H1 时回落文件名（屏上有名字、交付期却说「查不到」）。
  // `bookPatternLabels` 是与翻译点**同一份**的只读读口（只认 H1、读不到目录就空表）。
  bookPatternLabels,
  // 站 7／10 的只读摘要要的两格——组合读点（07 优先、回落 05）与卡池
  // （内置卡正文 ＋ 本书自造卡的 H1）。⛔ 本文件不另拼一份读盘或翻译点。
  chapterFormPool,
  readChapterFormComposition,
  chapterPath,
  bookPath,
  productRel,
  contract,
  // 站 0／1「只提示人」那一句的**唯一出口**（标签簇，
  // 由 `engine.js` 再导出）——上传那一支（站 1 的清单增了一件）引的就是这一份。
  STATION_VALUE_EDIT_HINT,
} from './workflow/engine.js'
import { actBooks } from './workflow/actions/books.js'
import { actWizard } from './workflow/actions/wizard.js'
import { actConvert } from './workflow/actions/convert.js'
import { actGates } from './workflow/actions/gates.js'
// 站 5 卡上的样式样例预览（版本／全文／形状问题／可选卡）——只读派生，
// 住 `style-sample.js`；⛔ 本文件不另算一份长度或「选中卡在不在」。
import { styleSampleView } from './workflow/style-sample.js'
import { actGold, canEditTargetWords } from './workflow/actions/gold.js'
import { actDeepModify } from './workflow/actions/deep-modify.js'
import { actCollabSignals } from './workflow/actions/collab-signals.js'
import { actChapters, readChapterAuditSummary } from './workflow/actions/chapters.js'
import { actPatternsOps } from './workflow/actions/patterns-ops.js'
import { buildActionFamilyTable } from './workflow/registration.js'
import { getContractAction, listStationDecisionActions } from './contract-actions.js'
// AFK 的代拍钩子。引擎**不 import** 它（会成环），由这里在装配期塞进去——
// 「检查点是引擎那两个位置，代拍的实现住本目录的 `afk-takeover.js`」。
import { setAfkTakeoverHook } from './workflow/engine.js'
import { createAfkTakeover, afkQuestionSkip } from './workflow/afk-takeover.js'
// **过期检查记录自动重审**。与 AFK 代拍同一档装配方式——
// 引擎只留一个函数指针（`setStaleReauditHook`），实现住 `stale-reaudit.js`
// （它要 import `actions/chapters.js`，反向 import 引擎就会成环）。
import { setStaleReauditHook } from './workflow/engine.js'
import { reauditStaleChapters, staleReauditPlan } from './workflow/stale-reaudit.js'
import { runAction } from './workflow/action-runner.js'
import {
  IDEMPOTENCY_CODES,
  beginIdempotency,
  completeIdempotency,
  resolveIdempotencyKey,
  withoutIdempotencyKey,
} from './workflow/idempotency.js'
import { routeOf } from './workflow/route-default.js'
import { bookShapeReport, refreshArtifactRegistry } from './workflow/book-shape.js'
// 分片落齐后由机器自己拼章——动作漏斗是「主笔动这本书」的**唯一入口**，
// 在这里对账一次，改稿小助手（不经 `agent-assign`）改过分片之后的那次重拼也接得住。
import { reconcileReadyChapters } from './workflow/chapter-auto-assemble.js'
// 交付四数的唯一函数：`/textbook/events` 的 `meta.delivery` 由它现算（交付卡读这一格；
// ⚠️ `workbench_status` 读的也是同一格，⛔ 界面不自己再算一份）。
import { deliveryReadings } from './workflow/delivery-readings.js'
// 检查期读数（`checking-liveness/01`）：唯一出口，随书级 payload 的 `meta.checking` 下发。
import { checkingReadings } from './workflow/checking-readings.js'
import { readFileSync, readdirSync, writeFileSync, existsSync, statSync, mkdirSync, realpathSync } from 'node:fs'
import { join, resolve, basename } from 'node:path'
import { isWithin } from './path-guard.js'
import { autoSplitAvailable, mineruTokenStatus } from './mineru-lib.js'
// 站 8／9 的结论件读侧（`metaView.stationDecisions`
// 那一个折叠的唯一来源）。⛔ 本文件不自己解析 `工作区/决策/NN.json`。
import { readEffectiveStationDecision, decisionApproved, readStationDecision } from './workflow/decision-record.js'
// `meta.formChosen` 那一格要读站 5 结论件的 `values.form`。
// 读口只有 `readDecisionValues`（它自己经 `readStationDecision`，⛔ 不另拼路径）。
import { readDecisionValues } from './workflow/decisions.js'
// 体式那格的键名与「索引页不是体式」的判据都只从这一份取（⛔ 不手写 `form`／`README`）。
import { FORM_VALUES_CELL, formCatalogOf, isFormAssetSlug } from './form-asset.js'
// 身份表（内置板块 id → 中文名）的路径常量唯一出处，读盘走 `readResource`（与 engine 那一处同一个读口）。
import { readResource } from './content-lib.js'
// 第 3 条：AFK 那一格的**界面投影**只给 `on`（第 N 站由界面按 `focusCardKey` 折），
// ⛔ 不把 `offReason` 原文下发给屏（ADR-0049 决策 14：屏上说人话）。
import { afkPresetOf, afkViewOf, clearAfkLease, readFormAssetTexts } from './workflow/afk.js'
// 启动恢复叫醒失败那三条文案（commit bc7d29d8）：人话原因、那颗键的字、成功那一条。
// 「叫醒 AI」的字只许从 `WAKE_CTA_LABEL` 取，⛔ 不在这里手抄一遍。
import {
  WAKE_CTA_LABEL,
  wakeCtaHintText,
  wakeFailureHintText,
  wakeOkHintText,
  // 「这个进程没有会话控制面」那条账（2026-12-14 `retro-1214-wake/01`）。
  hostCannotWakeHintText,
  // 终态（重检预算花完之后）与「还会再问」那两条人话（2026-12-14 `retro-1214-wake/04`）。
  wakeTerminalHintText,
  terminalRecheckHintText,
} from './workflow/notice-text.js'
// 合并件的读侧只问这一个出口（当时的窄出口）——
// `/textbook/events` 的 `knowledgeMap` 原文与 `exploreSummary` 三格出自**同一次**读。
// ⛔ 本文件不再自己 `readFileSync ＋ JSON.parse` 那份件（第六份手搓读盘）。
import { readMergedMap } from './workflow/knowledge-graph-build.js'
// 文海拾贝选材轴的界面投影（ADR-0070 决策 2／4／8）：`工作区/选材.json` 经读侧单点读出来、
// 用同一份校验判据过一遍才随 `meta.selectionRecord` 下发；界面只按它渲染图层，不另读盘。
import { readSelectionRecord } from './workflow/selection-record.js'
import { selectionRecordProblems } from './workflow/selection-axis.js'
// 写章途中中断通道：装配期绑清扫配置、挂 session/event 观察者与周期清扫，启动恢复时推进一次。
import { activeChapterDispatches, bindMidrunConfig, observeMidrunSessionEvent, sweepMidrun } from './workflow/midrun-channel.js'
// AFK 末轮未动作再叫醒：观察主会话的 user/message（派单）／tool/call（动手）／turn/end。
import { observeAfkNoActionTurnEnd } from './workflow/afk-stop.js'
// 站 7／10 的只读摘要把组合翻成人话（纯投影，零 I/O）。
import { compositionSummaryView } from './workflow/composition-view.js'
import { isPlainObject } from './plain-object.js'
import { MAX_UPLOAD_BYTES, uploadTooLargeMessage, MACHINE_PRODUCT_NO_TEXT_MESSAGE, productOpenMode, artifactKind, SEGMENT_PHASE, countHanzi, contextOccupancyPercent, convertedState, MATERIAL_INTAKE, judgeMaterialFileIntake, materialExtensionOf, DIRECT_TEXT_FORMATS, LOCAL_CONVERT_FORMATS, chapterRel, outlineRel, auditRel, auditName, KNOWLEDGE_MAP_EXCLUSIONS_FILE_NAME, READER_QUESTIONNAIRE_RETURNED_FILE_NAME, posixSlashes, BOARD_IDENTITY_REL, DELIVERABLE_DIR_NAME, deliverableChapterNo, isProductFamilyRel, sameArtifactRel, DETAIL_DIR_NAME, DETAIL_DIR_REL } from './domain-rules.js'
import { ownUnavailableProjects, selectableProjects } from './project-list-view.js'
// 归属失败的机器码（与 `assertSessionOwned` 抛出的那一份同源）。
import { OWNERSHIP_FAILURE_CODES } from './workflow/engine/store.js'

// 站 3 正文（`工作区/目标-vM.md`）那一族的唯一判据：与 `productOpenMode`／`view-rules.nameForRel`
// 同一份形状，⛔ 不在这里手抄 `目标-v\d+`（见 `goal-doc-format.js` 文件头）。
import { isGoalDocRel } from './goal-doc-format.js'
// 进程内通道的**载体**（0.3.0 起，见 `workflow.js` 里"一份表、两个载体"那一段）：同一份路由表也挂到它上面，
// 工具的请求因此不必出进程、也就不经过 0.2.2 起默认 `required` 的 HTTP 认证围栏。
import { createInProcessTransport } from './in-process-transport.js'

// 图片提示要认「Markdown 直读」与「HTML 本地格式」两族；族词从表里派生（照 AUTO_SPLIT_FAMILY
// 的先例），改一次措辞不会让判据静默失灵。
const MARKDOWN_DIRECT_FAMILY = DIRECT_TEXT_FORMATS.find((one) => one.ext === 'md')?.family ?? ''
const HTML_LOCAL_FAMILY = LOCAL_CONVERT_FORMATS.find((one) => one.ext === 'html')?.family ?? ''

export const name = 'textbook-workflow'

// 回答：`sessionProjections`（宿主 `contextPressure` 会话投影的读数口）。
// 没有它，领任务说明里那一句「上下文已用 N%」就永远不出现（读数口未绑定 ⇒ null ⇒ 整句不追加，
// 读不到就不显示，不显示 0%）——而不是写一个假数。
// 那一轮再加 `jobs`：暂停要停掉这本书 owner 名下**在跑的编排脚本**
// （消费点 `ctx.jobs.list` / `ctx.jobs.kill` 在 `src/workflow/actions/collab-signals.js`）。
// 它是宿主组合里的**常驻服务**（`@deepseek-ai/dsh-base` 的 `cordis.patch.yml` 在宿主组合里加载
// `dsh-jobs-local`，`ctx.jobs` 由那一份的实现声明合并进来）⇒ 走直接成员访问，不进动态读取登记表。
// 按 AGENTS.md「用谁就声明谁」：声明在 `dev/host-contract-gate/catalog/web-chat.js` 的
// `contracts.session.source.hostServiceInjection.required` 里，拿掉这一枚会判红 `undeclared-host-service`。
export const inject = ['webServer', 'agents', 'subagents', 'sessions', 'sessionProjections', 'jobs']

const SESSION_ID_RE = /^[A-Za-z0-9._-]{1,128}$/


/**
 * 写一次 JSON 响应 —— **HTTP adapter**（字节与 header 归它，状态落盘不归它）。
 *
 * ⚠️ 这个函数原先住在 `src/workflow/engine.js`，于是**一条领域不变量
 * （状态必须在工作单元结束时落盘）的 owner 是住在领域 module 里的 HTTP adapter**。
 * 后果是每一条**不经 HTTP 的路径**都得自己记得调 `flushMeta()`——今天有 9 处测试在替生产代码记这件事
 * （`test-material-gap-stance.mjs` 七处、`test-ledger-seq-integrity.mjs` 两处）。
 *
 * ⇒ 本次是**纯搬运**：43 个调用点**全部**在本文件里，engine 里一处都不用，所以搬完是一处不漏的机械移动。
 * **搬动的机械条件正是那 43 个调用点都在这里**——若哪天某个动作族开始直接用它，得先想清楚那是
 * 「不经 HTTP 的领域路径」（该自己 flush，不该用这个）还是「又多了一个 HTTP adapter」。
 */
function sendJson(res, status, value, headers = {}) {
  // 元数据批量落盘边界：任何 HTTP 响应前把待写 project.json 同步写盘，
  // 外部读者（工作台/测试直读）始终看到最新状态（与旧同步写语义一致）。
  // ⚠️ **顺序不许调**：flushMeta 在 writeHead 之前。换了顺序，`test-startup-recovery.mjs:297-303`
  // 那种「返回瞬间文件可能还是旧值、轮询等 flush」的假设要重新验。
  flushMeta()
  const body = JSON.stringify(value)
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...headers,
  })
  res.end(body)
}


/**
 * 读 session 参数：缺失/非法返回 null，由调用方回 400。
 * ⚠️ 曾经缺省回退 `'default'`——所有权检查于是只剩「会话 id 给对了」那么强：
 * 带着非法 session 的请求会被当成 default 会话，凡是 meta.session === 'default'
 * 的老书都能被任何人读写。宁可拒绝，也不替调用方猜一个身份。
 */
function sessionOf(value) {
  if (typeof value === 'string' && SESSION_ID_RE.test(value)) return value
  return null
}


/** 校验会话参数：缺失/非法直接回 400 并返回 null（调用方据此提前 return）。 */
function requireSession(value, res) {
  const sessionId = sessionOf(value)
  if (sessionId === null) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 session 参数' })
    return null
  }
  return sessionId
}


/**
 * **书夹根不可用**的路由拒绝（ADR-0056 决策 7 · 那一轮）。
 *
 * 三档必须分得开（决策 6）：
 * · `missing`（无条目／目录不在）⇒ 409 `BOOK_MISSING` ——「书不在了」，不是「没有书」；
 * · `unavailable`（断链／文件／循环／无签名／新契约根链接／重复 canonical）⇒ 409 `BOOK_ROOT_UNAVAILABLE`；
 * · registry 本身读不出 ⇒ 走 `readRegistry()` 抛的那条（500 `REGISTRY_UNREADABLE`），不在这里吞。
 *
 * @returns {boolean} `true`＝已经写了拒绝回包，调用方立即 return。
 */
function unusableBookReply(projectId) {
  const resolved = resolveBookRoot(projectId)
  if (resolved.state === 'ok') return null
  return {
    status: 409,
    json: {
      ok: false,
      error: resolved.state === 'missing'
        ? `书夹不在：${projectId}（${resolved.reason}）`
        : `书夹不可用：${projectId}（${resolved.reason}）`,
      code: resolved.state === 'missing' ? 'BOOK_MISSING' : 'BOOK_ROOT_UNAVAILABLE',
      reason: resolved.reason,
    },
  }
}

/**
 * 同一个 409 回包的**唯一出处**（评审修补 B3）：GET 漏斗那几处直接发，`postAction` 那处返回。
 * 两条路各写一份时，一处改了文案、另一处不改，机器和界面就会对同一本书说两种话。
 */
function rejectUnusableBook(res, projectId) {
  const reply = unusableBookReply(projectId)
  if (reply === null) return false
  sendJson(res, reply.status, reply.json)
  return true
}

/**
 * **归属失败回包表（唯一出处）**：别会话 ⇒ 403，本会话身份件缺失 ⇒ 404。
 * 409 的两类书夹失败仍归 {@link unusableBookReply}（只对本会话自己的书）。
 */
const OWNERSHIP_FAILURE_REPLIES = Object.freeze({
  [OWNERSHIP_FAILURE_CODES.NOT_OWNED]: { status: 403, error: '不属于当前会话' },
  [OWNERSHIP_FAILURE_CODES.MISSING]: { status: 404, error: '项目不存在' },
})

function ownershipFailureReply(code) {
  const spec = OWNERSHIP_FAILURE_REPLIES[code]
  if (spec === undefined) return null
  return { status: spec.status, json: { ok: false, code, error: spec.error } }
}

/** `assertSessionOwned` 抛出的带码错误 → 同一份回包（路由 catch 与动作分发共用）。 */
function ownershipErrorReply(error) {
  const code = error !== null && typeof error === 'object' && typeof error.code === 'string'
    ? error.code
    : null
  return code === null ? null : ownershipFailureReply(code)
}

/**
 * 书级路由／动作的**归属判据（唯一出处）**，必须排在根闸与自动对账之前。
 *
 * · 书夹可读（root ok 且身份件读得出）⇒ 归属只认 `meta.session`；
 * · 身份件读不出／书夹不可用 ⇒ 只认登记行里的 `session`（`registerProject` 的归属备份）：
 *   本会话自己的 ⇒ 放行（坏根由后面的根闸回 409；身份件缺失回 404）；
 *   别会话／无归属／无法证明 ⇒ 403，且不进入根闸、不返回书号与根原因。
 *
 * @returns {{status:number,json:object}|null} `null`＝归属成立。
 */
function bookOwnershipReply(projectId, sessionId) {
  const resolved = resolveBookRoot(projectId)
  let meta = null
  if (resolved.state === 'ok') {
    try { meta = readMeta(projectId) } catch { meta = null }
  }
  if (meta !== null) {
    return meta.session === sessionId ? null : ownershipFailureReply(OWNERSHIP_FAILURE_CODES.NOT_OWNED)
  }
  const entry = readRegistry()[projectId]
  const recorded = typeof entry?.session === 'string' && entry.session !== '' ? entry.session : null
  if (recorded === sessionId) {
    return resolved.state === 'ok' ? ownershipFailureReply(OWNERSHIP_FAILURE_CODES.MISSING) : null
  }
  return ownershipFailureReply(OWNERSHIP_FAILURE_CODES.NOT_OWNED)
}

/** 路由侧的同一道前置：归属不成立就写回包并返回 true（调用方立即 return）。 */
function rejectUnbooked(res, projectId, sessionId) {
  const reply = bookOwnershipReply(projectId, sessionId)
  if (reply === null) return false
  sendJson(res, reply.status, reply.json)
  return true
}


function listSnapshots(projectId) {
  const dir = snapshotsDir(projectId)
  const list = []
  for (const name of readdirSync(dir)) {
    const match = /^(\d+)\.json$/.exec(name)
    if (match === null) continue
    try {
      const raw = readFileSync(join(dir, name), 'utf8')
      const snapshot = JSON.parse(raw)
      list.push({ seq: Number(match[1]), time: snapshot.time, reason: snapshot.reason })
    } catch { /* 损坏快照跳过 */ }
  }
  list.sort((a, b) => b.seq - a.seq)
  return list
}


/** 章节流水线阶段（F35）：从 meta.chapterPipeline 读，旧账本/未上报返回 null。 */
function pipelineStage(meta, index) {
  const pipeline = Array.isArray(meta?.chapterPipeline) ? meta.chapterPipeline : []
  const entry = pipeline[index]
  return entry !== null && typeof entry === 'object' ? (entry.stage ?? null) : null
}


// ── HTTP 层 ────────────────────────────────────────────────────────────────

/** 请求体超限标记：调用方据此回可读的 413（不能掐断连接——掐断时浏览器
 *  只看到 Failed to fetch，看不到真实原因；实测 129MB 上传即触发）。 */
const BODY_TOO_LARGE = 'BODY_TOO_LARGE'

function bodyTooLargeError(limitLabel) {
  const err = new Error(`body too large (> ${limitLabel})`)
  err.code = BODY_TOO_LARGE
  return err
}


function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let over = false
    req.on('data', (chunk) => {
      if (over) return // 超限后不再累积，等请求自然结束，让调用方先回 413
      size += chunk.length
      if (size > 64 * 1024 * 1024) {
        over = true
        reject(bodyTooLargeError('64MB'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (over) return
      try {
        const raw = Buffer.concat(chunks).toString('utf8')
        resolve(raw === '' ? {} : JSON.parse(raw))
      } catch (error) {
        reject(error)
      }
    })
    req.on('error', reject)
  })
}


// MAX_UPLOAD_BYTES / uploadTooLargeMessage 来自 domain-rules.js（前后端共享单一事实源）。


function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    let over = false
    req.on('data', (chunk) => {
      if (over) return // 超限后不再累积，等请求自然结束，让调用方先回 413
      size += chunk.length
      if (size > MAX_UPLOAD_BYTES) {
        over = true
        reject(bodyTooLargeError('500MB'))
        return
      }
      chunks.push(chunk)
    })
    req.on('end', () => {
      if (over) return
      resolve(Buffer.concat(chunks))
    })
    req.on('error', reject)
  })
}


/**
 * 材料受理判据说「不收」时的那一个回包。**唯一出口**：
 * 四条拒收路径（第一段的名单外／第二段的通道外与坏件）都从这里出去，⛔ 不许各写一份——
 * 少带一个 `code` 的那一处，客户端就分不出「格式不支持」与「文件已损坏」。
 */
function sendIntakeRejection(res, verdict) {
  sendJson(res, 400, { ok: false, code: verdict.code, error: verdict.message })
}


/** POST /textbook/upload?session=&project=&name=&declared= （raw body = 原件字节；后缀闸门见下）
 *
 * ⚠️ **这里不再收 `role` 参数**——上传那一刻还没有角色这回事。
 * 角色由探查段开头那一趟**书级材料判定**产出（`工作区/材料判定.json`，派发档 `material-survey`），
 * 交工那一刻机器按 `num` 并进合并件的 `materials[]`（口径见
 * git 历史里那一轮的收口记录 的 `§6` 第 7／8 行：上传落库**键缺席**、URL 参数退役）。
 *
 * ⚠️ **多了一个 `declared` 参数**——那句材料声明（「我只上传
 * 有权使用的材料……」）从建书屏搬到了**真正要上传的这一站**。它是**用户在这一屏的勾选**
 * （`UploadArea` 那颗勾选框，界面在没勾时**不让**发上传），随这一趟上传一起交上来，落成
 * `meta.materialDeclaration`（字段名归实现定）＋ **一条账**（走既有通道 `textbook/hint`）。
 * ⛔ 服务端**不替用户声明**：没带 `declared=1` 的请求一个字的声明都不落——「承诺面 ＞ 实现面」
 * 正是本票要治的形状。声明**只落一次**（同一颗勾选框连传多份，账上只有第一条）。
 */
async function handleUpload(ctx, req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  const project = url.searchParams.get('project')
  const name = url.searchParams.get('name')
  // 用户在站 1 勾了那句材料声明吗（见上方契约注释）。
  const declared = url.searchParams.get('declared') === '1'
  if (project === null || !PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  if (rejectUnusableBook(res, project)) return
  // ⚠️ 受理闸门与 400 文案**都从三表并集派生**（`ACCEPTED_MATERIAL_EXTENSIONS`，`src/domain-rules.js`），
  // 浏览器那个 `<input accept>` 由**同一份**常量派生——两侧不许各写一份（照
  // `MAX_UPLOAD_BYTES` 的先例）。原来这里是 `!/\.pdf$/i.test(name)` 一行手抄的后缀，
  // 改名单时它会**静默**留在原地（前端放行、后端拒收，或反过来）。
  // 名单里的多数格式（图片 / Office）上游只有散文声明、零成功记录 ⇒ 那一格在界面上标「未标定」。
  //
  // ⚠️ **受理判定分两段，第一段只看名字。**
  // 名单外的一律当场拒（不必把一个注定退回去的 500MB 请求体读进来）；但判据声明
  // `needsBytes:true` 的那一档（今天只有本地转换表里 zip 容器的 epub）要看到**字节**才能把
  // 「好 zip」与「文件本身是坏 zip」分开报——前者照收，后者要用户重新拿一份。所以那一档
  // **不在名字段拒**，往下走读到字节再判。
  // 两段用的是**同一份**判据（`judgeMaterialFileIntake`，界面那次选文件也调它）。
  const nameVerdict = judgeMaterialFileIntake({ name })
  // 「这一档要不要看到字节才定得下来」只认判据自己声明的 `needsBytes`，⛔ 不在这里猜枚举
  // （写成「状态不是这两档」的取反，加第五档时会把它静默归进「名字就能判」那一支）。
  if (nameVerdict.needsBytes === false && nameVerdict.status !== MATERIAL_INTAKE.ACCEPTED) {
    sendIntakeRejection(res, nameVerdict)
    return
  }
  // ⚠️ **那一道 `role` 白名单闸门随参数一起退役**——上传接口不再收角色，
  // 也就没有「越界角色直连绕过界面」这条口子（口径见这张票的 §6 第 7／8 行）。
  let meta
  try {
    meta = assertSessionOwned(project, sessionId)
  } catch (error) {
    const denied = ownershipErrorReply(error)
    sendJson(res, denied?.status ?? 500, denied?.json ?? { ok: false, error: String(error instanceof Error ? error.message : error) })
    return
  }
  // **阶段 1 之外一律不收上传**。
  // 材料是后面所有阶段的设计基准；在阶段 2+ 覆盖一份原件，只会让「原件换了、转换稿还是旧的」
  // 静默发生（旧实现里已有这个窄处，直读档只会让它更容易撞上）。这一道对所有格式、也含新文件。
  if (meta.phase !== 1) {
    sendJson(res, 409, {
      ok: false,
      error: '这本书已经离开材料准备：材料是后面所有阶段的设计基准，不能再加或换。要换材料请另开一本。',
    })
    return
  }
  const safeName = basename(name)
  try {
    const bytes = await readRawBody(req)
    if (bytes.length === 0) {
      sendJson(res, 400, { ok: false, error: '文件内容为空' })
      return
    }
    // ⚠️ **第二段**：拿到字节之后，同一份判据再判一次。
    // 这一档只对**表里声明了 zip 容器**的条目有意义（今天是本地转换表的 epub 坏 zip）——
    // 云端受理格式不走这条，`judgeMaterialFileIntake` 对它们直接返回 ACCEPTED
    // （要不要替 MinerU 先验容器是另一个决定）。好 zip 落到下面的 `writeFileSync`。
    // 拒的时候**一个字节都不落盘**（票面验收②的隐含要求：被拒的那份不许留在 sources/ 里）。
    const bytesVerdict = judgeMaterialFileIntake({ name, bytes })
    if (bytesVerdict.status !== MATERIAL_INTAKE.ACCEPTED) {
      sendIntakeRejection(res, bytesVerdict)
      return
    }
    // 写口的 canonical 边界（ADR-0056 决策 7 末段）：`sources/` 若是一枚指向书夹外的链接，
    // `writeFileSync` 会跟着它把字节写出去——`/textbook/file` 的 realpath 通过证不了这一条。
    const uploadTarget = assertBookWritePath(project, join(sourcesDir(project), safeName))
    writeFileSync(uploadTarget, bytes)
    // ⚠️ 状态改在 updateMeta 的改法里（当场新读）：上面 `await readRawBody` 期间可能已经有一笔
    // 记进了账本——原先拿着函数开头那份旧状态整份写回，会把账高打回读请求体之前的旧值，
    // 于是同一拍的下一次上传重号（真账本头六笔 source-added 序号全是 1，那一轮）。
    let added = false
    let resent = false
    // 这一趟是否**第一次**落那句材料声明（同一个勾选框连传多份，账上只留第一条）。
    let declaredNow = false
    updateMeta(project, (state) => {
      // ── 材料声明────────────────────────────
      // 用户在这一屏勾了它（界面没勾不许发上传），所以这一条账记的是**用户真的表过的态**。
      // 只落一次：已经声明过的（`materialDeclaration` 在）不再重复落账。
      if (declared === true && state.materialDeclaration === undefined) {
        state.materialDeclaration = { at: Date.now(), by: 'user' }
        declaredNow = true
      }
      const sources = state.sources ?? []
      // 幂等：同一文件名重复上传不再追加条目/事件（**也不再更新角色**——从那一轮起这里一个字都不写角色：上传那一刻还没有角色，它由探查段开头的书级材料判定产出）。
      // 背景：客户端瞬时网络失败（Failed to fetch）时服务端已落盘，前端重传同一批文件；
      // 无幂等 → meta.sources 与 timeline 逐次重复（实测 4 文件 × 3 轮 = 12 条）。
      const existing = sources.find((source) => source.file === safeName)
      if (existing !== undefined) {
        // 那一轮（ADR-0028 决策 3）的**「补传」那一半**：同一个名字再传一次，
        // 而那一格正是一个缺口（`failed`）⇒ 这是用户对这一份表过态「我补一份」，把它放回
        // `'pending'`，下一轮状态机真的会重转它（`failed` 自己不会被挑中重传，那一轮）。
        //
        // ⚠️ **阶段 1 内同名重传一律重新派生**（不只 `failed`）。
        // 上面的阶段闸已经把「阶段 2+ 换材料」关掉了；剩下这一档里，原件字节**一定**已经在
        // `writeFileSync` 那一步被覆盖了——只对 `failed` 放行的话，一份 `ok` 的原件被换掉后
        // 转换稿会永远停在旧内容（静默不一致）。`pending` 那一格是幂等重试（客户端网络失败会
        // 重传同一批），什么都不用做。
        // 顺手清掉旧的转换稿指针：那一格要重新转，旧 `md` 留着就是一处会指向过期文件的指针。
        if (convertedState(existing) !== 'pending') {
          existing.converted = 'pending'
          delete existing.md
          resent = true
        }
      } else {
        // ⚠️ **键缺席**（不是空串）：`role` 从此不由上传写面维护，⛔ 也不在这里补一个默认值
        // ——那会把「一个事实两处」再长一次（口径见那一轮的 §6 第 7 行）。
        sources.push({ file: safeName, converted: 'pending' })
        added = true
      }
      state.sources = sources
      state.status = 'active'
      // 补传的那一格是「待转」，不是「已转」——状态得让状态机能接上去（见下面那次 kick）。
      if (resent) state.status = 'running'
    })
    if (added) appendEvent(project, 'textbook/source-added', { file: safeName })
    // md／html 里的图片不会一起上传——**不拦，只说一次**。
    // 判据只看正文里有没有图片引用（markdown `![](...)` 或 HTML `<img>`）；没有就一个字都不多说。
    // ⚠️ 不剥引用、不去抓图：那些路径指向的是用户机器上的文件，本仓没有取图的通道。
    // ⚠️ 只对 Markdown（md/markdown）与 HTML 本地格式（html/htm/xhtml）说：纯文本 .txt 不是
    // Markdown 页面，拿「md 里的图片」去说它是误报；epub 的包内图由本地转换抽出来，也不属于这里。
    const uploadExt = materialExtensionOf(safeName)
    const directUpload = DIRECT_TEXT_FORMATS.find((one) => one.ext === uploadExt) ?? null
    const localUpload = LOCAL_CONVERT_FORMATS.find((one) => one.ext === uploadExt) ?? null
    const markdownUpload = directUpload !== null && MARKDOWN_DIRECT_FAMILY !== '' && directUpload.family === MARKDOWN_DIRECT_FAMILY
    const htmlUpload = localUpload !== null && HTML_LOCAL_FAMILY !== '' && localUpload.family === HTML_LOCAL_FAMILY
    if ((markdownUpload || htmlUpload) && (added || resent)) {
      const text = Buffer.from(bytes).toString('utf8')
      const hasImageRef = htmlUpload ? /<img\b/i.test(text) : /!\[[^\]]*\]\([^)]+\)|<img\b/i.test(text)
      if (hasImageRef) {
        appendEvent(project, 'textbook/hint', {
          text: `《${safeName}》里的图片不会随这份 ${uploadExt} 一起上传；正文文字照常可用。`,
        })
      }
    }
    // ──：**站 1 的「只提示人」那一档** ────────────────────
    // 材料清单增了一件（＝站 1 原地改清单）：清单是**现读**的，没有可作废的产物 ⇒
    // ⛔ 不归档、⛔ 不截账本、⛔ 不清 `meta`、⛔ 不把待办指回，只**多打一句**（spec §4.5 的两处例外之一）。
    // ⚠️ 只在**真的多了一件**时打（重复上传／补传那一支的清单没变，那句话对它们不成立）。
    if (added) appendEvent(project, 'textbook/hint', { text: STATION_VALUE_EDIT_HINT })
    // 材料声明那条账（既有通道 `textbook/hint`，⛔ 不新开事件类型）：正文＝用户勾的那句话本身。
    if (declaredNow) {
      appendEvent(project, 'textbook/hint', {
        text: '📋 材料声明已确认：只上传有权使用的材料；造出来的是教学参考，AI 可能讲错，使用前会请老师/家长复核。',
        declaration: 'material-rights',
        by: 'user',
      })
    }
    if (resent) appendEvent(project, 'textbook/hint', { text: `已补传《${safeName}》，正在重新转换这一份` })
    // 补传要**当场**接上状态机：用户点的是「补传这一份」，点完就该看着它重转，
    // 而不是还得再点一次「开始转换」才动（那就不是一个动作，是两步）。
    // ⚠️ 已经有一个状态机在跑时**不**再起第二个：那一轮每轮都重读 meta，下一次循环自己
    // 就把这一格 pending 挑去转了；两个 runLoop 并跑会把同一批待转源重复提交给 MinerU
    // （烧额度）。「有没有在跑」经 `isRunning` 取（原先两处各读一次
    //  `runners.has`、含义只活在各自的注释里；`runners` 本身仍导出，因为删书要清理它）。
    if (resent && ctx !== undefined && isRunning(project) === false) void kick(ctx, project)
    sendJson(res, 200, { ok: true, project, file: safeName, resent })
  } catch (error) {
    const tooLarge = error?.code === BODY_TOO_LARGE
    // 写口越界是**请求本身不成立**（403），不是机器故障（500）——与 `/textbook/file` 同一口径。
    const escaped = error?.code === 'BOOK_WRITE_ESCAPE'
    sendJson(res, tooLarge ? 413 : escaped ? 403 : 500, {
      ok: false,
      error: tooLarge
        ? uploadTooLargeMessage()
        : String(error instanceof Error ? error.message : error),
    })
  }
}


/**
 * GET /textbook/file?session=&project=&path= （文本读回：**只给有正文的产物**）
 *
 * 那一轮收窄：判据换成 domain-rules 的显式产物清单（productOpenMode === 'preview'，
 * 章节 / 探查报告 / 设计关卡方案 / 自查报告 / 成品 / 材料转换出的 Markdown），
 * **不是**扩展名、也不是「在项目目录里」——旧判据是后两者，于是机器产物
 * （knowledge-map.json / project.json / timeline.jsonl）与源 PDF 一道可读。
 *
 * 这条路由保留（历史章节回看、金标准逐段对比仍在调它，见 gold-table.js 的 fetchText），
 * 但只放行人会读的正文；越界/非白名单一律拒绝并给出可读原因，不静默。
 */
function handleFile(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  const project = url.searchParams.get('project')
  const rel = url.searchParams.get('path')
  if (project === null || rel === null) {
    sendJson(res, 400, { ok: false, error: '缺少参数' })
    return
  }
  if (!PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  if (rejectUnusableBook(res, project)) return
  if (productOpenMode(rel) !== 'preview') {
    sendJson(res, 403, { ok: false, error: MACHINE_PRODUCT_NO_TEXT_MESSAGE })
    return
  }
  try {
    assertSessionOwned(project, sessionId)
    const root = resolve(projectDir(project))
    // ⚠️ **老书读侧兜底**：传上来的是**规范形状**（`工作区/chapter-01.md`），而老书盘上是老名那一份
    // ——`bookRelOnDisk` 负责这一步「新名 → 盘上真落点」。
    // ⚠️ **越界判定不许因此放松**：它返回的那一条照样过下面两道 `isWithin`（符号链接那道也在），
    // 兜底只许在**书夹之内**的老名段上生效，不许变成一条绕过越界判定的旁路。
    const target = bookRelOnDisk(project, rel)
    if (!isWithin(root, target)) {
      sendJson(res, 403, { ok: false, error: '路径越界' })
      return
    }
    if (!existsSync(target) || statSync(target).isDirectory()) {
      sendJson(res, 404, { ok: false, error: '文件不存在' })
      return
    }
    // 白名单判的是名字，符号链接可以挂到项目外：再按真实路径确认一次落点还在项目里。
    if (!isWithin(realpathSync(root), realpathSync(target))) {
      sendJson(res, 403, { ok: false, error: '路径越界' })
      return
    }
    res.writeHead(200, { 'Content-Type': 'text/markdown; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(readFileSync(target, 'utf8'))
  } catch (error) {
    const denied = ownershipErrorReply(error)
    sendJson(res, denied?.status ?? 500, denied?.json ?? { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


/**
 * `/textbook/work` 的清单读数：**这本书已经有了哪些结果文件**（回包里那一份 `files`）。
 *
 * 两代契约都要列（ADR-0056 决策 4「读逐文件」）：
 * · 老契约：`工作区/*.md` 的固定几族 ＋ 根上的过程记录——**原行为一个字不改**（老书永远老名）；
 * · 新契约：`书稿/` 的读者交付物四族（ADR-0056 决策 1／3）——章正文、前言、知识结构、动态成品名。
 *   不列它，新书写出来的每一章在工作台章卡上都是「还没写出来」：卡上那颗「打开」按
 *   `sameArtifactRel(files[].path, chapterRel(n))` 判（`src/ui/chapters-map.js` 的 `hasChapterFile`），
 *   而清单里只有 `工作区/` 的老名 ⇒ 新名恒匹配不到 ⇒ 整排键灰着，屏上还说「这一章还没写出来」。
 *
 * 另外两族**过程结果**也从来不在取样面里（老书新书都可能有，与契约无关）：
 * `工作区/细目/精读-NN.md`（每份材料一份全文细目）与 `工作区/目标-vM.md`（站 3 正文）。
 * 不列它们的后果与章正文同形：轨迹页的事件行按清单判存在性，于是恒显示「结果还没生成」——
 * 文件其实就在盘上；细目**没有第二个入口**，等于点不到。
 *
 * 路径的识别与构造一律问现成出口（`domain-rules.js` 的 `deliverableChapterNo`／
 * `isProductFamilyRel`／`sameArtifactRel`／`DETAIL_DIR_REL`，`goal-doc-format.js` 的 `isGoalDocRel`，
 * `engine/paths.js` 的 `deliverableDir`／`productRel`），⛔ 本函数不另写一份 `书稿/` 前缀或章文件名正则。
 *
 * @param {string} project 书号
 * @returns {Array<{path: string, label: string}>} 按 `path` 排序的清单行
 */
export function listWorkFiles(project) {
  const files = []
  // 过程记录放最前，人最常看。
  const logPath = processLogPath(project)
  if (existsSync(logPath)) files.push({ path: '过程记录.md', label: '过程记录（全部流水账）' })
  // 老契约那一批**原样搬进来**：它就是老书输出的全部，⛔ 不为新名顺手「统一」掉。
  const legacy = []
  const dir = workDir(project)
  if (existsSync(dir)) {
    for (const name of readdirSync(dir)) {
      if (!name.endsWith('.md')) continue
      let label = null
      if (name === 'explore.md') label = '读材料挑重点的结果'
      else if (name === 'outline.md') label = '教学设计·章节安排'
      else if (name === 'style-spec.md') label = '写作规范'
      else if (name === 'book.md') label = '成书 BOOK.md'
      else {
        const chapter = /^chapter-(\d+)\.md$/.exec(name)
        const audit = /^audit-(\d+)\.md$/.exec(name)
        if (chapter !== null) label = `第 ${Number(chapter[1])} 章`
        else if (audit !== null) label = `第 ${Number(audit[1])} 章·机器自查`
      }
      if (label !== null) legacy.push({ path: `工作区/${name}`, label })
    }
  }
  files.push(...legacy, ...processResultEntries(project))
  // **双签名只出一条，且按老读**（ADR-0056 决策 4：两个身份/两代名字都在 ⇒ 按老并点名）：
  // 同一章两代名字都在（`工作区/chapter-NN.md` ∪ `书稿/第NN章.md`）时，清单保留**老名**那一条——
  // 工作台不替人挑一个看起来更新的；「是不是同一件」由 `sameArtifactRel` 判（它已认两代同名），
  // ⛔ 这里不新写一条正则。去重只动新加的这几行，老书那一条原样留着。
  const deliverable = deliverableWorkEntries(project)
  files.push(...deliverable.filter((entry) => !legacy.some((old) => sameArtifactRel(old.path, entry.path))))
  files.sort((a, b) => a.path.localeCompare(b.path))
  return files
}


/**
 * 新契约交付物四族在 `书稿/` 下**实际存在**的那几行（ADR-0056 决策 3：三固定 ＋ 一动态）。
 *
 * ⚠️ **老契约一条都不给**：老书的交付物就住在 `工作区/`，由 `listWorkFiles` 里那段老循环列
 * （`deliverableDir` 在老契约上返回的就是工作区本身，再扫一遍等于把同一份算两次）。
 * @param {string} project 书号
 * @returns {Array<{path: string, label: string}>}
 */
function deliverableWorkEntries(project) {
  if (contract(project) !== 'new') return []
  const dir = deliverableDir(project)
  if (!existsSync(dir)) return []
  // 成品名是**动态**的：只认本书当前书名算出来的那一条（`productRel` 的唯一出口）。
  // ⛔ 不用 `isProductFamilyRel('成品', …)` 把 `书稿/` 下同形状的旧名一并收进来——ADR-0056 决策 3
  // 说历史旧名由账本恢复、不按盘上像不像猜（同目录里同时有旧件时，那一条由对账层去点名）。
  const product = productRel(project)
  const entries = []
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md')) continue
    const rel = `${DELIVERABLE_DIR_NAME}/${name}`
    let isFile = false
    try {
      isFile = statSync(join(dir, name)).isFile()
    } catch {
      // 读目录与 stat 之间被搬走：这一行当它不在（清单答的是「此刻有什么」）。
    }
    if (!isFile) continue
    const chapterNo = deliverableChapterNo(rel)
    if (chapterNo !== null) {
      // 与老名同款措辞（老循环也是 `第 N 章`）。⛔ 不取 `artifactKind`：它在这一条路径上给的是
      // 类型词「正文」，不是工作台清单要的名字（`artifactName` 里那一句才是「第 N 章」）。
      entries.push({ path: rel, label: `第 ${chapterNo} 章` })
    } else if (isProductFamilyRel('前言', rel) || isProductFamilyRel('知识结构', rel)) {
      // 名字口径照 `artifactKind` 那一族（前言／知识结构），⛔ 不另造词。
      entries.push({ path: rel, label: artifactKind(rel) })
    } else if (rel === product) {
      // 成品：`artifactKind` 给「成书」，与老名 `工作区/book.md` 同一族的词（老名那一条的
      // `成书 BOOK.md` 是历史文案，原样不动）。
      entries.push({ path: rel, label: artifactKind(rel) })
    }
  }
  return entries
}


/**
 * 过程结果里**从没进过这份清单**的两族：`工作区/细目/精读-NN.md`（每份材料一份全文细目）
 * 与 `工作区/目标-vM.md`（站 3 「学完要能做到什么」的正文）。
 *
 * 它们不是新契约交付物（ADR-0056 四族），老书新书都可能有 ⇒ **与契约无关**，只按盘上有没有列。
 * 不列它们，轨迹页的事件行就按「清单里没有 ⇒ 结果还没生成」说假话（`view-rules.workEntryForEvent`
 * 的 `candidateExists` 只做 `path === rel` 精确匹配）；细目又没有第二个入口，等于点不到。
 *
 * 名字与 `src/ui/view-rules.js` 的 `nameForRel` **同词**（权威在那一处：细目「第 N 份材料的精读细目」、
 * 目标「学完要能做到什么」，版本号不上屏）。⛔ 服务端引不动 ui 模块（import 方向闸），所以这两句
 * 是照抄；改词时两处一起改——`test-collab-backend.mjs` 那一格用 `artifactName` 对过这两条。
 *
 * @param {string} project 书号
 * @returns {Array<{path: string, label: string}>}
 */
function processResultEntries(project) {
  const dir = workDir(project)
  if (!existsSync(dir)) return []
  const entries = []
  // 站 3 正文：`工作区/目标-vM.md` 一族。判据走唯一出口 `isGoalDocRel`，⛔ 不手抄 `目标-v\d+`。
  for (const name of readdirSync(dir)) {
    if (!name.endsWith('.md')) continue
    if (!isGoalDocRel(`工作区/${name}`)) continue
    entries.push({ path: `工作区/${name}`, label: '学完要能做到什么' })
  }
  // 精读细目：`工作区/细目/精读-NN.md`。只认规范形 `精读-<N>.md`（与 `nameForRel` 的
  // `DETAIL_NOTE_NAME_RE` 同一形状，写侧 `readingName` 补两位）；同目录里 `精读-01-A.md` 这类
  // 材料分片不在词表里，界面上本来也只叫类型词——⛔ 不替它们起名。
  const detailDir = join(dir, DETAIL_DIR_NAME)
  if (existsSync(detailDir)) {
    for (const entry of readdirSync(detailDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue
      const match = /^精读-(\d+)\.md$/.exec(entry.name)
      if (match === null) continue
      entries.push({
        path: `${DETAIL_DIR_REL}/${entry.name}`,
        label: `第 ${Number(match[1])} 份材料的精读细目`,
      })
    }
  }
  return entries
}


/** GET /textbook/work?session=&project= （列出已完成步骤的结果文件） */
function handleWork(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  const project = url.searchParams.get('project')
  if (project === null) {
    sendJson(res, 400, { ok: false, error: '缺少 project 参数' })
    return
  }
  if (!PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  if (rejectUnusableBook(res, project)) return
  try {
    assertSessionOwned(project, sessionId)
    sendJson(res, 200, { ok: true, files: listWorkFiles(project) })
  } catch (error) {
    const denied = ownershipErrorReply(error)
    sendJson(res, denied?.status ?? 500, denied?.json ?? { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


/** GET /textbook/download?session=&project=&path= （附件下载） */
function handleDownload(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  const project = url.searchParams.get('project')
  const rel = url.searchParams.get('path')
  if (project === null || rel === null) {
    sendJson(res, 400, { ok: false, error: '缺少参数' })
    return
  }
  if (!PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  if (rejectUnusableBook(res, project)) return
  try {
    assertSessionOwned(project, sessionId)
    const root = resolve(projectDir(project))
    const target = resolve(root, rel)
    if (!isWithin(root, target)) {
      sendJson(res, 403, { ok: false, error: '路径越界' })
      return
    }
    if (!existsSync(target) || statSync(target).isDirectory()) {
      sendJson(res, 404, { ok: false, error: '文件不存在' })
      return
    }
    // `rel` 来自 query（用户可造）而下面要 `readFileSync(target)`（读盘）⇒ 按落点协议必须第二道：
    // 第一道只看名字，链接可以挂到书夹外；这条路由又没有 `productOpenMode` 白名单，
    // 书夹里任何一件都能被读走，所以同一枚链接在这里的暴露面比 `/textbook/file` 更宽。
    // ⚠️ 必须排在 `existsSync` 之后：target 已存在，`realpathSync` 才不抛。
    if (!isWithin(realpathSync(root), realpathSync(target))) {
      sendJson(res, 403, { ok: false, error: '路径越界' })
      return
    }
    // 下载文件名用「人定的书名」（如《初中数学·有理数》.md），保留用户敲定的命名。
    const dlMeta = readMeta(project)
    const bookName = (typeof dlMeta?.name === 'string' && dlMeta.name.trim() !== '' ? dlMeta.name.trim() : basename(rel))
      .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').trim().replace(/[. ]+$/g, '') || 'BOOK'
    const fileName = encodeURIComponent(`${bookName}.md`)
    res.writeHead(200, {
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${fileName}`,
      'Cache-Control': 'no-store',
    })
    res.end(readFileSync(target))
  } catch (error) {
    const denied = ownershipErrorReply(error)
    sendJson(res, denied?.status ?? 500, denied?.json ?? { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


/** 提问卡补记的读面标签（客户端 `readQuestionAnswer` 的只读标签：A／C／none）。
 *  只认这三个值——未知值当作「老客户端没带」，⛔ 不把一个猜出来的病因写进账。 */
const READ_PATH_LABELS = new Set(['A', 'C', 'none'])

/** 这一型的两条落账（作答档的 `textbook/hint` 与读不到档的 `textbook/question-unrecorded`）
 *  共用同一枚 `key`；按 `key` 去重时两条都算「这张卡已经落过账」。 */
const QUESTION_LEDGER_TYPES = new Set(['textbook/hint', 'textbook/question-unrecorded'])

/**
 * 这张提问卡（同一 `key`）在本书账本里已经落过账了吗？
 *
 * `key` 为空（客户端读不出卡身份）⇒ `false`：不去重。这是票面写明的窄处——空 key 不是
 * 「同一张卡」，拿它去重会把后来每张真卡都当成重复吞掉。
 *
 * 口径是**事件类型 ＋ data.key ＋ data.source** 三件同时成立，不是只看 key：别的通路
 * （留言、动作）也可能碰巧带同名 key，只有 `ask_user_question` 这一族的落账才算数。
 */
function questionAlreadyRecorded(project, key) {
  if (key === '') return false
  return readEvents(project).some((event) => (
    QUESTION_LEDGER_TYPES.has(event?.type)
    && event?.data?.key === key
    && event?.data?.source === 'ask_user_question'
  ))
}


/** 账本末条 seq（与幂等 done 记录对账用）；书不在／读不出时回 null，不抛。 */
function lastLedgerSeqOf(projectId) {
  if (typeof projectId !== 'string' || !PROJECT_ID_RE.test(projectId)) return null
  try {
    const events = readEvents(projectId)
    const last = events.at(-1)
    return Number.isSafeInteger(last?.seq) ? last.seq : null
  } catch {
    return null
  }
}

/**
 * 提问卡的一次作答 → 一条书账本事件（那一轮②）。
 *
 * 真相（票面 §先说清楚）：提问卡是**宿主**的 UI——`dsh-client-ui-user-questions` 接管聊天编辑器，
 * 渲染的是 `dsh-tool-ask-user`（工具名 `ask_user_question`）的 schema。答案**本来留痕了**，
 * 只留在宿主会话档案里；书账本里查不到，那才是这一票要补的通路。
 *
 * **为什么是新端点而不是新动作**：契约面动作目录（`src/contract-actions.js`）的 <!--r:catalog.canonical-->57<!--/r--> 个规范动作里
 * 没有任何一个的语义是「记下用户答了什么」——硬套 `intervene`（留言）会让账本说「稍后处理」，
 * 而用户答完那一刻 AI 正在等这个答案，说法就是假的。动作身份归目录，目录不归本票改。
 *
 * **为什么作答那一档复用 `textbook/hint` 这个事件类型**：`hint` 正是仓里登记的「碎语」通道
 * （docs/协作模型.md §2.8 表 B 多处复用），语义就是「随手记一句、不产出文件」。结构化的
 * `question` / `answers` 一并写进 data，机器产物 `timeline.jsonl` 里查得到——**不靠人读文本
 * 还原那次选择**。
 *
 * ⚠️ **「读不到答案」是另一档、另一条事件**：body 带
 * `unread: true` 时客户端已确认那张卡结算了，只是按 `callId` 从读面回读读不到——这一档落
 * `textbook/question-unrecorded`（正文只说「这一次选择没进过程记录」，⛔ 不再给「重新问用户」
 * 的补救指令），⛔ **不落 hint**；否则账本上会多一笔「（没有勾选）」的假话。
 * 客户端还会带上它落在哪一路（`readPath`：`A`／`C`／`none`），服务端原样录进 `data.readPath`
 * ——「读不到」不再是一句分不出病因的账（老客户端没有这一格，照旧读）。
 *
 * ⚠️ **同一张卡按 `key` 只落一次**（commit 57703ceb）：宿主刷新/换页签会把同一次
 * 请求再送一遍，账本上不该出现第二条；`key` 为空（读不出卡身份）时不猜、不去重。
 * 作答档的 `textbook/hint` 也带同一枚 `key`，好让「先答过再 unread」同样认得出来。
 *
 * ⚠️ 发生时刻由 `appendEvent` 打在事件上（服务端时间）：浏览器不另带一个自己的时刻来，
 * 与「新鲜度是服务端事实」同一条纪律。
 *
 * POST /textbook/question?session=&project= （body: { key, questions, answers, unread? }）
 */
async function handleQuestion(req, res) {
  let body
  try {
    body = await readBody(req)
  } catch (error) {
    sendJson(res, 400, {
      ok: false,
      error: error?.code === BODY_TOO_LARGE ? '请求体超过 64MB 上限' : '请求体不是合法 JSON',
    })
    return
  }
  const idem = resolveIdempotencyKey(req, body)
  if (idem.error !== undefined) {
    sendJson(res, 400, { ok: false, code: IDEMPOTENCY_CODES.invalid, error: idem.error })
    return
  }
  const requestBody = idem.key === null ? body : withoutIdempotencyKey(body)
  const sessionId = requireSession(requestBody.session, res)
  if (sessionId === null) return
  const project = requestBody.project
  if (typeof project !== 'string' || !PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  // 写口同一条边界（记一笔也是一次写）：书夹不可用时一个字都不落。
  if (rejectUnusableBook(res, project)) return
  const questions = Array.isArray(requestBody.questions) ? requestBody.questions : []

  const answers = Array.isArray(requestBody.answers) ? requestBody.answers : []
  if (questions.length === 0 && answers.length === 0) {
    sendJson(res, 400, { ok: false, error: '没有可记的提问内容' })
    return
  }
  let idemPending = null
  try {
    if (idem.key !== null) {
      const outcome = beginIdempotency({
        key: idem.key,
        route: '/textbook/question',
        action: 'question',
        project,
        body: requestBody,
      })
      if (outcome.kind === 'conflict') {
        sendJson(res, 409, { ok: false, code: outcome.code, error: outcome.message })
        return
      }
      if (outcome.kind === 'replay') {
        sendJson(res, outcome.record.status ?? 200, outcome.record.response ?? { ok: true }, {
          'X-Textbook-Idempotency-Replay': '1',
        })
        return
      }
      idemPending = { key: idem.key, requestHash: outcome.requestHash }
    }
    const asked = questions
      .map((item) => (typeof item?.header === 'string' && item.header.trim() !== '' ? item.header.trim() : item?.question))
      .filter((text) => typeof text === 'string' && text.trim() !== '')
    const key = typeof requestBody.key === 'string' ? requestBody.key : ''
    let reply
    // 按 `key` 去重：同一张卡的第二次 POST（刷新/换页签/重挂载都会再送）直接 200、账本零新增。
    // ⚠️ `key` 为空（读不出卡身份）时不猜、不去重——任何一张卡都可能是它，去重就会吞掉真事。
    if (questionAlreadyRecorded(project, key)) {
      reply = { status: 200, json: { ok: true, project } }
    } else if (requestBody.unread === true) {
      // 「读不到答案」与「一次作答」是**两档**，账上不许混。
      // `unread === true` 时客户端已确认那张卡结算了、只是按 `callId` 从读面回读读不到——
      // 这一档**不落 hint**（否则账本上多一笔「（没有勾选）」的假话），落它自己那条
      // `textbook/question-unrecorded`，正文只说「这一次选择没进过程记录」。
      // 客户端自报的读面标签（`A`＝聊天快照的结算块／`C`＝注册面缓存／`none`＝两路都没读到）。
      // 只认这三个值；老客户端不带这一格，账上就不多一个空字段。
      const readPath = READ_PATH_LABELS.has(requestBody.readPath) ? requestBody.readPath : undefined
      appendEvent(project, 'textbook/question-unrecorded', {
        text: questionUnrecordedText(asked),
        question: asked,
        key,
        source: 'ask_user_question',
        ...(readPath === undefined ? {} : { readPath }),
      })
      reply = { status: 200, json: { ok: true, project } }
    } else {
      const picked = answers.flatMap((answer) => [
        ...(Array.isArray(answer?.selected) ? answer.selected : []),
        ...(typeof answer?.custom === 'string' && answer.custom.trim() !== '' ? [answer.custom] : []),
      ])
      const text = `用户在提问卡上答了「${clip(asked.join('；'), 60)}」：${clip(picked.join('、'), 120) || '（没有勾选）'}`
      // `key` 与 unread 那一档同源：去重规则要能认出「同一张卡先答过一次」。
      appendEvent(project, 'textbook/hint', { text, question: asked, key, answers, source: 'ask_user_question' })
      reply = { status: 200, json: { ok: true, project } }
    }
    if (idemPending !== null) {
      completeIdempotency({
        key: idemPending.key,
        route: '/textbook/question',
        action: 'question',
        project,
        requestHash: idemPending.requestHash,
        status: reply.status,
        response: reply.json,
        ledgerSeq: lastLedgerSeqOf(project),
      })
    }
    sendJson(res, reply.status, reply.json)
  } catch (error) {
    const message = String(error instanceof Error ? error.message : error)
    if (idemPending !== null) {
      try {
        completeIdempotency({
          key: idemPending.key,
          route: '/textbook/question',
          action: 'question',
          project,
          requestHash: idemPending.requestHash,
          status: 500,
          response: { ok: false, error: message },
          ledgerSeq: lastLedgerSeqOf(project),
        })
      } catch { /* 记录写失败不遮住原错误 */ }
    }
    sendJson(res, 500, { ok: false, error: message })
  }
}


/** 提问/答案都是模型或用户写的字：截断后再落账，一条事件不许无限长。 */
function clip(value, max) {
  return value.length > max ? `${value.slice(0, max)}…` : value
}


/**
 * 动作族 → handler 的真实注册（Node implementation 只留在这里，那一轮）。
 * 一族一实现，族 id 与 module 文件名同源：`./workflow/actions/<族>.js`。
 */
const HANDLER_OF_FAMILY = new Map([
  ['books', actBooks],
  ['wizard', actWizard],
  ['convert', actConvert],
  ['gates', actGates],
  ['gold', actGold],
  ['deep-modify', actDeepModify],
  ['collab-signals', actCollabSignals],
  ['chapters', actChapters],
  ['patterns-ops', actPatternsOps],
])


/**
 * 动作 → 动作族 handler 的分发表：**规范动作名与动作族 metadata 只从契约面动作目录来**
 * （`./contract-actions.js`，ADR-0017 决策 6/9）。本文件不再手写第二份动作清单——
 * 新增动作就是往目录里加一行，它自动落进本表。
 *
 * 目录是零依赖 metadata module、不认识本文件的 handler；本文件也不把 payload、授权、
 * 用户确认、账本或错误语义搬进目录：那些仍归各自动作族实现与 engine。
 *
 * 装配与两边的闭包在 `./workflow/registration.js`（纯函数，好数据坏数据都由测试直接验）。
 */
const ACTION_FAMILY_OF = buildActionFamilyTable(HANDLER_OF_FAMILY)

// 把代拍装进引擎的那两个检查点（`runLoop` 的 A、`runGate` 的 B）。
// ⚠️ 动作族按**函数引用**注入（⛔ 让 afk-takeover import 族文件——那会与 `workflow.js` 成环）。
// ⚠️ 只装一次：本模块的顶层求值在插件 `apply` 时发生一次，重复 apply 也只覆盖同一份实现。
// 站 7 的选卡派单也走动作族（`agent-assign` 的 `chapters` 那一族）——
// 与主笔自己派同一份实现，⛔ 不在接管里另造一条派发路。
setAfkTakeoverHook(createAfkTakeover({ gates: actGates, gold: actGold, chapters: actChapters }))

// 装配「过期检查记录 ⇒ 机器自己重审」那一跳。
// 三个调用点都在引擎与动作层（`runLoop` 的检查点 C／`stage-submit(final)` 判红之后／本文件的
// `resumeOne`），实现只此一份（`stale-reaudit.js`）。
setStaleReauditHook((ctx, projectId, meta, trigger) => reauditStaleChapters(ctx, projectId, { meta, trigger }))


/**
 * **会落拍板结论**的动作（那一轮 D3=A）：只有这几个动作需要先落一条
 * 「人工动作事件」，动作族才知道「这一下是不是人点的」。
 *
 * ⚠️ 名单**不在这里第二个地方手抄**：唯一声明面是 `src/contract-actions.js` 里那几行
 * `writesStationDecision: true`（`listStationDecisionActions()`）。理由不只是「少抄一份」——
 * 收口票把本票合进 main 时，原先这里手写的那五个名字当场让
 * `test-contract-action-catalog.mjs` 的「整个 src/ 里没有第二份动作名清单」变红（当时的闸）；
 * 而那张手写表与目录一旦分家，表现是「新加一条会落结论件的动作却忘了登记 ⇒ 人点被降级成 machine」
 * ——⛔ 不许靠「记得两处同改」。
 */
const STATION_DECISION_ACTIONS = new Set(listStationDecisionActions())

/** 需要落「人工动作证据」的动作：站结论动作 ＋ `rollback`。
 *  回退不是站结论（不写 `决策/NN.json`），但它同样是人的动作，
 *  账上要能记「谁点的」⇒ 给它同一份 `textbook/hint` 证据（`machine:'human-action'`），
 *  ⛔ 不因此伪造一份结论件。
 *
 *  预选面那一轮 再补一格：`book-set-afk` **只在带 `preset` 的那一下**要证据——
 *  预选要有一条指得回的「谁在那一刻勾的」（`meta.afk.preset.eventId`）。不带预选的开关
 *  （暂停／继续）照旧不落人工动作事件，行为一个字不改。 */
const HUMAN_ACTION_EVIDENCE_ACTIONS = new Set([...STATION_DECISION_ACTIONS, 'rollback', 'book-set-afk'])

/** 这一次请求要不要为它落一条人工动作证据（带预选的 `book-set-afk` 才算）。 */
function wantsHumanActionEvidence(body) {
  if (typeof body?.action !== 'string') return false
  // 质量闸整层豁免（`waive`＋`audit-skip`）也要一条人工动作证据，
  // 但那一步写点自己会核（没有事件 ⇒ 400）。⚠️ 动作身份仍来自目录：这里只是
  // 「这个动作要不要先落证据」的一条分支，不是第二份动作名清单。
  if (body.action === 'waive') return true
  if (!HUMAN_ACTION_EVIDENCE_ACTIONS.has(body.action)) return false
  if (body.action === 'book-set-afk') return body.on === true && body.preset !== undefined && body.preset !== null
  return true
}


/**
 * 派发边界的**最小请求校验**：这一条请求结构上能不能进族实现。
 *
 * ⛔ **只看边界那一层，不看字段级契约**：57 个动作各自的必填字段是各自的事（逐动作补 schema
 * 是 57 份新契约，不在这一层）。这里只判三件「缺了就必然走到读盘／删盘那一步才炸」的事实：
 * `project` 在不在、是不是字符串、形状合不合法。
 *
 * | 请求 | 回 | 说明 |
 * | --- | --- | --- |
 * | 需要书的动作，`project` 缺／`null`／空串 | 400 `PROJECT_MISSING` | 「缺 project」 |
 * | `project` 不是字符串，或不合 `PROJECT_ID_RE` | 400 `PROJECT_INVALID` | 「project 不合法」 |
 * | 合形状但没登记／书夹不可用 | 409 `BOOK_MISSING`／`BOOK_ROOT_UNAVAILABLE` | 「这本书不在」——**唯一出处仍是** {@link unusableBookReply}（书夹根闸，排在族实现之前），本函数不另说一遍 |
 *
 * 「这一条动作要不要书」的唯一声明面仍**只有一处**：动作目录的 `projectScope === 'session-book'`
 * （⛔ 不在这里手抄名单：`test-contract-action-catalog.mjs` 的静态闸会红）。
 *
 * 为什么必须拦在族实现之前：族实现第一件事就是 `readMeta(project)`／`projectDir(project)`，
 * 参数是 `undefined` 时那些函数当场抛，被 `dispatchAction` 的 catch 兜成 **500**——
 * 真机读数（2026-12-19 整跑，55 个可探动作）：**52 个回 500**，只有
 * `book-create`／`gate-decide`／`demo-run` 三个按自己的语义回了 4xx。
 *
 * @param {{projectScope: string}|null} contractAction 目录里那一条动作身份（调不到 ⇒ 不判，让「未知动作」那条先回）。
 * @param {unknown} project 请求体里的 `project` 原值。
 * @returns {{status:number, json:object}|null} `null`＝这一层放行。
 */
function actionBoundaryReply(contractAction, project) {
  if (contractAction === null || contractAction?.projectScope !== 'session-book') return null
  if (project === undefined || project === null || project === '') {
    return {
      status: 400,
      json: { ok: false, code: 'PROJECT_MISSING', error: '缺少 project：这个动作需要一本书' },
    }
  }
  if (typeof project !== 'string' || !PROJECT_ID_RE.test(project)) {
    return {
      status: 400,
      json: { ok: false, code: 'PROJECT_INVALID', error: `非法的 project: ${JSON.stringify(project)}` },
    }
  }
  return null
}

/** POST /textbook/action 动作分发 —— **HTTP adapter**（读流、限体、写响应）。
 *  判据全在下面那个 `dispatchAction` 里，这里只负责传输那一层。 */
async function handleAction(ctx, req, res) {
  let body
  try {
    body = await readBody(req)
  } catch (error) {
    sendJson(res, error?.code === BODY_TOO_LARGE ? 413 : 400, {
      ok: false,
      error: error?.code === BODY_TOO_LARGE ? '请求体超过 64MB 上限' : '请求体不是合法 JSON',
    })
    return
  }
  const idem = resolveIdempotencyKey(req, body)
  if (idem.error !== undefined) {
    sendJson(res, 400, { ok: false, code: IDEMPOTENCY_CODES.invalid, error: idem.error })
    return
  }
  const requestBody = idem.key === null ? body : withoutIdempotencyKey(body)
  let idemPending = null
  // 只在请求形状确认成立后才占用 key：空 body／未知动作等非法请求不写 pending 垃圾。
  const idemEligible = isPlainObject(requestBody)
    && typeof requestBody.action === 'string' && ACTION_FAMILY_OF.has(requestBody.action)
    && sessionOf(requestBody.session) !== null
  if (idem.key !== null && idemEligible) {
    const action = typeof requestBody?.action === 'string' ? requestBody.action : null
    const project = typeof requestBody?.project === 'string' ? requestBody.project : null
    const outcome = beginIdempotency({
      key: idem.key,
      route: '/textbook/action',
      action,
      project,
      body: requestBody,
    })
    if (outcome.kind === 'conflict') {
      sendJson(res, 409, { ok: false, code: outcome.code, error: outcome.message })
      return
    }
    if (outcome.kind === 'replay') {
      sendJson(res, outcome.record.status ?? 200, outcome.record.response ?? { ok: true }, {
        'X-Textbook-Idempotency-Replay': '1',
      })
      return
    }
    idemPending = { key: idem.key, requestHash: outcome.requestHash, action, project }
  }
  // ⚠️ I2 · 回包 ≠ 落盘：`dispatchAction` 不调 flushMeta，落盘边界就在下面这次 sendJson 里
  // （`test-material-gap-stance.mjs` 直接 import flushMeta 7 处，那条路径不经 HTTP）。
  // ⚠️ `reply === undefined`＝这个族没有这个动作的 case：照旧什么都不写
  // （今天 handler 掉出 switch、socket 挂着；改成回 400 是行为变化）。
  // ── 那一轮 D3=A：**工作台通道**发来的「会落结论件」的动作，先落一条
  // 人工动作事件，再把它的 eventId／at 交给动作族。⛔ 这条证据只由本 adapter 产（AI 的
  // `agent-tool` 不走这里），所以「谁拍的」第一次在账上分得开。
  // ⚠️ 证据落账失败**不许**拖垮动作本身（结论件仍会落，但如实降级成 machine）。
  let humanEvent = null
  const humanSession = sessionOf(requestBody?.session)
  if (req.headers?.['x-textbook-actor'] === 'human'
    && humanSession !== null
    && wantsHumanActionEvidence(requestBody)
    && typeof requestBody?.project === 'string'
    && PROJECT_ID_RE.test(requestBody.project)) {
    try { humanEvent = appendHumanActionEvent(requestBody.project, requestBody.action, humanSession) } catch { humanEvent = null }
  }
  const reply = await dispatchAction(ctx, requestBody, humanEvent)
  // 「实际有什么」那一份：**机器每次动作扫盘写回**登记。
  // ⚠️ 写在动作漏斗这一层而不是读通道：工作台 2 秒轮询一次 `/textbook/process`，
  // 放读通道等于每两秒写一次盘。⚠️ 只在有书且动作真落过盘时才扫；被拒的请求（400/409）
  // 不扫——盘上什么都没变，重扫一遍只是白写。
  if (reply !== undefined && reply.status < 400 && typeof requestBody?.project === 'string' && PROJECT_ID_RE.test(requestBody.project)) {
    try { refreshArtifactRegistry(requestBody.project) } catch { /* 登记是派生件，写不进去不许拖垮动作 */ }
  }
  if (idemPending !== null) {
    const ledgerProject = typeof requestBody?.project === 'string'
      ? requestBody.project
      : (typeof reply?.json?.project === 'string' ? reply.json.project : null)
    try {
      completeIdempotency({
        key: idemPending.key,
        route: '/textbook/action',
        action: idemPending.action,
        project: idemPending.project,
        requestHash: idemPending.requestHash,
        status: reply === undefined ? 500 : reply.status,
        response: reply === undefined ? { ok: false, code: 'IDEMPOTENCY_NO_REPLY', error: '动作没有返回应答' } : reply.json,
        ledgerSeq: lastLedgerSeqOf(ledgerProject),
      })
    } catch (error) {
      ctx.logger.warn(`textbook: 幂等记录写入失败：${String(error instanceof Error ? error.message : error)}`)
    }
  }
  if (reply !== undefined) {
    sendJson(res, reply.status, reply.json)
  }
}


/**
 * **动作层 interface**：打一个规范动作，拿一个应答。传输不在这个 interface 上——
 * 它不碰 `req`/`res`，只认「一次动作请求」与「一次应答」这一对形状。
 *
 * 与 `handleAction` 的关系：`handleAction` 是它上面的 **HTTP adapter**（读流、限 64MB、
 * 写状态码与 header、触发 `flushMeta` 落盘边界）；本函数是 seam 本身。
 *
 * ⚠️ **本函数不导出，ADR-0003 决策 4 原样保持**：「动作族 handler 不对测试单独导出——
 * 现有 mkReq/mkRes fakes 是唯一的第二 adapter」。第 4 步曾把它导成测试面
 * （`test-session-title.mjs` 不再造假件），code-review 双轴后**已撤回**（那一轮 · 裁决）：
 * 那条路要额外付一个定时器隐患 + 一个与票面不符的入口位置，换来的只有 0.4 秒。
 * ⇒ 测试要调动作层，**仍然自己造 mkReq/mkRes**。
 *
 * ⚠️ **返回 `{status, json}`，不写任何响应**——所以**盘面还没落盘**
 * （落盘边界在 `sendJson` 里，见 I2）。
 *
 * @param {object} ctx 宿主上下文（与 `apply(ctx)` 收的是同一个形状）。
 * @param {{action:string, session?:string, project?:string}} request 解析后的请求体本体。
 * @param {{eventId:string, at:string}|null} [humanEvent] 本 adapter 刚落下的人工动作事件
 *   （只有工作台通道会带，AI 通道恒为 null）。
 * @returns {Promise<{status:number, json:object}|undefined>}
 */
async function dispatchAction(ctx, request, humanEvent = null) {
  const body = request ?? {}
  const { action, project } = body
  const sessionId = sessionOf(body.session)
  if (sessionId === null) {
    return { status: 400, json: { ok: false, error: '缺少或非法的 session 参数' } }
  }
  if (typeof action !== 'string' || action === '') {
    return { status: 400, json: { ok: false, error: '缺少 action' } }
  }
  const family = ACTION_FAMILY_OF.get(action)
  if (family === undefined) {
    return { status: 400, json: { ok: false, error: `未知动作: ${action}` } }
  }
  // ── 派发边界的最小请求校验（见 {@link actionBoundaryReply} 的表格）──────────────
  // ⚠️ **必须排在 `try` 之前、且排在书夹根闸之前**：它拒的是「请求结构不合法」，不是兜异常。
  // 挪进 try＝这一层自己也会被兜成 500，那正是本票要消掉的那一类回包。
  const contractAction = getContractAction(action)
  const boundary = actionBoundaryReply(contractAction, project)
  if (boundary !== null) return boundary
  // ── 书夹根闸（ADR-0056 决策 7 · 那一轮）──────────────────────────
  // 需要书的动作**在进族实现之前**先问「这本书现在可不可用」：坏根／新契约根链接／无签名／
  // 重复 canonical 都必须在读写与删除之前被拒。⚠️ 每次动作重查（不缓存根类型与 canonical 根）。
  // ⚠️ **只拦目录里 `projectScope === 'session-book'` 的动作**：工作台的 `postAction` 连
  // `settings` 这种全局动作也会把当前 `projectId` 一起发上来（既有形状），拿它去查根会把
  // 一条不该需要书的动作误拒——scope 的唯一声明面是动作目录，⛔ 不在这里另写一份名单。
  const needsBook = contractAction?.projectScope === 'session-book'
  // ⚠️ 形状那一半照旧留着（`typeof project === 'string' && PROJECT_ID_RE.test(project)`）：上面那道边界
  // 已经保证了它，所以这一行今天恒真——**它留着是有意的**，它是「边界那一跳被谁删了」时唯一还站着的
  // 一道守卫：删了边界、这里也松成「有 needsBook 就查根」，那批请求会从 500 变成一个看起来合理但
  // 说不清「缺 project」的 409（判据仍会红，可红在别处）。⛔ 别顺手把它简化掉。
  if (needsBook && typeof project === 'string' && project !== '' && PROJECT_ID_RE.test(project)) {
    // 归属必须排在根闸与自动对账之前：外会话不触发 reconcileReadyChapters 的写盘，
    // 也拿不到 409 里的书号／根原因；本会话自己的坏书才轮到后面的 409。
    const denied = bookOwnershipReply(project, sessionId)
    if (denied !== null) return denied
    const unusable = unusableBookReply(project)
    if (unusable !== null) return unusable
    // ── 那一轮 · **分片落齐后由机器自己拼章**（真机基线：主笔手动调 24 次）────────
    // 「机器每碰这本书一次，先把分片已落齐的章对账一遍」——口径、幂等与两条窄处住
    // `chapter-auto-assemble.js` 的文件头。触发面取**所有要书的动作**而不是一张动作名清单：
    // 动作身份只许从 `contract-actions.js` 来（`test-contract-action-catalog.mjs` 的静态闸），
    // 而这里要的只是「有人动了这本书」这一个事实。代价是每次多一轮只读扫盘（大纲章数 × 一次
    // readdir），换掉的是「哪几个动作算推流水线」这份会腐烂的判断。
    // ⛔ **唯一排除 `chapter-assemble` 自己**：显式那一步的 `wrote` 语义是既有判据的对象
    // （`test-collab-backend.mjs` 断「真写了 ⇒ wrote:true」），先对账一遍会把 `wrote` 变成 false。
    // 多写者保护不受影响：自动对账只在「正文比最新分片还旧」时重拼，别人的手写稿留着不动。
    //
    // ⚠️ **不修项（那一轮复核，P1-6 的替代口径）**：这一跳对**只读动作**也会扫盘，
    // 理论上「只读的动作」也可能写盘（分片比正文新时重拼）。没有按动作名收窄，理由是可观测的：
    //   · 章审计走宿主 `workflow`（不经本漏斗），主笔派审计前必发生的工作台动作只有
    //     `stage-brief`／`progress` 这两个；把它们排除掉，「改稿后审计读到旧稿」就没有机器兜底；
    //   · 对账是**幂等内务**：正文已是最新拼装件时一个字节都不写（`chapter-auto-assemble.js` 的
    //     `keep` 分支），所以「只读动作写盘」只在真的有人改过分片时发生——那一刻写盘正是要的结果。
    // 收窄要等宿主给「审计派单」一个可挂的机器事件；在那之前收窄＝放掉唯一可靠的兜底点。
    if (action !== 'chapter-assemble') {
      try { reconcileReadyChapters(project) } catch { /* 对账是内务，坏了不许拖垮动作 */ }
    }
  }
  try {
    const reply = await runAction(family, { ctx, action, sessionId, project, body, humanEvent })
    // 与 handleAction 同一句：没有这个 case 就照旧什么都不写（这里返回 undefined）。
    return reply
  } catch (error) {
    // 归属失败（动作族实现里的 `assertSessionOwned`，通常只在竞态里才走到）与 GET 路由同一份回包：
    // 别会话 403、身份件缺失 404——⛔ 不再落成 500。
    const denied = ownershipErrorReply(error)
    if (denied !== null) return denied
    // 交办拼装的可预期失败（预算超限／核心形状坏）：统一在边界回结构化 4xx（422），
    // 账本落一条带结构字段的 `textbook/error`——⛔ 不改书状态（status 保持原样、不加停点），
    // 所有站与动作共用这一份回包形状。
    if (error instanceof BriefAssemblyError) {
      ctx.logger.warn(`textbook: action ${action} brief assembly rejected (${error.code}): ${String(error.message)}`)
      const fields = {
        code: error.code,
        stage: error.stage,
        segment: error.segment,
        actual: error.actual,
        limit: error.limit,
        over: error.over,
        suggestions: Array.isArray(error.suggestions) ? error.suggestions : [],
        segments: error.segments ?? {},
        ...(Number.isSafeInteger(error.droppedPointers) && error.droppedPointers > 0
          ? { droppedPointers: error.droppedPointers }
          : {}),
      }
      try {
        if (typeof project === 'string' && PROJECT_ID_RE.test(project)) {
          appendEvent(project, 'textbook/error', {
            task: typeof error.task === 'string' && error.task !== '' ? error.task : '交办拼装',
            message: error.message,
            action,
            ...fields,
          })
        }
      } catch { /* 账本落账失败不许遮住这次结构化拒收 */ }
      return {
        status: 422,
        json: { ok: false, code: fields.code, error: error.message, ...fields },
      }
    }
    ctx.logger.warn(`textbook: action ${action} failed: ${String(error)}`)
    return { status: 500, json: { ok: false, error: String(error instanceof Error ? error.message : error) } }
  }
}


function handleEvents(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  const project = url.searchParams.get('project')
  if (project === null || !PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  const afterRaw = url.searchParams.get('after')
  const after = afterRaw === null || afterRaw === '' ? undefined : Number(afterRaw)
  if (after !== undefined && (!Number.isSafeInteger(after) || after < 0)) {
    sendJson(res, 400, { ok: false, error: '非法的 after 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  if (rejectUnusableBook(res, project)) return
  try {
    const meta = assertSessionOwned(project, sessionId)
    // 那一轮 · ①：AI 改写作规范这件事**机器替它记账**。检测点选在这里的理由与代价写在
    // `engine.noteStyleSpecChange` 的注释里（稳态只读不写；终检交工那一次还会补检）。
    // ⚠️ 必须排在 `readEvents` **之前**：这一笔落进账本后，本轮响应要能把它带回去，
    // 否则用户得再等一个轮询周期才看见（实测轮询间隔 2 秒——不差，但顺序摆在这里更符合因果）。
    try { noteStyleSpecChange(project) } catch { /* 记账失败不许拖垮这一轮读取 */ }
    const events = readEvents(project, after)
    // 定稿区展示用的实测值是**响应派生**，不落 project.json：服务端当场读盘上当前范例章，
    // 用 domain-rules 的唯一汉字计数口径算好后随 meta 视图下发，浏览器不另读正文。
    const goldMeasuredChapter = goldN(meta)
    let goldMeasuredHanzi = null
    try {
      // 章正文按**签名**落（新契约 `书稿/第NN章.md`，老书 `工作区/chapter-NN.md`）。
      const goldPath = chapterPath(project, goldMeasuredChapter)
      if (existsSync(goldPath)) goldMeasuredHanzi = countHanzi(readFileSync(goldPath, 'utf8'))
    } catch { /* 还没产出正文时留 null，不编数字 */ }
    // 预选面那一轮：预选那一格的投影（⛔ 不下发 `offReason` 那种机器账；只给三组值＋引用）。
    const afkPreset = afkPresetOf(meta)
    // 知识地图原文与探查摘要出自**同一次**读（口径见下面那一段）。
    const mergedMap = readMergedMap(project)
    // 选材件（`工作区/选材.json`）的投影：只有校验通过（成员在当前知识点图上、选中簇＝最高分、
    // ≤20 等）才下发；坏件不下发，界面不会拿坏件做图层（交付期另由 02 的闸门拦）。
    const selectionRecord = (() => {
      const read = readSelectionRecord(project)
      if (read.present !== true || read.problems.length > 0) return null
      const points = mergedMap.map !== null && Array.isArray(mergedMap.map.knowledgePoints)
        ? mergedMap.map.knowledgePoints
        : []
      return selectionRecordProblems(read.record, { knowledgePoints: points }).length === 0
        ? read.record
        : null
    })()
    const metaView = {
      ...meta,
      goldMeasuredChapter,
      goldMeasuredHanzi,
      canEditTargetWords: canEditTargetWords(meta),
      // 交付四数（几章通过／几条未处置／哪些章 blocked／哪些交付物在盘上）由**唯一函数**现算，
      // 随书级账本一起下发：交付卡只读这一格，`workbench_status` 读的也是同一格来的一手事实。
      // ⚠️ 住 `metaView` 而**不是** payload 顶层：顶层加键会让几十份画廊夹具一次性漂（`canEditTargetWords`
      // 是同一条路的既有先例）；这里不新增键名到卡袋（卡读 `meta.delivery`）。
      delivery: deliveryReadings(project),
      // 检查期读数（`checking-liveness/01`）：只在 `meta.checkingState` 存在时下发；派生读数住
      // `metaView`（⛔ 不是 payload 顶层键——顶层加键会漂掉几十份画廊夹具）。
      ...(meta.checkingState === undefined || meta.checkingState === null
        ? {}
        : { checking: checkingReadings(project, meta) }),
      // 站 8／9 由**账本折出**（照关卡 `foldGate` 那一档
      // 先例）：⛔ **不加新的 `awaiting-*` 值**——`awaiting-gold` 照旧一个值覆盖两站，
      // 「这一稿行不行拍过没有／体量拍过没有」只由 `工作区/决策/08.json`／`09.json` 在不在 ＋
      // 它的 `approved` 说话（唯一写点＝`decision-record.recordStationDecision`）。
      // ⚠️ 形状**落在 `metaView` 里**（不是 payload 顶层）是**有意的**：payload 顶层多一个键会
      // 改动 `workbench-projection` 的 core 形状，而画廊形状闸逐份夹具比那一份键集——
      // 加顶层键＝几十份夹具一次性漂（而夹具只许在主树上由人重录）。`metaView` 里
      // `canEditTargetWords` 正是同一条路的既有先例（同样是派生事实）。
      // 站 5 卡上的样式样例预览。它是**派生读数**（不落 meta），与
      // `stationDecisions`／`boardLabels` 同一条路；卡上只读它，⛔ 不自己数长度、⛔ 不露 `cyt-*`。
      styleSample: meta.pendingStage === 'gate' && String(meta.pendingGate ?? '') === '2' ? styleSampleView(project, meta) : null,
      stationDecisions: stationDecisionsOf(project),
      // 逐章覆盖那两行要的两格（`D1` 决定 3 ＋ spec §3.2 E1）。
      // ⚠️ 它们住 `metaView`（`meta` 内部），⛔ **不是 `meta.core` 顶层键**：形状闸只比 `core` 顶层键集，
      // 加顶层键＝几十份画廊夹具一次性漂（`canEditTargetWords` 是同一条路的既有先例）。
      // `formChosen` 是**布尔**（没选体式的书是 `false`，⛔ 不是 `undefined`）；
      // `boardLabels` 只带这本书实际用到的 id，查不到的 id 不进这一格（屏上回落原编号）。
      formChosen: formChosenOf(project),
      // 预选面那一轮：站 1 预选面要的**体式目录**（id／H1 显示名／一句意思／supports）。
      // 它是派生投影（不落 meta），与 `boardLabels` 同一条路；⛔ 界面不自己拼支持矩阵。
      formsCatalog: formsCatalogOf(),
      // 预选那一格：没勾过 AFK／没预选的书**不长这个键**（⛔ 不填 null 占位）。
      ...(afkPreset === null ? {} : { afkPreset }),
      boardLabels: boardLabelsOf(project, meta.outline?.chapters ?? []),
      // 那一轮（`spec.md` D16）：站 7 的只读摘要与站 10 的每章块清单
      // 读这一格。它是**派生投影**（不落 meta），与 `styleSample` 同一条路；
      // 没有组合／组合坏掉 ⇒ `null`，两张卡据此整块不渲染（老书那屏跟今天一样）。
      composition: compositionViewOf(project, routeOf(meta)),
      // 选材结果态选材件的投影（ADR-0070 决策 2／8）：住 `metaView` 内部，与 `delivery`／
      // `afkPreset` 同一条路；没有／校验不过 ⇒ 不长这个键。
      ...(selectionRecord === null ? {} : { selectionRecord }),
      // `...meta` 会把整格（含 `offReason`）带出去 ⇒ 这里**覆盖成投影形状**。
      // 没开过 AFK 的书没有这一格（`afkViewOf` 回 `null`，但键仍会出现）——为了不给画廊夹具
      // 多长一个键，只在盘上真有这一格时才写。
      ...(afkViewOf(meta) === null ? {} : { afk: afkViewOf(meta) }),
    }
    // 章节状态：每章写好/自查好的徽章（UI 与 AI 都用）。
    // 那一轮（界面数字同源）：`done` 直接问**闸门那一份判据**（engine 的 chapterDone：两份产物在
    // ＋ 机器记下的交工通过 ＋ 没有未处置的抽查意见）——界面的「已完成 X/Y 章」与过目闸门从此同源，
    // 两个数字不打架。**不许在这里写第二份判据**（写第二份就是本程要消灭的「两个数字打架」）。
    const chapters = meta.outline?.chapters ?? []
    const chapterStatus = chapters.map((chapter, index) => {
      const n = index + 1
      const { chapterPath, auditPath } = chapterArtifacts(project, n)
      const written = existsSync(chapterPath)
      // 章节面板要显示「兜底/实际」。
      // 读数由 `engine.chapterWordReading` 单点给出（与交工闸门、交付清单同一份实现）：
      // 兜底没填过 ⇒ `null`（不凭空造 6000），正文不在 ⇒ `actualHanzi: null`（不写 0）。
      // 超了不判、不涂红——预算的语义是「至少要有这么多」，不是上限。
      const wordReading = chapterWordReading(project, n, meta)
      return {
        n, title: chapter.title ?? `第${n}章`,
        source: chapter.source ?? '', targetWords: chapter.targetWords ?? null,
        wordsFloor: wordReading.wordsFloor, actualHanzi: wordReading.actualHanzi,
        // written/audited 保留为「产物在不在」的原义（界面用它区分「执笔中 / 写好了审计中 / AI 复核中」）；
        // done 才是闸门口径的「这一章算完成了」（客户端改用 done 后，两个数字必然一致）。
        written, audited: existsSync(auditPath),
        done: chapterDone(project, n),
      }
    })
    // 探查摘要（探查确认卡用）：材料份数/知识点数/建议章数。
    let exploreSummary = null
    // 知识地图原文：机器产物，但人读形态是**卡片内联**折叠清单（ADR-0010 决策 2 / 那一轮），
    // 故随事件一起下发，不再让前端走 /textbook/file——那条路由按「给人读的产物」收窄后
    // 拒绝机器产物。文件不在/读不到时为 null（前端回退成一句可读说明）。
    //
    // ⚠️ 原文与那三格读数出自**同一次**读，读侧只问
    // `readMergedMap`（当时的窄出口）——⛔ 这里不再自己 `readFileSync ＋ JSON.parse`
    // （这一处是候选卡片 `files` 清单漏掉的第六份手搓读盘）。口径随窄出口：
    // **严格 JSON 对象，否则算没有**。
    // ⚠️ **行为修正**（不是重构）：盘上是 `[]`／`42` 时窄出口答 `map === null` ⇒
    // `exploreSummary` 也是 `null`，界面走「读不到」那一支；今天 `JSON.parse` 会成功、
    // `Array.isArray(km.knowledgePoints)` 是 false ⇒ 界面看到一张「0 个知识点」的假图。
    let knowledgeMap = null
    // 原文那一格**逐字**照抄盘上（⛔ 不顺手 `JSON.stringify` 重排一遍）；件不在 ⇒ `null`。
    knowledgeMap = mergedMap.text
    if (mergedMap.map !== null) {
      const km = mergedMap.map
      const converted = (meta.sources ?? []).filter((source) => convertedState(source) === 'ok').length
      exploreSummary = {
        sources: converted,
        knowledgePoints: Array.isArray(km.knowledgePoints) ? km.knowledgePoints.length : 0,
        chapterSuggestion: Array.isArray(km.chapterSuggestion) ? km.chapterSuggestion.length : 0,
        teachingFocus: Array.isArray(km.teachingFocus) ? km.teachingFocus.slice(0, 5) : [],
      }
    }
    // 章节安排原文（`工作区/outline.md`）：**内容是机器 JSON**，判 `'inline'` 不开右栏，
    // 人读形态是阶段页第 3 阶段那张就地折叠清单
    // （`machine-product-folds.foldOutline`）。同知识地图：随事件一起下发，文件读不到时为 null。
    let outlineText = null
    try {
      outlineText = readFileSync(workFile(project, 'outline.md'), 'utf8')
    } catch { outlineText = null }
    // 那份**人的裁决产物**（`工作区/knowledge-map-exclusions.json`，那一轮）的原文：
    // 「图上划掉的那些卡」的唯一归属处。⚠️ 它不经 `/textbook/file`——那条路由只放行
    // `productOpenMode === 'preview'` 的产物，而这份件**不在任何产物族里**（它是一件人的裁决记录，
    // 见 `domain-rules.SWEEP_EXCLUDED` 那一条）⇒ 与 knowledgeMap／outline 同一条路：随 payload 下发，
    // 界面（两张确认卡）据此把「留下的集合」算出来。文件不在／读不到时为 null（＝这本书上还没有裁决）。
    let knowledgeMapExclusions = null
    try {
      knowledgeMapExclusions = readFileSync(workFile(project, KNOWLEDGE_MAP_EXCLUSIONS_FILE_NAME), 'utf8')
    } catch { knowledgeMapExclusions = null }
    // 书夹里那份**回卷原件**（`工作区/读者情况回卷.md`）的原文，
    // 与上面那一份同一条路下发（不经 `/textbook/file`——那条路由只放行 `productOpenMode === 'preview'`，
    // 而这份件按人的输入原样躺着，判 `machine`）。它是站 2 那一栏「缺口」的**唯一新输入**：
    // 缺口读数从它 ＋ 合并件的 `readerSlices` ＋ 剔除记录**现算**（⛔ 不落第二份、⛔ 不落 `meta` 键）。
    // 文件不在／读不到时为 `null` ＝「这本书还没有回卷」——那时那一栏整块不渲染（没有可报的缺口）。
    let readerQuestionnaireReturn = null
    try {
      readerQuestionnaireReturn = readFileSync(workFile(project, READER_QUESTIONNAIRE_RETURNED_FILE_NAME), 'utf8')
    } catch { readerQuestionnaireReturn = null }
    // 当前范例章的**检查记录原文**（`工作区/audit-NN.md`）：同样是「机器产物但有人读」——
    // 内容是**严格 JSON**，`productOpenMode` 判 `'machine'`（ADR-0010 决策 2），所以
    // `/textbook/file` 对它是**明确 403**（那条路由只放行 `'preview'`）。
    // ⚠️ **病**（2026-02-11 真机《抑郁患者自救》）：谈判桌那张卡
    // 就是拿 `/textbook/file` 去读它的，于是**每一次请求都必然 403** ⇒ 卡永远停在「展示期」、
    // 「定稿」「重写」两颗键永远灰、**刷新无效**（那不是缓存问题，是每次都失败），
    // 书卡在第三阶段出不去。从别的入口（AI 工具 `gold-approve`）定稿却能成——两侧口径不一致。
    // ⇒ 与上面两份走**同一条既有路**：随 payload 下发，前端不再经那条路由读它
    // （人读形态由谈判桌的检查徽章 ＋ 那句 fact line 承担）。
    // 读不到（还没落盘／读失败）时为 `null`——正好落进前端三态里的「没有／读不到」那一格。
    // ⚠️ 文件名形状与 `:901`／`:928` 那两处逐字同款（`audit` 族同一个补两位序号契约）。
    let goldAudit = null
    try {
      goldAudit = readFileSync(workFile(project, auditName(goldMeasuredChapter)), 'utf8')
    } catch { goldAudit = null }
    // 金标准稿版本（谈判桌页签数据）：_旧版产物 里按时间戳升序的旧稿；当前稿号 = 旧稿数 + 1。
    // ⚠️ 这一段（连同下面那个正则的两条陷阱）收进
    // `engine.goldDraftVersionOf`——站 8 的结论件要写同一个「第几稿」，⛔ 不许有第二份实现。
    const goldDrafts = goldDraftsOf(project, meta)
    const goldDraftVersion = goldDraftVersionOf(project, meta)
    sendJson(res, 200, {
      ok: true, project, after, events, meta: metaView,
      dir: projectDir(project),
      gate: foldGate(project),
      snapshots: listSnapshots(project),
      // 成品是动态名，按签名给（老书 `工作区/book.md`、新书 `书稿/<书名>.md`）。
      work: existsSync(bookPath(project)) ? productRel(project) : null,
      pendingStage: meta.pendingStage ?? null,
      pendingGate: meta.pendingGate ?? null,
      pendingReviews: Array.isArray(meta.pendingReviews) ? meta.pendingReviews : [],
      pendingInterventions: (meta.pendingInterventions ?? []).filter((i) => i.status === 'pending'),
      finalReport: meta.finalReport ?? null,
      chapterStatus,
      goldDrafts,
      goldDraftVersion: goldDrafts.length + 1,
      exploreSummary,
      knowledgeMap,
      knowledgeMapExclusions,
      readerQuestionnaireReturn,
      outline: outlineText,
      goldAudit,
    })
  } catch (error) {
    const denied = ownershipErrorReply(error)
    sendJson(res, denied?.status ?? 500, denied?.json ?? { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


/**
 * 站 1–11 的**账本折出**（`工作区/决策/NN.json` 在不在 ＋ 它的 `approved` ＋ 谁拍的）。
 *
 * 原先只折站 8／9（当时的射程）；那一轮把它扩到
 * **全 11 站**：AFK 的代拍要在前端说得清「这一站是代拍的」以及「是硬闸过还是记未验」——
 * 那两件事都由这里下发（前端⛔ 不自己读 `工作区/决策/*.json`）。
 *
 * ⛔ 没有那份件就**不长这个键**（不是填 `null`：`in` 一测就知道「没拍过」）。
 * 界面上「没这个键」一律读成「没拍过板」，所以漏一站的表现是**那一站永远不会被认为拍过**，
 * 不会误判成拍过（宁可拦着，也不放行）。
 *
 * ⚠️ **`skipReason` 的两种 AFK 取值在这一层不分档**（`afk` ＝硬闸过了、`afk-no-judge` ＝记未验）：
 * 人读的措辞（`stationProvenanceText`）仍按老口径说「机器自动跳过」，**分档与措辞归那一轮**
 * （那一票要在每站卡上加一行，并让两个取值在屏上讲得不一样）。这里只把**事实**（两个字段）
 * 原样给出去。
 */
function stationDecisionsOf(projectId) {
  const out = {}
  for (const station of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]) {
    // 那一轮 D2=A：展示口径**先 apply 纠偏**（原文件字节不动）。
    const record = readEffectiveStationDecision(projectId, station)
    if (record === null) continue
    out[station] = {
      approved: decisionApproved(record),
      version: Number.isFinite(record.version) ? Number(record.version) : 1,
      decidedAt: typeof record.decidedAt === 'string' ? record.decidedAt : '',
      // 那一轮 D1=A：界面逐站显示「谁拍的」（人／机／纠偏）。
      decidedBy: record.decidedBy === 'human' ? 'human' : 'machine',
      autoSkipped: record.autoSkipped === true,
      skipReason: typeof record.skipReason === 'string' ? record.skipReason : '',
      // 预选面那一轮：预选落实的那一站带 `preset:{eventId, at, values}`——站卡那行
      // 「🤖 这一步按你预选的落实：体裁＝… · 路线＝…」只读这一格（⛔ 界面不读 `工作区/决策/*.json`）。
      ...(record.preset === undefined || record.preset === null ? {} : { preset: record.preset }),
      provenanceCorrected: record.provenanceCorrected === true,
      provenanceText: stationProvenanceText(record),
    }
  }
  return out
}

/**
 * 一条结论件的**人读出处**：界面只拿这一个字符串，⛔ 不自己
 * 从 `decidedBy`／`autoSkipped` 再拼第二套说法（那会让「纠偏」的展示口径与服务端分家）。
 *
 * ⚠️ 只服务站 8／9（`stationDecisionsOf` 今天折的这两站）；站 2／3／4 没有回放面板，
 * 它们的出处仍只在 `工作区/决策/NN.json` 与纠偏文件里可查。
 */
function stationProvenanceText(record) {
  if (record?.provenanceCorrected === true) {
    const reason = record.provenanceFix?.reason
    // 纠偏的目标值可能是 human 也可能是 machine（`corrected` 是显式给的），⛔ 不把两种都写成
    // 「机器自动跳过」——那句只在 corrected==='machine' 时成立。
    const corrected = record.decidedBy === 'human' ? '人拍' : '机器自动跳过'
    return `本站被纠偏：${corrected}${typeof reason === 'string' && reason !== '' ? `（${reason}）` : ''}`
  }
  if (record?.decidedBy === 'human') {
    return typeof record.eventId === 'string' && record.eventId !== ''
      ? `本站由人拍板（事件 ${record.eventId}）`
      : '本站由人拍板'
  }
  if (record?.autoSkipped === true) {
    // ──：**两个 AFK 取值在屏上必须说得不一样**（spec 决定 3 的全部诚实所在）──
    // `afk` ＝ 机器硬闸过了才往下走；`afk-no-judge` ＝ 这一站没有硬闸、**没人实质判过**。
    // ⛔ 复用同一句「机器自动跳过」会把「硬闸过了」说成「跳过」——事实相反（当时的 Answer 点名过）。
    if (record.skipReason === 'afk') return '本站由自动跑代拍（机器硬闸过了）'
    if (record.skipReason === 'afk-no-judge') return '本站由自动跑代拍，但没人实质判过（记成「未验」）'
    // 预选面那一轮的第三档：值来自站 1 的预选，不是机器临场代拍。
    if (record.skipReason === 'afk-preset') return '本站按你在上传前预选的落实（不是机器临场代拍）'
    return typeof record.skipReason === 'string' && record.skipReason !== ''
      ? `本站由机器自动跳过（${record.skipReason}）`
      : '本站由机器自动跳过'
  }
  return '本站由机器记录'
}

/**
 * 这本书**选没选体式**（`meta.formChosen`；`D1` 决定 3 ＋ spec §3.2 E1 的邻座）。
 *
 * 界面**结构上读不到** `values.form`（`stationDecisions` 只带「拍没拍、谁拍的」五格），所以只能
 * 服务端递这一格。判据来源与 `engine.decisionForm()`／`collab-signals.selectedFormSlug()` **同一份三处**：
 * ① 只取**已拍板**的那一份（`decisionApproved`——驳回也留结论件，所以「有值」不等于「拍板了」）；
 * ② 不是非空字符串就**当没选**；③ 索引页（`FORM_INDEX_SLUG` 那一格）**不是体式**：
 * 判据就用 `isFormAssetSlug()`，⛔ 不手写 `README`。
 *
 * ⚠️ **为什么不把 `selectedFormSlug` 抬成共用**：本票的 `scope` 只有这三份文件，而那个函数住在
 * `workflow/actions/collab-signals.js`（那一轮落的行，本票⛔ 不动）；`engine.decisionForm()` 也
 * **⛔ 不许上导出面**（会碰 `test-gate-write-points.mjs` 的扫描面）。⇒ 就地按同一份判据再判一次，
 * 并在 `## Answer` 里如实记这条差异。
 *
 * ⚠️ 返回值是**布尔**（⛔ 不是 `undefined`）：界面要能区分「没选体式」与「这一格没给我」，
 * 后者会让那几轮各写一份兜底。
 *
 * @param {string} projectId 书夹 id
 * @returns {boolean}
 */
function formChosenOf(projectId) {
  if (!decisionApproved(readStationDecision(projectId, '05'))) return false
  const values = readDecisionValues(projectId, '05')
  if (values === null) return false
  const raw = values[FORM_VALUES_CELL]
  if (typeof raw !== 'string') return false
  return isFormAssetSlug(raw.trim())
}


/**
 * **体式目录**（预选面那一轮）：把 `resources/references/forms/*.md` 折成
 * `{id, label, lead, supports:{route, selection}}` 给界面。
 *
 * 两半都在别处：读盘只有 `afk.js` 的 `readFormAssetTexts()`（唯一读点），纯投影只有
 * `form-asset.js` 的 `formCatalogOf()`（零 I/O 叶子）。本文件只把两份接起来，
 * ⛔ 不在这里另写一份目录或支持矩阵。
 *
 * ⚠️ 每次 `/textbook/events` 轮询算一次：`readResource` 自带 mtime+size 缓存，目录今天三份小文件
 * ——不值得为它造第二份缓存（`ADR-0051` 决策 7 末段：⛔ 不造 `forms.json`）。
 *
 * @returns {{id: string, label: string, lead: string, supports: {route: string[], selection: string[]}}[]}
 */
function formsCatalogOf() {
  return formCatalogOf(readFormAssetTexts())
}

/**
 * 本书**实际用到的板块编号**（`outline.chapters[].boards` 的并集，保持首次出现序）。
 *
 * @param {unknown[]} chapters `meta.outline.chapters`
 * @returns {string[]}
 */
function chapterBoardIds(chapters) {
  const ids = []
  for (const chapter of Array.isArray(chapters) ? chapters : []) {
    for (const id of Array.isArray(chapter?.boards) ? chapter.boards : []) {
      if (typeof id !== 'string' || id.trim() === '') continue
      const trimmed = id.trim()
      if (!ids.includes(trimmed)) ids.push(trimmed)
    }
  }
  return ids
}


/**
 * 内置身份表的 **id → 中文名**（`resources/references/patterns/boards.json`）。
 *
 * ⚠️ 这是 `meta.boardLabels` 的**读盘那一跳**，不是第二个「翻译点」：它不做并集、不收集
 * `missing`、不决定回退（查不到的 id 由纯函数回落成原编号上屏）。名字来源与
 * `engine.qualityContractLayers` 的翻译点是**同一份文件**（`BOARD_IDENTITY_REL`，读口同一个
 * `readResource` 分档答案），⛔ 不在本文件手拼路径。
 *
 * 读不出／不是数组 ⇒ 空表（＝这一档没有名字可用，屏上回落原编号——宁可露出机器词，也不猜错）。
 *
 * @returns {Map<string, string>}
 */
function boardIdentityLabelMap() {
  const map = new Map()
  const read = readResource(BOARD_IDENTITY_REL)
  if (!read.ok) return map
  let parsed
  try { parsed = JSON.parse(read.text) } catch { return map }
  for (const row of Array.isArray(parsed) ? parsed : []) {
    const id = typeof row?.id === 'string' ? row.id.trim() : ''
    const label = typeof row?.label === 'string' ? row.label.trim() : ''
    if (id !== '' && label !== '') map.set(id, label)
  }
  return map
}


/**
 * `meta.boardLabels`：**只带这本书实际用到的 id**（spec §3.2 E1）。
 *
 * 形状 `{ "<id>": "<中文名>" }`；**查不到的 id 不进这一格**（由纯函数 `labelOf` 回落成原编号上屏——
 * 与 `checkHuman` 的兜底同一条纪律：宁可露出机器词，也不猜错）。中文名由**服务端**算好递下来是因为
 * `src/ui/**` 结构上读不到 `boards.json`，也不许读（那会是第二个读点）。
 *
 * 两条名字来源与 `engine.qualityContractLayers` 的翻译点**同一份**：
 * ① 书内自造卡 `book/<slug>` ⇒ 本书那张卡的 H1——直接吃 `engine.bookPatternLabels()`（与翻译点同一个
 *     函数：只认 H1、读不到目录就空表，⛔ 不建目录、⛔ 不回落文件名）；② 内置 id ⇒ 身份表
 *     （{@link boardIdentityLabelMap}）。优先级照 `translateBoardIds`：**书内那一族先查**。
 *
 * ⚠️ 这本书一个 `chapters[].boards` 都没有（绝大多数老书与演示书）⇒ **一次盘都不读**，直接 `{}`：
 * 这一格挂在 2 秒一次的 `/textbook/events` 轮询上，不该为没人用的名字多扫一次目录。
 *
 * @param {string} projectId 书夹 id
 * @param {unknown[]} chapters `meta.outline.chapters`
 * @returns {Record<string, string>}
 */
/**
 * 站 7／10 的只读摘要（`spec.md` D16）。
 *
 * 读点全用那一轮已经落好的那两处：`readChapterFormComposition`（07 优先、回落 05）＋
 * `chapterFormPool`（内置卡正文＋本书自造卡）。本函数只做两件事：
 * ① 没有组合（老书／还没交 outline）⇒ `null`，**连卡池都不读**；
 * ② 有组合 ⇒ 交给纯投影 `compositionSummaryView` 翻成人话，坏形状由它退成 `null`。
 *
 * ⚠️ 它是 `metaView` 的**派生读数**，与 `styleSample`／`boardLabels` 同一条路；⛔ 不落 meta、
 * 不新开 HTTP 接口，界面只读。
 */
function compositionViewOf(projectId, route) {
  const reading = readChapterFormComposition(projectId)
  const values = reading?.values ?? null
  // 老书（只有 05 的 `boards`）没有 `perChapter`，摘要无章可列 ⇒ 与「没有组合」同形。
  if (!isPlainObject(values) || !isPlainObject(values.perChapter)) return null
  return compositionSummaryView(values, chapterFormPool(projectId), { route })
}

function boardLabelsOf(projectId, chapters) {
  const ids = chapterBoardIds(chapters)
  if (ids.length === 0) return {}
  // ⚠️ 收口 review A2：这一格**只读**。`bookPatternLabels` 是 `readdirSync` ＋ `try/catch` 的读法
  // （`listCustomPatterns` 会 `mkdirSync`，那是写侧的事）；它还只认 H1（review A3：没有 H1 的卡
  // 在这里**查不到**，于是与交付期翻译点给出同一个答案，而不会「屏上有名字、交付期 fail」）。
  const bookLabels = bookPatternLabels(projectId)
  const labels = {}
  let identity = null
  for (const id of ids) {
    const fromBook = bookLabels.get(id)
    if (fromBook !== undefined) { labels[id] = fromBook; continue }
    if (identity === null) identity = boardIdentityLabelMap()
    const fromIdentity = identity.get(id)
    if (fromIdentity !== undefined) labels[id] = fromIdentity
  }
  return labels
}


/**
 * 盘上产物事实：与 artifacts 并行下发，stat 失败只省掉这一份事实。
 * kind 统一复用 domain-rules.artifactKind 的共享领域规则映射。
 */
function buildArtifactFacts(projectId, artifacts, lastChapterNo) {
  const root = projectDir(projectId)
  // 章正文／检查记录的**规范相对路径**只从 `domain-rules.chapterRel`／`auditRel` 取
  // ——⛔ 这里不许再手写正则或模板拼第二批路径。病：原先用
  // `/^工作区\/chapter-(\d{2})\.md$/` 那两条**写死老契约落点**的正则配对，而新契约书的正文在
  // `书稿/第NN章.md` ⇒ 一枚 `freshness` 都配不出来，`view-rules.chapterAuditIsStale` 在新书上恒
  // false（真书 `book-mxle087e`：35 条事实里带 freshness 的 0 条，闸门却判 10 章过期）。
  const contractValue = contract(projectId) ?? 'legacy'
  const chapterNoOfRel = new Map()
  const auditNoOfRel = new Map()
  const total = Number.isSafeInteger(lastChapterNo) && lastChapterNo > 0 ? lastChapterNo : 0
  for (let n = 1; n <= total; n += 1) {
    chapterNoOfRel.set(chapterRel(n, contractValue), n)
    auditNoOfRel.set(auditRel(n), n)
  }
  const facts = []
  const chapterFactOf = new Map()
  const auditFactOf = new Map()
  for (const rel of artifacts) {
    if (typeof rel !== 'string' || rel === '') continue
    try {
      const stat = statSync(join(root, rel))
      if (!stat.isFile()) continue
      // 反斜杠归一只有一个出处（`domain-rules.posixSlashes`，判据 `test-book-shape.mjs` §6j）。
      const path = posixSlashes(rel)
      const fact = {
        path: rel,
        kind: artifactKind(path),
        modifiedAt: stat.mtimeMs,
      }
      facts.push(fact)
      const chapterNo = chapterNoOfRel.get(path)
      if (chapterNo !== undefined) chapterFactOf.set(chapterNo, fact)
      const auditNo = auditNoOfRel.get(path)
      if (auditNo !== undefined) auditFactOf.set(auditNo, fact)
    } catch { /* 读不到 stat 就省略这份事实，不让过程图谱整体失败 */ }
  }
  // 新鲜度是服务端事实；浏览器不再拿自己的时间或另一份数据重算。
  // ⚠️ 判「这份检查记录审的是不是当前这份正文」**只有一份实现**：`engine.chapterAuditReading`
  // （指纹优先、mtime 兜底，与闸门 `chapterGateMiss` 同一个读数）。这里⛔ 不再自己比一次 mtime——
  // 「同一件事两份判据」正是本程要消灭的病，两份还会在 `git checkout`／复制推后 mtime 时给出不同答案。
  for (const [n, chapterFact] of chapterFactOf) {
    const auditFact = auditFactOf.get(n)
    if (auditFact === undefined) continue
    const reading = chapterAuditReading(projectId, n)
    chapterFact.freshness = 'current'
    auditFact.freshness = reading.fresh ? 'current' : 'stale'
  }
  return facts
}


/** 过程图谱：把账本折叠成可点分段（前端地图与定点修改的数据源）。 */
function buildProcessMap(projectId) {
  const meta = readMeta(projectId)
  const chapters = meta?.outline?.chapters ?? []
  const segments = []
  const push = (s) => segments.push(s)
  // 章级未结算派发（写两档 ＋ 检查两档）：只作机器字段随分段下发，界面配宿主会话摘要判「活跃」。
  // ⛔ 不进用户可见文案；⛔ 不移进账本事件。
  const chapterDispatches = activeChapterDispatches(meta)
  const phase = meta?.phase ?? 1
  // 「当前正在做的是哪一步」只认 pendingStage/pendingGate/status，**不认「phase 已经走到几」**。
  // 根因（2026-09-20 走查 04 屏）：原式一律 `phase >= N ? 'active' : 'pending'`，于是书一进
  // 第 3 期，第 2/3 次拍板与章节安排统统亮成「▶ 我正在做」——从没碰过的步骤也在"做"。
  const pending = meta?.pendingStage ?? null
  // 产物存在性按「项目目录相对路径」判（artifacts 输出即相对路径；workFile 会再拼 工作区/，不能复用）。
  const existsRel = (rel) => existsSync(join(projectDir(projectId), rel))
  // 探源
  push({
    key: 'explore', label: '源探查', kind: 'explore',
    // 阶段号：阶段片一格＝一个阶段＝若干分段（kind → 阶段号查 domain-rules 的 SEGMENT_PHASE，别手写数字）。
    phase: SEGMENT_PHASE['explore'],
    // 原式认 exploreConfirmed 单一标记：演示书没有这个标记，于是二十几步前就干完的「读材料」
    // 一直亮着「⚡轮到你」（03/04 屏实测）。改认「状态是否正停在等确认」+「是否已推进过去」。
    status: meta?.status === 'awaiting-explore'
      ? 'waiting-user'
      : (meta?.exploreConfirmed === true || phase >= 3 ? 'done' : (pending === 'explore' ? 'active' : 'pending')),
    artifacts: ['工作区/explore.md', '工作区/knowledge-map.json'].filter(existsRel),
    redoNote: meta.exploreRedoNote ?? null,
  })
  for (const gate of ['1', '2', '3']) {
    // 2026-09-21 修：按 gate 号折（原来折"最后一个提案"，只有碰巧是它自己时才拿得到结论）。
    const folded = foldGate(projectId, gate)
    const mine = folded !== null && String(folded.gate) === String(gate) ? folded : null
    const approved = gateApproved(projectId, gate) || waived(projectId, 'gate-skip')
    // ── 第五态「已跳过（未验）」（2026-12-11 真书 `book-mxivz72t`）────────────────────────────
    // AFK 代拍跳过某一关时 `afk-takeover.takeGate()` **不落 `textbook/gate-decision`**（它走
    // `recordAfk(approved:false)` ＋ `markUnverified`），而 `foldGate` 只认 proposal／decision
    // 两种事件 ⇒ 那一关永远折出 `status:'awaiting'`，这一段于是报 `waiting-user`——步清单／过程
    // 地图两行写着「⚡ 轮到你 · 待拍板」，书其实已经被 `meta.skippedSteps` 带着往前写了。
    // 判据取 `foldGate` 的 `skipped` 那一格（`stepSkipped` 的唯一出处，⛔ 这里不再读一次 skippedSteps）。
    // 优先级：**跳过先于 awaiting**（approve 仍最高——补拍那一笔落账后 skipped 已被清掉）。
    const skipped = mine !== null && mine.skipped === true
    push({
      key: `gate-${gate}`, label: `关卡${gate}·${GATE_LABELS[gate] ?? ''}`, kind: 'gate',
      phase: SEGMENT_PHASE['gate'],
      status: approved
        ? 'done'
        : (skipped
          ? 'skipped'
          : (mine !== null && mine.status === 'awaiting'
            ? 'waiting-user'
            : (pending === 'gate' && meta?.pendingGate === gate ? 'active' : 'pending'))),
      artifacts: proposalFilesOnDisk(projectId, gate).filter(existsRel),
      // `version` 取**已决的那条提案**的版次（`decidedVersion`），
      // 不取 `mine.version`（那是最新提案的版次，awaiting 时也照样是新提案）；另把 `status` 带出来，
      // 让界面分得清「还没拍板」与「拍过了但没通过」——两者今天都落在 `approved:false` 上。
      // `proposalVersion` 补上**最新提案**那一版——用户此刻正要拍的是它，
      // 与「已定下来的那一版」分家（v1 驳回、v2 在等时 `version` 是 1、它才是 2）。
      // ⚠️ 这两个字段名与 `foldGate` 返回值里**同名的那两个意思相反**（那边 `version` 是最新提案、
      // `decidedVersion` 是已定下来的那版），别看着"顺手"对调。
      // ⚠️ 跳过态**不给** `decision`：行首已经说「已跳过（未验）」，再带一条 `status:'awaiting'`
      // 会让阶段页详情再印一遍「拍板：待拍板」——同一件事说两遍、且第二遍还是假话。
      decision: mine === null || skipped ? undefined : {
        status: mine.status,
        version: mine.decidedVersion ?? mine.version,
        proposalVersion: mine.version,
        approved: mine.status === 'approved',
        note: mine.decision?.note ?? '',
      },
    })
  }
  // 「章节安排」是第 3 次拍板定下来的东西——定过了才算做完。原式写 `phase >= 4 ? 'done' : 'active'`，
  // 于是只要章节清单已经存在（第 3 次拍板还没定）就亮「▶ 我正在做」（02 屏实测：那本书 phase=3、
  // 第 1 次拍板正等用户，步清单却把「章节安排」也报成"正在做"）。
  const gate3Ok = gateApproved(projectId, '3') || waived(projectId, 'gate-skip')
  push({
    key: 'outline', label: '章节安排', kind: 'outline',
    phase: SEGMENT_PHASE['outline'],
    status: meta?.status === 'awaiting-outline'
      ? 'waiting-user'
      : (gate3Ok || phase >= 4
        ? 'done'
        : (pending === 'outline' ? 'active' : 'pending')),
    artifacts: existsRel(outlineRel(contract(projectId) ?? 'legacy')) ? [outlineRel(contract(projectId) ?? 'legacy')] : [],
    redoNote: meta.outlineRedoNote ?? null,
  })
  const goldDone = meta.goldSealed != null || phase >= 5
  const goldNn = goldN(meta)
  push({
    key: 'gold', label: '最佳范例章（风格母版）', kind: 'gold',
    phase: SEGMENT_PHASE['gold'],
    status: goldDone ? 'done' : (meta.status === 'awaiting-gold' ? 'waiting-user' : (phase >= 4 ? 'active' : 'pending')),
    // ⚠️ 产物清单里的路径是**书夹相对路径**（`existsRel` 自己 join 书夹根），所以取 `chapterRel`
    // 而不是 `chapterName`——后者是基名，喂进去 `existsRel` 会去书夹根找 `chapter-NN.md`。
    // `工作区/audit-NN.md` 是 `audit` 族的同款契约（同一个补两位序号）⇒ 取 `auditRel`，
    // 与上面 `chapterRel` 是同一条纪律（复核 findings ⑥ 收掉这里的手拼）。
    artifacts: ['工作区/style-spec.md', chapterRel(goldNn, contract(projectId) ?? 'legacy'), auditRel(goldNn)].filter(existsRel),
    decision: meta.goldSealed == null ? undefined : { version: meta.goldSealed.version, approved: true, note: '已定稿为最佳范例章' },
    redoNote: meta.goldRedoNote ?? null,
  })
  // 一章一章写：phase>=5 不等于每一章都在写。**「我正在做」只认机器真知道的那一条**——
  // 主笔 AI 上报了这一章的流水线阶段（`meta.chapterPipeline[n-1].stage`）。
  // ⚠️ 那一轮/ P17（2026-09-27）：原来这里还兜底「index === firstUndone」（第一个还没交工的章），
  // 于是那个 `▶` 的真实含义是「第一个还没交工的章」而不是「正在干的活」——从第 1 章正文写完那一刻起
  // 就钉在「第 1 章 · 写」上，直到第 1 章交工为止（交工还要等它的独立检查过，不过就一直钉着）。
  // 同一时刻章节卡说的是另一回事（第 5 章「我正在做 · 检查」），同屏两处对「这一章到哪了」打架。
  // ⇒ AI 没上报（`stageN === null`）就是**机器不知道**，不许拿「第一个还没交工的章」冒充知道。
  // 🚫 不许换成「第一张有产物的章」之类的新猜法：那只是换一个猜法，仍不是「AI 在干这一章」的事实。
  // 这一档落回 pending 之后，界面那句「还没到这一步」混着的两件事由 stage-step-model 拆开说
  // （产物已在盘上、这一章还没走完 → 「还没完成」；真没开始 → 仍说「还没到这一步」）。
  chapters.forEach((chapter, index) => {
    const n = index + 1
    const stageN = pipelineStage(meta, index)
    // 章级四项判据的**唯一一次读**：`done` 那一格与下面 `chapterGate` 同出这一份
    // （`chapterDone` 就是「`chapterGateMiss` 返回 null」；后来把原来那一次
    // `chapterDone` 换成这份读数，判据一个字没动，只是把「差在哪一项」一并交出去）。
    const chapterGate = chapterGateReading(projectId, n, meta)
    push({
      key: `chapter-${n}`, label: `第${n}章 ${chapter.title ?? ''}`, kind: 'chapter',
      phase: SEGMENT_PHASE['chapter'],
      status: chapterGate.reason === null
        ? 'done'
        : (phase >= 5 && stageN !== null ? 'active' : 'pending'),
      // 章卡「机器检查结论」那一行读的就是它——与 `status` 同一份判据，⛔ 界面不另算一遍
      // （真书 `book-mxle087e` 那一屏：步清单说「还没完成」、卡上却说「✅ 通过了」，就是少了这一格）。
      chapterGate,
      // F35（2026-08-20 走查）：每章流水线阶段（writing/auditing/audited/finalizing/done，未上报为 null）。
      stage: stageN,
      // 只随过程图谱给人读摘要；原始机器 JSON 仍不开右栏。
      auditSummary: readChapterAuditSummary(projectId, n),
      dispatches: chapterDispatches.filter((record) => record.chapter === n),
      artifacts: [chapterRel(n, contract(projectId) ?? 'legacy'), auditRel(n)].filter(existsRel),
    })
  })
  push({
    key: 'chapters-review', label: '全章过目', kind: 'review',
    phase: SEGMENT_PHASE['review'],
    status: meta?.status === 'awaiting-chapters-review' ? 'waiting-user' : (meta?.chaptersReviewed === true || existsRel(productRel(projectId)) ? 'done' : 'pending'),
    artifacts: [],
  })
  push({
    key: 'merge', label: '合并成书', kind: 'merge',
    phase: SEGMENT_PHASE['merge'],
    status: existsRel(productRel(projectId)) ? 'done' : (phase >= 6 ? 'active' : 'pending'),
    artifacts: existsRel(productRel(projectId)) ? [productRel(projectId)] : [],
  })
  push({
    key: 'final', label: '最后检查与交付', kind: 'final',
    phase: SEGMENT_PHASE['final'],
    // 批 1 根因修复：原式只认 delivered → done，其余 phase>=6 → active，
    // 于是终检等认可时纵向地图显示「▶ 正在做」，而横向阶段片显示「⚡轮到你」——同屏打架。
    status: meta?.status === 'delivered' ? 'done' : ((meta?.status === 'awaiting-final-approval' || meta?.status === 'awaiting-final-decision') ? 'waiting-user' : (phase >= 6 ? 'active' : 'pending')),
    artifacts: existsRel(productRel(projectId)) ? [productRel(projectId)] : [],
  })
  // 影响预告数据：每段的深改影响范围（下游段 keys / 会被归档的现存产物 / 是否可深改）。
  // ⚠️ 那一轮（维护者 2026-10-15 拍板「入口可见 ＋ 点了给明确告知」）：
  // 这一行**原先还带着** `&& meta?.demo !== true`——演示书上「定点修改」整颗键不出，用户在演示通道里
  // 看不见本方法最重的那件他能动的事。现在**入口这一半不再分叉**：演示书与真书同一处（同一张卡、
  // 同一个 `modify` 目标）渲染那颗键。
  // ⛔ 别把这一格读成「演示书也能深改」：`canDeepModify` 说的是「这一步在这本书上**够得着**」，
  // 真去重做下游仍然只有动作层说了算——演示书那一条 409 一个字没放宽（`actions/deep-modify.js`，
  // 文案已改成人话）。要分辨「这书是不是演示书」看 `meta.demo`，⛔ 不看这一格。
  // 章号上界取 outline 章数 ∪ 范例章号：范例章那一段的两份产物也是「同一章的正文＋检查记录」，
  // 老账本／被删章上 `goldNn` 可能大于 outline 长度（`chapters:N` 与它不同源），少算它就会漏配那一对。
  const lastChapterNo = Math.max(chapters.length, Number.isSafeInteger(goldNn) ? goldNn : 0)
  for (const seg of segments) {
    seg.artifactFacts = buildArtifactFacts(projectId, seg.artifacts, lastChapterNo)
    const affected = deepAffected(projectId, meta, seg.key)
    seg.downstream = affected === null ? [] : affected.downstream
    seg.redoFiles = affected === null ? [] : affected.files.filter((rel) => existsSync(join(projectDir(projectId), rel)))
    seg.canDeepModify = affected !== null
  }
  return segments
}


/** 分段清单（`/textbook/process`）：历史分段 + 影响预告 + 撤销窗口。
 *
 * ⚠️ 这里原来还自己列一遍子代理、把 `{running, inactive}` 随响应下发，
 * 前端拿它拼「N 个小助手在跑 / N 个完成待收」。那条路径有两个毛病：① 口径不是宿主的口径
 * （`listDescendants` 的 `activity` 说的是「记录还在不在内存里」，驻留但空闲的也算在跑）；
 * ② 前端每 2 秒轮询、拉取失败还静默保留旧值——一旦它参与抑制就成了永久消音器。
 * 小助手状态现已改读宿主推送的会话摘要（前端那份订阅本来就在），这段计数随之删除；
 * 端点本身留着，它还返回这份分段清单。 */
async function handleProcess(ctx, req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  const project = url.searchParams.get('project')
  if (project === null || !PROJECT_ID_RE.test(project)) {
    sendJson(res, 400, { ok: false, error: '缺少或非法的 project 参数' })
    return
  }
  if (rejectUnbooked(res, project, sessionId)) return
  if (rejectUnusableBook(res, project)) return
  try {
    assertSessionOwned(project, sessionId)
    // 那一轮 · ①：与 `handleEvents` 同一个检测点，理由见 `engine.noteStyleSpecChange` 的注释。
    // 工作台这两条路都是 2 秒一轮，且**同时**在跑；去重（`styleSpecSeen`）保证同一次变更只记一条。
    try { noteStyleSpecChange(project) } catch { /* 记账失败不许拖垮这一轮读取 */ }
    // 书夹形状那两份表的对账事实：缺件/多件**各自点名**。
    // ⚠️ 老书没有清单 ⇒ `shape: null`，**不拦也不显示**（用户故事 12：老书照常打开、能交付）。
    let shape = null
    try { shape = bookShapeReport(project) } catch { /* 派生件读不出就当没有，不拖垮这一轮读取 */ }
    // ⚠️ **老名／新名两套同时存在的段逐条点名**（老书读侧兜底）：解析层按「新名优先」取其一，
    // 于是老的那一份会被**遮住**——不报出来，用户看到的是「我明明有产物，怎么少了一半」，
    // 而兼容层把「少东西」藏起来比不兼容更坏。空数组是常态（不是新书一律老书），恒定在场。
    let legacyDirs = []
    try { legacyDirs = legacyDirConflicts(project) } catch { /* 派生事实读不出就当没有 */ }
    sendJson(res, 200, {
      ok: true,
      project,
      segments: buildProcessMap(project),
      // 回退必须在 `/textbook/process` 这一屏也读得到——不只是账本与
      // 《过程记录.md》。这一段是**只读投影**（`{...data, seq, at}`），界面今天不消费它，但
      // 「曾写到第五章又退回去」这件事在这一屏有了机器可读的位置。
      rollbacks: readEvents(project)
        .filter((event) => event?.type === 'textbook/rollback')
        .map((event) => ({ ...(event.data ?? {}), seq: event.seq, at: event.time })),
      shape,
      legacyDirs,
    })
  } catch (error) {
    const denied = ownershipErrorReply(error)
    sendJson(res, denied?.status ?? 500, denied?.json ?? { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


function handleProjects(req, res) {
  const url = new URL(req.url, 'http://localhost')
  const sessionId = requireSession(url.searchParams.get('session'), res)
  if (sessionId === null) return
  try {
    // 界面读通道：`listProjects` 只会把**本会话自己的**不可用桩带回来（归属判据见它的注释）。
    // 下发时拆成两格：`projects` 只放**可发现／可当当前书**的书，`unavailableProjects` 放
    // 本会话自己的失效桩。⛔ 不把桩混进发现列表——发现顺序只认书，并且「不静默过滤」仍由
    // 这一格可见信号兑现（旧的无归属坏条目不面向任何会话，不能污染别人的书单）。
    const listed = listProjects(sessionId, { includeUnavailable: true })
    sendJson(res, 200, {
      ok: true,
      session: sessionId,
      projects: selectableProjects({ projects: listed }),
      unavailableProjects: ownUnavailableProjects({ projects: listed }, sessionId),
    })
  } catch (error) {
    sendJson(res, 500, { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


/**
 * GET /textbook/settings —— 全局设置快照（客户端用它渲染 Token 卡与**上传前那道预检**）。
 *
 * 那一轮（D③=A）：`mineruTokenSet` **不再只读 settings 文件**——它问
 * `mineruTokenStatus()`，与 `resolveMineruToken` 同一条读序（settings → env → credentials）。
 * 同时下发 `mineruTokenSource`（`settings` / `env` / `credentials`）与 `mineruTokenMasked`
 * （脱敏值，⛔ 不明文），界面据此说「来源：设置 / 环境变量」。
 *
 * `autoSplitAvailable` 是**本机的事实**（有没有 Python + PyMuPDF），由 `mineru-lib` 的
 * 探针真探一次给出；**探针是惰性缓存的**，所以第一次要付一次子进程的开销（最坏 15 秒超时），
 * 之后这次调用都是瞬时的。⚠️ 它**故意不进**书投影的四条通道：那是「当前书的事实」，
 * 装没装 PyMuPDF 是**这台机器**的事实，两者混在一起会让切会话时多发无谓请求。
 */
async function handleSettings(_req, res) {
  try {
    const token = mineruTokenStatus()
    sendJson(res, 200, {
      ok: true,
      settings: {
        mineruTokenSet: token.configured,
        mineruTokenSource: token.source,
        mineruTokenMasked: token.masked,
        autoSplitAvailable: await autoSplitAvailable(),
      },
    })
  } catch (error) {
    sendJson(res, 500, { ok: false, error: String(error instanceof Error ? error.message : error) })
  }
}


/** 全部项目 id —— **只认注册表**（ADR-0056 决策 6：`projectsRoot()` 不是书库，扫盘那一条已删）。
 *  wizard 暂存目录从不进 registry，所以这里不再需要「跳过 wizard-」那一句。 */
function allProjectIds() {
  return Object.keys(readRegistry()).filter((id) => PROJECT_ID_RE.test(id))
}


/**
 * 启动恢复**叫醒重试**的退避节拍（生产常量；commit bc7d29d8）。
 *
 * 六次退避：交办自带的那一次是第 1 次；失败后依次等 1s／3s／9s／30s／2m／10m
 * （约 13 分钟），最后一次等完仍没叫醒 ⇒ 落那条带 `cta` 的 hint（那颗「叫醒 AI」）。
 * 2026-12-12 崩溃恢复那一轮 把它从三档扩到六档：夜里那台机器崩过之后，宿主把会话**载回来**
 * 本身可能就要几十秒（读盘、重建回合），三档共 13 秒的窗口太短，等于一上来就交给人。
 * ⚠️ 判据的重试次数从本数组 `.length` 现算，测试只把它 map 成 0 注入
 * （`AGENTS.md` D8：⛔ 不手抄第二份「6」）。
 */
export const WAKE_RETRY_BACKOFF_MS = Object.freeze([1000, 3000, 9000, 30000, 120000, 600000])


/** 启动恢复链（术语见 GLOSSARY.md）：回填老书过程记录 → 处理重做标记 → 续跑进行中的书。
 *  三步顺序属于领域知识；apply 只保留延迟时机策略（setTimeout），测试可直接调用本函数直测。
 *
 *  `options.wakeRetryBackoffMs` 只影响第 3 步的**叫醒重试节拍**（测试注入 0）；不传＝生产常量。 */
export function startupRecovery(ctx, options = {}) {
  try {
    backfillProcessLogs(ctx)
    processRedoMarks(ctx)
    // 写章途中中断通道：从持久 signal/batch 恢复投递推进（不依赖旧 live 事件回放）。
    void sweepMidrun(ctx).catch((error) => {
      ctx.logger.warn(`[textbook-workflow] 启动恢复推进中途引导失败：${String(error instanceof Error ? error.message : error)}`)
    })
    // ⚠️ 2026-12-12 崩溃恢复那一轮 起第 3 步是 async（逐本 await）。注册表要在**这里**同步读一次：
    // 它坏了（`REGISTRY_UNREADABLE`）就得仍归下面这条 catch——异步函数里抛出来的只会变成一个
    // 没人接的 rejected promise，那句话就再也不会说出来。
    const ids = allProjectIds()
    void resumeRunning(ctx, { ...options, ids }).catch((error) => {
      ctx.logger.warn(`[textbook-workflow] 启动续跑链出错：${String(error instanceof Error ? error.message : error)}`)
    })
  } catch (error) {
    if (error?.code !== 'REGISTRY_UNREADABLE') throw error
    const path = error.registryPath ?? registryPath()
    ctx.logger.warn(`[textbook-workflow] REGISTRY_UNREADABLE：${path}，跳过启动恢复（${error.message}）`)
  }
}


/**
 * 「问不到叫醒能力」时**重检**的节拍（生产常量）。
 *
 * 为什么与 `WAKE_RETRY_BACKOFF_MS` 分开：那是「叫醒失败、等宿主缓过来」的退避（秒级起步、约 13 分钟
 * 收尾），这是「还没问到这个宿主有没有叫醒能力」的重检（冷启动窗口是秒级 ⇒ 短跳在前；
 * 之后按维护者口径**每 5 分钟问一次**，直到书不再需要推进）。
 *
 * ⚠️ 判据从 `.length` 现算，测试把它 map 成 0 注入（⛔ 不手抄第二份刻表）。
 */
export const HOST_RECHECK_BACKOFF_MS = Object.freeze([5000, 15000, 30000, 60000, 300000])

/** 答案型码重检的节拍（测试注入 `terminalRecheckBackoffMs`；缺省＝生产常量前 `TERMINAL_RECHECK_ATTEMPTS` 档）。 */
function terminalRecheckDelays(options = {}) {
  const injected = options?.terminalRecheckBackoffMs
  if (Array.isArray(injected) && injected.length > 0) return normalizeWakeRetryBackoff(injected)
  return HOST_RECHECK_BACKOFF_MS.slice(0, TERMINAL_RECHECK_ATTEMPTS)
}

/** 把注入的节拍收成一组非负毫秒；空数组／非法值回落到生产常量（⛔ 不让测试注入把重试变成 0 次）。 */
function normalizeWakeRetryBackoff(injected) {
  const source = Array.isArray(injected) && injected.length > 0 ? injected : WAKE_RETRY_BACKOFF_MS
  return source.map((ms) => (Number.isFinite(ms) && ms >= 0 ? ms : 0))
}


/** 重试期间还该继续吗：书还在跑、还挂着 `pendingStage`、用户没暂停、且没被别的路径叫醒过。 */
function wakeRetryStillApplies(projectId) {
  let meta
  try {
    meta = readMeta(projectId)
  } catch {
    return false // 书夹/注册表读不出：这条重试链到此为止（⛔ 不往一个读不出的书上写账）
  }
  if (meta === null || meta.demo === true) return false
  if (meta.status !== 'running' || (meta.pause !== null && meta.pause !== undefined)) return false
  if (meta.pendingStage === null || meta.pendingStage === undefined) return false
  // 用户已经点过那颗键／别的路径把 AI 叫醒了 ⇒ 别再自动补一次（账上最近一条 hint 说了 woke:true）。
  try {
    const events = readEvents(projectId)
    for (let i = events.length - 1; i >= 0; i--) {
      const event = events[i]
      if (event.type === 'textbook/stage-start') return true
      if (event.type !== 'textbook/hint') continue
      return event.data?.woke !== true
    }
  } catch { /* 账本读不出：按「该继续」处理，下面那一次 wake 自己会失败 */ }
  return true
}


/**
 * 这一本书现在的 `wakeToken`（读不出＝0）。
 *
 * 恢复链每一格都要把「这一程投的是哪一格 token」记下来，而它**必须现读**：
 * 这一路等定时器、等宿主载回，期间别的路径可能已经交办过（`wakeToken` 前移）。
 */
function currentWakeToken(projectId) {
  try {
    return readMeta(projectId)?.wakeToken ?? 0
  } catch {
    return 0
  }
}


/**
 * 自动续跑**停下来**（2026-12-12 崩溃恢复那一轮）：置 `error`、落一条人话 hint（仍挂那颗「叫醒 AI」作手动出口）、
 * 把 `meta.recovery` 写成终态。
 *
 * 三处调用共用这一份：`session/not-found`／`session/agent-busy`（直接终态）、
 * `session/writer-held` 连撞两次（可能是另一个实例持有，见票面窄处）。
 * ⛔ 不在这里重排下一次——停了就是停了，出口只剩那颗键。
 */
function stopRecovery(ctx, projectId, { state, code, reason = WAKE_REASONS.noAgent, attempt = 1, of = 0, stage = null }) {
  try {
    updateMeta(projectId, (meta) => { meta.status = 'error' })
  } catch { /* meta 读不出：下面那句日志兜底 */ }
  try {
    appendEvent(projectId, 'textbook/hint', {
      text: wakeTerminalHintText(code, { attempts: of > 0 ? of : undefined }),
      wakeFailure: { reason, attempt, of, code, stage, terminal: true, recoveryState: state },
      cta: { action: 'resume', label: WAKE_CTA_LABEL },
    })
  } catch (error) {
    ctx.logger.warn(`textbook: 自动续跑停下时落账失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
  }
  try {
    recordRecovery(projectId, {
      state,
      token: currentWakeToken(projectId),
      attempts: attempt,
      lastReason: reason,
      lastCode: code,
      nextAt: null,
    })
  } catch { /* 恢复状态写不出：日志里已经点了名 */ }
  ctx.logger.warn(`textbook: 自动续跑停下（项目 ${projectId}）：${code}（${state}）`)
}


/**
 * 叫醒成功：落一条「重启续跑」账 ＋ 记「哪一格 token 投过了」＋ 状态写 `awake`（2026-12-12 崩溃恢复那一轮）。
 *
 * 那条账的正文是既有的「▶ 已继续」（`announceText` 不读 `data`）——它同时是**重启之后**
 * 对话流里唯一的「接上了」信号；`data` 里的 `trigger`／`stage`／`token` 是给账本读的。
 */
function markRecoveredAwake(ctx, projectId, stage, token) {
  try {
    appendEvent(projectId, 'textbook/resume', { trigger: 'startup', stage, token })
  } catch (error) {
    ctx.logger.warn(`textbook: 重启续跑落账失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
  }
  recordDeliveredWake(projectId, token, stage)
  recordRecovery(projectId, {
    state: RECOVERY_STATES.awake,
    token,
    lastReason: WAKE_REASONS.woke,
    lastCode: null,
    nextAt: null,
  })
}

/**
 * 「**这一刻问不到叫醒能力**」那一支：**重检**，不是判死。
 *
 * ## 真机病因（2026-12-14 11:17:54，pid 936014）
 *
 * 冷启动后 6 秒，这条分支把「还没装好」写成了「这台机器没有」：账上一条终态说明、`nextAt: null`、
 * 之后**一个定时器都没有**——书冻了 3 小时 19 分，直到人手动 `POST resume` 才醒（同一个 pid，
 * 说明这台宿主明明叫得醒）。隔离宿主上的取样给出了窗口（插件 apply 之后）：
 * `t+0 → undefined`、`t+1.1s → undefined`、`t+3.0s → resolver`——而启动恢复的定时器正好是 3s。
 *
 * ## 现在的规矩
 *
 * 1. **一次观测不许判死**：`none` 只说明「这一刻问不到」，于是排下一次重检（`nextAt`），
 *    节拍＝ {@link HOST_RECHECK_BACKOFF_MS}（短跳在前：冷启动的窗口是秒级的，通例 5 分钟一跳，
 *    直到书不再需要推进）。
 * 2. ⛔ **不交办**：不 `handoff`（不落 `stage-start`、不动 `wakeToken`／`status`）——
 *    交办意味着「已经交给 AI 了」，而这一程连叫醒能力都没问到。
 * 3. **一条账说真话**：谁在说（pid）、这是「暂时问不到」不是「没有」、书没坏、
 *    **下一次什么时候再问**、等不及可以怎么自己动（`hostCannotWakeHintText`）。
 * 4. **同一笔交办只记一条**：重检是机器动作，⛔ 每跳都往账上写一条（真机上一版 08:13 那种
 *    「每批一对」的噪声不许回来）。`meta.recovery.nextAt`／`attempts` 是重检自己的读数面。
 * 5. 能力一到位 ⇒ **就地回到正常续跑**（同一把逐本锁里跑 `resumeOne`）：真叫醒、落 `awake`。
 *
 * ⚠️ 书保持 `running` 与 `pendingStage` 原位；这一支**不许**把书置 `error`、也不许清待办站。
 *
 * @param {object} ctx 宿主 ctx
 * @param {string} projectId
 * @param {{stage?: string|null, token?: number, attempt?: number, delays: number[], options?: object}} details
 *   `delays` 由调用方 normalize（测试 map 成 0 注入）；`attempt` 是本程第几次问
 */
function scheduleHostRecheck(ctx, projectId, { stage = null, token = 0, attempt = 1, delays, options = {} }) {
  const pid = process.pid
  const total = delays.length
  const delay = delayOrZero(delays, Math.min(attempt - 1, total - 1))
  let previous = null
  try {
    previous = readMeta(projectId)?.recovery ?? null
  } catch { /* meta 读不出：下面照样记账（appendEvent 自己会再读一次） */ }
  const alreadyRecorded = previous?.state === RECOVERY_STATES.hostUnavailable
    && (previous?.token ?? 0) === (token ?? 0)
  if (!alreadyRecorded) {
    try {
      appendEvent(projectId, 'textbook/hint', {
        text: hostCannotWakeHintText(pid, { at: new Date(Date.now() + delay), attempt }),
        wakeFailure: {
          reason: WAKE_REASONS.noAgent,
          code: LOCAL_WAKE_CODES.noResolver,
          stage,
          // 这不是退避链上的一跳（那是「同一个失败再试一次」），所以不留 `attempt`／`of`：
          // 那两格会被读成「第 N 次，还有 M-N 次机会」。问了几次、下次什么时候问，
          // 记在 `meta.recovery.attempts`／`nextAt` 这两个只读读数面上。
          host: { pid, capability: HOST_WAKE_CAPABILITY.none, recheck: true },
        },
      })
    } catch (error) {
      ctx.logger.warn(`textbook: 记「暂时问不到叫醒能力」那条账失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
    }
  }
  try {
    recordRecovery(projectId, {
      state: RECOVERY_STATES.hostUnavailable,
      token,
      attempts: attempt,
      lastReason: WAKE_REASONS.noAgent,
      lastCode: LOCAL_WAKE_CODES.noResolver,
      nextAt: Date.now() + delay,
    })
  } catch (error) {
    ctx.logger.warn(`textbook: 写「暂时问不到叫醒能力」的恢复状态失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
  }
  ctx.logger.info(`textbook: 这一刻问不到叫醒能力（pid ${pid}，第 ${attempt} 次），${Math.round(delay / 1000)}s 后再问：${projectId}`)
  const timer = setTimeout(() => {
    void (async () => {
      try {
        if (!wakeRetryStillApplies(projectId)) return
        const meta = readMeta(projectId)
        if (meta === null) return
        // 能力到位 ⇒ 原地回到正常续跑（同一个逐本锁；`resumeOne` 自己会重新判能力）。
        if (hostWakeCapability(ctx, meta.session) !== HOST_WAKE_CAPABILITY.none) {
          await withBookLock(projectId, () => resumeOne(ctx, projectId, options))
          return
        }
        scheduleHostRecheck(ctx, projectId, {
          stage,
          token: currentWakeToken(projectId),
          attempt: attempt + 1,
          delays,
          options,
        })
      } catch (error) {
        ctx.logger.warn(`textbook: 重检叫醒能力出错（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
      }
    })()
  }, Math.max(0, delay))
  if (timer !== null && typeof timer === 'object' && typeof timer.unref === 'function') timer.unref()
  return timer
}


/**
 * 答案型码（`session/not-found`／`session/agent-busy`）的**重检**：先花预算，再判死
 * （2026-12-14 `retro-1214-wake/04`；与 `host-unavailable` 那一支同族，`retro-1214-wake/03` 先立的口径）。
 *
 * ## 病
 *
 * `terminalRecoveryState()` 把宿主的**一次**回答直接映射成 `needs-new-session`，`stopRecovery` 随即
 * 置 `status:'error'`＋终态文案＋`nextAt: null`——而**没有任何产品动作能把 `meta.session` 换到新会话**
 * （`grep -rn 'state.session *=' src` 今天 0 命中），那颗「叫醒 AI」只会对同一个死会话再叫一次。
 * 与 11:17 冻书那一格完全同形：**一次观测 → 写终态 → 没有回头路**。
 *
 * ## 现在的规矩
 *
 * 1. **先重检**：`TERMINAL_RECHECK_ATTEMPTS`（3）次，节拍取 `HOST_RECHECK_BACKOFF_MS` 前几档
 *    （5s／15s／30s）。`agent-busy` 尤其常是瞬时（小助手路由临时占着）。
 * 2. 预算是**跨进程**读盘算的（`meta.recovery.attempts`）：宿主半路重启不会把次数清零重来。
 * 3. 第一次报回来只落**一条**「暂时，我还会再问」的账（带 pid 与下一次时刻），⛔ 每跳刷屏。
 * 4. 预算花完仍说不行 ⇒ 才 `stopRecovery`（`needs-new-session` ＋ `status:'error'` ＋ **如实**说
 *    「需要人处理」是什么事，⛔ 不再指「新开一个会话接着写」这条产品没有的路）。
 *
 * ⚠️ 预算中途若宿主改口说别的（`gateway/internal` 一类）⇒ 交回既有的六档退避链，不在这里吞掉。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {{code: string, reason?: string, stage?: string|null, token?: number, attempt?: number, delays?: number[], options?: object}} details
 */
function scheduleTerminalRecheck(ctx, projectId, { code, reason = WAKE_REASONS.noAgent, stage = null, token = 0, attempt = 1, delays, options = {} }) {
  const budget = Array.isArray(delays) && delays.length > 0
    ? delays
    : HOST_RECHECK_BACKOFF_MS.slice(0, TERMINAL_RECHECK_ATTEMPTS)
  const limit = budget.length
  const delay = delayOrZero(budget, Math.min(attempt - 1, limit - 1))
  if (attempt > limit) {
    stopRecovery(ctx, projectId, { state: RECOVERY_STATES.needsNewSession, code, reason, attempt: limit, of: limit, stage })
    return
  }
  let previous = null
  try {
    previous = readMeta(projectId)?.recovery ?? null
  } catch { /* meta 读不出：下面照样记账 */ }
  const sameAsk = previous !== null
    && previous.lastCode === code
    && (previous.token ?? 0) === (token ?? 0)
  if (!sameAsk) {
    try {
      appendEvent(projectId, 'textbook/hint', {
        text: terminalRecheckHintText(code, { at: new Date(Date.now() + delay), attempt, limit }),
        wakeFailure: {
          reason,
          code,
          stage,
          // 这是「还会再问」，不是退避链的一跳：问了几次、下次什么时候问记在 meta.recovery 上。
          recheck: { attempt, of: limit },
        },
      })
    } catch (error) {
      ctx.logger.warn(`textbook: 记「宿主的会话暂时叫不动」那条账失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
    }
  }
  try {
    recordRecovery(projectId, {
      state: RECOVERY_STATES.resuming,
      token,
      attempts: attempt,
      lastReason: reason,
      lastCode: code,
      nextAt: Date.now() + delay,
    })
  } catch (error) {
    ctx.logger.warn(`textbook: 写「宿主的会话暂时叫不动」的恢复状态失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
  }
  ctx.logger.info(`textbook: 宿主说会话叫不动（${code}，第 ${attempt}/${limit} 次），${Math.round(delay / 1000)}s 后再问：${projectId}`)
  const timer = setTimeout(() => {
    void (async () => {
      try {
        if (!wakeRetryStillApplies(projectId)) return
        const wake = await wakeOnce(ctx, projectId, null, { token })
        if (wake.woke === true) {
          appendEvent(projectId, 'textbook/hint', { text: wakeOkHintText(), woke: true })
          markRecoveredAwake(ctx, projectId, stage, currentWakeToken(projectId))
          return
        }
        if (wake.code === LOCAL_WAKE_CODES.staleToken) {
          ctx.logger.info(`textbook: 重检放弃这一格（项目 ${projectId}）：wakeToken 已前移`)
          return
        }
        if (isTerminalAnswerCode(wake.code)) {
          scheduleTerminalRecheck(ctx, projectId, {
            code: wake.code, reason: wake.reason, stage, token, attempt: attempt + 1, delays: budget, options,
          })
          return
        }
        // 改口说别的（宿主瞬时故障一类）⇒ 交回既有六档退避链。
        scheduleWakeRetries(ctx, projectId, wake.reason, normalizeWakeRetryBackoff(options.wakeRetryBackoffMs), {
          code: wake.code ?? null,
          stage,
          token,
          hostRecheckBackoffMs: options.hostRecheckBackoffMs,
        })
      } catch (error) {
        ctx.logger.warn(`textbook: 重检宿主的会话状态出错（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
      }
    })()
  }, Math.max(0, delay))
  if (timer !== null && typeof timer === 'object' && typeof timer.unref === 'function') timer.unref()
  return timer
}


/**
 * 启动恢复的**叫醒重试**（commit bc7d29d8；2026-12-12 崩溃恢复那一轮 扩到六档并接恢复状态）。
 *
 * 每次失败落一条带 `data.wakeFailure` 的 hint（原因＋第几次），试满 `backoff.length` 次仍失败 ⇒
 * 等最后一个退避后落那条带 `data.cta` 的 hint（「叫醒 AI」）。
 *
 * 2026-12-12 崩溃恢复那一轮 起这一路多做四件事（都只落在 `meta.recovery` 里，⛔ 不新增全局文件）：
 *   ① 每一次尝试都写 `nextAt`／`attempts`／`lastReason`／`lastCode`——重启之后接着读；
 *   ② `wakeToken` 当 **CAS**：排重试时记下那一格 token，投之前对不上就不投（「旧 token 重试不投」）；
 *   ③ 每次尝试都走 `wakeOnce`：`no-agent` 时先请宿主把会话载回再叫（最小一跳）；
 *   ④ 宿主的**终态码**不再退避：`session/not-found`／`session/agent-busy` 直接停，
 *      `session/writer-held` 连撞两次也停（可能是另一个实例持有，见票面窄处）。
 *   ⑤ 2026-12-14（`retro-1214-wake/01`）：**没有叫醒能力**的宿主（`hostWakeCapability` 为 `none`）
 *      不进退避链——六跳之后仍是 `no-resolver`，而短命宿主活不到第 2 跳，账面只会留下永远不前进的
 *      「第 1/6 次」。这一格改落**一条**能照着做的账（见 `recordHostCannotWake`）。
 *
 * ⛔ 不无限自动循环：重试次数就是 `backoff.length`；点那颗键走既有 `resume` 的**一次**重叫，
 * 不再排下一轮（`actions/convert.js` 那一支）。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {string} firstReason 交办那一次的失败原因（`WAKE_REASONS`）
 * @param {number[]} backoff 退避节拍（毫秒；测试 map 成 0 注入）
 * @param {{code?: string|null, stage?: string|null, token?: number}} [details]
 */
function scheduleWakeRetries(ctx, projectId, firstReason, backoff, details = {}) {
  const delays = backoff
  const total = delays.length
  const stage = details.stage ?? null
  // 「这个进程没有叫醒能力」不是退避能治的病（2026-12-14 `retro-1214-wake/01`）：六跳之后还是
  // `no-resolver`，而真机上写这条账的短命进程活不到第 2 跳 ⇒ 账上永远只有「第 1/6 次」。
  // ⇒ 不进退避链，改落一条能照着做的账。判据只有 `hostWakeCapability` 一处。
  let capability = null
  try {
    capability = hostWakeCapability(ctx, readMeta(projectId)?.session)
  } catch { /* meta 读不出：让它往下走，下面那一跳自己会回 no-meta */ }
  if (capability === HOST_WAKE_CAPABILITY.none) {
    scheduleHostRecheck(ctx, projectId, {
      stage,
      token: details.token ?? currentWakeToken(projectId),
      delays: normalizeWakeRetryBackoff(details.hostRecheckBackoffMs ?? HOST_RECHECK_BACKOFF_MS),
      options: {},
    })
    return
  }
  let attempt = 1
  let reason = firstReason
  let code = details.code ?? null
  const token = Number.isFinite(details.token) ? details.token : currentWakeToken(projectId)
  let writerHeld = code === RESOLVE_CODES.writerHeld ? 1 : 0

  const arm = (ms, fn) => {
    const timer = setTimeout(fn, Math.max(0, ms))
    // 不把进程的生命周期押在这几颗定时器上（测试与宿主退出时都不该被它们挂住）。
    if (timer !== null && typeof timer === 'object' && typeof timer.unref === 'function') timer.unref()
    return timer
  }
  /** 写一格恢复状态（`nextAt` 是下一次到点的时刻；null＝没有下一次）。 */
  const writeState = (state, nextAt = null) => {
    try {
      recordRecovery(projectId, {
        state,
        token: currentWakeToken(projectId),
        attempts: attempt,
        lastReason: reason,
        lastCode: code,
        nextAt,
      })
    } catch (error) {
      ctx.logger.warn(`textbook: 写恢复状态失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
    }
  }
  const recordFailure = () => {
    appendEvent(projectId, 'textbook/hint', {
      text: wakeFailureHintText(reason, attempt, total),
      wakeFailure: { reason, attempt, of: total, ...(code === null ? {} : { code }) },
    })
  }
  const giveUp = () => {
    try {
      if (!wakeRetryStillApplies(projectId)) return
      appendEvent(projectId, 'textbook/hint', {
        text: wakeCtaHintText(reason, total),
        cta: { action: 'resume', label: WAKE_CTA_LABEL },
      })
      writeState(RECOVERY_STATES.exhausted)
    } catch (error) {
      ctx.logger.warn(`textbook: 重启后叫醒重试收尾失败（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
    }
  }
  /** 这一枚失败码该不该让整条链停下；该停就停并返回 true。 */
  const stopIfTerminal = () => {
    if (isTerminalAnswerCode(code)) {
      // 答案型码先重检：重检预算花完才由 `scheduleTerminalRecheck` 自己 stop。
      scheduleTerminalRecheck(ctx, projectId, {
        code, reason, stage, token, delays: terminalRecheckDelays(details.options ?? {}),
      })
      return true
    }
    if (code === RESOLVE_CODES.writerHeld && writerHeld >= 2) {
      stopRecovery(ctx, projectId, { state: RECOVERY_STATES.blocked, code, reason, attempt, of: total, stage })
      return true
    }
    return false
  }
  const attemptNext = () => {
    void (async () => {
      try {
        if (!wakeRetryStillApplies(projectId)) return
        attempt += 1
        const wake = await wakeOnce(ctx, projectId, null, { token })
        if (wake.woke === true) {
          appendEvent(projectId, 'textbook/hint', { text: wakeOkHintText(), woke: true })
          markRecoveredAwake(ctx, projectId, stage, currentWakeToken(projectId))
          return
        }
        reason = wake.reason
        code = wake.code ?? null
        if (code === RESOLVE_CODES.writerHeld) writerHeld += 1
        // CAS 失配：这一站已经被别的路径接着派了（token 前移）。⛔ 不再投、⛔ 不置 error、
        // ⛔ 不给那颗键——书已经有别的驱动者，这条重试链自然收工。
        if (code === LOCAL_WAKE_CODES.staleToken) {
          writeState(RECOVERY_STATES.resuming)
          ctx.logger.info(`textbook: 重启续跑放弃这一格（项目 ${projectId}）：wakeToken 已前移`)
          return
        }
        recordFailure()
        if (stopIfTerminal()) return
        const last = attempt >= total
        const delay = delayOrZero(delays, last ? total - 1 : attempt - 1)
        writeState(RECOVERY_STATES.resuming, Date.now() + delay)
        if (last) arm(delays[total - 1], giveUp)
        else arm(delays[attempt - 1], attemptNext)
      } catch (error) {
        ctx.logger.warn(`textbook: 重启后重试叫醒出错（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
      }
    })()
  }

  // 第 1 次是交办自带的唤醒，已经失败；先记账，再按节拍排下一次（或收尾）。
  try {
    writeState(RECOVERY_STATES.resuming, Date.now() + delayOrZero(delays, total <= 1 ? total - 1 : 0))
    recordFailure()
  } catch (error) {
    ctx.logger.warn(`textbook: 重启后叫醒失败记账出错（项目 ${projectId}）：${String(error instanceof Error ? error.message : error)}`)
    return
  }
  if (stopIfTerminal()) return
  if (total <= 1) arm(delayOrZero(delays, total - 1), giveUp)
  else arm(delays[0], attemptNext)
}


/** 取第 index 个退避；缺/非法按 0（只给 total<=1 的收尾格用，避免 undefined 定时器）。 */
function delayOrZero(delays, index) {
  const value = delays[index]
  return Number.isFinite(value) && value >= 0 ? value : 0
}


/**
 * 恢复一本书（2026-12-12 崩溃恢复那一轮；分支口径逐条对应票面「分支」一节）。
 *
 * ① `converting === true`：清陈旧的 `pendingStage`／`pendingGate` 后 `kick`——这一程要做的是把
 *    材料转完，⛔ 不重派设计站（spec 未测矩阵 11）。断点由 `sources[].converted` 逐份给。
 * ② 没有待办：`kick`，让状态机自己从账本重推导。
 * ③ 关卡在等拍板（`foldGate` 折出 `awaiting`）：`kick` 重挂 waiter（进程一重启，那个 Promise 必丢）；
 *    只有「没有提案」才重新交办。
 * ④ 其余站：`handoff` ＋ 「重启续跑」正文（指针仍指 `stage-brief`）。
 * ⑤ 叫不醒：先走「载回会话再叫」这一跳（`wakeAfterNoAgent`）；还不行才排退避重试。
 * ⑥ **先问「这个宿主叫得醒吗」**（2026-12-14 `retro-1214-wake/01`）：`hostWakeCapability` 为 `none`
 *    （没有会话控制面、注册表里也没有活 agent）⇒ **不交办**，只落一条能照着做的账并收工
 *    （`recordHostCannotWake`）——叫不醒的进程不该替书做主，也不该把「第 1/6 次」写进真账本。
 *
 * ⚠️ 这是一条 async 链，但**第一个 await 之前**那一段（`handoff` 的叫醒）在调用点返回前就落地：
 * 既有判据与既有调用点都按「`startupRecovery` 返回时账已经记上」读。
 */
async function resumeOne(ctx, projectId, options = {}) {
  const meta = readMeta(projectId)
  if (meta === null || meta.demo === true) return
  if (meta.status !== 'running') return
  if (meta.pause !== null && meta.pause !== undefined) {
    ctx.logger.info('[textbook-workflow] 项目处于用户暂停，重启后保持暂停不自动续跑')
    return
  }
  ctx.logger.info(`[textbook-workflow] 续跑项目 ${projectId}`)
  const token = meta.wakeToken ?? 0
  const stage = meta.pendingStage ?? null
  const gate = meta.pendingGate ?? null
  const backoff = normalizeWakeRetryBackoff(options.wakeRetryBackoffMs)

  // ① 转换中断：按 `converting` 续转换，⛔ 不重派设计站。
  if (meta.converting === true) {
    updateMeta(projectId, (state) => {
      delete state.pendingStage
      delete state.pendingGate
    })
    recordRecovery(projectId, {
      state: RECOVERY_STATES.resuming,
      token,
      attempts: 0,
      lastReason: null,
      lastCode: null,
      nextAt: null,
    })
    ctx.logger.info(`[textbook-workflow] 按转换断点续跑（项目 ${projectId}）`)
    if (isRunning(projectId) === false) void kick(ctx, projectId)
    return
  }

  // ② 没有待办：交给状态机。
  if (stage === null) {
    recordRecovery(projectId, {
      state: RECOVERY_STATES.resuming,
      token,
      attempts: 0,
      lastReason: null,
      lastCode: null,
      nextAt: null,
    })
    if (isRunning(projectId) === false) void kick(ctx, projectId)
    return
  }

  // ──  **启动恢复也要能自己走**的那一格 ────────────────────────────
  // 病（真机 2026-12-14 · `book-mxle087e`）：终检阶段正文被合法改过 ⇒ 10 章的检查记录变旧，
  // 而重审在终检那一段没有门（见 `stale-reaudit.js` 文件头）⇒ 书停在这里等「叫醒 AI」，
  // 而这条宿主上叫醒本身也在失败（`recovery.lastCode:'no-resolver'`）。所以恢复链的第一个动作
  // 必须是**机器自己能做的那一件**：把过期的章重审派出去，⛔ 不把命押在叫醒上。
  //
  // 派出去之后就 return（不再走下面那条叫醒链）：
  //   · 审计在飞，结算那一跳会 `kick` 状态机接着走（见 `actions/chapters.js` 的结算钩子）；
  //   · 叫醒失败会把书标成终态 `error`（`stopRecovery`），而那说的是「叫不醒 AI」，不是「书坏了」——
  //     机器自己已经在往前走的时候，不该被那句终态盖住。叫醒那条链归另一票（wake-resolver），
  //     ⛔ 本票不改它。
  // ⚠️ 判在**同步**那一段里问（`staleReauditPlan`：只读盘与轮次账）：本函数有一条既有不变量——
  // `startupRecovery()` 返回之前 `handoff` 的叫醒已经落地（`test-startup-recovery.mjs` 在
  // `startupRecovery()` 之后**同步**数叫醒次数）。⛔ 别为了这一格在叫醒链前面加一个 `await`。
  try {
    const plan = staleReauditPlan(projectId, meta)
    if (plan.dispatchable.length > 0) {
      recordRecovery(projectId, {
        state: RECOVERY_STATES.resuming,
        token,
        attempts: 0,
        lastReason: null,
        lastCode: null,
        nextAt: null,
      })
      const reaudit = await reauditStaleChapters(ctx, projectId, { meta, trigger: { kind: 'recovery' } })
      ctx.logger.info(`[textbook-workflow] 重启续跑：先把 ${plan.dispatchable.length} 章「正文改过、检查记录变旧」重审一遍`
        + `（第 ${plan.dispatchable.map((row) => `${row.n} 章第 ${row.round} 轮`).join('、')}；`
        + `实派 ${reaudit.dispatched.length} 路，审计交回后状态机自己接着走）：${projectId}`)
      // 真派出去才收工：一路都没派成（宿主没有小助手服务／找不到主笔的会话）⇒ **落回下面那条叫醒链**，
      // 别让「派不出去」顺带把既有行为也吞掉。
      if (reaudit.dispatched.length > 0) return
    }
  } catch (error) {
    // 内务：这一步坏了不许挡住恢复链后面那条（叫醒 AI）——它才是既有行为。
    ctx.logger.warn(`[textbook-workflow] 续跑前那一步「过期检查记录重审」出错（${projectId}）：${String(error instanceof Error ? error.message : error)}`)
  }

  // 同一 boot ＋ 同一 token 只投一次（幂等键：宿主里同一条恢复链走了两遍时别投两遍）。
  // ⚠️ 换一个 boot 或换一次交办（token 自增）都会重投——那不是要去重的重复，是设计。
  if (wakeAlreadyDelivered(meta)) {
    ctx.logger.info(`[textbook-workflow] 这一站（token ${token}）本进程已经投过，跳过重复恢复：${projectId}`)
    return
  }

  // ③ 关卡在等拍板：重挂 waiter 靠 `kick`（`runGate` 的 Promise 随进程消失）。
  if (stage === 'gate') {
    const folded = foldGate(projectId, gate)
    if (folded !== null && folded.status === 'awaiting') {
      recordRecovery(projectId, {
        state: RECOVERY_STATES.resuming,
        token,
        attempts: 0,
        lastReason: null,
        lastCode: null,
        nextAt: null,
      })
      ctx.logger.info(`[textbook-workflow] 关卡在等拍板，重挂等待：${projectId}`)
      if (isRunning(projectId) === false) void kick(ctx, projectId)
      return
    }
  }

  // ④ 其余站：先问「这个宿主叫得醒吗」，再交办（「重启续跑」正文）。
  // ⚠️ **能力判据放在交办之前**（2026-12-14 `retro-1214-wake/01`）：没有会话控制面、注册表里也没有
  // 活 agent 的进程永远叫不醒这本书——它不该替书交办。真机 2026-12-14 早上那六对
  // `stage-start` ＋「第 1/6 次」就是这么由一个叫不醒的进程写进真账本的。
  const capability = hostWakeCapability(ctx, meta.session)
  if (capability === HOST_WAKE_CAPABILITY.none) {
    // ⚠️ 一次观测不许判死：排下一次重检。
    scheduleHostRecheck(ctx, projectId, {
      stage,
      token,
      delays: normalizeWakeRetryBackoff(options.hostRecheckBackoffMs ?? HOST_RECHECK_BACKOFF_MS),
      options,
    })
    return
  }
  // ⚠️ 交办那一跳的返回值必须接住（走查 P41：原来这里不接，唤醒静默失败也报成功）。
  const instruction = restartResumeInstruction(meta, stage, gate)
  const wake = handoff(ctx, projectId, stage, gate, null, { returnWake: true, instruction })
  const deliveredToken = currentWakeToken(projectId)
  if (wake.woke === true) {
    markRecoveredAwake(ctx, projectId, stage, deliveredToken)
    return
  }
  // ⑤ 叫不醒：先试「把会话载回再叫」（最小一跳；headless 上服务缺席 ⇒ 仍是 no-agent，行为不变）。
  const retry = await wakeAfterNoAgent(ctx, projectId, wake, instruction)
  if (retry.woke === true) {
    markRecoveredAwake(ctx, projectId, stage, currentWakeToken(projectId))
    return
  }
  if (retry.code === LOCAL_WAKE_CODES.staleToken) {
    ctx.logger.info(`textbook: 重启续跑放弃这一格（项目 ${projectId}）：wakeToken 已前移`)
    return
  }
  if (isTerminalAnswerCode(retry.code)) {
    // 答案型码不再一次判死：先花重检预算，跨进程按盘上的 attempts 接着数。
    const previousAttempts = Number.isFinite(readMeta(projectId)?.recovery?.attempts) ? readMeta(projectId).recovery.attempts : 0
    const sameAsPrevious = readMeta(projectId)?.recovery?.lastCode === retry.code
    scheduleTerminalRecheck(ctx, projectId, {
      code: retry.code,
      reason: retry.reason,
      stage,
      token: deliveredToken,
      attempt: sameAsPrevious ? previousAttempts + 1 : 1,
      delays: terminalRecheckDelays(options),
      options,
    })
    return
  }
  scheduleWakeRetries(ctx, projectId, retry.reason, backoff, {
    code: retry.code ?? null,
    stage,
    token: deliveredToken,
    // 答案型码重检的注入旋钮从这里传进去（测试 map 成 0；生产不传）。
    options,
  })
}


/**
 * 启动续跑：把状态为 running 的书**逐本**重新推进（转换中断／宿主重启后自动继续）。
 *
 * 2026-12-12 崩溃恢复那一轮 起它是 async：逐本 `await`，同一本书还要过 `withBookLock`——
 * 两本书同时恢复时严格串行（它们共用一个宿主会话与一份叫醒预算，⛔ 不能互相打断）。
 * 顺序按 `meta.recovery.nextAt`（上一程排的重试时刻）再按 `updatedAt`：先到期、先动过的先跑。
 *
 * ⚠️ 枚举面＝`allProjectIds()`（registry）——⛔ 不扫盘（ADR-0056 决策 6）。
 * ⚠️ 只处理 `status === 'running'`；`awaiting-outline`／`awaiting-chapters-review`／暂停等情况
 * 自然跳过（在等用户确认，不自动续跑）。
 *
 * @param {object} ctx
 * @param {{wakeRetryBackoffMs?: number[], ids?: string[]}} [options] `ids` 只给 `startupRecovery` 用
 *   （它在**同步**的 try 里读一次注册表，好让 `REGISTRY_UNREADABLE` 仍归那条 catch）。
 * @returns {Promise<void>}
 */
export async function resumeRunning(ctx, options = {}) {
  const ids = Array.isArray(options.ids) ? options.ids : allProjectIds()
  const pending = []
  for (const id of ids) {
    try {
      const meta = readMeta(id)
      if (meta === null || meta.demo === true) continue
      if (meta.status !== 'running') continue
      if (meta.pause !== null && meta.pause !== undefined) continue
      pending.push({ id, nextAt: meta.recovery?.nextAt ?? 0, updatedAt: meta.updatedAt ?? 0 })
    } catch { /* 单本读不出不影响别的书 */ }
  }
  pending.sort((a, b) => (a.nextAt - b.nextAt) || (a.updatedAt - b.updatedAt))
  for (const { id } of pending) {
    try {
      await withBookLock(id, () => resumeOne(ctx, id, options))
    } catch (error) {
      ctx.logger.warn(`textbook: 续跑项目 ${id} 出错：${String(error instanceof Error ? error.message : error)}`)
    }
  }
}


/** 老书回填：过程记录.md 不存在时，把 timeline 全部事件补写成可读文档。 */
function backfillProcessLogs(ctx) {
  for (const id of allProjectIds()) {
    try {
      const meta = readMeta(id)
      if (meta === null || meta.demo === true) continue
      const logPath = processLogPath(id)
      if (existsSync(logPath)) continue
      const events = readEvents(id)
      if (events.length === 0) continue
      const lines = []
      for (const event of events) {
        const entry = logEntryText(event)
        if (entry === null) continue
        const time = new Date(event.time).toLocaleString('zh-CN', { hour12: false })
        lines.push(`### ${time}\n${entry}\n`)
      }
      if (lines.length > 0) {
        writeFileSync(logPath, lines.join('\n') + '\n')
        ctx.logger.info(`[textbook-workflow] 已回填过程记录：${id}`)
      }
    } catch { /* 单本书失败不影响启动 */ }
  }
}


/**
 * 重做标记：书夹里存在 .redo 时，重启后先重置（清产物 → 回源探查）再续跑。
 *
 * ⚠️ 这一步原先也是「尽力归档 ＋ 静默 catch」——**第 5 条静默点**
 * （票面完全没列，由维护者 2026-10-06 签字纳入射程）。旧产物搬不走时，下面照样把 `phase` 打回 2、
 * 清掉 `outline`、并把 `.redo` 标记移走：用户看到的是一本被「重置」过的书，而 `工作区/explore.md`
 * 原封不动躺在原位 ⇒ 下一轮 `runPhase2` 见到产物还在直接短路 ⇒ **「重启一次就悄悄放过」**。
 * 现在它走与另外五条路径**同一个**判据（`archiveWorkArtifacts`）：任一件没搬走就**整本跳过**
 * ——状态一个字不改、`.redo` 标记也留着（下次启动再试一次），并在宿主日志里点名是哪几件。
 * 这一条没有 HTTP 回包可回 409，「响」＝不推进 ＋ 标记滞留 ＋ 日志点名（用户可见的是书没被悄悄重置）。
 */
function processRedoMarks(ctx) {
  // trash 目录真实部署里由首次删书（trashProject）创建；全新安装从未删书时不存在，
  // 不先建目录则 moveAcrossDevices 的 renameSync 对缺失父目录抛 ENOENT（非 EXDEV 不降级），
  // 被外层 catch 静默吞掉 → .redo 滞留书夹，下次重启再触发一次全量重置。
  // 建目录失败（如 $DSH_HOME 不可写）不阻断启动：标记滞留由下方 move 的 catch 兜底（旧行为）。
  const trash = join(dshHome(), 'textbook', 'trash')
  try { mkdirSync(trash, { recursive: true }) } catch { /* 兜底：move 侧 catch 接管 */ }
  for (const id of allProjectIds()) {
    try {
      const dir = projectDir(id)
      const mark = join(dir, '.redo')
      if (!existsSync(mark)) continue
      const workDirPath = workDir(id)
      if (existsSync(workDirPath)) {
        // 名单是**现场枚举**出来的（与另外五条路径写死名单不同：这一步要清的正是「盘上这一堆」），
        // 归档与保留策略都交给 engine 那一份原语——本文件不再内联任何 renameSync。
        const names = readdirSync(workDirPath).filter((name) =>
          name === 'explore.md' || /^chapter-\d+\.md$/.test(name) || /^audit-\d+\.md$/.test(name)
          || name === 'book.md' || name === 'style-spec.md' || name === 'outline.md')
        const archived = archiveWorkArtifacts(id, names)
        if (archived.misses.length > 0) {
          ctx.logger.warn(`[textbook-workflow] 重置重做没有生效（${id}）：${archived.misses.join('、')} 没能归档、还留在原位；状态与 .redo 标记都保持原样，下次启动再试一次`)
          continue
        }
      }
      const meta = readMeta(id)
      if (meta !== null) {
        // 重置重做的状态改动走 updateMeta（不拿手里那份旧状态整份写回）。
        updateMeta(id, (state) => {
          state.phase = 2
          state.status = 'running'
          state.converting = false
          delete state.outline
          // 那一轮（spec 第 7 条 / 不变量 5）：全量重置**清 `pendingReviews`**——重排大纲后旧章号的意见
          // 不许拦到新章号上（意见是挂在章号上的，章号一旦重排，旧意见指向的就是另一章了）。
          // 同时清掉「全章过目已通过」的标记：这一程的全部章节都要重新写、重新过目。
          delete state.pendingReviews
          state.chaptersReviewed = false
        })
        // 重置重做把书从转换那一段整个拉回来：上一次转换留下的租约一并作废。
        clearAfkLease(id)
        try {
          appendEvent(id, 'textbook/hint', { text: '已执行「重置重做」：从读材料挑重点重新开始（材料保留）' })
        } catch { /* 账本异常忽略 */ }
      }
      // 移除标记（rmSync 在部分盘上失效，用移动代替；跨盘 EXDEV 自动降级复制+删除）。
      try {
        moveAcrossDevices(mark, join(trash, `.redo-${id}-${Date.now().toString(36)}`))
      } catch { /* 标记留着下次再处理 */ }
      ctx.logger.info(`[textbook-workflow] 已重置重做：${id}`)
    } catch { /* 单本书失败不影响启动 */ }
  }
}


/**
 * 注册工作台后端。`config` 是**可选**第二实参（既有调用约定：宿主契约闸门与探针都按两实参调插件，
 * 见 `dev/host-contract-gate/probe/standing-mount-probe.js` 的 `async apply(ctx, config)`）。
 *
 * 今天它只收一个旋钮 `startupRecoveryDelayMs`（最后那个定时器的延迟，**默认仍是 3000**）：
 * 启动恢复链本身仍是一等公民、时机仍只由 apply 定（ADR-0003 决策 2），本参数只是把那个**值**
 * 变成可注入——链上那 10 次支付（9 份文件 ＋ 一个被两个导入者各 import 一遍的链外夹具）改传 `0`
 * 之后，不再各白等 3.5 秒。生产调用点一个字都不改（不传第二实参 ⇒ 3000）。
 *
 * ⚠️ 参数名只能是 `config`／`opts`：宿主契约闸门的「动态读取」只扫 `props`／`ctx` 对象面，
 * 叫 `props` 会当场踩闸（当时的决定台账第 2 条）。
 */
export function apply(ctx, config = {}) {
  bindAnnounce(ctx)
  const midrunConfig = bindMidrunConfig(ctx, config)

  // 主 AI 上下文占用的读数口（同 `bindAnnounce` 的显式契约：只在 apply 绑一次）。
  // 数据源：宿主 `ctx.sessionProjections` 的 `contextPressure` 会话投影——与宿主输入区角标
  // 「上下文已用 51%」同一份数据；折算口径是 `domain-rules.contextOccupancyPercent`（双端共用的那一份）。
  // 快照与来源路径：`docs/reference/dsh-context-occupancy-contracts.md`。
  // ⚠️ 会话不在存里 / 投影未注册 / 投影值不完整 → null（读不到），
  // 领任务说明那一句就整句不出现。
  bindContextOccupancy((sessionId) => {
    const session = ctx.sessions.get(sessionId)
    if (session === undefined || session === null) return null
    // ⚠️ 一定读 `snapshot()`（wire 视图），**不读 `stateOf()`**：后者给的是投影
    // 单位的**内部折叠态**（`surfaceTokens` / `sampledSurfaceTokens`），而 `projectedTokens` 是在 `wire.view`
    // 里现算的。读内部态会静默回退到 `pressureTokens`，给出一个与宿主输入区角标
    // **不同口径**的数字（角标走 `projectedTokens`）——那正是本仓在治的病：同一件事两套数。
    const cut = ctx.sessionProjections.snapshot(session, ['contextPressure'])
    return contextOccupancyPercent(cut.values.contextPressure)
  })
  // 自动跑期间 AI 的提问不等人（commit a777af26）：机器按宿主提问协议自带的「跳过」结算，
  // 并落一条账——判定与落账都在 `afkQuestionSkip()` 那一处（⛔ 不在本文件另写一份）。
  // ⚠️ `global` 与 `prepend` 都是必须的：`ask()` 派发时带了 agent 作用域的 `thisArg`
  //    （`scopeTarget(agent, agent)`），非 global 的 listener 会被上下文过滤掉；prepend 保证
  //    抢在宿主的浏览器转发之前。命中时**不调 next()**：waterfall 里那就是掐断后面的链。
  // ⚠️ 这一路任何异常都 `next()` 放行、只 warn：守卫坏了只退回「把卡交给浏览器」，
  //    ⛔ 不许把所有人的提问弄坏。
  ctx.effect(() => ctx.on('user-questions/request', (request, next) => {
    try {
      const skipped = afkQuestionSkip(request)
      if (skipped !== null) return skipped
    } catch (error) {
      ctx.logger.warn(`[textbook-workflow] 自动跑提问守卫出错，照常把卡交给浏览器：${String(error instanceof Error ? error.message : error)}`)
    }
    return next()
  }, { global: true, prepend: true }), 'textbook: afk question passthrough')
  // 写章途中中断通道：观察目标子会话的 durable 事件（user/message ⇒ claimedAt；
  // assistant/message 的 MIDRUN_ACK:<batchId> ⇒ ackedAt）。必须 {global:true} 才收得到
  // 子代理会话的事件；并按 session id 在最前置过滤（见 observeMidrunSessionEvent）。
  ctx.effect(() => ctx.on('session/event', (session, event) => {
    try {
      observeMidrunSessionEvent(ctx, session, event)
    } catch (error) {
      ctx.logger.warn(`[textbook-workflow] 中途引导事件观察出错：${String(error instanceof Error ? error.message : error)}`)
    }
    // AFK 下主 AI 拿到派单后没动手就结束了本轮 ⇒ 按既有 wakeMainAI 再叫一次（有界）。
    // 与上一条同一个监听器：两条都先按 session id 过滤，且各自的 try/catch 互不拖累。
    try {
      observeAfkNoActionTurnEnd(ctx, session, event)
    } catch (error) {
      ctx.logger.warn(`[textbook-workflow] AFK 末轮未动作观察出错：${String(error instanceof Error ? error.message : error)}`)
    }
  }, { global: true }), 'textbook: midrun session observer')
  // 周期清扫：推进超时未 ack 的重投与其后的排队批次；节拍由 apply config 注入。
  ctx.effect(() => {
    const timer = setInterval(() => {
      void sweepMidrun(ctx).catch((error) => {
        ctx.logger.warn(`[textbook-workflow] 中途引导周期清扫出错：${String(error instanceof Error ? error.message : error)}`)
      })
    }, midrunConfig.sweepIntervalMs)
    if (typeof timer.unref === 'function') timer.unref()
    return () => clearInterval(timer)
  }, 'textbook: midrun sweep')
  // ── 十条工作台路由：**一份表、两个载体**（2026-12-13 起）──
  //
  // 表是唯一的：同一个 handler 既挂在宿主的 HTTP 面上（浏览器走这条），也挂在下面那个
  // **进程内 transport** 上（`agent-tool` 走这条）。两条路走的是**同一份行为**，不是两份实现。
  //
  // ⚠️ 路由的 `auth` 策略**一个字都不改**（`register` 不给 `auth` ⇒ 宿主默认 `required`）：
  // 0.2.2 起 WebServer 默认要求认证，免凭据要显式写 `anonymous`——本仓**不声明匿名、也不自造
  // 凭据头**。进程内调用不经过 HTTP，所以它们天然不受那道围栏约束；
  // 上游的方向见升级指南 `docs/upgrade-guide/v0.2.2-rc.2/connection-page-peer/guide.zh.md` §迁移 3。
  const routes = [
    { path: '/textbook/projects', handler: handleProjects, label: 'textbook: projects route' },
    { path: '/textbook/events', handler: handleEvents, label: 'textbook: events route' },
    { path: '/textbook/process', handler: (req, res) => handleProcess(ctx, req, res), label: 'textbook: process route' },
    { path: '/textbook/action', handler: (req, res) => handleAction(ctx, req, res), label: 'textbook: action route' },
    { path: '/textbook/upload', handler: (req, res) => handleUpload(ctx, req, res), label: 'textbook: upload route' },
    { path: '/textbook/work', handler: handleWork, label: 'textbook: work route' },
    { path: '/textbook/file', handler: handleFile, label: 'textbook: file route' },
    { path: '/textbook/download', handler: handleDownload, label: 'textbook: download route' },
    { path: '/textbook/settings', handler: handleSettings, label: 'textbook: settings route' },
    { path: '/textbook/question', handler: handleQuestion, label: 'textbook: question route' },
  ]
  for (const route of routes) {
    ctx.effect(() => ctx.webServer.register({ kind: 'exact', path: route.path, handler: route.handler }), route.label)
  }
  // 进程内的那一个载体：`agent-tool` 用 `ctx.get('textbookApi')?.transport` 取它（可选服务，
  // ⛔ 不进 `inject`——进了 inject，工具有可能在服务没就绪时整行消失，与 `webApp` 同一条纪律）。
  // 0.2.2 或不支持 `provide` 的宿主（含单测里的假 ctx）上不提供 ⇒ 工具回落到 `fetch`。
  if (typeof ctx.provide === 'function') {
    ctx.provide('textbookApi', { transport: createInProcessTransport(routes) })
  }
  ctx.logger.info('[textbook-workflow] 造书工作台后端已加载（步骤5：六阶段状态机）')
  // 宿主重启后延迟走启动恢复链（三步顺序见 startupRecovery；这里只定时机）。
  // 延迟值是**可注入的**（`config.startupRecoveryDelayMs`，默认 3000ms＝生产行为逐字不变）：
  // 测试传 `0` 把这次「游离的恢复」在场景开跑前烧完，不用再各等 3.5 秒。
  // ⚠️ `??` 而不是 `||`：传 `0` 是**有意义的一格**（立刻走），不能被当成缺省。
  const startupRecoveryDelayMs = config.startupRecoveryDelayMs ?? 3000
  // 叫醒重试节拍也可注入（commit bc7d29d8）：测试把 [1s,3s,9s] map 成 0 注入，
  // 不传就是生产常量（行为逐字不变）。
  const wakeRetryBackoffMs = config.wakeRetryBackoffMs
  setTimeout(() => {
    startupRecovery(ctx, wakeRetryBackoffMs === undefined ? {} : { wakeRetryBackoffMs })
  }, startupRecoveryDelayMs)
}
