/**
 * 章节形态组合 · **界面只读摘要**（`spec.md` D16）。
 *
 * 站 7 的卡上要一块「每章块名 ＋ 组合覆盖 N/N」、站 10 每章要一行「本章块清单」。
 * 这两处都**只显示**，⛔ 不让人在界面上改组合（D16 前半句：选卡不由人做）。
 *
 * ## 住哪一层
 *
 * 它是一个**纯投影**：进＝`决策/07.json` 的 `values`（经 `engine.readChapterFormComposition`
 * 读出，老书回落 05）＋ 卡池（经 `engine.chapterFormPool` 读出），出＝界面直接可印的人话名。
 * 磁盘读取仍在调用方（`workflow.js` 的 `metaView.composition`），本模块零 I/O、不抛异常。
 *
 * ## 为什么不在界面里算
 *
 * 覆盖读数要用卡正文里的 `## 机器面.satisfies`，而 `cyt-* 不上屏`（ADR-0049 决策 14）要求
 * 卡 id 换成身份表中文名／卡自己的 H1。这两件事都需要读盘，界面结构上做不到。
 *
 * ## 坏数据怎么退让
 *
 * 组合缺件、形状不对、一张卡都认不出来 ⇒ **返回 `null`**（＝「没有可显示的摘要」），
 * 调用方据此整块不渲染。⛔ 不猜、不补空格、不把机器 id 印上屏。
 *
 * ## 它不证明什么
 *
 * - ⛔ 不证明组合合法：`compositionProblems` 才是判据；本模块只把**读得出来的那部分**翻成人话。
 * - ⛔ 不证明覆盖读数是「每章」的：覆盖口径与 `composition.js` 同一份（全书选中卡的并集 ∩
 *   该路线的必覆盖底线），不是逐章各算一遍（D5 的覆盖本来就是全书级）。
 * - ⛔ 不证明 cardHash 对：hash 比对归写点／交付面。
 */

import { isPlainObject } from '../plain-object.js'
import { isNonEmptyText } from '../plain-text.js'
import { compositionRequiredLinesForRoute } from './composition.js'
import { cardFaceOf } from './format-spec.js'

/**
 * 组合 → 界面摘要（每章块名 ＋ 覆盖读数）。
 *
 * @param {unknown} values `决策/07.json` 的 `values`（或老书 05 的 `values`）
 * @param {unknown} pool 卡池 `{ [id]: { text?: string, label?: string } }`（`engine.chapterFormPool`）
 * @param {{route?: string}} [options] `route`＝本书路线（决定必覆盖底线；不给按 human 八条）
 * @returns {{chapters: {title: string, blocks: string[]}[], coverage: {covered: number, total: number}}|null}
 *   `null` ＝没有可显示的摘要（没有组合／坏形状／一张卡都认不出）
 */
export function compositionSummaryView(values, pool, options = {}) {
	if (!isPlainObject(values)) return null
	const perChapter = values.perChapter
	if (!isPlainObject(perChapter)) return null
	const entries = Object.entries(perChapter)
	if (entries.length === 0) return null

	const poolMap = isPlainObject(pool) ? pool : {}
	const satisfies = new Set()
	const chips = new Set()
	const chapters = []

	for (const [title, rawIds] of entries) {
		if (!isNonEmptyText(title) || !Array.isArray(rawIds)) return null
		const labels = []
		for (const id of rawIds) {
			if (!isNonEmptyText(id)) return null
			const entry = poolMap[id]
			const made = labelAndSatisfiesOf(entry)
			if (made === null) continue
			chips.add(id)
			for (const line of made.satisfies) satisfies.add(line)
			if (!labels.includes(made.label)) labels.push(made.label)
		}
		if (labels.length > 0) chapters.push({ title: title.trim(), blocks: labels })
	}

	// 全书基线里没分到章的那几张也参与覆盖读数（D5 的并集是「所有选中卡」）。
	if (Array.isArray(values.boards)) {
		for (const id of values.boards) {
			if (!isNonEmptyText(id)) continue
			const made = labelAndSatisfiesOf(poolMap[id])
			if (made === null) continue
			chips.add(id)
			for (const line of made.satisfies) satisfies.add(line)
		}
	}

	if (chapters.length === 0 || chips.size === 0) return null

	const requiredLines = compositionRequiredLinesForRoute(options?.route)
	const total = requiredLines.length
	const covered = requiredLines.filter((line) => satisfies.has(line)).length
	return { chapters, coverage: { covered, total } }
}

/**
 * 卡池条目 → 人话名 ＋ 它认领的底线。
 *
 * 名字优先取身份表中文名（`entry.label`，`chapterFormPool` 已按同一份翻译点塞好）；
 * 没有就取卡自己的 H1 中文名（`cardFaceOf` 的 `label`）。⛔ 两者都没有就不进摘要，
 * 绝不回落机器 id（`cyt-*` 不上屏）。
 *
 * @param {unknown} entry
 * @returns {{label: string, satisfies: string[]}|null}
 */
function labelAndSatisfiesOf(entry) {
	if (!isPlainObject(entry) || typeof entry.text !== 'string') return null
	let face = null
	try {
		face = cardFaceOf(entry.text, { label: entry.label })
	} catch {
		return null
	}
	const label = isNonEmptyText(face?.label) ? face.label.trim() : ''
	if (label === '' || label.startsWith('cyt-')) return null
	const lines = Array.isArray(face?.machine?.satisfies)
		? face.machine.satisfies.filter((line) => isNonEmptyText(line)).map((line) => line.trim())
		: []
	return { label, satisfies: lines }
}
