/**
 * 站 7／10 的「章节形态」只读摘要 · **界面侧取件**（`spec.md` D16）。
 *
 * 服务端在 `metaView.composition` 递一份已经翻成人话的投影：
 * `{ chapters: [{ title, blocks: [中文名] }], coverage: { covered, total } } | null`。
 * 本模块只做**形状兜底**：坏数据一律退成 `null`（那两张卡据此整块不渲染），⛔ 不抛、不猜、
 * 也不让 `cyt-*` 机器名上屏。
 *
 * ⚠️ 它**不算**覆盖读数、也不读盘：覆盖口径与 `composition.js` 同一份（服务端算好）；
 * 名字的翻译点也在服务端（身份表中文名／卡自己的 H1）。界面这一层只负责「信不信得过」。
 */

/** 摘要里允许出现的机器名前缀（ADR-0049 决策 14：屏上不出现 `cyt-*`）。 */
const MACHINE_ID_PREFIX = "cyt-";

/**
 * `meta.composition` → 可直接渲染的摘要。
 *
 * @param {{composition?: unknown}|null|undefined} meta 书级只读投影
 * @returns {{chapters: {title: string, blocks: string[]}[], byTitle: Map<string, {title: string, blocks: string[]}>, coverage: {covered: number, total: number}}|null}
 *   `null` ＝没有组合／形状坏掉 ⇒ 调用方整块不渲染
 */
export function compositionSummaryOf(meta) {
	const raw = meta?.composition;
	if (raw === null || typeof raw !== "object" || Array.isArray(raw)) return null;
	const coverage = raw.coverage;
	if (coverage === null || typeof coverage !== "object" || Array.isArray(coverage)) return null;
	const covered = coverage.covered;
	const total = coverage.total;
	if (!Number.isSafeInteger(covered) || !Number.isSafeInteger(total)) return null;
	if (total <= 0 || covered < 0 || covered > total) return null;
	if (!Array.isArray(raw.chapters) || raw.chapters.length === 0) return null;

	const chapters = [];
	const byTitle = new Map();
	for (const item of raw.chapters) {
		if (item === null || typeof item !== "object" || Array.isArray(item)) return null;
		const title = typeof item.title === "string" ? item.title.trim() : "";
		if (title === "") return null;
		if (!Array.isArray(item.blocks) || item.blocks.length === 0) return null;
		const blocks = [];
		for (const block of item.blocks) {
			if (typeof block !== "string") return null;
			const name = block.trim();
			if (name === "" || name.startsWith(MACHINE_ID_PREFIX)) return null;
			if (!blocks.includes(name)) blocks.push(name);
		}
		const entry = { title, blocks };
		chapters.push(entry);
		byTitle.set(title, entry);
	}
	return { chapters, byTitle, coverage: { covered, total } };
}
