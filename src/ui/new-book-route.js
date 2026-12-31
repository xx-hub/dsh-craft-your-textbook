/**
 * 「再建一本」的宿主入口。
 *
 * 宿主客户端服务 `uiWorkspace.startSession(workspaceId?, { agentPreset })` 是
 * `@deepseek-ai/dsh-client-ui-workspace`（本机 0.4.0-alpha.1）公开的「另开一个会话」能力：
 * 不传工作区时沿用当前/最近的工作区，`agentPreset: "textbook"` 让新会话跑造书模式。
 * 它是可选服务：宿主没有这一个服务时（测试假宿主、旧宿主、无工作区的环境）不走它，
 * 返回 `{ kind: "manual", key }`，由界面给出真正能走的手动步骤，而不是一颗点了不动的键。
 *
 * 本模块不碰当前书：不调用 `book-delete`、不改 registry、不发任何工作台动作。
 */
export const NEW_BOOK_MANUAL_KEY = "newBook.pending.manual";
export const TEXTBOOK_PRESET_ID = "textbook";

/**
 * 请宿主另开一个造书模式会话。
 * @param {{ startSession?: Function }|null|undefined} uiWorkspace 宿主 `ctx.uiWorkspace`（可选）
 * @returns {Promise<{kind: "started"} | {kind: "manual", key: string}>}
 */
export async function startNewBookOnHost(uiWorkspace) {
	if (typeof uiWorkspace?.startSession !== "function") {
		return { kind: "manual", key: NEW_BOOK_MANUAL_KEY };
	}
	try {
		uiWorkspace.startSession(undefined, { agentPreset: TEXTBOOK_PRESET_ID });
		return { kind: "started" };
	} catch {
		return { kind: "manual", key: NEW_BOOK_MANUAL_KEY };
	}
}

/** 一次「再建一本」点击是不是需要把手动步骤露出来。 */
export function newBookNeedsManualHint(result) {
	return result?.kind === "manual" && typeof result?.key === "string" && result.key !== "";
}

/** 手动步骤的文案键；失败与宿主缺席同一句，不编两套。 */
export function newBookManualKeyOf(result) {
	if (newBookNeedsManualHint(result)) return result.key;
	return NEW_BOOK_MANUAL_KEY;
}
