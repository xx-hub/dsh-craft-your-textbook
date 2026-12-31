/**
 * AFK 的**代拍**：机器在每个确认点上按那颗键（口径的权威出处＝
 * `ADR-0049` 决策 3／5／8／9 与 `.scratch/afk/spec.md` 决定 2／3／4）。
 *
 * ## 一句话
 *
 * 检查一条不放松，**只换「谁按那颗键」**：有机器硬闸的站跑完既有校验全过才落「通过」；
 * 没有硬闸的站（站 3 与三关）走**跳过**通路记成「已声明免验」（按用户的自动跑设定，
 * 这一站不需要人判），⛔ 不落 `approved:true`，也⛔ 不说「未验、日后再补」。
 *
 * ## 为什么是这一个模块（而不是十来个调用点各写一份）
 *
 * 票面第 1 条明写「一条统一入口，⛔ 不许十处各写一遍」。所以这里只做三件事：
 *   ① {@link stationOf} 由 `meta` 折出「此刻停在哪一站」（**唯一一处**站号推导）；
 *   ② 每站一个 `take*` 小函数，只做「跑既有硬闸 → 落一份结论件 → 调既有推进动作」；
 *   ③ 落账形状只在 {@link recordAfk} 一处拼（`autoSkipped` ＋ `skipReason` 的两个取值）。
 *
 * ## 两个检查点（为什么必须有第二个）
 *
 * 站 2／3／7／8／9／10／11 的「等」都落在 `meta.status` 的 `awaiting-*` 上 ⇒ 引擎的
 * `runLoop` 每一轮读 meta 时就能接管（检查点 A）。
 * **三关不是**：`runGate` 是 `await waitForGateDecision(...)` 挂在一个 Promise 上，`meta.status`
 * 仍是 `running` ⇒ `runLoop` 的早退/接管分支那一轮根本轮不到它（检查点 B，在 `runGate` 里）。
 *
 * 引擎**不 import 本模块**（`engine.js` 与动作层互相 import 会成环）：它只存一个
 * {@link setAfkTakeoverHook} 塞进去的函数，`src/workflow.js` 在装配时把本模块接进去。
 *
 * ## 为什么不会改到非 AFK 的书
 *
 * 两个检查点的条件都是 `afkOn(meta) === true`（缺这一格＝关，当时的默认）。
 * 关着时是**纯 no-op**：不写 meta、不记账、不落结论件、不改控制流。判据 4 要的就是这个。
 *
 * ## ⚠️ 本模块的枚举面比现实窄在哪里（`AGENTS.md` 窄处纪律）
 *
 * · **演示书不接管**（`meta.demo === true` 时两个检查点都跳过）：演示通道本来就由
 *   `demoStep` 自动推进，AFK 在它身上没有意义，硬接还会与演示支的置态撞车。这是**有意的窄**，
 *   不是漏写——代价是「演示书跑通整条 AFK」这条上线判据（ADR 决策 13 ①）**本版不成立**。
 * · 站 8 那一站的硬闸只到 `goldArtifactProblems`（正文／写作规范／检查记录三件在盘且非空）；
 *   「审计 `passed`」那一半没有单独接（它由 `audit-submit` 在交工那一刻验过、`goldArtifactProblems`
 *   只判在不在）。⇒ 代拍在站 8 判的是**件在不在**，不冒充「审计内容对」。
 * · 站 11 的硬闸**完全交给 `final-approve` 自己**（那一支当场重跑 `runQualityChecks` ＋
 *   `finalDeliveryProblems`，红了 409）——本模块⛔ 不预先判一遍（预判一遍就是第二份口径）。
 */
import { isPlainObject } from '../plain-object.js'
import {
  advance,
  appendEvent,
  contract,
  exploreArtifactProblems,
  goldArtifactProblems,
  goldDraftVersionOf,
  goldN,
  handoffAndDrive,
  isRunning,
  kick,
  outlineArtifactProblems,
  readEvents,
  readMeta,
  // 提问守卫要按会话找「哪本书开着自动跑」——索引只有 registry 那一份（`listProjects`），
  // ⛔ 不在本文件另扫一遍书夹。
  listProjects,
  resolveGateDecision,
  updateMeta,
  // 站 11 的机器回修：把成品按各章正文重拼（与最后一次拼装同一份实现），以及把「修不动了」交给主笔。
  refreshBookAfterChapterAssemble,
  wakeMainAI,
  // 那一轮（`spec.md` D15）：站 7 不因选卡停下——组合的读点、验六条 ＋ 渲染
  // （与 `stage-submit(outline)` **同一份**实现）、以及那个**唯一写点**都从 engine 取，
  // ⛔ 本文件不另写一份判据、也不自己拼 07 的形状。
  readCompositionValues,
  prepareOutlineComposition,
  saveOutlineComposition,
  writeSelectionRecord,
  // ADR-0067：第 3 关代拍也要把提案里的 `values.chapters`／`values.volumes` 盖进 06.json——
  // 拍板那一刻的「已批架构」只有这一份，下游大纲对账读它。
  foldGate,
} from './engine.js'
// 书夹相对路径与人读的站名都从 `domain-rules` 取（它才是这些派生名的单一出处；
// engine 不转出它们，⛔ 也不在引擎里加转出——那不是本票的活）。
import { chapterRel, gateHuman } from '../domain-rules.js'
import { CHECKING_DECISION_NEXT_STEP, CHECKING_STOP_TITLE, checkingStopTextOf } from './checking-readings.js'
import {
  STATION_EXPLORE,
  STATION_EXPLORE_BODY_REL,
  STATION_GOALS,
  STATION_GOALS_TITLE,
  STATION_OF_GATE,
  decisionApproved,
  readStationDecision,
  recordStationDecision,
} from './decision-record.js'
import { readGoalDocOnDisk } from './goal-doc.js'
import {
  AFK_NO_JUDGE_REASON,
  AFK_SKIP_REASON,
  afkOn,
  afkPresetOf,
  afkPresetProblems,
  readFormAssetTexts,
  replaceAfkPresetForm,
} from './afk.js'
// 体式「落得了地吗」的判法只有一份（`form-asset.js` 的纯叶子）；⛔ 本文件不另拼一份支持矩阵。
import { formSelectionProblems, isFormAssetSlug } from '../form-asset.js'
// 文海拾贝选材轴（ADR-0070 决策 1／2）：AFK 预选后知识点图就绪即自动判簇；失败停 AFK。
import { selectionOf, selectionRecordProblems, selectionPickFromOutput } from './selection-axis.js'
import { readCoverageCollection } from './knowledge-map-exclusions.js'
import { EXCERPT_PICK_KIND } from './dispatch-assembly.js'
// 四条停的条件、停在哪一档、怎么回来——**这套东西的唯一实现在 `afk-stop.js`**，
// 本文件只把「该停的那一刻」交给它（⛔ 不各写一份「停」的形状；`stopAfk` 也不再本地定义）。
import { AFK_REJECT_LIMIT, AFK_STOP_SHAPE, guardAfk, recordAfkReject, stopAfk, subagentActivity } from './afk-stop.js'
// 九个停点的**预算唯一出处**：机器自己往下走几步、每一次落哪条账、停的时候怎么说（`afk-escape.js`）。
import { AFK_ESCAPE, afkEscapeReading, afkEscapeStopReason, spendAfkEscape } from './afk-escape.js'
import { afkCalibratedTargets, applyTargetWords, stationNineProposalFile } from './gold-targets.js'
// 站号推导搬进 `station-route.js`（站路由视图那一份的唯一来源）。
// 本文件仍**再导出**它，保持旧导入面（仓内只有它自己用；`src/ui/afk-surface.js` 只是注释提到）。
import { stationOf } from './station-route.js'
import { effectiveWaitOf, remainingTrialMs } from './deadline.js'

export { stationOf }

/**
 * 「同一站驳回次数越限」之后，机器**隔多久再自己看一次**（毫秒）。
 *
 * 为什么要有这个延迟：那一站的缺件大多是异步长出来的（审计记录、写作规范、分片拼章），
 * 立刻重试只会把同一份没有变化的盘再读一遍、白烧一次预算。30 秒是「一次小助手交工／一次拼装」
 * 的量级；取值只住这里，判据从这枚常量读（⛔ 不写第二份）。
 */
export const AFK_RETRY_DELAY_MS = 30 * 1000

/**
 * 已经在等下一眼的书（一册一个定时器）：同一本书不叠第二个定时器（叠了就是同一时刻推两趟状态机）。
 * `unref()`：进程退出不等它（关服务器不该被一个 30 秒的重看挂住）。
 */
const afkRetryTimers = new Map()

/**
 * 排一次「隔一会儿再自己看一次」（到点先问 `afkOn`，关了就什么都不做）。
 *
 * ⚠️ 只在**同一站驳回越限**那一支用（预算由 `afk-escape.js` 的 `STATION_RETRY` 管）。
 *
 * @param {object} ctx
 * @param {string} projectId
 */
function scheduleAfkRetry(ctx, projectId) {
  if (afkRetryTimers.has(projectId)) return
  const wait = effectiveWaitOf(AFK_RETRY_DELAY_MS)
  // 预算已到：不再排「再看一次」（campaign 由外层收口，产品不另造一个停手动作）。
  if (wait.cappedBy === 'deadline' && wait.ms <= 0) return
  const timer = setTimeout(() => {
    afkRetryTimers.delete(projectId)
    try {
      const remaining = remainingTrialMs()
      if (remaining !== null && remaining <= 0) return
      const now = readMeta(projectId)
      if (now === null || !afkOn(now) || now.demo === true) return
      // `kick` 不幂等：已经在跑的那一趟会自己走到检查点，这里只补「没人跑」的那一刻。
      if (isRunning(projectId) === false) void kick(ctx, projectId)
    } catch { /* 推不动就等下一次事件（下一次动作/结算还会来） */ }
  }, wait.ms)
  if (typeof timer?.unref === 'function') timer.unref()
  afkRetryTimers.set(projectId, timer)
}

/**
 * AFK 落一份结论件——**唯一的形状拼法**（第 2 条）。
 *
 * 两种落法（spec 决定 4）**必须分得开**：
 * | 落法 | `approved` | `skipReason` |
 * | --- | --- | --- |
 * | 机器硬闸过了 | `true` | {@link AFK_SKIP_REASON} |
 * | 无硬闸、记未验 | `false` | {@link AFK_NO_JUDGE_REASON} |
 *
 * ⚠️ **不手塞 `decidedBy`**：`recordStationDecision` 在没有人类动作事件时会**自己**降级成
 * `machine` ＋ `autoSkipped`。手塞 `decidedBy:'machine'` 等于把降级判据架空（第 4 条明令禁止）。
 * 这里只显式给 `autoSkipped` ＋ `skipReason`——它们是「为什么不是人拍的」那一半。
 *
 * @param {string} projectId
 * @param {number} station
 * @param {object} payload
 * @param {boolean} payload.approved
 * @param {string[]} [payload.reasons]
 * @param {{file: string, version: number|null}|null} [payload.proposal]
 * @param {string} [payload.title]
 * @param {object} [payload.values] 拍板这一刻要盖进结论件的结构化值（ADR-0067：站 6 的
 *   `values.chapters`／`values.volumes`）。`undefined` ⇒ 结论件不长 `values` 键（⛔ 不填 `{}` 占位）。
 * @returns {object} 落盘那一份
 */
export function recordAfk(projectId, station, { approved, reasons = [], proposal = null, title, values }) {
  const skipReason = approved === true ? AFK_SKIP_REASON : AFK_NO_JUDGE_REASON
  return recordStationDecision(projectId, station, {
    approved: approved === true,
    autoSkipped: true,
    skipReason,
    ...(typeof title === 'string' && title !== '' ? { title } : {}),
    reasons,
    proposal,
    ...(values === undefined ? {} : { values }),
  }).record
}

/**
 * 「记成已声明免验」的那一半：结论件 ＋ `meta.skippedSteps` ＋ 一条人读的账（**三件一起**，缺一件
 * 交付清单里就看不见它）。
 *
 * 2026-12-14 维护者裁决：「AFK 代拍跳过的那 3 个关口，**就算它们不需要人判**。」
 * ⇒ 这一档记的不再是「未知、日后再补」，而是「按用户的『上传后自动跑完』设定，这一站不需要人判」：
 *   · `verdict` 写 `'not-applicable'`（与交付面那一档同名），⛔ 不写 `'unknown'`（那是「未知待补」）；
 *   · **⛔ 不再写 `makeupAt`**：那句「在拍板卡上把这一站补拍一次即可」对 AFK 跳过的那一站做不到
 *     ——它不占焦点区（`view-rules.gateWaitsForHuman` 把 `skipped` 排除在外），拍板卡不会为它挂键。
 *     真要补验的写点另开票。
 * ⚠️ **老记录不迁移**：盘上那些 `verdict:'unknown'` ＋ `makeupAt` 的记录一个字不动，
 * 读侧只认 `by:'afk'`（`domain-rules.skipStepKindOf`）重新定性。
 *
 * ⚠️ `by` 写 `'afk'` —— **⛔ 不是 `'user'`**。HTTP 那条 `skip-step` 仍然写 `user`（那颗键
 * `agentCallable: false`，只有人能按，账上那句是机器保证的真话）；AFK 走同一份**形状**、
 * 但来源不同，所以取值域扩成 `user` ／ `afk`（第 3 条）。
 *
 * @param {string} projectId
 * @param {object} input
 * @param {string} input.step 记在 `meta.skippedSteps` 里的步名（`station-3` ／ `gate-N`）
 * @param {string} input.label 人话（交付清单与账本都印它）
 * @param {string} input.why 为什么这一站不等人判（进账本那一句）
 */
export function markUnverified(projectId, { step, label, why }) {
  const record = {
    step,
    label,
    at: Date.now(),
    by: 'afk',
    // 「已声明免验」那一档（`domain-rules.NON_BLOCKING_CHECK_STATES` 里同一族）。
    verdict: 'not-applicable',
  }
  updateMeta(projectId, (state) => {
    state.skippedSteps = [...(state.skippedSteps ?? []).filter((s) => s?.step !== step), record]
  })
  appendEvent(projectId, 'textbook/hint', {
    text: `⏭ ${why}：按你的「上传后自动跑完」设定，这一站不需要人判（已声明免验、机器代拍）；`
      + '交付与最后检查的清单里会逐条列着它，不算「未验」、也不会被算进「已通过」。',
    skip: record,
  })
  return record
}

/** 下一次接管前先看一眼「有没有状态机已经在跑」（`kick` 不幂等，见 `engine.js` 的 `runners`）。 */
function driveOrContinue(ctx, projectId) {
  if (isRunning(projectId) === false) void kick(ctx, projectId)
}

/**
 * 站 2：探查。硬闸＝`exploreArtifactProblems`（与放行那一跳**同一份**判据）。
 *
 * @returns {'done'|'blocked'} `blocked` ＝ 硬闸没过，**不落通过**（书留在 `awaiting-explore` 等人）。
 */
async function takeExplore(ctx, projectId, meta, actChapters) {
  const problems = exploreArtifactProblems(projectId, meta).problems
  if (problems.length > 0) {
    const reason = `探查产物还没齐（${problems.join('；')}）`
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 2 站 · AI 读得对不对」停住：${reason}。`
        + '机器没替你判这一站，等它齐了会自动接着走；想自己看就点这一屏的卡。',
    })
    return { blocked: reason }
  }
  // 文海拾贝：图就绪后自动判簇（失败停 AFK、不改回整本）；判簇记录成立后才继续确认站 2。
  if (selectionOf(meta) === 'excerpt') {
    const picked = await ensureAfkExcerptPick(ctx, projectId, meta, actChapters)
    if (picked === 'stopped') return 'stopped'
  }
  const exValues = undefined
  updateMeta(projectId, (state) => {
    state.exploreConfirmed = true
    state.status = 'running'
    state.pendingStage = null
    state.pendingGate = null
    delete state.exploreRedoNote
    delete state.exploreRedoCount
  })
  appendEvent(projectId, 'textbook/hint', { text: '✅ 探查结果已确认，开始拟「学完能做到什么」。' })
  recordAfk(projectId, STATION_EXPLORE, {
    approved: true,
    reasons: ['自动跑：探查产物齐备（机器硬闸全过）'],
    proposal: { file: STATION_EXPLORE_BODY_REL, version: null },
    ...(exValues === undefined ? {} : { values: exValues }),
  })
  handoffAndDrive(ctx, projectId, 'goal', null, '拟「学完能做到什么」之前')
  return 'done'
}

/**
 * 站 3：学习目标。**没有实质硬闸**（只有「目标件在盘」这一条形状闸）⇒ 记成「已声明免验」
 * （2026-12-14 维护者裁决：这一站不需要人判）。
 *
 * ⚠️ 那份结论件**必须落**（`approved:false` ＋ `skipReason:'afk-no-judge'`）：站 4 的
 * `stationPointer` 读的是站 3 的结论件，缺件就硬停（`upstreamGateSkipped` 只对关卡站生效，
 * 站 3 不是关卡站）⇒ 不落这份件等于把下游焊死。
 */
function takeGoals(ctx, projectId, meta) {
  const onDisk = readGoalDocOnDisk(projectId)
  if (onDisk.version === 0) {
    const reason = '目标件还没写出来（`工作区/目标-vM.md` 一族不在盘上）'
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 3 站 · 学完能做到什么」停住：${reason}。等它写出来就会自动接着走。`,
    })
    return { blocked: reason }
  }
  updateMeta(projectId, (state) => { state.goalDocVersion = onDisk.version })
  recordAfk(projectId, STATION_GOALS, {
    approved: false,
    title: STATION_GOALS_TITLE,
    reasons: ['自动跑：这一站没有机器硬闸；按你的「上传后自动跑完」设定不等人判（已声明免验）'],
    proposal: { file: onDisk.rel ?? `工作区/目标-v${onDisk.version}.md`, version: onDisk.version },
  })
  markUnverified(projectId, {
    step: 'station-3',
    label: '学完能做到什么',
    why: '自动跑代拍了「学完能做到什么」',
  })
  advance(projectId, 2, 3)
  driveOrContinue(ctx, projectId)
  return 'done'
}

/**
 * 站 1 预选的体裁**此刻落不了地**时，从体式库里挑一个落得了地的（确定性：slug 升序第一个）。
 *
 * ⚠️ 只判「这份体式在这个 route × selection 下站不站得住」（`formSelectionProblems` 那一份），
 * ⛔ 不判「哪个体裁更好」——那是人的事，机器只负责让书不因为一份坏体式停在半路。
 *
 * @param {{route?: string, selection?: string, form?: string}} values 预选三组值
 * @param {Map<string,string>|object} texts 体式全文表（`readFormAssetTexts()`）
 * @returns {string|null}
 */
function landableFormFor(values, texts) {
  const slugs = texts instanceof Map ? [...texts.keys()] : Object.keys(texts ?? {})
  for (const slug of slugs.filter((name) => isFormAssetSlug(name)).sort()) {
    if (slug === values?.form) continue
    const problems = formSelectionProblems({ form: slug }, {
      route: values?.route,
      selection: values?.selection,
      texts,
    })
    if (problems.length === 0) return slug
  }
  return null
}

/**
 * 预选落实没过时的**机器代选**。
 *
 * 两档分得开（取证过，不靠匹配报错文案）：
 *   · **预选的体式自己落不了地**（`afkPresetProblems` 有话说）⇒ 机器从体式库里换一个能落地的
 *     （预算 `PRESET_RESELECT` 管次数，落账在 `spendAfkEscape`）；`form` 非空＝换成了。
 *   · **体式本身没问题**（那 409 只能是「提案里写了另一个体式」——`actions/gates.js` 那条不变量）
 *     ⇒ 机器**不改用户的值**，交回调用方按「未验 ＋ 记账 ＋ 不停」处置。
 *
 * @returns {{form: string|null, why: string}}
 */
function autoReselectPresetForm(projectId, meta) {
  const preset = afkPresetOf(meta)
  if (preset === null) return { form: null, why: '这本书没有可落实的预选' }
  const texts = readFormAssetTexts()
  const ownProblems = afkPresetProblems(preset.values, { texts })
  if (ownProblems.length === 0) {
    return { form: null, why: '预选的体裁本身能落地（这次没过是提案与它冲突，机器不替你改主意）' }
  }
  const alt = landableFormFor(preset.values, texts)
  if (alt === null) return { form: null, why: '体式库里没有落得了地的替代' }
  const spend = spendAfkEscape(projectId, AFK_ESCAPE.PRESET_RESELECT, {
    scope: '5',
    what: `把站 1 预选的体裁从「${preset.values.form}」换成「${alt}」`,
    detail: ownProblems.join('；'),
  })
  if (spend.allowed !== true) {
    return { form: null, why: `这一类自动兜底已经用过 ${spend.used} 次（上限 ${spend.budget} 次）` }
  }
  const written = replaceAfkPresetForm(projectId, alt, {
    from: preset.values.form,
    why: ownProblems.join('；'),
  })
  if (written === null) return { form: null, why: '预选那一格写不进去（形状坏）' }
  return { form: alt, why: ownProblems.join('；') }
}

/**
 * 站 4／5／6：三关。**没有任何质量判据** ⇒ 记成「已声明免验」（2026-12-14 维护者裁决：按用户的
 * 「上传后自动跑完」设定，这三关不需要人判），并让 `runGate` 按 `stepSkipped` 越过这一关
 * （返回第三态 `'skipped'`，⛔ 不记成 approved）。
 *
 * **例外只有第 2 关（站 5）的那一格**（预选面那一轮）：预选带了体裁 ⇒ 按预选**落实**，
 * 不再记「未验」。落实走的是 `gate-decide` 那条既有写点（`presetLanding` 例外，理由写在那一段）：
 * 只有它同时管着 `gate-decision` 账、起点包重匹配与「补验」清理。⛔ 本文件不自己再写一份
 * `工作区/决策/05.json`（写点是 `recordStationDecision` 那一处）。
 *
 * 「做不到就停」**后来不再成立**：预选那一份在落地时不再成立
 * （文件没了／矩阵变了）⇒ 机器先从体式库换一个落得了地的（有界、落账）；换不动才退回
 * 「记未验 ＋ 记账 ＋ 不停」（见 {@link autoReselectPresetForm}）。⛔ 不静默改值。
 *
 * @returns {Promise<'done'>} `done` ＝「已接管，调用方该 continue」。
 */
async function takeGate(ctx, projectId, gate, version, actGates, meta) {
  const station = STATION_OF_GATE[String(gate)]
  if (station === undefined) return { blocked: `第 ${gate} 关认不出站号` }
  const preset = station === 5 ? afkPresetOf(meta) : null
  const presetForm = typeof preset?.values?.form === 'string' ? preset.values.form : ''
  if (station === 5 && presetForm !== '') {
    const decide = (form) => actGates({
      ctx,
      action: 'gate-decide',
      sessionId: meta.session,
      project: projectId,
      body: {
        gate,
        version,
        approved: true,
        // 唯一的例外旗标（见 `actions/gates.js` 那一支的注释）：这不是 AI 自己拍板，
        // 是「按用户上传前选好的体裁落实」。
        afkPreset: true,
        reasons: [`自动跑：按站 1 预选的体裁「${form}」落实`],
      },
      humanEvent: null,
    })
    let reply = await decide(presetForm)
    if (reply?.json?.ok !== true) {
      // ── 预选落不了地**不是停点**，先让机器自己换一个落得了地的 ──────
      // 取证：这条 409 只有两种来源（`actions/gates.js` 那一支）——体式自己坏／支持矩阵不成立，
      // 以及提案里写了**另一个**体式。前者可以机器代选（体式库里有落得了地的），后者机器不能
      // 替用户改主意（那是「拍板即锁」的值）⇒ 只有前者自动，后者退回「记未验 ＋ 记账 ＋ 不停」。
      const reason = String(reply?.json?.error ?? '预选落实没过')
      const retry = autoReselectPresetForm(projectId, meta)
      if (retry.form !== null) {
        reply = await decide(retry.form)
        if (reply?.json?.ok === true) return 'done'
      }
      // 换不动（体式库里没有能落地的／提案与预选冲突）⇒ **退回站 1 重选并记账，⛔ 不静默停**：
      // 这一关按「没有机器硬闸」那一档记（与站 3／三关同一条口径），书继续往下走。
      // ⚠️ 预选那一格**不改**（用户的声明原样留着）：读侧仍看得到他选的是什么、以及为什么没落地。
      recordAfk(projectId, station, {
        approved: false,
        reasons: [
          `自动跑：站 1 预选的体裁「${presetForm}」此刻落不了地（${reason}）`,
          retry.form === null ? '体式库里没有能落地的替代' : `机器代选「${retry.form}」也没落地`,
          '按「没有机器硬闸」记成未验，交回你重选（这一关不需要你点键就能继续）',
        ],
        proposal: { file: `工作区/方案/关卡${gate}-v${version}.md`, version },
      })
      markUnverified(projectId, {
        step: `gate-${gate}`,
        label: gateHuman(gate),
        why: `自动跑代拍了「${gateHuman(gate)}」（预选的体裁落不了地）`,
      })
      appendEvent(projectId, 'textbook/hint', {
        text: `⏭ 站 1 预选的体裁「${presetForm}」在这台机器上落不了地（${reason}）；`
          + '机器没有替你换一个（体式是拍板即锁的值），这一关按「未验」记下、书继续往下走。'
          + '想换成你满意的体裁：停掉自动跑，回站 1 重选一次再开。',
        presetLandingFailed: { station, gate, form: presetForm, reason, fellBack: true },
      })
      // 兑现这一趟 `runGate` 的等待（与 `recordAfk` 那一支同一条兑现口径）。
      resolveGateDecision(projectId, gate, version)
      return 'done'
    }
    return 'done'
  }
  // ADR-0067：站 6（第 3 关）的「已批架构」在提案里——代拍虽记「未验」，仍要把
  // `values.chapters`／`values.volumes` 原样盖进 06.json；否则下游大纲对账读不到拍板值，
  // AFK 书就退化成「没有架构可对」。⛔ 不在这里替它编值（读不到就不长 `values`）。
  const stampedValues = station === 6 ? foldGate(projectId, String(gate))?.values : undefined
  recordAfk(projectId, station, {
    approved: false,
    reasons: [`自动跑：第 ${gate} 关没有机器硬闸；按你的「上传后自动跑完」设定不等人判（已声明免验）`],
    proposal: { file: `工作区/方案/关卡${gate}-v${version}.md`, version },
    ...(isPlainObject(stampedValues) ? { values: stampedValues } : {}),
  })
  markUnverified(projectId, {
    step: `gate-${gate}`,
    label: gateHuman(gate),
    why: `自动跑代拍了「${gateHuman(gate)}」`,
  })
  // 兑现这一趟 `runGate` 的等待（与 `gates.js` 的 `skip-step` 同一条兑现口径）。
  resolveGateDecision(projectId, gate, version)
  return 'done'
}

/** 站 7 选卡：同一本书最多派几路。第一次算一路，坏结果只**重派一次** ⇒ 两路都不过才停。 */
export const AFK_PATTERN_SELECT_ATTEMPTS = 2

/**
 * 等选卡小助手交回那份 JSON 的上限（毫秒）。超时按「这一路没交」处理（重派／停）——
 * 它不是小助手寿命，只是「这一趟 AFK 还等不等它」。取值比 `AFK_GOLD_AUDIT_GRACE_MS` 宽得多：
 * 选卡要读三十来张卡的两句，是真正跑一段活。
 */
export const AFK_PATTERN_SELECT_WAIT_MS = 30 * 60 * 1000

/** 等判簇小助手交回严格 JSON 的上限（毫秒）；与选卡同档（读知识点图做深度判断，是一段真活）。 */
export const AFK_EXCERPT_PICK_WAIT_MS = 30 * 60 * 1000

/**
 * AFK 下的自动判簇（ADR-0070 决策 1／2）：`selection=excerpt` 且图就绪（站 2 可确认）时，
 * 选材记录缺失／不成立 ⇒ 派一路 `excerpt-pick` 等它交回严格 JSON、机器校验后原子落盘。
 * 派不出去／超时／交回不合法 ⇒ **停 AFK 等人**（⛔ 不静默改回整本）。
 *
 * @returns {Promise<'done'|'stopped'>}
 */
async function ensureAfkExcerptPick(ctx, projectId, meta, actChapters) {
  const stop = (reason) => {
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 2 站 · AI 读得对不对」停住：选材判簇失败——${reason}。`
        + '机器没有把选材改回整本；等你处置（重挑一簇，或把选材切回整本）再继续。',
    })
    stopAfk(projectId, { station: 2, reason, shape: AFK_STOP_SHAPE.AWAIT })
    return 'stopped'
  }
  const collection = readCoverageCollection(projectId)
  if (collection.selection !== 'excerpt') return 'done'
  if (collection.selectionProblems.length === 0) return 'done'
  if (typeof actChapters !== 'function') return stop('没有 chapters 动作族，选材判簇派不出去')
  let reply
  try {
    reply = await actChapters({
      ctx,
      action: 'agent-assign',
      sessionId: meta.session,
      project: projectId,
      body: { dispatchKind: EXCERPT_PICK_KIND },
      humanEvent: null,
    })
  } catch (error) {
    return stop(String(error instanceof Error ? error.message : error))
  }
  if (reply?.json?.ok !== true) return stop(String(reply?.json?.error ?? '选材判簇派单没发出去'))
  if (reply.result === undefined || reply.result === null) {
    return stop('宿主没给判簇 AI 的结算结果（拿不到这一路的 output）')
  }
  const wait = effectiveWaitOf(AFK_EXCERPT_PICK_WAIT_MS)
  const settled = await settleWithin(reply.result, wait.ms, { cappedBy: wait.cappedBy })
  if (settled.timedOut === true) {
    const cappedNote = settled.cappedBy === 'deadline' ? '（cappedBy:deadline：预算到点）' : ''
    return stop(`等了 ${Math.round(AFK_EXCERPT_PICK_WAIT_MS / 60000)} 分钟也没交回严格 JSON${cappedNote}`)
  }
  if (settled.error !== undefined) {
    return stop(`判簇 AI 结算失败（${String(settled.error instanceof Error ? settled.error.message : settled.error)}）`)
  }
  const pick = selectionPickFromOutput(settled.value?.output)
  if (pick === null) {
    return stop('判簇 AI 没有交回可解析的 ```json 围栏（这一档只收严格 JSON，⛔ 不收散文）')
  }
  const problems = selectionRecordProblems(pick, { knowledgePoints: collection.points })
  if (problems.length > 0) {
    return stop(`判簇 AI 交回的结果不成立：${problems.slice(0, 3).join('；')}`)
  }
  writeSelectionRecord(projectId, pick)
  return 'done'
}

/** 一条 hint 里最多点名几处问题（覆盖一次可能缺八条；全抄进 hint 会把账本刷成噪音）。 */
const COMPOSITION_PROBLEM_HINT_MAX = 5

/**
 * 一份组合的问题清单 → 一句人话（`where：detail`——点名到哪条底线／哪章／哪张卡）。
 * 超过 {@link COMPOSITION_PROBLEM_HINT_MAX} 处只列前几处 ＋ 总数（⛔ 不吞掉「还有几处」）。
 */
function compositionProblemLine(problems) {
  const rows = Array.isArray(problems) ? problems : []
  const named = rows.slice(0, COMPOSITION_PROBLEM_HINT_MAX)
    .map((problem) => `${String(problem?.where ?? '组合')}：${String(problem?.detail ?? '')}`)
    .join('；')
  return rows.length > COMPOSITION_PROBLEM_HINT_MAX ? `${named}……共 ${rows.length} 处` : named
}

/**
 * 选卡小助手回话里那份 JSON：取**最后一个可解析的 ```json 围栏**（契约只收一个围栏，
 * 但模型偶尔先给一段示例再给正式那份——按最后一格走，与「最终答复」同一个方向）。
 *
 * ⚠️ 只认 `output` 里的文本块（`SubagentResult.output`，契约见
 * `docs/reference/dsh-subagent-contracts.md` §6）；解析不出就回 `null`，由调用方按「这一路没交」
 * 处理，⛔ 不静默编一份组合。
 *
 * @param {unknown} output 宿主结算结果里的 `output`（`ContentBlock[]`）
 * @returns {object|null}
 */
function patternSelectValuesOf(output) {
  const blocks = Array.isArray(output) ? output : []
  const text = blocks
    .filter((block) => block?.type === 'text' && typeof block.text === 'string')
    .map((block) => block.text)
    .join('\n')
  const bodies = [...text.matchAll(/```json\s*\n([\s\S]*?)```/gu)].map((match) => match[1])
  for (let i = bodies.length - 1; i >= 0; i -= 1) {
    try {
      const parsed = JSON.parse(bodies[i])
      if (isPlainObject(parsed)) return parsed
    } catch { /* 这一格不是 JSON：接着看前一格 */ }
  }
  return null
}

/** 等一个结算 promise，最多等 `ms`（超时／拒绝都折成同一个可判的结局，⛔ 不把异常抛进状态机）。 */
function settleWithin(promise, ms, { cappedBy = null } = {}) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve({ timedOut: true, cappedBy }), Math.max(0, ms))
    if (typeof timer?.unref === 'function') timer.unref()
    Promise.resolve(promise).then(
      (value) => { clearTimeout(timer); resolve({ value }) },
      (error) => { clearTimeout(timer); resolve({ error }) },
    )
  })
}

/**
 * 派一路选卡小助手（`spec.md` D4／D15）。
 *
 * ⚠️ 走**既有那一跳** `agent-assign`（⛔ 不直接碰 `ctx.subagents`）：模板／值块／形状闸／并发闸
 * 全在那一处，这里只给「哪一档」。
 * ⚠️ `agent-assign` 用 `buildStageBrief()` 拼这一档的值，而它读 `meta.pendingStage`——站 7 交工
 * 之后那一格已经清空 ⇒ 派单这一跳临时挂回 `'outline'`、派完就摘（⛔ 不留成常驻置态：交工之后
 * 这一站仍是「等人拍板／机器补组合」，`pendingStage` 的本义不变）。
 *
 * @returns {Promise<object>} 动作回包（`{status, json, result?}`；`result` 是选卡那一档的结算 promise）
 */
async function dispatchPatternSelect(ctx, projectId, meta, actChapters) {
  updateMeta(projectId, (state) => {
    if (state.pendingStage === null) state.pendingStage = 'outline'
  })
  try {
    return await actChapters({
      ctx,
      action: 'agent-assign',
      sessionId: meta.session,
      project: projectId,
      body: { dispatchKind: 'pattern-select' },
    })
  } finally {
    updateMeta(projectId, (state) => {
      if (state.pendingStage === 'outline' && state.status === 'awaiting-outline') state.pendingStage = null
    })
  }
}

/**
 * 站 7 的组合：**先取、不写**——盘上 07 已有过得去的那份就只验一遍；没有（或坏了）就派选卡小助手，
 * 最多 `AFK_PATTERN_SELECT_ATTEMPTS` 路，过六条的那一份**原样交回**（⛔ 本函数不落盘、不记成功账）。
 *
 * 两个调用点（commit 0bb30922）：
 *   · `stage-submit(outline)` 缺 `values` ＋ AFK 开着时：机器在**收下这次交工之前**把组合取到；
 *     交工本身仍按「缺 values」400，取到的那份由调用方写到盘上，主笔带着它重交；
 *   · {@link ensureOutlineComposition}：AFK 到站 7 时取到并**落盘**（07 的 values ＋ 渲染件）。
 *
 * 三档结局：`{composition, from:'07'|'dispatch'}`（取到了）、`'stopped'`（AFK 已停、hint 已留）、
 * `{blocked}`（派不出去——交给既有的「同一站驳回两次」那套；⛔ 不在这里再写一份停）。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {object} meta
 * @param {Function|undefined} actChapters `chapters` 动作族（派单走它，与主笔自己派同一份实现）
 * @param {{stopShape?: 'awaiting'|'idle', fromSubmit?: boolean}} [options] 两路都不过时落哪一档：
 *   `awaiting`（缺省，有稿可拍——站 7 的结论件本来就在）／`idle`（这次交工没被收下，没有可拍的稿）；
 *   `fromSubmit`（缺省 `false`）＝这次是站 7 **交工失败**那一支在补组合（`actions/chapters.js`）：
 *   那一支**不停 AFK**（交工本身 400，书还在自动跑）⇒ 派单没成立时那句 hint ⛔ 不许说「停住」。
 * @returns {Promise<{composition: object, from: '07'|'dispatch'}|'stopped'|{blocked: string}>}
 */
export async function collectOutlineComposition(ctx, projectId, meta, actChapters, { stopShape = AFK_STOP_SHAPE.AWAIT, fromSubmit = false } = {}) {
  // ⓪ **没有 `chapters` 族**（只喂 gates／gold 的那类夹具、或装配时漏了这一格）⇒ 这一支整段不发生，
  // 站 7 回到 08 之前的老路（验产物、拍板）。⛔ 不在状态机里抛：抛一次就把整趟自动跑打断，
  // 而「派不出选卡」是可退让的（组合缺了，交付期的覆盖闸仍会兜一次）。
  if (typeof actChapters !== 'function') return { blocked: '没有 chapters 动作族，选卡这一跳派不出去' }
  // ① 盘上已有组合（站 7 交工带进来的那份／上一轮机器补上的那份）⇒ 只验一遍，不重派。
  const reading = readCompositionValues(projectId)
  if (reading !== null && reading.source === '07') {
    const existing = prepareOutlineComposition(projectId, reading.values)
    if (existing.ok) return { composition: existing.composition, from: '07' }
    // 盘上那份不成立（手改过／上一版坏了）⇒ 当作「还没有」，下面让选卡小助手补一份。
  }
  // ② 没有（或坏了）：派一路、等它交、验六条；不过就重派，最多 `AFK_PATTERN_SELECT_ATTEMPTS` 路。
  /**
   * 派单这一跳没成立（回包非 ok 或直接抛）⇒ 留一条 hint 并交回 blocked（⛔ 不往下编组合）。
   *
   * **两处调用点各自一句字面正文**（commit 78ed38da）：站 7 自动跑那一路会停 AFK，说「停住」
   * 是真话；交工缺 values 那一路**不停 AFK**（交工本身 400，书还在自动跑）⇒ 说「停住」就是假话。
   * ⛔ 不许把这两句收进「hint 由调用点传参」的助手：账本产物字段表（`docs/协作模型.md` 表 B）的
   * 锚点必须是某次 `appendEvent(...)` 调用里的**字面正文**，`{ text: hint }` 登记不进去。
   */
  const blockedBy = (why) => {
    if (fromSubmit === true) {
      appendEvent(projectId, 'textbook/hint', {
        text: `选卡 AI 没派出去——${why}。这次交工仍按缺 values 拒收，自动跑没有停；`
          + '修好派单这一跳之后带 values 重交。',
      })
    } else {
      appendEvent(projectId, 'textbook/hint', {
        text: `⏸ 自动跑在「第 7 站 · 章节安排」停住：选卡 AI 没派出去——${why}。`
          + '这一格不是组合写坏了，是派单这一跳没成立；修好之后（或先关掉自动跑）再接着走。',
      })
    }
    return { blocked: `选卡 AI 没派出去：${why}` }
  }
  let lastProblems = null
  // ── 规定的两路都不过**不是停点**：自动跑下有界地再派几路 ────────────
  // 病因：选卡小助手交回坏组合是**单次采样**的结果（同一本书再派一路常常就过了），两路就停
  // 等于把一次坏采样当成结构性问题。多派的次数由 `afk-escape.js` 的 `PATTERN_RESELECT` 预算管，
  // 每多派一路落一条账（第几次、还剩几次）；预算用完才停，停的文案点明「机器派了几路」。
  let dispatchCount = 0
  for (;;) {
    const nextAttempt = dispatchCount + 1
    if (nextAttempt > AFK_PATTERN_SELECT_ATTEMPTS) {
      const spend = spendAfkEscape(projectId, AFK_ESCAPE.PATTERN_RESELECT, {
        scope: '7',
        what: `第 ${nextAttempt} 路选卡（前 ${AFK_PATTERN_SELECT_ATTEMPTS} 路都不成立）`,
        detail: compositionProblemLine(lastProblems),
      })
      if (spend.allowed !== true) break
    }
    dispatchCount = nextAttempt
    let reply
    try {
      reply = await dispatchPatternSelect(ctx, projectId, meta, actChapters)
    } catch (error) {
      // 派单抛错与回包非 ok 同一档收：⛔ 不许把「交工被拒」打成 500（那会丢 400 的出口文案）。
      return blockedBy(String(error instanceof Error ? error.message : error))
    }
    if (reply?.json?.ok !== true) {
      return blockedBy(String(reply?.json?.error ?? '选卡派单没发出去'))
    }
    if (reply.result === undefined || reply.result === null) {
      lastProblems = [{ where: '选卡 AI 的回话', detail: '宿主没给结算结果（拿不到这一路的 output）' }]
      continue
    }
    const wait = effectiveWaitOf(AFK_PATTERN_SELECT_WAIT_MS)
    const settled = await settleWithin(reply.result, wait.ms, { cappedBy: wait.cappedBy })
    const why = settled.timedOut === true
      ? `等了 ${Math.round(AFK_PATTERN_SELECT_WAIT_MS / 60000)} 分钟也没交回 JSON${settled.cappedBy === 'deadline' ? '（cappedBy:deadline：预算到点）' : ''}`
      : (settled.error === undefined ? null : `结算失败（${String(settled.error instanceof Error ? settled.error.message : settled.error)}）`)
    const values = why === null ? patternSelectValuesOf(settled.value?.output) : null
    if (values === null) {
      lastProblems = [{ where: '选卡 AI 的回话', detail: why ?? '没有可解析的 ```json 围栏（这一档只收 JSON，⛔ 不收散文）' }]
      continue
    }
    const prepared = prepareOutlineComposition(projectId, values)
    if (prepared.ok) return { composition: prepared.composition, from: 'dispatch' }
    lastProblems = prepared.problems
  }
  // ③ 连多派的那几路都不过 ⇒ 停 AFK 并留一条 hint（点名缺哪条底线／哪章超预算／哪张卡没理由）。
  const named = compositionProblemLine(lastProblems)
  const reselectSpent = afkEscapeReading(readMeta(projectId), AFK_ESCAPE.PATTERN_RESELECT, '7')
  appendEvent(projectId, 'textbook/hint', {
    text: `⏸ 自动跑在「第 7 站 · 章节安排」停住：选卡派了 ${dispatchCount} 路（其中 ${reselectSpent.used} 路是机器自己加的），交回来的组合都不成立——`
      + `${named}。机器没有替你改组合（⛔ 不编一份过检的卡表）；在这一屏看着改写，或按「重做这一站」让它重新选。`,
  })
  stopAfk(projectId, {
    station: 7,
    reason: afkEscapeStopReason({
      kind: AFK_ESCAPE.PATTERN_RESELECT,
      used: dispatchCount,
      budget: AFK_PATTERN_SELECT_ATTEMPTS + reselectSpent.budget,
      why: `选卡 ${dispatchCount} 路都没过（最后一次：${named}）`,
    }),
    shape: stopShape,
  })
  return 'stopped'
}

/**
 * 站 7 的组合：取到就**落盘**（走 `stage-submit(outline)` 用的同一个写点：07 的 values ＋ 渲染件），
 * 已经落过就什么都不做。
 *
 * 三种结局：`'done'`（组合已在盘上、验六条过）、`'stopped'`（AFK 已停、hint 已留）、
 * `{blocked}`（派不出去 —— 交给既有的「同一站驳回两次」那套；⛔ 不在这里再写一份停）。
 */
async function ensureOutlineComposition(ctx, projectId, meta, actChapters) {
  // 没有 `chapters` 族 ⇒ 这一支整段不发生（夹具／装配漏了这一格时站 7 照旧验产物、拍板）。
  if (typeof actChapters !== 'function') return 'done'
  const collected = await collectOutlineComposition(ctx, projectId, meta, actChapters)
  if (collected === 'stopped') return 'stopped'
  if (typeof collected?.blocked === 'string') return collected
  if (collected.from === 'dispatch') {
    saveOutlineComposition(projectId, collected.composition)
    appendEvent(projectId, 'textbook/hint', {
      text: '✅ 选卡 AI 交回的组合验过六条（覆盖／预算／去重／理由／id／schema），已写进 决策/07.json 并渲染 工作区/章节形态.md。',
    })
  }
  return 'done'
}

/**
 * 站 7：章节安排。硬闸＝`outlineArtifactProblems`（与放行那一跳同一份）；组合那一半由
 * {@link ensureOutlineComposition} 补齐（AFK 下机器自己派选卡小助手），验过之后**代拍
 * `outline-confirm`**——走与人工拍板同一条路，⛔ 不是第二个写点。
 *
 * ⚠️ 组合在 AFK 下由本支补：主笔可能只交了章目录（`values` 是可选格），而 D15 要的是
 * 「不因选卡停下」⇒ 没有组合就派一路选卡小助手，验六条，过了写进 07，再拍板。
 */
async function takeOutline(ctx, projectId, meta, actGates, actChapters) {
  const problems = outlineArtifactProblems(projectId, meta)
  if (problems.length > 0) {
    const reason = problems.join('；')
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 7 站 · 章节安排」停住：${reason}。等它齐了会自动接着走。`,
    })
    return { blocked: reason }
  }
  const selected = await ensureOutlineComposition(ctx, projectId, meta, actChapters)
  if (selected !== 'done') return selected
  // 代拍：与人在工作台点「✅ 通过」同一条路（`gates.js` 的 `case 'outline-confirm'`）——
  // 那一跳自己落结论件、自己 `advance(3, 4)`，⛔ 本文件不再写第二份站 7 的结论件。
  const reply = await actGates({
    ctx,
    action: 'outline-confirm',
    sessionId: meta.session,
    project: projectId,
    body: { approved: true },
    humanEvent: null,
  })
  if (reply?.json?.ok !== true) {
    const reason = String(reply?.json?.error ?? '章节安排确认没过')
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 7 站 · 章节安排」停住：${reason}。`,
    })
    return { blocked: reason }
  }
  return 'done'
}

/**
 * 站 8 的审计宽限：章一拼好就进 `awaiting-gold`，而检查记录 `audit-NN.md`
 * 由**异步子代理**后写 ⇒「刚进 awaiting-gold 时缺审计」是结构性必然，不是这一稿被驳回。
 *
 * 只认「缺的**只有**检查记录」这一种：章正文或写作规范缺了，是这一稿真缺件，⛔ 不适用宽限。
 * 两条出口（`somethingRunning` 或宽限内）都收在 {@link goldDraftWaits} 这个纯函数里：时间从参数进
 * （判据可直接喂假时钟），生产路径的锚点从账本取。
 */
export const AFK_GOLD_AUDIT_GRACE_MS = 120 * 1000

/** 检查记录的文件名（**识别**用；构造仍走 `domain-rules` 的 `auditName`）。 */
const AUDIT_FILE_RE = /^audit-\d+\.md$/u

/**
 * 站 8「还没就绪」的**纯判据**（⛔ 不读盘、不取时钟）：缺件只有检查记录一件，且
 * 「有子代理在跑」或「离这一稿拼好还在宽限内」⇒ 只等；否则交给调用方按真驳回记。
 *
 * @param {object} input
 * @param {number} [input.now] 此刻（假时钟从这里进）
 * @param {number|null} [input.anchorAt] 该章最后一次 `chapter-assemble` 的时刻（读不出来传 `null`）
 * @param {boolean} [input.somethingRunning] 该会话有子代理在跑吗（取不到传 `false`——**不判**为在跑）
 * @param {string[]} [input.missing] 缺件清单（`goldArtifactProblems` 拆出来的文件名）
 * @returns {boolean} `true` ＝ 还在等它落盘（不计驳回）；`false` ＝ 该按真驳回处理
 */
export function goldDraftWaits({ now = Date.now(), anchorAt = null, somethingRunning = false, missing = [] } = {}) {
  const names = Array.isArray(missing)
    ? missing.filter((name) => typeof name === 'string' && name.trim() !== '')
    : []
  if (names.length === 0) return false
  // 只有检查记录是异步写出来的；别的缺件没有「等一等就会齐」这回事。
  if (!names.every((name) => AUDIT_FILE_RE.test(name.trim()))) return false
  if (somethingRunning === true) return true
  const at = Number(anchorAt)
  const clock = Number(now)
  if (!Number.isFinite(at) || at <= 0 || !Number.isFinite(clock)) return false
  const wait = effectiveWaitOf(AFK_GOLD_AUDIT_GRACE_MS, { now: () => clock })
  return clock - at < wait.ms
}

/**
 * 把 `goldArtifactProblems` 那句「范例章文件缺失或为空：A、B」拆回文件名清单。
 *
 * ⚠️ 这是**识别**、不是构造：⛔ 不另拼一份缺件判据（硬闸仍只有 `goldArtifactProblems` 一处）。
 * 拆不出来（文案变了）⇒ 空清单 ⇒ {@link goldDraftWaits} 判 `false`，走真驳回那一档（安全侧）。
 */
function goldMissingNames(problems) {
  const names = []
  for (const problem of problems) {
    const text = String(problem ?? '')
    const colon = text.lastIndexOf('：')
    if (colon < 0) continue
    for (const name of text.slice(colon + 1).split('、')) {
      const trimmed = name.trim()
      if (trimmed !== '') names.push(trimmed)
    }
  }
  return names
}

/**
 * 这一章**最后一次**由机器拼好的时刻（账本里 `data.machine === 'chapter-assemble'` 且章号相同）。
 * ⛔ 不按 hint 文案匹配——文案是给人读的、会改；`machine` ＋ `chapter` 才是结构锚点。
 *
 * @returns {number|null} 毫秒时刻；账本读不出来／没有这一笔 ⇒ `null`（不适用宽限）
 */
function lastChapterAssembleAt(projectId, chapter) {
  try {
    const events = readEvents(projectId)
    for (let i = events.length - 1; i >= 0; i -= 1) {
      const event = events[i]
      if (event?.data?.machine !== 'chapter-assemble') continue
      if (Number(event.data.chapter) !== chapter) continue
      const at = Number(event.time)
      if (Number.isFinite(at) && at > 0) return at
    }
  } catch { /* 读不出来 ⇒ 没有锚点（走真驳回那一档） */ }
  return null
}

/**
 * 站 8：范例章这一稿。硬闸＝`goldArtifactProblems`（正文／写作规范／检查记录三件在盘且非空）。
 *
 * ⚠️ 「审计 `passed`」那一半**没有**单独接（见文件头「枚举面窄在哪」）。
 *
 * ⚠️ **「还没就绪」不算驳回**：缺的若只有检查记录、且审计子代理在跑或这一稿刚拼好，
 * 这一支只等（不记 `meta.afkRetries`、不 `stopAfk`、不打「停住」那条 hint）——审计是异步的，
 * AFK 抢在它落盘前连按两次会把书误停。宽限过后仍缺、或缺的是别的件，才按真驳回返回 `blocked`。
 */
function takeGoldDraft(ctx, projectId, meta) {
  const gn = goldN(meta)
  const problems = goldArtifactProblems(projectId, meta)
  if (problems.length > 0) {
    // 「有没有人在跑」与「这一稿拼好多久了」分两处取：前者沿用 `afk-stop.js` 的取数口径，
    // 后者是账本里的结构锚点（`chapter-assemble`）。**取不到就不判**为在跑。
    const activity = subagentActivity(ctx, meta?.session)
    const waiting = goldDraftWaits({
      now: Date.now(),
      anchorAt: lastChapterAssembleAt(projectId, gn),
      somethingRunning: activity.running === true,
      missing: goldMissingNames(problems),
    })
    if (waiting) {
      // ⛔ 不打「停住」：它没有停，只是在等异步审计落盘；下一次事件 kick 会再来看一眼。
      return { waiting: '检查记录还没落盘，等它写出来' }
    }
    const reason = problems.join('；')
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 8 站 · 范例章这一稿」停住：${reason}。等它齐了会自动接着走。`,
    })
    return { blocked: reason }
  }
  const draftVersion = goldDraftVersionOf(projectId, meta)
  recordAfk(projectId, 8, {
    approved: true,
    reasons: [`自动跑：第 ${draftVersion} 稿的正文／写作规范／检查记录都在盘上`],
    // ⚠️ 镜像那一格：`chapterRel(gn)` 的默认是 `'new'`（新书 `书稿/第NN章.md`），老书的章正文
    // 却仍在 `工作区/chapter-NN.md`——必须按本书签名取，否则站 9 的 `stationPointer` 拿这一格去
    // `existsSync` 会指空（硬闸不做别名兜底）。`contract()` 为 `null` 时按老契约保守落名。
    proposal: { file: chapterRel(gn, contract(projectId) ?? 'legacy'), version: draftVersion },
  })
  return 'done'
}

/**
 * 站 9：逐章字数写回 ＋ 定稿。字数按 `ADR-0026` 的公式由**机器**算（`afkCalibratedTargets`），
 * ⛔ 不让 AI 自选一个数（ADR 决策 5）。
 *
 * 「写回」本身在 `决策/09.json` 已 approved 之后就**不再做**（那一步已经发生过）；这一支只负责
 * 「还没拍过 ⇒ 算数＋写回＋落件」，以及「拍过但还没盖印 ⇒ 定稿」。
 */
async function takeGoldTargets(ctx, projectId, meta, gold, repairChapter) {
  if (!decisionApproved(readStationDecision(projectId, 9))) {
    const calibrated = afkCalibratedTargets({ project: projectId, meta })
    if (calibrated === null) {
      const reason = '范例章正文或原定字数读不出来，算不出标定比例'
      appendEvent(projectId, 'textbook/hint', {
        text: `⏸ 自动跑在「第 9 站 · 逐章字数与定稿」停住：${reason}。`
          + '这一站不由机器猜一个数——等它能读出来再接着走。',
      })
      return { blocked: reason }
    }
    // ⚠️ 写回只写**非范例章**（范例章的原定目标一个字节不改；那一支自己会拒收它）。
    // `calibrated.targets` 里已经带着范例章那一行（值是原定值），所以这里滤掉它。
    const written = applyTargetWords({
      project: projectId,
      meta,
      targets: calibrated.targets
        .filter((row) => row.n !== goldN(meta) && row.targetWords !== null)
        .map((row) => ({ n: row.n, targetWords: row.targetWords })),
      updateMeta,
    })
    if (written.ok !== true) {
      const reason = `按标定比例算出来的字数写不回去（${written.error}）`
      appendEvent(projectId, 'textbook/hint', {
        text: `⏸ 自动跑在「第 9 站 · 逐章字数与定稿」停住：${reason}。`,
      })
      return { blocked: reason }
    }
    recordAfk(projectId, 9, {
      approved: true,
      reasons: calibrated.reasons,
      proposal: { file: stationNineProposalFile(projectId), version: null },
    })
    // 记录形状逐字照 `gold-target-words-set` 那一支（⛔ 不新造说法）。
    appendEvent(projectId, 'textbook/hint', {
      text: `💾 自动跑按范例章实测标定，写回了 ${written.updates.length} 章的逐章目标。`,
    })
  }
  // 定稿：走既有 `gold-approve`（它自己跑 `goldArtifactProblems`、盖印、`advance(4,5)`）。
  //
  // ── 定稿没过**不是停点**：机器按分片重拼一次再定（有界、落账）──
  // 定稿那一跳的红绝大多数是「三件里有一件不在盘上」（`goldArtifactProblems`），而章正文的原件
  // 就躺在 `工作区/分片/` 里——机器本来就能拼（`chapter-assemble` 是既有那一跳）。拼完再定一次
  // 常常就过了。次数由 `afk-escape.js` 的 `GOLD_RETRY` 管，用完才停。
  for (;;) {
    const reply = await gold({
      ctx,
      action: 'gold-approve',
      sessionId: meta.session,
      project: projectId,
      body: { approved: true },
      humanEvent: null,
    })
    if (reply?.json?.ok === true) return 'done'
    const why = String(reply?.json?.error ?? '定稿没过')
    const spend = spendAfkEscape(projectId, AFK_ESCAPE.GOLD_RETRY, {
      scope: '9',
      what: '让机器按分片重拼一次范例章再定稿',
      detail: why,
    })
    if (spend.allowed !== true) {
      // 同上：范例章那一稿还在盘上（有稿可拍），停在 `awaiting-gold` 比落回普通态有用。
      stopAfk(projectId, {
        station: 9,
        reason: afkEscapeStopReason({
          kind: AFK_ESCAPE.GOLD_RETRY,
          used: spend.used,
          why: `范例章定稿没过：${why}`,
        }),
        shape: AFK_STOP_SHAPE.AWAIT,
      })
      return 'stopped'
    }
    // 机器回修：按分片重拼这一章（走既有 `chapter-assemble`，⛔ 不手写正文）。
    let repaired = { ok: false, why: '没有 chapters 动作族' }
    if (typeof repairChapter === 'function') {
      try {
        const assembled = await repairChapter({
          ctx,
          action: 'chapter-assemble',
          sessionId: meta.session,
          project: projectId,
          body: { chapter: goldN(meta) },
          humanEvent: null,
        })
        repaired = assembled?.json?.ok === true
          ? { ok: true, why: '' }
          : { ok: false, why: String(assembled?.json?.error ?? '重拼没成功') }
      } catch (error) {
        repaired = { ok: false, why: String(error instanceof Error ? error.message : error) }
      }
    }
    appendEvent(projectId, 'textbook/hint', {
      text: `🤖 自动跑没有停：范例章定稿没过（${why}），机器按分片重拼了一次——`
        + (repaired.ok ? '拼好了，再定一次。' : `重拼没成（${repaired.why}），按上面的预算继续试。`),
      goldRetry: { station: 9, attempt: spend.used, remaining: spend.remaining, repaired: repaired.ok },
    })
  }
}

/** 站 10：全章过目。硬闸在动作自己身上（逐章 `chapterGateMiss`，任一章不齐 409）。 */
async function takeChaptersReview(ctx, projectId, meta, gates) {
  const reply = await gates({
    ctx,
    action: 'chapters-review-confirm',
    sessionId: meta.session,
    project: projectId,
    body: { approved: true },
    humanEvent: null,
  })
  if (reply?.json?.ok !== true) {
    const reason = String(reply?.json?.error ?? '还没到能交工的时候')
    appendEvent(projectId, 'textbook/hint', {
      text: `⏸ 自动跑在「第 10 站 · 全章过目」停住：${reason}。`
        + '机器没有替你判这一站——逐章处置完会自动接着走。',
    })
    return { blocked: reason }
  }
  recordAfk(projectId, 10, {
    approved: true,
    reasons: ['自动跑：每一章都过了机器硬闸（产物在 ＋ 检查记录新 ＋ 意见已销号）'],
    proposal: null,
  })
  return 'done'
}

/** 站 11：终检认可。硬闸**完全交给 `final-approve` 自己**（它当场重跑 `runQualityChecks`）。 */
async function takeFinalApprove(ctx, projectId, meta, gates) {
  // 到界等待态：自动跑不代收（checking-liveness/03）。人只在「收下」与「提意见」之间选；
  // 机器在到界时已经停过一次 AFK，这里兜的是「AFK 又被打开」那一格——不调自动认可，只停 AFK/回报。
  if (meta?.status === 'awaiting-final-decision') {
    const why = checkingStopTextOf(meta)
    stopAfk(projectId, {
      station: 11,
      reason: `${CHECKING_STOP_TITLE}，自动跑不代收（${why}）`,
      shape: AFK_STOP_SHAPE.AWAIT,
      nextStep: CHECKING_DECISION_NEXT_STEP,
    })
    return 'stopped'
  }
  // ── 交付那一刻重算红**不是停点**：机器先自己回修再交 ────────────────
  // 机器修得动的只有一件：成品（`工作区/book.md`）与各章正文**不一致**——那是「最后检查阶段改完章、
  // 成品没跟上」的老病，重拼由 `refreshBookAfterChapterAssemble()` 做（机器是成品的唯一写者）。
  // 修完立刻重交；次数由 `afk-escape.js` 的 `DELIVERY_REPAIR` 管。
  for (;;) {
    const reply = await gates({
      ctx,
      action: 'final-approve',
      sessionId: meta.session,
      project: projectId,
      body: { approved: true },
      humanEvent: null,
    })
    if (reply?.json?.ok === true) {
      recordAfk(projectId, 11, {
        approved: true,
        reasons: ['自动跑：交付闸门当场重算全过，书已交付'],
        proposal: null,
      })
      return 'done'
    }
    const why = String(reply?.json?.error ?? '交付闸门没过')
    const spend = spendAfkEscape(projectId, AFK_ESCAPE.DELIVERY_REPAIR, {
      scope: '11',
      what: '把成品按各章正文重拼一次再交一次',
      detail: why,
    })
    if (spend.allowed !== true) {
      // ⚠️ 剩下的红（正文内容／分查报告／style-spec）**机器改不了**，但 AI 改得了 ⇒ 这里**不停**：
      // 叫醒主笔按点名的几项修，书仍停在 `awaiting-final-approval`；修完它再交一次终检，
      // 机器会再自动认可一次（下一次接管重新走这里）。
      // 「修不动、也没人动」那一档由卡死判定（`guardAfk`，先催办后停）兜——⛔ 不在这一处再造一个停。
      const text = `交付那一刻机器当场重算没通过：${why}。`
        + `机器已经自己把成品重拼过 ${spend.used} 次，剩下的只能由你改正文／补那几份报告。`
        + '改完再交一次终检即可（这一次不需要人再点「认可」，机器会自己再认可一次）。'
      try {
        wakeMainAI(ctx, projectId, {
          text,
          summary: '工作台：交付前重算没过，机器修不动的那几项请你改',
          idPrefix: 'tb-afk-delivery',
        })
      } catch { /* 叫不醒也照旧落账：账本要说实话 */ }
      appendEvent(projectId, 'textbook/hint', {
        text: `⏸ 自动跑没有停：交付闸门没过（${why}），机器已经自己重拼过 ${spend.used} 次（上限 ${spend.budget} 次）。`
          + '剩下的是正文内容／报告那一类，机器改不了；已经把这几项交给主笔，改完再交一次终检机器会自己再认可。',
        deliveryRepair: { station: 11, attempts: spend.used, budget: spend.budget, handedToAi: true },
      })
      return 'handoff'
    }
    const repaired = refreshBookAfterChapterAssemble(projectId)
    appendEvent(projectId, 'textbook/hint', {
      text: `🤖 自动跑没有停：交付前重算没过（${why}），机器把成品按各章正文重拼了一次——`
        + (repaired.status === 'ok' && repaired.wrote
          ? `重拼了第 ${repaired.chapters.length > 0 ? repaired.chapters.join('、') : '（顶部）'} 章，再交一次。`
          : (repaired.status === 'not-merged'
            ? '这本书还没有合并交工记录，机器不能替它拼成品；再交一次看看。'
            : '成品已经与拼装件一致（不是这一项的问题）；再交一次看看。')),
      deliveryRepair: { station: 11, attempt: spend.used, remaining: spend.remaining, refreshed: repaired },
    })
  }
}

/**
 * **接管函数本体**。由 `src/workflow.js` 装配进引擎的钩子（{@link setAfkTakeoverHook}）。
 *
 * 循环最多 4 圈：站 8 与站 9 住在同一个 `awaiting-gold` 上，一次接管要连着走完
 * 「8 拍过 → 9 算数写回 → 定稿」三下；每一圈都**重读** meta（每一步都会改状态）。
 *
 * @param {object} ctx
 * @param {string} projectId
 * @param {object} meta 调用方手里那份（第一次用；之后每圈重读）
 * @param {{kind: 'loop'|'gate', gate?: string, version?: number}} trigger
 * @param {{gates: Function, gold: Function}} actions 动作族（装配时注入，⛔ 不 import 族文件成环）
 * @returns {Promise<boolean>} `true` ＝「已接管，调用方该 return／continue」
 */
export function createAfkTakeover({ gates, gold, chapters }) {
  return async function afkTakeover(ctx, projectId, meta, trigger, actions = {}) {
    const actGates = actions.gates ?? gates
    const actGold = actions.gold ?? gold
    // 站 7 的选卡派单走**既有那一跳** `agent-assign`（`chapters` 族）——
    // 与主笔自己派同一份实现；⛔ 本文件不直接碰 `ctx.subagents`。
    const actChapters = actions.chapters ?? chapters
    // 三关只有一个检查点：`runGate` 里那一处。
    if (trigger?.kind === 'gate') {
      const outcome = await takeGate(ctx, projectId, trigger.gate, trigger.version, actGates, meta)
      return outcome === 'done'
    }
    let worked = false
    for (let round = 0; round < 4; round += 1) {
      const now = readMeta(projectId)
      if (now === null || !afkOn(now)) return worked
      // ── 那一轮 · 条件 2（材料全废）与条件 4（卡死：**先催办一次**，催完仍无进展才停）──
      // 它们与「停在哪一档」同住 `afk-stop.js`（⛔ 不在这里各写一份）。
      const guard = guardAfk(ctx, projectId, now)
      if (guard === 'stopped') return true
      if (guard === 'nudged') return worked
      const station = stationOf(now, projectId)
      if (station === null) return worked
      let outcome
      if (station === STATION_EXPLORE) outcome = await takeExplore(ctx, projectId, now, actChapters)
      else if (station === STATION_GOALS) outcome = takeGoals(ctx, projectId, now)
      else if (station === 7) outcome = await takeOutline(ctx, projectId, now, actGates, actChapters)
      else if (station === 8) outcome = takeGoldDraft(ctx, projectId, now)
      else if (station === 9) outcome = await takeGoldTargets(ctx, projectId, now, actGold, actChapters)
      else if (station === 10) outcome = await takeChaptersReview(ctx, projectId, now, actGates)
      else if (station === 11) outcome = await takeFinalApprove(ctx, projectId, now, actGates)
      else return worked
      if (outcome === 'stopped') return true
      // ── 那一轮 · 条件 1：**同一站驳回两次**仍不过 ⇒ 停，且停成「有稿可拍」那一档 ——
      // 那一稿还在盘上，人直接对着它拍板，不必让 AI 先重交一次。
      // ⚠️ 「驳回」在 AFK 下＝这一站的机器硬闸没过（没有人可驳）。计数只活在 `meta.afkRetries`。
      if (outcome !== null && typeof outcome === 'object' && typeof outcome.blocked === 'string') {
        const count = recordAfkReject(projectId, station, outcome.blocked)
        if (count >= AFK_REJECT_LIMIT) {
          // ── 越限**不是立即停**：机器自己隔一会儿再看一次（有界、落账）──
          // 病因：同一站连着两次不过就停，可那两次看的常常是**同一份还没长齐的盘**（审计记录、写作
          // 规范、分片拼章都是异步落盘的）⇒ 把「还没到」读成了「过不去」。多看的次数由
          // `afk-escape.js` 的 `STATION_RETRY` 管（按站各算），每次落一条账；预算用完才停。
          const spend = spendAfkEscape(projectId, AFK_ESCAPE.STATION_RETRY, {
            scope: String(station),
            what: `第 ${station} 站已经 ${count} 次没过，机器隔 ${Math.round(AFK_RETRY_DELAY_MS / 1000)} 秒再来自己看一次`,
            detail: outcome.blocked,
          })
          if (spend.allowed === true) {
            appendEvent(projectId, 'textbook/hint', {
              text: `⏳ 自动跑没有停：第 ${station} 站连续 ${count} 次没过（${outcome.blocked}）。`
                + `机器约 ${Math.round(AFK_RETRY_DELAY_MS / 1000)} 秒后自己再看一次`
                + `（这一类第 ${spend.used} 次，本类还剩 ${spend.remaining} 次）；这一站的驳回计数照旧累加。`,
              afkStationRetry: { station, count, attempt: spend.used, remaining: spend.remaining },
            })
            scheduleAfkRetry(ctx, projectId)
            return worked
          }
          stopAfk(projectId, {
            station,
            reason: afkEscapeStopReason({
              kind: AFK_ESCAPE.STATION_RETRY,
              used: spend.used,
              why: `同一站已经 ${count} 次没过（最后一次：${outcome.blocked}）`,
            }),
            shape: AFK_STOP_SHAPE.AWAIT,
            rejects: count,
            lastRejectReason: outcome.blocked,
          })
          return true
        }
        return worked
      }
      if (outcome !== 'done') return worked
      worked = true
    }
    return worked
  }
}

/**
 * 自动跑期间的 **AI 提问**：机器按宿主提问协议自带的「跳过」结算，并落一条账。
 *
 * ## 为什么这是「代拍」的一档
 *
 * 提问卡问的是「你选哪个」，与每站那一颗键问的是「过不过」同一族；人不在场时，机器能替的
 * 只有**跳过**这一档（宿主自己的话说：不带这个回答继续、不许再问、**不算许可**）。⛔ 机器
 * **不代选任何一项**——那会把 AI 自己写在 `options` 里的推荐当成人的授权（ADR-0049 决策 11
 * 防的正是这个）。所以 `selected` 一律空数组，答案批只负责让那一轮工具调用结算。
 *
 * ## 为什么能掐断浏览器转发
 *
 * `ask()` 派发时带了 agent 作用域的 `thisArg`（`scopeTarget(agent, agent)`），所以 listener 要
 * `global` 才收得到；调用方（`src/workflow.js` 的 `apply`）用 `prepend` 把它排到宿主浏览器
 * 转发那一支之前，且**命中时不调 `next()`**——waterfall 的语义就是「不调 next 即掐断后面的链，
 * 返回值即整条链的返回值」。
 *
 * ## 只在「一本开着自动跑的书」上生效
 *
 * `request.agent.session.id` 对得上 `listProjects(sessionId)` 里某一本、`afkOn(meta) === true`、
 * 且不是演示书 ⇒ 才接管。**带 `intent` 的提问（`plan-review`／`approval`）一律放行**：那是
 * 「批不批」，跳过语义不成立（本票只留候选，治它要新增一条停的条件、先改 ADR-0049 决策 6）。
 *
 * ## 窄处
 *
 * · 判定与落账都在这一处，**异常不吞**：调用方（HTTP 侧那条 listener）自己 catch 后 `next()`，
 *   坏掉的守卫只会退回「把卡交给浏览器」，不会把所有人的提问弄坏。
 * · 这里的「跳过」只是让工具调用结算；⛔ **不保证** AI 之后选的路内容对，也不保证真机上那张卡
 *   消失——那要在重启后的工作台上真跑一本（票面「不证明什么」）。
 *
 * @param {object} request 宿主 `user-questions/request` 的请求体
 *   （`{questions: [{id, question, header?, options?, multiSelect?, intent?}], agent}`）
 * @returns {{answers: Array<{id: string, selected: string[]}>}|null} 命中 ⇒ 整批空选答案；否则 `null`（放行）
 */
export function afkQuestionSkip(request) {
  const questions = Array.isArray(request?.questions) ? request.questions : []
  if (questions.length === 0) return null
  // 「批不批」那一档不接管：`intent` 是对象（`{kind:'plan-review'|'approval', ...}`），
  // 只要带了一枚就整批放行——半批跳过会把一次审批拆成两半。
  if (questions.some((question) => question?.intent !== undefined && question?.intent !== null)) return null
  const sessionId = request?.agent?.session?.id
  if (typeof sessionId !== 'string' || sessionId === '') return null
  const project = listProjects(sessionId).find((meta) => meta !== null && meta.demo !== true && afkOn(meta))
  if (project === undefined) return null
  const answers = questions.map((question) => ({ id: question?.id, selected: [] }))
  // 与 `handleQuestion` 同一口径：`header` 优先、缺了取 `question` 正文（⛔ 不在这里另造一份）。
  const asked = questions
    .map((item) => (typeof item?.header === 'string' && item.header.trim() !== '' ? item.header.trim() : item?.question))
    .filter((text) => typeof text === 'string' && text.trim() !== '')
  appendEvent(project.id, 'textbook/hint', {
    text: `🤖 自动跑期间没人能答「${clipText(asked.join('；'), 60)}」：这一条没有被当成你的授权，`
      + '机器按宿主提问协议的「跳过」继续（不代选任何一项）。',
    question: asked,
    answers,
    source: 'ask_user_question',
    by: 'afk',
    auto: true,
  })
  return { answers }
}

/** 提问/答案都是模型写的字：截断后再落账，一条事件不许无限长（与 `handleQuestion` 同一档）。 */
function clipText(value, max) {
  return value.length > max ? `${value.slice(0, max)}…` : value
}
