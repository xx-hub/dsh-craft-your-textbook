/**
 * 「过程记录」入口的内容。
 *
 * 两层：
 *  - 人话步骤：按发生顺序，时间、产物打开入口、检查记录对账、未验／已声明免验的读数；
 *  - 机器诊断：点开才见，保留原始字段与报错原文。
 * 只读：不发任何书级动作；打开产物只走右栏预览。
 */
import { createElement, useMemo, useState } from "react";
import { copyText } from "../copy.js";
import { TOKENS } from "./tokens.js";
import { S } from "./styles.js";
import { formatTime } from "./rules.js";
import { auditReadoutsOf, bookContextOf, skippedReadoutsOf } from "./book-map.js";
import { humanRowsOf } from "./record-log.js";

function openButton(rel, label, actions) {
  if (typeof rel !== "string" || rel === "" || typeof actions?.openInSidebar !== "function") return null;
  return createElement(
    "button",
    {
      type: "button",
      style: S.smallLink,
      onClick: () => actions.openInSidebar(rel),
      "data-wb": "link",
      "data-record-open": rel,
    },
    label,
  );
}

/**
 * @param {{
 *   meta?: object|null, events?: unknown[], book?: object, postAction?: Function,
 *   cardView?: object, actions?: object, onBackToNow?: Function|null,
 * }} props
 */
export function RecordPane(props) {
  const { meta = null, events = [], book = null, onBackToNow = null } = props;
  const [diagnosticsOpen, setDiagnosticsOpen] = useState(false);
  const bookCtx = useMemo(() => bookContextOf(book), [book]);
  const effectiveMeta = meta ?? book?.core?.data?.meta ?? null;
  const effectiveEvents = Array.isArray(events) && events.length > 0
    ? events
    : (bookCtx.coreData?.events ?? []);
  const actions = props.actions ?? {};
  const coreError = book?.core?.status === "error" && effectiveEvents.length === 0;
  const humanRows = useMemo(
    () => humanRowsOf(effectiveEvents, { meta: effectiveMeta, workFiles: bookCtx.workFiles }),
    [effectiveEvents, effectiveMeta, bookCtx],
  );
  const auditRows = useMemo(
    () => auditReadoutsOf({ meta: effectiveMeta, coreData: bookCtx.coreData, processSegs: bookCtx.processSegs }),
    [effectiveMeta, bookCtx],
  );
  const skipped = useMemo(() => skippedReadoutsOf(effectiveMeta), [effectiveMeta]);

  return createElement(
    "section",
    { "data-shell-pane": "record" },
    onBackToNow === null || typeof onBackToNow !== "function"
      ? null
      : createElement(
          "button",
          {
            type: "button",
            style: { ...S.smallLink, display: "inline-block", marginBottom: TOKENS.space[8] },
            onClick: onBackToNow,
            "data-wb": "link",
            "data-record-back": "now",
          },
          `← ${copyText("nav.action.now")}`,
        ),
    createElement(
      "p",
      { style: { ...S.hint, margin: `0 0 ${TOKENS.space[8]}px` } },
      copyText("record.pending.onlyRead"),
    ),
    coreError
      ? createElement(
          "div",
          { style: S.card },
          createElement("p", { style: { margin: 0 } }, copyText("record.error.unreadable")),
        )
      : createElement(
          "div",
          null,
          createElement(
            "div",
            { "data-record-human": "1", style: S.card },
            createElement(
              "h2",
              { style: { fontSize: TOKENS.type.body, margin: `0 0 ${TOKENS.space[8]}px` } },
              copyText("record.fact.humanTitle"),
            ),
            auditRows.length > 0 || skipped.length > 0
              ? createElement(
                  "ul",
                  { "data-record-readouts": "1", style: { margin: `0 0 ${TOKENS.space[8]}px`, paddingLeft: TOKENS.space[16] } },
                  ...auditRows.map((row) =>
                    createElement(
                      "li",
                      { key: `audit-${row.n}`, "data-record-audit": row.n, style: { marginBottom: TOKENS.space[4] } },
                      copyText(row.copyKey, { n: row.n }),
                    ),
                  ),
                  ...skipped.map((entry, index) =>
                    createElement(
                      "li",
                      { key: `skip-${index}`, "data-record-skip": entry.kind, style: { marginBottom: TOKENS.space[4] } },
                      copyText(
                        entry.kind === "afk"
                          ? "record.fact.autoWaived"
                          : entry.kind === "user"
                            ? "record.fact.waivedStep"
                            : "gate.confirm.skip",
                      ),
                      entry.label === "" ? null : createElement("span", null, ` ${entry.label}`),
                    ),
                  ),
                )
              : null,
            humanRows.length === 0
              ? createElement(
                  "div",
                  { "data-record-empty": "1" },
                  createElement("strong", null, copyText("record.empty.title")),
                  createElement(
                    "p",
                    { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } },
                    copyText("record.empty.hint"),
                  ),
                )
              : createElement(
                  "ol",
                  { "data-record-steps": "1", style: { margin: 0, paddingLeft: TOKENS.space[16] } },
                  ...humanRows.map((row, index) =>
                    createElement(
                      "li",
                      { key: `${row.event.seq ?? index}-${index}`, "data-record-step": "1", style: { marginBottom: TOKENS.space[8] } },
                      createElement(
                        "div",
                        { style: { display: "flex", gap: TOKENS.space[8], alignItems: "baseline", flexWrap: "wrap" } },
                        row.time === null
                          ? null
                          : createElement("time", { style: { ...S.hint, margin: 0 } }, formatTime(row.time)),
                        createElement("span", { style: { whiteSpace: "pre-line" } }, row.text),
                        openButton(row.artifact?.path, copyText("chapters.action.open"), actions),
                      ),
                    ),
                  ),
                ),
          ),
          createElement(
            "div",
            { "data-record-diagnostics-toggle": "1", style: { marginTop: TOKENS.space[10] } },
            createElement(
              "button",
              {
                type: "button",
                style: S.smallLink,
                onClick: () => setDiagnosticsOpen((open) => !open),
                "aria-expanded": diagnosticsOpen,
                "data-wb": "link",
              },
              copyText("record.action.openDiagnostics"),
            ),
          ),
          diagnosticsOpen
            ? createElement(
                "div",
                { "data-record-diagnostics": "1", style: { ...S.card, marginTop: TOKENS.space[8] } },
                createElement(
                  "h2",
                  { style: { fontSize: TOKENS.type.body, margin: `0 0 ${TOKENS.space[6]}px` } },
                  copyText("record.fact.diagnosticsTitle"),
                ),
                createElement("p", { style: { ...S.hint, margin: `0 0 ${TOKENS.space[8]}px` } }, copyText("record.fact.diagnostics")),
                createElement(
                  "pre",
                  {
                    style: {
                      margin: 0,
                      whiteSpace: "pre-line",
                      wordBreak: "break-all",
                      fontSize: TOKENS.type.meta,
                    },
                  },
                  JSON.stringify(effectiveEvents, null, 2),
                ),
              )
            : null,
        ),
  );
}
