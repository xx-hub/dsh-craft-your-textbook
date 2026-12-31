/**
 * 书级状态条——新壳常驻的一条：书名、三词＋一句原因、自动跑、暂停／继续、恢复键。
 *
 * ## 归属与接口（给 04／05）
 * - 本文件是**状态条**的唯一实现；04 的停靠卡／状态卡、05 的全书／过程记录都**不**改这里。
 * - `deriveBookStatusBar(input)` 是纯派生（不碰 React、不读时钟）：
 *   `input = { meta, gate, pendingStage, pendingGate, chapterActive, stall }`；
 *   `chapterActive` 是章号 → `'writing' | 'auditing'` 的活跃派发表（可缺省）。
 *   返回 `{ title, word, wordKey, tone, reason, reasonKey, afkOn, afkVisible,
 *   pauseMode, recovery, controlsVisible }`：
 *   - `wordKey` ∈ `'turn' | 'ai' | 'done'`，`word` 取 `book.status.*`；
 *   - `reason` 取 `bookStatus.status.*`（文案源）；
 *   - `pauseMode` ∈ `'pause' | 'resume' | null`；
 *   - `recovery` ∈ `null | { kind: 'retry'|'settings'|'wake', label, labelKey }`；
 *   - `controlsVisible === false`（书做好了）⇒ 自动跑、暂停／继续、恢复键都不摆。
 * - `BookStatusBar(props)` 只渲染 `status` 与回调：`onToggleAfk(next)`、`onPause()`、
 *   `onResume()`、`onRecover(kind)`。**决定键（拍板、都过了、收下…）不在这里。**
 * - 文案一律经 `../copy.js` 取；本文件不写用户可见字面量。
 * - 恢复键的**动作**由壳接（当前：retry/wake/continue 走既有 `resume`，settings 走设置入口）；
 *   04 的出错卡可以细化「重试／只重做没成的／补传或拿掉」，但状态条这一颗先保持可走通。
 */
import { createElement } from "react";
import { copyText } from "../copy.js";
import { TOKENS } from "./tokens.js";
import { S } from "./styles.js";
import {
	convertedState,
	goldDraftDisplayed,
	gateWaitsForHuman,
	isDemoBook,
	pausedNow,
	statusHuman,
	withPendingStage,
} from "./view-rules.js";
import { goldChapterNo } from "../domain-rules.js";
import { afkStoppedSentence } from "./afk-surface.js";
import { needsConfigItemsOf } from "./now-model.js";

const WORD_COPY_KEY = Object.freeze({
	turn: "book.status.turn",
	ai: "book.status.ai",
	done: "book.status.done",
});

const TONE_STYLE = Object.freeze({
	turn: Object.freeze({ background: TOKENS.color.warnSoft, border: TOKENS.color.warn }),
	ai: Object.freeze({ background: TOKENS.color.accentSoft, border: TOKENS.color.accent }),
	done: Object.freeze({ background: TOKENS.color.successSoft, border: TOKENS.color.success }),
});

const NO_ACTIVE_CHAPTERS = Object.freeze({});

/** 活跃章派发表里第一枚某档章号；没有就 `null`。 */
function activeChapterOf(chapterActive, kind) {
	for (const [chapter, value] of Object.entries(chapterActive ?? NO_ACTIVE_CHAPTERS)) {
		if (value === kind) {
			const n = Number(chapter);
			if (Number.isSafeInteger(n) && n > 0) return n;
		}
	}
	return null;
}

function gateStatusReason(gate) {
	const n = Number(gate?.gate);
	if (n === 2) return "bookStatus.status.gate2";
	if (n === 3) return "bookStatus.status.gate3";
	return "bookStatus.status.gate1";
}

/**
 * 书级状态条的那一份纯派生（详见文件头）。
 *
 * @param {{
 *   meta?: object|null,
 *   gate?: object|null,
 *   pendingStage?: string|null,
 *   pendingGate?: string|null,
 *   chapterActive?: Record<string, string>|null,
 *   stall?: { stalled?: boolean }|null,
 *   mineruSet?: boolean|null,
 * }} [input]
 */
/**
 * 自动跑停下来的原因（用户能懂的那一句）。读最近一笔带 `data.afk` 的 hint：
 * ⛔ 不读 `offReason` 原文（那是机器账）；只有「机器判停／写意见停手」才显示，用户自己拨开关关的不显示。
 * 结果来自 `afkStoppedSentence`（已有唯一出口），不在这里另写一句。
 */
function afkStopSentenceOf(events, meta) {
	if (meta?.afk === null || meta?.afk === undefined || meta.afk.on !== false) return "";
	if (!Array.isArray(events)) return "";
	let last = null;
	for (const event of events) {
		if (event?.type !== "textbook/hint") continue;
		const afk = event?.data?.afk;
		if (afk === null || typeof afk !== "object" || typeof afk.on !== "boolean") continue;
		last = afk;
	}
	if (last === null || last.on !== false) return "";
	if (last.source === "book-set-afk") return "";
	const reason = typeof last.reason === "string" ? last.reason : "";
	return reason === "" ? "" : afkStoppedSentence(reason);
}

export function deriveBookStatusBar(input = {}) {
	const {
		meta = null,
		gate = null,
		pendingStage = null,
		chapterActive = null,
		stall = null,
		events = [],
		mineruSet = null,
	} = input;
	const title = typeof meta?.name === "string" ? meta.name : "";
	const status = meta?.status ?? "active";
	const done = status === "delivered";
	const paused = pausedNow(meta);
	const stalled = stall?.stalled === true;
	const human = statusHuman(withPendingStage(meta, pendingStage), gate);
	const afkOn = meta?.afk?.on === true;

	let wordKey = done ? "done" : human.tone === "ai" ? "ai" : "turn";
	let reasonKey = "bookStatus.status.busy";
	let recovery = null;

	if (done) {
		reasonKey = "bookStatus.status.doneAccepted";
	} else if (status === "needs-config") {
		wordKey = "turn";
		reasonKey = "bookStatus.status.needsConfig";
		// 「去设置」只打开工作台设置面板（只管 MinerU Token）；缺 AI 接口时没有能配的
		// 工作台面板，不给这颗键，由「现在」的缺配置卡指到 DSH 侧边栏底部的「更多」→「设置」→「模型」。
		const configItems = needsConfigItemsOf({ meta, events, mineruSet });
		if (configItems.mineru) recovery = { kind: "settings", labelKey: "error.action.settings" };
	} else if (status === "error") {
		wordKey = "turn";
		reasonKey = "bookStatus.status.error";
		recovery = { kind: "retry", labelKey: "common.action.retry" };
	} else if (paused) {
		wordKey = "turn";
		reasonKey = "bookStatus.status.paused";
	} else if (meta?.converting === true) {
		// 转换是机器按份做的；书级忙态仍用「AI 正在做」，原因句只说转换。
		wordKey = "ai";
		reasonKey = "bookStatus.status.converting";
	} else if (gateWaitsForHuman(gate)) {
		wordKey = "turn";
		reasonKey = gateStatusReason(gate);
	} else if (status === "awaiting-explore") {
		wordKey = "turn";
		reasonKey = meta?.exploreConfirmed === true ? "bookStatus.status.goals" : "bookStatus.status.explore";
	} else if (status === "awaiting-outline") {
		wordKey = "turn";
		reasonKey = "bookStatus.status.outline";
	} else if (status === "awaiting-gold") {
		if (goldDraftDisplayed(meta, pendingStage)) {
			wordKey = "ai";
			reasonKey = "bookStatus.status.writing";
		} else {
			wordKey = "turn";
			reasonKey = "bookStatus.status.goldDraft";
		}
	} else if (status === "awaiting-chapters-review") {
		wordKey = "turn";
		reasonKey = "bookStatus.status.chapters";
	} else if (status === "awaiting-final-approval") {
		wordKey = "turn";
		reasonKey = "bookStatus.status.final";
	} else if (meta?.phase === 1 && human.humanTurn === true) {
		const sources = Array.isArray(meta?.sources) ? meta.sources : [];
		const allConverted = sources.length > 0 && sources.every((source) => convertedState(source) === "ok");
		if (sources.length === 0) {
			wordKey = "turn";
			reasonKey = "materials.empty.title";
		} else if (allConverted && !isDemoBook(meta)) {
			// 材料已经转好、只是还没进下一阶段：不再说「还没开始转换」。
			wordKey = "ai";
			reasonKey = "bookStatus.status.reading";
		} else {
			wordKey = "turn";
			reasonKey = "bookStatus.status.materials";
		}
	} else if (
		stalled &&
		status === "running" &&
		human.humanTurn !== true &&
		meta?.converting !== true
	) {
		// 卡住只在「AI 本该在跑、又没在等用户、也不在转换」时成立；待拍板/等待人/转换期
		// 不许同屏冒出「卡住／叫醒 AI」（06 的转换期口径也照此）。
		wordKey = "turn";
		reasonKey = "bookStatus.status.stuck";
		recovery = { kind: "wake", labelKey: "error.action.wake" };
	} else if (human.tone === "ai") {
		wordKey = "ai";
		const phase = meta?.phase ?? 1;
		if (phase === 2 || pendingStage === "explore") {
			reasonKey = "bookStatus.status.reading";
		} else if (phase === 3) {
			reasonKey = pendingStage === "outline" ? "bookStatus.status.outlining" : "bookStatus.status.planning";
		} else if (phase === 4 || pendingStage === "gold") {
			reasonKey = "bookStatus.status.writing";
		} else if (phase === 5 || pendingStage === "chapters") {
			const writing = activeChapterOf(chapterActive, "writing");
			const auditing = activeChapterOf(chapterActive, "auditing");
			if (writing !== null) {
				wordKey = "ai";
				reasonKey = "bookStatus.status.writing";
			} else if (auditing !== null) {
				wordKey = "ai";
				reasonKey = "bookStatus.status.checking";
			} else {
				reasonKey = "bookStatus.status.busy";
			}
		} else if (phase === 6 || pendingStage === "final" || pendingStage === "merge") {
			reasonKey = "bookStatus.status.finalChecking";
		}
	}

	const reasonSlots = {
		n:
			reasonKey === "bookStatus.status.writing"
				? meta?.phase === 4
					? goldChapterNo(meta)
					: activeChapterOf(chapterActive, "writing") ?? 1
				: activeChapterOf(chapterActive, "auditing") ?? 1,
	};
	const reason = copyText(reasonKey, reasonSlots);
	const word = copyText(WORD_COPY_KEY[wordKey]);
	const pauseMode = done
		? null
		: paused
			? "resume"
			: wordKey === "ai"
				? "pause"
				: null;

	return {
		title,
		word,
		wordKey,
		tone: wordKey,
		reason,
		reasonKey,
		afkOn,
		afkVisible: !done,
		pauseMode,
		recovery:
			recovery === null
				? null
				: {
						kind: recovery.kind,
						labelKey: recovery.labelKey,
						label: copyText(recovery.labelKey),
					},
		controlsVisible: !done,
		afkStopSentence: done ? "" : afkStopSentenceOf(events, meta),
	};
}

/**
 * 状态条的渲染（只消费 `deriveBookStatusBar` 的结果与回调）。**不放决定键。**
 *
 * @param {{
 *   status: ReturnType<typeof deriveBookStatusBar>,
 *   busy?: boolean,
 *   onToggleAfk?: (next: boolean) => void,
 *   onPause?: () => void,
 *   onResume?: () => void,
 *   onRecover?: (kind: string) => void,
 * }} props
 */
export function BookStatusBar(props) {
	const { status, busy = false, onToggleAfk, onPause, onResume, onRecover } = props;
	if (status === null || typeof status !== "object") return null;
	const tone = TONE_STYLE[status.tone] ?? TONE_STYLE.turn;
	const paused = status.pauseMode === "resume";
	return createElement(
		"div",
		{
			"data-shell-status-bar": "1",
			role: "status",
			style: {
				display: "flex",
				alignItems: "center",
				gap: TOKENS.space[10],
				flexWrap: "wrap",
				padding: `${TOKENS.space[8]}px ${TOKENS.space[16]}px`,
				borderBottom: `1px solid ${TOKENS.color.border.hairline}`,
				fontSize: TOKENS.type.body,
			},
		},
		status.title === ""
			? null
			: createElement("strong", { style: { fontSize: TOKENS.type.body } }, status.title),
		createElement(
			"span",
			{
				"data-shell-status-word": status.wordKey,
				style: {
					display: "inline-flex",
					alignItems: "center",
					gap: TOKENS.space[6],
					padding: `${TOKENS.space[2]}px ${TOKENS.space[8]}px`,
					borderRadius: TOKENS.radius[8],
					background: tone.background,
					border: `1px solid ${tone.border}`,
					fontWeight: TOKENS.weight.semibold,
				},
			},
			createElement("span", null, status.word),
			createElement("span", { style: { fontWeight: TOKENS.weight.normal } }, `：${status.reason}`),
		),
		createElement("span", { style: { flex: 1 } }),
		status.afkVisible
			? createElement(
					"button",
					{
						type: "button",
						style: {
							...S.smallLink,
							...(status.afkOn ? { color: TOKENS.color.accent, fontWeight: TOKENS.weight.semibold } : {}),
						},
						"aria-pressed": status.afkOn,
						"data-shell-afk": status.afkOn ? "on" : "off",
						"data-wb": "link",
						title: copyText("bookStatus.status.autoRunning"),
						disabled: busy,
						onClick: () => onToggleAfk?.(!status.afkOn),
					},
					copyText("bookStatus.action.afk"),
				)
			: null,
		status.pauseMode === null
			? null
			: createElement(
					"button",
					{
						type: "button",
						style: S.smallLink,
						"data-shell-pause": status.pauseMode,
						"data-wb": "link",
						disabled: busy,
						onClick: paused ? onResume : onPause,
					},
					paused ? copyText("error.action.continue") : copyText("bookStatus.action.pause"),
				),
		status.recovery === null
			? null
			: createElement(
					"button",
					{
						type: "button",
						style: S.smallLink,
						"data-shell-recovery": status.recovery.kind,
						"data-wb": "link",
						disabled: busy,
						onClick: () => onRecover?.(status.recovery.kind),
					},
					status.recovery.label,
				),
		status.afkStopSentence === ""
			? null
			: createElement(
					"p",
					{
						"data-shell-afk-stop-reason": "1",
						style: { ...S.hint, margin: 0, flexBasis: "100%" },
					},
					status.afkStopSentence,
				),
	);
}
