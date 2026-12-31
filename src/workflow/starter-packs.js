/**
 * 起始组合包 · 24 格地图与包校验（**纯模块**；那一轮，ADR-0064 决策 2／3／6／8／10）。
 *
 * ## 它是什么
 *
 * 两件事的机器面：
 *
 * 1. **24 格地图**（`resources/references/starters/grid.json`）是唯一机器事实源：
 *    3 体式 × 2 路线 × 4 目标＝24 行；每行 `{form, route, goal, status, pack?}`；
 *    `study-guide`／`novel` 只支持 `human`，那 8 格 `invalid`；`fallback` 不占任何一行。
 * 2. **一只起始组合包**＝一份 md ＋ `## 机器面` 的 JSON。本模块判：包 id 唯一、`cell`（字符串或
 *    字符串数组，合并包可认领多格）的**每一格**都在图里且状态是 `pack`、格上的包 id 与包一致、
 *    每格有一份 `cell` 对得上的 fit、卡都在身份表、`covers` **按格**现算都 ⊇ 该格路线的
 *    必覆盖底线（`blueprint` 是 I1–I6，`human` 是 I1–I6＋H1＋H2）、
 *    `defaultChapter`（单格包可扁平数组；认领 ≥2 格必须按格对象）每格的块数 ≤6 且每块 ≤300 字符、
 *    `rejectedGroups` 盖住包外全部卡、`reviewedAgainst` 等于现算卡池 hash、`invalid` 格不许挂包、
 *    两只包不许认领同一格。
 * 3. **站 4／5 的起点判定**（那几轮）：{@link starterPackGrantOf} 只认交上来的
 *    `values.starterPack` 这一格并自校验（格在包的格集合里即认）；{@link starterPackRematchOf}
 *    在站 5 换体式后按原 goal 重匹配（同一只包可同时命中新旧两格）。两函数都是**纯**的，
 *    读盘（grid.json ＋ 包目录）在调用方。
 * 4. **`rejected` 的组理由展开**（那一轮 · A）：{@link expandRejectedFromPack} 把包外、尚未写理由、
 *    被某条 `rejectedGroups` 盖住的卡按组理由填进 `rejected`。它是 07 那份 `values` 的**只补
 *    `rejected`** 变换：⛔ 不动 `boards`／`perChapter`（那是 AI 的组合，服务端不替它选）。
 *
 * 输入 `{packs, grid, cards}` 全是**已经读好的数据**；⛔ 本模块不读盘。读盘在测试（以及站 4／5
 * 的调用方）里。返回逐条 `{code, where, detail}`；空数组＝零问题。
 *
 * ## 它不证明什么
 *
 * - ⛔ 不证明包的教学法贴合、卡表选得对（那是 `fit` 调研 ＋ 人读）；
 * - ⛔ 不证明 24 格之外没有别的书（未识别本来就走 `fallback`）；
 * - ⛔ 不证明站 4／5／7 的**接线**（本模块只给纯判定；动作层、派单层各在自己的判据里）；
 * - ⛔ 不证明 `defaultChapter` 的块顺序、也不证明 `when`／`notFor` 写得准。
 *
 * ## ⚠️ 枚举面比现实窄在哪里（`AGENTS.md` 判据纪律）
 *
 * ① 体式／路线只认地图的 `forms[].routes`；换一份体式而不更新地图，本模块看不见。
 *    地图与盘上 `forms/*.md` 的一致性由 `test/test-starter-packs.mjs` 另读盘现算对账。
 * ② 卡池只认调用方递进来的 `cards.pool`；身份表只认 `cards.identity`。
 * ③ `rejectedGroups` 的组理由只判「`*` 通配 ＋ 非空字符串」——理由写得好不好是人读面。
 * ④ `fit` 只判 `samples.length >= 10` 与 `gaps` 的闭集形状；抽样质量不判。
 * ⑤ `reviewedAgainst` 与卡池 hash 的口径**复用**现有 `chapterFormVersionOf`（入选卡 id ＋ 各自
 *    正文 hash 按 id 排序、`\0` 分隔、sha256 前 16 位）——⛔ 不另立第二套折法。
 * ⑥ 站 4／5 的判定只看**结构化值**：提案正文里写没写「起点建议」、写得对不对，一个字都不读。
 *    多个校验同时不成立时按 `starterPackGrantOf` 注释里的顺序取**第一个** reason（先粗后细），
 *    不报「全部错误」。
 */

import { isPlainObject } from '../plain-object.js'
import { isNonEmptyText } from '../plain-text.js'
import { escapeRegExpLiteral } from '../regex-text.js'
import {
	CHAPTER_FORM_BLOCK_MAX_CHARS,
	CHAPTER_FORM_MAX_BLOCKS,
	cardContentHash,
	cardFaceOf,
	chapterFormBlockOfEntry,
	chapterFormVersionOf,
} from './format-spec.js'
import { compositionRequiredLinesForRoute } from './composition.js'

/** 站 4／5 判定里的起点（与 `meta.starterPack` 的两取值形状同源）。 */
function granted(id, cell) {
	return { starterPack: { id, cell }, reason: null }
}

/** 24 格地图的仓内相对路径（唯一机器事实源）。 */
export const STARTER_GRID_REL = 'resources/references/starters/grid.json'

/** 起始包目录（一份包＝一份 md）。 */
export const STARTER_PACK_DIR_REL = 'resources/references/starters'

/** fit 依据目录（`.scratch/starter-packs/evidence/fit-<cell>.md`）。 */
export const STARTER_EVIDENCE_DIR_REL = '.scratch/starter-packs/evidence'

/** 24 格：3 体式 × 2 路线 × 4 目标（spec 的硬结构）。 */
export const STARTER_GRID_CELL_COUNT = 24

/** 格状态闭集；`fallback` 在闭集里但**不许落成任何一行**（未识别的书在 24 格之外）。 */
export const STARTER_CELL_STATUSES = Object.freeze(['pack', 'planned', 'no-sample', 'invalid', 'fallback'])

/** 兜底三种情形（`fallback` 不是第五种状态，是三种情形的总称）。 */
export const STARTER_FALLBACK_CASE_IDS = Object.freeze(['goal-unknown', 'no-pack', 'no-form'])

/**
 * 站 4／5 判「未识别」时 `meta.starterPack.reason` 的闭集（那一轮在三种情形之外补了
 * `route-mismatch`：格上的路线与用户**拍下的**路线不一致，属于「这一格不是这本书」；
 * 那一轮补了 `stale`：卡池变了、包的 `reviewedAgainst` 对不上，需人工复审后才许继续用；
 * 那一轮补了 `no-submission`：提案**没交起点值**——格可能有包，只是这次没交，
 * 不能再说「这一格还没有起始组合包」）。
 */
export const STARTER_FALLBACK_REASONS = Object.freeze(['goal-unknown', 'no-pack', 'no-form', 'route-mismatch', 'stale', 'no-submission'])

/** 每格 fit 的抽样下限（spec：抽 ≥10 本该格的书/材料）。 */
export const STARTER_FIT_MIN_SAMPLES = 10

/** 包的机器面字段（顺序照 ADR-0064 决策 2）。 */
export const STARTER_PACK_FIELDS = Object.freeze([
	'id', 'cell', 'name', 'when', 'notFor', 'boards', 'defaultChapter', 'rejectedGroups', 'covers', 'reviewedAgainst',
])

/**
 * 一格的 fit 文件名：`<cell>` 里的 `/` 落成 `-`（`exam-paper/blueprint/cert` ⇒
 * `fit-exam-paper-blueprint-cert.md`）。这是**唯一**一处定这个落点，测试与后续票照它取。
 *
 * @param {unknown} cell 格 id `form/route/goal`
 * @returns {string}
 */
export function starterFitFileOf(cell) {
	const text = String(cell ?? '').trim().replaceAll('/', '-')
	return `fit-${text === '' ? 'unknown' : text}.md`
}

/**
 * 一格 id 的三个轴（`form/route/goal`）；不是三段非空 ⇒ `null`。
 *
 * @param {unknown} cell
 * @returns {{form: string, route: string, goal: string}|null}
 */
export function starterCellPartsOf(cell) {
	const text = typeof cell === 'string' ? cell.trim() : ''
	if (text === '') return null
	const parts = text.split('/')
	if (parts.length !== 3 || parts.some((part) => part === '')) return null
	return { form: parts[0], route: parts[1], goal: parts[2] }
}

/**
 * 一只包认领的**格集合**（ADR-0064 决策 11 的合并包：一格一包 → 一包多格）。
 *
 * 机器面的 `cell` 允许两种形状：单格字符串（今天多数包）或非空字符串数组
 * （`["exam-paper/blueprint/cert", "study-guide/blueprint/cert"]`）。所有读者都走这里，
 * ⛔ 不在每处各写一遍「字符串还是数组」的判断。
 *
 * 坏形状（空、非字符串项）退化成**空数组**：校验器会按「没有格」逐条点名，⛔ 不猜。
 *
 * @param {{cell?: unknown}|null|undefined} face 包的机器面
 * @returns {string[]} 去空、去重、保持包内顺序
 */
export function starterPackCellsOf(face) {
	const raw = isPlainObject(face) ? face.cell : undefined
	const list = typeof raw === 'string' ? [raw] : (Array.isArray(raw) ? raw : [])
	const cells = list.filter((cell) => isNonEmptyText(cell)).map((cell) => cell.trim())
	return [...new Set(cells)]
}

/**
 * 一只包**每格**的默认章（`defaultChapter` 的归一化读法）。
 *
 * 两种形状（spec「默认章的机器面」）：
 * - **单格包**可写扁平字符串数组（今天的形状；另外两只包零改动）；
 * - **认领 ≥2 格**必须写按格对象 `{ "<体式>/<路线>/<目标>": [卡 id …] }`，键集合与
 *   {@link starterPackCellsOf} 双向相等。
 *
 * 坏形状（多格写扁平数组、键值不是数组、键不在格集合里）退化成**不含那一格**：
 * 校验器逐条点名（⛔ 不猜，⛔ 不拿另一格补齐）；读侧拿不到本书这一格时响亮失败。
 *
 * @param {{cell?: unknown, defaultChapter?: unknown}|null|undefined} face 包的机器面
 * @returns {Map<string, string[]>} 格 → 那一格的默认章（空数组也是合法的一份）
 */
export function starterPackDefaultChaptersOf(face) {
	const chapters = new Map()
	if (!isPlainObject(face)) return chapters
	const cells = starterPackCellsOf(face)
	const raw = face.defaultChapter
	if (Array.isArray(raw) && cells.length === 1) {
		chapters.set(cells[0], textArray(raw))
		return chapters
	}
	if (isPlainObject(raw)) {
		for (const cell of cells) {
			if (!Object.hasOwn(raw, cell)) continue
			chapters.set(cell, textArray(raw[cell]))
		}
	}
	return chapters
}

/**
 * 一本书这一格的那一份默认章；包里没有这一格的键 ⇒ `null`（由读侧响亮失败，⛔ 不退回另一格）。
 *
 * @param {{cell?: unknown, defaultChapter?: unknown}|null|undefined} face 包的机器面
 * @param {unknown} cell 本书拍下的格 `form/route/goal`
 * @returns {string[]|null}
 */
export function starterPackDefaultChapterOf(face, cell) {
	const id = isNonEmptyText(cell) ? cell.trim() : ''
	if (id === '') return null
	return starterPackDefaultChaptersOf(face).get(id) ?? null
}

/** 一个「未识别」结论（`meta.starterPack` 的兜底形状）。 */
function fallback(reason) {
	return { starterPack: null, reason }
}

/**
 * 站 4（第 1 关）拍板那一刻的**纯**起点判定：只认 AI 交在 `values.starterPack` 的
 * `{id, cell}`，⛔ 不读提案正文、⛔ 不猜最近的包。
 *
 * 校验顺序（也是 reason 的 precedence）：**没交起点值**（`no-submission`）→ 格的三段 → 目标在
 * 四类里（`goal-unknown`）→ 体式在图里（`no-form`）→ 路线是该体式支持的（`route-mismatch`）→
 * 格在图里且状态是 `pack`、包在目录里且交上来的格在它认领的格子集合里（`no-pack`）→
 * **包不 stale**（`stale`）→ 与用户拍下的路线一致（`route-mismatch`）→ 与当时已知体式不冲突
 * （`no-form`）。
 *
 * @param {object} input
 * @param {unknown} input.declared AI 交上来的 `values.starterPack`
 * @param {object} input.grid `grid.json` 解析后的对象
 * @param {{face?: {id?: string, cell?: string|string[]}, stale?: boolean}[]} input.packs 包目录
 *   （只读 `face.id`／`face.cell` 与读盘层按卡池 hash 算好的 `stale`）
 * @param {string|null} [input.route] 用户拍下的路线（`meta.route` 或本次拍板的 `body.route`）
 * @param {string|null} [input.form] 当时已知的体式（同一版提案的 `values.form`）
 * @returns {{starterPack: {id: string, cell: string}|null, reason: string|null}}
 */
export function starterPackGrantOf({ declared, grid, packs, route = null, form = null } = {}) {
	const declaredId = isPlainObject(declared) && isNonEmptyText(declared.id) ? declared.id.trim() : ''
	const declaredCell = isPlainObject(declared) && isNonEmptyText(declared.cell) ? declared.cell.trim() : ''
	if (declaredId === '' || declaredCell === '') return fallback('no-submission')
	if (!isPlainObject(grid) || !Array.isArray(grid.forms) || !Array.isArray(grid.goals) || !Array.isArray(grid.cells)) {
		return fallback('no-pack')
	}

	const parts = starterCellPartsOf(declaredCell)
	if (parts === null) return fallback('goal-unknown')

	const goalIds = grid.goals.filter((goal) => isPlainObject(goal) && isNonEmptyText(goal.id)).map((goal) => goal.id.trim())
	if (!goalIds.includes(parts.goal)) return fallback('goal-unknown')

	const formRow = grid.forms.find((row) => isPlainObject(row) && row.id === parts.form)
	if (formRow === undefined) return fallback('no-form')
	const supportedRoutes = textArray(formRow.routes)
	if (!supportedRoutes.includes(parts.route)) {
		return fallback('route-mismatch')
	}

	const cell = grid.cells.find((row) => isPlainObject(row)
		&& row.form === parts.form && row.route === parts.route && row.goal === parts.goal)
	if (cell === undefined) return fallback('no-pack')

	const pack = (Array.isArray(packs) ? packs : []).find((entry) => isPlainObject(entry?.face) && entry.face.id === declaredId)
	if (pack === undefined) return fallback('no-pack')
	// 一只包可以认领多格（合并包）：交上来的格只要在它的格集合里就认，⛔ 不再要求「唯一一格相等」。
	const claimed = starterPackCellsOf(pack.face)
	if (!claimed.includes(declaredCell)) {
		return fallback('no-pack')
	}
	// 那一轮 · B：卡池变了（`reviewedAgainst` 与现算 hash 不等）⇒ 这只包不可用，站 4 写 `stale`。
	if (pack.stale === true) return fallback('stale')
	if (cell.status !== 'pack' || !isNonEmptyText(cell.pack) || cell.pack.trim() !== declaredId) {
		return fallback('no-pack')
	}

	const routeText = isNonEmptyText(route) ? route.trim() : ''
	if (routeText !== '' && parts.route !== routeText) {
		return fallback('route-mismatch')
	}
	const formText = isNonEmptyText(form) ? form.trim() : ''
	if (formText !== '' && parts.form !== formText) {
		return fallback('no-form')
	}

	return granted(declaredId, declaredCell)
}

/**
 * 站 5（第 2 关）换体式之后的重新匹配：原格的目标不变，按 `(新 form, 已拍 route)` 找新格。
 *
 * @param {object} input
 * @param {unknown} input.cell 站 4 写下的 `meta.starterPack.cell`
 * @param {unknown} input.form 第 2 关交上来的 `values.form`
 * @param {unknown} input.route `meta.route`（站 4 拍板即锁定）
 * @param {object} input.grid
 * @param {{face?: {id?: string, cell?: string|string[]}, stale?: boolean}[]} input.packs
 * @returns {{starterPack: {id: string, cell: string}|null, reason: string|null}}
 *   `stale` 与站 4 同义：新格上的包卡池对不上 `reviewedAgainst` ⇒ 转兜底，⛔ 不继续用它。
 */
export function starterPackRematchOf({ cell, form, route, grid, packs } = {}) {
	const parts = starterCellPartsOf(cell)
	if (parts === null) return { starterPack: null, reason: 'no-pack' }
	const formText = isNonEmptyText(form) ? form.trim() : ''
	if (formText === '') return { starterPack: null, reason: 'no-form' }
	const routeText = isNonEmptyText(route) ? route.trim() : ''
	if (routeText === '') return { starterPack: null, reason: 'route-mismatch' }
	if (!isPlainObject(grid) || !Array.isArray(grid.forms) || !Array.isArray(grid.cells)) {
		return { starterPack: null, reason: 'no-pack' }
	}
	const formRow = grid.forms.find((row) => isPlainObject(row) && row.id === formText)
	if (formRow === undefined) return { starterPack: null, reason: 'no-form' }
	if (!textArray(formRow.routes).includes(routeText)) return { starterPack: null, reason: 'route-mismatch' }

	const newCell = `${formText}/${routeText}/${parts.goal}`
	const cellRow = grid.cells.find((row) => isPlainObject(row)
		&& row.form === formText && row.route === routeText && row.goal === parts.goal)
	if (cellRow === undefined) return { starterPack: null, reason: 'no-pack' }
	if (cellRow.status !== 'pack' || !isNonEmptyText(cellRow.pack)) return { starterPack: null, reason: 'no-pack' }
	const wanted = cellRow.pack.trim()
	// 同一只包可以同时认领新旧两格（合并包）：新格在它的格集合里就命中，⛔ 不要求「一格一包」。
	const pack = (Array.isArray(packs) ? packs : []).find((entry) => isPlainObject(entry?.face)
		&& entry.face.id === wanted && starterPackCellsOf(entry.face).includes(newCell))
	if (pack === undefined) return { starterPack: null, reason: 'no-pack' }
	if (pack.stale === true) return { starterPack: null, reason: 'stale' }
	return granted(wanted, newCell)
}

/**
 * 卡池 hash（`reviewedAgainst` 的比对值）。
 *
 * 口径直接复用 {@link chapterFormVersionOf}：卡 id ＋ 该卡正文 hash 按 id 排序、`\0` 分隔、
 * sha256 取前 16 位 hex。⇒ 加／减／改一张卡都会变；只是 map 键序不同不会变。
 *
 * @param {{pool?: Record<string, {text?: string}>, identity?: string[]}} [cards]
 * @returns {string|null} 空卡池 ⇒ `null`
 */
export function starterCardPoolHash(cards) {
	const pool = isPlainObject(cards?.pool) ? cards.pool : {}
	const hashes = {}
	for (const [id, entry] of Object.entries(pool)) {
		if (!isNonEmptyText(id) || !isPlainObject(entry) || typeof entry.text !== 'string') continue
		hashes[id.trim()] = cardContentHash(entry.text)
	}
	return chapterFormVersionOf(hashes).version
}

/**
 * 按包的组理由，把**包外、还没写理由、被某条 `rejectedGroups` 盖住**的卡填进 `values.rejected`（那一轮 · A）。
 *
 * 病：站 7 的起点段告诉 AI「没选这些组的卡时按组写 `rejected`，⛔ 不用逐张编」，而
 * `composition.js` 逐卡查 `rejected[id]` ⇒ 照派单写就 400；那一轮实测「只省 2 条措辞、不省条目」。
 * 本函数把组理由**按当前卡池**展开成逐卡理由，`rejected` 的**条目**仍按 `composition` 的判据数。
 *
 * 三条边界：
 * - 只补 `rejected`：返回 `{...values, rejected}`，`boards`／`perChapter` 原样引用（⛔ 服务端不替 AI 选卡）；
 * - 已有**非空**理由不覆盖（AI 交来的措辞优先；空串／空白视同没写）；
 * - 盖不住的卡不填——保持今天的 400，让缺的那张卡照旧被点名，⛔ 不编一条「不选它」。
 *
 * @param {object} input
 * @param {unknown} input.values 站 7 的组合 `{boards, perChapter, rejected?, cardHash?}`
 * @param {object|null|undefined} input.face 包的机器面（只读 `boards`／`defaultChapter`／`rejectedGroups`）
 * @param {Record<string, unknown>|null|undefined} input.pool 卡池（只读键：哪些卡存在；值形状不判）
 * @returns {unknown} 新的 `values`；`values` 不是对象时原样返回（让 `compositionProblems` 点名）
 */
export function expandRejectedFromPack({ values, face, pool } = {}) {
	if (!isPlainObject(values)) return values
	const rejected = isPlainObject(values.rejected) ? values.rejected : {}
	const expanded = { ...rejected }
	if (!isPlainObject(face) || !isPlainObject(pool)) return { ...values, rejected: expanded }

	// 包里已选中的卡（`boards ∪ 所有格的默认章`）不是「包外卡」：它们的去留由 AI 写差量理由。
	const packSelected = new Set([
		...textArray(face.boards),
		...[...starterPackDefaultChaptersOf(face).values()].flat(),
	])
	// 这一版组合里已经选中的卡（全书基线 ∪ 每章块表）也不需要「不选它的理由」。
	const chosen = new Set(textArray(values.boards))
	const perChapter = isPlainObject(values.perChapter) ? values.perChapter : {}
	for (const ids of Object.values(perChapter)) {
		for (const id of textArray(ids)) chosen.add(id)
	}
	const groups = isPlainObject(face.rejectedGroups)
		? Object.entries(face.rejectedGroups)
			.filter(([pattern, reason]) => isNonEmptyText(pattern) && isNonEmptyText(reason))
			.map(([pattern, reason]) => [pattern.trim(), reason])
		: []

	for (const cardId of Object.keys(pool)) {
		if (packSelected.has(cardId) || chosen.has(cardId)) continue
		if (isNonEmptyText(expanded[cardId])) continue
		const group = groups.find(([pattern]) => globMatches(pattern, cardId))
		if (group === undefined) continue
		expanded[cardId] = group[1]
	}
	return { ...values, rejected: expanded }
}

/** 一格的组合 id（地图里不另存 `id` 字段，按这三格现算）。 */function comboOf(cell) {
	return `${cell?.form}/${cell?.route}/${cell?.goal}`
}

/** 问题条目。 */
function problem(code, where, detail) {
	return { code, where, detail }
}

/** 只留非空字符串（trim）。 */
function textArray(value) {
	return Array.isArray(value)
		? value.filter((item) => isNonEmptyText(item)).map((item) => item.trim())
		: []
}

/** `*` 通配的组名匹配（`language-learning/*`、`*`、精确名都认）。 */
function globMatches(pattern, id) {
	if (!isNonEmptyText(pattern) || !isNonEmptyText(id)) return false
	const source = pattern.trim().split('*').map((part) => escapeRegExpLiteral(part)).join('.*')
	return new RegExp(`^${source}$`, 'u').test(id)
}

/** 一张卡的底线认领（`## 机器面.satisfies`）；坏卡退化成空数组。 */
function satisfiesOfEntry(entry) {
	if (!isPlainObject(entry) || typeof entry.text !== 'string') return []
	const machine = cardFaceOf(entry.text, { label: entry.label }).machine
	const lines = Array.isArray(machine?.satisfies) ? machine.satisfies : []
	return lines.filter((line) => isNonEmptyText(line)).map((line) => line.trim())
}

/**
 * 地图的结构问题（空数组＝24 行齐全、形状对）。
 *
 * @param {unknown} grid
 * @returns {{problems: {code:string,where:string,detail:string}[], cells: object[],
 *   formsById: Map<string,string[]>, goalIds: string[], expected: string[]}}
 */
function gridProblemsOf(grid) {
	const problems = []
	const empty = { problems, cells: [], formsById: new Map(), goalIds: [], expected: [] }
	if (!isPlainObject(grid)) {
		problems.push(problem('grid-shape', 'grid', '24 格地图不是对象'))
		return empty
	}

	const formsById = new Map()
	if (!Array.isArray(grid.forms) || grid.forms.length === 0) {
		problems.push(problem('grid-shape', 'grid.forms', '体式轴应是非空数组'))
	} else {
		grid.forms.forEach((form, index) => {
			const routes = textArray(form?.routes)
			if (!isPlainObject(form) || !isNonEmptyText(form.id) || routes.length === 0 || routes.length !== form.routes.length) {
				problems.push(problem('grid-shape', `grid.forms[${index}]`, '体式项应是 {id, routes: [非空字符串]}'))
				return
			}
			const id = form.id.trim()
			if (formsById.has(id)) problems.push(problem('grid-shape', `grid.forms[${index}]`, `体式 id 重复：${id}`))
			formsById.set(id, routes)
		})
	}

	const goalIds = []
	if (!Array.isArray(grid.goals) || grid.goals.length === 0) {
		problems.push(problem('grid-shape', 'grid.goals', '目标轴应是非空数组'))
	} else {
		grid.goals.forEach((goal, index) => {
			if (!isPlainObject(goal) || !isNonEmptyText(goal.id) || !isNonEmptyText(goal.label)) {
				problems.push(problem('grid-shape', `grid.goals[${index}]`, '目标项应是 {id, label} 两个非空字符串'))
				return
			}
			const id = goal.id.trim()
			if (goalIds.includes(id)) problems.push(problem('grid-shape', `grid.goals[${index}]`, `目标 id 重复：${id}`))
			goalIds.push(id)
		})
	}

	const fallback = isPlainObject(grid.fallback) ? grid.fallback : null
	const cases = Array.isArray(fallback?.cases) ? fallback.cases : []
	if (fallback === null) problems.push(problem('grid-fallback-cases', 'grid.fallback', '缺 fallback 节'))
	const caseIds = cases.map((item) => (isPlainObject(item) && isNonEmptyText(item.id) ? item.id.trim() : ''))
	const wanted = [...STARTER_FALLBACK_CASE_IDS].sort()
	const got = [...new Set(caseIds.filter(Boolean))].sort()
	if (got.join('|') !== wanted.join('|') || caseIds.length !== wanted.length) {
		problems.push(problem('grid-fallback-cases', 'grid.fallback.cases',
			`应恰好是 ${wanted.join('／')} 三种情形，实得 ${caseIds.join('／') || '空'}`))
	}
	cases.forEach((item, index) => {
		if (!isPlainObject(item) || !isNonEmptyText(item.when) || !isNonEmptyText(item.behavior)) {
			problems.push(problem('grid-fallback-cases', `grid.fallback.cases[${index}]`, '每种情形都要写清 when 与 behavior'))
		}
	})

	const cells = Array.isArray(grid.cells) ? grid.cells : []
	if (!Array.isArray(grid.cells)) problems.push(problem('grid-shape', 'grid.cells', '格清单应是数组'))
	if (cells.length !== STARTER_GRID_CELL_COUNT) {
		problems.push(problem('grid-cell-count', 'grid.cells',
			`应恰好 ${STARTER_GRID_CELL_COUNT} 行，实得 ${cells.length} 行`))
	}

	const routes = [...new Set([...formsById.values()].flat())]
	const expected = []
	if (formsById.size > 0 && goalIds.length > 0 && routes.length > 0) {
		for (const form of formsById.keys()) {
			for (const route of routes) {
				for (const goal of goalIds) expected.push(`${form}/${route}/${goal}`)
			}
		}
	}
	const expectedSet = new Set(expected)
	const seen = new Set()
	cells.forEach((cell, index) => {
		if (!isPlainObject(cell) || !isNonEmptyText(cell.form) || !isNonEmptyText(cell.route) || !isNonEmptyText(cell.goal)) {
			problems.push(problem('grid-shape', `grid.cells[${index}]`, '每格应有 form／route／goal 三个非空字符串'))
			return
		}
		const combo = comboOf(cell)
		if (seen.has(combo)) problems.push(problem('grid-cell-duplicate', `grid.cells[${index}]`, `格重复：${combo}`))
		seen.add(combo)
		if (expected.length > 0 && !expectedSet.has(combo)) {
			problems.push(problem('grid-cell-unknown', `grid.cells[${index}]`, `${combo} 不在 3×2×4 的组合面里`))
		}
		if (!STARTER_CELL_STATUSES.includes(cell.status)) {
			problems.push(problem('grid-status-unknown', `grid.cells[${index}]`, `未知状态：${String(cell.status)}`))
		} else if (cell.status === 'fallback') {
			problems.push(problem('grid-status-fallback', `grid.cells[${index}]`,
				'fallback 不是格状态：未识别的书在 24 格之外，不许占一行'))
		}
		const supportedRoutes = formsById.get(cell.form)
		if (supportedRoutes !== undefined) {
			const supported = supportedRoutes.includes(cell.route)
			const claimsInvalid = cell.status === 'invalid'
			if (supported === claimsInvalid) {
				problems.push(problem('grid-invalid-mismatch', `grid.cells[${index}]`,
					`${combo}：${supported ? '体式支持该路线，状态不应是 invalid' : '体式不支持该路线，状态应是 invalid'}`))
			}
		}
		if (cell.status === 'pack') {
			if (!isNonEmptyText(cell.pack)) {
				problems.push(problem('grid-pack-field', `grid.cells[${index}]`, 'pack 格必须写 pack（包 id）'))
			}
		} else if (cell.pack !== undefined) {
			problems.push(problem('grid-pack-field', `grid.cells[${index}]`, '非 pack 格不许写 pack 字段'))
		}
	})
	for (const combo of expected) {
		if (!seen.has(combo)) problems.push(problem('grid-cell-missing', 'grid.cells', `缺格：${combo}`))
	}

	return { problems, cells, formsById, goalIds, expected }
}

/**
 * 判一份「起始组合包目录 × 24 格地图 × 卡池」。
 *
 * @param {object} input
 * @param {{path?: string, face?: object|null, fit?: object|null}[]} input.packs 包的机器面与 fit
 *   （`face`／`fit` 由调用方用 `cardFaceOf(text).machine` 解析；⛔ 本函数不碰 md）
 * @param {object} input.grid `grid.json` 解析后的对象
 * @param {{pool?: Record<string, {text: string, label?: string}>, identity?: string[]}} input.cards
 *   卡池与身份表（`boards.json` 的 id 数组）
 * @returns {{code: string, where: string, detail: string}[]} 空数组＝零问题
 */
export function starterPackProblems({ packs, grid, cards } = {}) {
	const problems = []
	const gridResult = gridProblemsOf(grid)
	problems.push(...gridResult.problems)

	if (!Array.isArray(packs)) {
		problems.push(problem('schema', 'packs', 'packs 应是数组'))
		return problems
	}
	if (!isPlainObject(cards?.pool) || !Array.isArray(cards.identity)) {
		problems.push(problem('schema', 'cards', 'cards 应是 {pool, identity}'))
		return problems
	}

	const pool = cards.pool
	const identity = new Set(cards.identity.filter((id) => isNonEmptyText(id)).map((id) => id.trim()))
	const cellsByCombo = new Map(gridResult.cells.filter((cell) => isPlainObject(cell)).map((cell) => [comboOf(cell), cell]))
	const seenIds = new Map()
	const packIds = new Set()
	/** 格 id → 认领它的包（两只包认领同一格是坏形状，逐条点名）。 */
	const claimedByCell = new Map()
	/** 包 id → 它认领的格集合（地图那半的对账用）。 */
	const cellsOfPack = new Map()
	const poolHash = starterCardPoolHash(cards)

	packs.forEach((pack, index) => {
		const where = isNonEmptyText(pack?.path) ? pack.path.trim() : `packs[${index}]`
		const face = isPlainObject(pack?.face) ? pack.face : null
		if (face === null) {
			problems.push(problem('pack-face-missing', where, '缺 ## 机器面（或它不是 JSON 对象）'))
			return
		}

		// ── 机器面字段形状 ──────────────────────────────────────────────────
		let id = ''
		for (const field of ['id', 'name', 'when', 'reviewedAgainst']) {
			if (!isNonEmptyText(face[field])) {
				problems.push(problem('pack-field-invalid', `${where}#${field}`, `${field} 应是非空字符串`))
			}
		}
		if (isNonEmptyText(face.id)) id = face.id.trim()
		// `cell` 是字符串**或**非空字符串数组（合并包认领多格；ADR-0064 决策 11）。
		if (!isNonEmptyText(face.cell)
			&& !(Array.isArray(face.cell) && face.cell.length > 0 && face.cell.every((cell) => isNonEmptyText(cell)))) {
			problems.push(problem('pack-field-invalid', `${where}#cell`,
				'cell 应是非空字符串，或非空字符串数组（合并包认领多格）'))
		}
		for (const field of ['notFor', 'boards', 'covers']) {
			const value = face[field]
			if (!Array.isArray(value) || value.length === 0 || !value.every((item) => isNonEmptyText(item))) {
				problems.push(problem('pack-field-invalid', `${where}#${field}`, `${field} 应是非空字符串数组`))
			}
		}
		// `defaultChapter` 两种形状：单格包可写扁平字符串数组（可为空）；
		// 认领 ≥2 格必须写按格对象，键集合与 `cell` 集合**双向相等**——缺键／多键都判形状错，
		// 复用既有 `pack-field-invalid`（⛔ 不新增问题码）。
		const claimedCells = starterPackCellsOf(face)
		let chapterByCell = new Map()
		if (Array.isArray(face.defaultChapter)) {
			if (!face.defaultChapter.every((item) => isNonEmptyText(item))) {
				problems.push(problem('pack-field-invalid', `${where}#defaultChapter`, 'defaultChapter 应是字符串数组（可为空）'))
			} else if (claimedCells.length >= 2) {
				problems.push(problem('pack-field-invalid', `${where}#defaultChapter`,
					`这只包认领 ${claimedCells.length} 格，defaultChapter 必须写按格对象 { "<格>": [卡 id …] }，`
					+ '⛔ 一张扁平数组只装得下一格'))
			} else {
				chapterByCell = starterPackDefaultChaptersOf(face)
			}
		} else if (isPlainObject(face.defaultChapter)) {
			for (const [cellId, ids] of Object.entries(face.defaultChapter)) {
				if (!Array.isArray(ids) || !ids.every((item) => isNonEmptyText(item))) {
					problems.push(problem('pack-field-invalid', `${where}#defaultChapter`,
						`defaultChapter 的「${cellId}」应是非空字符串数组（可为空）`))
				}
			}
			const missingCells = claimedCells.filter((cellId) => !Object.hasOwn(face.defaultChapter, cellId))
			const extraKeys = Object.keys(face.defaultChapter).filter((key) => !claimedCells.includes(key))
			if (missingCells.length > 0) {
				problems.push(problem('pack-field-invalid', `${where}#defaultChapter`,
					`缺格「${missingCells.join('、')}」的默认章——认领几格就要按格各给一份`))
			}
			if (extraKeys.length > 0) {
				problems.push(problem('pack-field-invalid', `${where}#defaultChapter`,
					`多出格「${extraKeys.join('、')}」——键集合要与 cell 集合一致`))
			}
			chapterByCell = starterPackDefaultChaptersOf(face)
		} else {
			problems.push(problem('pack-field-invalid', `${where}#defaultChapter`,
				'defaultChapter 应是单格包的字符串数组，或按格对象 { "<格>": [卡 id …] }'))
		}
		if (!isPlainObject(face.rejectedGroups)
			|| Object.keys(face.rejectedGroups).length === 0
			|| !Object.values(face.rejectedGroups).every((reason) => isNonEmptyText(reason))) {
			problems.push(problem('pack-field-invalid', `${where}#rejectedGroups`, 'rejectedGroups 应是非空对象，且每组理由是非空字符串'))
		}

		// ── id 唯一 ＋ 每一格在图里、状态是 pack、格上的包与 id 一致 ─────────
		if (id !== '') {
			if (seenIds.has(id)) {
				problems.push(problem('pack-id-duplicate', where, `包 id「${id}」也出现在 ${seenIds.get(id)}`))
			} else {
				seenIds.set(id, where)
			}
			packIds.add(id)
		}

		const cells = starterPackCellsOf(face)
		if (id !== '') cellsOfPack.set(id, new Set(cells))
		for (const cellId of cells) {
			const cell = cellsByCombo.get(cellId) ?? null
			if (cell === null) {
				problems.push(problem('pack-cell-unknown', where, `cell「${cellId}」不在 24 格地图里`))
			} else if (cell.status === 'invalid') {
				problems.push(problem('pack-on-invalid-cell', where, `cell「${cellId}」结构不成立（invalid），不许挂包`))
			} else if (cell.status !== 'pack') {
				problems.push(problem('pack-on-non-pack-cell', where, `cell「${cellId}」状态是 ${cell.status}，不是 pack`))
			} else if (id !== '' && isNonEmptyText(cell.pack) && cell.pack.trim() !== id) {
				problems.push(problem('grid-pack-mismatch', where, `格「${cellId}」上写的是包「${cell.pack.trim()}」，包里写的是「${id}」`))
			}

			const claim = claimedByCell.get(cellId)
			if (claim !== undefined) {
				problems.push(problem('pack-cell-duplicate', where,
					`格「${cellId}」被两只包认领：「${claim.id || claim.where}」与「${id || where}」`))
			} else {
				claimedByCell.set(cellId, { where, id })
			}
		}

		// ── 每一格都要有一份 cell 对得上的 fit（合并包=两格两份） ──────────
		const fits = [
			...(Array.isArray(pack?.fits) ? pack.fits : []),
			...(isPlainObject(pack?.fit) ? [pack.fit] : []),
		].filter((fit) => isPlainObject(fit))
		for (const cellId of cells) {
			const fit = fits.find((entry) => isNonEmptyText(entry.cell) && entry.cell.trim() === cellId)
			if (fit === undefined) {
				problems.push(problem('pack-fit-missing', where, `格「${cellId}」缺 fit 依据（一包多格时每格一份）`))
				continue
			}
			const samples = Array.isArray(fit.samples) ? fit.samples : []
			if (samples.length < STARTER_FIT_MIN_SAMPLES) {
				problems.push(problem('pack-fit-too-few-samples', `${where}#fit[${cellId}].samples`,
					`格「${cellId}」只抽了 ${samples.length} 本，少于 ${STARTER_FIT_MIN_SAMPLES} 本`))
			}
			if (!Array.isArray(fit.gaps)) {
				problems.push(problem('pack-fit-gaps-open', `${where}#fit[${cellId}].gaps`,
					`格「${cellId}」的 gaps 应是数组（空数组＝缺口已清）`))
			} else {
				const open = fit.gaps.filter((gap) => !(isPlainObject(gap)
					&& gap.status === 'approved-skip'
					&& isNonEmptyText(gap.reason)))
				if (open.length > 0) {
					problems.push(problem('pack-fit-gaps-open', `${where}#fit[${cellId}].gaps`,
						`格「${cellId}」有 ${open.length} 条缺口未清；只认 {status:'approved-skip', reason} 的条目`))
				}
			}
		}
		// 多出来的 fit（cell 不在包认领的格里）也要点名：⛔ 不静默丢掉一份证据。
		for (const fit of fits) {
			const fitCell = isNonEmptyText(fit.cell) ? fit.cell.trim() : ''
			if (fitCell !== '' && !cells.includes(fitCell)) {
				problems.push(problem('pack-fit-mismatch', `${where}#fit.cell`,
					`fit 写的是「${fitCell}」，不在包认领的格 [${cells.join('、')}] 里`))
			}
		}

		// ── 卡都在身份表（默认章按格逐份查） ────────────────────────────────
		const boards = textArray(face.boards)
		const allChapterIds = [...new Set([...chapterByCell.values()].flat())]
		const selected = [...new Set([...boards, ...allChapterIds])]
		const cardFields = [
			[boards, `${where}#boards`],
			...[...chapterByCell].map(([cellId, ids]) => [ids, `${where}#defaultChapter[${cellId}]`]),
		]
		for (const [ids, whereField] of cardFields) {
			for (const cardId of ids) {
				if (!Object.hasOwn(pool, cardId)) {
					problems.push(problem('pack-card-unknown', whereField, `卡「${cardId}」不在卡池里`))
				} else if (!identity.has(cardId)) {
					problems.push(problem('pack-card-unknown', whereField, `卡「${cardId}」不在身份表（boards.json）里`))
				}
			}
		}

		// ── covers 按格现算 ＋ 声明对账 ────────────────────────────────────
		// 路线底线**按格现算**：每格的「卡表 ∪ 该格默认章」都要独立满足该格路线的必覆盖底线
		// （blueprint 是 I1–I6，human 是 I1–I6＋H1＋H2；⛔ 不靠别格补齐）。
		const union = new Set()
		for (const cardId of selected) {
			for (const line of satisfiesOfEntry(pool[cardId])) union.add(line)
		}
		const computedCovers = [...union].sort()
		for (const [cellId, ids] of chapterByCell) {
			const cellCovers = new Set()
			for (const cardId of new Set([...boards, ...ids])) {
				for (const line of satisfiesOfEntry(pool[cardId])) cellCovers.add(line)
			}
			const route = starterCellPartsOf(cellId)?.route ?? ''
			const missing = compositionRequiredLinesForRoute(route).filter((line) => !cellCovers.has(line))
			if (missing.length > 0) {
				problems.push(problem('pack-covers-missing', where,
					`「${cellId}」这一格现算 covers 缺 ${missing.join('、')}（该格路线「${route}」的必覆盖底线；该格的 boards ∪ 默认章；⛔ 不靠另一格补齐）`))
			}
		}
		const declaredCovers = textArray(face.covers).sort()
		if (declaredCovers.length > 0 && declaredCovers.join('|') !== computedCovers.join('|')) {
			problems.push(problem('pack-covers-mismatch', where,
				`声明的 covers 是 [${declaredCovers.join('、')}]，现算是 [${computedCovers.join('、')}]（卡表 ∪ 所有格默认章）`))
		}

		// ── defaultChapter 预算（**逐格独立量**：块数与单块字符都按格判） ─────────
		for (const [cellId, ids] of chapterByCell) {
			if (ids.length > CHAPTER_FORM_MAX_BLOCKS) {
				problems.push(problem('pack-default-chapter-over-budget', where,
					`「${cellId}」这一格 defaultChapter ${ids.length} 块 > ${CHAPTER_FORM_MAX_BLOCKS} 块`))
			}
			for (const cardId of ids) {
				const made = chapterFormBlockOfEntry(pool[cardId])
				if (made !== null && made.chars > CHAPTER_FORM_BLOCK_MAX_CHARS) {
					problems.push(problem('pack-default-chapter-over-budget', `${where}#defaultChapter[${cellId}].${cardId}`,
						`「${cellId}」这一格的「${cardId}」块 ${made.chars} 字符 > ${CHAPTER_FORM_BLOCK_MAX_CHARS}`))
				}
			}
		}

		// ── rejectedGroups 盖住包外全部卡 ──────────────────────────────────
		const groups = isPlainObject(face.rejectedGroups)
			? Object.entries(face.rejectedGroups)
				.filter(([pattern, reason]) => isNonEmptyText(pattern) && isNonEmptyText(reason))
				.map(([pattern, reason]) => [pattern.trim(), reason])
			: []
		const outside = Object.keys(pool).filter((cardId) => !selected.includes(cardId))
		const uncovered = outside.filter((cardId) => !groups.some(([pattern]) => globMatches(pattern, cardId)))
		if (uncovered.length > 0) {
			const shown = uncovered.slice(0, 5).join('、')
			problems.push(problem('pack-rejected-gap', where,
				`包外 ${outside.length} 张卡里有 ${uncovered.length} 张没被任何 rejectedGroups 组理由盖住：${shown}${uncovered.length > 5 ? '…' : ''}`))
		}

		// ── reviewedAgainst 与现算卡池 hash ───────────────────────────────
		const reviewed = isNonEmptyText(face.reviewedAgainst) ? face.reviewedAgainst.trim() : ''
		if (reviewed !== '' && reviewed !== poolHash) {
			problems.push(problem('pack-stale', `${where}#reviewedAgainst`,
				`包记的是 ${reviewed}，现算卡池 hash 是 ${poolHash ?? '（空卡池算不出）'}——卡池变了，需人工复审`))
		}
	})

	// ── 地图说 pack、目录里却没有这只包（或那只包不认领这一格） ──────────
	gridResult.cells.forEach((cell, index) => {
		if (!isPlainObject(cell) || cell.status !== 'pack') return
		const wanted = isNonEmptyText(cell.pack) ? cell.pack.trim() : ''
		if (wanted === '') return // grid-pack-field 已点名
		const combo = comboOf(cell)
		if (!packIds.has(wanted)) {
			problems.push(problem('pack-missing-for-cell', `grid.cells[${index}]`, `格「${combo}」写着 pack「${wanted}」，但包里没有它的机器面`))
		} else if (!cellsOfPack.get(wanted)?.has(combo)) {
			problems.push(problem('pack-missing-for-cell', `grid.cells[${index}]`,
				`格「${combo}」写着 pack「${wanted}」，但那只包不认领这一格（一包多格要每格都写进 cell）`))
		}
	})

	return problems
}
