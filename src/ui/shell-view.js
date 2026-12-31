/**
 * 新壳的装配：书级状态条 ＋ 三个入口（现在／全书／过程记录）＋ 主区。
 *
 * 归属：
 * - 本文件只做**骨架**：状态条常驻、入口导航、主区按入口选一个 pane。
 * - 状态条在 `shell-status-bar.js`；现在内容在 `shell-now.js`（04 换）；全书在
 *   `shell-whole-book.js`（05 换）；过程记录在 `shell-record.js`（05 换）。
 * - 旧的六阶段片、全览条、阶段页导航、步数、「之前的过程」入口不在本装配里。
 * - 文案从 `src/copy.js` 取；本文件不写第二份用户可见字面量。
 */
import { createElement } from "react";
import { copyText } from "../copy.js";
import { TOKENS } from "./tokens.js";
import { S } from "./styles.js";
import {
	DEFAULT_SHELL_ENTRY,
	SHELL_ENTRIES,
	normalizeShellEntry,
	shellEntryLabel,
} from "./shell-route.js";
import { BookStatusBar } from "./shell-status-bar.js";
import { NowPane } from "./shell-now.js";
import { WholeBookPane } from "./shell-whole-book.js";
import { RecordPane } from "./shell-record.js";

/**
 * @param {{
 *   entry?: string,
 *   onSelectEntry?: (entry: string) => void,
 *   status?: object,
 *   statusBusy?: boolean,
 *   onToggleAfk?: (next: boolean) => void,
 *   onPause?: () => void,
 *   onResume?: () => void,
 *   onRecover?: (kind: string) => void,
 *   notice?: unknown,
 *   scrollRef?: object,
 *   showChrome?: boolean,   // false＝无书／在打开／读不回来：不摆状态条与三入口，只留主区
 *   nowProps?: object,
 *   wholeProps?: object,
 *   recordProps?: object,
 * }} props
 */
export function ShellView(props) {
	const {
		entry,
		onSelectEntry,
		status,
		statusBusy = false,
		onToggleAfk,
		onPause,
		onResume,
		onRecover,
		notice = null,
		scrollRef,
		showChrome = true,
		nowProps = {},
		wholeProps = {},
		recordProps = {},
	} = props;
	const active = normalizeShellEntry(entry);
	return createElement(
		"div",
		{
			"data-shell-root": "1",
			style: { display: "flex", flexDirection: "column", flex: 1, minHeight: 0 },
		},
		showChrome
			? createElement(BookStatusBar, {
					status,
					busy: statusBusy,
					onToggleAfk,
					onPause,
					onResume,
					onRecover,
				})
			: null,
		showChrome ? (notice ?? null) : null,
		showChrome
			? createElement(
					"nav",
					{
				"data-shell-entries": "1",
				"aria-label": copyText("nav.action.now"),
				style: {
					display: "flex",
					alignItems: "center",
					gap: TOKENS.space[4],
					padding: `${TOKENS.space[6]}px ${TOKENS.space[16]}px`,
					borderBottom: `1px solid ${TOKENS.color.border.hairline}`,
					flexWrap: "wrap",
				},
			},
			SHELL_ENTRIES.map((id) =>
				createElement(
					"button",
					{
						key: id,
						type: "button",
							"data-shell-entry": id,
							"aria-pressed": id === active,
							"data-wb": "link",
						style:
							id === active
								? {
										...S.smallLink,
										padding: `${TOKENS.space[4]}px ${TOKENS.space[10]}px`,
										borderRadius: TOKENS.radius[8],
										background: TOKENS.color.accentSoft,
										color: TOKENS.color.text.primary,
										fontWeight: TOKENS.weight.semibold,
									}
								: {
										...S.smallLink,
										padding: `${TOKENS.space[4]}px ${TOKENS.space[10]}px`,
										borderRadius: TOKENS.radius[8],
										fontWeight: TOKENS.weight.normal,
									},
						onClick: () => onSelectEntry?.(id),
					},
					shellEntryLabel(id),
					),
				),
			)
			: null,
		createElement(
			"main",
			{
				ref: scrollRef,
				"data-shell-main": active,
				style: {
					position: "relative",
					flex: 1,
					minHeight: 0,
					overflowY: "auto",
					// 工作台内部滚、宿主页签容器不滚（旧壳同一条滚动归属）。
					overscrollBehavior: "contain",
					padding: `${TOKENS.space[12]}px ${TOKENS.space[16]}px`,
				},
			},
			active === "now"
				? createElement(NowPane, nowProps)
				: active === "whole"
					? createElement(WholeBookPane, wholeProps)
					: createElement(RecordPane, {
							...recordProps,
							// 过程记录顶部「← 现在」只换屏、不发动作：由壳统一走入口切换。
							onBackToNow:
								typeof onSelectEntry === "function" ? () => onSelectEntry("now") : null,
						}),
		),
	);
}

export { DEFAULT_SHELL_ENTRY };
