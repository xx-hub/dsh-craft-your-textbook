/**
 * AFK（无人在场的造书）· **按书的一档开关**——`meta.afk` 的形状与唯一写点
 * （口径的权威出处＝[`ADR-0049`](../../docs/adr/0049-AFK造书的射程与代拍边界.md)
 * 决策 1／9／10 与 `.scratch/afk/spec.md` 决定 1／4）。
 *
 * ## 这一格是什么
 *
 * `meta.afk = { on, since, offAt?, offReason?, preset? }`：
 *   · `on` 是**此刻**开没开（⛔ 不是「曾经开过」——布尔表达不了「开过又关了」）；
 *   · `since` 是**这一次开启**的时刻；起点是「点上传那一刻」（`convert-start` 写它，⛔ 不是建档）；
 *   · `offAt`／`offReason` **只在关过之后才长**（⛔ 不填 `null` 占位——与结论件那条
 *     「没有值就不长这个键」同一口径）；
 *   · `preset`（预选面那一轮）是勾上之后在站 1 选清的三组：`{values:{route, form?, selection}, at, eventId}`。
 *     它与开关同一次写、回退时整份被快照拉走（有意的，见 spec 决定 4）；`on:false` 不删它。
 *
 * ⚠️ **本模块只装这一格**（含预选那一格与它的写前校验/目录读点）：不代拍任何一站、不判停、
 * 不投影界面（那一轮用它的读面）。三张票都从这里取同一个写点，⛔ 不各写一份写 `meta.afk` 的代码
 * （当时的「停」明写要复用本模块）。
 *
 * ## 为什么 import `./engine/store.js` 而不是 facade `../engine.js`
 *
 * facade 反过来要 import 本模块（当时的停与恢复住在引擎的推进环里），从 facade 取 `updateMeta`
 * 就是一条**环**。`store.js` 是状态读写那一层（ADR-0016 决策 2 的四个写入口之一），
 * 方向只往下一层，不成环——与 `decision-record.js` 自读账本同一条理由。
 */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { readResource, RESOURCES_DIR } from '../content-lib.js'
// 「普通对象」判定只有零依赖叶子那一份（本文件原先手写的同形副本已删：`test-book-shape` 的
// 「对象判据只有一份定义」逐条扫函数体，同形不同名也算第 2 份）。
import { isPlainObject } from '../plain-object.js'
import {
  FORM_DIR_REL,
  FORM_ROUTE_VALUES,
  FORM_SELECTION_VALUES,
  formSelectionProblems,
  isFormAssetSlug,
} from '../form-asset.js'
import { readMeta, updateMeta } from './engine/store.js'

/** `meta` 上这一格的名字（读侧／投影侧的唯一字面量）。 */
export const AFK_KEY = 'afk'

/**
 * 两种代拍的 `skipReason`（当时的账上取值，权威面＝spec 决定 4）。
 *
 * ⚠️ 两个值**必须分得开**：复盘时要能一眼数出「这本书有几站是盖过去的」。
 *   · {@link AFK_SKIP_REASON}：机器硬闸过了，机器代拍；
 *   · {@link AFK_NO_JUDGE_REASON}：这一站没有机器硬闸，记成「未验」（没人实质判过）。
 */
export const AFK_SKIP_REASON = 'afk'
export const AFK_NO_JUDGE_REASON = 'afk-no-judge'

/**
 * 第三档：**按站 1 的预选落实**（`ADR-0049` Amendment 3、spec 决定 4）。
 *
 * 与另外两个值分得开：`afk` ＝ 机器硬闸过了；`afk-no-judge` ＝ 没有硬闸、记成未验；
 * 这一档 ＝ 用户在上传前勾过的那几根轴由机器照值落实，结论件带 `preset` 引用
 * （`{eventId, at, values}`，指回勾选那一刻的人工动作事件）。
 *
 * ⚠️ 预选值落地时⛔ **不签 `decidedBy:'human'`**：结论件的署名校验只认 5 分钟内、同动作的
 * 人工事件（`decision-record.js` 的 `HUMAN_EVENT_MAX_AGE_MS`），而预选发生在站 1——签 human
 * 会被写点降级成 machine ＋ `no-human-event`，反而把账弄脏。
 */
export const AFK_PRESET_REASON = 'afk-preset'


/** 用户关掉 AFK 却没写理由时，`offReason` 的那一句（⛔ 不留空串：空串看起来像「没有理由」）。 */
export const AFK_OFF_REASON_USER = 'user'

/** 一次 ISO 8601 时刻（注入点留给判据：时间不参与判定，只参与「换新了没有」）。 */
function isoNow(now) {
  const value = typeof now === 'function' ? now() : now
  const date = value instanceof Date ? value : new Date(value ?? Date.now())
  return date.toISOString()
}

/**
 * 盘上这一格（没有／形状不对 ⇒ `null`）。
 *
 * ⚠️ 形状不对**当没有**（而不是当「开着」）：一个坏掉的格子不该让整本书进入代拍。
 * 代价写在这里：坏格子的书会被当成「没开 AFK」，用户再开一次就覆盖成好形状。
 */
export function readAfk(meta) {
  const raw = meta?.[AFK_KEY]
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (typeof raw.on !== 'boolean') return null
  return raw
}

/** 这本书**此刻**开着 AFK 吗（`on === true`；缺这一格＝关）。 */
export function afkOn(meta) {
  return readAfk(meta)?.on === true
}

/**
 * **这一跳现在谁能按**（唯一判据）。
 *
 * 返回 `'human'`（只有人手）或 `'afk-machine'`（用户已声明不介入，机器可代拍）。
 * 判据只此一处：`afkOn(meta)` 决定这两档，⛔ 不许在 `actions/gates.js`／
 * `actions/collab-signals.js`／`agent-tool.js` 各写一份「AFK 开没开」。
 *
 * 目前有两个消费者，各是**一个动作**的一格：
 *   · `final-approve`：`'human'` 时 handler 拒绝自报机器来的请求（人手那一跳照旧）；
 *   · 建豁免（`waive`）：`'human'` 时 agent 通道一律 400，`'afk-machine'` 时才许机器代记。
 * ⚠️ 静态 `agentCallable` 是一格布尔，表达不了「按 AFK 开关」——所以 `waive` 落的是运行时判据，
 *    而 `final-approve` 静态改成 `agentCallable:false`，AFK 开时的机器路走
 *    `afk-takeover.js` 的 `takeFinalApprove`（内部直调 gates 的 handler，不查动作目录）。
 * ⚠️ 演示书不接管（`afk-takeover.js` 文件头），它的 `awaiting-final-approval` 由演示支置下、
 *    靠人在界面上点那一颗键 ⇒ 演示书**不在这里**另开一档：`meta.demo` 不参与本判据。
 *
 * @param {object|null} meta 书账本
 * @returns {'human'|'afk-machine'}
 */
export function decisionRightsOf(meta) {
  return afkOn(meta) ? 'afk-machine' : 'human'
}


/**
 * watchdog **租约**（2026-12-12 会话收口那一轮）：`meta.afkLease = {until, why}`。
 *
 * 病：转换／LLM 在飞的那十几分钟里账本一条事件都没有，卡死判定会把「机器正在干活」读成
 * 「这一站卡住了」，于是催办——催到一个正在干活的 AI 头上。租约是那个窗口的**机器自证**：
 * 写它的那一步说清「到 `until` 之前我在干活，别催」。
 *
 * 几个边界（施工方案定的口径）：
 *   · 只有**转换**写租约（15 分钟）；「LLM 在飞」不写租约，读 `agent.status === 'running'`；
 *   · 到期即失效（⛔ 不续租、⛔ 不靠它判停）——崩溃后最坏也就多等一个窗口；
 *   · 按书写（就在那本书的 `meta` 里），另一本书的租约不影响这一本。
 */
export const AFK_LEASE_KEY = 'afkLease'

/** 转换租约的时长（15 分钟；`why` 只认 `convert` 这一档，留字段给以后的写点）。 */
export const AFK_LEASE_MS = 15 * 60 * 1000

/**
 * 读租约（形状不对当没有）。
 *
 * @param {object|null} meta
 * @returns {{until: number, why: string}|null}
 */
export function readAfkLease(meta) {
  const raw = meta?.[AFK_LEASE_KEY]
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const until = Number(raw.until)
  if (!Number.isFinite(until) || until <= 0) return null
  return { until, why: typeof raw.why === 'string' ? raw.why : '' }
}

/**
 * 租约此刻还活着吗（`until` 严格晚于 `now`；到期即失效）。
 *
 * @param {object|null} meta
 * @param {number} [now]
 * @returns {boolean}
 */
export function afkLeaseActive(meta, now = Date.now()) {
  const lease = readAfkLease(meta)
  return lease !== null && lease.until > Number(now)
}

/**
 * 写一份租约（**唯一写点**）：`until = now + AFK_LEASE_MS`。
 *
 * @param {string} projectId
 * @param {string} [why] 这一份租约在等什么（今天只有 `convert`）
 * @param {number} [now]
 * @returns {{until: number, why: string}|null}
 */
export function writeAfkLease(projectId, why = 'convert', now = Date.now()) {
  const until = Number(now) + AFK_LEASE_MS
  const lease = { until, why: String(why) }
  updateMeta(projectId, (state) => { state[AFK_LEASE_KEY] = lease })
  return lease
}

/** 删掉租约（转换收口的两处 `converting = false` 与重启清标记那一处都走它）。 */
export function clearAfkLease(projectId) {
  updateMeta(projectId, (state) => { delete state[AFK_LEASE_KEY] })
}

/**
 * 预选那三根轴的闭集（路线／选材）——**与体式自己的 `supports` 两维同一份闭集**，
 * ⛔ 不在这里手抄第二份（`src/form-asset.js` 是唯一出处）。
 */
export const AFK_PRESET_ROUTE_VALUES = FORM_ROUTE_VALUES
export const AFK_PRESET_SELECTION_VALUES = FORM_SELECTION_VALUES

/**
 * 盘上 `resources/references/forms/*.md` 的**全文表**（slug → 全文）。
 *
 * 只列真住在盘上的体式（索引页 `README.md` 由 `isFormAssetSlug` 排除）。目录读不出 ⇒ 空表
 * （**如实失败**：读不到就不摆选项、也选不了，⛔ 不回落任何默认体式）。
 *
 * ⚠️ 这里是**唯一**的读盘点：写点 400（`actions/books.js`、`actions/gates.js`）、
 * 预选落实前的复核（`actions/gates.js`）与界面目录投影（`workflow.js` 的 `formsCatalog`）
 * 都从它取，⛔ 不各写一份 `readdirSync`。
 */
export function readFormAssetTexts() {
  const texts = new Map()
  const dir = join(RESOURCES_DIR, ...FORM_DIR_REL.split('/').filter(Boolean))
  let names = []
  try { names = readdirSync(dir) } catch { return texts }
  for (const name of names) {
    if (!name.endsWith('.md')) continue
    const slug = name.slice(0, -3)
    if (!isFormAssetSlug(slug)) continue
    const read = readResource(`${FORM_DIR_REL}${name}`)
    if (read.ok) texts.set(slug, read.text)
  }
  return texts
}

/**
 * 请求体／盘上那一格 → 预选的三组值（形状归一，⛔ 不判合法性）。
 *
 * `form` 缺省／`null`／空串 ⇒ 这一格**不长**（「不选体式」＝不写 `values.form`，与老书的缺格同形）。
 *
 * @param {unknown} raw `body.preset` 或 `meta.afk.preset`
 * @returns {{route: unknown, selection: unknown, form?: unknown}|null}
 */
export function afkPresetValuesOf(raw) {
  if (!isPlainObject(raw)) return null
  const values = { route: raw.route, selection: raw.selection }
  if (raw.form !== undefined && raw.form !== null && raw.form !== '') values.form = raw.form
  return values
}

/**
 * 预选值是否成立（**写点与落实点共用这一份口径**；spec 决定 4 的「一处口径」）。
 *
 * 三判：① `route`／`selection` 在闭集里；② `form`（若有）是盘上真有的 slug；
 * ③ 那份体式的 `supports` 覆盖这本书的 `route × 选材`（判法复用 `formSelectionProblems`，
 * ⛔ 不在这里另写一份支持矩阵）。文案说人话，⛔ 不说「矩阵」。
 *
 * 枚举面窄处：`form` 缺席时只判前两轴（「不选体式」没有骨架可验，⛔ 不拿它去查盘）；
 * 盘上目录读不出时任何 `form` 都会被判「找不到」——那是如实失败（找不到就选不了）。
 *
 * @param {{route?: unknown, selection?: unknown, form?: unknown}|null} values
 * @param {{texts?: Map<string,string>|Record<string,string>}} [options] 体式全文表（判据可注入）
 * @returns {string[]} 问题串（空数组＝成立）
 */
export function afkPresetProblems(values, { texts = readFormAssetTexts() } = {}) {
  if (!isPlainObject(values)) return ['预选要有三组取值：体裁／选材／路线']
  const problems = []
  if (!AFK_PRESET_ROUTE_VALUES.includes(values.route)) {
    problems.push('路线只能是「人读」或「只让 AI 老师带着学」')
  }
  if (!AFK_PRESET_SELECTION_VALUES.includes(values.selection)) {
    problems.push('选材只能是「整本」（full）或「文海拾贝」（excerpt）')
  }
  if (!Object.hasOwn(values, 'form')) return problems
  // 体裁那一格：存在性 ＋ 路线×选材由 `formSelectionProblems` 判（形状那一半也归它）。
  problems.push(...formSelectionProblems({ form: values.form }, {
    route: values.route,
    selection: values.selection,
    texts,
  }))
  return problems
}

/**
 * 盘上预选那一格（形状不对 ⇒ `null`，⛔ 不猜）。
 *
 * 形状：`meta.afk.preset = {values:{route, form?, selection}, at, eventId}`（spec 决定 4）。
 * `eventId` 指回预选那一刻的人工动作事件（`workbench` adapter 的 `human-action` 那一笔）。
 *
 * @param {object|null|undefined} meta 书状态
 * @returns {{values: {route: string, selection: string, form?: string}, at: string, eventId: string}|null}
 */
export function afkPresetOf(meta) {
  const raw = readAfk(meta)?.preset
  if (!isPlainObject(raw)) return null
  const values = afkPresetValuesOf(raw.values)
  if (values === null) return null
  if (!AFK_PRESET_ROUTE_VALUES.includes(values.route)) return null
  if (!AFK_PRESET_SELECTION_VALUES.includes(values.selection)) return null
  if (values.form !== undefined && (typeof values.form !== 'string' || !isFormAssetSlug(values.form))) return null
  if (typeof raw.eventId !== 'string' && typeof raw.eventId !== 'number') return null
  const eventId = String(raw.eventId)
  if (eventId === '') return null
  if (typeof raw.at !== 'string' || Number.isNaN(Date.parse(raw.at))) return null
  return { values, at: raw.at, eventId }
}

/**
 * 建档请求体里那一格 → `meta.afk`（只认 `{ on: true }`）。
 *
 * 默认**不写**这一格（＝关）：⛔ 不落 `{on:false}`——「没有这一格」与「这一格是假的」
 * 长得一样，复盘时分不出「从没开过」与「关过」。
 *
 * @param {object|null|undefined} body `book-create` 的请求体
 * @returns {{on: true, since: null}|null} 要写进 meta 的那一格；`null` ⇒ 不写
 */
export function afkCreateField(body) {
  const raw = body?.[AFK_KEY]
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null
  if (raw.on !== true) return null
  // ⚠️ `since` 此刻是 `null`：用户还没上传（起点＝点「上传」那一刻，见 {@link markAfkStart}）。
  return { on: true, since: null }
}

/**
 * 起点：`convert-start` 那一刻写 `since`（ADR 决策 1）。
 *
 * 已经写过 `since` 就**不动**它：重试转换（`retry-convert`）不是新的起点，
 * 换掉它会让「这本书跑了多久」从头再数。
 *
 * @param {string} projectId
 * @param {() => Date} [now] 注入点（判据用固定时刻）
 * @returns {object|null} 写进去的那一格；没开 AFK／项目不在 ⇒ `null`
 */
export function markAfkStart(projectId, now = () => new Date()) {
  const meta = readMeta(projectId)
  const afk = readAfk(meta)
  if (afk === null || afk.on !== true) return null
  if (typeof afk.since === 'string' && afk.since !== '') return afk
  const next = updateMeta(projectId, (state) => {
    state[AFK_KEY] = { ...afk, since: isoNow(now) }
  })
  return readAfk(next)
}

/**
 * **关／开 AFK 的唯一写点**（第 4 条；当时的「停」也走它）。
 *
 * · `on:false` ⇒ 写 `offAt` ＋ `offReason`（理由为空时落 {@link AFK_OFF_REASON_USER}）；
 * · `on:true`  ⇒ **换新** `since`、清掉 `offAt`／`offReason`；
 * · `preset`（可选，**已校验**的 `{values, at, eventId}`）⇒ 与开关**同一次** `updateMeta` 写进
 *   `meta.afk.preset`，并把 `meta.route` 写成预选的路线（spec 决定 4：「预选即锁」）。`on:false`
 *   或没给 `preset` 时**保留**盘上那一格（暂停再开不该把预选弄丢）。
 * · ⛔ **不碰任何一站的结论件**——已经代拍过的不追溯（ADR 决策 1）。
 *
 * @param {string} projectId
 * @param {{on: boolean, reason?: string, preset?: {values: {route: string, form?: string}, at: string, eventId: string}|null}} input
 * @param {() => Date} [now]
 * @returns {object|null} 写进去的那一格；项目不在 ⇒ `null`
 */
export function setAfk(projectId, { on, reason, preset } = {}, now = () => new Date()) {
  const meta = readMeta(projectId)
  if (meta === null) return null
  const prev = readAfk(meta)
  // 预选那一格：给了新的（只在开的那一支收）就用新的；否则沿用盘上那一份（暂停／继续都带走它）。
  const prevPreset = afkPresetOf(meta)
  const nextPreset = on === true && isPlainObject(preset) ? preset : prevPreset
  const at = isoNow(now)
  const next = on === true
    ? {
        on: true,
        since: at,
        ...(nextPreset === null ? {} : { preset: nextPreset }),
      }
    : {
        on: false,
        since: typeof prev?.since === 'string' && prev.since !== '' ? prev.since : null,
        offAt: at,
        offReason: typeof reason === 'string' && reason.trim() !== '' ? reason.trim() : AFK_OFF_REASON_USER,
        ...(nextPreset === null ? {} : { preset: nextPreset }),
      }
  const written = updateMeta(projectId, (state) => {
    state[AFK_KEY] = next
    // 路线与预选**同一次**写（spec 决定 4）：对 AFK 书，「预选即锁」取代「站 4 拍板即锁」。
    const route = nextPreset?.values?.route
    if (on === true && AFK_PRESET_ROUTE_VALUES.includes(route)) state.route = route
    // 选材轴（ADR-0070 决策 2／3）：AFK 在站 1 预选时就把 `meta.selection` 写上，同时保留
    // `meta.afk.preset.values.selection` 作为预选那一刻的证据。非法值不写（预选写点已 400）。
    const selection = nextPreset?.values?.selection
    // 只在「这一次确实带预选」时写选材（开／关开关本身不重写；否则重开旧预选书会把已锁的选材改回去）。
    if (on === true && isPlainObject(preset) && AFK_PRESET_SELECTION_VALUES.includes(selection)) {
      state.selection = selection
    }
  })
  return readAfk(written)
}

/**
 * 预选的**体裁那一格**被机器代换（写点）。
 *
 * 语义边界（为什么要一个专用写点，而不是动作层直接改 `meta.afk`）：
 *   · `meta.afk` 只有 {@link setAfk} 一族写点，⛔ 别处不许直接赋——这是那一轮立下的口径；
 *   · 换体裁**不是重开自动跑**：`since`（这一次开启的时刻）与 `preset.eventId`（用户勾选那一刻的
 *     人工动作证据）都**原样保留**——它们是「谁定的预选」的来历，不该被机器改值顺手刷新；
 *   · 机器改了什么要留痕：`preset.machineEdited = { at, by:'machine', from, to, why }`，
 *     读侧（`afkPresetOf`）不认这个键，但它把「用户选的是 X、机器换成了 Y」这件事记在盘上。
 *
 * @param {string} projectId
 * @param {string} form 换成的体式 slug（先过 `isFormAssetSlug` 形状）
 * @param {{from?: string|null, why?: string}} [input]
 * @returns {object|null} 写进去的 `preset`；没有预选／形状坏 ⇒ `null`（一个字节都不写）
 */
export function replaceAfkPresetForm(projectId, form, { from = null, why = '' } = {}) {
  if (typeof form !== 'string' || !isFormAssetSlug(form)) return null
  const meta = readMeta(projectId)
  if (meta === null) return null
  const preset = afkPresetOf(meta)
  if (preset === null) return null
  const nextPreset = {
    ...preset,
    values: { ...preset.values, form },
    machineEdited: {
      at: new Date().toISOString(),
      by: 'machine',
      from: typeof from === 'string' ? from : (preset.values.form ?? null),
      to: form,
      why: String(why ?? ''),
    },
  }
  const written = updateMeta(projectId, (state) => {
    const afk = readAfk(state)
    if (afk === null) return
    state[AFK_KEY] = { ...afk, preset: nextPreset }
  })
  return readAfk(written)?.preset ?? null
}

/**
 * 账本 `hint.data.afk` 里 `source` 的三个取值（哪一处写点落的账；commit 6afd024e）。
 *
 * ⚠️ 与 `reason` 不是一回事：`reason` 说「为什么开／关」，`source` 说「哪个出口写的」——
 * 复盘时先按 `source` 分堆，再按 `reason` 读人话。
 */
export const AFK_EVENT_SOURCE = Object.freeze({
  /** 用户拨开关（`actions/books.js` 的 `book-set-afk`，开与关都是它）。 */
  TOGGLE: 'book-set-afk',
  /** 机器判停（`afk-stop.js` 的 `stopAfk`，五条停的条件最后都落到它）。 */
  STOP: 'afk-stop',
  /** 人写意见即暂停（`afk-stop.js` 的 `pauseAfkOnUserVoice`）。 */
  USER_VOICE: 'user-voice',
})

/**
 * 账本 `hint.data.afk` 的**唯一拼法**（commit 6afd024e）。
 *
 * 三个写点（`actions/books.js` 的 `book-set-afk`、`afk-stop.js` 的 `stopAfk` 与
 * `pauseAfkOnUserVoice`）都只调它，⛔ 不各自手拼一份：形状一处改、三处跟着变。
 *
 * **为什么不落进 {@link setAfk}**：`engine.js` 反过来 import 本模块（`afkViewOf`），在 `setAfk`
 * 里 import `appendEvent` 会造一条环（本文件头「为什么 import `./engine/store.js`」那一节）。
 * 三个调用点手里本来就有 `appendEvent`（它们已经在写那一条人话 `hint`），所以把这一格**附在
 * 同一条 `hint` 的 `data` 上**——一条事件两件事，⛔ 不另写第二条。
 *
 * ⚠️ 读侧只读这一格（`scripts/ledger-readings.mjs` 的 `afk` 一节），⛔ 不匹配 `text` 的中文句式。
 *
 * @param {{on: boolean, offReason?: string, preset?: object}|null} afk `setAfk` 写出来的那一格
 * @param {string} source 哪一处写点（取 {@link AFK_EVENT_SOURCE} 的三个词；闭集外**当场抛**）
 * @returns {{afk: {on: boolean, reason: string, source: string, preset?: object}}}
 */
export function afkEventField(afk, source) {
  if (afk === null || typeof afk !== 'object' || typeof afk.on !== 'boolean') {
    throw new TypeError('afkEventField 要 setAfk 写出来的那一格（{on: boolean}）')
  }
  // 闭集外**当场抛**，与 `engine.js` 的 `eventByOf` 同档（commit 3f15ed1a · F3）：
  // 原先 `String(source)` 把写错的词原样写进账本，读数照绿——那是「看起来有署名」的假话。
  if (!Object.values(AFK_EVENT_SOURCE).includes(source)) {
    throw new Error(`afkEventField: unknown source ${JSON.stringify(source)}`
      + `（认这些：${Object.values(AFK_EVENT_SOURCE).join(' / ')}）`)
  }
  // 预选那一格只随**开**的那一笔出现在账上（spec 决定 4：那条既有 `hint` 上附 `data.afk.preset`）。
  // 读数只按字段取值（⛔ 不匹配文案）；形状与 `meta.afk.preset` 同一份（`afkPresetOf` 归一）。
  const preset = afkPresetOf({ [AFK_KEY]: afk })
  return {
    afk: {
      on: afk.on,
      // 关的时刻与 `meta.afk.offReason` **同一句**（空理由已归一成 `user`）；开的那一刻没有理由这一格。
      reason: typeof afk.offReason === 'string' ? afk.offReason : '',
      source,
      ...(preset === null ? {} : { preset }),
    },
  }
}

/**
 * 界面投影那一格：**只给 `on` 与「第 N 站」两件事**（第 3 条那张表）。
 *
 * ⛔ 不投影 `offReason` 原文：那是机器账本里的诊断话，屏上要说人话（ADR 决策 14）；
 * 也⛔ 不投影 `since`／`offAt`——它们对用户没有可做的事。
 *
 * @param {object|null|undefined} meta
 * @param {number|null} [station] 当前第几站（`null` ⇒ 只给 `on`，由界面自己折）
 * @returns {{on: boolean, station?: number}|null} 没开过 AFK ⇒ `null`（⛔ 不凭空长一个 `{on:false}`）
 */
export function afkViewOf(meta, station = null) {
  const afk = readAfk(meta)
  if (afk === null) return null
  const view = { on: afk.on === true }
  if (Number.isSafeInteger(station) && station >= 1) view.station = station
  return view
}
