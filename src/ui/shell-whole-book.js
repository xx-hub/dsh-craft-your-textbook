/**
 * 「全书」入口：四组部件、部件详情与页底书级动作。
 *
 * - 只读地图：每行一个部件（名字＋状态＋入口），点行进详情；详情顶上「返回全书」。
 * - 决定键（拍板、都过了、收下）不在本文件；这里只有部件自己的动作：
 *   打开预览、写／撤回／重新打开意见、定点修改、读者情况问卷、加章（对 AI 说）、
 *   再建一本（入口；真路径归 06）与取消这本书（二次确认）。
 * - 书名／给谁用／学完能做到什么 在页首；四组各组用概念模型的对象状态词；章走 12-28 表。
 */
import { createElement, useEffect, useMemo, useState } from "react";
import { copyText } from "../copy.js";
import { TOKENS } from "./tokens.js";
import { S } from "./styles.js";
import { useProductText } from "./product-text.js";
import { NowButton, NowButtonRow } from "./now-parts.js";
import { NowWaiveChoices } from "./now-waive-choices.js";
import { isDemoBook } from "./view-rules.js";
import { readGoalDoc } from "../goal-doc-format.js";
import { parseKnowledgeMap } from "./machine-product-folds.js";
import {
  KnowledgeGraphBackfillBody,
  KnowledgeGraphBackfillKey,
  graphIsBackfilled,
} from "./knowledge-graph-backfill.js";
import { KnowledgeGraphView } from "./knowledge-graph-map.js";
import { ReaderBoundaryBackfillBlock, readerBoundaryBackfillEntry } from "./reader-boundary-backfill.js";
import { reviewText } from "./rules.js";
import { EXPLORE_CONFIRM_ANSWERERS } from "../explore-confirm-contract.js";
import {
  READER_QUESTIONNAIRE_ISSUED_REL,
  exclusionKeysOf,
  finalAuditSummaryRel,
  liveExclusionsOf,
  parseExclusionsDocument,
  productFamilyPath,
  productFamilyPathFor,
  sameArtifactRel,
} from "../domain-rules.js";
import {
  bookContextOf,
  bookIdentityOf,
  chapterOpenRelOf,
  chapterProgressOf,
  chapterRowsOf,
  finalChecksOf,
  finalStatusKeyOf,
  goalsStatusKeyOf,
  materialRowsOf,
  materialsLockedOf,
  materialsSummaryKeyOf,
  outlineChaptersOf,
  outlineStatusKeyOf,
  planRowsOf,
  planSummaryStatusKeyOf,
  questionnaireStatusKeyOf,
  reportStatusKeyOf,
} from "./book-map.js";
import { formatTime } from "./rules.js";

const PART_IDS = Object.freeze([
  "materials",
  "report",
  "questionnaire",
  "goals",
  "plans",
  "outline",
  "chapters",
  "finalBook",
]);

const GROUPS = Object.freeze([
  Object.freeze({
    key: "what",
    labelKey: "wholeBook.fact.sectionWhat",
    parts: Object.freeze(["materials", "report", "questionnaire", "goals"]),
  }),
  Object.freeze({
    key: "plan",
    labelKey: "wholeBook.fact.sectionPlan",
    parts: Object.freeze(["plans", "outline"]),
  }),
  Object.freeze({
    key: "review",
    labelKey: "wholeBook.fact.sectionReview",
    parts: Object.freeze(["chapters"]),
  }),
  Object.freeze({
    key: "after",
    labelKey: "wholeBook.fact.sectionAfter",
    parts: Object.freeze(["finalBook"]),
  }),
]);

const PART_NAME_KEY = Object.freeze({
  materials: "part.action.materials",
  report: "part.action.report",
  questionnaire: "part.action.questionnaire",
  goals: "part.action.goals",
  plans: "part.action.plans",
  outline: "part.action.outline",
  chapters: "part.action.chapters",
  finalBook: "part.action.finalBook",
});

function normalizePart(value) {
  if (value === "final") return "finalBook";
  return PART_IDS.includes(value) ? value : null;
}

function segmentOf(processSegs, key) {
  if (!Array.isArray(processSegs)) return null;
  return processSegs.find((segment) => segment?.key === key) ?? null;
}

function openLink(rel, label, actions) {
  if (typeof rel !== "string" || rel === "" || typeof actions?.openInSidebar !== "function") return null;
  return createElement(
    "button",
    {
      type: "button",
      style: S.smallLink,
      onClick: () => actions.openInSidebar(rel),
      "data-wb": "link",
      "data-whole-open": rel,
    },
    label,
  );
}

function backButton(onBack) {
  return createElement(
    "button",
    { type: "button", style: S.smallLink, onClick: onBack, "data-wb": "link", "data-whole-back": "1" },
    copyText("wholeBook.action.back"),
  );
}

function detailHead(part, onBack) {
  return createElement(
    "div",
    { "data-whole-detail-head": part, style: { marginBottom: TOKENS.space[8] } },
    backButton(onBack),
  );
}

/** 定点修改的小块：能改时折叠展开；最近一次改这里时给撤销或关闭原因。 */
function DeepModifySection(props) {
  const { segmentKey, canModify, meta, busy = false, postAction } = props;
  const last = meta?.lastDeepModify ?? null;
  const onThis = last !== null && last.segment === segmentKey;
  const [open, setOpen] = useState(onThis);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const inWindow = last !== null && Date.now() - last.at <= 10 * 60 * 1000;
  const ledgerAdvanced = last !== null && (meta?.eventCount ?? 0) !== last.eventCountAfter;
  const undoable = onThis && inWindow && !ledgerAdvanced;
  const undoClosed = onThis && inWindow && ledgerAdvanced;
  const demo = isDemoBook(meta);
  const pausedOrIdle = meta?.pause != null || (meta?.status !== "running" && meta?.status !== "active" && meta?.pendingStage == null);
  const canStart = canModify === true && !demo && pausedOrIdle && typeof postAction === "function";
  if (!onThis && !canStart) return null;
  const redoing =
    meta?.status === "running" &&
    meta?.deepRedoNote !== null &&
    typeof meta?.deepRedoNote === "object" &&
    meta.deepRedoNote.segment === segmentKey;
  const submit = async () => {
    if (!canStart || note.trim() === "" || typeof postAction !== "function") return;
    setSubmitting(true);
    try {
      await postAction({ action: "deep-modify", segment: segmentKey, note: note.trim() });
      setNote("");
      setOpen(false);
    } finally {
      setSubmitting(false);
    }
  };
  return createElement(
    "div",
    { "data-deep-modify": segmentKey, style: { ...S.subCard } },
    createElement(
      "button",
      {
        type: "button",
        style: S.smallLink,
        onClick: () => setOpen((value) => !value),
        "aria-expanded": open,
        "data-wb": "link",
      },
      copyText("deepModify.fact.title"),
    ),
    redoing
      ? createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("deepModify.pending.doing"))
      : null,
    open
      ? createElement(
          "div",
          { "data-deep-modify-open": "1", style: { marginTop: TOKENS.space[6] } },
          createElement(
            "p",
            { style: { ...S.hint, margin: `0 0 ${TOKENS.space[4]}px` } },
            copyText("deepModify.fact.effect"),
          ),
          canStart
            ? createElement(
                "div",
                null,
                createElement("textarea", {
                  "aria-invalid": undefined,
                  style: S.textarea,
                  placeholder: copyText("deepModify.error.noTarget"),
                  value: note,
                  onChange: (event) => setNote(event.target.value),
                  "data-wb": "input",
                }),
                createElement(
                  "div",
                  { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
                  createElement(
                    "button",
                    {
                      type: "button",
                      style: S.smallLink,
                      disabled: busy || submitting || note.trim() === "",
                      onClick: submit,
                      "data-wb": "btn-secondary",
                    },
                    copyText("deepModify.action.submit"),
                  ),
                  createElement(
                    "button",
                    {
                      type: "button",
                      style: S.smallLink,
                      onClick: () => {
                        setNote("");
                        setOpen(false);
                      },
                      "data-wb": "link",
                    },
                    copyText("deepModify.action.cancel"),
                  ),
                ),
              )
            : null,
          undoable
            ? createElement(
                "button",
                {
                  type: "button",
                  style: S.smallLink,
                  disabled: busy || typeof postAction !== "function",
                  onClick: () => {
                    if (typeof postAction === "function") void postAction({ action: "deep-undo" });
                  },
                  "data-wb": "link",
                },
                copyText("deepModify.action.undo"),
              )
            : null,
          undoClosed || (onThis && !inWindow)
            ? createElement(
                "p",
                { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } },
                copyText("deepModify.error.tooLate"),
              )
            : null,
        )
      : null,
  );
}

function MaterialsDetail(props) {
  const { meta, actions, onBack } = props;
  const rows = materialRowsOf(meta);
  const locked = materialsLockedOf(meta);
  return createElement(
    "div",
    { "data-whole-detail": "materials" },
    detailHead("materials", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.materials")),
    locked
      ? createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[8]}px` } }, copyText("materials.pending.locked"))
      : null,
    rows.length === 0
      ? createElement(
          "div",
          { style: S.card },
          createElement("p", { style: { margin: 0 } }, copyText("materials.empty.title")),
          createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("materials.empty.hint")),
        )
      : createElement(
          "ul",
          { "data-whole-materials": "1", style: { listStyle: "none", padding: 0, margin: 0 } },
          ...rows.map((row, index) =>
            createElement(
              "li",
              { key: `${row.file}-${index}`, style: { ...S.card, padding: TOKENS.space[8] } },
              createElement(
                "div",
                { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "center" } },
                createElement("strong", null, row.file),
                row.role === null ? null : createElement("span", { style: { ...S.hint, margin: 0 } }, row.role),
                createElement("span", { "data-material-status": row.statusKey }, copyText(row.statusKey)),
                openLink(row.originalRel, copyText("materials.action.open"), actions),
                openLink(row.convertedRel, copyText("materials.action.openConverted"), actions),
              ),
            ),
          ),
        ),
  );
}

function ReportDetail(props) {
  const { meta, coreData, workFiles, actions, onBack, processSegs, graphDropped = [], onGraphVerdict = null } = props;
  const knowledgeMapText = typeof coreData?.knowledgeMap === "string" ? coreData.knowledgeMap : null;
  const chapterStatus = Array.isArray(coreData?.chapterStatus) ? coreData.chapterStatus : [];
  const report = useProductText({
    identity: { kind: "explore" },
    workFiles,
    read: actions?.readArtifact,
  });
  const knowledgeMap = parseKnowledgeMap(coreData?.knowledgeMap ?? "");
  const graph = knowledgeMap?.graph ?? null;
  const cards = graph?.cards ?? [];
  const edges = graph?.edges ?? [];
  const byKey = new Map(cards.map((card) => [card.key, card]));
  const exclusions = parseExclusionsDocument(coreData?.knowledgeMapExclusions ?? null);
  const exclusionSplit = liveExclusionsOf(exclusions.items, cards);
  const droppedKeys = [
    ...new Set([
      ...exclusionKeysOf({ items: exclusionSplit.live }),
      ...(Array.isArray(graphDropped) ? graphDropped : []),
    ]),
  ];
  const statusKey = reportStatusKeyOf(meta);
  const reportExists =
    meta?.exploreConfirmed === true ||
    (Array.isArray(workFiles) && workFiles.some((file) => String(file?.path ?? "").endsWith("explore.md")));
  const exploreSeg = segmentOf(processSegs, "explore");
  const onBackfill =
    typeof actions?.postAction === "function"
      ? () => actions.postAction({ action: "knowledge-graph-backfill" })
      : undefined;
  const onVerdict = async (key, verdict, reason) => {
    if (typeof onGraphVerdict === "function") return onGraphVerdict(key, verdict, reason);
    if (typeof actions?.postAction !== "function") return false;
    const json = await actions.postAction({
      action: "graph-opinion",
      key,
      verdict,
      ...(typeof reason === "string" && reason !== "" ? { reason } : {}),
    });
    return json !== null;
  };
  const rbbVisible = readerBoundaryBackfillEntry({
    meta,
    knowledgeMapText,
    chapterStatus,
    processSegs,
  }).show;
  const interactiveGraph =
    graph !== null &&
    meta?.status === "awaiting-explore" &&
    meta?.exploreConfirmed !== true &&
    !graphIsBackfilled(meta) &&
    !rbbVisible;
  return createElement(
    "div",
    { "data-whole-detail": "report" },
    detailHead("report", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.report")),
    statusKey === null ? null : createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText(statusKey)),
    reportExists ? openLink(productFamilyPath("探查报告"), copyText("report.action.open"), actions) : null,
    createElement(
      "div",
      { style: { marginTop: TOKENS.space[8] } },
      createElement("h3", { style: { fontSize: TOKENS.type.body, margin: `0 0 ${TOKENS.space[4]}px` } }, copyText("report.fact.body")),
      report.status === "ready"
        ? createElement("pre", { style: { margin: 0, fontFamily: "inherit" } }, report.text ?? "")
        : report.status === "failed"
          ? createElement("p", { style: { ...S.hint, margin: 0 } }, copyText("report.empty.title"))
          : null,
      reportExists === false && report.status !== "loading"
        ? createElement("p", { style: { ...S.hint, margin: 0 } }, copyText("report.empty.hint"))
        : null,
    ),
    createElement(
      "div",
      { "data-whole-knowledge-map": "1", style: { marginTop: TOKENS.space[10], ...S.subCard } },
      createElement(
        "div",
        { style: { display: "flex", gap: TOKENS.space[10], alignItems: "center", flexWrap: "wrap", margin: `0 0 ${TOKENS.space[4]}px` } },
        createElement("h3", { style: { fontSize: TOKENS.type.body, margin: 0 } }, copyText("report.fact.graphTitle")),
        createElement(KnowledgeGraphBackfillKey, {
          meta,
          knowledgeMapText,
          onBackfill,
        }),
      ),
      graph === null
        ? createElement("p", { style: { ...S.hint, margin: 0 } }, copyText("report.empty.graph"))
        : createElement(
            "div",
            null,
            createElement(
              "p",
              { style: { ...S.hint, margin: `0 0 ${TOKENS.space[6]}px` } },
              copyText("report.fact.knowledgePoints", { count: cards.length }),
              " ",
              copyText("report.fact.edges", { count: edges.length }),
            ),
            createElement(
              "ul",
              { style: { display: "flex", flexWrap: "wrap", gap: TOKENS.space[6], listStyle: "none", padding: 0, margin: `0 0 ${TOKENS.space[6]}px` } },
              ...cards.map((card) =>
                createElement(
                  "li",
                  {
                    key: card.key,
                    "data-knowledge-point": card.key,
                    style: { border: `1px solid ${TOKENS.color.border.hairline}`, borderRadius: TOKENS.radius[8], padding: `${TOKENS.space[2]}px ${TOKENS.space[6]}px` },
                  },
                  String(card.name ?? ""),
                ),
              ),
            ),
            edges.length === 0
              ? null
              : createElement(
                  "ul",
                  { "data-knowledge-edges": "1", style: { margin: 0, paddingLeft: TOKENS.space[16] } },
                  ...edges.map((edge, index) => {
                    const from = byKey.get(edge.from);
                    const to = byKey.get(edge.to);
                    if (from === undefined || to === undefined) return null;
                    return createElement(
                      "li",
                      { key: `${edge.from}-${edge.to}-${index}` },
                      copyText("report.fact.connection", { from: String(from.name ?? ""), to: String(to.name ?? "") }),
                    );
                  }),
                ),
          ),
    ),
    interactiveGraph
      ? createElement(
          "div",
          { "data-whole-interactive-graph": "1", style: { marginTop: TOKENS.space[8] } },
          createElement(KnowledgeGraphView, {
            cards,
            edges,
            dropped: droppedKeys,
            onVerdict,
            busy: props.busy,
          }),
        )
      : null,
    createElement(KnowledgeGraphBackfillBody, { meta, knowledgeMapText }),
    createElement(ReaderBoundaryBackfillBlock, {
      meta,
      knowledgeMapText,
      knowledgeMapExclusions: coreData?.knowledgeMapExclusions ?? null,
      chapterStatus,
      processSegs,
      graphDropped: Array.isArray(graphDropped) ? graphDropped : [],
      onVerdict,
    }),
    createElement(DeepModifySection, {
      segmentKey: "explore",
      canModify: exploreSeg?.canDeepModify === true,
      meta,
      busy: props.busy,
      postAction: actions?.postAction,
    }),
  );
}

function GoalsDetail(props) {
  const { meta, workFiles, actions, onBack } = props;
  const version = Number(meta?.goalDocVersion);
  const goalDoc = useProductText({
    identity: { kind: "goal", version: Number.isSafeInteger(version) && version >= 1 ? version : 0 },
    workFiles,
    read: actions?.readArtifact,
  });
  const items = goalDoc.status === "ready" ? readGoalDoc(goalDoc.text ?? "") : [];
  const statusKey = goalsStatusKeyOf(meta);
  return createElement(
    "div",
    { "data-whole-detail": "goals" },
    detailHead("goals", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.goals")),
    statusKey === null ? null : createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText(statusKey)),
    items.length === 0
      ? createElement(
          "div",
          { style: S.card },
          createElement("p", { style: { margin: 0 } }, copyText("goals.empty.title")),
        )
      : createElement(
          "ol",
          { "data-whole-goals": "1" },
          ...items.map((item, index) => createElement("li", { key: `${index}-${item}` }, item)),
        ),
  );
}

function PlansDetail(props) {
  const { meta, coreData, actions, onBack, processSegs } = props;
  const planRows = useMemo(() => planRowsOf(coreData?.events ?? []), [coreData]);
  return createElement(
    "div",
    { "data-whole-detail": "plans" },
    detailHead("plans", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.plans")),
    ...planRows.map((row) => {
      const seg = segmentOf(processSegs, `gate-${row.gate}`);
      return createElement(
        "div",
        { key: row.gate, "data-plan-row": row.gate, style: { ...S.card, padding: TOKENS.space[8] } },
        createElement(
          "div",
          { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "baseline" } },
          createElement("strong", null, copyText(row.nameKey)),
          row.statusKey === null ? null : createElement("span", null, copyText(row.statusKey)),
          row.version === null ? null : createElement("span", { style: { ...S.hint, margin: 0 } }, copyText("gold.fact.version", { version: row.version })),
          openLink(row.rel, copyText("gate.action.open"), actions),
        ),
        row.title === null ? null : createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, row.title),
        createElement(DeepModifySection, {
          segmentKey: `gate-${row.gate}`,
          canModify: seg?.canDeepModify === true,
          meta,
          busy: props.busy,
          postAction: actions?.postAction,
        }),
      );
    }),
  );
}

function OutlineDetail(props) {
  const { meta, coreData, actions, onBack, processSegs, busy } = props;
  const chapters = outlineChaptersOf(meta, coreData);
  const statusKey = outlineStatusKeyOf(meta, coreData?.events ?? [], coreData);
  const [writing, setWriting] = useState(false);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const send = async () => {
    if (note.trim() === "" || typeof actions?.postAction !== "function") return;
    setSubmitting(true);
    try {
      await actions.postAction({ action: "intervene", text: note.trim() });
      setNote("");
      setWriting(false);
    } finally {
      setSubmitting(false);
    }
  };
  const seg = segmentOf(processSegs, "outline");
  return createElement(
    "div",
    { "data-whole-detail": "outline" },
    detailHead("outline", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.outline")),
    statusKey === null ? null : createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText(statusKey)),
    chapters.length === 0
      ? createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[8]}px 0` } }, copyText("wholeBook.empty.part"))
      : createElement(
          "ol",
          { "data-whole-outline": "1", style: { margin: `${TOKENS.space[8]}px 0`, paddingLeft: TOKENS.space[16] } },
          ...chapters.map((chapter, index) =>
            createElement(
              "li",
              { key: `${index}-${chapter?.title ?? ""}`, style: { marginBottom: TOKENS.space[4] } },
              createElement("strong", null, `${copyText("opinion.fact.target", { chapter: index + 1 })} ${String(chapter?.title ?? "")}`),
              typeof chapter?.outline === "string" && chapter.outline !== ""
                ? createElement("div", { style: { ...S.hint, margin: 0 } }, chapter.outline)
                : null,
            ),
          ),
        ),
    createElement(
      "div",
      { "data-whole-add-chapter": "1", style: { marginTop: TOKENS.space[8] } },
      createElement(
        "button",
        {
          type: "button",
          style: S.smallLink,
          onClick: () => setWriting((value) => !value),
          "data-wb": "link",
        },
        copyText("wholeBook.action.addChapter"),
      ),
      createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("wholeBook.pending.addChapter")),
      writing
        ? createElement(
            "div",
            { "data-whole-add-chapter-open": "1", style: { marginTop: TOKENS.space[6] } },
            createElement("textarea", {
              "aria-invalid": undefined,
              style: S.textarea,
              placeholder: copyText("working.action.leaveNote"),
              value: note,
              onChange: (event) => setNote(event.target.value),
              "data-wb": "input",
            }),
            createElement(
              "div",
              { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
              createElement(
                "button",
                {
                  type: "button",
                  style: S.smallLink,
                  disabled: busy || submitting || note.trim() === "",
                  onClick: send,
                  "data-wb": "btn-secondary",
                },
                copyText("working.action.sendNote"),
              ),
              createElement(
                "button",
                {
                  type: "button",
                  style: S.smallLink,
                  onClick: () => {
                    setNote("");
                    setWriting(false);
                  },
                  "data-wb": "link",
                },
                copyText("working.action.stay"),
              ),
            ),
          )
        : null,
    ),
    createElement(DeepModifySection, {
      segmentKey: "outline",
      canModify: seg?.canDeepModify === true,
      meta,
      busy,
      postAction: actions?.postAction,
    }),
  );
}

/** 一条意见行：四态词、内容、撤回（二次确认）与重新打开。 */
function OpinionRow(props) {
  const { opinion, actions, meta } = props;
  const [confirming, setConfirming] = useState(false);
  const { review, statusKey } = opinion;
  const busy = props.busy === true;
  const isGold = review?._source === "gold";
  const canRevoke = statusKey !== "opinion.status.revoked";
  const canReopen = statusKey === "opinion.status.fixed" && !isGold;
  const revoke = async () => {
    if (typeof actions?.postAction !== "function") return;
    await actions.postAction({ action: "gold-opinion-revoke", id: review.id });
    setConfirming(false);
  };
  const reopen = async () => {
    if (typeof actions?.postAction !== "function") return;
    await actions.postAction({ action: "review-revoke", reviewId: review.id });
  };
  return createElement(
    "li",
    { "data-opinion": "1", "data-opinion-status": statusKey, style: { marginBottom: TOKENS.space[6] } },
    createElement(
      "div",
      { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "baseline" } },
      createElement("span", { "data-opinion-state": "1" }, copyText(statusKey)),
      createElement("span", null, reviewText(review)),
      Number.isFinite(Number(review.at)) && Number(review.at) > 0
        ? createElement("span", { style: { ...S.hint, margin: 0 } }, formatTime(Number(review.at)))
        : null,
    ),
    confirming
      ? createElement(
          "div",
          { "data-opinion-confirm": "1", style: { marginTop: TOKENS.space[4] } },
          createElement("p", { style: { ...S.hint, margin: `0 0 ${TOKENS.space[4]}px` } }, copyText("opinion.confirm.revoke")),
          createElement(
            "div",
            { style: { display: "flex", gap: TOKENS.space[8] } },
            createElement(
              "button",
              { type: "button", style: S.smallLink, disabled: busy, onClick: revoke, "data-wb": "btn-secondary" },
              copyText("opinion.action.revokeOk"),
            ),
            createElement(
              "button",
              { type: "button", style: S.smallLink, onClick: () => setConfirming(false), "data-wb": "link" },
              copyText("common.action.stay"),
            ),
          ),
        )
      : createElement(
          "div",
          { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", marginTop: TOKENS.space[4] } },
          canRevoke
            ? createElement(
                "button",
                { type: "button", style: S.smallLink, disabled: busy, onClick: () => setConfirming(true), "data-wb": "link" },
                copyText("opinion.action.revoke"),
              )
            : null,
          canReopen
            ? createElement(
                "button",
                { type: "button", style: S.smallLink, disabled: busy, onClick: reopen, "data-wb": "link" },
                copyText("opinion.action.reopen"),
              )
            : null,
          canReopen
            ? createElement("span", { style: { ...S.hint, margin: 0 } }, copyText("opinion.fact.reopen"))
            : null,
        ),
  );
}

function ChapterRow(props) {
  const { row, meta, actions, busy, canDeepModify } = props;
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState(null);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const statusText = row.state.text;
  const action = row.state.action;
  const writable = action !== "hidden" && row.written === true;
  const submit = async () => {
    if (!writable || comment.trim() === "" || typeof actions?.postAction !== "function") return;
    setSubmitting(true);
    try {
      const json = await actions.postAction({ action: "review", chapter: row.n, comment: comment.trim() });
      if (json !== null) {
        setComment("");
        setSubmitted(true);
      }
    } finally {
      setSubmitting(false);
    }
  };
  return createElement(
    "li",
    { "data-chapter-row": row.n, style: { ...S.card, padding: TOKENS.space[8] } },
    createElement(
      "div",
      { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "baseline" } },
      createElement(
        "button",
        {
          type: "button",
          style: S.smallLink,
          onClick: () => setOpen((value) => !value),
          "aria-expanded": open,
          "data-chapter-expand": row.n,
          "data-wb": "link",
        },
        copyText("opinion.fact.target", { chapter: row.n }),
        " ",
        row.title,
        " ",
        // 可展开行的可见 affordance：同一颗按钮上随开合切换「展开／收起」。
        // 收起文本复用既有 settings.action.close（「收起」），不另造重复文本 key。
        copyText(open ? "settings.action.close" : "chapters.action.expand"),
      ),
      row.goldMark ? createElement("span", { "data-chapter-gold": "1" }, copyText("chapters.fact.goldMark")) : null,
      statusText === null ? null : createElement("span", { "data-chapter-status": "1" }, statusText),
      action === "hidden"
        ? null
        : createElement(
            "button",
            {
              type: "button",
              style: S.smallLink,
              disabled: typeof actions?.openInSidebar !== "function",
              onClick: () => {
                if (typeof actions?.openInSidebar === "function") actions.openInSidebar(row.openRel);
              },
              "data-wb": "link",
              "data-chapter-main": row.n,
            },
            copyText(action === "review" ? "chapters.action.review" : "chapters.action.open"),
          ),
    ),
    open
      ? createElement(
          "div",
          { "data-chapter-open": row.n, style: { marginTop: TOKENS.space[8] } },
          row.opinions.length === 0
            ? createElement(
                "div",
                null,
                createElement("strong", null, copyText("opinion.empty.title")),
                createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("opinion.empty.hint")),
              )
            : createElement(
                "ul",
                { style: { listStyle: "none", padding: 0, margin: 0 } },
                ...row.opinions.map((opinion, index) =>
                  createElement(OpinionRow, {
                    key: opinion.review.id ?? `${row.n}-${index}`,
                    opinion,
                    actions,
                    busy,
                    meta,
                  }),
                ),
              ),
          createElement(
            "div",
            { "data-chapter-write": row.n, style: { marginTop: TOKENS.space[8] } },
            createElement("textarea", {
              "aria-invalid": undefined,
              style: S.textarea,
              placeholder: copyText("opinion.fact.placeholder"),
              value: comment,
              onChange: (event) => setComment(event.target.value),
              disabled: !writable || busy,
              "data-wb": "input",
            }),
            createElement(
              "button",
              {
                type: "button",
                style: S.smallLink,
                disabled: !writable || busy || submitting || comment.trim() === "",
                onClick: submit,
                "data-wb": "btn-secondary",
              },
              copyText("opinion.action.submit"),
            ),
            submitted
              ? createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("opinion.pending.submitted"))
              : null,
            !writable
              ? createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("chapter.status.notWritten"))
              : null,
          ),
          createElement(
            NowButtonRow,
            null,
            createElement(NowButton, {
              "data-wb": "link",
              label: copyText("common.action.other"),
              kind: "link",
              disabled: busy,
              onClick: () => setPanel((now) => (now === "other" ? null : "other")),
              attrs: { "data-now-other": "1", "aria-expanded": panel === "other" },
            }),
          ),
          panel === "other"
            ? createElement(NowWaiveChoices, {
                meta,
                postAction: actions?.postAction,
                busy,
              })
            : null,
          createElement(DeepModifySection, {
            segmentKey: row.chapterSegKey,
            canModify: canDeepModify === true,
            meta,
            busy,
            postAction: actions?.postAction,
          }),
        )
      : null,
  );
}

function ChaptersDetail(props) {
  const { rows, meta, actions, busy } = props;
  const progress = chapterProgressOf(rows);
  return createElement(
    "div",
    { "data-whole-detail": "chapters" },
    detailHead("chapters", props.onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.chapters")),
    rows.length === 0
      ? createElement(
          "div",
          { style: S.card },
          createElement("p", { style: { margin: 0 } }, copyText("chapters.empty.title")),
          createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0 0` } }, copyText("chapters.empty.hint")),
        )
      : createElement(
          "div",
          null,
          createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText("chapters.fact.progress", progress)),
          createElement(
            "ul",
            { "data-whole-chapters": "1", style: { listStyle: "none", padding: 0, margin: 0 } },
            ...rows.map((row) =>
              createElement(ChapterRow, {
                key: row.n,
                row: computeOpenRel(row, props),
                meta,
                actions,
                busy,
                canDeepModify: row.canDeepModify,
              }),
            ),
          ),
        ),
  );
}

function computeOpenRel(row, props) {
  const rel = chapterOpenRelOf(row.n, { workFiles: props.workFiles, contract: props.contract });
  return { ...row, openRel: rel };
}

function FinalDetail(props) {
  const { meta, coreData, actions, onBack, busy, processSegs } = props;
  const statusKey = finalStatusKeyOf(meta);
  const checks = finalChecksOf(meta, coreData?.events ?? []);
  const finalReportPath =
    typeof coreData?.finalReport?.path === "string" && coreData.finalReport.path !== ""
      ? coreData.finalReport.path
      : finalAuditSummaryRel();
  const reportExists = coreData?.finalReport != null || checks !== null;
  const deliverableRel = productFamilyPathFor("成品", {
    contract: props.contract === "new" ? "new" : "legacy",
    bookName: meta?.name ?? null,
  });
  const downloadReportHref = typeof actions?.downloadHref === "function" ? actions.downloadHref(finalReportPath) : null;
  const downloadBookHref = typeof actions?.downloadHref === "function" ? actions.downloadHref(deliverableRel) : null;
  const seg = segmentOf(processSegs, "final");
  const skipped = Array.isArray(meta?.skippedSteps) && meta.skippedSteps.length > 0;
  return createElement(
    "div",
    { "data-whole-detail": "finalBook" },
    detailHead("finalBook", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("part.action.finalBook")),
    statusKey === null ? null : createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText(statusKey)),
    checks === null
      ? null
      : createElement("p", { "data-final-checks": "1", style: { margin: `${TOKENS.space[4]}px 0` } }, copyText("final.fact.checks", checks)),
    skipped ? createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText("final.fact.skipped")) : null,
    reportExists
      ? createElement(
          "div",
          { "data-final-report": "1", style: { marginTop: TOKENS.space[6] } },
          createElement("h3", { style: { fontSize: TOKENS.type.body, margin: `0 0 ${TOKENS.space[4]}px` } }, copyText("final.action.openReport")),
          typeof coreData?.finalReport?.summary === "string" && coreData.finalReport.summary !== ""
            ? createElement("p", { style: { margin: `0 0 ${TOKENS.space[4]}px` } }, coreData.finalReport.summary)
            : null,
          openLink(finalReportPath, copyText("final.action.openReport"), actions),
          downloadReportHref === null
            ? null
            : createElement(
                "a",
                { href: downloadReportHref, download: "", style: S.smallLink, "data-wb": "link" },
                copyText("final.action.downloadReport"),
              ),
        )
      : createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText("final.empty.report")),
    createElement(
      "div",
      { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", marginTop: TOKENS.space[8] } },
      openLink(deliverableRel, copyText("final.action.openBook"), actions),
      downloadBookHref === null
        ? null
        : createElement(
            "a",
            { href: downloadBookHref, download: "", style: S.smallLink, "data-wb": "link" },
            copyText("final.action.download"),
          ),
      statusKey === "book.status.done"
        ? createElement("span", { style: { ...S.hint, margin: 0 } }, copyText("final.fact.done"))
        : null,
    ),
    createElement(DeepModifySection, {
      segmentKey: "final",
      canModify: seg?.canDeepModify === true,
      meta,
      busy,
      postAction: actions?.postAction,
    }),
  );
}

function QuestionnaireDetail(props) {
  const { meta, coreData, workFiles, actions, onBack, busy } = props;
  const statusKey = questionnaireStatusKeyOf(meta, coreData, workFiles);
  const returned =
    typeof coreData?.readerQuestionnaireReturn === "string" && coreData.readerQuestionnaireReturn.trim() !== "";
  const issued =
    returned ||
    (Array.isArray(workFiles) &&
      workFiles.some((file) => sameArtifactRel(file?.path, READER_QUESTIONNAIRE_ISSUED_REL)));
  const [pasteOpen, setPasteOpen] = useState(false);
  const [text, setText] = useState("");
  const [answerer, setAnswerer] = useState("");
  const [errorKey, setErrorKey] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const downloadHref =
    issued && typeof actions?.downloadHref === "function" ? actions.downloadHref(READER_QUESTIONNAIRE_ISSUED_REL) : null;
  const issue = async () => {
    if (typeof actions?.postAction !== "function") return;
    await actions.postAction({ action: "reader-questionnaire-issue" });
  };
  const submit = async () => {
    if (text.trim() === "") {
      setErrorKey("questionnaire.error.emptyReturn");
      return;
    }
    if (answerer === "") {
      setErrorKey("questionnaire.error.needAnswerer");
      return;
    }
    if (typeof actions?.postAction !== "function") return;
    setErrorKey(null);
    setSubmitting(true);
    try {
      const json = await actions.postAction({ action: "reader-questionnaire-submit", text, answerer });
      if (json !== null) {
        setText("");
        setPasteOpen(false);
      }
    } finally {
      setSubmitting(false);
    }
  };
  const answererKeys = ["questionnaire.fact.answererSelf", "questionnaire.fact.answererGuardian", "questionnaire.fact.answererTeacher"];
  return createElement(
    "div",
    { "data-whole-detail": "questionnaire" },
    detailHead("questionnaire", onBack),
    createElement("h2", { style: { fontSize: TOKENS.type.body } }, copyText("questionnaire.empty.title")),
    createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } }, copyText("questionnaire.empty.hint")),
    createElement("p", { "data-questionnaire-status": statusKey, style: { margin: `${TOKENS.space[4]}px 0` } }, copyText(statusKey)),
    meta?.answerer
      ? createElement(
          "p",
          { style: { ...S.hint, margin: `${TOKENS.space[4]}px 0` } },
          copyText("questionnaire.fact.answerer"),
          " ",
          copyText(
            meta.answerer === "监护人"
              ? "questionnaire.fact.answererGuardian"
              : meta.answerer === "老师"
                ? "questionnaire.fact.answererTeacher"
                : "questionnaire.fact.answererSelf",
          ),
        )
      : null,
    createElement(
      "div",
      { style: { display: "flex", gap: TOKENS.space[10], flexWrap: "wrap", marginTop: TOKENS.space[8] } },
      createElement(
        "button",
        {
          type: "button",
          style: S.smallLink,
          disabled: true,
          "aria-disabled": true,
          "data-wb": "link",
          "data-questionnaire-fill": "not-ready",
        },
        copyText("questionnaire.action.fill"),
      ),
      createElement(
        "button",
        {
          type: "button",
          style: S.smallLink,
          disabled: busy || typeof actions?.postAction !== "function",
          onClick: issue,
          "data-wb": "link",
        },
        copyText("questionnaire.action.send"),
      ),
      createElement(
        "button",
        {
          type: "button",
          style: S.smallLink,
          onClick: () => setPasteOpen((value) => !value),
          "data-wb": "link",
        },
        copyText("questionnaire.action.paste"),
      ),
      downloadHref === null
        ? null
        : createElement(
            "a",
            { href: downloadHref, download: "", style: S.smallLink, "data-wb": "link" },
            copyText("questionnaire.action.download"),
          ),
    ),
    createElement("p", { style: { ...S.hint, margin: `${TOKENS.space[6]}px 0 0` } }, copyText("questionnaire.pending.selfFill")),
    pasteOpen
      ? createElement(
          "div",
          { "data-questionnaire-paste": "1", style: { marginTop: TOKENS.space[8] } },
          createElement("textarea", {
            "aria-invalid": undefined,
            style: S.textarea,
            value: text,
            onChange: (event) => setText(event.target.value),
            "aria-label": copyText("questionnaire.action.paste"),
            "data-wb": "input",
          }),
          createElement(
            "label",
            { style: { display: "block", ...S.hint, margin: `${TOKENS.space[4]}px 0` } },
            copyText("questionnaire.fact.answerer"),
          ),
          createElement(
            "select",
            {
              value: answerer,
              onChange: (event) => setAnswerer(event.target.value),
              style: S.input,
              "data-wb": "input",
            },
            createElement("option", { value: "" }, copyText("questionnaire.fact.answerer")),
            ...EXPLORE_CONFIRM_ANSWERERS.map((value, index) =>
              createElement("option", { key: value, value }, copyText(answererKeys[index] ?? "questionnaire.fact.answererSelf")),
            ),
          ),
          errorKey === null ? null : createElement("p", { style: S.error }, copyText(errorKey)),
          createElement(
            "div",
            { style: { display: "flex", gap: TOKENS.space[8] } },
            createElement(
              "button",
              {
                type: "button",
                style: S.smallLink,
                disabled: busy || submitting || typeof actions?.postAction !== "function",
                onClick: submit,
                "data-wb": "btn-secondary",
              },
              copyText("questionnaire.action.submitReturn"),
            ),
            createElement(
              "button",
              { type: "button", style: S.smallLink, onClick: () => setPasteOpen(false), "data-wb": "link" },
              copyText("common.action.stay"),
            ),
          ),
        )
      : null,
  );
}

function Overview(props) {
  const {
    meta,
    identity,
    rows,
    chapterRows,
    planRows,
    coreData,
    workFiles,
    actions,
    onOpen,
    deleting,
    busy,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
  } = props;
  const chaptersProgress = chapterProgressOf(chapterRows);
  const hasChapters = chapterRows.length > 0;
  const planStatus = planSummaryStatusKeyOf(planRows);
  const outlineChapters = outlineChaptersOf(meta, coreData);
  const statusTextOfPart = (id) => {
    if (id === "materials") return copyText(materialsSummaryKeyOf(meta));
    if (id === "report") {
      const key = reportStatusKeyOf(meta);
      if (key !== null) return copyText(key);
      return meta?.exploreConfirmed === true ? null : copyText("report.empty.title");
    }
    if (id === "questionnaire") return copyText(questionnaireStatusKeyOf(meta, coreData, workFiles));
    if (id === "goals") {
      const key = goalsStatusKeyOf(meta);
      if (key !== null) return copyText(key);
      return meta?.goalDocVersion == null ? copyText("goals.empty.title") : null;
    }
    if (id === "plans") return planStatus === null ? copyText("wholeBook.empty.part") : copyText(planStatus);
    if (id === "outline") {
      const key = outlineStatusKeyOf(meta, coreData?.events ?? [], coreData);
      if (key !== null) return copyText(key);
      return outlineChapters.length === 0 ? copyText("wholeBook.empty.part") : null;
    }
    if (id === "chapters") {
      if (!hasChapters) return copyText("chapters.empty.title");
      return copyText("chapters.fact.progress", chaptersProgress);
    }
    if (id === "finalBook") {
      const key = finalStatusKeyOf(meta);
      return key === null ? null : copyText(key);
    }
    return null;
  };
  const onNewBook = typeof actions?.onNewBook === "function" ? actions.onNewBook : null;
  const [newBookManual, setNewBookManual] = useState(false);
  const requestNewBook = () => {
    if (onNewBook === null) {
      setNewBookManual(true);
      return;
    }
    void Promise.resolve(onNewBook()).then((result) => {
      if (result?.kind === "manual") setNewBookManual(true);
    });
  };
  return createElement(
    "div",
    { "data-whole-overview": "1" },
    createElement(
      "div",
      { "data-whole-identity": "1", style: S.card },
      createElement("h1", { style: { ...S.title, marginBottom: TOKENS.space[4] } }, identity.name),
      createElement(
        "dl",
        { style: { margin: 0 } },
        createElement(
          "div",
          { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
          createElement("dt", { style: { ...S.hint, margin: 0 } }, copyText("common.fact.bookName")),
          createElement("dd", { style: { margin: 0 } }, identity.name),
        ),
        identity.routeKey === null
          ? null
          : createElement(
              "div",
              { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
              createElement("dt", { style: { ...S.hint, margin: 0 } }, copyText("wholeBook.fact.route")),
              createElement("dd", { style: { margin: 0 } }, copyText(identity.routeKey)),
            ),
        identity.goal === ""
          ? null
          : createElement(
              "div",
              { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap" } },
              createElement("dt", { style: { ...S.hint, margin: 0 } }, copyText("wholeBook.fact.goal")),
              createElement("dd", { style: { margin: 0 } }, identity.goal),
            ),
      ),
    ),
    ...GROUPS.map((group) =>
      createElement(
        "section",
        { key: group.key, "data-whole-group": group.key, style: { marginTop: TOKENS.space[10] } },
        createElement(
          "h2",
          { style: { fontSize: TOKENS.type.body, margin: `0 0 ${TOKENS.space[6]}px` } },
          copyText(group.labelKey),
        ),
        ...group.parts.map((partId) => {
          const status = statusTextOfPart(partId);
          return createElement(
            "div",
            { key: partId, "data-whole-row": partId },
            createElement(
              "button",
              {
                type: "button",
                style: { ...S.card, width: "100%", textAlign: "left", cursor: "pointer", display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "baseline", fontFamily: "inherit", color: "inherit" },
                onClick: () => onOpen(partId),
                "data-wb": "link",
                "data-whole-part": partId,
              },
              createElement("strong", null, copyText(PART_NAME_KEY[partId])),
              status === null ? null : createElement("span", { "data-whole-status": partId, style: { ...S.hint, margin: 0 } }, status),
            ),
          );
        }),
      ),
    ),
    createElement(
      "div",
      {
        "data-shell-whole-footer": "1",
        style: {
          marginTop: TOKENS.space[12],
          paddingTop: TOKENS.space[8],
          borderTop: `1px solid ${TOKENS.color.border.hairline}`,
          display: "flex",
          flexDirection: "column",
          gap: TOKENS.space[6],
        },
      },
      createElement(
        "div",
        { style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "center" } },
        onNewBook === null
          ? null
          : createElement(
              "button",
              {
                type: "button",
                style: S.smallLink,
                disabled: busy === true,
                onClick: requestNewBook,
                "data-wb": "link",
                "data-whole-new-book": "1",
              },
              copyText("final.action.newBook"),
            ),
        createElement("span", { style: { ...S.hint, margin: 0 } }, copyText("wholeBook.fact.newBook")),
        onNewBook === null || newBookManual
          ? createElement("span", { style: { ...S.hint, margin: 0 } }, copyText("newBook.pending.manual"))
          : null,
      ),
      deleting === true
        ? createElement(
            "div",
            { "data-shell-delete-confirm": "1", style: { display: "flex", gap: TOKENS.space[8], flexWrap: "wrap", alignItems: "center" } },
            createElement("span", null, copyText("wholeBook.confirm.cancel")),
            createElement(
              "button",
              { type: "button", style: S.smallLink, disabled: busy === true, onClick: onConfirmDelete, "data-wb": "link" },
              copyText("wholeBook.confirm.cancelOk"),
            ),
            createElement(
              "button",
              { type: "button", style: S.smallLink, onClick: onCancelDelete, "data-wb": "link" },
              copyText("common.action.stay"),
            ),
          )
        : createElement(
            "div",
            null,
            createElement(
              "button",
              { type: "button", style: S.smallLink, disabled: busy === true, onClick: onRequestDelete, "data-wb": "link" },
              copyText("wholeBook.action.cancelBook"),
            ),
          ),
    ),
  );
}

/**
 * @param {{
 *   meta?: object|null, gate?: object|null, events?: unknown[], book?: object,
 *   postAction?: Function, actions?: object, cardView?: object, deleting?: boolean,
 *   busy?: boolean, bookDir?: string|null, onRequestDelete?: Function,
 *   onConfirmDelete?: Function, onCancelDelete?: Function, part?: string|null,
 * }} props
 */
export function WholeBookPane(props) {
  const {
    meta = null,
    book = null,
    actions = {},
    cardView = null,
    deleting = false,
    busy = false,
    onRequestDelete,
    onConfirmDelete,
    onCancelDelete,
    part = null,
    graphDropped = [],
    onGraphVerdict = null,
  } = props;
  const bookCtx = useMemo(() => bookContextOf(book), [book]);
  const effectiveMeta = meta ?? bookCtx.coreData?.meta ?? null;
  const cardChapters = cardView?.chapters ?? null;
  const processSegs = cardChapters?.processSegs ?? bookCtx.processSegs;
  const chapterActive = cardChapters?.chapterActive ?? null;
  const chapterRows = useMemo(
    () =>
      chapterRowsOf({
        meta: effectiveMeta,
        coreData: bookCtx.coreData,
        workFiles: bookCtx.workFiles,
        processSegs,
        chapterActive,
      }),
    [effectiveMeta, bookCtx, processSegs, chapterActive],
  );
  const planRows = useMemo(() => planRowsOf(bookCtx.coreData?.events ?? []), [bookCtx]);
  const [detail, setDetail] = useState(() => normalizePart(part));
  useEffect(() => {
    setDetail(normalizePart(part));
  }, [part]);

  if (effectiveMeta === null) {
    return createElement(
      "section",
      { "data-shell-pane": "whole" },
      createElement(
        "div",
        { style: S.card },
        createElement("p", { style: { margin: 0 } }, copyText("wholeBook.empty.noBook")),
      ),
    );
  }

  const identity = bookIdentityOf(effectiveMeta);
  const onBack = () => setDetail(null);
  const ctx = {
    meta: effectiveMeta,
    coreData: bookCtx.coreData,
    workFiles: bookCtx.workFiles,
    shape: bookCtx.shape,
    processSegs,
    actions,
    busy,
    onBack,
    contract: bookCtx.shape?.contract ?? null,
    graphDropped: Array.isArray(graphDropped) ? graphDropped : [],
    onGraphVerdict,
  };
  const detailProps = { ...ctx, rows: chapterRows };
  return createElement(
    "section",
    { "data-shell-pane": "whole", "data-whole-detail-active": detail ?? "overview" },
    detail === null
      ? createElement(Overview, {
          meta: effectiveMeta,
          identity,
          rows: null,
          chapterRows,
          planRows,
          coreData: bookCtx.coreData,
          workFiles: bookCtx.workFiles,
          actions,
          onOpen: (partId) => setDetail(partId),
          deleting,
          busy,
          onRequestDelete,
          onConfirmDelete,
          onCancelDelete,
        })
      : detail === "materials"
        ? createElement(MaterialsDetail, detailProps)
        : detail === "report"
          ? createElement(ReportDetail, detailProps)
          : detail === "questionnaire"
            ? createElement(QuestionnaireDetail, detailProps)
            : detail === "goals"
              ? createElement(GoalsDetail, detailProps)
              : detail === "plans"
                ? createElement(PlansDetail, detailProps)
                : detail === "outline"
                  ? createElement(OutlineDetail, detailProps)
                  : detail === "chapters"
                    ? createElement(ChaptersDetail, detailProps)
                    : createElement(FinalDetail, detailProps),
  );
}
