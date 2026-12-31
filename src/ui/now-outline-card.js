/**
 * 章节安排卡：章节清单与样章选择、同意开始写样章、改一改（驳回重排）、
 * 「其他选择」里的这一项不查／还是查这一项。
 */
import { createElement, useEffect, useState } from "react";
import { copyText } from "../copy.js";
import { productFamilyPathFor } from "../domain-rules.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import {
	NowButton,
	NowButtonRow,
	NowCard,
	NowErrorText,
	NowFact,
	NowHeading,
	NowPanel,
} from "./now-parts.js";
import { NowWaiveChoices } from "./now-waive-choices.js";

export function NowOutlineCard(props) {
	const { meta, bag = {}, actions = {}, postAction, busy = false } = props;
	const chapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : [];
	const initial = Number.isSafeInteger(meta?.goldChapter) ? Number(meta.goldChapter) : 1;
	const initialPick = initial >= 1 && initial <= chapters.length ? initial : 1;
	const [pick, setPick] = useState(initialPick);
	const [panel, setPanel] = useState(null);
	const [note, setNote] = useState("");
	const [needNote, setNeedNote] = useState(false);
	const post = bag.postAction ?? postAction;
	const confirm =
		typeof bag.confirmOutline === "function"
			? bag.confirmOutline
			: (approved, rejectNote, goldChapter) =>
					post?.({
						action: "outline-confirm",
						approved: approved === true,
						note: typeof rejectNote === "string" ? rejectNote : "",
						...(goldChapter !== undefined && goldChapter !== null
							? { goldChapter: Number(goldChapter) }
							: {}),
					});
	const open =
		typeof bag.openInSidebar === "function"
			? bag.openInSidebar
			: actions.openInSidebar;
	const outlineRel = productFamilyPathFor("章节安排", {
		contract: bag.shapeReport?.contract,
		bookName: meta?.name ?? null,
	});

	useEffect(() => {
		if (chapters.length === 0) {
			setPick(1);
			return;
		}
		setPick((now) => (now >= 1 && now <= chapters.length ? now : initialPick));
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [chapters.length, initialPick]);

	const safePick = pick >= 1 && pick <= chapters.length ? pick : 1;
	const facts =
		chapters.length === 0
			? ""
			: copyText("outline.fact.summary", { n: chapters.length, gold: safePick });

	const submitReject = () => {
		if (note.trim() === "") {
			setNeedNote(true);
			return;
		}
		setNeedNote(false);
		confirm(false, note.trim());
	};

	return createElement(
		NowCard,
		{
			card: "outline",
			question: copyText("gate.action.promptOutline"),
			facts,
		},
		chapters.length > 0
			? createElement(
					"div",
					{ "data-now-outline": "1" },
					createElement(NowHeading, null, copyText("outline.fact.goldLabel")),
					chapters.map((chapter, index) => {
						const n = index + 1;
						return createElement(
							"label",
							{
								key: `outline-${n}`,
								style: {
									...S.checkItem,
									display: "flex",
									gap: TOKENS.space[6],
									alignItems: "flex-start",
								},
							},
							createElement("input", {
								"aria-invalid": undefined,
								type: "radio",
								name: "outline-gold",
								checked: safePick === n,
								onChange: () => setPick(n),
								"data-wb": "check",
							}),
							createElement(
								"span",
								null,
								createElement(
									"span",
									{ style: { fontWeight: TOKENS.weight.semibold } },
									copyText("opinion.fact.target", { chapter: n }),
								),
								typeof chapter?.title === "string" && chapter.title !== ""
									? ` ${chapter.title}`
									: "",
								typeof chapter?.outline === "string" && chapter.outline !== ""
									? createElement(
											"span",
											{
												style: {
													display: "block",
													fontSize: TOKENS.type.meta,
													opacity: TOKENS.opacity.strong,
												},
											},
											chapter.outline,
										)
									: null,
							),
						);
					}),
				)
			: createElement(NowFact, null, copyText("chapters.empty.title")),
		open !== undefined && open !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("outline.action.open"),
						kind: "link",
						onClick: () => open(outlineRel),
						attrs: { "data-now-open-outline": "1" },
					}),
				)
			: null,
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("outline.action.accept"),
				kind: "primary",
				disabled: busy || chapters.length === 0,
				onClick: () => confirm(true, "", safePick),
				attrs: { "data-outline-confirm": "1" },
			}),
			createElement(NowButton, {
				"data-wb": "btn-secondary",
				label: copyText("common.action.revise"),
				kind: "secondary",
				disabled: busy,
				onClick: () =>
					setPanel((now) => (now === "revise" ? null : "revise")),
				attrs: { "data-now-revise": "1", "aria-expanded": panel === "revise" },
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
		panel === "revise"
			? createElement(
					NowPanel,
					{ attrs: { "data-now-revise-panel": "1" } },
					createElement(NowHeading, null, copyText("outline.action.reject")),
					createElement("textarea", {
						"aria-invalid": undefined,
						style: S.textarea,
						value: note,
						"data-now-reject-note": "1",
						"data-wb": "input",
						onChange: (event) => {
							setNote(event.target.value);
							if (event.target.value.trim() !== "") setNeedNote(false);
						},
					}),
					needNote
						? createElement(NowErrorText, null, copyText("outline.error.needNote"))
						: null,
					createElement(
						NowButtonRow,
						null,
						createElement(NowButton, {
							"data-wb": "btn-secondary",
							label: copyText("gate.action.submitReject"),
							kind: "secondary",
							disabled: busy,
							onClick: submitReject,
							attrs: { "data-now-submit-reject": "1" },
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
