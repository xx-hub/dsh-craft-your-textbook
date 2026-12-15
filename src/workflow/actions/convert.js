/**
 * 动作族模块（架构评审候选 3，2026-09-01 拆分）：actConvert
 * 从 src/workflow.js 平移（架构评审候选 3，2026-09-01）。
 *
 * interface 已收窄成**一个请求对象**
 * （`{ ctx, action, sessionId, project, body }`）并返回 `{status, json}`——
 * `_req` 与 `res` 两个传输参数都已从 interface 上消失（`res` 由 `handleAction` 那一次
 * `sendJson` 写出，落盘边界随它）。
 *
 * ⚠️ **本文件不许删、不许合、不许改名**：动作族 id ≡ 本文件名这一点被
 * `test-contract-action-catalog.mjs` 从**源码文本**锚定（它正则抠 `workflow.js` 的
 * `HANDLER_OF_FAMILY` 字面量表并要求 handler 绑定名匹配 `act[A-Z]\w*`）；
 * 另有 `test-context-vocabulary.mjs` 把「探查」钉在 `gates.js`、
 * `test-gate-write-points.mjs` 点名读本目录下的族文件。
 * ⇒ 改完之后本文件会变得**近乎空壳**——**那是承重件不是忘了删**。
 * 共享工具来自 ../engine.js。
 */
import {
  assertSessionOwned,
  stageLabel,
  readMeta,
  updateMeta,
  appendEvent,
  handoffAndDrive,
  kick,
  noticeMessage,
  deliverWake,
  pauseHandoverBlock,
  removeSourceFile,
  // 删一份材料时把它的转换稿目录一并收走（原件与转换稿是两样东西）。
  removeConvertedSourceArtifact,
  isRunning,
  // 站 0／1「只提示人」那一句的**唯一出口**（标签簇）。
  STATION_VALUE_EDIT_HINT,
  // 那颗「叫醒 AI」的键只重试**叫醒**这一跳——要读账本判它是否挂着，
  // 也要拿叫醒结果的 `reason` 记「再失败就再记一条」。
  readEvents,
  // 2026-12-12 崩溃恢复那一轮：恢复的逐本锁（连点两下合并成一笔）＋「先叫、叫不醒就请宿主载回再叫」那一跳
  // ＋「注册表里没有就载回」那一格。⚠️ 叫醒**只经 `wakeOnce`**：它内部先走一次 `wakeMainAI`，
  // 所以本文件不再直接 import `wakeMainAI`（两条叫醒路各写一份才是2026-12-12 崩溃恢复那一轮 要收掉的形状）。
  withBookLock,
  wakeOnce,
  ensureSessionAgent,
} from '../engine.js'
import { familyOf, reject, accept } from '../action-runner.js'
// 恢复通知的指针行由纯函数模块给（形状契约量它）。
import {
  injectionShapeProblems,
  resumeNoticeText,
  // 点那颗键成功／再失败各记一条账；键的字只从 `WAKE_CTA_LABEL` 取。
  WAKE_CTA_LABEL,
  wakeOkHintText,
  wakeStillFailedHintText,
} from '../notice-text.js'
import { convertedState } from '../../domain-rules.js'
// AFK 那一轮第 2 条：**起点＝点「上传」那一刻**——`convert-start` 写 `meta.afk.since`。
// ⛔ 不在 `book-create` 里写（那时用户还没上传，写着就是一句没有对象的承诺）。
import { markAfkStart } from '../afk.js'
// payload 字段词汇层（层一）。
import { textCoerced, CONVERT_TEXT_MAX } from './payload-fields.js'
import { join } from 'node:path'


/**
 * 「这一格能不能被删掉」的判据（`GLOSSARY.md`「材料缺口」）。
 *
 * 三条缺一即拒：
 *   ① 书还在**材料准备**（phase 1）——书已经往后走了，材料清单是设计基准，不许在基准上删东西；
 *   ② 请求体点名的那一格**真在这本书的材料清单里**（不是猜一个文件名来删盘上任意东西）；
 *   ③ 文件名是**纯文件名**（判据在 engine 的 `assertPlainFileName`，删之前一定会过）。
 *
 * ⚠️ **2026-12-07 起第 ③ 条「必须是 failed」整条撤掉**（用户点名）：
 * 原先只有没转成的那份能删，于是**上传错的**那一份——不管它转成了还是还没转——都删不掉，
 * 唯一出路是删整本书。而阶段一恰好是**唯一还没有下游产物**的时刻（`决策/01.json` 是推进到
 * 阶段二那一刻才写的，见 `engine.runPhase1`），在这里删任何一份都不会造出
 * 「产物还在、材料没了」。⇒ 放开到「阶段一内、按状态不限」，判据 ①／②／③ 一个字不动。
 *
 * ⛔ **不要顺手把 ① 也放开**：阶段二及以后，材料是全书的设计基准（`ADR-0028`），
 * 「书已经开始写了还想换材料」要走的是另开一本，不是这条动作。
 *
 * 状态仍按 `domain-rules.convertedState` 读（老书布尔只读归一）——只是这里不再按它分档。
 *
 * @returns {{ok: true, source: object} | {ok: false, status: number, error: string}}
 */
function assertRemovableSource(meta, body) {
  if (meta.phase !== 1) {
    return { ok: false, status: 409, error: '书已经不在材料准备了；材料是后面所有阶段的设计基准，不能在这一步删' }
  }
  const file = String(body.file ?? '')
  const source = (meta.sources ?? []).find((item) => item.file === file)
  if (source === undefined) {
    return { ok: false, status: 404, error: `这本书的材料清单里没有「${file}」这一份` }
  }
  return { ok: true, source }
}


/**
 * 「演示书停在阶段一」——`demo-run` 不带参数建出来那一屏（展示态）。
 *
 * 那一屏的源是**占位**（建档时账上写 `converted:'ok'`、盘上没有
 * `sources/` 目录），而阶段一的四维内容检查（`engine.convertedSourceProblems`：缺件／空／乱码／
 * 原件不在）在它身上只会命中「原件不在」⇒ 任何**重新驱动阶段一**的动作都会把书当场打成 `error`。
 * 这个谓词只回答「是不是那一屏」；怎么处置住 `resume` 那一条分支，四维检查本身一个字不改
 * （那是真书阶段一的内容闸）。豁免登记在 `src/demo-exemptions.js` 的 `demo-phase1-resume-holds`。
 */
function heldDemoAtPhase1(meta) {
  return meta !== null && meta !== undefined && meta.demo === true && meta.phase === 1
}


/**
 * 账上最近一条 hint 是不是那颗「叫醒 AI」的键。
 *
 * 只看**最近一条 hint**：启动恢复在试满之后落的 cta 是它；点键成功会落 `woke:true` 的 hint
 * （于是下一次 resume 回到常规语义），再失败会再落一条**同样带 cta** 的 hint（键不消失）。
 * ⚠️ UI 侧（`src/ui/event-cards.js` 的 `wakeCtaOf`）读同一份账本形状——界面层不许 import
 * `src/workflow/**`（`dev/ui-source-gates.mjs` 的导入方向），所以那一份折叠在 UI 自己那侧；
 * 两侧由 `test/test-restart-wake.mjs` 同时喂（服务端这一支与屏上那颗键）。
 */
function pendingWakeCta(project) {
  const events = readEvents(project)
  for (let i = events.length - 1; i >= 0; i--) {
    if (events[i].type !== 'textbook/hint') continue
    return events[i].data?.cta?.action === 'resume'
  }
  return false
}


/** 动作族 · 转换与推进：'convert-start' / 'retry-convert' / 'nudge' / 'resume' / 'source-remove'。 */
export const actConvert = familyOf('convert', async ({ ctx: ctx, action: action, sessionId: sessionId, project: project, body: body }) => {
  switch (action) {
    case 'convert-start': {
      assertSessionOwned(project, sessionId)
      updateMeta(project, (meta) => { meta.status = 'running' })
      // AFK 开着时，**这一刻**就是这本书的起点（ADR-0049 决策 1）。
      // 已经写过 `since` 就不动它（重试不是新起点）；AFK 关着时它是空转。
      markAfkStart(project)
      void kick(ctx, project)
      return accept({ project })
    }
    case 'retry-convert': {
      assertSessionOwned(project, sessionId)
      updateMeta(project, (meta) => { meta.status = 'running' })
      void kick(ctx, project)
      return accept({ project })
    }
    // 「删掉这份」：用户对**一份**红源表态（ADR-0028 决策 3）。
    // 状态改法在 updateMeta 里（当场新读）；推进交给状态机自己重推——
    // 只要还有别的红源没表态，它照样停在材料准备（「逐个表态」不是「一次性放行」）。
    case 'source-remove': {
      assertSessionOwned(project, sessionId)
      const meta = readMeta(project)
      if (meta === null) {
        return reject(404, '项目不存在')
      }
      const verdict = assertRemovableSource(meta, body)
      if (verdict.ok === false) {
        return reject(verdict.status, verdict.error)
      }
      const file = verdict.source.file
      // 原件先落盘再改账：账上已经摘掉、盘上文件还在，是比反过来更难查的一种不一致。
      //
      // ⚠️ **删不掉 ≠ 本来就不在**（code-review ⑤）：`removeSourceFile` 以前把两者塌成同一个
      // `false`，于是 unlink 失败（占用/权限）时这里照说「原件本来就不在书夹里」并把那一格
      // 从清单摘掉 —— 文件成了没人管的孤儿，用户再也看不到、也点不到了。
      // 现在三档各自说各的：只有 `deleted`／`missing` 才改账，`failed` **不改清单**，
      // 如实告诉用户「删不掉、还在清单上、可以重试」。
      const removal = removeSourceFile(project, file)
      if (removal.outcome === 'failed') {
        // ⚠️ 原样回传 `removal.error` 会把**绝对路径**（`C:\Users\…\sources\讲义.pdf`）带进屏上——
        // `GLOSSARY.md`「产物名」那条规矩：相对路径原文不上屏，机器细节同理。所以详细原因落日志，
        // 回给用户的是**他能使的下一步**。
        ctx.logger.warn(
          `textbook: 删不掉《${file}》这份原件（项目 ${project}）：${removal.error ?? '未知原因'}——那一格已保留在清单上`,
        )
        return reject(500, `《${file}》的原件现在删不掉（可能正被别的程序打开，或没有删除权限）。这一份仍留在材料清单里：关掉占用它的程序、或检查权限后，可以再点一次「删掉这份」。`)
      }
      // 回包里带上「还剩谁」：用户一份一份表过态，屏上与回包都得是当下的名单。
      const remaining = (meta.sources ?? []).filter((item) => item.file !== file)
      // ── 转换稿目录也要收走 ──────────────────────────────
      // ⚠️ **必须在改账之前**取：`removeConvertedSourceArtifact` 要按 `meta.sources[].md` 找
      // 那一格的转换稿目录，而下面那次 `updateMeta` 会把那一格整条摘掉。顺序反了就永远
      // 找不到目录（退化成「永远 missing」，转换稿成孤儿）。
      // ⚠️ 删不掉**不拦这次表态**：原件已经删了、那一格马上要从清单摘了，转换稿留成孤儿
      // 只是占盘；如实记一笔就够（与 `removeSourceFile` 那三档的严格程度不同，这是有意的）。
      const artifact = removeConvertedSourceArtifact(project, file)
      if (artifact.outcome === 'failed') {
        ctx.logger.warn(
          `textbook: 删掉了《${file}》的原件，但它的转换稿目录没删干净（项目 ${project}）：${artifact.error ?? '未知原因'}`,
        )
      }
      updateMeta(project, (state) => {
        state.sources = (state.sources ?? []).filter((item) => item.file !== file)
        // 「屏上还挂着上一轮那句批次报错」是过期的：缺口少了一个，说法要跟着变。
        // 这里**重算**而不是只删字段——用户可能一份一份删，屏上那句话必须始终是当下的份数与名单。
        const failedNow = (state.sources ?? []).filter((item) => convertedState(item) === 'failed')
        if (failedNow.length === 0) delete state.lastErrorHuman
        else state.lastErrorHuman = `还有 ${failedNow.length} 份没转成：${failedNow.map((item) => item.file).join('、')}`
        state.status = 'running'
      })
      appendEvent(project, 'textbook/hint', {
        text: `已删掉《${file}》这份材料（原件也一并删了${removal.outcome === 'missing' ? '；原件本来就不在书夹里' : ''}${
          artifact.outcome === 'deleted' ? '；它的转换稿也一起删了' : ''
        }）`,
      })
      // ── 2026-10 确认点重构那一轮：**站 1 也是「只提示人」那一档** ────────────────
      // 材料清单是**现读**的（`brief.materials`），没有可作废的产物 ⇒ 这里⛔ 不归档、⛔ 不截账本、
      // ⛔ 不清 `meta`、⛔ 不把待办指回，只**多打一句**（spec §4.5 的两处例外之一；
      // spec §3.2 站 1 的强度＝硬闸 2 条 ＋ `pointer`，⛔ 没有重做通路）。
      appendEvent(project, 'textbook/hint', { text: STATION_VALUE_EDIT_HINT })
      // kick 之后 runPhase1 自己判：还剩红源就又停在材料准备，一份不剩就推进。
      // ⚠️ 与上传那一半同一条理由：已经在跑的状态机下一轮就会重读 meta，不起第二个。
      // （「有没有在跑」这个判据经 `isRunning` 取，2026-10 深模块扫描那一轮——原先两处各读一次
      //  `runners.has`、含义只活在各自的注释里。）
      if (isRunning(project) === false) void kick(ctx, project)
      return accept({ project, removed: file, remaining })
    }
    case 'nudge': {
      // 催办：把用户的一句话以 notice 唤醒主 AI（不 cancel、不改账本状态）。
      assertSessionOwned(project, sessionId)
      const meta = readMeta(project)
      const agent = ctx.get('agents')?.get?.(meta?.session)
      if (agent === undefined) { return reject(409, '这个会话没有活着的主 AI') }
      const text = textCoerced(body.text, CONVERT_TEXT_MAX)
      // 用户原话那一支**原样透传**（机器模板契约管不到人写的字）；
      // 只有原话为空时的兜底句才走指针形。
      const noticeText = text === '' ? '【工作台催办】用户在等你推进 → workbench_status' : `【工作台催办】${text}`
      // ⚠️ `reply` 让 try/catch 两条路都只赋值、末尾统一 return（第 2 步）。
      let reply
      try {
        deliverWake(agent, noticeMessage({
          idPrefix: 'tb-nudge',
          text: noticeText,
          summary: '工作台：用户催办',
          projectId: project,
          bookName: meta?.name ?? null,
        }))
        reply = accept({})
      } catch (error) {
        reply = reject(502, `催办没送达：${String(error instanceof Error ? error.message : error)}`)
      }
      return reply
    }
    case 'resume': {
      // 重试/继续（F48，2026-08-23 语义修正）：优先像「戳一下 AI」一样，只给活的主 AI 发一条
      // 「从断点继续」的短提醒——不重发整段交办、不重做当前环节；没有活的主 AI 或发不出去时
      // 才退回旧逻辑：机器在等 AI（pendingStage）→ 重新交办唤醒；否则重新推状态机。
      //
      // 2026-12-12 崩溃恢复那一轮（spec 未测矩阵 15「用户重复点恢复」）：
      //   · **逐本锁**——同一本书的恢复与启动续跑不会并发改同一份 meta／账本；
      //   · **并发合并**（`coalesce`）——连点两下 / `Promise.all` 两发时只跑一遍，
      //     于是只投一条消息、只记一笔账。⚠️ 这不是「永久去重」：隔一会儿再点是两次独立的
      //     用户动作，各投一条（那是「按一下就该回一句」的动作回执，⛔ 不许被吞）。
      assertSessionOwned(project, sessionId)
      return await withBookLock(project, () => resumeProject({ ctx, project }), { coalesce: true })
    }
  }
})


/**
 * `resume` 的本体（2026-12-12 崩溃恢复那一轮 起从动作族 `switch` 里提出来的：动作族那一格只留「守卫 ＋ 上锁」）。
 *
 * @param {{ctx: object, project: string}} input
 * @returns {Promise<{status: number, json: object}>}
 */
async function resumeProject({ ctx, project }) {
  const resumeMeta = readMeta(project)
  if (resumeMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
  const clearedPause = resumeMeta.pause !== null && resumeMeta.pause !== undefined
  // 「已继续」事件先落（账本那一笔），清暂停标记与置 running 交给下面的 updateMeta 改法。
  if (clearedPause) appendEvent(project, 'textbook/resume', {})
  // 账上挂着「叫醒 AI」那颗键时，点 resume **只重试叫醒**——
  // 不重发整段交办（`pendingStage` 已在账上，重发会多一条 `stage-start`），也不排下一轮
  // 自动重试（⛔ 不无限循环）：成功记一条 `woke:true`，失败再记一条并把出口仍指向那颗键。
  // ⚠️ 2026-12-12 崩溃恢复那一轮 起这一跳走 `wakeOnce`：注册表里没有会话时**先请宿主把会话载回再叫**
  // （headless 上没有会话控制面 ⇒ 与改造前逐字同形，仍是 `no-agent`）。
  if (resumeMeta.pendingStage !== null && resumeMeta.pendingStage !== undefined && pendingWakeCta(project)) {
    const wake = await wakeOnce(ctx, project)
    updateMeta(project, (meta) => {
      if (clearedPause) meta.pause = null
      meta.status = 'running'
    })
    if (wake.woke === true) {
      appendEvent(project, 'textbook/hint', { text: wakeOkHintText(), woke: true })
    } else {
      appendEvent(project, 'textbook/hint', {
        text: wakeStillFailedHintText(wake.reason),
        wakeFailure: { reason: wake.reason, trigger: 'resume' },
        cta: { action: 'resume', label: WAKE_CTA_LABEL },
      })
    }
    return accept({ project, woke: wake.woke })
  }
  // 注册表里没有活的主 AI 时，**先请宿主把会话载回**再判断这一支能不能走（2026-12-12 崩溃恢复那一轮 最小一跳）。
  // ⚠️ 载回失败/服务缺席时 `agent` 仍是 undefined，落到下面旧的两条出口——行为逐字不变。
  // ⚠️ `?? ctx.agents` 那一半**不能删**：`test-collab-backend` 的 F48 夹具只摆 `ctx.agents`、
  // 不摆 `ctx.get('agents')`（宿主 ctx 上两种读法都在，动作层两种都得认）。
  let agent = (ctx.get('agents') ?? ctx.agents)?.get?.(resumeMeta.session)
  if (resumeMeta.demo !== true && agent === undefined) {
    const resolved = await ensureSessionAgent(ctx, resumeMeta.session)
    agent = resolved.agent
  }
  if (resumeMeta.demo !== true && agent !== undefined) {
    try {
      const label = stageLabel(resumeMeta.pendingStage, resumeMeta.pendingGate ?? null)
      // §十二 的规则正文与「暂停那一刻还有几个在跑」都挂在这条通知上。
      // **只能在这里给**：触发 §十二 注入的那一行读 `meta.pause`，而下面 `updateMeta` 就把它清成
      // `null`（有意行为）；恢复后 AI 又常常不会再领一次任务说明书，brief 补不上。
      // 「那一刻的数」＝`resumeMeta.pause`（**清掉之前**读的那一份，不必去账本里捞）；
      // 正文运行时从源文取（`pauseHandoverBlock`），代码里没有第二份手抄。
      // ⚠️ 覆盖边界：只有这一条分支（有活主 AI）发通知；另两条分支（`handoffAndDrive`／`kick`）
      // 不发 ⇒ 那一支只剩指针兜底，裁决与理由见当时的施工记录。
      const handover = clearedPause ? pauseHandoverBlock(resumeMeta.pause) : null
      // 指针行只给「一行 · 一个指针」，步骤住在 `stage-brief` 里。
      // 暂停交接块按第 3 条原样接在指针行之后（空行分隔），形状判据只量指针行。
      const text = resumeNoticeText(label, handover, resumeMeta.name)
      const message = noticeMessage({
        idPrefix: 'tb-resume',
        text,
        summary: `工作台：用户点了「让 AI 接着干」（${label || '当前环节'}）`,
        projectId: project,
        bookName: resumeMeta.name,
      })
      // 第 4 条：发出前量一次；非空只 warn、仍然发（叫醒堵死的代价更大）。
      const shapeProblems = injectionShapeProblems(text)
      if (shapeProblems.length > 0) {
        ctx.logger.warn(`textbook: 恢复消息形状不合契约（${shapeProblems.join('；')}；消息 ${message.id}）`)
      }
      deliverWake(agent, message)
      if (!clearedPause) appendEvent(project, 'textbook/resume', {})
      // 状态改动走 updateMeta（当场新读）：上面 appendEvent 已经推进过账高，
      // 原先拿函数开头那份旧状态整份写回会把账高打回去。
      updateMeta(project, (meta) => {
        if (clearedPause) meta.pause = null
        meta.status = 'running'
      })
      return accept({ project, woke: 'continue' })
    } catch (error) {
      ctx.logger.warn(`textbook: 继续（叫醒）失败，退回旧重试路径: ${String(error instanceof Error ? error.message : error)}`)
    }
  }
  // 演示书**停在阶段一**（`demo-run` 建出来那一屏）时，「▶ 继续」
  // **只清暂停**、⛔ 不重进阶段一。那一屏的源是占位（展示态，见 `heldDemoAtPhase1`），一重进
  // `runPhase1` 就会被四维检查判「原件不在」⇒ 书当场转 `error`，而用户只是点了「暂停 → 继续」
  // （真会话 2026-11-03 确定性复现两次）。正常推进路径不经过这里（那一屏由
  // `demo-run { mode:'next' }` 直接补 `phase-end(1)` 往下走）⇒ 这条分叉只对「阶段一被人为
  // 重新驱动」那一支生效，真书那一支一个字没改（`test-collab-backend.mjs` 的 F41b ②③ 钉住）。
  if (heldDemoAtPhase1(resumeMeta)) {
    updateMeta(project, (meta) => { if (clearedPause) meta.pause = null })
    return accept({ project })
  }
  if (resumeMeta.pendingStage !== null && resumeMeta.pendingStage !== undefined) {
    updateMeta(project, (meta) => {
      if (clearedPause) meta.pause = null
      meta.status = 'running'
    })
    handoffAndDrive(ctx, project, resumeMeta.pendingStage, resumeMeta.pendingGate ?? null)
    return accept({ project, woke: true })
  }
  updateMeta(project, (meta) => {
    if (clearedPause) meta.pause = null
    meta.status = 'running'
  })
  void kick(ctx, project)
  return accept({ project })
}
