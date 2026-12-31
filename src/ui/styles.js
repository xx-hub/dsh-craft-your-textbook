/**
 * 造书工作台 · 共享样式表（S）
 *
 * 全部 UI 域文件共用的内联样式对象。只放数据，不放逻辑、不引 React——
 * 各域从这里拿基础样式，再按需覆盖。
 */
import { FONTS, TOKENS } from "./tokens.js";

export const S = {
	/**
	 * 禁用态的视觉不再由内联样式逐处折入：`tokensCss()` 生成的样式表里
	 * `.wb-root [data-wb][disabled]{opacity:var(--wb-opacity-disabled)!important;cursor:not-allowed!important;}`
	 * 一处表达（spec §3.4／ADR-0074 决策 5／ADR-0034 Amendment）。
	 * 每颗可交互件挂 `data-wb="<类>"`；`S.disabled(base, expr)` 双写已退役。
	 */
	container: {
		padding: `${TOKENS.space[16]}px ${TOKENS.space[20]}px`,
		fontFamily: "inherit",
		color: TOKENS.color.text.primary,
	},
	title: {
		fontSize: TOKENS.type.title,
		fontWeight: TOKENS.weight.semibold,
		fontFamily: FONTS.display,
		margin: `0 0 ${TOKENS.space[4]}px`,
	},
	hint: {
		fontSize: TOKENS.type.meta,
		opacity: TOKENS.opacity.muted,
		margin: `0 0 ${TOKENS.space[12]}px`,
	},
	projectRow: {
		display: "flex",
		gap: TOKENS.space[8],
		flexWrap: "wrap",
		marginBottom: TOKENS.space[12],
	},
	projectBtn: (active) => ({
		border: active
			? `1px solid ${TOKENS.color.accent}`
			: `1px solid ${TOKENS.color.border.control}`,
		background: active ? TOKENS.color.accentSoft : "transparent",
		color: TOKENS.color.text.primary,
		borderRadius: TOKENS.radius[8],
		padding: `${TOKENS.space[6]}px ${TOKENS.space[10]}px`,
		fontSize: TOKENS.type.body,
		cursor: "pointer",
	}),
	card: {
		// 普通卡：`card` 表面＋1px `hairline`，无阴影（D10 三档中的普通档）。
		border: `1px solid ${TOKENS.color.border.hairline}`,
		borderRadius: TOKENS.radius[10],
		padding: `${TOKENS.space[12]}px ${TOKENS.space[12]}px`,
		marginBottom: TOKENS.space[10],
		background: TOKENS.color.surface.card,
		fontSize: TOKENS.type.body,
	},
	/**
	 * 卡内小卡（D10 三档中的最内档）：去底、去边、去圆角，只留一条 `hairline` 分隔与间距。
	 * 只给「已经在别人卡里」的内容块用；卡本身仍走 `S.card`／`S.focus`。
	 */
	subCard: {
		borderTop: `1px solid ${TOKENS.color.border.hairline}`,
		paddingTop: TOKENS.space[8],
		marginTop: TOKENS.space[8],
	},
	focus: {
		border: `1.5px solid ${TOKENS.color.accent}`,
		// （判据 5/10）：焦点卡与普通卡两档拉开——16px vs card 的 10px。
		// ⚠️ 这只是「两档拉开」，不是同心公式闭合：padding 已是 16px 16px，16 − 16 ≠ 10。
		borderRadius: TOKENS.radius[16],
		padding: `${TOKENS.space[16]}px ${TOKENS.space[16]}px`,
		marginBottom: TOKENS.space[12],
		background: TOKENS.color.accentSoft,
		fontSize: TOKENS.type.body,
	},
	error: {
		color: TOKENS.color.error,
		fontSize: TOKENS.type.body,
		margin: `${TOKENS.space[8]}px 0`,
	},
	// 「有新版可升」那一行。**刻意不是 error 色**：它不是出错了，是一条要人决定的提示，
	// 染成红的会和上面那行真错误抢同一份注意力（用户已经学会忽略红色的那一行）。
	// 次要文字用 `opacity` 而不是写一个色值 token——本文件里其余条目引用的都是宿主
	// **已证明存在**的那些 token，凭空引一个不存在的会让整条 color 声明失效退回继承色。
	update: {
		fontSize: TOKENS.type.meta,
		opacity: TOKENS.opacity.strong,
		margin: `${TOKENS.space[8]}px 0`,
	},
	bigBtn: (primary) => ({
		border: "none",
		borderRadius: TOKENS.radius[10],
		padding: `${TOKENS.space[10]}px ${TOKENS.space[16]}px`,
		fontSize: TOKENS.type.body,
		fontWeight: TOKENS.weight.semibold,
		cursor: "pointer",
		// 压在强调色实心底上的字：跟主题一起翻的「反色前景」，不再写死白色
		// （强调色接宿主之后暗色是浅蓝，白字压上去正是当时说的那种不可读）。
		color: TOKENS.color.text.onAccent,
		background: primary
			? TOKENS.color.accent
			: TOKENS.color.error,
	}),
	// 次级按钮（批 3，2026-09-20）：原来「预览/不满意/认可」三键都是 bigBtn(true)，
	// 三个一模一样的蓝实心并排，用户看不出该点哪儿。主操作填色，其余描边。
	ghostBtn: (danger) => ({
		border: `1px solid ${danger ? TOKENS.color.error : TOKENS.color.border.control}`,
		borderRadius: TOKENS.radius[10],
		padding: `${TOKENS.space[10]}px ${TOKENS.space[16]}px`,
		fontSize: TOKENS.type.body,
		fontWeight: TOKENS.weight.semibold,
		cursor: "pointer",
		background: "transparent",
		color: danger ? TOKENS.color.error : "inherit",
	}),
	smallLink: {
		border: "none",
		background: "transparent",
		color: TOKENS.color.accent,
		cursor: "pointer",
		fontSize: TOKENS.type.meta,
		textDecoration: "underline",
		padding: 0,
	},
	input: {
		width: "100%",
		borderRadius: TOKENS.radius[8],
		border: `1px solid ${TOKENS.color.border.control}`,
		// 输入框自己是一层表面：本工作台的原生控件都落在卡（card／focus）里，取比卡更亮的
		// `surface.canvas`（D3 三层表面里最亮的那个），不再漏浏览器 UA 白底。
		background: TOKENS.color.surface.canvas,
		color: TOKENS.color.text.primary,
		padding: `${TOKENS.space[6]}px ${TOKENS.space[8]}px`,
		fontSize: TOKENS.type.body,
		boxSizing: "border-box",
		fontFamily: "inherit",
		margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[8]}px`,
	},
	textarea: {
		width: "100%",
		minHeight: "56px",
		borderRadius: TOKENS.radius[8],
		border: `1px solid ${TOKENS.color.border.control}`,
		background: TOKENS.color.surface.canvas,
		color: TOKENS.color.text.primary,
		padding: `${TOKENS.space[6]}px ${TOKENS.space[8]}px`,
		fontSize: TOKENS.type.body,
		boxSizing: "border-box",
		fontFamily: "inherit",
		margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[8]}px`,
	},
	label: {
		fontSize: TOKENS.type.meta,
		fontWeight: TOKENS.weight.semibold,
		display: "block",
		marginTop: TOKENS.space[6],
	},
	checkItem: {
		display: "block",
		margin: `${TOKENS.space[4]}px 0`,
		fontSize: TOKENS.type.body,
	},
	bar: {
		display: "flex",
		gap: TOKENS.space[4],
		margin: `0 0 ${TOKENS.space[12]}px`,
	},
	/**
	 * 焦点卡**最后那一行动作键**（主推进键那一行）的常驻带。
	 *
	 * ## 它治的是什么
	 *
	 * 站 2 读材料那屏（`demo-phase-2`）与站 8 范例章那屏（`demo-phase-4`）的**初始、不滚动**读数里，
	 * 主推进键整颗落在焦点区可视带**之下**（1280×720、亮暗一致：`data-explore-confirm` 键顶距带顶
	 * 914px／`data-gold-approve` 679.7px，而带高只有 425.5px）。走查的判据是「主推进键整颗在带内」，
	 * 于是那两屏每主题各一条红（当时的 gate）。
	 *
	 * 实测**靠削内容治不了**：要把那颗键整颗塞进 425.5px 的带里，得把它上方的内容削掉
	 * **527.5px**（站 2）／**293.1px**（站 8）——而站 2 上方那块正是 spec §2.3 第 4 块的「知识点图·清单」
	 * （349px）、站 8 上方正是 §2.7 第 6 块「正文（首屏，不折叠）」（426px）⇒ 削它们就是推翻 spec。
	 *
	 * ## ⛔ 它不是当时删掉的那条「吸底决策条」
	 *
	 * 当时在焦点区**底部另起一条**，条上是卡内那颗键的**副本**——同一动作同屏两颗，用户原话
	 * 「满意的那行位置不对」，2026-10-04 整条删掉。本格**不新增任何可点区域**：
	 * 它盖的是卡内**本来那一行**（同一颗 `<button>`、同一句文案、同一个 `onClick`），只是让这一行在
	 * 卡片滚动时贴在带底。**「同一个放行动作同屏只许一颗键」那条判据照旧成立**（判据在
	 * `test-layout-anchors.mjs` 与 `test-workbench-first-screen.mjs`）。
	 * ⛔ 也不是「把卡自动滚进去」（当时的方向二，已否）：那会把正在读报告/读稿的用户一把拽到
	 * 几千字下面，而底对齐正是「键在卡最下面」时唯一能把它带进来的对齐方式（同上那条票面理由）。
	 *
	 * ## 三条落地口径
	 *
	 * ① **底色与焦点卡同源**：都用 `TOKENS.color.accentSoft`。旧口径靠它不透明来保证贴上去时
	 *    看不出第二层、不**漏出**从它下面滚过的正文（`.scratch/ad-strip-occlusion/` 那一族治的
	 *    形状）；brand-canvas-theme/01 起 `accentSoft` 按 D8 收成 12% 半透明（叠在哪层染哪层）。
	 *    卡片层级复核：这格是**压在卡内滚动正文上方**的粘性条，半透明底会让正文透出来；故底色改为
	 *    「纸底＋一层 accentSoft」的不透明合成（与焦点卡同源色调），既保留强调底又不漏字。
	 * ② **上下各 8px 内边距**归这一格：贴住时按钮不贴带边，滚过去时那段留白也是它自己的底。
	 * ③ **装得下时它什么也不做**：内容没超出一屏 ⇒ `bottom:0` 的 sticky 元素就停在自然位置，
	 *    不产生任何位移（不靠 JS 判「要不要吸」，也就不存在「哪一帧算超出」这种第二套判据）。
	 *
	 * ⚠️ 真几何（贴住之后键落在带内、有没有压住别的可点键）**node 侧量不到**——它由
	 * `node scripts/walkthrough.mjs --screens=demo-phase-2,demo-phase-4` 在真浏览器里逐颗判；
	 * 本格只给数据，不声称量过。
	 */
	stickyActions: {
		position: "sticky",
		bottom: 0,
		// 这一行的**底与按钮同宽**，⛔ 不铺满卡片宽度——
		// 铺满时它那圈不透明底横跨整张卡，把从下面滚过去的可点键盖住（`图`／`清单`／
		// `▸ 展开全文` 与 `✅ 满意，继续设计` 相交最大 1371.6px²，实测读数见这一轮）。
		// 横向落点（居中／靠右）归各调用点：每张卡自己的可点键在哪一列，只有那张卡知道。
		width: "fit-content",
		// 与宿主那几处 sticky 小条同一档（`panels.js` 的提示条 / `chat-desk.js` 的输入区都是 20）：
		// 这一行要压在自己卡内滚过去的正文之上，但**不许**盖到卡外的顶栏与底部小条。
		zIndex: 20,
		// accentSoft 半透明 ⇒ 先铺不透明的纸底，再叠 accentSoft；与 S.focus 在纸上的观感同源。
		background: `linear-gradient(${TOKENS.color.accentSoft}, ${TOKENS.color.accentSoft}), ${TOKENS.color.surface.canvas}`,
		padding: `${TOKENS.space[8]}px 0`,
	},
	seg: (state) => ({
		flex: 1,
		borderRadius: TOKENS.radius[8],
		padding: `${TOKENS.space[6]}px ${TOKENS.space[2]}px`,
		textAlign: "center",
		fontSize: TOKENS.type.meta,
		// 阶段片是**导航面**，不是结果状态：已完成／当前／未到三档用中性表面与选中浅强调，
		// 不再借 successSoft／skeleton／accent 拼状态三态（D10：状态色只给真实状态）。
		color: TOKENS.color.text.primary,
		background:
			state === "current"
				? TOKENS.color.accentSoft
				: state === "done"
					? TOKENS.color.surface.chrome
					: "transparent",
		border:
			state === "current"
				? `1px solid ${TOKENS.color.accent}`
				: `1px solid ${TOKENS.color.border.control}`,
	}),
};
