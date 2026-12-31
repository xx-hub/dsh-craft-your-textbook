/**
 * 交材料卡：材料清单、声明、开始转换；每份可按需补传／换一份／拿掉
 * （拿掉就地二次确认，第一下不发请求）。进入读材料后的锁定说明在全书材料详情。
 */
import { createElement, useState } from "react";
import { copyText } from "../copy.js";
import { S } from "./styles.js";
import { TOKENS } from "./tokens.js";
import {
	NowButton,
	NowButtonRow,
	NowCard,
	NowConfirm,
	NowErrorText,
	NowFact,
} from "./now-parts.js";
import { materialFormatAccept } from "../domain-rules.js";
import { materialCountsOf, materialRowsOf } from "./now-model.js";
import { isDemoBook } from "./view-rules.js";

const STATUS_KEY = Object.freeze({
	pending: "materials.status.notStarted",
	converting: "materials.status.converting",
	ok: "materials.status.done",
	failed: "materials.status.failed",
});

export function NowMaterialsCard(props) {
	const { meta, bag = {}, actions = {}, postAction, busy = false } = props;
	const rows = materialRowsOf(meta);
	const counts = materialCountsOf(rows);
	const [agree, setAgree] = useState(meta?.materialDeclaration != null);
	const [uploading, setUploading] = useState(false);
	const [error, setError] = useState(null);
	const [confirming, setConfirming] = useState(null);
	const demo = isDemoBook(meta);
	const post = bag.postAction ?? postAction;
	const onUpload = typeof bag.onUpload === "function" ? bag.onUpload : null;
	const onReplace = typeof bag.onReplaceSource === "function" ? bag.onReplaceSource : null;
	const onRemove =
		typeof bag.onRemoveSource === "function"
			? bag.onRemoveSource
			: (file) => post?.({ action: "source-remove", file });
	const onConvert =
		typeof bag.onConvert === "function" ? bag.onConvert : () => post?.({ action: "convert-start" });
	const onDemoNext = typeof bag.onDemoNext === "function" ? bag.onDemoNext : actions.onDemoNext;
	const converting = meta?.converting === true;

	const pickFiles = (files) => {
		if (onUpload === null) return;
		setError(null);
		setUploading(true);
		void Promise.all(
			files.map((file) =>
				Promise.resolve(onUpload(file, null, agree === true)).catch((err) => {
					setError(String(err instanceof Error ? err.message : err));
				}),
			),
		).finally(() => setUploading(false));
	};

	const replaceFile = (source, file) => {
		if (onReplace === null) return;
		setError(null);
		setUploading(true);
		void Promise.resolve(onReplace(file, source))
			.catch((err) => {
				setError(String(err instanceof Error ? err.message : err));
			})
			.finally(() => setUploading(false));
	};

	const confirmRemove = (row) => {
		setError(null);
		void Promise.resolve(onRemove?.(row.file))
			.then(() => setConfirming(null))
			.catch((err) => setError(String(err instanceof Error ? err.message : err)));
	};

	const facts =
		counts.total === 0
			? copyText("materials.empty.hint")
			: copyText("materials.fact.progress", { done: counts.done, total: counts.total });

	const disabledReason =
		!agree && !demo
			? "materials.error.needDeclaration"
			: counts.total === 0 && !demo
				? "materials.error.needFiles"
				: null;

	return createElement(
		NowCard,
		{
			card: "materials",
			question: copyText("materials.action.prompt"),
			facts,
		},
		counts.total === 0
			? createElement(NowFact, null, copyText("materials.empty.title"))
			: rows.map((row) =>
					createElement(
						"div",
						{
							key: `${row.file}-${row.index}`,
							"data-now-material": row.file,
							style: {
								padding: `${TOKENS.space[6]}px 0`,
								borderTop: `1px solid ${TOKENS.color.border.hairline}`,
							},
						},
						createElement(
							"div",
							{ style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
							createElement("span", { style: { fontWeight: TOKENS.weight.semibold } }, row.file),
							createElement(
								"span",
								{ style: { fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.strong } },
								copyText(STATUS_KEY[row.state] ?? "materials.status.notStarted"),
							),
						),
						row.state === "failed"
							? createElement(NowFact, null, copyText("materials.error.failed"))
							: null,
						!demo
							? createElement(
									NowButtonRow,
									null,
									row.state === "failed"
										? NowFileButton({
												label: copyText("common.action.reupload"),
												disabled: onReplace === null || busy || uploading,
												onPick: (file) => replaceFile(row.source, file),
											})
										: null,
									NowFileButton({
										label: copyText("materials.action.replace"),
										disabled: onReplace === null || busy || uploading,
										onPick: (file) => replaceFile(row.source, file),
									}),
									createElement(NowButton, {
										"data-wb": "link",
										label: copyText("materials.action.remove"),
										kind: "link",
										disabled: busy || uploading,
										onClick: () =>
											setConfirming((now) => (now === row.file ? null : row.file)),
									}),
								)
							: null,
						confirming === row.file
							? createElement(NowConfirm, {
									consequence: copyText("materials.confirm.remove"),
									confirmLabel: copyText("materials.confirm.removeOk"),
									confirmKind: "secondary",
									busy: busy || uploading,
									onConfirm: () => confirmRemove(row),
									retreatLabel: copyText("common.action.stay"),
									onRetreat: () => setConfirming(null),
								})
							: null,
					),
				),
		counts.failed > 0
			? createElement(
					NowFact,
					null,
					copyText("materials.fact.failedCount", { n: counts.failed }),
				)
			: null,
		demo
			? null
			: createElement(
					"label",
					{ style: S.checkItem },
					createElement("input", {
						"aria-invalid": undefined,
						type: "checkbox",
						checked: agree,
						onChange: (event) => setAgree(event.target.checked),
						"data-wb": "check",
					}),
					` ${copyText("materials.fact.declaration")}`,
				),
		demo
			? null
			: NowFileButton({
					label: copyText("materials.action.add"),
					disabled: !agree || uploading || busy,
					multiple: true,
					onPick: (files) => pickFiles(files),
				}),
		disabledReason === null
			? null
			: createElement(NowFact, null, copyText(disabledReason)),
		error !== null ? createElement(NowErrorText, null, error) : null,
		!demo && typeof actions?.onOpenSettings === "function"
			? createElement(
					NowButtonRow,
					null,
					createElement(NowButton, {
						"data-wb": "link",
						label: copyText("error.action.settings"),
						kind: "link",
						onClick: () => actions.onOpenSettings(),
						attrs: { "data-now-open-settings": "1" },
					}),
				)
			: null,
		createElement(
			NowButtonRow,
			null,
			demo
				? onDemoNext === undefined || onDemoNext === null
					? null
					: createElement(NowButton, {
							"data-wb": "btn-primary",
							label: copyText("materials.action.demoNext"),
							kind: "primary",
							onClick: onDemoNext,
							disabled: busy,
						})
				: createElement(NowButton, {
						"data-wb": "btn-primary",
						label: copyText("materials.action.startConvert"),
						kind: "primary",
						onClick: onConvert,
						disabled: busy || uploading || converting || !agree || counts.total === 0,
					}),
		),
	);
}

/**
 * 文件选择器外观的键（label 包着隐藏的原生 file input）。
 * 用户可见文字只来自调用方传入的 copy。
 */
export function NowFileButton(props) {
	const { label, onPick, disabled = false, multiple = false } = props;
	return createElement(
		"label",
		{
			style: {
				...S.ghostBtn(false),
				display: "inline-block",
				...(disabled ? { opacity: TOKENS.opacity.muted, cursor: "not-allowed" } : {}),
			},
			"data-now-file-pick": "1",
		},
		label,
		createElement("input", {
			"aria-invalid": undefined,
			"data-wb": "input",
			type: "file",
			accept: materialFormatAccept(),
			multiple,
			disabled,
			style: { display: "none" },
			onChange: (event) => {
				const files = Array.from(event.target.files ?? []);
				event.target.value = "";
				if (files.length > 0) onPick(multiple ? files : files[0]);
			},
		}),
	);
}
