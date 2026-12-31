/**
 * 造书工作台 · **站 3 那一屏**：学完能做到什么（那 3–5 条目标）。
 *
 * 形状的权威源＝spec §3.2 站 3 那一节 ＋
 * 当时的探查确认卡重设计 spec §2 的「站 3」那张表；
 * 块序按当时（`.scratch/ui-display-redesign/spec.md` §2.4）重排：
 *
 * | # | 块 | 默认态 |
 * | :-: | --- | --- |
 * | 1 | **卡头问句**（存量句 `这几条学习目标可以定下来了吗？`）＋卡头事实句（条数现算） | 首屏 |
 * | 2 | 说明句（这一趟是站 2 拍板之后另跑的那一趟；⛔ 不带 `工作区/…` 机器路径） | 常显 |
 * | 3 | **`学完要能做到什么`＝3–5 条（逐条可改／删／加）** | **常显 ＝ 首屏必须看见的那一块** |
 * | 4 | 两颗键（`✅ 就按这几条办`／`🔁 让 AI 重写这几条`） | 常显（卡底） |
 * | 5 | 重写表单（点「🔁 让 AI 重写这几条」后出现） | 〔隐〕 |
 *
 * ⛔ 站 3 **不重复列**「重点／难点」、⛔ 不加「这些目标从哪来」的证据栏（维护者裁「只装那份目标」）。
 * ⛔ 也**没有 rcb 的插槽**（`08` 把 rcb 两件都落回站 2 了）。
 * ⛔ 通过后果句**不再单列一段**（后果并进卡头事实句；契约里的
 * `effect` 文本按 spec 保留、只是不上屏——见下面 `GOAL_CONFIRM_PASS_EFFECT` 的注释）。
 *
 * ## 拍板粒度＝**整批一次过**
 *
 * 这一屏**没有**逐条勾选的键：人逐条改／删／加之后点「✅ 就按这几条办」，机器把**整份**认下来；
 * 不满意就「🔁 让 AI 重写这几条」＝**整份驳回重拟**（⛔ 不逐条否）。
 * ⇒ 这一屏只往壳递**一次**决定（`onDecide(approved, goals, note)`），⛔ 不逐条发动作。
 *
 * ## 这一屏上「那几条」从哪来（为什么不从 props 递进来）
 *
 * 正文是**盘上的那一份**（路径由 {@link goalDocRel} 拼，界面⛔ 不手抄第二份文件名），
 * 版本号由账本上那一格
 * （`meta.goalDocVersion`，机器写那一份时一并记下）指出来——与站 2 那张卡读
 * `工作区/explore.md` 同一口径（`readArtifact` ＋ 读不到就不显示、**不打断这一站**）。
 * 版式（`1. ` 起首的编号行）走 `src/goal-doc-format.js` 那**同一份** `readGoalDoc`，
 * ⛔ 界面不手抄第二份解析法。
 *
 * ## ⚠️ 如实登记（这一屏今天**验不了**的两件）
 *
 * · 「这几条到底算不算可检验」机器一个字都不读（spec §3.2 站 3 的强度：硬闸 1 条 ＋ 只有承诺 1 条）
 *   ——这一屏的**编辑**是给人用的，不是给机器判的。
 * · 「3–5 条」是**提示不是硬拦**（材料本身可能只撑得起 2 条）⇒ 这一屏**不设下限**，
 *   一条都不剩时才拦（那已经不是「几条」了）。
 */

import { TOKENS } from "./tokens.js";
import { createElement, useEffect, useState } from "react";
import { defineCardView } from "./card-view.js";
import { S } from "./styles.js";
import { Icon } from "./icons.js";
// 卡头行（问句一行＋事实句一行）是**共用小件**（立起来的那一件）——
// 字号/间距/颜色只在 `card-head.js` 定义一次，本卡⛔ 不就地另写一份。
import { CardHead, CARD_HEAD_QUESTION_STYLE } from "./card-head.js";
// 每站卡上那**一行**（自动跑代拍过的站才有）——取与翻的唯一出口。
import { afkLineOf } from "./afk-surface.js";
import { readGoalDoc } from "../goal-doc-format.js";
// 产物正文的取数口（身份 → rel 与挂载三态的唯一归属；错误呈现仍归本卡）。
import { useProductText } from "./product-text.js";
// 这两颗键与两句后果句的**定义**住领域规则的「拍板键文案」区
// （下方那行 `export { … } from` 只为测试与契约的取词路径不变）；卡内渲染要读本地绑定。
import {
	GOAL_CONFIRM_ACCEPT_LABEL, GOAL_CONFIRM_REWRITE_LABEL, GOAL_CONFIRM_PASS_EFFECT, GOAL_REWRITE_EFFECT,
} from "../domain-rules.js";

// 两颗键与两句后果句的**定义**住在 `../domain-rules.js` 的「拍板键文案」区：那边是唯一真源。这里**再导出**是为了让卡自己的取词路径一个字不变
// （7 个测试文件的 25 处 import 不用改），并且让 `view-rules.js` 的 `decisionOf` 继续从卡这一侧
// 拿到同一批绑定。⛔ 别把原文抄回来——抄回来就是本仓 `src/ui/**` 那个 7 文件环的成因。
export {
	GOAL_CONFIRM_ACCEPT_LABEL, GOAL_CONFIRM_REWRITE_LABEL,
	GOAL_CONFIRM_PASS_EFFECT, goalConfirmPassEffect, GOAL_REWRITE_EFFECT,
} from "../domain-rules.js";

/**
 * 卡头问句（**存量句逐字不改**——它就是 `view-rules.js`
 * `DECISION_QUESTION.goals` 那一句，这一轮把它从状态条搬上卡头）。
 *
 * ⚠️ 字面量必须留在**本文件**、并由本卡就地造那个 `<strong>` 再交给 `CardHead`（理由见
 * `card-head.js` 文件头「API」）：造书模式人设的「界面状态对照表」逐字引着这张卡的标题，而那条
 * 契约（`test-context-vocabulary.mjs`）的取证面只读 `src/ui/**` 里 `createElement("strong", …)`
 * 调用点上的字面量／同文件 `const`——问句节点由共用件代造时，取证面看不见它。
 */
export const GOAL_CONFIRM_QUESTION = "这几条学习目标可以定下来了吗？";

/**
 * 卡头事实句（新写）：条数**按此刻清单里真有的条数现算**，
 * 后半句是原通过后果句的压缩（「定下后 AI 接着起草下一版方案。」）——⛔ 不写死「3 条」。
 */
export function goalConfirmFacts(count) {
	return `${count} 条，逐条可改可删可加，定下后 AI 接着起草下一版方案。`;
}

/**
 * 说明句（存量句；当时删掉原句尾「正文是 `工作区/目标-vN.md`。」那半句）：
 * 机器路径不上正文（usf spec §3「机器路径只许进悬停提示」）。
 */
export const GOAL_CARD_NOTE = "这一趟是上一站拍板之后另跑的：它读过那份材料报告、也认了你在图上划掉的那几条。";

/**
 * 0 条时的空态句（存量句的改写；去掉「盘上」这个内部词，
 * 换成「这次没从报告里读出」这个人话视角）。
 */
export const GOAL_EMPTY_NOTE = "这次没从报告里读出学习目标——要么点下面「让 AI 重写这几条」，要么自己加一条。";

/**
 * 粗档那一行的前缀：把**建书时用户自己写的那一句**摆在细档上方。
 *
 * 为什么要它：建书那一屏问的正是「这本书学完，要能做到什么？」，并逐字承诺
 * 「先写个大概就行——读过材料后有一张卡陪你把它细成 3–5 条」（`event-cards.js`）。
 * 那句话是**同一件事的粗档**，可这一屏此前把它藏得干干净净——用户看到 3–5 条陌生的句子，
 * 不知道自己写的那一句去哪了、还算不算数。⇒ 把粗档**摆在**细档上面，两边都看得见。
 *
 * ⚠️ 无粗档（老书／空值）⇒ 整行**不出**（⛔ 不印一句「（没有）」占位）。
 */
const GOAL_COARSE_PREFIX = "你建书时写的是：";

export const goalConfirmCardView = defineCardView({
	card: "GoalsConfirmCard",
	// 壳那一侧不撞名的标识符 → 卡片真正的 prop 名由 `derive` 整形（与 `exploreConfirmCardView`
	// 同一条纪律：两个「确认」回调不许在壳里合成一个）。
	fromBook: ["meta", "readArtifact", "confirmGoals", "busy"],
	required: ["readArtifact", "confirmGoals"],
	// ⚠️ `derive` 只拿得到一个参数（此刻的袋子）：整形出来的 `onDecide` 就是卡片消费的那一个。
	derive: (bag) => ({ onDecide: bag.confirmGoals }),
});

export function GoalsConfirmCard(props) {
	const { meta, readArtifact, onDecide, busy } = props;
	// 该读哪一版：机器写那一份时记在账本上的那一格（`meta.goalDocVersion`）。
	// ⚠️ 缺它（老书／手摆的夹具）时退回 1：这一族的第一版就是 v1（`goalDocRel(1)`）。
	const version = Number.isFinite(Number(meta?.goalDocVersion)) && Number(meta.goalDocVersion) > 0
		? Number(meta.goalDocVersion)
		: 1;
	// 那一份正文的原文：读不到就**不显示这一块**，也**不打断这一站**（与站 2 那张卡对
	// `工作区/explore.md` 的错误策略逐字一致：那一条是产品决定，不是随手写的兜底）。
	// 取数走唯一取数口（`ui/product-text.js`）：身份 → rel（`goalDocRel(version)`）与挂载三态都归它。
	const goalDoc = useProductText({
		identity: { kind: "goal", version },
		read: readArtifact,
	});
	// 三态映射成本卡**既有的两档**（逐字保留）：`null` ＝ 还在读（正文那句「正在读那几条目标……」）；
	// `""` ＝ 读不到（不抛、不打断，人在这一屏仍能点「重写这几条」）。
	const docText = goalDoc.status === "loading"
		? null
		: goalDoc.status === "failed"
			? ""
			: goalDoc.text;
	// 人正在编的那几条（初值＝盘上那一份；读完才填，读不到就空着——与今天逐字一致）。
	const [items, setItems] = useState([]);
	const [rewriting, setRewriting] = useState(false);
	const [note, setNote] = useState("");
	useEffect(() => {
		if (goalDoc.status === "ready") setItems(readGoalDoc(goalDoc.text ?? ""));
		else if (goalDoc.status === "failed") setItems([]);
	}, [goalDoc.status, goalDoc.text]);

	const setAt = (index, value) => setItems((prev) => prev.map((item, i) => (i === index ? value : item)));
	const removeAt = (index) => setItems((prev) => prev.filter((_, i) => i !== index));
	const addOne = () => setItems((prev) => [...prev, ""]);
	const cleaned = items.map((item) => String(item ?? "").trim()).filter((item) => item !== "");

	const rows = items.map((item, index) =>
		createElement(
			"div",
			{ key: `goal-${index}`, style: { display: "flex", gap: TOKENS.space[6], alignItems: "center", margin: `${TOKENS.space[4]}px 0` } },
			createElement("span", { style: { color: TOKENS.color.text.muted, minWidth: "18px" } }, `${index + 1}.`),
			createElement("input", {
				type: "text",
				value: item,
				disabled: busy,
				"data-goal-item": String(index + 1),
				// 置灰由 `data-wb="input"` ＋ 共享样式表的 `[disabled]` 规则承担（ADR-0074）；
				// 与同族（`gold-table.js` 的输入框）同一口径。
				// 品牌表面与边框走共享 `S.input`（卡内取 `surface.canvas`、`border.control`）。
				style: {
					...S.input,
					width: "auto",
					flex: "1 1 auto",
					minWidth: "120px",
					margin: 0,
					padding: `${TOKENS.space[4]}px ${TOKENS.space[6]}px`,
				},
				onChange: (event) => setAt(index, event.target.value),
				"aria-invalid": undefined,
				"data-wb": "input",
			}),
			createElement(
				"button",
				{
					type: "button",
					style: { ...S.smallLink, textDecoration: "none" },
					disabled: busy,
					"data-goal-remove": String(index + 1),
					onClick: () => removeAt(index),
					"data-wb": "link",
				},
				createElement(Icon, { name: "trash", style: { marginRight: TOKENS.space[4] } }),
				"删掉这条",
			),
		),
	);
	// 收口 review S4：事实句只在**读盘落定且读成功**之后印——
	// `docText === null` ＝ 还在读（正文那句「正在读那几条目标……」）；`docText === ""` ＝ 读不到
	// （正文走空态句）。两种「还没有读数」都不许被印成「0 条」（修前 `items=[]` 被当成真读数）。
	const headFacts = docText === null || docText === "" ? undefined : goalConfirmFacts(cleaned.length);

	return createElement(
		"div",
		{ style: S.focus, "data-goal-card": "1", "data-goal-version": String(version) },
		// ── 卡头：问句（存量句）＋事实句（条数现算、后果并进后半句）────────────────────────
		createElement(CardHead, {
			question: createElement(
				"strong",
				{ style: CARD_HEAD_QUESTION_STYLE },
				GOAL_CONFIRM_QUESTION,
			),
			facts: headFacts,
			// 站 3——「没人实质判过」那一行（与站 2 的措辞不同，见 `afk-surface.js`）。
			trace: afkLineOf(meta, 3),
		}),
		// ── 说明句（存量句 − 机器路径半句）────────────────────────────────────────────────
		createElement(
			"p",
			{ style: { margin: `${TOKENS.space[6]}px 0`, fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.strong } },
			GOAL_CARD_NOTE,
		),
		// ── 首屏必须看见的那一块：那几条（逐条可改／删／加）────────────────────────────────
		docText === null
			? createElement("p", { style: { margin: `${TOKENS.space[6]}px 0`, opacity: TOKENS.opacity.strong } }, "正在读那几条目标……")
			: createElement(
					"div",
					{ style: { ...S.subCard, marginBottom: TOKENS.space[10] }, "data-goal-items": "1" },
					// ── 粗档：用户建书时自己写的那一句 ─────────────
					// 有值才出（⛔ 不印「（没有）」占位）；它是**同一件事的粗档**，不是第二份依据——
					// 依据永远是下面那 3–5 条（`GLOSSARY.md` 的「应用目标」词条）。
					typeof meta?.goal === "string" && meta.goal.trim() !== ""
						? createElement(
								"p",
								{ style: { margin: `0 0 ${TOKENS.space[8]}px`, fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.muted }, "data-goal-coarse": "1" },
								`${GOAL_COARSE_PREFIX}「${meta.goal.trim()}」`,
							)
						: null,
					createElement(
						"p",
						{ style: { margin: `0 0 ${TOKENS.space[6]}px`, fontWeight: TOKENS.weight.semibold } },
						`学完要能做到什么（${cleaned.length} 条）——逐条可改、可删，也可以自己加一条：`,
					),
					rows.length === 0
						? createElement(
								"p",
								{ style: { margin: `${TOKENS.space[4]}px 0`, color: "var(--wb-color-error)" } },
								GOAL_EMPTY_NOTE,
							)
						: rows,
					createElement(
						"button",
						{
							type: "button",
							style: { ...S.smallLink, textDecoration: "none" },
							disabled: busy,
							"data-goal-add": "1",
							onClick: addOne,
							"data-wb": "link",
						},
						createElement(Icon, { name: "plus", style: { marginRight: TOKENS.space[4] } }),
						"加一条",
					),
				),
		// ── 两颗键（整批一次过；卡底）────────────────────────────────────────────────────
		// ⚠️ 原先这两颗键紧上方那段通过后果句**已删**（后果并进卡头事实句）。
		// 契约里的 `GOAL_CONFIRM_PASS_EFFECT` 文本保留、只是不再由本卡渲染——⛔ 别搬回来。
		createElement(
			"div",
			{ style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
			createElement(
				"button",
				{
					style: S.bigBtn(true),
					disabled: busy || cleaned.length === 0,
					"data-goal-accept": "1",
					onClick: () => onDecide(true, cleaned, ""),
					"data-wb": "btn-primary",
				},
				GOAL_CONFIRM_ACCEPT_LABEL,
			),
			createElement(
				"button",
				{
					style: {
						...S.bigBtn(true),
						background: "transparent",
						color: "var(--wb-color-error)",
					},
					disabled: busy,
					"data-goal-rewrite": "1",
					onClick: () => setRewriting(true),
					"data-wb": "btn-secondary",
				},
				GOAL_CONFIRM_REWRITE_LABEL,
			),
		),
		// 驳回那一支：**整份**重拟（⛔ 不逐条否）——所以这里只有一句话 ＋ 可选的一句意见。
		rewriting
			? createElement(
					"div",
					{
						style: {
							marginTop: TOKENS.space[10],
							borderTop: "1px dashed var(--wb-color-border-hairline)",
							paddingTop: TOKENS.space[8],
						},
						"data-goal-rewrite-note": "1",
					},
					createElement("p", { style: { margin: `0 0 ${TOKENS.space[6]}px`, fontWeight: TOKENS.weight.semibold } }, GOAL_REWRITE_EFFECT),
					createElement("input", {
						type: "text",
						value: note,
						disabled: busy,
						// 同一口径：这一处的置灰是它自己那个 `busy` 的函数。
						style: {
							...S.input,
							margin: 0,
							padding: `${TOKENS.space[4]}px ${TOKENS.space[6]}px`,
						},
						onChange: (event) => setNote(event.target.value),
						"aria-invalid": undefined,
						"data-wb": "input",
					}),
					createElement(
						"div",
						{ style: { display: "flex", gap: TOKENS.space[8], marginTop: TOKENS.space[6] } },
						createElement(
							"button",
							{
								style: S.bigBtn(true),
								disabled: busy,
								"data-goal-rewrite-send": "1",
								onClick: () => onDecide(false, cleaned, note.trim()),
								"data-wb": "btn-primary",
							},
							"就这么重写",
						),
						createElement(
							"button",
							{ style: { ...S.smallLink, textDecoration: "none" }, disabled: busy, onClick: () => setRewriting(false), "data-wb": "link" },
							"取消",
						),
					),
				)
			: null,
	);
}
