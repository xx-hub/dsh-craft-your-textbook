/**
 * 造书工作台 · 共享内联 SVG 图标集（`spec.md` D11）
 *
 * 一套 16px、1.5 描边、`currentColor` 的内联 SVG，替代界面上的 emoji 字体图标。
 *
 * ## 用法纪律
 *
 * · **装饰图标**（旁边已有可见文字）不传 `label`：渲染成 `aria-hidden="true"`，读屏跳过。
 * · 传 `label` 时渲染成 `role="img"` ＋ `aria-label`（读得懂的名字，说人话）。
 * · 图标按钮（`data-wb="icon"` 或只包一颗图标的可交互件）**必须**有可见文字或
 *   `aria-label`／`title`；那条机器判据住 `test/test-interaction-states.mjs`
 *   （`iconNameProblems`），不依赖本文件。
 * · 只收界面真的用到的图标；没用到的不预造。新增一枚时要同时说明哪处界面在用它。
 *
 * ⚠️ 这些图标不携带语义色（`currentColor` 继承父元素）；状态色归调用方／`TOKENS.color`。
 */
import { createElement } from "react";

/** 图标名 → 路径（`viewBox="0 0 24 24"` 坐标）。只收界面真的用到的那些。 */
const ICON_PATHS = Object.freeze({
	check: Object.freeze(["M20 6 9 17l-5-5"]),
	warning: Object.freeze([
		"M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0Z",
		"M12 9v4",
		"M12 17h.01",
	]),
	error: Object.freeze([
		"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
		"m15 9-6 6",
		"m9 9 6 6",
	]),
	info: Object.freeze([
		"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
		"M12 16v-4",
		"M12 8h.01",
	]),
	x: Object.freeze(["M18 6 6 18", "m6 6 12 12"]),
	plus: Object.freeze(["M12 5v14", "M5 12h14"]),
	minus: Object.freeze(["M5 12h14"]),
	"arrow-left": Object.freeze(["M19 12H5", "m11 18-6-6 6-6"]),
	skip: Object.freeze(["m5 4 10 8-10 8V4Z", "M19 5v14"]),
	play: Object.freeze(["m6 3 14 9-14 9V3Z"]),
	pause: Object.freeze(["M8 4v16", "M16 4v16"]),
	refresh: Object.freeze([
		"M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8",
		"M21 3v5h-5",
		"M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16",
		"M8 16H3v5",
	]),
	search: Object.freeze(["M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z", "m21 21-4.3-4.3"]),
	undo: Object.freeze([
		"M9 14 4 9l5-5",
		"M4 9h10a6 6 0 0 1 0 12h-3",
	]),
	book: Object.freeze([
		"M4 19.5A2.5 2.5 0 0 1 6.5 17H20",
		"M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2Z",
	]),
	settings: Object.freeze([
		"M4 21v-7",
		"M4 10V3",
		"M12 21v-9",
		"M12 8V3",
		"M20 21v-5",
		"M20 12V3",
		"M1 14h6",
		"M9 8h6",
		"M17 16h6",
	]),
	trash: Object.freeze([
		"M3 6h18",
		"M8 6V4h8v2",
		"M19 6l-1 14H6L5 6",
		"M10 11v6",
		"M14 11v6",
	]),
	edit: Object.freeze(["M12 20h9", "M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"]),
	bot: Object.freeze([
		"M12 8V4H8",
		"M4 8h16a2 2 0 0 1 2 2v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6a2 2 0 0 1 2-2Z",
		"M2 14h2",
		"M20 14h2",
		"M15 13v2",
		"M9 13v2",
	]),
	clock: Object.freeze([
		"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
		"M12 6v6l4 2",
	]),
	file: Object.freeze([
		"M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z",
		"M14 2v6h6",
		"M8 13h8",
		"M8 17h8",
	]),
	key: Object.freeze([
		"M21 2l-2 2",
		"m15.39 11.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777Z",
		"m15.5 7.5 3 3L22 7l-3-3-1.5 1.5",
	]),
	shield: Object.freeze(["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"]),
	zap: Object.freeze(["M13 2 3 14h9l-1 8 10-12h-9l1-8Z"]),
	eye: Object.freeze([
		"M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z",
		"M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z",
	]),
	help: Object.freeze([
		"M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20Z",
		"M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3",
		"M12 17h.01",
	]),
});

/** 固定图标名清单（测试／反证用；只读）。 */
export const ICON_NAMES = Object.freeze(Object.keys(ICON_PATHS));

/**
 * 渲染一枚内联 SVG 图标。
 *
 * @param {object} props
 * @param {string} props.name `ICON_NAMES` 之一
 * @param {string|null} [props.label] 可读名字；传了就是 `role="img"` ＋ `aria-label`，没传就是装饰图标 `aria-hidden="true"`
 * @param {number} [props.size] 边长（px），默认 16
 * @param {object|null} [props.style] 追加内联样式（不会覆盖宽度／描边契约）
 * @returns {object} React 元素
 */
export function Icon({ name, label = null, size = 16, style = null }) {
	const paths = ICON_PATHS[name];
	if (paths === undefined) {
		throw new Error(`未知图标「${String(name)}」——只许用 ICON_NAMES 里登记过的（${ICON_NAMES.join(" / ")}）`);
	}
	const readable = typeof label === "string" ? label.trim() : "";
	const labelled = readable !== "";
	return createElement(
		"svg",
		{
			viewBox: "0 0 24 24",
			width: size,
			height: size,
			"data-icon": name,
			fill: "none",
			stroke: "currentColor",
			strokeWidth: 1.5,
			strokeLinecap: "round",
			strokeLinejoin: "round",
			focusable: "false",
			"aria-hidden": labelled ? undefined : "true",
			role: labelled ? "img" : undefined,
			"aria-label": labelled ? readable : undefined,
			style: { flexShrink: 0, verticalAlign: "-0.125em", ...(style ?? {}) },
		},
		paths.map((d, index) => createElement("path", { key: index, d })),
	);
}
