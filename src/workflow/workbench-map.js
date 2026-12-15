/**
 * 工作台的**只读操作地图**（commit 24437c90）。
 *
 * ## 它答什么
 *
 * 主 AI 问一次（`workbench_act(action=map)`）就拿到四项事实 ＋ 当前可用的语料条目名单：
 *   ① **这一站谁动手**——人点键／机器跑／AI 判断；
 *   ② **凭据是否就绪（含来源）**——三态：已配置／未配置／读取失败，⛔ 回包里没有明文字节；
 *   ③ **失败时看哪里**——与站卡「■ 失败路径」同一份（⛔ 不另写一张修法表）；
 *   ④ **此刻有哪些通道可用**——动作登记按「谁能调」分出来的五组通道（含「内部／未暴露」）；
 *   ⑤ 语料条目名单——从注册面 `createCorpusProvider().list()` 现算（⛔ 不手抄、⛔ 不建第二份枚举）。
 *
 * ## 每一项的来源（⛔ 不新写一张与生产并列的手写站表）
 *
 * | 回包格 | 来源（生产枚举／函数） |
 * | --- | --- |
 * | `stage`／`stageLabel` | `domain-rules.js` 的 `ACT_STAGES`（成员面）＋ `STAGE_HUMAN`（界面词） |
 * | `who` | 有 `pendingStage` ⇒ AI 判断（`stage-brief`／`stage-submit` 是主笔的活）；没有 ⇒ `stationOf()` 非空＝人点键（确认点），`foldGate()` 在等拍板（且**不是** `skipped` 那一档）＝人点键，否则机器跑 |
 * | `credential` | `mineru-lib.js` 的 `mineruTokenStatus()`——settings → env → credentials 的**唯一读序**，加「读失败」三态 |
 * | `failure` | `engine.js` 的 `stageFailureLines()`（站卡「■ 失败路径」那一块的同一份实现） |
 * | `channels` | `contract-actions.js` 的 `listContractActions()`：按 `workbenchExposure` × `agentCallable` 分五组（`mapChannelOf` 是唯一分组器，每条规范动作恰好进一组） |
 * | `corpus` | `skill-corpus.js` 的 `createCorpusProvider().list()`——含 commit 22ba0e81 之后注册的入口条目 |
 *
 * ## 窄处（⛔ 别把这一页读成全量状态机）
 *
 * · **只答「此刻」**：站号／凭据／通道都按调用时现算；老书停在未登记的站时 `stage` 回 `null`、
 *   `who.key=unknown`，⛔ 不猜成某个生产站。
 * · **`who` 只分四档**（`agent`／`human`／`machine`／`unknown`），它答的是「下一步该谁动」，
 *   ⛔ 不列「这一步具体点哪个键」——键名归站卡与动作目录，本函数不另拼一份。
 * · **`channels` 是能力面不是菜单**：它按目录的暴露标记数出「只有人能点／人点了 AI 也可代调／
 *   只由 AI 调／只读展示／内部未暴露」五组，五组之和**等于** `listContractActions().length`
 *   （⛔ 不是四组：`retry-convert`／`debug-spawn` 两个标记都是空，归第五组「内部未暴露」），
 *   ⛔ 不筛「这一站哪几个真可用」（那要读整本书的进程状态，归 `workbench_status` 的按工序切片）。
 * · **`corpus` 只给名字**：正文仍归 provider 的 `get()`；名单随 commit 22ba0e81 的入口条目自动长出来，
 *   本文件⛔ 不判断「哪一条是入口」。
 * · **凭据不返回明文**：`unreadable` 只记文件名级（`settings`／`credentials`），
 *   ⛔ 不返回路径、⛔ 不返回明文；`readSettings()` 的旧口径（读坏＝`{}`）不动。
 * · **「只读」不等于零字节副作用**：凭据格走 `mineruTokenStatus()`，它经设置读序调
 *   `tightenSettingsFileMode()`——settings.json 权限宽于 0600 时会被收紧到 0600
 *   （**只动权限、不写内容**，与设置页同一条路）。⛔ 别把这张地图读成「一个字节都不碰」。
 */
import { ACT_STAGES, STAGE_HUMAN, gateHuman } from '../domain-rules.js'
import { listContractActions } from '../contract-actions.js'
import { mineruTokenStatus } from '../mineru-lib.js'
import { createCorpusProvider } from '../skill-corpus.js'
import { stationOf } from './station-route.js'
import { stationTitle } from './decision-record.js'
import { foldGate, stageFailureLines } from './engine.js'

/**
 * 三态闭集（回包用这一份；判据 `test/test-map-action.mjs` 自己手写一份冻结期望，
 * ⛔ 不共用——按本仓「冻结期望手写」的规矩）。
 */
export const MAP_CREDENTIAL_STATES = Object.freeze(['configured', 'missing', 'unreadable'])

/**
 * 这一站是谁的活（纯派生，见文件头那张来源表）。
 *
 * @param {object} meta 书账本
 * @param {string} project 书 id（`stationOf`／`foldGate` 要读盘）
 * @param {string|null} stage `ACT_STAGES` 里的成员，或 `null`
 * @param {string|null} unknown `pendingStage` 不在 `ACT_STAGES` 里时的那一格
 * @returns {{ key: 'agent'|'human'|'machine'|'unknown', line: string }}
 */
function whoFactOf(meta, project, stage, unknown) {
  if (unknown !== null) {
    return {
      key: 'unknown',
      line: `未知：这本书停在未登记的阶段「${unknown}」，先看 workbench_status 的事件与书夹账本`,
    }
  }
  if (stage !== null) {
    const label = STAGE_HUMAN[stage] ?? stage
    const gateNote = stage === 'gate'
      ? `；方案由你写，写完等用户拍板（${gateHuman(meta?.pendingGate ?? '1')}）`
      : ''
    return { key: 'agent', line: `AI 判断：这一站（${label}）由你按站卡推进${gateNote}` }
  }
  const station = stationOf(meta, project)
  if (station !== null) {
    return { key: 'human', line: `人点键：${stationTitle(station)} 在等用户在界面拍板` }
  }
  const gate = foldGate(project)
  // ⚠️ 还要再减一格 `skipped`：AFK 代拍跳过某一关时**不落 `gate-decision`**（走 `markUnverified`），
  // `foldGate` 永远折出 `awaiting`——只认 `awaiting` 会让地图一直说「人点键：在等用户拍板」，
  // 而那一关机器已经越过去了（2026-12-11 真书 `book-mxivz72t`）。跳过就落到下面「机器跑」那一行，
  // ⛔ 不在这里为它新造一个 `who.key`（四档闭集不动）。
  if (gate !== null && gate.status === 'awaiting' && gate.skipped !== true) {
    return { key: 'human', line: `人点键：${gateHuman(gate.gate)} 的方案已交，等用户在界面拍板` }
  }
  return {
    key: 'machine',
    line: '机器跑：当前没有等人或 AI 的站，材料转换与状态推进由机器自动跑（⛔ 不用自己写脚本）',
  }
}

/**
 * 凭据三态：回一句话 ＋ 脱敏事实（⛔ 明文一个字节都不进回包）。
 *
 * ⚠️ **不是零副作用**：`mineruTokenStatus()` 经设置读序会调 `tightenSettingsFileMode()`——
 * settings.json 权限宽于 0600 时**只收紧权限、不改内容**（与设置页同一条路）。
 *
 * @returns {{ state: string, configured: boolean, source: string|null, masked: string|null,
 *   unreadable: string[], line: string }}
 */
function credentialFactOf() {
  const status = mineruTokenStatus()
  const state = MAP_CREDENTIAL_STATES.includes(status.state)
    ? status.state
    : (status.configured === true ? 'configured' : 'missing')
  const source = status.source ?? null
  const masked = status.masked ?? null
  const unreadable = Array.isArray(status.unreadable) ? [...status.unreadable] : []
  let line
  if (state === 'configured') {
    line = `已配置：来源 ${source}，脱敏值 ${masked}；转换可以直接用`
  } else if (state === 'unreadable') {
    line = `读取失败：${unreadable.join('、')} 在盘上却读不出来（文件损坏或无权限），按未配置处理；先修文件或改用环境变量`
  } else {
    line = '未配置：设置／环境变量／凭据文件都没有 MinerU Token；转换会失败'
  }
  return { state, configured: status.configured === true, source, masked, unreadable, line }
}

/**
 * 失败路径：站卡「■ 失败路径」那一块的原样行（⛔ 不另写修法）。
 *
 * @returns {{ lines: string[] }}
 */
function failureFactOf(meta, stage, unknown) {
  if (stage !== null || unknown !== null) {
    const lines = stageFailureLines(stage ?? unknown, { finalRedoNote: meta?.finalRedoNote ?? null })
    return { lines: Array.isArray(lines) ? [...lines] : [] }
  }
  return { lines: ['- 当前没有站卡：失败先看 workbench_status 的事件行与书夹的过程账本'] }
}

/**
 * 一条规范动作落在哪一组通道（**唯一分组器**；回包与判据同吃这一份）。
 *
 * 五组按 `workbenchExposure` × `agentCallable` 分：`read-only`／`human-only`／
 * `human-and-agent`／`agent-only`，外加 `internal`——两个标记都是空的那批
 * （`workbenchExposure=null`、`agentCallable=false`，如 `retry-convert`／`debug-spawn`）：
 * 界面不暴露、主笔也不调，但**必须被数到**（四组口径过去因此少算两条）。
 * 落在五组之外（冒出一个新的 exposure 取值）回 `null`，判据 `test/test-map-action.mjs`
 * 按 `listContractActions()` 逐条断「恰好进一组」，多一个未知值当场红。
 *
 * @param {{ workbenchExposure?: string|null, agentCallable?: boolean }} action
 * @returns {'human-only'|'human-and-agent'|'agent-only'|'read-only'|'internal'|null}
 */
export function mapChannelOf(action) {
  const exposure = action?.workbenchExposure ?? null
  const agentCallable = action?.agentCallable === true
  if (exposure === 'read-only') return 'read-only'
  if (exposure === 'callable') return agentCallable ? 'human-and-agent' : 'human-only'
  if (exposure === null) return agentCallable ? 'agent-only' : 'internal'
  return null
}

/** 五组的键序与每组的回包人话（`mapChannelOf` 的取值面）。 */
const CHANNEL_LINES = {
  'human-only': (n) => `工作台界面：${n} 个键只能用户点（AI 不代按）`,
  'human-and-agent': (n) => `工作台界面：${n} 个键用户可点，用户明确同意后主笔也可代调`,
  'agent-only': (n) => `工作台动作：${n} 个动作由主笔自己调（内务）`,
  'read-only': (n) => `工作台动作：${n} 个只读展示动作`,
  internal: (n) => `工作台动作：${n} 个动作既不暴露给界面、也不进 AI 闭包（内部／兼容路径）`,
}

/**
 * 通道：动作登记按「谁能调」分出来的五组（⛔ 不筛「这一站哪几个真可用」）。
 *
 * @returns {{ key: string, count: number, line: string }[]}
 */
function channelFactsOf() {
  const counts = new Map()
  for (const action of listContractActions()) {
    const key = mapChannelOf(action)
    if (key === null) continue // 未知 exposure：不进任何一组（判据按生产枚举逐条断，会红）
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return Object.keys(CHANNEL_LINES).map((key) => ({
    key,
    count: counts.get(key) ?? 0,
    line: CHANNEL_LINES[key](counts.get(key) ?? 0),
  }))
}

/**
 * 当前可用的语料条目名单——**注册面现算**（commit 22ba0e81 的入口条目进来之后自动出现在这里）。
 *
 * @returns {Promise<string[]>}
 */
async function corpusNamesOf() {
  const entries = await createCorpusProvider().list()
  return entries
    .map((entry) => entry?.name)
    .filter((name) => typeof name === 'string' && name !== '')
}

/**
 * 拍一张**只读**地图：四项事实 ＋ 语料条目名单。⛔ 不写任何内容、⛔ 不改 `meta`。
 *
 * ⚠️ **唯一会碰盘的地方**：凭据格调 `mineruTokenStatus()`，它顺带把权限宽于 0600 的
 * settings.json **只收紧权限**（`tightenSettingsFileMode()`，与设置页同一条路）——不写内容。
 *
 * @param {{ project: string, meta: object }} input
 * @returns {Promise<object>}
 */
export async function workbenchMapOf({ project, meta }) {
  const pending = typeof meta?.pendingStage === 'string' && meta.pendingStage !== '' ? meta.pendingStage : null
  const stage = pending !== null && ACT_STAGES.includes(pending) ? pending : null
  const unknown = pending !== null && stage === null ? pending : null
  return {
    stage,
    stageLabel: stage === null ? null : (STAGE_HUMAN[stage] ?? null),
    who: whoFactOf(meta, project, stage, unknown),
    credential: credentialFactOf(),
    failure: failureFactOf(meta, stage, unknown),
    channels: channelFactsOf(),
    corpus: await corpusNamesOf(),
  }
}
