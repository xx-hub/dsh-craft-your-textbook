/**
 * 「现在」入口（拥有并替换）：只放当前这一张停靠卡或状态卡。
 *
 * 壳（`client-entry.js` 与 `shell-view.js`）只把 props 递进来；本文件按
 * `deriveNowView` 选一张卡，不在这里排版章清单、过程记录或读者问卷。
 * 06 起「现在」只剩这一张卡：03 过渡期的横幅／常驻面板／旧面板不再挂在这里
 * （设置去「去设置」面板，读者问卷在「全书」，自定义模式/风格线/留言面板退役）。
 *
 * 导出：`NowPane`（壳消费）与 `NowBuildCard`（无书时的建书卡；03 的新壳接好
 * 无书入口后可直接用）。
 */
import { createElement } from "react";
import { S } from "./styles.js";
import { deriveNowView, goldStopOf } from "./now-model.js";
import { NowBuildCard } from "./now-build-card.js";
import { NowMaterialsCard } from "./now-materials-card.js";
import { NowGoalsCard, NowReportCard } from "./now-report-goals-cards.js";
import { NowGateCard } from "./now-gate-cards.js";
import { NowOutlineCard } from "./now-outline-card.js";
import { NowGoldCard } from "./now-gold-cards.js";
import {
	NowChaptersCard,
	NowFinalCard,
} from "./now-chapters-final-cards.js";
import {
	NowConfigCard,
	NowDoneCard,
	NowErrorCard,
	NowPausedCard,
	NowStuckCard,
	NowWorkingCard,
} from "./now-status-cards.js";

export { NowBuildCard };

export function NowPane(props) {
	const {
		meta = null,
		gate = null,
		events = [],
		postAction,
		factBag = {},
		cardBook = null,
		actions = {},
		legacy = {},
		surface = null,
		create = null,
	} = props;

	// 无书／加载中／读不回来：03 的新壳把 `surface`（resolveSurface 原样）与 `create`
	// 递进来；这一支不挂旧焦点卡，也不碰 legacy.chrome。
	if (meta === null || meta === undefined) {
		let emptyCard = null;
		if (surface === null || surface === undefined || surface.kind === "no-book") {
			emptyCard = createElement(NowBuildCard, {
				actions,
				create,
				postAction,
				busy: create?.busy === true,
			});
		} else {
			const body = [];
			if (typeof surface.copy === "string" && surface.copy !== "") {
				body.push(createElement("p", { key: "copy", style: S.hint }, surface.copy));
			}
			if (
				create !== null &&
				typeof create.onExit === "function" &&
				Array.isArray(surface.exits) &&
				surface.exits.length > 0
			) {
				body.push(
					createElement(
						"div",
						{ key: "exits", style: S.bar },
						surface.exits.map((exit) =>
							createElement(
								"button",
								{
									key: exit.id ?? exit.label,
									type: "button",
									style: S.bigBtn(true),
									title: typeof exit.why === "string" ? exit.why : undefined,
									"data-wb": "btn-primary",
									onClick: () => create.onExit(exit),
								},
								exit.label,
							),
						),
					),
				);
			}
			emptyCard =
				body.length > 0
					? createElement(
							"div",
							{ "data-now-surface": surface.kind ?? "unknown" },
							body,
						)
					: null;
		}
		return createElement(
			"section",
			{ "data-shell-pane": "now" },
			emptyCard,
		);
	}

	const bag = cardBook ?? {};
	const view = deriveNowView({ meta, gate, factBag });
	const shared = {
		meta,
		gate,
		events,
		bag,
		actions,
		postAction,
		factBag,
		busy: bag.busy === true,
	};

	let card = null;
	if (view.kind === "build") {
		card = createElement(NowBuildCard, { actions, create, postAction, busy: shared.busy });
	} else if (view.kind === "status") {
		if (view.card === "done") card = createElement(NowDoneCard, shared);
		else if (view.card === "config") card = createElement(NowConfigCard, shared);
		else if (view.card === "error") card = createElement(NowErrorCard, shared);
		else if (view.card === "paused") card = createElement(NowPausedCard, shared);
		else if (view.card === "stuck") card = createElement(NowStuckCard, shared);
		else {
			card = createElement(NowWorkingCard, {
				...shared,
				working: view.working ?? "busy",
			});
		}
	} else if (view.card === "materials") {
		card = createElement(NowMaterialsCard, shared);
	} else if (view.card === "report") {
		card = createElement(NowReportCard, shared);
	} else if (view.card === "goals") {
		card = createElement(NowGoalsCard, shared);
	} else if (view.card === "gate") {
		card = createElement(NowGateCard, shared);
	} else if (view.card === "outline") {
		card = createElement(NowOutlineCard, shared);
	} else if (view.card === "gold") {
		card = createElement(NowGoldCard, { ...shared, stop: goldStopOf(meta) });
	} else if (view.card === "chapters") {
		card = createElement(NowChaptersCard, shared);
	} else if (view.card === "final") {
		card = createElement(NowFinalCard, shared);
	}

	return createElement(
		"section",
		{ "data-shell-pane": "now" },
		createElement("div", { ref: legacy.cardRef }, card),
	);
}
