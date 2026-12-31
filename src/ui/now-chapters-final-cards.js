/**
 * 全章过目卡与收下卡。
 * 收下是不可逆的：第一下只出就地确认层、不发请求，第二下才真收下；
 * 「这一项不查／还是查这一项」收在「其他选择」里。
 */
import { createElement, useState } from "react";
import { copyText } from "../copy.js";
import { finalAuditSummaryRel } from "../domain-rules.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import { Icon } from "./icons.js";
import { FINAL_REDO_FOOT, FINAL_REDO_HEADING, finalRedoRows } from "./view-rules.js";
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
import { chapterRowsOf } from "./now-model.js";
import { contextOccupancySentence } from "./rules.js";
import { NowWaiveChoices } from "./now-waive-choices.js";

export function NowChaptersCard(props) {
	const { meta, bag = {}, actions = {}, postAction, busy = false } = props;
	const rows = chapterRowsOf(bag);
	const total = rows.length;
	const post = bag.postAction ?? postAction;
	const approveAll =
		typeof bag.onApproveAll === "function"
			? bag.onApproveAll
			: () => post?.({ action: "chapters-review-confirm", approved: true });
	const goWhole =
		typeof actions.onGoWhole === "function" ? actions.onGoWhole : null;
	const [panel, setPanel] = useState(null);

	return createElement(
		NowCard,
		{
			card: "chapters",
			question: copyText("chapters.action.promptReview"),
			facts:
				total > 0
					? copyText("chapters.fact.allReviewed", { total })
					: "",
		},
		total > 0
			? createElement(
					NowFact,
					null,
					copyText("chapters.fact.progress", {
						done: rows.filter((row) => row.done).length,
						total,
					}),
				)
			: createElement(NowFact, null, copyText("chapters.empty.hint")),
		contextOccupancySentence(bag.contextPercent) === ""
			? null
			: createElement(NowFact, null, contextOccupancySentence(bag.contextPercent)),
		goWhole !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("chapters.action.goReview"),
						kind: "link",
						onClick: () => goWhole("chapters"),
						attrs: { "data-now-go-whole": "1" },
					}),
				)
			: null,
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("chapters.action.allReviewed"),
				kind: "primary",
				disabled: busy || total === 0,
				onClick: approveAll,
				attrs: { "data-chapters-approve": "1" },
			}),
			createElement(NowButton, {
				"data-wb": "link",
				label: copyText("common.action.other"),
				kind: "link",
				disabled: busy,
				onClick: () => setPanel((now) => (now === "other" ? null : "other")),
				attrs: { "data-now-other": "1", "aria-expanded": panel === "other" },
			}),
		),
		panel === "other"
			? createElement(NowWaiveChoices, { meta, bag, postAction, busy })
			: null,
	);
}

export function NowFinalCard(props) {
	const { meta, bag = {}, actions = {}, postAction, busy = false, factBag = null } = props;
	const post = bag.postAction ?? postAction;
	const checks = Array.isArray(factBag?.checks)
		? factBag.checks
		: Array.isArray(bag.checks)
			? bag.checks
			: [];
	const passed = checks.filter((check) => check?.ok === true).length;
	const facts =
		checks.length > 0
			? copyText("final.fact.checks", { passed, total: checks.length })
			: "";
	const caption = copyText("final.fact.skipped");
	const openReport =
		typeof bag.openInSidebar === "function"
			? bag.openInSidebar
			: actions.openInSidebar;
	const approve =
		typeof bag.onApprove === "function"
			? bag.onApprove
			: () => post?.({ action: "final-approve", approved: true });
	const reject =
		typeof bag.onReject === "function"
			? bag.onReject
			: (note) => post?.({ action: "final-approve", approved: false, note });
	const [confirmOpen, setConfirmOpen] = useState(false);
	const [panel, setPanel] = useState(null);
	const [note, setNote] = useState("");
	const [needNote, setNeedNote] = useState(false);
	const redoRows = finalRedoRows(meta);

	const submitOpinion = () => {
		if (note.trim() === "") {
			setNeedNote(true);
			return;
		}
		setNeedNote(false);
		reject(note.trim());
	};

	return createElement(
		NowCard,
		{
			card: "final",
			question: copyText("final.action.promptAccept"),
			facts,
		},
		createElement(NowFact, null, caption),
		redoRows !== null
			? createElement(
					"div",
					{
						"data-now-final-redo": "1",
						style: { ...S.subCard, margin: `${TOKENS.space[10]}px 0`, padding: `${TOKENS.space[8]}px ${TOKENS.space[10]}px` },
					},
					createElement(
						"p",
						{ style: { margin: `0 0 ${TOKENS.space[6]}px`, fontWeight: TOKENS.weight.semibold } },
						FINAL_REDO_HEADING,
					),
					...redoRows.map((row) =>
						createElement(
							"p",
							{ key: `redo-${row.index}`, style: { margin: `${TOKENS.space[2]}px 0`, ...S.hint } },
							createElement(Icon, { name: row.mark, style: { marginRight: TOKENS.space[4] } }),
							`第 ${row.index ?? "?"} 条「${row.quote}」：${row.statusText}`,
							row.where !== ""
								? createElement("span", { style: { color: TOKENS.color.text.muted } }, `，${row.where}`)
								: null,
							row.note !== ""
								? createElement("span", { style: { color: TOKENS.color.text.muted } }, `，${row.note}`)
								: null,
						),
					),
					createElement(
						"p",
						{ style: { margin: `${TOKENS.space[4]}px 0 0`, ...S.hint } },
						FINAL_REDO_FOOT,
					),
				)
			: null,
		openReport !== undefined && openReport !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("final.action.openReport"),
						kind: "link",
						onClick: () => openReport(finalAuditSummaryRel()),
						attrs: { "data-now-open-final-report": "1" },
					}),
				)
			: null,
		confirmOpen
			? createElement(NowConfirm, {
					consequence: copyText("final.confirm.manual"),
					confirmLabel: copyText("final.confirm.manualOk"),
					busy,
					onConfirm: () => {
						setConfirmOpen(false);
						approve();
					},
					retreatLabel: copyText("common.action.reconsider"),
					onRetreat: () => setConfirmOpen(false),
				})
			: createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "btn-primary",
						label: copyText("final.action.accept"),
						kind: "primary",
						disabled: busy,
						onClick: () => setConfirmOpen(true),
						attrs: { "data-final-approve": "1" },
					}),
					createElement(NowButton, {
						"data-wb": "btn-secondary",
						label: copyText("final.action.writeOpinion"),
						kind: "secondary",
						disabled: busy,
						onClick: () =>
							setPanel((now) => (now === "write" ? null : "write")),
						attrs: { "data-now-write-final": "1", "aria-expanded": panel === "write" },
					}),
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("common.action.other"),
						kind: "link",
						disabled: busy,
						onClick: () =>
							setPanel((now) => (now === "other" ? null : "other")),
						attrs: { "data-now-other": "1", "aria-expanded": panel === "other" },
					}),
				),
		panel === "write"
			? createElement(
					NowPanel,
					{ attrs: { "data-now-write-final-panel": "1" } },
					createElement(NowHeading, null, copyText("final.action.writeOpinion")),
					createElement("textarea", {
						"aria-invalid": undefined,
						style: S.textarea,
						value: note,
						"data-now-final-note": "1",
						"data-wb": "input",
						onChange: (event) => {
							setNote(event.target.value);
							if (event.target.value.trim() !== "") setNeedNote(false);
						},
					}),
					needNote
						? createElement(
								NowErrorText,
								null,
								copyText("final.error.needNote"),
							)
						: null,
					createElement(
						NowButtonRow,
						null,
						createElement(NowButton, {
							"data-wb": "btn-secondary",
							label: copyText("final.action.submitOpinion"),
							kind: "secondary",
							disabled: busy,
							onClick: submitOpinion,
							attrs: { "data-now-submit-final": "1" },
						}),
					),
				)
			: null,
		panel === "other"
			? createElement(NowWaiveChoices, {
					meta,
					bag,
					postAction,
					busy,
				})
			: null,
	);
}
