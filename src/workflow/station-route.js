/**
 * 站路由——**视图，不是第四张表**（ADR-0061 决策 1／2）。
 *
 * ## 一句话
 *
 * 路由＝`stationOf(meta)` ＋ `DISPATCH_SPECS[kind].stage` ＋ `corpusSkillName(shapeRel)` ＋
 * `nextUnitOf(book)` 的派生。**一个 `routeOf()` 视图，四个消费者（叫醒行、站卡、界面、账本）
 * 读同一份**——⛔ 不另存一张「站 → 派哪档 → 用哪条 skill → 哪个产物」的全量表
 * （ADR-0044 红线：第四张表）。
 *
 * ## 三件东西各答什么
 *
 * | 导出 | 答什么 | 事实从哪来 |
 * | --- | --- | --- |
 * | {@link stationOf} | 此刻停在哪一站 | `meta.status` ＋ `meta.exploreConfirmed` ＋ 站 8／9 的结论件（**唯一一处**站号推导，原样从 `afk-takeover.js` 搬来） |
 * | {@link bookOf} | 书里还有哪些**单元**、各自在不在盘（`done` 是窄口径：只答「还有没有可派单元」，⛔ 不是「写完了」） | `meta` 折成纯数据 ＋ 盘上「在不在」的窄读 |
 * | {@link nextUnitOf} | 这一站接下来派哪一个／还有几个 | 纯函数，只看 `book` |
 *
 * ⚠️ `STATION_ROUTE_KINDS` 是**唯一**的「站 → 这一站主要派哪一档」派生点。skill 名一律
 * `corpusSkillName(dispatchKindSpec(kind).shapeRel)` 现算，⛔ 不在这里写任何语料 skill 名的字面量、
 * 也不写单位表／产物表（那会把「加一站只动两处」变回五处）。
 *
 * ## 窄处（⛔ 别把这一页读成全书状态机）
 *
 * · **只覆盖顺跑**：驳回／重写／深改那几条路径不在本视图里；它们各自的判据与入口仍归原处。
 * · **只有 4 个委派站有路由**（2 探查、8 范例章、10 铺章、11 终检）；起草四站（3 目标、
 *   4／5／6 三关、7 章节安排）`routeOf()` 返回 `null`——它们不派子 AI（ADR-0061 决策 9）。
 * · **停点有两个来源**：`stationOf(meta)`（人停在确认点）与 `meta.pendingStage`（机器刚交办、
 *   `status` 已置 `running`）。后者是那一轮接线叫醒时补的，理由见 `routeTargetOf`。
 * · **「写没写」是路由用的窄口径**，不是交工闸门：文件存在即算已做，⛔ 不判内容对不对。
 *   **权威完成判据仍是 `chapterGateMiss`／交工验货**，这里只回答「还有没有可派单元」。
 *   读不到 `projectDir`（书不存在／根不可用）一律当「都不在盘」——视图不抛错，派单那一跳自己会拒。
 * · 章正文的落点**按书自己的契约取**（`contract(projectId)` → `chapterRel(n, 'legacy'|'new')`）：
 *   老书认 `工作区/chapter-NN.md`、新书认 `书稿/第NN章.md`。⛔ 不在这里手写第二份老名，也⛔ 不假设
 *   所有书都是新契约（那会让老书的已完成章被当成「还没写」而重复派单）。
 */
import { existsSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

import {
  FINAL_AUDIT_SCOPES,
  chapterRel,
  finalAuditReportRel,
  goldChapterNo,
  knowledgeShardRel,
  okMaterialShards,
  readingRel,
} from '../domain-rules.js'
import { chapterShardDir, contract, projectDir } from './engine/paths.js'
import { corpusSkillName } from '../skill-corpus.js'
import { dispatchKindSpec } from './dispatch-assembly.js'
import { routeNoticeText } from './notice-text.js'
import {
  STATION_EXPLORE,
  STATION_GOALS,
  decisionApproved,
  readStationDecision,
} from './decision-record.js'

/**
 * 「此刻停在哪一站」——**唯一一处**站号推导（`meta.status` ＋ `meta.exploreConfirmed` ＋
 * `决策/08.json`／`09.json` 三件事折出来）。
 *
 * ⚠️ 站 2／3 共用 `awaiting-explore` 一个值、站 8／9 共用 `awaiting-gold` 一个值（本仓既有的
 * 「一个状态值、两个停点」形状，见 `gates.js` 的 `explore-confirm` 与 `view-rules.js` 的
 * `focusCardKey`）。这里**按盘上的件折**，⛔ 不新增 `awaiting-*` 值。
 *
 * @param {object} meta
 * @param {string} projectId
 * @returns {number|null} 站号；`null` ＝ 此刻没有可代拍的停点
 */
export function stationOf(meta, projectId) {
  if (meta === null || meta === undefined) return null
  switch (meta.status) {
    case 'awaiting-explore':
      return meta.exploreConfirmed === true ? STATION_GOALS : STATION_EXPLORE
    case 'awaiting-outline':
      return 7
    case 'awaiting-gold': {
      if (!decisionApproved(readStationDecision(projectId, 8))) return 8
      if (!decisionApproved(readStationDecision(projectId, 9))) return 9
      // 8／9 都拍过、范例章还没盖印 ⇒ 只剩「定稿」那一下（ADR 决策 5 里它属站 9 的第二个出口）。
      return meta.goldSealed == null ? 9 : null
    }
    case 'awaiting-chapters-review':
      return 10
    case 'awaiting-final-approval':
    case 'awaiting-final-decision':
      return 11
    default:
      return null
  }
}

/**
 * 「站 → 这一站主要派哪一档」的**唯一**派生点（值逐字取自 `DISPATCH_SPECS` 的档名）。
 *
 * ⚠️ 这里只有站号与档名两列：skill 名、单位表、产物**一个都不进**（ADR-0044 红线）。
 * 加一站／换一档只动这一行；skill 名由 {@link routeOf} 现算。
 *
 * @type {Readonly<Record<number, string>>}
 */
export const STATION_ROUTE_KINDS = Object.freeze({
  2: 'close-reading',
  8: 'gold-writing',
  10: 'writing',
  11: 'final-check',
})

/** 书夹根：读不到（书不存在／根不可用／书号是空）⇒ `null`，调用方据此把「都在盘上」判成否。 */
function bookRootOf(projectId) {
  if (typeof projectId !== 'string' || projectId.trim() === '') return null
  try {
    return projectDir(projectId)
  } catch {
    return null
  }
}

/**
 * 某章正文「在不在盘」：整章在盘（按本书契约的落点），或分片目录里已有这一章的分片（`chapter-NN-*.md`）。
 *
 * ⚠️ **它答的是「这一站还有没有可派单元」，⛔ 不是「这一章写完了没有」**（语义按 2026-12-14 收窄：
 * 同名旧实现被当成「写完」用了很久，病见 `chapterWriteQueue` 的 `stale` 档与站 10 的「两个队列同时
 * 消失」）：文件在／分片在只说明**这里有一个单元可以派**，它与下面这些不是同一件事——
 *
 * · **交工记下没有**（`chapterHasSubmitEvent`：账本里 `textbook/agent-end` 那一笔，⛔ 不按文件兜底）；
 * · **检查记录算不算数**（`chapterAuditReading`：`present`／`fresh`／账本可读／零阻断级）；
 * · **有没有未处置的抽查意见**。
 *
 * 权威的「这一章完成了吗」只有一处：`engine.js` 的 `chapterDone`（＝ `chapterGateMiss` 返回 `null`，
 * 那四件 ∧ 出来的）。本函数答不了时**谁兜**：
 *   · 派单面——站 10 的 `chapterWriteQueue`（`blocked`／`rework`／`stale`／`fresh` 四档，`stale` 专门收
 *     「正文在、阻断级零、记录不新鲜」的章，⛔ 不再让它们从队列里消失）；
 *   · 闸门面——`chapterGateMiss`／`chapterAuditReading` 与交付清单；
 *   · 界面面——`chapterStatus[].done`（engine 用 `chapterDone` 现算）。
 * ⇒ 两边不一致时（文件在、但台账说没过）以台账那一侧为准，本函数只影响**路由行的报数**。
 */
function chapterUnitOnDisk(root, projectId, bookContract, n) {
  if (root === null) return false
  if (existsSync(join(root, chapterRel(n, bookContract)))) return true
  let dir
  try {
    dir = chapterShardDir(projectId)
  } catch {
    return false
  }
  const prefix = `chapter-${String(n).padStart(2, '0')}-`
  try {
    return readdirSync(dir, { withFileTypes: true })
      .some((entry) => entry.isFile() && entry.name.startsWith(prefix) && entry.name.endsWith('.md'))
  } catch {
    return false
  }
}

/** 某份材料「读没读」：细目（`精读-NN.md`）或知识地图分片（`knowledge-map-NN.json`）在盘。 */
function materialDoneOnDisk(root, n) {
  if (root === null) return false
  return existsSync(join(root, readingRel(n))) || existsSync(join(root, knowledgeShardRel(n)))
}

/** 第 n 路终检「查没查」：那一份分报告在盘。 */
function scopeDoneOnDisk(root, n) {
  if (root === null) return false
  return existsSync(join(root, finalAuditReportRel(n)))
}

/**
 * 把 `meta` 折成**纯数据**的 book view（路由只读它，⛔ 不各消费者自己再折一遍）。
 *
 * `done` 的读盘口径是**窄的**：文件存在即算「这一站这个单元在盘上」（见 {@link chapterUnitOnDisk}
 * 与文件头「窄处」第二、三条）；⛔ 它不是「这一章写完了」——那个结论归 `chapterDone`。
 * `stage` 恒为 `null`——这一格归 `routeOf()` 按 `DISPATCH_SPECS[kind].stage` 填，
 * 因为「哪一段」是派单档的属性，不是书的属性。
 *
 * @param {object} meta 书账本
 * @returns {{stage: null, chapters: Array<{n: number, title: string, done: boolean}>,
 *   materials: Array<{n: number, title: string, done: boolean}>,
 *   finalScopes: Array<{n: number, scope: string, done: boolean}>,
 *   gold: {n: number, title: string, done: boolean}}}
 */
export function bookOf(meta) {
  const projectId = typeof meta?.id === 'string' ? meta.id : null
  const root = bookRootOf(projectId)
  // 书自己的契约：读不到根时按新契约（路由视图不抛错；真派单那一跳会拒绝不存在的书）。
  let bookContract = 'new'
  if (root !== null) {
    try {
      bookContract = contract(projectId) ?? 'new'
    } catch {
      bookContract = 'new'
    }
  }
  const rawChapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : []
  const chapters = rawChapters.map((chapter, index) => {
    const n = index + 1
    return {
      n,
      title: typeof chapter?.title === 'string' ? chapter.title : '',
      done: chapterUnitOnDisk(root, projectId, bookContract, n),
    }
  })
  const materials = okMaterialShards(meta?.sources).map(({ n, source }) => ({
    n,
    title: typeof source?.file === 'string' ? source.file : '',
    done: materialDoneOnDisk(root, n),
  }))
  const finalScopes = FINAL_AUDIT_SCOPES.map(({ n, scope }) => ({
    n,
    scope,
    done: scopeDoneOnDisk(root, n),
  }))
  const goldN = goldChapterNo(meta)
  return {
    stage: null,
    chapters,
    materials,
    finalScopes,
    gold: {
      n: goldN,
      title: chapters[goldN - 1]?.title ?? '',
      done: chapterUnitOnDisk(root, projectId, bookContract, goldN),
    },
  }
}

/**
 * 这一站还有哪些单元没做、下一个派哪个——**纯函数**（不读盘、不取时钟）。
 *
 * `kind` 是**单元族**，不是派单档：chapter／material／scope 三族（gold 那一站的单元也是章）。
 * `total` 是这一族的总数，`remaining` ＝ 还没做的个数。
 *
 * @param {{stage?: string|null, chapters?: Array, materials?: Array, finalScopes?: Array, gold?: object}} book
 * @returns {{kind: 'chapter'|'material'|'scope'|null, units: Array, next: object|null,
 *   remaining: number, total: number}}
 */
export function nextUnitOf(book) {
  const stage = book?.stage ?? null
  if (stage === 'chapters') {
    const all = Array.isArray(book?.chapters) ? book.chapters : []
    const units = all.filter((unit) => unit?.done !== true)
    return { kind: 'chapter', units, next: units[0] ?? null, remaining: units.length, total: all.length }
  }
  if (stage === 'explore') {
    const all = Array.isArray(book?.materials) ? book.materials : []
    const units = all.filter((unit) => unit?.done !== true)
    return { kind: 'material', units, next: units[0] ?? null, remaining: units.length, total: all.length }
  }
  if (stage === 'final') {
    const all = Array.isArray(book?.finalScopes) ? book.finalScopes : []
    const units = all.filter((unit) => unit?.done !== true)
    return { kind: 'scope', units, next: units[0] ?? null, remaining: units.length, total: all.length }
  }
  if (stage === 'gold') {
    // 缺 gold 时按第 1 章兜底（老账本没有 `goldChapter` 那一格时 `goldChapterNo` 已经给 1，
    // 这里兜的是「book 是手折的、连 gold 都没有」那一种）。
    const gold = book?.gold ?? (Array.isArray(book?.chapters) ? book.chapters[0] : undefined)
    const units = gold !== undefined && gold !== null && gold.done !== true ? [gold] : []
    return { kind: 'chapter', units, next: units[0] ?? null, remaining: units.length, total: gold === undefined || gold === null ? 0 : 1 }
  }
  return { kind: null, units: [], next: null, remaining: 0, total: 0 }
}

/** 多单位时那一句报数（⛔ 不把清单塞进路由行——清单进站卡）。 */
function moreText(kind, remaining) {
  if (remaining <= 1) return ''
  if (kind === 'chapter') return `· 还要写 ${remaining} 章 `
  if (kind === 'material') return `· 还要读 ${remaining} 份 `
  if (kind === 'scope') return `· 还要查 ${remaining} 路 `
  return ''
}

/**
 * 「一段工序 → 这一站主要派哪一档」的**唯一**反查（当时的 `cardKindOfStage()`
 * 与 {@link routeTargetOf} 原先各写一遍同一个 `DISPATCH_SPECS[kind].stage` 循环，现在都读这里）。
 *
 * 反查面只有两张既有声明：`STATION_ROUTE_KINDS` 与 `DISPATCH_SPECS[kind].stage`。
 * ⛔ 不新增第三张「stage → kind」表；「一个 stage 只属一档」由派单档自己的声明保证。
 *
 * @param {string|null|undefined} stage
 * @returns {{station: number, kind: string}|null} 没有路由的段（起草／合并站）⇒ `null`
 */
export function kindOfStage(stage) {
  if (typeof stage !== 'string' || stage === '') return null
  for (const [key, kind] of Object.entries(STATION_ROUTE_KINDS)) {
    if (dispatchKindSpec(kind)?.stage === stage) return { station: Number(key), kind }
  }
  return null
}

/** 没有可派单元时的兜底标签（单单位那几种「第 N …」没有 N 可填，只能退回族名）。 */
function emptyLabel(kind) {
  if (kind === 'gold-writing') return '范例章'
  if (kind === 'close-reading') return '探查'
  if (kind === 'final-check') return '终检'
  return '铺章'
}

/**
 * 这一趟该走哪一档：先看 `stationOf(meta)`（人停在那儿确认的站），停点认不出来时
 * 再按 `meta.pendingStage` 反查 `STATION_ROUTE_KINDS` 的档。
 *
 * ⚠️ **为什么要有第二跳**：`handoff()` 先把 `meta.status` 写成 `'running'`、再叫醒主 AI，
 * 于是叫醒那一刻 `stationOf(meta)` 恒为 `null`——只认停点的话，路由行**永远发不出去**
 * （那一轮接线时实测）。第二跳⛔ 不是第四张表：它只在既有的
 * `STATION_ROUTE_KINDS` ＋ `DISPATCH_SPECS[kind].stage` 两份派生上反查（反查本体是
 * {@link kindOfStage}，站卡那边读同一份），「一个 stage 只属一档」由派单档自己的声明保证。
 *
 * @param {object} meta 书账本
 * @returns {{station: number, kind: string}|null}
 */
function routeTargetOf(meta) {
  const station = stationOf(meta, meta?.id ?? null)
  const kind = STATION_ROUTE_KINDS[station] ?? null
  if (kind !== null) return { station, kind }
  const pending = typeof meta?.pendingStage === 'string' && meta.pendingStage !== '' ? meta.pendingStage : null
  if (pending === null) return null
  // 反查只此一处（与站卡的 `cardKindOfStage()` 共用 `kindOfStage()`；⛔ 不在这里再写一遍循环）。
  return kindOfStage(pending)
}

/**
 * 路由视图：站 → 派单档 → skill → 单元 → 路由行。
 *
 * 停点的两个来源（人停在确认点 / 机器刚交办）见 {@link routeTargetOf}。
 *
 * @param {object} meta 书账本
 * @param {object|null} [book] 已折好的 book view（调用方要复用就传；不传则 `bookOf(meta)` 现折）
 * @returns {{station: number|null, stage: string, kind: string, skill: string,
 *   label: string, unit: object|null, units: Array, remaining: number, total: number,
 *   line: string|null}|null} 无路由（起草站／认不出的停点）⇒ `null`
 */
export function routeOf(meta, book = null) {
  const target = routeTargetOf(meta)
  if (target === null) return null
  const { station, kind } = target
  const spec = dispatchKindSpec(kind)
  const stage = spec.stage
  const skill = corpusSkillName(spec.shapeRel)
  const view = book ?? bookOf(meta)
  const { kind: unitKind, units, next, remaining, total } = nextUnitOf({ ...view, stage })
  let label = emptyLabel(kind)
  if (next !== null) {
    if (kind === 'gold-writing') label = `范例章第 ${next.n} 章`
    else if (remaining > 1) label = emptyLabel(kind)
    else if (unitKind === 'chapter') label = `写第 ${next.n} 章`
    else if (unitKind === 'material') label = `读第 ${next.n} 份材料`
    else if (unitKind === 'scope') label = `终检第 ${next.n} 路`
  }
  const line = remaining === 0
    ? null
    : routeNoticeText({ label, skill, kind, more: moreText(unitKind, remaining), book: meta?.name ?? null })
  return { station, stage, kind, skill, label, unit: next, units, remaining, total, line }
}
