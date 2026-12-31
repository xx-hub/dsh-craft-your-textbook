/**
 * 过程记录的**人话行**派生。
 *
 * 账本事件 → 文案目录里的一条 `record.record.*`（或同一目录里更贴切的一条）。
 * 这里只做「事件字段 → 槽位」的搬配，不写用户可见字面量；机器原始字段留到诊断层。
 * 认不出的人话事件返回 `null`，由组件放进机器诊断，不在人话层冒充一句人话。
 */

import { copyText } from "../copy.js";
import { REVIEW_KIND_TEXT } from "./rules.js";
import { workEntryForEvent } from "./view-rules.js";

const PHASE_STAGE_KEY = Object.freeze({
  1: "record.fact.stageMaterials",
  2: "record.fact.stageReading",
  3: "record.fact.stagePlans",
  4: "chapters.fact.goldMark",
  5: "phase.fact.name5",
  6: "phase.fact.name6",
});

function textOf(value) {
  return typeof value === "string" ? value : "";
}

function gateNameOf(gate) {
  const n = Number(gate);
  if (Number.isSafeInteger(n) && n >= 1 && n <= 3) return copyText(`gate.fact.name${n}`);
  return copyText("record.fact.stagePlans");
}

/** 交办／阶段标签 → 首选用户词。认不出时给一句通用代称，不把机器 label 印上屏。 */
export function stageNameOf(label, phase = null) {
  const raw = textOf(label);
  if (raw !== "") {
    const gateNo = /关卡\s*(\d+)/.exec(raw) || /第\s*(\d+)\s*次/.exec(raw);
    if (gateNo !== null) {
      const n = Number(gateNo[1]);
      if (n >= 1 && n <= 3) return copyText(`gate.fact.name${n}`);
    }
    if (raw.includes("材料准备")) return copyText("record.fact.stageMaterials");
    if (raw.includes("源探查") || raw.includes("读材料")) return copyText("record.fact.stageReading");
    if (raw.includes("学完能做到")) return copyText("part.action.goals");
    if (raw.includes("设计提案") || raw.includes("拍板") || raw.includes("方案")) {
      return copyText("record.fact.stagePlans");
    }
    if (raw.includes("章节") || raw.includes("大纲") || raw.includes("骨架")) {
      return copyText("part.action.outline");
    }
    if (raw.includes("范例章") || raw.includes("样章")) return copyText("chapters.fact.goldMark");
    if (raw.includes("合并")) return copyText("record.fact.stageMerge");
    if (raw.includes("最后检查") || raw.includes("终检") || raw.includes("质量门") || raw.includes("交付")) {
      return copyText("phase.fact.name6");
    }
    const chapter = /第\s*(\d+)\s*章/.exec(raw);
    if (chapter !== null) return copyText("opinion.fact.target", { chapter: Number(chapter[1]) });
    if (raw.includes("写完整本") || raw.includes("铺章")) return copyText("phase.fact.name5");
  }
  const p = Number(phase);
  if (Number.isSafeInteger(p) && PHASE_STAGE_KEY[p] !== undefined) return copyText(PHASE_STAGE_KEY[p]);
  return copyText("record.fact.stageOther");
}

/** 分段 key → 首选用户词（定点修改等事件里的 `segment`）。 */
export function segmentNameOf(segment) {
  const raw = textOf(segment);
  const chapter = /^chapter-(\d+)$/.exec(raw);
  if (chapter !== null) return copyText("opinion.fact.target", { chapter: Number(chapter[1]) });
  const gate = /^gate-(\d+)$/.exec(raw);
  if (gate !== null) return gateNameOf(gate[1]);
  if (raw === "explore") return copyText("record.fact.stageReading");
  if (raw === "outline") return copyText("record.fact.stageOutline");
  if (raw === "gold") return copyText("record.fact.stageGold");
  if (raw === "chapters-review") return copyText("part.action.chapters");
  if (raw === "merge") return copyText("record.fact.stageMerge");
  if (raw === "final") return copyText("record.fact.stageFinal");
  return copyText("record.fact.stageOther");
}

const WAIVER_ITEM_KEYS = Object.freeze({
  "gate-skip": "waiver.fact.gateSkip",
  "outline-skip": "waiver.fact.outlineSkip",
  "gold-skip": "waiver.fact.goldSkip",
  "audit-skip": "waiver.fact.auditSkip",
  "scaffold-keep": "waiver.fact.scaffoldKeep",
  "progress-skip": "waiver.fact.progressSkip",
  other: "waiver.fact.other",
});

export function waiverItemNameOf(item) {
  const key = WAIVER_ITEM_KEYS[textOf(item)];
  return key === undefined ? copyText("waiver.fact.other") : copyText(key);
}

function qualityCounts(data) {
  const checks = Array.isArray(data?.checks) ? data.checks : [];
  return { passed: checks.filter((check) => check?.ok === true).length, total: checks.length };
}

function gateDecisionRow(data) {
  const g = gateNameOf(data?.gate);
  const version = data?.version ?? "";
  const note = textOf(data?.note);
  const reasons = Array.isArray(data?.reasons) ? data.reasons.join("、") : "";
  if (data?.approved === true) {
    return note === ""
      ? { key: "record.record.gateApproved", slots: { g, version } }
      : { key: "record.record.gateApprovedNote", slots: { g, version, note } };
  }
  if (reasons !== "" && note !== "") {
    return { key: "record.record.gateRejectedBoth", slots: { g, version, reasons, note } };
  }
  if (reasons !== "") return { key: "record.record.gateRejectedReasons", slots: { g, version, reasons } };
  if (note !== "") return { key: "record.record.gateRejectedNote", slots: { g, version, note } };
  return { key: "record.record.gateRejected", slots: { g, version } };
}

/**
 * 一条账本事件的人话行：`{key, slots}`；认不出返回 null。
 * @param {object} event
 * @returns {{key: string, slots: object}|null}
 */
export function humanStepOf(event) {
  if (event === null || typeof event !== "object") return null;
  const data = event.data !== null && typeof event.data === "object" ? event.data : {};
  switch (event.type) {
    case "textbook/phase-start":
      return {
        key: "record.record.phaseStart",
        slots: {
          who: copyText(Number(data.phase) === 1 ? "common.fact.you" : "common.fact.ai"),
          phase: stageNameOf(data.label, data.phase),
        },
      };
    case "textbook/phase-end":
      return {
        key: "record.record.phaseEnd",
        slots: {
          who: copyText(Number(data.phase) === 1 ? "common.fact.you" : "common.fact.ai"),
          phase: stageNameOf(data.label, data.phase),
        },
      };
    case "textbook/agent-start":
      return { key: "record.record.agentStart", slots: { stage: stageNameOf(data.label) } };
    case "textbook/agent-end":
      return { key: "record.record.agentEnd", slots: { stage: stageNameOf(data.label) } };
    case "textbook/gate-proposal": {
      const summary = textOf(data.summary);
      const slots = {
        g: gateNameOf(data.gate),
        version: data.version ?? "",
        summary,
      };
      return summary === ""
        ? { key: "record.record.proposalNoSummary", slots }
        : { key: "record.record.proposal", slots };
    }
    case "textbook/gate-decision":
      return gateDecisionRow(data);
    case "textbook/source-added":
      return { key: "record.record.sourceAdded", slots: { file: textOf(data.file) } };
    case "textbook/mineru-progress": {
      const stage = textOf(data.stage);
      return stage === "" ? null : { key: "record.record.convertProgress", slots: { stage } };
    }
    case "textbook/rollback": {
      const note = textOf(data.note);
      return note === ""
        ? { key: "record.record.rollback", slots: {} }
        : { key: "record.record.rollbackNote", slots: { note } };
    }
    case "textbook/hint":
      return { key: "record.record.hint", slots: { text: textOf(data.text) } };
    case "textbook/question-unrecorded":
      return {
        key: "record.record.questionUnrecorded",
        slots: { what: textOf(data.text) || textOf(data.question) },
      };
    case "textbook/error":
      // 人话层保留「哪一步出错了」；原文仍在机器诊断层。
      return {
        key: "record.record.error",
        slots: { stage: stageNameOf(data.task), message: textOf(data.message) },
      };
    case "textbook/quality":
      return { key: "record.record.quality", slots: qualityCounts(data) };
    case "textbook/delivery":
      return { key: "record.record.delivery", slots: {} };
    case "textbook/stage-start":
      return { key: "record.record.stageStart", slots: { stage: stageNameOf(data.label ?? data.stage) } };
    case "textbook/progress": {
      const label = textOf(data.label);
      const detail = textOf(data.detail);
      return detail === ""
        ? { key: "record.record.progress", slots: { label } }
        : { key: "record.record.progressDetail", slots: { label, detail } };
    }
    case "textbook/review":
      return {
        key: "record.record.review",
        slots: {
          chapter: data.chapter ?? "",
          title: textOf(data.title),
          comment: textOf(data.comment),
        },
      };
    case "textbook/ai-report":
      return { key: "record.record.aiReport", slots: { report: textOf(data.report) } };
    case "textbook/style-note": {
      const text = textOf(data.styleNote?.text);
      if (data.revoked === true) return { key: "record.record.styleNoteRevoked", slots: { text } };
      if (data.styleNote?.status === "superseded") {
        return { key: "record.record.styleNoteAddedSuperseded", slots: { text } };
      }
      return { key: "record.record.styleNoteAdded", slots: { text } };
    }
    case "textbook/intervention":
      return { key: "record.record.intervention", slots: { text: textOf(data.text) } };
    case "textbook/intervention-done":
      return { key: "record.record.interventionDone", slots: { text: textOf(data.text) } };
    case "textbook/waiver": {
      const item = waiverItemNameOf(data.item);
      const note = textOf(data.userNote);
      return note === ""
        ? { key: "record.record.waiver", slots: { item } }
        : { key: "record.record.waiverNote", slots: { item, note } };
    }
    case "textbook/waiver-revoke":
      return { key: "record.record.waiverRevoke", slots: { item: waiverItemNameOf(data.item) } };
    case "textbook/pause":
      return { key: "record.record.pause", slots: { reason: textOf(data.reason) } };
    case "textbook/resume":
      return { key: "record.record.resume", slots: {} };
    case "textbook/outline-decision": {
      const note = textOf(data.note);
      if (data.approved === true) {
        return note === ""
          ? { key: "record.record.outlineApproved", slots: {} }
          : { key: "record.record.outlineApprovedNote", slots: { note } };
      }
      return note === ""
        ? { key: "record.record.outlineRejected", slots: {} }
        : { key: "record.record.outlineRejectedNote", slots: { note } };
    }
    case "textbook/gold-opinion": {
      if (data.revoked === true) {
        return Number.isSafeInteger(data.chapter)
          ? { key: "record.record.goldOpinionRevoked", slots: { chapter: data.chapter } }
          : { key: "record.record.goldOpinionRevokedNoChapter", slots: {} };
      }
      const opinion = data.opinion !== null && typeof data.opinion === "object" ? data.opinion : {};
      const no = data.seq ?? opinion.id ?? "";
      const target = textOf(opinion.target);
      const verb = REVIEW_KIND_TEXT[opinion.kind] ?? "";
      const wish = textOf(opinion.wish);
      const hasNo = no !== "" && no !== null && no !== undefined;
      if (hasNo) {
        return wish === ""
          ? { key: "record.record.goldOpinionNoWish", slots: { no, target, verb } }
          : { key: "record.record.goldOpinion", slots: { no, target, verb, wish } };
      }
      return wish === ""
        ? { key: "record.record.goldOpinionNoNoWish", slots: { target, verb } }
        : { key: "record.record.goldOpinionNoNo", slots: { target, verb, wish } };
    }
    case "textbook/gold-seal":
      return { key: "record.record.goldSeal", slots: { version: data.version ?? "", count: data.count ?? 0 } };
    case "textbook/gold-chapter": {
      const reason = textOf(data.reason);
      return reason === ""
        ? { key: "record.record.goldChapter", slots: { chapter: data.chapter ?? "" } }
        : { key: "record.record.goldChapterReason", slots: { chapter: data.chapter ?? "", reason } };
    }
    case "textbook/chapters-review":
      return data.approved === true
        ? { key: "record.record.chaptersReviewApproved", slots: {} }
        : { key: "record.record.chaptersReviewRejected", slots: {} };
    case "textbook/final-approve": {
      if (data.approved === true) return { key: "record.record.finalApproved", slots: {} };
      const note = textOf(data.note);
      return note === ""
        ? { key: "record.record.finalRejected", slots: {} }
        : { key: "record.record.finalRejectedNote", slots: { note } };
    }
    case "textbook/deep-modify": {
      const segment = segmentNameOf(data.segment);
      const note = textOf(data.note);
      return note === ""
        ? { key: "record.record.deepModify", slots: { segment } }
        : { key: "record.record.deepModifyNote", slots: { segment, note } };
    }
    case "textbook/deep-undo":
      return { key: "record.record.deepUndo", slots: { segment: segmentNameOf(data.segment) } };
    case "textbook/pattern-added":
      return {
        key: "record.record.patternAdded",
        slots: { name: textOf(data.name) || textOf(data.pattern?.name) },
      };
    case "textbook/submit-rejected":
      return {
        key: "record.record.submitRejected",
        slots: { reason: textOf(data.reason) || textOf(data.message) },
      };
    case "textbook/style-spec-change":
      return { key: "record.record.styleSpecChange", slots: { when: textOf(data.when) } };
    default:
      return null;
  }
}

/**
 * 一条事件对应的可预览产物（右栏）：**唯一判据** `view-rules.workEntryForEvent`。
 * ⚠️ 不许只认 `data.path`——提案行没有 `path`，那会让「方案旧版」等条目丢掉预览入口。
 * @returns {{path: string, label: string}|null}
 */
export function artifactEntryOf(event, meta, workFiles) {
  const entry = workEntryForEvent(event, meta, workFiles);
  return entry.kind === "open" ? { path: entry.path, label: entry.label } : null;
}

/** 事件时间（毫秒）；读不到给 null，组件不印假时间。 */
export function eventTimeOf(event) {
  const raw = event?.time ?? event?.at;
  if (typeof raw === "number" && Number.isFinite(raw)) return raw;
  if (typeof raw === "string" && raw !== "") {
    const parsed = Date.parse(raw);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

/** 事件的人话行：渲染后文本（拿不到文案键时返回 null，不把键名印上屏）。 */
export function humanStepTextOf(event) {
  const step = humanStepOf(event);
  if (step === null) return null;
  try {
    return copyText(step.key, step.slots);
  } catch {
    return null;
  }
}

/**
 * 人话层要显示的全部行（按账本顺序）。每行带事件本身，组件据此给时间与打开入口。
 * @param {unknown[]} events
 */
export function humanRowsOf(events, context = {}) {
  if (!Array.isArray(events)) return [];
  const meta = context?.meta ?? null;
  const workFiles = context?.workFiles ?? [];
  const rows = [];
  for (const event of events) {
    const step = humanStepOf(event);
    if (step === null) continue;
    let text = null;
    try {
      text = copyText(step.key, step.slots);
    } catch {
      text = null;
    }
    if (text === null) continue;
    rows.push({
      event,
      text,
      artifact: artifactEntryOf(event, meta, workFiles),
      time: eventTimeOf(event),
    });
  }
  return rows;
}
