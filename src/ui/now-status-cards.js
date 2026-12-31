/**
 * 「现在」的状态卡：AI 正在做、已暂停、出错、缺配置、卡住、书做好了。
 * 恢复键/暂停继续在书级状态条（03），卡上不重复同一颗键；
 * 卡上写清这一步的细节、原因与退路（看过程记录）。
 */
import { createElement, useState } from "react";
import { copyText } from "../copy.js";
import { productFamilyPathFor } from "../domain-rules.js";
import { formatTime } from "./rules.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import {
	NowButton,
	NowButtonRow,
	NowCard,
	NowConfirm,
	NowErrorText,
	NowFact,
	NowHeading,
	NowPanel,
} from "./now-parts.js";
import { NowFileButton } from "./now-materials-card.js";
import {
	errorTextOf,
	isTokenIssueOf,
	lastNudgeOf,
	materialCountsOf,
	materialRowsOf,
	needsConfigItemsOf,
	previewableChaptersOf,
} from "./now-model.js";

const MATERIAL_STATUS_KEY = Object.freeze({
	pending: "materials.status.notStarted",
	converting: "materials.status.converting",
	ok: "materials.status.done",
	failed: "materials.status.failed",
});

export function NowWorkingCard(props) {
	const {
		meta,
		bag = {},
		actions = {},
		postAction,
		busy = false,
		factBag = null,
		working = "busy",
	} = props;
	const rows = materialRowsOf(meta);
	const counts = materialCountsOf(rows);
	const rewriting = working === "converting";
	const detail =
		typeof factBag?.progressDetail === "string" ? factBag.progressDetail : "";
	const stage =
		typeof factBag?.pendingStageLabel === "string"
			? factBag.pendingStageLabel
			: "";
	const facts = rewriting
		? counts.total > 0
			? copyText("materials.fact.progress", { done: counts.done, total: counts.total })
			: ""
		: detail;
	const previewable = previewableChaptersOf(bag);
	const goWhole =
		typeof actions.onGoWhole === "function" ? actions.onGoWhole : null;
	const [noteOpen, setNoteOpen] = useState(false);
	const [note, setNote] = useState("");
	const [delivered, setDelivered] = useState(false);
	const [error, setError] = useState(null);

	const sendNote = () => {
		const text = note.trim();
		if (text === "") return;
		setError(null);
		if (typeof postAction !== "function") return;
		void Promise.resolve(postAction({ action: "intervene", text }))
			.then((json) => {
				if (json === null || json === undefined) return;
				setDelivered(true);
				setNote("");
				setNoteOpen(false);
			})
			.catch((err) => setError(String(err instanceof Error ? err.message : err)));
	};

	return createElement(
		NowCard,
		{
			card: "working",
			question: copyText("working.status.doing"),
			facts,
		},
		rewriting && counts.total > 0
			? createElement(
					"div",
					{ "data-now-converting": "1" },
					rows.map((row) =>
						createElement(
							"div",
							{
								key: `${row.file}-${row.index}`,
								style: {
									display: "flex",
									gap: TOKENS.space[8],
									justifyContent: "space-between",
									padding: `${TOKENS.space[4]}px 0`,
									borderTop: `1px solid ${TOKENS.color.border.hairline}`,
								},
							},
							createElement("span", null, row.file),
							createElement(
								"span",
								{ style: { fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.strong } },
								copyText(
									MATERIAL_STATUS_KEY[row.state] ?? "materials.status.notStarted",
								),
							),
						),
					),
					counts.failed > 0
						? createElement(
								NowFact,
								null,
								copyText("materials.fact.failedCount", { n: counts.failed }),
							)
						: null,
				)
			: null,
		!rewriting && stage !== "" && stage !== detail
			? createElement(NowFact, null, stage)
			: null,
		previewable.length > 0 && goWhole !== null
			? createElement(
					"div",
					{ "data-now-previewable": "1" },
					createElement(NowHeading, null, copyText("working.fact.canReview")),
					createElement(
						NowButtonRow,
						null,
						previewable.map((row) =>
							createElement(NowButton, {
								"data-wb": "link",
								key: `preview-chapter-${row.n}`,
								label: createElement(
									"span",
									null,
									copyText("opinion.fact.target", { chapter: row.n }),
									row.title === "" ? "" : ` ${row.title}`,
								),
								kind: "link",
								onClick: () => goWhole("chapters"),
							}),
						),
					),
				)
			: null,
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "link",
				label: copyText("working.action.leaveNote"),
				kind: "link",
				disabled: busy,
				onClick: () => setNoteOpen((open) => !open),
				attrs: { "data-now-leave-note": "1", "aria-expanded": noteOpen },
			}),
		),
		noteOpen
			? createElement(
					NowPanel,
					{ attrs: { "data-now-note-panel": "1" } },
					createElement("textarea", {
						"aria-invalid": undefined,
						style: S.textarea,
						value: note,
						"data-now-note": "1",
						"data-wb": "input",
						onChange: (event) => setNote(event.target.value),
					}),
					createElement(
						NowButtonRow,
						null,
						createElement(NowButton, {
							"data-wb": "btn-primary",
							label: copyText("working.action.sendNote"),
							kind: "primary",
							disabled: busy || note.trim() === "",
							onClick: sendNote,
							attrs: { "data-now-send-note": "1" },
						}),
						createElement(NowButton, {
							"data-wb": "link",
							label: copyText("working.action.stay"),
							kind: "link",
							onClick: () => setNoteOpen(false),
						}),
					),
				)
			: null,
		delivered
			? createElement(NowFact, null, copyText("working.pending.noteDelivered"))
			: null,
		error !== null ? createElement(NowErrorText, null, error) : null,
	);
}

export function NowPausedCard() {
	return createElement(
		NowCard,
		{ card: "paused", question: null },
		createElement(
			"p",
			{ style: { margin: 0 } },
			copyText("paused.pending.resume"),
		),
	);
}

export function NowErrorCard(props) {
	const { meta, bag = {}, actions = {}, events = [], busy = false } = props;
	const errorText = errorTextOf(meta, events, copyText("error.fact.unknown"));
	const failed = materialRowsOf(meta).filter((row) => row.state === "failed");
	const onReplace = typeof bag.onReplaceSource === "function" ? bag.onReplaceSource : null;
	const onRemove = typeof bag.onRemoveSource === "function" ? bag.onRemoveSource : null;
	const goRecord =
		typeof actions.onGoRecord === "function" ? actions.onGoRecord : null;
	const openSettings =
		typeof actions.onOpenSettings === "function" ? actions.onOpenSettings : null;
	const needsTokenSettings = isTokenIssueOf(errorText);
	const [confirming, setConfirming] = useState(null);
	const [error, setError] = useState(null);

	const remove = (row) => {
		setError(null);
		void Promise.resolve(onRemove?.(row.file))
			.then(() => setConfirming(null))
			.catch((err) => setError(String(err instanceof Error ? err.message : err)));
	};

	return createElement(
		NowCard,
		{
			card: "error",
			tone: "error",
			question: copyText("error.empty.title"),
			facts: errorText,
		},
		createElement(NowFact, null, copyText("error.empty.hint")),
		createElement(NowFact, null, copyText("error.fact.retryOnlyFailed")),
		failed.length > 0
			? createElement(
					"div",
					{ "data-now-failed-materials": "1" },
					failed.map((row) =>
						createElement(
							"div",
							{
								key: `${row.file}-${row.index}`,
								style: {
									padding: `${TOKENS.space[6]}px 0`,
									borderTop: `1px solid ${TOKENS.color.border.hairline}`,
								},
							},
							createElement(
								"div",
								{ style: { fontWeight: TOKENS.weight.semibold } },
								row.file,
							),
							createElement(NowFact, null, copyText("materials.error.failed")),
							createElement(
								NowButtonRow,
								null,
								onReplace !== null
									? createElement(NowFileButton, {
											label: copyText("error.action.reuploadMaterial"),
											onPick: (file) => {
												setError(null);
												void Promise.resolve(onReplace(file, row.source)).catch((err) =>
													setError(String(err instanceof Error ? err.message : err)),
												);
											},
										})
									: null,
								onRemove !== null
									? createElement(NowButton, {
											"data-wb": "link",
											label: copyText("error.action.removeMaterial"),
											kind: "link",
											disabled: busy,
											onClick: () =>
												setConfirming((now) =>
													now === row.file ? null : row.file,
												),
										})
									: null,
							),
							confirming === row.file
								? createElement(NowConfirm, {
										consequence: copyText("materials.confirm.remove"),
										confirmLabel: copyText("materials.confirm.removeOk"),
										busy,
										onConfirm: () => remove(row),
										retreatLabel: copyText("common.action.stay"),
										onRetreat: () => setConfirming(null),
									})
								: null,
						),
					),
				)
			: null,
		error !== null ? createElement(NowErrorText, null, error) : null,
		needsTokenSettings && openSettings !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "btn-secondary",
						label: copyText("error.action.settings"),
						kind: "secondary",
						onClick: () => openSettings(),
						attrs: { "data-now-open-settings": "1" },
					}),
				)
			: null,
		goRecord !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("error.action.openRecord"),
						kind: "link",
						onClick: goRecord,
						attrs: { "data-now-open-record": "1" },
					}),
				)
			: null,
	);
}

export function NowConfigCard(props) {
	const { meta, events = [], actions = {}, busy = false, factBag = null } = props;
	const items = needsConfigItemsOf({ meta, events, mineruSet: factBag?.mineruSet });
	const infoKeys = [];
	if (items.ai) infoKeys.push("error.fact.configAI");
	if (items.mineru) infoKeys.push("error.fact.configMineru");
	// 「继续」是本卡唯一主键；真实配置动作走既有 resume（POST action resume）。
	// 状态条的「去设置」仍是另一颗键——不在这里重复。
	const resume = typeof actions.resume === "function" ? actions.resume : null;
	return createElement(
		NowCard,
		{
			card: "config",
			question: copyText("bookStatus.status.needsConfig"),
			facts: copyText(infoKeys[0]),
		},
		...infoKeys.slice(1).map((key) => createElement(NowFact, { key }, copyText(key))),
		resume === null
			? null
			: createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "btn-primary",
						label: copyText("error.action.continue"),
						kind: "primary",
						disabled: busy,
						onClick: resume,
						attrs: { "data-now-config-continue": "1" },
					}),
				),
	);
}

export function NowStuckCard(props) {
	const { meta, bag = {}, actions = {}, events = [], busy = false } = props;
	const lastAt = Number.isFinite(meta?.updatedAt)
		? meta.updatedAt
		: Number.isFinite(events?.[events.length - 1]?.time)
			? events[events.length - 1].time
			: null;
	const waiting = lastNudgeOf(events) !== null;
	const goRecord =
		typeof actions.onGoRecord === "function" ? actions.onGoRecord : null;
	return createElement(
		NowCard,
		{
			card: "stuck",
			question: copyText("bookStatus.status.stuck"),
			facts:
				lastAt === null
					? ""
					: copyText("error.fact.stuck", { time: formatTime(lastAt) }),
		},
		waiting ? createElement(NowFact, null, copyText("error.fact.stillStuck")) : null,
		goRecord !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("error.action.openRecord"),
						kind: "link",
						onClick: goRecord,
						attrs: { "data-now-open-record": "1" },
					}),
				)
			: null,
	);
}

export function NowDoneCard(props) {
	const { meta, bag = {}, actions = {}, busy = false } = props;
	const open =
		typeof bag.openInSidebar === "function"
			? bag.openInSidebar
			: actions.openInSidebar;
	const downloadHref =
		typeof bag.downloadHref === "function"
			? bag.downloadHref
			: actions.downloadHref;
	const rel = productFamilyPathFor("成品", {
		contract: bag.shapeReport?.contract,
		bookName: meta?.name ?? null,
	});
	const href = typeof downloadHref === "function" ? downloadHref(rel) : null;
	const goWhole =
		typeof actions.onGoWhole === "function" ? actions.onGoWhole : null;
	const newBook =
		typeof actions.onNewBook === "function" ? actions.onNewBook : null;
	const [newBookManual, setNewBookManual] = useState(false);
	const requestNewBook = () => {
		if (newBook === null) {
			setNewBookManual(true);
			return;
		}
		void Promise.resolve(newBook()).then((result) => {
			if (result?.kind === "manual") setNewBookManual(true);
		});
	};

	return createElement(
		NowCard,
		{
			card: "done",
			question: copyText("book.status.done"),
			facts: copyText("final.fact.done"),
		},
		createElement(
			NowButtonRow,
			null,
			open !== undefined && open !== null
				? createElement(NowButton, {
						"data-wb": "btn-primary",
						label: copyText("final.action.openBook"),
						kind: "primary",
						onClick: () => open(rel),
						disabled: busy,
						attrs: { "data-now-open-book": "1" },
					})
				: null,
			href === null || href === undefined
				? null
				: createElement(
						"a",
						{
							href,
							download: true,
							style: S.smallLink,
							"data-wb": "link",
							"data-now-download-book": "1",
						},
						copyText("final.action.download"),
					),
			goWhole !== null
				? createElement(NowButton, {
						"data-wb": "link",
						label: copyText("final.action.keepEditing"),
						kind: "link",
						onClick: () => goWhole("chapters"),
						attrs: { "data-now-keep-editing": "1" },
					})
				: null,
		),
		createElement(
			NowButtonRow,
			null,
			newBook === null
				? null
				: createElement(NowButton, {
						"data-wb": "btn-secondary",
						label: copyText("final.action.newBook"),
						kind: "secondary",
						disabled: busy,
						onClick: requestNewBook,
						attrs: { "data-now-new-book": "enabled" },
					}),
		),
		createElement(NowFact, null, copyText("wholeBook.fact.newBook")),
		newBook === null || newBookManual
			? createElement(NowFact, null, copyText("newBook.pending.manual"))
			: null,
	);
}
