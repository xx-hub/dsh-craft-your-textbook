/**
 * 「现在」的纯派生：这一屏该摆哪张停靠卡／状态卡，以及卡上要用的
 * 材料与章节读数。不碰 React、不发动作，方便单独测。
 *
 * 路由口径与书级状态条同一优先级：书做好了／缺配置／出错／暂停／卡住／材料转换／
 * 样章展示期都先落状态卡，其余才按停靠卡走。状态卡上没有决定键。
 */
import {
	convertedState,
	gateWaitsForHuman,
	goldDraftDisplayed,
	pausedNow,
} from "./view-rules.js";

/**
 * @param {{
 *   meta?: object|null,
 *   gate?: object|null,
 *   factBag?: { stall?: { stalled?: boolean } }|null,
 * }} [input]
 * @returns {{kind: 'build'|'dock'|'status', card: string, working?: string}}
 */
export function deriveNowView({ meta = null, gate = null, factBag = null } = {}) {
	if (meta === null || meta === undefined) return { kind: "build", card: "build" };
	const status = typeof meta.status === "string" ? meta.status : "active";
	const stalled = factBag?.stall?.stalled === true;

	if (status === "delivered") return { kind: "status", card: "done" };
	if (status === "needs-config") return { kind: "status", card: "config" };
	if (status === "error") return { kind: "status", card: "error" };
	if (pausedNow(meta)) return { kind: "status", card: "paused" };
	if (meta.converting === true) {
		return { kind: "status", card: "working", working: "converting" };
	}
	if (goldDraftDisplayed(meta, meta.pendingStage ?? null)) {
		return { kind: "status", card: "working", working: "gold" };
	}
	// 停在「等你拍板／看报告／收下」的停靠卡优先于「卡住」：已经在等你，不是它卡住。
	// （书级状态条 03 的暂停／卡住判定仍由它自己那份派生说；这一点记在Answer 的窄处。）
	const dock = dockOf(meta, gate);
	if (dock !== null) return { kind: "dock", card: dock };
	if (stalled) return { kind: "status", card: "stuck" };
	return { kind: "status", card: "working", working: "busy" };
}

/** 停靠卡身份（不含状态卡）；没有停靠时返回 null（这一屏是 AI 正在做）。 */
export function dockOf(meta, gate) {
	if (gateWaitsForHuman(gate)) return "gate";
	const status = typeof meta?.status === "string" ? meta.status : "";
	if (status === "awaiting-explore") {
		return meta.exploreConfirmed === true ? "goals" : "report";
	}
	if (status === "awaiting-outline") return "outline";
	if (status === "awaiting-gold") return "gold";
	if (status === "awaiting-chapters-review") return "chapters";
	if (status === "awaiting-final-approval") return "final";
	if (meta?.phase === 1) return "materials";
	return null;
}

/** 样章三停：第 1 停（这一稿行不行）→ 第 2 停（定字数）→ 第 3 停（照这章写全书）。 */
export function goldStopOf(meta) {
	const decisions = meta?.stationDecisions ?? {};
	const draft = decisions[8] ?? decisions["8"] ?? null;
	const measured = decisions[9] ?? decisions["9"] ?? null;
	if (draft?.approved !== true) return "draft";
	if (measured?.approved !== true) return "measure";
	return "seal";
}

/** 材料行：每份的转换状态。 */
export function materialRowsOf(meta) {
	const sources = Array.isArray(meta?.sources) ? meta.sources : [];
	const converting = meta?.converting === true;
	return sources.map((source, index) => {
		const raw = convertedState(source);
		const state = raw === "pending" && converting ? "converting" : raw;
		return {
			index,
			file: typeof source?.file === "string" ? source.file : "",
			source,
			state,
		};
	});
}

/** 材料读数：`{ total, done, failed }`。 */
export function materialCountsOf(rows) {
	const list = Array.isArray(rows) ? rows : [];
	return {
		total: list.length,
		done: list.filter((row) => row.state === "ok").length,
		failed: list.filter((row) => row.state === "failed").length,
	};
}

/** 章节行：优先服务端 `chapterStatus`，没有时退回 `meta.outline.chapters`（不编完成数）。 */
export function chapterRowsOf(bag) {
	const meta = bag?.meta ?? null;
	const list = Array.isArray(bag?.chapterStatus) ? bag.chapterStatus : [];
	if (list.length > 0) {
		return list.map((row, index) => ({
			n: Number.isSafeInteger(row?.n) ? row.n : index + 1,
			title: typeof row?.title === "string" ? row.title : "",
			written: row?.written === true,
			done: row?.done === true,
		}));
	}
	const chapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : [];
	return chapters.map((row, index) => ({
		n: index + 1,
		title: typeof row?.title === "string" ? row.title : "",
		written: false,
		done: false,
	}));
}

/** 已经写出来、可以点进去看的章（AI 正在做卡上的「可以先看这几章」）。 */
export function previewableChaptersOf(bag) {
	return chapterRowsOf(bag).filter((row) => row.written === true);
}

/** 最后一条出错正文（优先账本里人话化的 `lastErrorHuman`，否则最近的错误事件）。 */
export function errorTextOf(meta, events, fallback = null) {
	if (typeof meta?.lastErrorHuman === "string" && meta.lastErrorHuman !== "") {
		return meta.lastErrorHuman;
	}
	const list = Array.isArray(events) ? events : [];
	for (let index = list.length - 1; index >= 0; index -= 1) {
		const event = list[index];
		if (event?.type !== "textbook/error") continue;
		const message = event?.data?.message;
		if (typeof message === "string" && message !== "") return message;
	}
	return fallback;
}

/**
 * 缺配置卡这次要列哪几项：AI 接口、MinerU Token 各自独立判。
 * 错误文本是 Token 类 ⇒ 只判 MinerU；不是 Token 类 ⇒ AI 接口缺。
 * `mineruSet === false` 是另一条独立证据：Token 没配（可与 AI 缺失并存）。
 * 不变量：返回对象至少有一项为 true（Token 错 ⇒ mineru；非 Token 错 ⇒ ai）。
 * 只有 `mineruSet === false` 且当前错误不是 Token 类时才可能同时返回两项；真实的「两者都缺」
 * 若首个错误是 Token 类，只返回 MinerU（不声称单屏列两项）。
 */
export function needsConfigItemsOf(input = {}) {
	const { meta = null, events = [], mineruSet = null } = input;
	const message = errorTextOf(meta, events, "");
	const tokenError = isTokenIssueOf(message);
	return {
		ai: !tokenError,
		mineru: mineruSet === false || tokenError,
	};
}

/** Token 类错误的**唯一判据**：缺配置项、状态卡、错误卡共用这一份。 */
export function isTokenIssueOf(text) {
	return /Token|token/.test(typeof text === "string" ? text : "");
}

/** 最近一次「叫醒后仍没醒」的提示（卡住卡的下一步，只作为退路说明）。 */
export function lastNudgeOf(events) {
	const list = Array.isArray(events) ? events : [];
	for (let index = list.length - 1; index >= 0; index -= 1) {
		const event = list[index];
		if (event?.type !== "textbook/hint") continue;
		return event?.data?.cta?.action === "resume" ? event : null;
	}
	return null;
}
