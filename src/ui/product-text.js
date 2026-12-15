/**
 * 产物正文取数拥有者：**产物身份 → rel** 的纯解析器 ＋ **挂载三态** hook。
 *
 * ## 为什么要有这一处（病）
 *
 * 「第 N 章正文在哪一份」在界面里曾有**两个答案**：`chapters-map.js` 按 `workFiles` 找盘上真名，
 * `book-readings.js` 直接按 `chapterRel(n)`（缺省 `new`）读。老契约书上于是「章卡读得到、交付卡字数
 * 落未知」——这是已经发生过的真事故形状。五处取数（`confirm-cards`／`chapters-map`／`goal-cards`／
 * `gold-table`／`book-readings`）还各写一遍 `useState ＋ useEffect ＋ alive ＋ catch`，路径算法与挂载
 * 生命周期都没有归属。
 *
 * ⇒ 本 module 只拥有**两件事**：一个纯函数（身份 → 书夹相对路径）与一个三态 hook（取数生命周期）。
 * **错误怎么显示仍归各卡**：`confirm-cards` 静默、`chapters-map` 错误条、`goal-cards` 吞成空串、
 * `gold-table` 的 `loadError`——两种正当错误策略**逐字保留**，⛔ 不在本 module 统一成一条（那是产品
 * 决定的收窄，不是重构）。
 *
 * ## 继承的不变量（只编码，不重决）
 *
 * 1. **路径的写法只有 `domain-rules` 一份**：`chapterRel`／`productFamilyPathFor`／`sameArtifactRel`
 *    与 `goalDocRel`（`goal-doc-format.js`）是既有出口，本 module ⛔ 不手抄第二份名字。
 * 2. **「该不该读」是 `productOpenMode` 的归属**（ADR-0010 决策 1/2）：本 module 只按它判
 *    「机器产物不发请求」，一个字节都不放宽 `/textbook/file` 的白名单。
 * 3. **`workFiles` 是盘上真名**：清单里那一份与规范名字按产物身份匹配（`sameArtifactRel`），
 *    命中就读**盘上真名**——这正是老契约书「章卡读得到」的那一半。
 *
 * ## 依赖分类（DEEPENING.md）
 *
 * **in-process ＋ 既有 adapter**：`read` 由调用点递（生产＝`ui/artifact-read.js` 的 `readText`／
 * `fetchText`），本 module 不新开网络 seam、不 import 壳。`src/` 根层单文件是界面允许读的
 * 「只读领域规则」（`AGENTS.md`「代码边界」），所以这两条 import 不越过界面层那条闸。
 */

import { useEffect, useState } from "react";
import { goalDocRel } from "../goal-doc-format.js";
import {
	MACHINE_PRODUCT_NO_TEXT_MESSAGE,
	chapterRel,
	productFamilyPathFor,
	productOpenMode,
	sameArtifactRel,
} from "../domain-rules.js";

/** `read` 不是函数时的那一句（发请求之前就判）。 */
const NO_READ_ERROR = "没有可用的产物读取";

/**
 * `contract` 只认两档；缺省与认不出都是 `null`（调用点据此走「先 workFiles、再回退 new」）。
 *
 * @param {unknown} contract
 * @returns {'new'|'legacy'|null}
 */
function normalizeContract(contract) {
	return contract === "legacy" ? "legacy" : contract === "new" ? "new" : null;
}

/**
 * 产物身份 → 书夹相对路径（**纯函数**，可独立 import）。
 *
 * 身份是四型联合（决定 8）：`{kind:'explore'}` ｜ `{kind:'goal', version}` ｜
 * `{kind:'chapter', n}` ｜ `{kind:'rel', rel}`。
 *
 * `chapter` 的取法：先在 `workFiles` 里找与 `chapterRel(n)` **同一件**的那一份（有就用**盘上真名**）；
 * 没有才按 `contract`（`legacy` ⇒ 老名，其余 ⇒ `new`）。`contract` 缺省／认不出时也先看 `workFiles`、
 * 再回退 `'new'`——回退顺序本身就是判据钉住的那条（老契约书靠 `workFiles` 读得到正文）。
 *
 * @param {object|null} identity
 * @param {{contract?: unknown, workFiles?: unknown}} [options]
 * @returns {string} 书夹相对路径
 * @throws {Error} 未知 `kind`／缺 `n`／`version`／`rel` ——调用点写错，不是产物坏
 */
export function resolveProductRel(identity, { contract, workFiles } = {}) {
	if (identity === null || typeof identity !== "object") {
		throw new Error("产物身份缺失——取不到该读哪一份");
	}
	const normalized = normalizeContract(contract);
	if (identity.kind === "chapter") {
		const n = identity.n;
		if (!Number.isSafeInteger(n) || n < 1) {
			throw new Error("产物身份缺章号（chapter.n 要是 1 起的正整数）——取不到该读哪一份");
		}
		// 先认盘上真名（两代名字按产物身份匹配）：老契约书的正文可能还是老名那一份。
		const onDisk = (Array.isArray(workFiles) ? workFiles : []).find((file) =>
			sameArtifactRel(file?.path, chapterRel(n)),
		);
		if (typeof onDisk?.path === "string" && onDisk.path !== "") return onDisk.path;
		return chapterRel(n, normalized === "legacy" ? "legacy" : "new");
	}
	if (identity.kind === "explore") {
		// 探查报告没有第二代名字（探查报告那一族两档同路径）；这里仍走族声明出口，不手抄第二份。
		return productFamilyPathFor("探查报告", { contract: normalized ?? "legacy" });
	}
	if (identity.kind === "goal") {
		const version = identity.version;
		if (!Number.isSafeInteger(version) || version < 1) {
			throw new Error("产物身份缺版本号（goal.version 要是 1 起的正整数）——取不到该读哪一份");
		}
		return goalDocRel(version);
	}
	if (identity.kind === "rel") {
		// `rel` 只给数据来的路径（如 `goldDrafts[].path`）：原样返回，不认 contract、不猜盘上真名。
		if (typeof identity.rel !== "string" || identity.rel.trim() === "") {
			throw new Error("产物身份缺路径（rel.rel 要是非空的书夹相对路径）——取不到该读哪一份");
		}
		return identity.rel;
	}
	throw new Error(`未知的产物身份「${String(identity.kind)}」——取不到该读哪一份`);
}

/** 给卡直接显示的原文：`Error` 取 `.message`（与各卡 `String(err.message)` 的既有写法同一个值）。 */
function messageOf(error) {
	return error instanceof Error ? error.message : String(error);
}

/**
 * 产物正文的**挂载三态**（决定 7／10／11）。
 *
 * 返回 `{status:'loading'|'ready'|'failed', text, error}`：
 * - 解析抛错 ⇒ `failed`（不让整卡崩）；`read` 不是函数 ⇒ `failed`（发请求之前就判）；
 * - 解析出 `rel` 后 `productOpenMode(rel) !== 'preview'` ⇒ 直接 `failed`（`error` 记「机器产物」），
 *   **不调 `read`**（决定 10：必然 403 的请求一个都不发）；
 * - `cache?.get(rel)` 有值（可选 `Map`，键为 `rel`）⇒ 立刻 `ready`，**不再发请求**（决定 11）；
 * - 否则首帧 `loading`，effect 里 `read(rel)`：成功 ⇒ `ready` ＋ `cache?.set(rel, text)`；失败 ⇒
 *   `failed` ＋ `error`；卸载后不 setState。
 *
 * ⚠️ 同一个 `rel` 在**一次挂载**里只取一次：解析结果没变时不会重发（重取口径归调用方重挂／显式刷新）。
 * 这条与 `gold-table` 原来那本 `texts` 表的「换页签命中缓存不重取」同形，只是把去重键从路径字面量
 * 换成了本 module 解析出来的 `rel`。
 *
 * @param {object} [input]
 * @param {object|null} [input.identity] 四型联合之一（见 {@link resolveProductRel}）
 * @param {unknown} [input.contract] 本书签名（`shapeReport?.contract`）
 * @param {unknown} [input.workFiles] 盘上产物清单（`workFiles`）
 * @param {Function} [input.read] 产物读取（生产＝`readText`／`fetchText`）
 * @param {Map<string,string>} [input.cache] 可选缓存（键为 `rel`），命中即 `ready`
 * @returns {{status: 'loading'|'ready'|'failed', text: string|null, error: string|null}}
 */
export function useProductText({ identity, contract, workFiles, read, cache } = {}) {
	const [settled, setSettled] = useState(null);

	let rel = null;
	let resolutionError = null;
	try {
		rel = resolveProductRel(identity, { contract, workFiles });
	} catch (error) {
		resolutionError = messageOf(error);
	}

	let presentation;
	if (resolutionError !== null) {
		presentation = { status: "failed", text: null, error: resolutionError };
	} else if (settled !== null && settled.rel === rel) {
		presentation = { status: settled.status, text: settled.text, error: settled.error };
	} else if (productOpenMode(rel) !== "preview") {
		presentation = { status: "failed", text: null, error: MACHINE_PRODUCT_NO_TEXT_MESSAGE };
	} else if (typeof read !== "function") {
		presentation = { status: "failed", text: null, error: NO_READ_ERROR };
	} else {
		const cached = cache !== null && cache !== undefined && typeof cache.get === "function"
			? cache.get(rel)
			: undefined;
		presentation = cached !== undefined && cached !== null
			? { status: "ready", text: cached, error: null }
			: { status: "loading", text: null, error: null };
	}

	const { status } = presentation;
	// 解析结果换了 ⇒ 把上一次的落定值忘掉：同一个 `rel` 下次再被选中时会重新取一次
	// （与迁移前各卡「每次展开／换页签都会取」的行为一致；去重仍由可选的 `cache` 承担）。
	const staleSettled = settled !== null && settled.rel !== rel;

	useEffect(() => {
		if (staleSettled) setSettled(null);
	}, [staleSettled]);

	useEffect(() => {
		if (status !== "loading") return undefined;
		let alive = true;
		Promise.resolve()
			.then(() => read(rel))
			.then((text) => {
				if (!alive) return;
				if (cache !== null && cache !== undefined && typeof cache.set === "function") {
					cache.set(rel, text);
				}
				setSettled({ rel, status: "ready", text: text ?? null, error: null });
			})
			.catch((error) => {
				if (!alive) return;
				setSettled({ rel, status: "failed", text: null, error: messageOf(error) });
			});
		return () => {
			alive = false;
		};
	}, [status, rel, read, cache]);

	return presentation;
}
