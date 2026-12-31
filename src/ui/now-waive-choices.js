/**
 * 章节安排卡与收下卡共用的「其他选择」进阶动作：
 * - 这一项不查（对 AI 说）：先开自动跑，再把不想查的那一项发给 AI（既有 `intervene` 动作）；
 * - 还是查这一项：只列真被免掉的那几项，逐条用既有 `waive-revoke` 收回。
 *
 * 真正创建豁免的后端通路归 06 复核；这里复用既有动作、不新造语义。
 */
import { createElement, useState } from "react";
import { copyText } from "../copy.js";
import { waiverItemNameOf } from "./record-log.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import {
	NowButton,
	NowButtonRow,
	NowFact,
	NowPanel,
} from "./now-parts.js";

export function NowWaiveChoices(props) {
	const { meta, bag = {}, postAction, busy = false } = props;
	const afkOn = meta?.afk?.on === true;
	const waivers = Array.isArray(meta?.waivers) ? meta.waivers : [];
	const [noteOpen, setNoteOpen] = useState(false);
	const [note, setNote] = useState("");
	const [delivered, setDelivered] = useState(false);
	const [error, setError] = useState(null);

	const sendNote = () => {
		const text = note.trim();
		if (text === "" || !afkOn) return;
		setError(null);
		if (typeof postAction !== "function") return;
		void Promise.resolve(
			postAction({ action: "intervene", text, intent: "approve" }),
		)
			.then((json) => {
				if (json === null || json === undefined) return;
				setDelivered(true);
				setNote("");
				setNoteOpen(false);
			})
			.catch((err) => setError(String(err instanceof Error ? err.message : err)));
	};

	return createElement(
		NowPanel,
		{ attrs: { "data-now-waive-panel": "1" } },
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "link",
				label: copyText("gate.action.waive"),
				kind: "link",
				disabled: !afkOn || busy,
				onClick: () => setNoteOpen((open) => !open),
				attrs: { "data-now-waive": "1", "aria-expanded": noteOpen },
			}),
		),
		createElement(NowFact, null, copyText("gate.pending.waiver")),
		!afkOn
			? createElement(NowFact, null, copyText("gate.error.needAfk"))
			: null,
		noteOpen && afkOn
			? createElement(
					"div",
					null,
					createElement(NowFact, null, copyText("gate.pending.waiveSay")),
					createElement("textarea", {
						"aria-invalid": undefined,
						style: S.textarea,
						value: note,
						"data-now-waive-note": "1",
						"data-wb": "input",
						onChange: (event) => setNote(event.target.value),
					}),
					createElement(
						NowButtonRow,
						null,
						createElement(NowButton, {
							"data-wb": "btn-secondary",
							label: copyText("working.action.sendNote"),
							kind: "secondary",
							disabled: busy || note.trim() === "",
							onClick: sendNote,
							attrs: { "data-now-waive-send": "1" },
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
		error !== null
			? createElement(
					"p",
					{ style: { ...S.error, margin: `${TOKENS.space[4]}px 0` } },
					error,
				)
			: null,
		waivers.length > 0
			? createElement(
					"div",
					null,
					waivers.map((waiver, index) =>
						waiver?.id === undefined
							? null
							: createElement(
									"div",
									{
										key: String(waiver.id ?? index),
										style: {
											display: "flex",
											alignItems: "center",
											gap: TOKENS.space[8],
											flexWrap: "wrap",
											margin: `${TOKENS.space[4]}px 0`,
										},
									},
									createElement(
										"span",
										{ style: { fontSize: TOKENS.type.meta } },
										waiverItemNameOf(waiver.item),
										Number.isSafeInteger(waiver?.scope?.chapter)
											? ` · ${copyText("opinion.fact.target", { chapter: waiver.scope.chapter })}`
											: "",
									),
									createElement(NowButton, {
										"data-wb": "link",
										label: copyText("gate.action.waiveRevoke"),
										kind: "link",
										disabled: busy,
										onClick: () => {
											if (typeof postAction !== "function") return;
											void postAction({
												action: "waive-revoke",
												id: waiver.id,
											});
										},
										attrs: { "data-now-waive-revoke": String(waiver.id) },
									}),
								),
					),
				)
			: null,
	);
}
