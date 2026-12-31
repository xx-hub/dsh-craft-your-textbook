/**
 * 读材料报告卡与「学完能做到的那几条」卡。
 * 报告只把重点摘要摆在卡上，全文走右栏预览；目标 3–5 条可改可删可加。
 */
import { createElement, useEffect, useState } from "react";
import { copyText } from "../copy.js";
import { productFamilyPath } from "../domain-rules.js";
import { readGoalDoc } from "../goal-doc-format.js";
import { EXPLORE_CONFIRM_EXITS } from "../explore-confirm-contract.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import { useProductText } from "./product-text.js";
import {
	NowButton,
	NowButtonRow,
	NowCard,
	NowFact,
} from "./now-parts.js";

export function NowReportCard(props) {
	const { bag = {}, postAction, busy = false } = props;
	const post = bag.postAction ?? postAction;
	// 读者情况问卷有回卷时，这一版的放行出口是「按回卷成文」（`questionnaire`）；
	// 没有回卷才是「没人动过」（`untouched`）。与旧确认卡同一条判据（盘上回卷件或本会话刚收下）。
	const questionnaireReturned =
		bag.readerQuestionnaireSaved === true
		|| (typeof bag.readerQuestionnaireReturn === "string"
			&& bag.readerQuestionnaireReturn.trim() !== "");
	const advanceExit = questionnaireReturned
		? EXPLORE_CONFIRM_EXITS.questionnaire
		: EXPLORE_CONFIRM_EXITS.untouched;
	const confirm =
		typeof bag.confirmExplore === "function"
			? bag.confirmExplore
			: (approved, feedback = {}) =>
					post?.({
						action: "explore-confirm",
						approved: approved === true,
						reasons: Array.isArray(feedback.reasons) ? feedback.reasons : [],
						note: typeof feedback.note === "string" ? feedback.note : "",
						...(feedback.exit === undefined ? {} : { values: { exit: feedback.exit } }),
					});
	const open =
		typeof bag.onViewReport === "function"
			? bag.onViewReport
			: () => bag.openInSidebar?.(productFamilyPath("探查报告"));

	return createElement(
		NowCard,
		{
			card: "report",
			question: copyText("report.action.prompt"),
			facts: copyText("report.fact.summary"),
		},
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "link",
				label: copyText("report.action.open"),
				kind: "link",
				onClick: open,
				attrs: { "data-now-open-report": "1" },
			}),
		),
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("report.action.accept"),
				kind: "primary",
				onClick: () => confirm(true, { exit: advanceExit }),
				disabled: busy,
				attrs: { "data-explore-confirm": "1" },
			}),
			createElement(NowButton, {
				"data-wb": "btn-secondary",
				label: copyText("report.action.redo"),
				kind: "secondary",
				onClick: () => confirm(false, {}),
				disabled: busy,
			}),
		),
		questionnaireReturned
			? createElement(NowFact, null, copyText("report.fact.questionnaireReturn"))
			: null,
		createElement(NowFact, null, copyText("report.pending.redo")),
	);
}

export function NowGoalsCard(props) {
	const { meta, bag = {}, postAction, busy = false } = props;
	const post = bag.postAction ?? postAction;
	const version =
		Number.isFinite(Number(meta?.goalDocVersion)) && Number(meta.goalDocVersion) > 0
			? Number(meta.goalDocVersion)
			: 1;
	const goalDoc = useProductText({
		identity: { kind: "goal", version },
		workFiles: bag.workFiles,
		read: bag.readArtifact,
	});
	const [items, setItems] = useState([]);
	useEffect(() => {
		if (goalDoc.status === "ready") setItems(readGoalDoc(goalDoc.text ?? ""));
		else if (goalDoc.status === "failed") setItems([]);
	}, [goalDoc.status, goalDoc.text]);

	const setAt = (index, value) =>
		setItems((prev) => prev.map((item, i) => (i === index ? value : item)));
	const removeAt = (index) => setItems((prev) => prev.filter((_, i) => i !== index));
	const addOne = () => setItems((prev) => [...prev, ""]);
	const cleaned = items.map((item) => String(item ?? "").trim()).filter((item) => item !== "");
	const confirm =
		typeof bag.confirmGoals === "function"
			? bag.confirmGoals
			: (approved, goals, note) =>
					post?.({
						action: "explore-confirm",
						stage: "goal",
						approved: approved === true,
						goals: Array.isArray(goals) ? goals : [],
						note: note ?? "",
					});

	return createElement(
		NowCard,
		{
			card: "goals",
			question: copyText("goals.action.prompt"),
			facts: copyText("goals.fact.intro"),
		},
		goalDoc.status === "loading"
			? createElement(NowFact, null, copyText("goals.pending.loading"))
			: goalDoc.status === "failed"
				? createElement(NowFact, null, copyText("goals.empty.title"))
				: createElement(
						"div",
						{ "data-now-goals": "1" },
						items.map((item, index) =>
							createElement(
								"div",
								{
									key: `goal-${index}`,
									style: {
										display: "flex",
										alignItems: "center",
										gap: TOKENS.space[6],
										margin: `${TOKENS.space[4]}px 0`,
									},
								},
								createElement(
									"span",
									{ style: { color: TOKENS.color.text.muted, minWidth: "18px" } },
									String(index + 1),
								),
								createElement("input", {
									"aria-invalid": undefined,
									type: "text",
									value: item,
									disabled: busy,
									style: { ...S.input, flex: "1 1 auto", margin: 0 },
									"data-goal-item": String(index + 1),
									"data-wb": "input",
									onChange: (event) => setAt(index, event.target.value),
								}),
								createElement(NowButton, {
									"data-wb": "link",
									label: copyText("goals.action.remove"),
									kind: "link",
									disabled: busy,
									onClick: () => removeAt(index),
									attrs: { "data-goal-remove": String(index + 1) },
								}),
							),
						),
						createElement(NowButton, {
							"data-wb": "link",
							label: copyText("goals.action.add"),
							kind: "link",
							disabled: busy,
							onClick: addOne,
							attrs: { "data-goal-add": "1" },
						}),
					),
		cleaned.length === 0
			? createElement(NowFact, null, copyText("goals.error.needGoal"))
			: null,
		createElement(NowFact, null, copyText("goals.pending.goal")),
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("goals.action.accept"),
				kind: "primary",
				disabled: busy || cleaned.length === 0,
				onClick: () => confirm(true, cleaned, ""),
				attrs: { "data-goal-accept": "1" },
			}),
		),
	);
}
