/**
 * 样章三停：
 * 第 1 停「这一稿行吗」、第 2 停「各章字数定这些吗」、第 3 停「就照这一章的风格写全书吗」。
 * 长内容（样章、章节安排）走右栏预览；卡上只留决策要知道的事实与键。
 */
import { createElement, useEffect, useState } from "react";
import { copyText } from "../copy.js";
import { goldChapterNo, productFamilyPathFor } from "../domain-rules.js";
import { resolveProductRel } from "./product-text.js";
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

export function NowGoldCard(props) {
	const { meta, bag = {}, actions = {}, postAction, busy = false, stop } = props;
	const post = bag.postAction ?? postAction;
	const open =
		typeof bag.openInSidebar === "function"
			? bag.openInSidebar
			: actions.openInSidebar;
	const goldNo = goldChapterNo(meta);
	const goldRel = (() => {
		try {
			return resolveProductRel(
				{ kind: "chapter", n: goldNo },
				{ contract: bag.shapeReport?.contract, workFiles: bag.workFiles },
			);
		} catch {
			return null;
		}
	})();
	const outlineRel = productFamilyPathFor("章节安排", {
		contract: bag.shapeReport?.contract,
		bookName: meta?.name ?? null,
	});

	if (stop === "draft") {
		return createElement(NowGoldDraft, {
			meta,
			bag,
			post,
			open,
			goldRel,
			busy,
		});
	}
	if (stop === "measure") {
		return createElement(NowGoldMeasure, {
			meta,
			bag,
			post,
			busy,
		});
	}
	return createElement(
		NowCard,
		{
			card: "gold",
			question: copyText("gold.action.promptSeal"),
			facts: copyText("gold.fact.sealEffect"),
		},
		createElement(
			NowFact,
			null,
			copyText("gold.fact.version", {
				version: bag.goldDraftVersion ?? 1,
			}),
		),
		createElement(
			NowButtonRow,
			null,
			goldRel !== null && open !== undefined && open !== null
				? createElement(NowButton, {
						"data-wb": "link",
						label: copyText("gold.action.open"),
						kind: "link",
						onClick: () => open(goldRel),
					})
				: null,
			open !== undefined && open !== null
				? createElement(NowButton, {
						"data-wb": "link",
						label: copyText("gold.action.openOutline"),
						kind: "link",
						onClick: () => open(outlineRel),
					})
				: null,
		),
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("gold.action.seal"),
				kind: "primary",
				disabled: busy,
				onClick: () =>
					void post?.({
						action: "gold-approve",
						approved: true,
						targetWords: null,
					}),
				attrs: { "data-gold-seal": "1" },
			}),
		),
	);
}

function NowGoldDraft(props) {
	const { meta, bag, post, open, goldRel, busy } = props;
	const [panel, setPanel] = useState(false);
	const [wish, setWish] = useState("");
	const [needWish, setNeedWish] = useState(false);
	const [submitted, setSubmitted] = useState(false);

	const submitOpinion = () => {
		const text = wish.trim();
		if (text === "") {
			setNeedWish(true);
			return;
		}
		setNeedWish(false);
		void Promise.resolve(
			post?.({ action: "gold-opinion", kind: "change", wish: text }),
		).then((json) => {
			if (json === null || json === undefined) return;
			setSubmitted(true);
			setWish("");
		});
	};

	return createElement(
		NowCard,
		{
			card: "gold",
			question: copyText("gold.action.promptDraft"),
			facts: copyText("gold.fact.draftEffect"),
		},
		createElement(
			NowFact,
			null,
			copyText("gold.fact.version", {
				version: bag.goldDraftVersion ?? 1,
			}),
		),
		open !== undefined && open !== null && goldRel !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("gold.action.open"),
						kind: "link",
						onClick: () => open(goldRel),
						attrs: { "data-now-open-gold": "1" },
					}),
				)
			: null,
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("gold.action.draftOk"),
				kind: "primary",
				disabled: busy,
				onClick: () =>
					void post?.({ action: "gold-draft-approve", approved: true }),
				attrs: { "data-gold-approve": "1" },
			}),
			createElement(NowButton, {
				"data-wb": "btn-secondary",
				label: copyText("gold.action.writeOpinion"),
				kind: "secondary",
				disabled: busy,
				onClick: () => setPanel((now) => !now),
				attrs: { "data-now-write-opinion": "1", "aria-expanded": panel },
			}),
		),
		panel
			? createElement(
					NowPanel,
					{ attrs: { "data-now-opinion-panel": "1" } },
					createElement(NowHeading, null, copyText("gold.action.writeOpinion")),
					createElement("textarea", {
						"aria-invalid": undefined,
						style: S.textarea,
						value: wish,
						"data-now-gold-opinion": "1",
						"data-wb": "input",
						onChange: (event) => {
							setWish(event.target.value);
							if (event.target.value.trim() !== "") setNeedWish(false);
						},
					}),
					needWish
						? createElement(
								NowErrorText,
								null,
								copyText("opinion.error.emptyText"),
							)
						: null,
					createElement(
						NowButtonRow,
						null,
						createElement(NowButton, {
							"data-wb": "btn-secondary",
							label: copyText("opinion.action.submit"),
							kind: "secondary",
							disabled: busy,
							onClick: submitOpinion,
							attrs: { "data-now-submit-opinion": "1" },
						}),
					),
				)
			: null,
		submitted
			? createElement(NowFact, null, copyText("opinion.pending.submitted"))
			: null,
	);
}

function NowGoldMeasure(props) {
	const { meta, bag, post, busy } = props;
	const chapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : [];
	const goldNo = goldChapterNo(meta);
	const single = chapters.length === 1;
	const canEdit = meta?.canEditTargetWords === true;
	const editableRows = chapters
		.map((chapter, index) => ({ chapter, n: index + 1 }))
		.filter(({ n }) => n !== goldNo || single);
	const [targets, setTargets] = useState(() =>
		Object.fromEntries(
			chapters.map((chapter, index) => [
				index + 1,
				Number.isFinite(chapter?.targetWords) ? String(chapter.targetWords) : "",
			]),
		),
	);
	const signature = chapters
		.map((chapter, index) => `${index + 1}:${chapter?.targetWords ?? ""}`)
		.join("|");
	useEffect(() => {
		setTargets(
			Object.fromEntries(
				chapters.map((chapter, index) => [
					index + 1,
					Number.isFinite(chapter?.targetWords) ? String(chapter.targetWords) : "",
				]),
			),
		);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [signature]);

	const rowsOk = editableRows.every(({ n }) => {
		const raw = String(targets[n] ?? "").trim();
		if (raw === "") return true;
		const words = Number(raw);
		return Number.isFinite(words) && words >= 500 && words <= 50000;
	});
	const targetsToWrite = editableRows.flatMap(({ n }) => {
		const raw = String(targets[n] ?? "").trim();
		if (raw === "") return [];
		const words = Number(raw);
		return Number.isFinite(words) && words >= 500 && words <= 50000
			? [{ n, targetWords: Math.round(words) }]
			: [];
	});
	const disabled = busy || !canEdit || !rowsOk || targetsToWrite.length === 0;
	const reasonKey = !canEdit
		? "gold.error.targetsLocked"
		: !rowsOk
			? "gold.error.badWords"
			: null;

	return createElement(
		NowCard,
		{
			card: "gold",
			question: copyText("gold.action.promptMeasure"),
			facts: copyText("gold.fact.measureEffect"),
		},
		createElement(NowHeading, null, copyText("gold.fact.wordsList")),
		chapters.length === 0
			? createElement(NowFact, null, copyText("gold.empty.words"))
			: createElement(
					"div",
					null,
					...chapters.map((chapter, index) => {
						const n = index + 1;
						const editable = editableRows.some((row) => row.n === n);
						return createElement(
							"div",
							{
								key: `target-${n}`,
								style: {
									display: "flex",
									alignItems: "center",
									gap: TOKENS.space[8],
									margin: `${TOKENS.space[4]}px 0`,
								},
							},
							createElement(
								"span",
								{ style: { flex: "1 1 auto" } },
								copyText("opinion.fact.target", { chapter: n }),
								typeof chapter?.title === "string" && chapter.title !== ""
									? ` ${chapter.title}`
									: "",
							),
							editable
								? createElement("input", {
										"aria-invalid": undefined,
										type: "number",
										min: 500,
										max: 50000,
										value: targets[n] ?? "",
										disabled: busy || !canEdit,
										style: { ...S.input, width: "120px", margin: 0 },
										"data-gold-target": String(n),
										"data-wb": "input",
										onChange: (event) =>
											setTargets((prev) => ({
												...prev,
												[n]: event.target.value,
											})),
									})
								: createElement(
										"span",
										{ style: { fontSize: TOKENS.type.meta } },
										String(chapter?.targetWords ?? ""),
									),
						);
					}),
				),
		!single
			? createElement(NowFact, null, copyText("gold.fact.goldFixed"))
			: null,
		reasonKey === null
			? null
			: createElement(NowFact, null, copyText(reasonKey)),
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("gold.action.saveTargets"),
				kind: "primary",
				disabled,
				onClick: () =>
					void post?.({
						action: "gold-target-words-set",
						targets: targetsToWrite,
					}),
				attrs: { "data-gold-targets-save": "1" },
			}),
		),
	);
}
