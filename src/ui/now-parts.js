/**
 * 「现在」停靠卡／状态卡共用的中性小件：卡壳、键、面板、事实行。
 * 用户可见句子一律由调用方从 `src/copy.js` 取来传入，本文件不写文案。
 */
import { createElement } from "react";
import { TOKENS } from "./tokens.js";
import { S } from "./styles.js";
import { CardHead, CARD_HEAD_QUESTION_STYLE } from "./card-head.js";

/** 一张停靠卡／状态卡的壳：卡头问句＋事实句，再把卡身交给 children。 */
export function NowCard(props) {
	const { card, question = null, facts = "", tone = null, children } = props;
	return createElement(
		"div",
		{
			style: {
				...S.focus,
				...(tone === "error" ? { borderColor: "var(--wb-color-error)" } : {}),
			},
			"data-now-card": card,
		},
		question === null
			? null
			: createElement(CardHead, {
					question: createElement(
						"strong",
						{ style: CARD_HEAD_QUESTION_STYLE },
						question,
					),
					facts,
				}),
		children,
	);
}

/**
 * 卡上的键。kind：primary／secondary／danger／link。
 * 每张停靠卡只摆一颗 primary（由调用方自己守），其余走 secondary 或 link。
 */
export function NowButton(props) {
	const {
		label,
		onClick,
		kind = "secondary",
		title,
		attrs = {},
	} = props;
	const style =
		kind === "primary"
			? S.bigBtn(true)
			: kind === "danger"
				? S.ghostBtn(true)
				: kind === "link"
					? S.smallLink
					: S.ghostBtn(false);
	const buttonProps = {
		type: "button",
		style,
		onClick,
		...(title === undefined ? {} : { title }),
		...attrs,
	};
	if (kind === "primary") {
		return createElement(
			"button",
			{
				...buttonProps,
				disabled: props.disabled,
				"data-wb": "btn-primary",
			},
			label,
		);
	}
	if (kind === "link") {
		return createElement(
			"button",
			{
				...buttonProps,
				disabled: props.disabled,
				"data-wb": "link",
			},
			label,
		);
	}
	return createElement(
		"button",
		{
			...buttonProps,
			disabled: props.disabled,
			"data-wb": "btn-secondary",
		},
		label,
	);
}

/** 键排：主键／次键并排、可换行。 */
export function NowButtonRow(props) {
	return createElement(
		"div",
		{
			style: {
				display: "flex",
				gap: TOKENS.space[8],
				flexWrap: "wrap",
				alignItems: "center",
				marginTop: TOKENS.space[10],
			},
		},
		props.children,
	);
}

/** 点开才见的次级区（改一改、其他选择、写意见、确认层、留言）。 */
export function NowPanel(props) {
	return createElement(
		"div",
		{
			style: {
				marginTop: TOKENS.space[10],
				paddingTop: TOKENS.space[8],
				borderTop: "1px dashed var(--wb-color-border-hairline)",
			},
			...props.attrs,
		},
		props.children,
	);
}

/** 事实行（读数据说出的裸读数）。 */
export function NowFact(props) {
	return createElement(
		"p",
		{
			style: {
				margin: `${TOKENS.space[4]}px 0`,
				fontSize: TOKENS.type.meta,
				opacity: TOKENS.opacity.strong,
			},
			...props.attrs,
		},
		props.children,
	);
}

/** 卡内小标题（正文级）。 */
export function NowHeading(props) {
	return createElement(
		"p",
		{
			style: {
				margin: `${TOKENS.space[6]}px 0`,
				fontSize: TOKENS.type.body,
				fontWeight: TOKENS.weight.semibold,
			},
		},
		props.children,
	);
}

/** 校验红字。 */
export function NowErrorText(props) {
	return createElement("p", { style: S.error }, props.children);
}

/** 确认层：后果句＋确认键＋退路键。 */
export function NowConfirm(props) {
	const { consequence, confirmLabel, onConfirm, retreatLabel, onRetreat, busy = false, confirmKind = "primary" } = props;
	const confirmStyle = confirmKind === "primary" ? S.bigBtn(true) : S.ghostBtn(true);
	const confirmButton =
		confirmKind === "primary"
			? createElement(
					"button",
					{
						type: "button",
						style: confirmStyle,
						onClick: onConfirm,
						disabled: busy,
						"data-wb": "btn-primary",
					},
					confirmLabel,
				)
			: createElement(
					"button",
					{
						type: "button",
						style: confirmStyle,
						onClick: onConfirm,
						disabled: busy,
						"data-wb": "btn-secondary",
					},
					confirmLabel,
				);
	return createElement(
		NowPanel,
		null,
		createElement(
			"p",
			{ style: { margin: `0 0 ${TOKENS.space[8]}px` } },
			consequence,
		),
		createElement(
			NowButtonRow,
			null,
			confirmButton,
			createElement(
				"button",
				{
					type: "button",
					style: S.smallLink,
					onClick: onRetreat,
					"data-wb": "link",
				},
				retreatLabel,
			),
		),
	);
}
