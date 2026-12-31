/**
 * 三次方案拍板卡：
 * - 卡头问句、方案标题与摘要、关键事实（第 1 次给谁用 / 第 2 次体裁）、打开完整方案；
 * - 主键「同意，往下走」，次键「改一改」（驳回、改给谁用 / 换体裁）；
 * - 「其他选择」放「跳过这一关（未验）」与「回到上一次拍板时存的那一版」，都二次确认。
 */
import { createElement, useEffect, useState } from "react";
import { copyText } from "../copy.js";
import { PROPOSAL_DIR_REL, gateProposalFileName } from "../domain-rules.js";
import { afkRouteOf, afkSelectionOf, afkUnsupportedSupportNote } from "./afk-surface.js";
import { BODY_KIND_MARKDOWN, bodyOf } from "./md-render.js";
import { TOKENS } from "./tokens.js";
import { S } from "./styles.js";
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

const ROUTE_IDS = Object.freeze(["human", "blueprint"]);

function routeLabelOf(id) {
	return copyText(
		id === "blueprint" ? "gate.fact.routeBlueprint" : "gate.fact.routeHuman",
	);
}

export function NowGateCard(props) {
	const { meta, gate, bag = {}, actions = {}, postAction, busy = false } = props;
	const post = bag.postAction ?? postAction;
	const gateNo = String(gate?.gate ?? "");
	const isFirst = gateNo === "1";
	const isSecond = gateNo === "2";
	const formOptions = Array.isArray(meta?.formsCatalog) ? meta.formsCatalog : [];
	const bookRoute = afkRouteOf(meta);
	const bookSelection = afkSelectionOf(meta);
	const proposedRoute = ROUTE_IDS.includes(gate?.values?.route) ? gate.values.route : null;
	const routeBaseline = proposedRoute ?? bookRoute;
	const proposedForm =
		typeof gate?.values?.form === "string" && gate.values.form !== ""
			? gate.values.form
			: null;
	const [route, setRoute] = useState(routeBaseline);
	const [formChoice, setFormChoice] = useState(proposedForm ?? "");
	const [panel, setPanel] = useState(null);
	const [confirm, setConfirm] = useState(null);
	const [note, setNote] = useState("");
	const [needNote, setNeedNote] = useState(false);

	const resetKey = `${gateNo}|${gate?.version ?? ""}|${proposedRoute ?? ""}|${proposedForm ?? ""}|${meta?.route ?? ""}`;
	useEffect(() => {
		setRoute(routeBaseline);
		setFormChoice(proposedForm ?? "");
		setPanel(null);
		setConfirm(null);
		setNote("");
		setNeedNote(false);
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [resetKey]);

	const pendingForm = formChoice === "" ? null : formChoice;
	const routeChanged = isFirst && route !== routeBaseline;
	const formChanged = isSecond && pendingForm !== proposedForm;
	const formDisplay = (slug) => {
		if (slug === null || slug === undefined || slug === "") {
			return copyText("gate.fact.noForm");
		}
		const matched = formOptions.find((one) => one?.id === slug);
		return typeof matched?.label === "string" && matched.label !== ""
			? matched.label
			: copyText("gate.fact.formUnknown");
	};

	const decide =
		typeof bag.onDecide === "function"
			? bag.onDecide
			: (decision) =>
					post?.({
						action: "gate-decide",
						gate: gate.gate,
						version: gate.version,
						approved: decision.approved === true,
						mode: decision.mode ?? null,
						reasons: Array.isArray(decision.reasons) ? decision.reasons : [],
						note: typeof decision.note === "string" ? decision.note : "",
						...(decision.route === "human" || decision.route === "blueprint"
							? { route: decision.route }
							: {}),
						...(decision.form === null || typeof decision.form === "string"
							? { form: decision.form }
							: {}),
					});

	const skip =
		typeof bag.onSkipStep === "function"
			? bag.onSkipStep
			: () => post?.({ action: "skip-step" });
	const rollback =
		typeof bag.onRollback === "function"
			? bag.onRollback
			: () => post?.({ action: "rollback" });
	const open =
		typeof bag.openInSidebar === "function"
			? bag.openInSidebar
			: actions.openInSidebar;

	const submitReject = () => {
		if (note.trim() === "") {
			setNeedNote(true);
			return;
		}
		setNeedNote(false);
		// 驳回重出也保留「改一改」里已改的用途／体裁；未改的不带，保持原行为。
		decide({
			approved: false,
			mode: "wrong",
			reasons: [],
			note: note.trim(),
			...(isFirst && routeChanged ? { route } : {}),
			...(isSecond && formChanged ? { form: formChoice === "" ? null : formChoice } : {}),
		});
	};

	const accept = () => decide({
		approved: true,
		...(isFirst ? { route } : {}),
		...(isSecond ? { form: formChoice === "" ? null : formChoice } : {}),
	});
	const redoRoute = () => decide({ approved: false, route });
	const redoForm = () => decide({ approved: false, form: pendingForm });

	let primary = null;
	if (routeChanged) {
		primary = createElement(NowButton, {
			"data-wb": "btn-primary",
			label: copyText("gate.action.redoWithRoute"),
			kind: "primary",
			disabled: busy,
			onClick: redoRoute,
			attrs: { "data-gate-route-rebuild": "1" },
		});
	} else if (formChanged) {
		primary = createElement(NowButton, {
			"data-wb": "btn-primary",
			label: copyText("gate.action.redoWithForm"),
			kind: "primary",
			disabled: busy,
			onClick: redoForm,
			attrs: { "data-gate-form-rebuild": "1" },
		});
	} else {
		primary = createElement(NowButton, {
			"data-wb": "btn-primary",
			label: copyText("gate.action.accept"),
			kind: "primary",
			disabled: busy,
			onClick: accept,
			attrs: { "data-gate-pass": "1" },
		});
	}

	const facts =
		typeof gate?.title === "string" && gate.title !== "" ? gate.title : "";

	return createElement(
		NowCard,
		{
			card: "gate",
			question: copyText(isFirst ? "gate.action.promptGate1" : "gate.action.promptPlan"),
			facts,
		},
		isFirst
			? createElement(
					NowFact,
					null,
					copyText("gate.fact.route", { route: routeLabelOf(route) }),
				)
			: null,
		isSecond
			? createElement(
					NowFact,
					null,
					copyText("gate.fact.form", { form: formDisplay(proposedForm) }),
				)
			: null,
		createElement(
			NowFact,
			null,
			copyText("gold.fact.version", { version: gate?.version ?? 1 }),
		),
		typeof gate?.summary === "string" && gate.summary !== ""
			? createElement(
					"div",
					{ style: { margin: `${TOKENS.space[6]}px 0` } },
					...bodyOf(gate.summary, BODY_KIND_MARKDOWN),
				)
			: null,
		open !== undefined && open !== null
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("gate.action.openPlan"),
						kind: "link",
						onClick: () =>
							open(
								`${PROPOSAL_DIR_REL}/${gateProposalFileName(gate.gate, gate.version)}`,
							),
						attrs: { "data-now-open-plan": "1" },
					}),
				)
			: null,
		routeChanged || formChanged
			? createElement(NowFact, null, copyText("gate.fact.redoEffect"))
			: null,
		createElement(
			NowButtonRow,
			null,
			primary,
			createElement(NowButton, {
				"data-wb": "btn-secondary",
				label: copyText("common.action.revise"),
				kind: "secondary",
				disabled: busy,
				onClick: () => {
					setConfirm(null);
					setPanel((now) => (now === "revise" ? null : "revise"));
				},
				attrs: { "data-now-revise": "1", "aria-expanded": panel === "revise" },
			}),
			createElement(NowButton, {
				"data-wb": "link",
				label: copyText("common.action.other"),
				kind: "link",
				disabled: busy,
				onClick: () => {
					setPanel((now) => (now === "other" ? null : "other"));
				},
				attrs: { "data-now-other": "1", "aria-expanded": panel === "other" },
			}),
		),
		panel === "revise"
			? createElement(
					NowPanel,
					{ attrs: { "data-now-revise-panel": "1" } },
					isFirst
						? createElement(
								"div",
								null,
								createElement(NowHeading, null, copyText("gate.action.changeRoute")),
								...ROUTE_IDS.map((id) =>
									createElement(
										"label",
										{ key: id, style: S.checkItem },
										createElement("input", {
											"aria-invalid": undefined,
											type: "radio",
											name: "gate-route",
											checked: route === id,
											onChange: () => setRoute(id),
											"data-wb": "check",
										}),
										` ${routeLabelOf(id)}`,
									),
								),
							)
						: null,
					isSecond
						? createElement(
								"div",
								{ "data-gate-form": "1" },
								createElement(NowHeading, null, copyText("gate.action.changeForm")),
								...formOptions.flatMap((one) => {
									const unsupported =
										afkUnsupportedSupportNote(one?.supports, {
											route: bookRoute,
											selection: bookSelection,
										}) !== null;
									return [
										createElement(
											"label",
											{
												key: one?.id,
												style: {
													...S.checkItem,
													...(unsupported
														? { opacity: TOKENS.opacity.muted }
														: {}),
												},
											},
											createElement("input", {
												"aria-invalid": undefined,
												type: "radio",
												name: "gate-form",
												checked: formChoice === one?.id,
												disabled: unsupported,
												onChange: () => setFormChoice(one?.id),
												"data-wb": "check",
											}),
											` ${typeof one?.label === "string" && one.label !== "" ? one.label : copyText("gate.fact.formUnknown")}`,
										),
										unsupported
											? createElement(
													"p",
													{
														key: `${one?.id}-reason`,
														style: {
															margin: `0 0 ${TOKENS.space[4]}px ${TOKENS.space[20]}px`,
															fontSize: TOKENS.type.meta,
															opacity: TOKENS.opacity.strong,
														},
														"data-gate-form-reason": "1",
													},
													copyText("gate.error.formUnavailable"),
												)
											: null,
									];
								}),
								createElement(
									"label",
									{ style: S.checkItem },
									createElement("input", {
										"aria-invalid": undefined,
										type: "radio",
										name: "gate-form",
										checked: formChoice === "",
										onChange: () => setFormChoice(""),
										"data-wb": "check",
									}),
									` ${copyText("gate.fact.noForm")}`,
								),
							)
						: null,
					createElement(NowHeading, null, copyText("gate.action.reject")),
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
						? createElement(NowErrorText, null, copyText("gate.error.needNote"))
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
			? createElement(
					NowPanel,
					{ attrs: { "data-now-other-panel": "1" } },
					confirm === "skip"
						? createElement(NowConfirm, {
								consequence: copyText("gate.confirm.skip"),
								confirmLabel: copyText("gate.confirm.skipOk"),
								confirmKind: "secondary",
								busy,
								onConfirm: () => {
									setConfirm(null);
									skip();
								},
								retreatLabel: copyText("common.action.stay"),
								onRetreat: () => setConfirm(null),
							})
						: confirm === "rollback"
							? createElement(NowConfirm, {
									consequence: copyText("gate.confirm.rollback"),
									confirmLabel: copyText("gate.confirm.rollbackOk"),
									confirmKind: "secondary",
									busy,
									onConfirm: () => {
										setConfirm(null);
										rollback();
									},
									retreatLabel: copyText("common.action.stay"),
									onRetreat: () => setConfirm(null),
								})
							: createElement(
									NowButtonRow,
									null,
									createElement(NowButton, {
										"data-wb": "btn-secondary",
										label: copyText("gate.action.skip"),
										kind: "secondary",
										disabled: busy,
										onClick: () => setConfirm("skip"),
									}),
									createElement(NowButton, {
										"data-wb": "btn-secondary",
										label: copyText("gate.action.rollback"),
										kind: "secondary",
										disabled: busy,
										onClick: () => setConfirm("rollback"),
									}),
								),
				)
			: null,
	);
}
