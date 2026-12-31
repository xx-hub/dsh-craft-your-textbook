/**
 * 章节形态组合校验 · **纯模块**（`spec.md` D3／D5／D21）。
 *
 * ## 它是什么
 *
 * 站 7 交上来的组合（`决策/07.json` 的 `values`：全书基线 `boards`、每章块表 `perChapter`、
 * 被拒卡的 `rejected`、入选卡的 `cardHash`）＋ 调用方递进来的卡池，判 `spec.md` D5 的六条：
 *
 * 1. **schema 合法**：四格形状对得上（`boards` 非空字符串数组、`perChapter` 每章一个字符串数组、
 *    `rejected` 的每个值非空字符串、`cardHash` 每个值非空字符串）；
 * 2. **id 已登记**：每个选中的 id 都在卡池里、且（调用方递了 `registeredIds` 时）在身份表里，
 *    并且读得出机器面；
 * 3. **覆盖**：所有选中卡的 `satisfies` 并集 ⊇ 本路线的必覆盖底线（`human` 是
 *    `I1–I6＋H1＋H2`，`blueprint` 是 `I1–I6`）；**H3 书级豁免**（不要求覆盖，
 *    有用卡声明它也不报）；不给路线时照旧按八条判（默认行为不变）；
 * 4. **预算**：每章 ≤6 块、每块 ≤300 字符（块长取自 {@link chapterFormBlockOfEntry}——与渲染器
 *    同一个函数，⛔ 不在这里另拼一种块）；
 * 5. **不重复解同一教学问题**：同一章里同一张卡出现两次，或两张不同的卡 `satisfies` 组合**逐字相同**
 *    （机器只能到这个粒度；语义上的「其实在讲同一件事」机器判不了）；
 * 6. **被拒的卡都有理由**：卡池里每张没选中的卡都要有一句**非空**理由。⛔ 只判非空：
 *    「不合适」这类空话机器判不了，也不假装能判（`spec.md` D5 的原话）。
 *
 * 输出是**问题清单** `[{ code, where, detail }]`；空数组＝过。⛔ **不抛异常**：坏输入退化成
 * 一条 `schema` 问题，调用方不需要 try/catch。
 *
 * ## 它不证明什么
 *
 * - ⛔ **不证明选出来的卡是对的**：机器只能判「覆盖全不全、预算超没超、理由有没有」；
 *   卡选得好不好只有人读（`spec.md`「不证明什么」）。
 * - ⛔ **不证明 `satisfies` 声明本身对**：那是当时的机器面判据与账本的事；本模块把它们当输入。
 * - ⛔ **不证明卡正文写得好**：那是当时的加载期面；本模块只拿正文量块长。
 * - ⛔ **不证明组合和 `outline.json` 的章数对得上**：那是那一轮写点的事（它同时看两件产物）。
 *
 * ## 我的枚举面比现实窄在哪里（`AGENTS.md` 判据纪律）
 *
 * ① **「重复解同一教学问题」只认两种可机判形状**：同章同卡两次、同章两张卡 `satisfies` 组合
 *    逐字相同。两张卡 `satisfies` 不同却讲同一件事、同一张卡跨章重复**都不判**——后者在真书里
 *    很常见（精确呈现每章都要），把它判红会把正常书写死。空 `satisfies` 的卡两边都跳过
 *    （它们没认领底线，谈不上「重复解」）。
 * ② **schema 一坏就收窄**：`values` 某格形状坏了之后，依赖它的 `duplicate`／`rejected-reason`
 *    两条**不再判**（否则一个坏字段会滚出几十条噪声）；`coverage`／`budget` 仍按能读出来的部分判。
 * ③ **`cardHash` 只判形状、不判对不对**：它是不是真的等于那张卡正文的 hash 归写点／那一轮；
 *    本模块不读盘，也不替调用方比 hash（要比就现算 `cardContentHash(text)`）。
 * ④ **`rejected` 只对卡池里出现的 id 要求理由**：卡池之外的 id 不凭空要求（本模块不知道
 *    这本书的候选清单该有几张）；反过来，`rejected` 里多写一个不存在的 id 也不判红。
 * ⑤ **章号是字符串键、不排序**：`perChapter` 的遍历顺序就是渲染顺序；本模块只数每章的块，
 *    不判「第 1 章该在前」。
 * ⑥ **每块 300 字符按码点算**（`[...text].length`），与渲染器同一口径；不是 UTF-16 长度，
 *    也不是「去标点后的字数」。
 */

import { isPlainObject } from '../plain-object.js'
import { isNonEmptyText } from '../plain-text.js'
import {
	CARD_MACHINE_HEADING,
	CHAPTER_FORM_BLOCK_MAX_CHARS,
	CHAPTER_FORM_MAX_BLOCKS,
	cardFaceOf,
	chapterFormBlockOfEntry,
} from './format-spec.js'

/** `values.boards` 那一格（全书基线）。 */
export const COMPOSITION_BOARDS_CELL = 'boards'

/** `values.perChapter` 那一格（每章块表）。 */
export const COMPOSITION_PER_CHAPTER_CELL = 'perChapter'

/** `values.rejected` 那一格（每张没选的卡一句理由）。 */
export const COMPOSITION_REJECTED_CELL = 'rejected'

/** `values.cardHash` 那一格（每张入选卡的正文 hash）。 */
export const COMPOSITION_CARD_HASH_CELL = 'cardHash'

/**
 * 覆盖闸要求**章级卡**认领的八条（`spec.md` D5；顺序照不变量文件的编号）。
 *
 * ⚠️ H3（成品书顶部 loader）**不在**这里：它是书级形态，结构性没有章级行（`spec.md`
 * Further Notes），见 {@link COMPOSITION_BOOK_WAIVED_LINES}。
 */
export const COMPOSITION_REQUIRED_LINES = Object.freeze(['I1', 'I2', 'I3', 'I4', 'I5', 'I6', 'H1', 'H2'])

/**
 * **按路线**的覆盖底线：`blueprint`（AI 教学蓝本）只要求 `I1–I6`；`human`（人读教材）
 * 照旧要求 `I1–I6＋H1＋H2`。不给路线／认不出的路线按 `human`（八条）处理——与
 * {@link compositionProblems} 不传路线时的默认行为一致。
 */
export const COMPOSITION_REQUIRED_LINES_BY_ROUTE = Object.freeze({
	blueprint: Object.freeze(['I1', 'I2', 'I3', 'I4', 'I5', 'I6']),
	human: COMPOSITION_REQUIRED_LINES,
})

/**
 * 一条路线的必覆盖底线（唯一派生点）。
 *
 * @param {unknown} route `meta.route` 的机器取值（`human`／`blueprint`）
 * @returns {readonly string[]} 该路线要求章级卡认领的底线编号
 */
export function compositionRequiredLinesForRoute(route) {
	return route === 'blueprint' ? COMPOSITION_REQUIRED_LINES_BY_ROUTE.blueprint : COMPOSITION_REQUIRED_LINES
}

/**
 * **书级豁免**的底线：组合不要求覆盖它们，卡声明了也不报（`spec.md` D5「H3 书级豁免」）。
 *
 * ⚠️ 这是**唯一一份豁免名单**：⛔ 不在本文件里再写一串 `line !== 'H3'` 的内联判断。
 */
export const COMPOSITION_BOOK_WAIVED_LINES = Object.freeze(['H3'])

/** 问题清单里的 `code` 闭集（下游按它分档，⛔ 不按 `detail` 的措辞分支）。 */
export const COMPOSITION_PROBLEM_CODES = Object.freeze({
	SCHEMA: 'schema',
	UNKNOWN_ID: 'unknown-id',
	COVERAGE: 'coverage',
	BUDGET: 'budget',
	DUPLICATE: 'duplicate',
	REJECTED_REASON: 'rejected-reason',
})

/** 账本式的 `satisfies` 签名（排序去重；空 ⇒ 空串，空签名不参与重复判定）。 */
function satisfiesSignatureOf(face) {
	const satisfies = face?.machine?.satisfies
	if (!Array.isArray(satisfies)) return ''
	const unique = [...new Set(satisfies.filter((line) => isNonEmptyText(line)).map((line) => line.trim()))]
	return unique.sort().join('+')
}

/** 卡池条目 → 卡面（`entry.machine` 可覆盖，供书内自造卡或判据喂夹具）。 */
function faceOfEntry(entry) {
	if (!isPlainObject(entry) || typeof entry.text !== 'string') return null
	const face = cardFaceOf(entry.text, { label: entry.label })
	if (isPlainObject(entry.machine)) face.machine = entry.machine
	return face
}

/**
 * 判一份组合的六条（`spec.md` D5）。
 *
 * @param {unknown} values 组合：`{ boards, perChapter, rejected, cardHash }`（`决策/07.json` 的 `values`）
 * @param {unknown} pool 卡池 `{ [id]: { text: string, label?: string, machine?: object } }`；
 *   `text`＝卡文件全文（调用方读盘），`label`＝身份表中文名（不给就从 H1 兜底），
 *   `machine` 可选覆盖（书内自造卡／判据喂坏形状用）
 * @param {{registeredIds?: string[], route?: string, requiredLines?: string[]}} [options]
 *   `registeredIds`＝身份表现算的 id 清单（不给就只判「在不在卡池里」）；
 *   `route`／`requiredLines`＝按路线或显式清单覆盖必覆盖底线（都不给时照旧按八条判）
 * @returns {{code: string, where: string, detail: string}[]} 空数组＝六条全过
 */
export function compositionProblems(values, pool, options = {}) {
	const problems = []
	const add = (code, where, detail) => problems.push({ code, where, detail })
	try {
		if (!isPlainObject(values)) {
			return [{ code: COMPOSITION_PROBLEM_CODES.SCHEMA, where: 'values', detail: '组合不是对象（得是决策 07 的 values）' }]
		}

		const poolMap = isPlainObject(pool) ? pool : {}
		const registered = Array.isArray(options?.registeredIds) ? new Set(options.registeredIds) : null
		const requiredLines = Array.isArray(options?.requiredLines)
			? options.requiredLines.filter((line) => isNonEmptyText(line)).map((line) => line.trim())
			: compositionRequiredLinesForRoute(options?.route)
		let schemaBroken = false

		// ── 1/6 · schema ──────────────────────────────────────────────────
		let boards = []
		if (!Array.isArray(values[COMPOSITION_BOARDS_CELL]) || values[COMPOSITION_BOARDS_CELL].length === 0) {
			add(COMPOSITION_PROBLEM_CODES.SCHEMA, 'values.boards', '全书基线 `boards` 得是非空字符串数组（D7：必填且非空）')
			schemaBroken = true
		} else {
			boards = values[COMPOSITION_BOARDS_CELL].filter((id) => isNonEmptyText(id))
			if (boards.length !== values[COMPOSITION_BOARDS_CELL].length) {
				add(
					COMPOSITION_PROBLEM_CODES.SCHEMA,
					'values.boards',
					'全书基线里有非字符串或空串的卡 id',
				)
				schemaBroken = true
			}
		}

		const chapterEntries = []
		const perChapter = values[COMPOSITION_PER_CHAPTER_CELL]
		if (!isPlainObject(perChapter) || Object.keys(perChapter).length === 0) {
			add(
				COMPOSITION_PROBLEM_CODES.SCHEMA,
				'values.perChapter',
				'每章块表 `perChapter` 得是非空对象（章名 → 卡 id 数组）',
			)
			schemaBroken = true
		} else {
			for (const [chapter, rawIds] of Object.entries(perChapter)) {
				if (!isNonEmptyText(chapter)) {
					add(COMPOSITION_PROBLEM_CODES.SCHEMA, 'values.perChapter', '有一章的章名是空串')
					schemaBroken = true
					continue
				}
				if (!Array.isArray(rawIds)) {
					add(
						COMPOSITION_PROBLEM_CODES.SCHEMA,
						`values.perChapter.${chapter}`,
						'这一章的块表不是数组',
					)
					schemaBroken = true
					continue
				}
				const ids = rawIds.filter((id) => isNonEmptyText(id))
				if (ids.length !== rawIds.length) {
					add(
						COMPOSITION_PROBLEM_CODES.SCHEMA,
						`values.perChapter.${chapter}`,
						'这一章的块表里有非字符串或空串的卡 id',
					)
					schemaBroken = true
				}
				chapterEntries.push([chapter, ids])
			}
		}

		if (!isPlainObject(values[COMPOSITION_REJECTED_CELL])) {
			add(
				COMPOSITION_PROBLEM_CODES.SCHEMA,
				'values.rejected',
				'`rejected` 得是对象（卡 id → 一句没选它的理由）',
			)
			schemaBroken = true
		} else {
			for (const [id, reason] of Object.entries(values[COMPOSITION_REJECTED_CELL])) {
				if (typeof reason !== 'string') {
					add(
						COMPOSITION_PROBLEM_CODES.SCHEMA,
						`values.rejected.${id}`,
						'理由得是字符串（空串归「没写理由」那一档）',
					)
					schemaBroken = true
				}
			}
		}

		// `cardHash` 可选：写点可能先校验再算 hash。给了就只判形状。
		if (values[COMPOSITION_CARD_HASH_CELL] !== undefined && !isPlainObject(values[COMPOSITION_CARD_HASH_CELL])) {
			add(
				COMPOSITION_PROBLEM_CODES.SCHEMA,
				'values.cardHash',
				'`cardHash` 得是对象（卡 id → 正文 hash）',
			)
			schemaBroken = true
		} else if (isPlainObject(values[COMPOSITION_CARD_HASH_CELL])) {
			for (const [id, hash] of Object.entries(values[COMPOSITION_CARD_HASH_CELL])) {
				if (!isNonEmptyText(hash)) {
					add(
						COMPOSITION_PROBLEM_CODES.SCHEMA,
						`values.cardHash.${id}`,
						'hash 得是非空字符串',
					)
					schemaBroken = true
				}
			}
		}

		// 选中的卡：全书基线 ∪ 每章块表（boards 是并集/基线，重复出现不算「两次」）。
		const selected = []
		const selectedSet = new Set()
		const addSelected = (id) => {
			if (selectedSet.has(id)) return
			selectedSet.add(id)
			selected.push(id)
		}
		for (const id of boards) addSelected(id)
		for (const [, ids] of chapterEntries) for (const id of ids) addSelected(id)

		// ── 2/6 · id 已登记 ───────────────────────────────────────────────
		const faces = new Map()
		const reportedUnknown = new Set()
		for (const id of selected) {
			const entry = poolMap[id]
			const face = faceOfEntry(entry)
			if (!isPlainObject(entry) || typeof entry.text !== 'string' || face === null) {
				if (!reportedUnknown.has(id)) {
					add(
						COMPOSITION_PROBLEM_CODES.UNKNOWN_ID,
						`card:${id}`,
						'卡池里没有这张卡，或它的正文读不进来',
					)
					reportedUnknown.add(id)
				}
				continue
			}
			if (registered !== null && !registered.has(id)) {
				add(
					COMPOSITION_PROBLEM_CODES.UNKNOWN_ID,
					`card:${id}`,
					'这张卡不在身份表里（id 未登记）',
				)
				reportedUnknown.add(id)
				continue
			}
			if (!isPlainObject(face.machine)) {
				add(
					COMPOSITION_PROBLEM_CODES.UNKNOWN_ID,
					`card:${id}`,
					`这张卡读不出 ${CARD_MACHINE_HEADING} 的机器面`,
				)
				reportedUnknown.add(id)
				continue
			}
			faces.set(id, face)
		}

		// ── 3/6 · 覆盖（H3 书级豁免）─────────────────────────────────────
		const covered = new Set()
		for (const face of faces.values()) {
			for (const line of Array.isArray(face.machine.satisfies) ? face.machine.satisfies : []) {
				if (isNonEmptyText(line)) covered.add(line.trim())
			}
		}
		for (const line of requiredLines) {
			if (!covered.has(line)) {
				add(
					COMPOSITION_PROBLEM_CODES.COVERAGE,
					'values.boards',
					`没有任何选中的卡认领 ${line}（H3 是书级豁免，不在这张清单里）`,
				)
			}
		}

		// ── 4/6 · 每章 ≤6 块、每块 ≤300 字符 ─────────────────────────────
		for (const [chapter, ids] of chapterEntries) {
			if (ids.length > CHAPTER_FORM_MAX_BLOCKS) {
				add(
					COMPOSITION_PROBLEM_CODES.BUDGET,
					`perChapter.${chapter}`,
					`这一章 ${ids.length} 块 > ${CHAPTER_FORM_MAX_BLOCKS} 块`,
				)
			}
			for (const id of ids) {
				const made = chapterFormBlockOfEntry(poolMap[id], { label: poolMap[id]?.label })
				if (made === null) continue
				if (made.chars > CHAPTER_FORM_BLOCK_MAX_CHARS) {
					add(
						COMPOSITION_PROBLEM_CODES.BUDGET,
						`perChapter.${chapter}/${id}`,
						`这一块 ${made.chars} 字符 > ${CHAPTER_FORM_BLOCK_MAX_CHARS} 字符（⛔ 不截断，按卡正文重选或改写卡）`,
					)
				}
			}
		}

		// ── 5/6 · 不重复解同一教学问题 ───────────────────────────────────
		if (!schemaBroken) {
			const boardsSeen = new Set()
			for (const id of boards) {
				if (boardsSeen.has(id)) {
					add(
						COMPOSITION_PROBLEM_CODES.DUPLICATE,
						'values.boards',
						`卡 ${id} 在全书基线里出现了两次`,
					)
				}
				boardsSeen.add(id)
			}
			for (const [chapter, ids] of chapterEntries) {
				const seenIds = new Set()
				const seenSignatures = new Map()
				for (const id of ids) {
					if (seenIds.has(id)) {
						add(
							COMPOSITION_PROBLEM_CODES.DUPLICATE,
							`perChapter.${chapter}`,
							`卡 ${id} 在同一章出现了两次`,
						)
					}
					seenIds.add(id)
					const face = faces.get(id)
					if (face === undefined) continue
					const signature = satisfiesSignatureOf(face)
					if (signature === '') continue
					const other = seenSignatures.get(signature)
					if (other !== undefined && other !== id) {
						add(
							COMPOSITION_PROBLEM_CODES.DUPLICATE,
							`perChapter.${chapter}`,
							`「${id}」与「${other}」都认领 ${signature}，在同一章解同一个教学问题`,
						)
					} else {
						seenSignatures.set(signature, id)
					}
				}
			}
		}

		// ── 6/6 · 每张被拒的卡都有一句非空理由 ──────────────────────────
		if (!schemaBroken) {
			const rejected = isPlainObject(values[COMPOSITION_REJECTED_CELL]) ? values[COMPOSITION_REJECTED_CELL] : {}
			for (const id of Object.keys(poolMap)) {
				if (selectedSet.has(id)) continue
				const reason = rejected[id]
				if (!isNonEmptyText(reason)) {
					add(
						COMPOSITION_PROBLEM_CODES.REJECTED_REASON,
						`rejected.${id}`,
						reason === undefined ? '这张卡没被选中，但没写理由' : '理由为空（只有空白）',
					)
				}
			}
		}

		return problems
	} catch (error) {
		// 契约：⛔ 不抛异常。任何意外（池里的 getter 抛错、字段形状怪到解析器都不认识）
		// 都退化成一条 schema 问题，调用方按同一份清单处理。
		return [{
			code: COMPOSITION_PROBLEM_CODES.SCHEMA,
			where: 'values',
			detail: `校验时出错：${error instanceof Error ? error.message : String(error)}`,
		}]
	}
}
