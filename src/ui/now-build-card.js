/**
 * 建书卡：书名 ＋ 一句「这本书学完，要能做到什么？」，
 * 主键「建这本书」，「看演示书」「让 AI 帮我起」收在「其他选择」里。
 *
 * 无书时 `NowPane` 的 `meta == null` 分支渲染本件；03 的新壳接好无书入口后使用。
 * 动作只用既有契约动作：`book-create`／`demo-run`／`wizard-suggest`。
 */
import { createElement, useEffect, useState } from "react";
import { copyText } from "../copy.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import {
	NowButton,
	NowButtonRow,
	NowCard,
	NowErrorText,
	NowFact,
	NowPanel,
} from "./now-parts.js";

export function NowBuildCard(props) {
	const { actions = {}, create = null, postAction, busy: busyProp = false } = props;
	const busy = create?.busy === true || busyProp;
	const onCreate = create?.onCreate ?? actions.onCreate;
	const onCreateDemo = create?.onCreateDemo ?? actions.onCreateDemo;
	const onSuggest = create?.onSuggest ?? actions.onSuggest;
	const [name, setName] = useState("");
	const [goal, setGoal] = useState("");
	const [errorKey, setErrorKey] = useState(null);
	const [otherOpen, setOtherOpen] = useState(false);
	const [suggestions, setSuggestions] = useState([]);
	const [localSuggesting, setLocalSuggesting] = useState(false);
	const suggesting = create?.suggestLoading === true || localSuggesting;

	useEffect(() => {
		if (create !== null && Array.isArray(create.suggestions)) {
			setSuggestions(create.suggestions);
		}
	}, [create?.suggestions]);

	const createBook = (form) => {
		if (typeof onCreate === "function") {
			return onCreate(form);
		}
		if (typeof postAction !== "function") return Promise.resolve(null);
		return Promise.resolve(postAction({ action: "book-create", ...form })).then((json) => {
			if (json?.project !== undefined) actions.onSelectProject?.(json.project);
			return json;
		});
	};

	const createDemo = () => {
		if (typeof onCreateDemo === "function") return onCreateDemo();
		if (typeof postAction !== "function") return Promise.resolve(null);
		return Promise.resolve(postAction({ action: "demo-run" })).then((json) => {
			if (json?.project !== undefined) actions.onSelectProject?.(json.project);
			return json;
		});
	};

	const applySuggestions = (result) => {
		const list = Array.isArray(result)
			? result
			: Array.isArray(result?.suggestions)
				? result.suggestions
				: null;
		if (list !== null) setSuggestions(list);
	};

	const askAI = () => {
		if (suggesting) return;
		setLocalSuggesting(true);
		const request =
			typeof onSuggest === "function"
				? Promise.resolve(onSuggest(""))
				: typeof postAction === "function"
					? Promise.resolve(postAction({ action: "wizard-suggest" }))
					: Promise.resolve([]);
		void request
			.then(applySuggestions)
			.catch(() => {})
			.finally(() => setLocalSuggesting(false));
	};

	const submit = () => {
		if (name.trim() === "") {
			setErrorKey("create.error.noTitle");
			return;
		}
		if (goal.trim() === "") {
			setErrorKey("create.error.noGoal");
			return;
		}
		setErrorKey(null);
		void createBook({ name: name.trim(), goal: goal.trim() });
	};

	const pick = (suggestion) => {
		setErrorKey(null);
		setName(typeof suggestion?.name === "string" ? suggestion.name : "");
		setGoal(typeof suggestion?.goal === "string" ? suggestion.goal : "");
	};

	return createElement(
		NowCard,
		{
			card: "build",
			question: copyText("create.empty.title"),
			facts: copyText("create.empty.hint"),
		},
		createElement("label", { style: S.label }, copyText("common.fact.bookName")),
		createElement("input", {
			"aria-invalid": undefined,
			style: S.input,
			value: name,
			"data-now-field": "book-name",
			"data-wb": "input",
			onChange: (event) => {
				setName(event.target.value);
				setErrorKey(null);
			},
		}),
		createElement("label", { style: S.label }, copyText("create.fact.goal")),
		createElement("textarea", {
			"aria-invalid": undefined,
			style: S.textarea,
			value: goal,
			"data-now-field": "book-goal",
			"data-wb": "input",
			onChange: (event) => {
				setGoal(event.target.value);
				setErrorKey(null);
			},
		}),
		errorKey === null
			? null
			: createElement(NowErrorText, null, copyText(errorKey)),
		createElement(
			NowButtonRow,
			null,
			createElement(NowButton, {
				"data-wb": "btn-primary",
				label: copyText("create.action.submit"),
				kind: "primary",
				onClick: submit,
				disabled: busy,
			}),
			createElement(NowButton, {
				"data-wb": "link",
				label: copyText("common.action.other"),
				kind: "link",
				onClick: () => setOtherOpen((open) => !open),
				attrs: { "data-now-other": "1", "aria-expanded": otherOpen },
			}),
		),
		otherOpen
			? createElement(
					NowPanel,
					null,
					createElement(
						NowButtonRow,
						null,
						createElement(NowButton, {
							"data-wb": "btn-secondary",
							label: copyText("create.action.demo"),
							onClick: () => void createDemo(),
							disabled: busy,
						}),
						createElement(NowButton, {
							"data-wb": "btn-secondary",
							label: copyText("create.action.askAI"),
							onClick: askAI,
							disabled: suggesting || busy,
							attrs: { "data-now-ask-ai": "1" },
						}),
					),
					suggesting
						? createElement(
								NowFact,
								null,
								copyText("create.pending.suggesting"),
							)
						: null,
					suggestions.length > 0
						? createElement(
								"div",
								null,
								createElement(
									NowFact,
									null,
									copyText("create.empty.aiHint"),
								),
								createElement(
									NowButtonRow,
									null,
									suggestions.map((suggestion, index) =>
										createElement(
											NowButton,
											{
												"data-wb": "btn-secondary",
												key: index,
												label: createElement(
													"span",
													{ style: { textAlign: "left" } },
													createElement(
														"span",
														{ style: { display: "block" } },
														String(suggestion?.name ?? ""),
													),
													createElement(
														"span",
														{ style: { display: "block", fontSize: TOKENS.type.meta } },
														String(suggestion?.goal ?? ""),
													),
												),
												kind: "secondary",
												onClick: () => pick(suggestion),
											},
										),
									),
									createElement(NowButton, {
										"data-wb": "link",
										label: copyText("create.action.retrySuggest"),
										kind: "link",
										onClick: askAI,
										disabled: suggesting,
									}),
								),
							)
						: null,
				)
			: null,
	);
}
