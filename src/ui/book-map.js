/**
 * 全书与过程记录的**纯派生**。
 *
 * 这个 module 只把书级事实翻成「部件要显示的状态键与行」——不渲染 DOM、不读盘、不发请求。
 * 文案一律由调用方用 `copyText(key)` 取；本文件不写用户可见字面量。
 *
 * 状态词口径：
 *  - 材料／方案／章节安排／成书用《用户侧概念模型》的对象状态词（copy 目录里的键）；
 *  - 章走 `rules.chapterReviewState`（12-28 表，唯一判据），这里只把事实凑齐；
 *  - 意见四态从 `pendingReviews[].status` ＋ 章级活跃档推出。
 */

import { copyText } from "../copy.js";
import {
  PROPOSAL_DIR_REL,
  READER_QUESTIONNAIRE_ISSUED_REL,
  chapterRel,
  convertedSourceRel,
  gateProposalFileName,
  goldChapterNo,
  productFamilyPathFor,
  sameArtifactRel,
  skipStepKindOf,
} from "../domain-rules.js";
import {
  chapterAuditIsStale,
  convertedState,
  isDemoBook,
  originalPreviewOpenable,
  originalSourceRel,
} from "./view-rules.js";
import { chapterIsDone, chapterReviewState, deriveDoneSet, hasPendingReview } from "./rules.js";

const NO_LIST = Object.freeze([]);

function listOf(value) {
  return Array.isArray(value) ? value : NO_LIST;
}

function eventsOf(coreData) {
  return listOf(coreData?.events);
}

function chapterStatusOf(coreData) {
  return listOf(coreData?.chapterStatus);
}

function pendingReviewsOf(meta, coreData) {
  const fromCore = coreData?.pending?.reviews;
  if (Array.isArray(fromCore)) return fromCore;
  return listOf(meta?.pendingReviews);
}

function workFilesOf(book) {
  const files = book?.work?.data?.files;
  return Array.isArray(files) ? files : NO_LIST;
}

function shapeOf(book) {
  return book?.process?.data?.shape ?? null;
}

/** 书级身份：书名、用途（已知时）、建书时那句粗目标。 */
export function bookIdentityOf(meta) {
  const route = meta?.route === "blueprint" ? "blueprint" : meta?.route === "human" ? "human" : null;
  return {
    name: typeof meta?.name === "string" ? meta.name : "",
    route,
    routeKey:
      route === "blueprint"
        ? "gate.fact.routeBlueprint"
        : route === "human"
          ? "gate.fact.routeHuman"
          : null,
    goal: typeof meta?.goal === "string" ? meta.goal : "",
  };
}

/** 材料按份：每份的状态键、可打开的原件／转换稿。 */
export function materialRowsOf(meta) {
  const sources = listOf(meta?.sources);
  return sources.map((source) => {
    const file = typeof source?.file === "string" ? source.file : "";
    const state = convertedState(source);
    let statusKey = "materials.status.notStarted";
    if (state === "ok") statusKey = "materials.status.done";
    else if (state === "failed") statusKey = "materials.status.failed";
    else if (meta?.converting === true) statusKey = "materials.status.converting";
    return {
      file,
      role: typeof source?.role === "string" && source.role !== "" ? source.role : null,
      state,
      statusKey,
      originalRel:
        file !== "" && originalPreviewOpenable(file) ? originalSourceRel(file) : null,
      convertedRel:
        state === "ok" && typeof source?.md === "string" && source.md !== ""
          ? convertedSourceRel(source.md)
          : null,
    };
  });
}

/** 整组材料的摘要状态键（每份明细仍在行里）。 */
export function materialsSummaryKeyOf(meta) {
  const sources = listOf(meta?.sources);
  if (sources.length === 0) return "materials.empty.title";
  const states = sources.map((source) => convertedState(source));
  if (states.includes("failed")) return "materials.status.failed";
  if (meta?.converting === true || states.includes("pending")) {
    return meta?.converting === true ? "materials.status.converting" : "materials.status.notStarted";
  }
  return "materials.status.done";
}

/** 材料锁定：进入读材料之后不能再加、换、拿掉。 */
export function materialsLockedOf(meta) {
  return Number(meta?.phase) > 1 || meta?.exploreConfirmed === true;
}

/** 读材料报告状态键。 */
export function reportStatusKeyOf(meta) {
  if (meta === null || meta === undefined) return null;
  if (meta.exploreConfirmed === true) return "report.status.accepted";
  if (meta.status === "awaiting-explore") {
    return meta.exploreConfirmed === true ? "report.status.accepted" : "report.status.awaiting";
  }
  if (
    (meta.status === "running" || meta.status === "active") &&
    (meta.pendingStage === "explore" || Number(meta.phase) === 2)
  ) {
    return Number(meta.exploreRedoCount) > 0 ? "report.status.redoing" : "report.status.aiReading";
  }
  return null;
}

/** 学完能做到的那几条状态键。 */
export function goalsStatusKeyOf(meta) {
  if (meta === null || meta === undefined) return null;
  if (meta.status === "awaiting-explore" && meta.exploreConfirmed === true) return "goals.status.awaiting";
  if (Number(meta.phase) >= 3) return "goals.status.accepted";
  if (meta.exploreConfirmed === true && meta.status !== "awaiting-explore" && meta.goalDocVersion != null) {
    return "goals.status.accepted";
  }
  return null;
}

/** 读者情况问卷状态键（不填不给状态、不挡路）。 */
export function questionnaireStatusKeyOf(meta, coreData, workFiles) {
  const returned =
    typeof coreData?.readerQuestionnaireReturn === "string" &&
    coreData.readerQuestionnaireReturn.trim() !== "";
  if (returned || (typeof meta?.answerer === "string" && meta.answerer !== "")) {
    return "questionnaire.status.returned";
  }
  const issued = listOf(workFiles).some((file) =>
    sameArtifactRel(file?.path, READER_QUESTIONNAIRE_ISSUED_REL),
  );
  if (issued) return "questionnaire.status.sent";
  return "questionnaire.pending.optional";
}

/** 三次拍板：每关的最新提案、状态与预览件。 */
export function planRowsOf(events) {
  const list = listOf(events);
  const rows = [];
  for (const gate of [1, 2, 3]) {
    let proposal = null;
    let decision = null;
    for (const event of list) {
      if (event?.type === "textbook/gate-proposal" && Number(event.data?.gate) === gate) proposal = event;
      if (event?.type === "textbook/gate-decision" && Number(event.data?.gate) === gate) decision = event;
    }
    let statusKey = null;
    const version = proposal === null ? null : Number(proposal.data?.version);
    if (proposal !== null) {
      const decidedVersion = decision === null ? null : Number(decision.data?.version);
      const decided = decidedVersion !== null && Number.isFinite(version) && decidedVersion >= version;
      if (decided) {
        statusKey = decision.data?.approved === true ? "gate.status.decided" : "gate.status.redoing";
      } else {
        statusKey = "gate.status.awaiting";
      }
    }
    rows.push({
      gate,
      nameKey: `gate.fact.name${gate}`,
      statusKey,
      version: Number.isFinite(version) && version >= 1 ? version : null,
      rel:
        Number.isFinite(version) && version >= 1
          ? `${PROPOSAL_DIR_REL}/${gateProposalFileName(gate, version)}`
          : null,
      title:
        proposal !== null && typeof proposal.data?.title === "string" ? proposal.data.title : null,
    });
  }
  return rows;
}

/** 方案整组的状态键：取最远一关已有状态的那一格。 */
export function planSummaryStatusKeyOf(planRows) {
  const rows = listOf(planRows);
  for (let index = rows.length - 1; index >= 0; index -= 1) {
    if (typeof rows[index]?.statusKey === "string") return rows[index].statusKey;
  }
  return null;
}

/** 章节安排的状态键。 */
export function outlineStatusKeyOf(meta, events, coreData) {
  const list = listOf(events);
  let decision = null;
  for (const event of list) {
    if (event?.type === "textbook/outline-decision") decision = event;
  }
  if (decision !== null) {
    return decision.data?.approved === true ? "gate.status.decided" : "gate.status.redoing";
  }
  if (meta?.status === "awaiting-outline") return "gate.status.awaiting";
  if (Number(meta?.phase) > 3 || meta?.goldSealed != null) return "gate.status.decided";
  return null;
}

/** 章节列表（先看 meta.outline.chapters，再看 `工作区/outline` 的原文）。 */
export function outlineChaptersOf(meta, coreData) {
  const fromMeta = meta?.outline?.chapters;
  if (Array.isArray(fromMeta)) return fromMeta;
  if (typeof coreData?.outline === "string" && coreData.outline !== "") {
    try {
      const parsed = JSON.parse(coreData.outline);
      if (parsed !== null && typeof parsed === "object" && Array.isArray(parsed.chapters)) {
        return parsed.chapters;
      }
    } catch {
      /* 原文不是 JSON：没有可读的章节清单，不猜。 */
    }
  }
  return NO_LIST;
}

/** 章节安排在盘上的那一份（预览用；老名／新名都认）。 */
export function outlineRelOf(coreData, workFiles, options = {}) {
  const { contract = null, bookName = null } = options;
  const familyRel = productFamilyPathFor("章节安排", {
    contract: contract === "new" ? "new" : "legacy",
    bookName,
  });
  const files = listOf(workFiles);
  const found = files.find((file) => sameArtifactRel(file?.path, familyRel));
  if (found !== undefined) return found.path;
  return typeof coreData?.outline === "string" ? familyRel : null;
}

/** 成书状态键。 */
export function finalStatusKeyOf(meta) {
  if (meta === null || meta === undefined) return null;
  if (meta.status === "delivered") return "book.status.done";
  if (meta.status === "awaiting-final-approval") return "final.status.awaiting";
  const running = meta.status === "running" || meta.status === "active";
  if (
    running &&
    (Number(meta.phase) === 6 || meta.pendingStage === "final" || meta.pendingStage === "merge")
  ) {
    return "final.status.checking";
  }
  return null;
}

/** 最后检查清单（meta.finalChecks 或账本里最近一条 quality 事件）。 */
export function finalChecksOf(meta, events) {
  let checks = Array.isArray(meta?.finalChecks) ? meta.finalChecks : null;
  if (checks === null) {
    let quality = null;
    for (const event of listOf(events)) {
      if (event?.type === "textbook/quality" && Array.isArray(event.data?.checks)) quality = event;
    }
    checks = quality === null ? null : quality.data.checks;
  }
  if (!Array.isArray(checks) || checks.length === 0) return null;
  const passed = checks.filter((check) => check?.ok === true).length;
  return { passed, total: checks.length, checks };
}

function activeKindOf(chapterActive, n) {
  if (chapterActive instanceof Map) return chapterActive.get(n) ?? null;
  if (chapterActive !== null && typeof chapterActive === "object") return chapterActive[n] ?? null;
  return null;
}

function hasChapterFileOf(n, found, workFiles) {
  if (typeof found?.written === "boolean") return found.written;
  const files = listOf(workFiles);
  if (files.length === 0) return true;
  return files.some((file) => sameArtifactRel(file?.path, chapterRel(n)));
}

function auditFactOf(seg) {
  const facts = listOf(seg?.artifactFacts);
  for (const fact of facts) {
    if (fact === null || typeof fact !== "object") continue;
    const path = typeof fact.path === "string" ? fact.path : "";
    if (fact.kind === "检查记录" || /(^|\/)audit-\d+\.md$/.test(path)) return fact;
  }
  return null;
}

/** 一条意见的四态键。 */
export function opinionStatusKeyOf(review, activeKind) {
  if (review?.status === "revoked") return "opinion.status.revoked";
  if (review?.status === "applied") return "opinion.status.fixed";
  if (review?.status === "sent") return "opinion.status.fixing";
  if (review?.status === "pending") {
    if (review?._source === "gold") return "opinion.status.pending";
    return activeKind === "writing" ? "opinion.status.fixing" : "opinion.status.pending";
  }
  return "opinion.status.pending";
}

/** 某一章的意见（四态键按当时的章级活跃档算）。 */
export function opinionsOfChapter(pendingReviews, n, activeKind) {
  return listOf(pendingReviews)
    .filter((review) => Number(review?.chapter) === Number(n))
    .map((review) => ({
      review,
      statusKey: opinionStatusKeyOf(review, activeKind),
    }));
}

/** 章行：状态（12-28 表）、样章标记、可定点修改与否、意见。 */
export function chapterRowsOf(input = {}) {
  const { meta = null, coreData = null, workFiles = NO_LIST, processSegs = NO_LIST, chapterActive = null } = input;
  const chapterStatus = chapterStatusOf(coreData);
  const pendingReviews = pendingReviewsOf(meta, coreData);
  const goldNo = goldChapterNo(meta);
  const goldOpinions = listOf(meta?.goldOpinions).map((opinion) => ({
    ...opinion,
    chapter: Number.isSafeInteger(opinion?.chapter) ? opinion.chapter : goldNo,
    _source: "gold",
  }));
  const allOpinions = [...pendingReviews, ...goldOpinions];
  const events = eventsOf(coreData);
  const outline = outlineChaptersOf(meta, coreData);
  const statusCount = chapterStatus.reduce((max, row) => {
    const n = Number(row?.n);
    return Number.isSafeInteger(n) && n > max ? n : max;
  }, 0);
  const segCount = listOf(processSegs).reduce((max, segment) => {
    const match = /^chapter-(\d+)$/.exec(String(segment?.key ?? ""));
    if (match === null) return max;
    const n = Number(match[1]);
    return Number.isSafeInteger(n) && n > max ? n : max;
  }, 0);
  const total = Math.max(outline.length, statusCount, segCount);
  const doneSet = deriveDoneSet(events, goldChapterNo(meta));
  const demo = isDemoBook(meta);
  const rows = [];
  for (let n = 1; n <= total; n += 1) {
    const chapter = outline[n - 1] ?? {};
    const found = chapterStatus.find((row) => Number(row?.n) === n);
    const seg = listOf(processSegs).find((segment) => segment?.key === `chapter-${n}`);
    const activeKind = activeKindOf(chapterActive, n);
    const written = hasChapterFileOf(n, found, workFiles);
    const audited =
      typeof found?.audited === "boolean" ? found.audited : auditFactOf(seg) !== null;
    const auditStale = chapterAuditIsStale(processSegs, n) || seg?.chapterGate?.reason === "stale";
    const pending = hasPendingReview(pendingReviews, n);
    const localDone = chapterIsDone(chapterStatus, doneSet, pendingReviews, n);
    const state = chapterReviewState({
      written,
      audited,
      serverDone: typeof found?.done === "boolean" ? found.done : null,
      gate: seg?.chapterGate ?? null,
      pending,
      activeKind,
      demo,
      localDone,
      auditStale,
      hasAuditRecord: audited || auditStale,
    });
    const goldMark =
      goldChapterNo(meta) === n &&
      (Number.isSafeInteger(meta?.goldChapter) || meta?.goldSealed != null);
    rows.push({
      n,
      title: found?.title ?? chapter?.title ?? "",
      outline: typeof chapter?.outline === "string" ? chapter.outline : "",
      written,
      done: localDone,
      state,
      goldMark,
      opinions: opinionsOfChapter(allOpinions, n, activeKind),
      activeKind,
      canDeepModify: seg?.canDeepModify === true,
      chapterSegKey: `chapter-${n}`,
    });
  }
  return rows;
}

/** 第 N 章正文在盘上的那一份（老名／新名由 workFiles 先认）。 */
export function chapterOpenRelOf(n, input = {}) {
  const { workFiles = NO_LIST, contract = null } = input;
  const found = listOf(workFiles).find((file) => sameArtifactRel(file?.path, chapterRel(n)));
  if (typeof found?.path === "string" && found.path !== "") return found.path;
  return chapterRel(n, contract === "legacy" ? "legacy" : "new");
}

/** 已完成章数／总章数（从章行同一份判据里数）。 */
export function chapterProgressOf(rows) {
  const list = listOf(rows);
  return { done: list.filter((row) => row.done === true).length, total: list.length };
}

/** 跳过／自动越过的读数（未验与已声明免验分开）。 */
export function skippedReadoutsOf(meta) {
  return listOf(meta?.skippedSteps).map((skip) => {
    const kind = skipStepKindOf(skip);
    return {
      kind: kind === "afk" ? "afk" : kind === "user" ? "user" : "unknown",
      label: typeof skip?.label === "string" ? skip.label : "",
    };
  });
}

/** 检查记录对账读数：只对「有检查记录」或「已判旧」的章给一行。 */
export function auditReadoutsOf(input = {}) {
  const { meta = null, coreData = null, processSegs = NO_LIST } = input;
  const chapterStatus = chapterStatusOf(coreData);
  void meta;
  const ns = new Set();
  for (const row of chapterStatus) {
    const n = Number(row?.n);
    if (Number.isSafeInteger(n) && n > 0) ns.add(n);
  }
  for (const segment of listOf(processSegs)) {
    const match = /^chapter-(\d+)$/.exec(String(segment?.key ?? ""));
    if (match !== null) ns.add(Number(match[1]));
  }
  const out = [];
  for (const n of [...ns].sort((a, b) => a - b)) {
    const found = chapterStatus.find((row) => Number(row?.n) === n);
    const seg = listOf(processSegs).find((segment) => segment?.key === `chapter-${n}`);
    const stale = chapterAuditIsStale(processSegs, n) || seg?.chapterGate?.reason === "stale";
    const hasAudit = found?.audited === true || auditFactOf(seg) !== null;
    if (!stale && !hasAudit) continue;
    out.push({ n, stale, copyKey: stale ? "record.fact.auditStale" : "record.fact.auditCurrent" });
  }
  return out;
}

/**
 * 「回到上一次拍板时存的那一版」要用的快照号。
 * 书级快照列表由 `/textbook/events` 按序号倒序给出；只取最近一个合法序号，
 * 不提供选更早快照的入口（设计：只用最近一次拍板时存的那一版）。
 * @param {Array<{seq?: number}>|null|undefined} snapshots
 * @returns {number|null}
 */
export function latestRollbackSnapshotOf(snapshots) {
  const list = Array.isArray(snapshots) ? snapshots : [];
  let latest = null;
  for (const snapshot of list) {
    const seq = snapshot?.seq;
    if (!Number.isSafeInteger(seq) || seq < 0) continue;
    if (latest === null || seq > latest) latest = seq;
  }
  return latest;
}

/** 需要的书级上下文（壳给的 prop 里抽出来，供 detail 复用）。 */
export function bookContextOf(book) {
  return {
    coreData: book?.core?.data ?? null,
    workFiles: workFilesOf(book),
    shape: shapeOf(book),
    processSegs: book?.process?.data?.segments ?? NO_LIST,
  };
}

/** 一个副本任意状态的中文文本（只读调用 copyText，方便组件直接显示）。 */
export function statusTextOf(key) {
  return typeof key === "string" && key !== "" ? copyText(key) : null;
}
