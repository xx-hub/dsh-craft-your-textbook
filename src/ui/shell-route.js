/**
 * 新壳的三个入口（现在／全书／过程记录）。
 *
 * 归属：入口身份与默认落点只此一份。壳（`client-entry.js`）与 `shell-view.js` 消费它；
 * 04 只换「现在」的内容、05 只换「全书」「过程记录」的内容，不改这里的枚举。
 *
 * 文案从 `src/copy.js` 取（`nav.action.now` / `nav.action.wholeBook` / `nav.action.record`），
 * 本文件不写第二份用户可见字面量。
 */
import { copyText } from "../copy.js";

/** 顶层入口闭集（顺序＝导航里的显示顺序）。 */
export const SHELL_ENTRIES = Object.freeze(["now", "whole", "record"]);

/** 打开工作台、换书之后默认落在「现在」。 */
export const DEFAULT_SHELL_ENTRY = "now";

/** 认不出的入口值退回默认落点（老值／空值都不让壳空白）。 */
export function normalizeShellEntry(entry) {
	return SHELL_ENTRIES.includes(entry) ? entry : DEFAULT_SHELL_ENTRY;
}

const ENTRY_COPY_KEY = Object.freeze({
	now: "nav.action.now",
	whole: "nav.action.wholeBook",
	record: "nav.action.record",
});

/** 入口的可见文案；未知入口按默认落点取「现在」。 */
export function shellEntryLabel(entry) {
	return copyText(ENTRY_COPY_KEY[normalizeShellEntry(entry)]);
}
