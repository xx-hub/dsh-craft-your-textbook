/**
 * 章节形态渲染 · **纯模块**（`spec.md` D8／D9／D21）。
 *
 * ## 它是什么
 *
 * 输入「组合 ＋ 卡正文」，输出一份给执笔小助手看的 markdown（每章那几块的正文，不是路径）
 * ＋ 每张卡的 `contentHash`。渲染件落到 `工作区/章节形态.md` 是**派生件**（`D8`：可重算），
 * 写侧写它、注入侧按章切片。
 *
 * 每块只取卡正文的三样：**中文名**（H1 或调用方给的 `label`）、**「什么时候用」那一句**、
 * **结构要点**。⛔ 不取 `## 已知陷阱` 与 `## 变体`：那两节是写完后自查用的，进注入面只会
 * 挤掉「什么时候用」与结构（当时的注入预算就靠这条）。
 *
 * ## 为什么和组合校验分成两个文件（`D21`）
 *
 * 组合校验（`composition.js`）会长——覆盖规则、预算、去重会一项项加；渲染这一层稳定。
 * 预算常量（每章 ≤6 块、每块 ≤300 字符）住本文件，因为**渲染是唯一真正产出块的地方**，
 * 校验只是拿同一个函数量长度；`composition.js` 从本文件 import 那两个常量与
 * {@link chapterFormBlockText}，⛔ 不各写一份。方向是单向的（composition → format-spec），
 * 没有环。
 *
 * ## 它证明什么
 *
 * - 同一份组合渲染两次**逐字节相同**（无时间戳、无序哈希、无随机数）；
 * - 每块的长度与预算常量可比，超预算的块在这里**被挡**（返回问题、`markdown: null`），
 *   ⛔ 不截断后照样渲染；
 * - 每张入选卡的 `contentHash` 只由**那张卡的正文**决定（改一张只动它自己的 hash）；
 * - 渲染文本里不出现 `## 已知陷阱`／`## 变体` 两节的正文。
 *
 * ## 它不证明什么
 *
 * - ⛔ 不证明叫出来的卡是**对的**——「这一章摆这几块合不合适」只有人读。
 * - ⛔ 不证明渲染出来的文字**教得好**：它只是把卡正文的三样摘出来。
 * - ⛔ 不证明卡正文本身合规：那是 `test/test-card-machine-face.mjs` 与当时的加载期面。
 * - ⛔ 不证明 `values` 的六条组合判据——那是 `composition.js` 的事；本模块只挡预算与缺卡。
 *
 * ## 我的枚举面比现实窄在哪里（`AGENTS.md` 判据纪律）
 *
 * ① **节标题只认 `## ` 起头且逐字前缀匹配**：`## 什么时候用`／`## 长什么样`／`## 机器面`；
 *    改名（「何时用」）就摘不出内容，块会退化成一个占位句——那会被预算判据照常量长度，
 *    ⛔ 不会静默消失。
 * ② **围栏按行首开关，但认嵌套**（最短集合：` ```` `／` ~~~ ` ≥3 起；关闭须同字符、不短于开启、
 *    其余只许空白）：外层四反引号里的 ` ```python ` 不会被当成外层结束。⛔ 不解析完整
 *    CommonMark（缩进代码块、信息串里的反引号转义不在面内）。
 * ③ **「用：」只认列表项里以「用」打头的那一条**：写成段落、写成「适用：」「什么时候用：」
 *    都不在面内（摘不出就退化占位句，见 ①）。
 * ④ **结构要点有三档 fallback**：先找 `结构要点` 打头的行、收它后面的列表项；没有就收
 *    长什么样那一节**围栏外**的全部列表项；再没有就收第一段散文。三档都空 ⇒ 占位句。
 *    ⚠️ 这意味着「结构要点」四个字不是硬要求：卡用编号列表写结构也会被收到（`cross-ref-trace`）。
 * ⑤ **hash 是正文（去 YAML 头）的 sha256 前 16 位**，不是整份文件的 hash：YAML 头变了
 *    （语料元数据）不算卡正文变了。⚠️ 跨行尾（CRLF/LF）在切行后重新用 `\n` 拼，所以同一份
 *    内容在两种行尾下 hash 相同。
 */

import { createHash } from 'node:crypto'

import { isPlainObject } from '../plain-object.js'
import { isNonEmptyText } from '../plain-text.js'

/** 渲染件的 H1（派生件标题；⛔ 不是卡标题）。 */
export const CHAPTER_FORM_DOC_TITLE = '# 章节形态'

/** 派生件的说明行（人读；⛔ 不是判据）。 */
export const CHAPTER_FORM_DOC_NOTE = '> 派生件：由组合与卡正文渲染，可重算。'

/** 全书基线那一节的标题（只列 `values.boards` 里没分到任何章的卡）。 */
export const CHAPTER_FORM_BASELINE_HEADING = '## 全书基线'

/** 每章块数上限（`spec.md` D5／D9：每章 ≤6 块）。 */
export const CHAPTER_FORM_MAX_BLOCKS = 6

/** 每块字符上限（`spec.md` D5／D9：每块 ≤300 字符）。 */
export const CHAPTER_FORM_BLOCK_MAX_CHARS = 300

/** 机器面那一节（与 `src/form-asset.js` 的 `FORM_MACHINE_HEADING` 同形，但卡不是包）。 */
export const CARD_MACHINE_HEADING = '## 机器面'

/** 「解决什么教学问题」那一节（选卡派单的候选清单第一句）。 */
export const CARD_PROBLEM_HEADING = '## 解决什么教学问题'

/** 「什么时候用」那一节的前缀（卡正文六节之一）。 */
export const CARD_WHEN_HEADING = '## 什么时候用'

/** 「长什么样」那一节的前缀（卡正文六节之一；标题可能带括注）。 */
export const CARD_SHAPE_HEADING = '## 长什么样'

/** 结构要点的标记行（`结构要点：`；编号列表的卡也可能没有这一行，见窄处 ④）。 */
export const CARD_STRUCTURE_MARK = '结构要点'

/** 列表项（短横／星号／加号／编号），结构要点与「用：」都按它认。 */
const LIST_ITEM_RE = /^(?:[-*+]|\d+[.)])\s+(.+)$/u

/** 「用：」那一行（全角／半角冒号都认）。 */
const USE_LINE_RE = /^\s*[-*+]\s*用\s*[：:]\s*(.+)$/u

/**
 * 去掉 YAML 头，只留正文行（卡可带语料元数据；`stripFrontmatter` 在当时的判据里同形）。
 *
 * @param {unknown} text
 * @returns {string[]}
 */
function bodyLinesOf(text) {
	const lines = String(text ?? '').split(/\r?\n/)
	if (lines[0]?.trim() !== '---') return lines
	const close = lines.findIndex((line, index) => index > 0 && line.trim() === '---')
	return close > 0 ? lines.slice(close + 1) : lines
}

/**
 * 行首围栏的开关状态。只认行首（允许前导空白）；开启＝行首 ≥3 个反引号或波浪线，关闭＝同字符、
 * 不短于开启、其余只许空白。返回值：`null`＝围栏外，对象＝围栏内（同一对象贯穿围栏内部）。
 *
 * @param {string} line
 * @param {{char: string, length: number}|null} open
 * @returns {{char: string, length: number}|null}
 */
function fenceStateOf(line, open) {
	const trimmed = String(line).trim()
	if (open === null) {
		const match = /^(`{3,}|~{3,})/u.exec(trimmed)
		if (match === null) return null
		return { char: match[1][0], length: match[1].length }
	}
	let count = 0
	while (count < trimmed.length && trimmed[count] === open.char) count += 1
	if (count >= open.length && trimmed.slice(count).trim() === '') return null
	return open
}

/**
 * 切出一节：从**以 `headingPrefix` 起头**的那一行（围栏外的第一个）到下一个二级标题之前。
 *
 * @param {string[]} lines 正文行
 * @param {string} headingPrefix 二级标题前缀（如 `## 什么时候用`）
 * @returns {string[]} 节内行（不含标题行）；没有这一节 ⇒ 空数组
 */
function sectionLinesOf(lines, headingPrefix) {
	let fence = null
	let start = -1
	for (let index = 0; index < lines.length; index += 1) {
		const trimmed = lines[index].trim()
		const nextFence = fenceStateOf(trimmed, fence)
		if (nextFence !== fence) {
			fence = nextFence
			continue
		}
		if (fence !== null) continue
		if (start < 0) {
			if (trimmed.startsWith(headingPrefix)) start = index
			continue
		}
		if (/^##\s/u.test(trimmed)) return lines.slice(start + 1, index)
	}
	return start < 0 ? [] : lines.slice(start + 1)
}

/**
 * 一节里**第一个** ```json 围栏的正文（卡机器面；与 `src/form-asset.js` 的先例一致）。
 *
 * @param {string[]} lines 节内行
 * @returns {string|null} 围栏内容；没有／没闭合 ⇒ `null`
 */
function fencedJsonOf(lines) {
	let insideFence = false
	const body = []
	for (const line of lines) {
		const trimmed = line.trim()
		if (!insideFence) {
			if (trimmed === '```json') {
				insideFence = true
				body.length = 0
			}
			continue
		}
		if (trimmed === '```') return body.join('\n')
		body.push(line)
	}
	return null
}

/** 正文里的第一个 H1 文本（⛔ 不含围栏里的「伪标题」——H1 在围栏之前，直接取第一行即可）。 */
function titleOf(lines) {
	for (const line of lines) {
		const match = /^#\s+(.+)$/u.exec(line)
		if (match !== null) return match[1].trim()
	}
	return null
}

/**
 * 卡的中文名：H1 去掉末尾的全角英文注解（`必背锚/确定知识清单（Deterministic Anchor）`）。
 *
 * ⚠️ `boards.json` 的 `label` 是**唯一权威**；H1 只是本模块的兜底（调用方没递 `label` 时）。
 * 兜底只剥**末尾**一个全角括注，中间括号原样保留。
 */
function chineseLabelOf(title) {
	if (!isNonEmptyText(title)) return null
	return title.replace(/（[^（）]*）\s*$/u, '').trim() || title.trim()
}

/** 「什么时候用」那一句（`- 用：…` 的内容；摘不出 ⇒ 空串）。 */
function whenOf(lines) {
	for (const line of lines) {
		const match = USE_LINE_RE.exec(line)
		if (match !== null) return match[1].trim()
	}
	return ''
}

/**
 * 「解决什么教学问题」那一节的第一段（**一句**；摘不出 ⇒ 空串）。
 *
 * ⚠️ 只取**第一段**：这一节偶尔写成两段（先讲问题、再讲卡的定位），候选清单是给选卡小助手
 * 的一句话，把两段拼起来会把「什么时候用」挤出去。⛔ 不进选卡派单的另一半理由：这一段之外的
 * 任何一节（已知陷阱／变体）都不该被这张卡带到派单里。
 */
function problemOf(lines) {
	const paragraph = []
	for (const line of lines) {
		const trimmed = line.trim()
		if (trimmed === '') {
			if (paragraph.length > 0) break
			continue
		}
		// 这一节里若写了列表，取第一条（去列表符）；没有列表就是整段。
		const item = LIST_ITEM_RE.exec(trimmed)
		if (item !== null) {
			if (paragraph.length > 0) break
			paragraph.push(item[1].trim())
			continue
		}
		if (paragraph.length === 0 && /^#{2,6}\s/u.test(trimmed)) break
		paragraph.push(trimmed)
	}
	return paragraph.join(' ')
}

/**
 * 结构要点（三档 fallback；见文件头窄处 ④）。
 *
 * @param {string[]} lines `## 长什么样` 节内行
 * @returns {string[]} 结构要点条目（去列表符）；摘不出 ⇒ 空数组
 */
function structurePointsOf(lines) {
	const visible = []
	let fence = null
	for (const line of lines) {
		const trimmed = line.trim()
		const nextFence = fenceStateOf(trimmed, fence)
		if (nextFence !== fence) {
			fence = nextFence
			continue
		}
		if (fence === null) visible.push(line)
	}

	const marker = visible.findIndex((line) => line.trim().startsWith(CARD_STRUCTURE_MARK))
	if (marker >= 0) {
		const points = []
		const inline = visible[marker].trim().replace(/^结构要点[^：:]*[：:]?/u, '').trim()
		if (inline !== '') points.push(inline)
		for (const line of visible.slice(marker + 1)) {
			const trimmed = line.trim()
			if (trimmed === '') continue
			const item = LIST_ITEM_RE.exec(trimmed)
			if (item === null) break
			points.push(item[1].trim())
		}
		if (points.length > 0) return points
	}

	const items = []
	for (const line of visible) {
		const item = LIST_ITEM_RE.exec(line.trim())
		if (item !== null) items.push(item[1].trim())
	}
	if (items.length > 0) return items

	const paragraph = []
	for (const line of visible) {
		const trimmed = line.trim()
		if (trimmed === '') {
			if (paragraph.length > 0) break
			continue
		}
		paragraph.push(trimmed)
	}
	return paragraph.length > 0 ? [paragraph.join(' ')] : []
}

/**
 * 把一张卡的正文读成渲染要的三样（＋机器面）与选卡派单要的那一句「解决什么教学问题」。
 *
 * 纯函数、零 I/O、⛔ 不抛异常：坏文本只会让某几样退化成 `null`／空值。
 *
 * @param {unknown} text 卡文件全文（可带 YAML 头）
 * @param {{label?: string}} [options] `label`＝`boards.json` 的中文名（不给就从 H1 兜底）
 * @returns {{label: string|null, machine: object|null, problem: string, when: string, structurePoints: string[]}}
 */
export function cardFaceOf(text, options = {}) {
	const lines = bodyLinesOf(text)
	const given = options?.label
	const label = isNonEmptyText(given) ? given.trim() : chineseLabelOf(titleOf(lines))
	const machineLines = sectionLinesOf(lines, CARD_MACHINE_HEADING)
	let machine = null
	const json = fencedJsonOf(machineLines)
	if (json !== null) {
		try {
			const parsed = JSON.parse(json)
			if (isPlainObject(parsed)) machine = parsed
		} catch {
			machine = null
		}
	}
	return {
		label,
		machine,
		problem: problemOf(sectionLinesOf(lines, CARD_PROBLEM_HEADING)),
		when: whenOf(sectionLinesOf(lines, CARD_WHEN_HEADING)),
		structurePoints: structurePointsOf(sectionLinesOf(lines, CARD_SHAPE_HEADING)),
	}
}

/**
 * 一块的**注入正文**（`spec.md` D9：每块 ≤300 字符的那个「块」）。
 *
 * 形状（逐字稳定；判据按它量长度）：
 *
 * ```text
 * ### <中文名>
 *
 * 什么时候用：<一句>
 * 结构要点：
 * - …
 * ```
 *
 * ⚠️ `> 卡：… · sha256:…` 那行**不算进**这个函数：它是渲染件里的版本钉子（`D8`），
 * 不是注入给执笔小助手的正文（`D9` 的预算是给正文的）。
 *
 * @param {ReturnType<typeof cardFaceOf>} face {@link cardFaceOf} 的返回值
 * @returns {string}
 */
export function chapterFormBlockText(face) {
	const label = isNonEmptyText(face?.label) ? face.label.trim() : '（未命名卡）'
	const when = isNonEmptyText(face?.when) ? face.when.trim() : '（卡里没写「什么时候用」）'
	const points = Array.isArray(face?.structurePoints)
		? face.structurePoints.filter((point) => isNonEmptyText(point))
		: []
	const list = points.length > 0
		? points.map((point) => `- ${point.trim()}`).join('\n')
		: '- （卡里没写结构要点）'
	return `### ${label}\n\n什么时候用：${when}\n结构要点：\n${list}`
}

/**
 * 一张卡的正文 hash（`spec.md` D3 的 `cardHash`／`D8` 的「钉每张卡的 hash」）。
 *
 * 口径：**去 YAML 头之后的正文**、行尾归一成 `\n`、sha256 取前 16 位 hex。
 * ⚠️ 与 `chapter-assembly.js` 的 `contentRevision`（`styleSpecHash`／章正文 `bodyRevision` 共用的
 * 那一份截法）同长度同截法；
 * 但**不读盘**——正文由调用方递（本模块零 I/O）。
 *
 * @param {unknown} text 卡文件全文
 * @returns {string} 16 位 hex（空文本也有稳定值）
 */
export function cardContentHash(text) {
	const body = bodyLinesOf(text).join('\n')
	return createHash('sha256').update(body, 'utf8').digest('hex').slice(0, 16)
}

/**
 * 一张卡的渲染块（渲染器与组合校验共用；缺卡／缺正文替调用方点名）。
 *
 * @param {string} id 卡 id
 * @param {unknown} pool 卡池 `{ [id]: { text, label? } }`
 * @param {Record<string,string>} hashes 输出：这张卡的 hash
 * @returns {{block: string, chars: number}|null} 卡不在池里／没有正文 ⇒ `null`
 */
function blockOf(id, pool, hashes) {
	const entry = isPlainObject(pool) ? pool[id] : undefined
	const made = chapterFormBlockOfEntry(entry)
	if (made === null) return null
	hashes[id] = cardContentHash(entry.text)
	return made
}

/**
 * 卡池条目 → 渲染块 ＋ 字符数（`composition.js` 量预算时用它；⛔ 不在每个调用点各抄一遍
 * 「块怎么拼」）。与 {@link renderChapterForm} 里的块**逐字同一个函数**产出的。
 *
 * @param {unknown} entry 卡池条目 `{ text, label? }`
 * @param {{label?: string}} [options] `label` 覆盖条目自带的那个（一般不用）
 * @returns {{block: string, chars: number}|null} 条目没有正文 ⇒ `null`
 */
export function chapterFormBlockOfEntry(entry, options = {}) {
	if (!isPlainObject(entry) || typeof entry.text !== 'string') return null
	const face = cardFaceOf(entry.text, { label: options?.label ?? entry.label })
	const block = chapterFormBlockText(face)
	return { block, chars: [...block].length }
}

/**
 * 组合 → 章节形态 markdown ＋ 每张卡的 hash。
 *
 * ## 挡在哪一步
 *
 * 先算出**全部**块与 hash，再判预算：任一章 >6 块、任一块 >300 字符、或缺卡／缺正文 ⇒
 * `markdown: null` ＋ 逐条问题。⛔ **不截断**：截断会让「超预算」悄悄消失，而超预算正是
 * 这份渲染存在的理由之一（`D5`）。`hashes` 仍然返回，便于调用方记下版本。
 *
 * ## 参数
 *
 * @param {unknown} values 组合（`决策/07.json` 的 `values`）：`boards`／`perChapter`／
 *   `rejected`／`cardHash`。本函数只读 `boards` 与 `perChapter`（其余归 `composition.js`）。
 * @param {unknown} pool 卡池 `{ [id]: { text: string, label?: string } }`（正文由调用方读盘）
 * @returns {{markdown: string|null, hashes: Record<string,string>,
 *   problems: {code: string, where: string, detail: string}[]}}
 *   `markdown` 非空 ⇒ 零问题；有问题 ⇒ `markdown: null`（块被挡，不是被截）
 */
export function renderChapterForm(values, pool) {
	try {
		return renderChapterFormUnchecked(values, pool)
	} catch (error) {
		return {
			markdown: null,
			hashes: {},
			problems: [{
				code: 'schema',
				where: 'values',
				detail: `渲染时出错：${error instanceof Error ? error.message : String(error)}`,
			}],
		}
	}
}

/**
 * {@link renderChapterForm} 的实现体（单独一层是为了让「⛔ 不抛异常」这条契约只包一处）。
 *
 * @param {unknown} values 组合
 * @param {unknown} pool 卡池
 * @returns {{markdown: string|null, hashes: Record<string,string>,
 *   problems: {code: string, where: string, detail: string}[]}}
 */
function renderChapterFormUnchecked(values, pool) {
	const hashes = {}
	const problems = []
	const problem = (code, where, detail) => problems.push({ code, where, detail })

	if (!isPlainObject(values) || !isPlainObject(values.perChapter)) {
		problem('schema', 'values.perChapter', '组合缺每章块表（perChapter 得是对象）——没有它渲染不出章节')
		return { markdown: null, hashes, problems }
	}

	let blocked = false
	const sections = []
	const rendered = new Set()
	for (const [chapter, ids] of Object.entries(values.perChapter)) {
		if (!Array.isArray(ids)) {
			problem('schema', `values.perChapter.${chapter}`, '这一章的块表不是数组')
			blocked = true
			continue
		}
		if (ids.length > CHAPTER_FORM_MAX_BLOCKS) {
			problem('budget', `perChapter.${chapter}`, `这一章 ${ids.length} 块 > ${CHAPTER_FORM_MAX_BLOCKS} 块`)
			blocked = true
		}
		const blocks = []
		for (const id of ids) {
			if (!isNonEmptyText(id)) {
				problem('schema', `values.perChapter.${chapter}`, '块表里有非字符串的卡 id')
				blocked = true
				continue
			}
			rendered.add(id)
			const made = blockOf(id, pool, hashes)
			if (made === null) {
				problem('unknown-id', `perChapter.${chapter}/${id}`, '卡池里没有这张卡，或它的正文读不进来')
				blocked = true
				continue
			}
			if (made.chars > CHAPTER_FORM_BLOCK_MAX_CHARS) {
				problem(
					'budget',
					`perChapter.${chapter}/${id}`,
					`这一块 ${made.chars} 字符 > ${CHAPTER_FORM_BLOCK_MAX_CHARS} 字符（⛔ 不截断，按卡正文重选或改写卡）`,
				)
				blocked = true
			}
			blocks.push({ id, block: made.block })
		}
		sections.push({ chapter, blocks })
	}

	// `boards` 里没分到任何章的那几张：进「全书基线」一节（否则渲染件会漏掉它们）。
	const baseline = []
	if (Array.isArray(values.boards)) {
		for (const id of values.boards) {
			if (!isNonEmptyText(id) || rendered.has(id)) continue
			rendered.add(id)
			const made = blockOf(id, pool, hashes)
			if (made === null) {
				problem('unknown-id', `boards/${id}`, '卡池里没有这张卡，或它的正文读不进来')
				blocked = true
				continue
			}
			if (made.chars > CHAPTER_FORM_BLOCK_MAX_CHARS) {
				problem(
					'budget',
					`boards/${id}`,
					`这一块 ${made.chars} 字符 > ${CHAPTER_FORM_BLOCK_MAX_CHARS} 字符（⛔ 不截断）`,
				)
				blocked = true
			}
			baseline.push({ id, block: made.block })
		}
	}
	if (baseline.length > 0) sections.push({ chapter: null, blocks: baseline })

	if (blocked || problems.length > 0) return { markdown: null, hashes, problems }

	const lines = [CHAPTER_FORM_DOC_TITLE, '', CHAPTER_FORM_DOC_NOTE]
	for (const section of sections) {
		lines.push('', section.chapter === null ? CHAPTER_FORM_BASELINE_HEADING : `## ${section.chapter}`)
		for (const { id, block } of section.blocks) {
			lines.push('', `> 卡：\`${id}\` · sha256:${hashes[id]}`, '', block)
		}
	}
	return { markdown: `${lines.join('\n')}\n`, hashes, problems }
}

// ── 写作派单的那一格「本章章节形态」＋ 版本 hash（`spec.md` D8／D9／D10）──
//
// 三个问题分开答，别混：
// ① **只注入本章**——组合的 `perChapter` 是「章名 → 卡 id 数组」，派单只取**这一章那一格**渲染出的块，
//    全书基线（`boards` 里没分到章的那几张）**不进**任何一章的派单（它是书级底线，不是这一章的语法）。
// ② **钉版本**——派单与交工各算一次**同一份渲染件**（`renderChapterForm` 的 `markdown`）的
//    sha256，比的就是这两个值：所以「换了一块」「改了卡正文（字数变）」都会让 hash 变，
//    而「只是把文件重写了一遍但内容逐字相同」不会误报。
// ③ **老书不注入**——没有 07（只有 05 或什么都没有）时本模块一个字都产不出来；调用方据此把
//    派单模板里那一行**整行去掉**（见 `dispatch-assembly.js` 的可选槽语义）。

/** 派单里那一格的标题（价值面：给执笔小助手看「这一章该长什么样」；⛔ 不是渲染件的标题）。 */
export const CHAPTER_FORM_SLOT_HEADING = '## 本章章节形态（机器按组合渲染）'

/**
 * 一份渲染件正文的内容 hash（`spec.md` D10 的「派单带上所依据的 `章节形态.md` 内容 hash」）。
 *
 * **口径（写死在这里，别处不许另裁一份）**：行尾归一成 `\n`、去掉末尾空白，再算 sha256，
 * 取前 16 位小写 hex。⇒ 同一份内容在 CRLF／LF 两种行尾下 hash 相同；末尾多一个空行不算变。
 *
 * @param {unknown} markdown `renderChapterForm()` 产出的正文（或盘上 `工作区/章节形态.md`）
 * @returns {string} 16 位 hex（空文本也有稳定值）
 */
export function chapterFormContentHash(markdown) {
	const normalized = String(markdown ?? '').replace(/\r\n?/gu, '\n').replace(/\s+$/u, '')
	return createHash('sha256').update(normalized, 'utf8').digest('hex').slice(0, 16)
}

/**
 * `perChapter` 里「第 n 章」那一格的键。
 *
 * 选卡模板要求「章名逐字照抄章目录」，而章目录在派单值块里写成 `第 N 章《标题》｜…` ⇒ 落到
 * `perChapter` 的键有三种常见写法（标题本身、`第N章 《标题》`、`第 N 章《标题》`）。按**确定性次序**
 * 认，⛔ 不猜：
 *   ① 与大纲标题**逐字相等**（trim 后）；
 *   ② 以「第 n 章」起头（允许中间空格）；
 *   ③ 含大纲标题；
 *   ④ 键数与章数相等时，按**键的出现顺序**取第 n 个（选卡模板要求每章都有一格）。
 *
 * ⚠️ 窄处：①②③ 都对不上、而键数又少于章数时 ⇒ `null`（调用方把这一章按「组合里没有这一章」处理，
 * 注入为空、交付读数写 0/0，⛔ 不拿别的章的块顶上）。
 *
 * @param {unknown} values 组合
 * @param {{n: number, title?: string, chapterCount?: number}} input
 * @returns {string|null}
 */
export function chapterFormKeyOf(values, input = {}) {
	const perChapter = isPlainObject(values?.perChapter) ? values.perChapter : null
	if (perChapter === null) return null
	const keys = Object.keys(perChapter)
	if (keys.length === 0) return null
	const n = Number(input.n)
	if (!Number.isSafeInteger(n) || n < 1) return null
	const title = typeof input.title === 'string' ? input.title.trim() : ''
	if (title !== '') {
		const exact = keys.find((key) => key.trim() === title)
		if (exact !== undefined) return exact
	}
	const numbered = keys.find((key) => new RegExp(`^\\s*第\\s*${String(n)}\\s*章`, 'u').test(key))
	if (numbered !== undefined) return numbered
	if (title !== '') {
		const contains = keys.find((key) => key.includes(title))
		if (contains !== undefined) return contains
	}
	const chapterCount = Number(input.chapterCount)
	if (Number.isSafeInteger(chapterCount) && chapterCount === keys.length) return keys[n - 1] ?? null
	return null
}

/**
 * 一章的**组合切片**：这一章该摆的卡 id 与渲染出来的块（只从卡池读，⛔ 不读盘）。
 *
 * @param {unknown} values 组合
 * @param {unknown} pool 卡池 `{ [id]: {text, label?} }`
 * @param {{n: number, title?: string, chapterCount?: number}} input
 * @returns {{key: string|null, ids: string[], blocks: {id: string, block: string}[],
 *   expected: number, rendered: number}} 组合里没有这一章 ⇒ `key:null`／`ids:[]`（不是异常）
 */
export function chapterFormChapterSlice(values, pool, input = {}) {
	const key = chapterFormKeyOf(values, input)
	if (key === null) return { key: null, ids: [], blocks: [], expected: 0, rendered: 0 }
	const raw = isPlainObject(values?.perChapter) ? values.perChapter[key] : null
	const ids = Array.isArray(raw) ? raw.filter((id) => isNonEmptyText(id)) : []
	const blocks = []
	for (const id of ids) {
		const made = chapterFormBlockOfEntry(isPlainObject(pool) ? pool[id] : undefined)
		if (made !== null) blocks.push({ id, block: made.block })
	}
	return { key, ids, blocks, expected: ids.length, rendered: blocks.length }
}

/**
 * 派单里的**本章章节形态正文**（`spec.md` D9：块正文，⛔ 不给路径）。
 *
 * 形状（判据按它断「本章的块在、别章的块不在」）：
 *
 * ```text
 * ## 本章章节形态（机器按组合渲染）
 *
 * > 章节形态版本：sha256:<16 位>——本章 N/N 块
 *
 * > 卡：`<id>`
 *
 * ### <中文名>
 * …
 * ```
 *
 * ⚠️ `hash` 为空时照实写「算不出」，⛔ 不编一个版本（交工那一步的比对会因此跳过——没有钉子就没有比对）。
 *
 * @param {ReturnType<typeof chapterFormChapterSlice>} slice
 * @param {string|null} hash 整份 `章节形态.md` 的内容 hash
 * @returns {string}
 */
export function chapterFormDispatchText(slice, hash) {
	const pinned = isNonEmptyText(hash) ? `sha256:${hash}` : '（这次算不出——没有钉版本）'
	const lines = [
		CHAPTER_FORM_SLOT_HEADING,
		'',
		`> 章节形态版本：${pinned}——本章 ${Number(slice?.rendered) || 0}/${Number(slice?.expected) || 0} 块（块正文照它摆，⛔ 这不是路径）`,
	]
	const blocks = Array.isArray(slice?.blocks) ? slice.blocks : []
	if (blocks.length === 0) {
		lines.push('', '（这一章在组合里没有单独的块：按写作规范与提示词包写，别照别的章的块摆。）')
		return lines.join('\n')
	}
	for (const { id, block } of blocks) lines.push('', `> 卡：\`${id}\``, '', block)
	return lines.join('\n')
}

/**
 * `values.cardHash`（卡 id → 正文 hash）折成**一个版本号**（全书那一行「按哪一版卡写」的口径）。
 *
 * 口径：入选卡按 id 升序，各写一行 `<id>\0<hash>`，拼起来算 sha256 取前 16 位。
 * ⇒ 加／减一张卡、换一张卡、某张卡的正文改了，版本号都会变；只是 map 的键序不同则不会变。
 *
 * @param {unknown} cardHash 组合里的 `cardHash`
 * @returns {{version: string|null, count: number, pairs: [string, string][]}}
 */
export function chapterFormVersionOf(cardHash) {
	const pairs = isPlainObject(cardHash)
		? Object.entries(cardHash)
			.filter(([id, hash]) => isNonEmptyText(id) && isNonEmptyText(hash))
			.map(([id, hash]) => [id.trim(), hash.trim()])
			.sort((left, right) => (left[0] < right[0] ? -1 : left[0] > right[0] ? 1 : 0))
		: []
	const version = pairs.length === 0
		? null
		: createHash('sha256').update(pairs.map(([id, hash]) => `${id}\u0000${hash}`).join('\n'), 'utf8').digest('hex').slice(0, 16)
	return { version, count: pairs.length, pairs }
}
