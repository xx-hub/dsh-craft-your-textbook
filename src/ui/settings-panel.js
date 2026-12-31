/**
 * 设置面板：把旧壳挂在「现在」上的 MinerU Token 设置
 * 移出「现在」，由状态条的「去设置」恢复键打开（宿主没有工作台设置 API）。
 *
 * 面板挂在壳的常驻告知位（状态条下方、三入口上方），**不是「现在」的卡片**。
 * 只复用既有 MineruTokenCard 与错误提示句；标题与关闭键走 02 文案目录。
 */
import { createElement } from "react";
import { copyText } from "../copy.js";
import { MineruTokenCard } from "./event-cards.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";

/**
 * @param {{
 *   hintText?: string,
 *   mineruSet?: boolean|null,
 *   mineruToken?: string,
 *   mineruSource?: string|null,
 *   mineruMasked?: string|null,
 *   busy?: boolean,
 *   onTokenChange?: Function,
 *   onSave?: Function,
 *   resetOpen?: boolean,
 *   onToggleReset?: Function,
 *   onClose?: Function,
 * }} props
 */
export function SettingsPanel(props) {
	const {
		hintText = "",
		mineruSet = null,
		mineruToken = "",
		mineruSource = null,
		mineruMasked = null,
		busy = false,
		onTokenChange,
		onSave,
		resetOpen = false,
		onToggleReset,
		onClose,
	} = props;
	return createElement(
		"section",
		{
			"data-shell-settings": "1",
			role: "region",
			"aria-label": copyText("settings.fact.title"),
			style: {
				...S.card,
				margin: `${TOKENS.space[8]}px 0`,
				padding: TOKENS.space[12],
			},
		},
		createElement(
			"div",
			{
				style: {
					display: "flex",
					alignItems: "center",
					justifyContent: "space-between",
					gap: TOKENS.space[8],
					flexWrap: "wrap",
				},
			},
			createElement("strong", null, copyText("settings.fact.title")),
			createElement(
				"button",
				{
					type: "button",
					style: S.smallLink,
					onClick: onClose,
					"data-wb": "link",
					"data-shell-settings-close": "1",
				},
				copyText("settings.action.close"),
			),
		),
		hintText === ""
			? null
			: createElement(
					"p",
					{ style: S.hint, "data-shell-settings-hint": "1" },
					hintText,
				),
		createElement(MineruTokenCard, {
			mineruSet,
			mineruToken,
			mineruSource,
			mineruMasked,
			busy,
			onTokenChange,
			onSave,
			resetOpen,
			onToggleReset,
			collapsed: false,
		}),
	);
}
