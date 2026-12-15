/**
 * 章正文拼装的**落账与对账**那一层（那一轮 · 决定 5）。
 *
 * ## 它治的病
 *
 * 真机基线（11-30 那本 3 章的书）：`chapter-assemble` 被主笔**手动调了 24 次**——每章落完分片要
 * 记得叫一次、改过分片还要再叫一次，漏一次审计小助手就读旧稿、交工当场被拒。拼章是**搬运**、
 * 不是判断（口径住 `chapter-assembly.js`），所以它该由机器做：分片落齐 ⇒ 机器拼。
 *
 * ## 两条触发点（都在机器这一侧，⛔ 不靠主笔记得）
 *
 * 1. **执笔小助手结算**（`agent-assign` 起的那一支，宿主 `SubagentActivation.result` 结算时）——
 *    小助手写的是分片，它一交回，机器立刻 `reconcileReadyChapters()`。这一条覆盖主流程的首次拼章
 *    与「派单式重做」；
 * 2. **主笔动这本书的每个动作之前**（`workflow.js` 的动作漏斗，见那边的白名单）——兜住两条：
 *    ① 结算与主笔下一次动作之间的竞态（宿主的结算通知先于 `result` 兑现，主笔可能已经先动了）；
 *    ② 改稿小助手（主笔用 `send_message` 叫回去、⛔ 不经 `agent-assign`）改过分片之后的那一次重拼。
 *
 * ⚠️ **不覆盖别人的手写稿**：自动对账走 `autoAssembleChapter` 的 `keep` 那一支——只有「正文比
 * 最新分片还旧」才重拼；正文更新（机器之外有人在写）就留着不动，交工验货照旧拦。⛔ 别把这里
 * 改成 `overwrite`：那会让「交工不覆盖外来写」这道保护被一次自动对账悄悄绕过。
 *
 * ## 窄处（⛔ 别把这一页读成「主笔再也不用管拼章」）
 *
 * · 只有 `writing`／`gold-writing` 两档的结算挂了对账（见 `actions/chapters.js` 的
 *   `ASSEMBLY_WATCH_KINDS`）：主笔自己用宿主 `subagent` 工具派的**改章**小助手不在机器视野里，
 *   它改完分片之后那一次重拼要靠上面第 2 条（主笔的下一个工作台动作）或显式 `chapter-assemble`。
 * · 铺章那一跳的章审计走宿主 `workflow` 工具（不经工作台动作漏斗）⇒ 若主笔在小助手交回后**既没有
 *   任何工作台动作、也没有等机器对账完**就跑审计，审计仍可能读到旧稿。这一格的根治归当时的
 *   站 10 站卡／路由改造，本票只把主流程的窗口压到「结算后立刻」。
 * · 对账只看**大纲里的章**（`meta.outline.chapters`）：大纲外的章号（老书残留分片）机器不碰。
 */
import { appendEvent, readMeta, refreshBookAfterChapterAssemble, updateMeta } from './engine.js'
import { assembleChapter, autoAssembleChapter } from './chapter-assembly.js'

/**
 * 拼一章 ＋ 重拼成品 ＋ **真写了才落账**（显式动作与自动对账共用这一段）。
 *
 * 账的形状与「为什么只有真写了才落账」的理由住 `actions/chapters.js` 的 `case 'chapter-assemble'`
 * 那一支（⛔ 不在这里抄第二份）——本函数只保证两条路写出来的账**逐字同形**：
 * `textbook/hint` ＋ `machine:'chapter-assemble'` ＋ `{chapter, path, shards, wrote, overwroteExternalWrite, book}`。
 *
 * @param {string} projectId
 * @param {number} n 章号（1 起）
 * @param {{mode?: 'explicit'|'auto'}} [options] `explicit`＝主笔显式调的 `chapter-assemble`（覆盖语义，
 *   与今天逐字相同）；`auto`＝机器对账（只补缺、只重拼过期的那一份，见 `autoAssembleChapter`）。
 * @returns {object} `assembleCore` 的回包 ＋ `book`（成品重拼读数）
 */
export function assembleChapterAndRecord(projectId, n, { mode = 'explicit' } = {}) {
	const meta = readMeta(projectId)
	const ca = assembleOne(projectId, n, mode, baselineRevisionOf(meta, n))
	if (ca.status !== 'ok') return ca
	// 拼出来的正文指纹记进书账：下一趟判「盘上那份是不是机器上次拼的」以它为基线。
	// ⚠️ 只在**变了**的时候写：对账对每章每动一次都可能走这里，稳态下不许白写 meta（mtime 会被推）。
	if (baselineRevisionOf(meta, n) !== ca.revision) recordAssemblyRevision(projectId, n, ca.revision)
	const bookSync = ca.book
	if (ca.wrote === true || bookSync.wrote === true) {
		const bookSuffix = bookSync.wrote
			? `；成品 工作区/book.md 同一次由机器重拼（原先与拼装件不一致${bookSync.chapters.length > 0 ? `：第 ${bookSync.chapters.join('、')} 章` : ''}）`
			: ''
		appendEvent(projectId, 'textbook/hint', {
			machine: 'chapter-assemble',
			chapter: n,
			path: ca.rel,
			shards: ca.shards,
			wrote: ca.wrote === true,
			overwroteExternalWrite: ca.overwroteExternalWrite === true,
			// 自动对账那一次「分片比正文新」的重拼：如实标出来（⛔ 不冒充「机器之外有人在写」）。
			stale: ca.stale === true,
			// 这一次机器拼出来的正文指纹——下次判「盘上那份是不是机器上一次拼的」以它为基线。
			...(typeof ca.revision === 'string' ? { bodyRevision: ca.revision } : {}),
			book: { wrote: bookSync.wrote === true, status: bookSync.status, chapters: bookSync.chapters, header: bookSync.header },
			text: (ca.overwroteExternalWrite === true
				? `🧩 第 ${n} 章正文由机器从 ${ca.shards} 片分片拼出（${ca.rel}）——盘上原本那一份不是拼装件，已由机器覆盖（机器之外有人在写这份文件）`
				: ca.stale === true
					? `🧩 第 ${n} 章正文由机器从 ${ca.shards} 片分片**重拼**（${ca.rel}）——分片比盘上那份新，旧稿已由机器重拼（机器是章正文的唯一写者）`
					: `🧩 第 ${n} 章正文由机器从 ${ca.shards} 片分片拼出（${ca.rel}）`) + bookSuffix,
		})
	}
	return { ...ca, book: bookSync }
}

/**
 * 书账（`meta.chapterAssemblyRevision`）里这一章**最近一次机器拼装**留下的正文指纹；没有 ⇒ `null`。
 *
 * 基线住 **`meta`（书账）**：这里要的只是一格「每章一个字符串」的事实，书账就是它的正常落点
 * （与 `styleSpecHash`／`auditRounds` 同族），不必为一个字符串再开一次全账本读。
 *
 * ⚠️ 别把这条读成「有闸钉着」：`test-step-submit-evidence.mjs` 的 `readEvents(` 处数哨兵只扫
 * `engineModuleFiles()`（`src/workflow/engine.js` ＋ `src/workflow/engine/**`）与
 * `decision-record.js`，**本文件不在那个声明面里**——在这个文件里新开一次全账本读，那条哨兵
 * 看不见。⇒ 选书账是**设计判断**（每章一格、与同族事实同处），不是那条哨兵逼出来的。
 */
function baselineRevisionOf(meta, n) {
	const value = meta?.chapterAssemblyRevision?.[String(n)]
	return typeof value === 'string' && value !== '' ? value : null
}

/** 把这次机器拼出来的正文指纹记进书账（下一趟的 `overwroteExternalWrite` 基线）。 */
function recordAssemblyRevision(projectId, n, revision) {
	if (typeof revision !== 'string' || revision === '') return
	updateMeta(projectId, (state) => {
		const current = state.chapterAssemblyRevision !== null && typeof state.chapterAssemblyRevision === 'object'
			? state.chapterAssemblyRevision
			: {}
		state.chapterAssemblyRevision = { ...current, [String(n)]: revision }
	})
}

/**
 * 拼一章 ＋ 该章的成品重拼，**不落账**（落账由两个出口各自决定形状：单章一条／批量一条汇总）。
 *
 * ⚠️ 成品重拼的两条口径住在这里，两个出口共用：
 * · **显式那一步照旧无条件重拼**（与那一轮落地时逐字一致）：它是主笔的契约动作（「让机器重拼」），
 *   既有判据（`test-flow-transitions-chapters.mjs` 的 E03 那一族）就按「章正文与分片已经逐字相同、
 *   仍要把成品重拼跟上」断——⛔ 别把这条路的语义也收窄。
 * · **自动对账只有真写了章正文才重拼成品**：`refreshBook` 会把成品按「各章正文现在的样子」重拼，
 *   于是「正文没动、但有人手改了某一章」的那一刻去重拼，等于**把别人的手改收进成品**——
 *   那正是 `test-flow-transitions-chapters.mjs` 那一轮反面要拦的形状（自动对账不许替它洗白）。
 *   未写 ⇒ 成品一个字都不动（返回 `status:'skipped'`，与「没合并过的书」区分开）。
 */
function assembleOne(projectId, n, mode, baselineRevision = null) {
	const ca = mode === 'auto'
		? autoAssembleChapter(projectId, n, { baselineRevision })
		: assembleChapter(projectId, n, { baselineRevision })
	if (ca.status !== 'ok') return { ...ca, book: null }
	const shouldRefreshBook = mode === 'explicit' || ca.wrote === true
	const bookSync = shouldRefreshBook
		? refreshBookAfterChapterAssemble(projectId)
		: { status: 'skipped', wrote: false, chapters: [], header: false }
	return { ...ca, book: bookSync }
}

/** 一条批量汇总事件里的**逐章结果**（形状与单章事件同源；不塞 `book`，成品重拼是批次级的）。 */
function batchRowOf(ca, n) {
	return {
		chapter: n,
		status: ca.status,
		path: ca.rel ?? null,
		shards: ca.shards ?? 0,
		wrote: ca.wrote === true,
		overwroteExternalWrite: ca.overwroteExternalWrite === true,
		stale: ca.stale === true,
		...(typeof ca.revision === 'string' ? { bodyRevision: ca.revision } : {}),
		...(Array.isArray(ca.problems) && ca.problems.length > 0 ? { problems: ca.problems } : {}),
	}
}

/**
 * **一次批量重拼**：把点名章（不传＝大纲内全部）里「分片比正文新」的章拼完，只落**一条**汇总事件。
 *
 * 病（真机基线）：48 次 `chapter-assemble` 调用只为 11 章——改一处必须重拼才生效，而改动分几波，
 * 主笔只能一章一章点。⇒ 这一个出口替它把「哪些章过期」筛出来（仍是 `assembleCore` 的 `keep`
 * 那一支：**只拼分片比正文新的**，⛔ 不覆盖比全部分片都新的外来写入）。
 *
 * 口径：
 * · 逐章结果**覆盖本次点名的章**（不传＝大纲内全部），每行带 `wrote`／`stale`／`status`；
 * · 只有真写了（章正文或成品）才落账，**一条** `textbook/hint`＋`machine:'chapter-assemble'`，
 *   `data.chapters` 是逐章结果——同输入再调一次 ⇒ 零写入、零新账（幂等由 `chapter-assembly.js` 保证）；
 * · 单章显式调用（带章号）**不走这里**：它的覆盖语义与落账形状原样不动。
 *
 * @param {string} projectId
 * @param {number[]|null} chapterNumbers 点名章号（升序、1 基）；`null`＝大纲内全部
 * @returns {{chapters: object[], wrote: boolean, book: object|null}}
 */
export function assembleStaleChaptersAndRecord(projectId, chapterNumbers = null) {
	const meta = readMeta(projectId)
	if (meta === null) return { chapters: [], wrote: false, book: null }
	const outline = Array.isArray(meta.outline?.chapters) ? meta.outline.chapters : []
	const requested = chapterNumbers === null
		? Array.from({ length: outline.length }, (_unused, index) => index + 1)
		: chapterNumbers
	const rows = []
	for (const n of requested) {
		let ca
		try {
			ca = autoAssembleChapter(projectId, n, { baselineRevision: baselineRevisionOf(meta, n) })
		} catch (error) {
			// 单章坏了不许拖垮别的章（与 `reconcileReadyChapters` 同一条内务纪律），但要在逐章结果里点名。
			ca = { status: 'blocked', problems: [String(error instanceof Error ? error.message : error)], wrote: false, shards: 0 }
		}
		rows.push(batchRowOf(ca, n))
		if (ca.status === 'ok' && baselineRevisionOf(meta, n) !== ca.revision) recordAssemblyRevision(projectId, n, ca.revision)
	}
	const wroteRows = rows.filter((row) => row.wrote === true)
	const bookSync = wroteRows.length > 0
		? refreshBookAfterChapterAssemble(projectId)
		: { status: 'skipped', wrote: false, chapters: [], header: false }
	const wrote = wroteRows.length > 0
	if (wrote || bookSync.wrote === true) {
		const bookSuffix = bookSync.wrote
			? `；成品 工作区/book.md 同一次由机器重拼（原先与拼装件不一致${bookSync.chapters.length > 0 ? `：第 ${bookSync.chapters.join('、')} 章` : ''}）`
			: ''
		appendEvent(projectId, 'textbook/hint', {
			machine: 'chapter-assemble',
			// **批量形状**（表 A18）：`chapters[]` 逐行结果，每行都带 `chapter`＋`path`——两格就写在落账
			// 调用里（⛔ 不填 null 糊过元检查、⛔ 不把批量登记成不用 path/chapter 的豁免）。
			chapters: rows.map(({ chapter, path, ...rest }) => ({ chapter, path, ...rest })),
			wrote,
			book: { wrote: bookSync.wrote === true, status: bookSync.status, chapters: bookSync.chapters, header: bookSync.header },
			text: `🧩 批量重拼：${requested.length} 章里有 ${wroteRows.length} 章的正文由机器从分片拼出`
				+ `${wroteRows.length > 0 ? `（第 ${wroteRows.map((row) => row.chapter).join('、')} 章）` : ''}${bookSuffix}`,
		})
	}
	return { chapters: rows, wrote, book: bookSync }
}

/**
 * 把**分片已经落齐**的各章自动拼出来（幂等：同输入不重复写、不重复落账）。
 *
 * 幂等由 `chapter-assembly.js` 的「一致时一个字节都不动」保证；这里只做「逐章扫一遍」——
 * 章数取大纲（`meta.outline.chapters.length`），大纲没有／书不在／暂停中 ⇒ 什么都不做。
 *
 * @param {string} projectId
 * @returns {number[]} 这一趟**真写了**的章号（升序）；空数组＝对账完没有要写的
 */
export function reconcileReadyChapters(projectId) {
	const meta = readMeta(projectId)
	if (meta === null) return []
	// 演示书不碰：它的章正文由 `demoStep` 那一族自己写，且演示产物是录制基线（多写一次就漂）。
	if (meta.demo === true) return []
	// 暂停中不碰：机器不替一份被暂停的书改盘上产物（与 `chapter-assemble` 动作的 409 同一口径）。
	if (meta.pause !== null && meta.pause !== undefined) return []
	const chapters = Array.isArray(meta.outline?.chapters) ? meta.outline.chapters : []
	if (chapters.length === 0) return []
	const wrote = []
	for (let n = 1; n <= chapters.length; n += 1) {
		let result
		try {
			result = assembleChapterAndRecord(projectId, n, { mode: 'auto' })
		} catch {
			// 单章对账坏了（盘上读不动／成品重拼抛）不许拖垮别的章，也不许拖垮触发它的那个动作。
			continue
		}
		if (result.status === 'ok' && result.wrote === true) wrote.push(n)
	}
	return wrote
}
