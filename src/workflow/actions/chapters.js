/**
 * 动作族模块（架构评审候选 3，2026-09-01 拆分）：actChapters
 * 从 src/workflow.js 平移（架构评审候选 3，2026-09-01）。
 *
 * interface 已收窄成**一个请求对象**
 * （`{ ctx, action, sessionId, project, body }`）并返回 `{status, json}`——
 * `_req` 与 `res` 两个传输参数都已从 interface 上消失（`res` 由 `handleAction` 那一次
 * `sendJson` 写出，落盘边界随它）。
 *
 * ⚠️ **本文件不许删、不许合、不许改名**：动作族 id ≡ 本文件名这一点被
 * `test-contract-action-catalog.mjs` 从**源码文本**锚定（它正则抠 `workflow.js` 的
 * `HANDLER_OF_FAMILY` 字面量表并要求 handler 绑定名匹配 `act[A-Z]\w*`）；
 * 另有 `test-context-vocabulary.mjs` 把「探查」钉在 `gates.js`、
 * `test-gate-write-points.mjs` 点名读本目录下的族文件。
 * ⇒ 改完之后本文件会变得**近乎空壳**——**那是承重件不是忘了删**。
 * 共享工具来自 ../engine.js。
 */
import {
  assertSessionOwned,
  // 源探查「盘上产物齐没齐」的唯一一份判据（置态/放行/交工三处共用）。
  exploreArtifactProblems,
  // 判定那一档派单的读物（每份转换稿的开头片段 ＋ 标题行清单 ＋ 路径）
  // **现读现抽**——抽取要读盘，而 `dispatch-assembly` 是纯函数（同输入同输出），所以读盘那一半在这儿。
  materialSurveyInput,
  goldN,
  // 大纲落盘那一刻把章级流水线**按章数铺满**（每章一条轨）
  ensureChapterPipelineSize,
  stageLabel,
  projectDir,
  readMeta,
  updateMeta,
  waived,
  // `other` 的读取口只此一个——**点名它放行的是哪一条检查**（可选章号）。
  // 直接写 `waived(project, 'other')` 会被 `test-gate-write-points.mjs` 当场判红（旧的一票整族形状）。
  otherWaiverFor,
  // **逐点豁免**的判据单点——把一组点按「点名放弃的」与「没点名的」分开。
  // 三处覆盖读取点（outline 未认领、单章缺覆盖、单章写进已划掉的点）与单章上限那一步共用它，
  // ⛔ 不许在调用点自己 `filter`（那会长出第二份「怎么算被点名」）。
  splitWaivedPoints,
  appendEvent,
  // 章数对账读数按「同一本书、同一对 decided/actual」去重——
  // 驳回后重交看到的是同一件事，不重复刷同一条读数。
  readEvents,
  // 站 3 那一个停点的人读提示——同一个
  // `awaiting-explore` 状态值下的**第二个**停点那一句（与 `EXPLORE_DONE_HINT` 同一族）。
  STATION_GOALS_DONE_HINT,
  workFile,
  writeWork,
  writeSelectionRecord,
  discardSelectionRecord,
  // 交付物四族的写口（按签名挑落点 ＋ 建父目录）与签名判法。
  writeDeliverableFile,
  outlinePath,
  contract,
  chapterPath as chapterAbsPath,
  reportDir,
  // 「风格线逐条交代去向」的**唯一写入口**（本跳只做判定，写与刷镜像
  // 都在 engine 那一处；演示书的终检那一趟调的是同一个函数）——原先本文件直接调 `updateStyleLineMirror`，
  // 那一格随之搬进写入口，本文件不再需要它。
  applyStyleDisposals,
  sealGoldStandard,
  // ⚠️ 本文件**不再**直接调 `handoff`（之后两处都走 `handoffAndDrive`）。
  //    `handoff` 不是不能用，而是这两处都属「交办之后得有人推」那一族——真书由被唤醒的主 AI 推，
  //    演示书没有主 AI，漏了补 kick 就停死在 `running`。判据与理由只在 engine 的 `handoffAndDrive` 一处。
  handoffAndDrive,
  chapterArtifacts,
  chapterDone,
  // 「这一章有没有机器记下的交工」——合稿／终检要按**交工事件**全量对账，⛔ 不按 `chapterDone`
  // （后者含账本零 open：带 open 的章会从「已交工」里消失，于是拒收文案变成「没交工」而不是点名它）。
  chapterHasSubmitEvent,
  // 字数兜底/实际读数的单点（与面板、交付清单同一份）。
  chapterWordReading,
  noteStyleSpecChange,
  writeSnapshot,
  proposeGate,
  proposeRevision,
  // 第 2 关改选体裁重出（ADR-0078 决策 3）：写点要读当前折叠态里的 `formRequest`，⛔ 不自己扫账本。
  foldGate,
  // `vM` 兼容兜底的**盘上判据**只有这一份（`actions/chapters.js` 的 gate 内联按它取该关
  // 最新版次；⛔ 本文件不另写一份 readdir）。
  proposalFilesOnDisk,
  advance,
  countProposals,
  scaffoldResidue,
  stripLoaderRegion,
  specFingerprint,
  styleSpecDeclaresNoExercises,
  // 章末带读手册的 G1′／G3′ 判据（读 style-spec 的那一半；
  // 纯判据住 `src/workflow/chapter-handbook.js`）。⛔ 不进 `runQualityChecks`：章级过目要当场看得见。
  // ⚠️ G2′ 已随 `ADR-0052` 决策 2 退役。
  chapterHandbookReading,
  runQualityChecks,
  EXPLORE_DONE_HINT,
  FINAL_CHECK_DONE_HINT,
  kick,
  // 终检交工把书置成 `awaiting-final-approval` 之后要**自己**再推一趟（见那一支的注解）。
  // `isRunning` 是「别起第二条状态机」的既有判据（`kick` 不幂等）——⛔ 不在这里另写一份 `runners.has`。
  isRunning,
  // 终检闸门求值那一刻的第三个触发点——机器自己把「正文改过、检查记录
  // 变旧」的章重审一遍（`stale-reaudit.js` 经 `setStaleReauditHook` 装进引擎；⛔ 本文件不 import
  // 那个模块——它 import 本文件，反向就是环）。
  runStaleReaudit,
  buildStageBrief,
  // 站 8 的回包只发「站卡 ＋ 交付必需的机器格」（按站显式清单，那一轮再扩）。
  stageBriefPayload,
  // 派单正文改机器代填——形状出处按层级切节（终检那一档是 §十 的一节）。
  pickSections,
  // 数「此时还有几个小助手在跑」**只此一份实现**——暂停那一族用的就是它
  // （`collab-signals.js` 的 pause、`gates.js` 重做前那道闸），本跳复用，⛔ 不另写一份计数。
  countRunningSubagents,
  // 2026-12 章审计失败 AFK 叫醒：只叫醒主笔让它按账本 hint
  // 看报告或重派，⛔ 不在这里自动重复派审计（那会绕开轮次上限与主笔的节奏）。
  wakeMainAI,
  // 章级流水线阶段的**唯一写入口**（真书这一跳与演示支那几步共用它）。
  recordChapterStage,
  // 派单件里「这份骨架自己的写法指引」那一格的读点——读
  // `values.form` ＋ 体式文件那一节全文（在**这一层**读盘，拼装器仍是纯函数）。
  formGuideReading,
  // 2026-12 起始包那一轮：站 7 选卡派单的「起点」那一格——读 `meta.starterPack` 并**复核**盘上
  // 那一份包（格在包认领的集合里、包不 stale、书真的选了体式；⛔ 不信任账上的包名）。读盘在 engine 那一处。
  outlineStarterPackFor,
  // 站 7 交工那一跳的**写点**（07 的 values ＋ 渲染件）。
  // ⛔ 这里不另拼第二份「卡池从哪来」或「07 怎么落盘」——两边都只在 engine 那一处。
  saveOutlineComposition,
  // 验六条 ＋ 渲染那两步与 AFK 选卡回路**共用这一份**（⛔ 不各写一遍）。
  prepareOutlineComposition,
  // 写作面两档的「本章章节形态」切片（读组合＋卡池，在动作层做）与
  // 章交工那一刻的版本比对（不一致 400 点名「规范过期」，写作中途不打断）。
  chapterFormDispatchReading,
  chapterFormStaleProblem,
  // 「书夹相对路径 → 盘上真落点」的读口（老书兜底）——写作规范里带目录的指针按它解析，
  // ⛔ 本文件不拼第二份书夹路径表（裸名那一半走 `workFile()`）。
  bookRelOnDisk,
} from '../engine.js'
// 检查期计波（`checking-liveness/01`）：派发/交工入口只调这一份，燃料与指纹都归它。
import {
  CHECKING_DECISION_TITLE,
  appendCheckingAppendix,
  checkingDispatchBlocked,
  checkingConvergenceProblems,
  checkingReadings,
  checkingStopTextOf,
  discoveryAuditReportPath,
  discoveryAuditReportRel,
  discoveryDispatchPlacement,
  markCheckingConverged,
  noteCheckingWave,
  recordDiscoveryRound,
  settleCheckingTerminal,
  syncCheckingState,
} from '../checking-readings.js'
// 章节安排的**两代落点**与「盘上真有的那一份」（范例章审计矩阵那一格的唯一对账口径；
// ⛔ 本文件不另写一份「outline.json 还是 outline.md」的扩展名表）。
// 与 `actions/books.js` 同形：路径族从 `engine/paths.js` 直取，不借道 engine 再导出（不撑宽那个导出面）。
import { outlineRelCandidates, outlineRelOnDisk } from '../engine/paths.js'
// 路线默认出口只有一处（ADR-0066）：缺 `meta.route` 时落到 `DEFAULT_ROUTE`（人读）。
import { routeOf } from '../route-default.js'
// 站 7 的选卡回路：AFK 开着又缺 `values` 时，机器在**收下交工之前**取组合
// 走这一条（与 AFK 到站 7 时补组合**同一份**实现）；⛔ 本文件不另写一遍派单循环。
import { collectOutlineComposition } from '../afk-takeover.js'
// **只读操作地图**：四项事实（谁动手／凭据／失败看哪／通道）＋ 语料条目名单
// 全部从生产枚举现算。本文件只当入口，⛔ 不在这里手写站表（事实来源见那个模块的文件头）。
import { workbenchMapOf } from '../workbench-map.js'
// 2026-12 组合形态那一轮（`spec.md` D5）：组合的六条判据**只有一份**（纯模块 `workflow/composition.js`）。
// 此后本文件不再直接吃它：验六条 ＋ 渲染都收进 engine 的
// `prepareOutlineComposition`（AFK 选卡回路吃同一份），本文件只把它折成站 7 交工那一刻的 400。
// 章级切片 `工作区/知识结构.md` 的确定性派生（零 LLM）。
// 它跟着 book.md 一起交付，但⛔ 不拼进 book.md（书的正文边界不变）。
import { writeKnowledgeStructure } from '../knowledge-structure.js'
import { starterPackDefaultChapterOf } from '../starter-packs.js'
import { familyOf, reject, accept } from '../action-runner.js'
// 按键成功那一刻要注入主会话的那一句（9 行住 `notice-text.js`，⛔ 不手抄）。
import { keyNoticeText, KEY_NOTICE_MARKER } from '../notice-text.js'
// 驳回意见的逐条交代契约（拆条落账在 `gates.js` 的 `final-redo-items`；
// 本文件只负责「交工那一刻与落账那份条目集逐条对齐」，判据形状住在 `final-redo.js` 一处）。
import { finalRedoCheckProblem, mergeFinalRedoCheck, finalRedoCheckText } from '../final-redo.js'
// 章审计的**通过语义**单点——`passed` 从 issues（level＋status）与跨轮账现算、
// 读数行 `{errors_open, warnings_open, prompts_open, fixed, accepted}` 与形状问题都在那一份实现里。
// ⛔ 章交工闸／范例章提审／合稿与终检／界面摘要都读它，不各写一份「怎么算通过」。
// `auditRejectLine` 是「拒收文案只有一个数」的唯一出口。
import { auditVerdict, auditRejectLine, readingsLine, auditShapeRejectReason, auditScopeOf, auditLevelBlocks, AUDIT_READING_KEYS } from '../../audit-semantics.js'
// payload 字段词汇层（层一）。⚠️ 本文件三处「理由类」字段
//   （`volumeReason` / `goldChapterReason` / 抽查意见处置 `how`）**共用 `CHAPTER_SIDE_REASON_MAX`**——
//   它们真的是同一个「人读理由句」那一档；而 `label` / `detail` / 撤销备注各自是另一档。
import {
  textField,
  textFieldRaw,
  textCoerced,
  CHAPTER_SIDE_REASON_MAX,
  OUTLINE_POINTS_MAX,
  // ADR-0067：教学点预算的文件名／落点与 schema 判据（根级声明，经这一个出口取——本文件
  // ⛔ 不直达 `src/outline-limits.js`，那会让它的直接入口闭集变宽）。
  BUDGET_FILE_NAME,
  BUDGET_REL,
  budgetProblems,
  PROGRESS_LABEL_MAX,
  PROGRESS_DETAIL_MAX,
  // 派单那「一句叮嘱」的长度档（与人读的改进方向同档）。
  AGENT_ASSIGN_NOTE_MAX,
} from './payload-fields.js'
// 章数上下限都不判（1 章也可交）；站 6 拍板的章数／卷结构是**硬对账**（ADR-0067）
// （`工作区/决策/06.json` 的 `values.chapters`，读侧单点在 `workflow/decisions.js`）——
// 篇幅档位那张表连同 `deriveLengthPlan` 一起删了，⛔ 这里不另立一份上限、也不新造建议区间。
import { readDecisionChapterCount, readDecisionValues } from '../decisions.js'
// 2026-10 确认点重构那一轮（票面落点 (c)）：**派单前的硬闸**——站 5 的前置
// （站 4 的结论件 ＋ 它指的那份正文）缺一件就**不开这一站**、当场报错。
// ⚠️ 判据本体（「件在不在」）在 `decision-record.js`，⛔ 本文件不另写一份存在性判定。
// 用户写了意见 ⇒ 自动暂停（判定与落账只此一处，三条意见通路共用）。
// 站 7 缺 values ＋ AFK 开着时，选卡回路两路都不过要停 AFK——落哪一档用 `afk-stop.js` 的同一份枚举。
import { AFK_STOP_SHAPE, pauseAfkOnUserVoice, stopAfk } from '../afk-stop.js'
// 终检交工那一跳要读「这本书的自动跑开着没有」——读面只此一处（`afkOn`），
// ⛔ 不在这里自己 `meta.afk?.on === true` 另写一份判据。
// 体式唯一权威那一轮：第 2 关交工要与**预选**对账（`afkPresetOf()` 是那格的唯一读口）；
// 写作规范 frontmatter 的 `form` 要问盘上真有哪几份——读盘点用本文件已有的
// `readFormAssetTexts()`（与写点判 `values.form` 存在性同一份），⛔ 不另读一遍目录。
import { afkOn, afkPresetOf } from '../afk.js'
import { STATION_OF_GATE, STATION_GOALS, stationPreconditionProblem, PROPOSAL_POINTER_RE, isPointerOnlyText } from '../decision-record.js'
// 站 3 那一趟的产物（`工作区/目标-vM.md`）——名字、版本规则
// 与渲染**只有一处**（`workflow/goal-doc.js`），⛔ 本文件不手拼文件名、也不自己数版本。
import { goalDocRel, GOAL_COUNT_MAX, nextGoalDocVersion, writeGoalDoc } from '../goal-doc.js'
// 收卷人闭集（唯一出处＝探索确认契约）——回卷载荷闸与 `meta.answerer`
// 写点都用它，⛔ 本文件不手抄「本人／监护人／老师」那份名单。
import { EXPLORE_CONFIRM_ANSWERERS } from '../../explore-confirm-contract.js'
// 通用对象判据从零依赖叶子取（同形不同名的抄件已清）。
// 本文件用它当「审计记录读得出那一层」的唯一判据（解析结果是对象，不是 null／数组／标量）：
// 读取侧、交工闸、合稿闸、读数快照都调它，⛔ 不各写一份「什么算读得出」。
import { isPlainObject } from '../../plain-object.js'
// `values.boards` 那一格的形状判据**只有一份**（纯叶子
// `src/board-values-contract.js`）——工具面读它、这一处写点读它、读侧的历史坏值点名也读它。
// ⛔ 别在这里另拼一半形状判断（那正是「三处各拼一份」那条纪律要治的病）。
import { valuesBoardsProblems, boardIdProblems } from '../../board-values-contract.js'
// 写作规范里的**悬空指针**与**第 2 项自指**扫描器：纯函数、零 I/O、
// 不抛——文件在不在由本文件注入 `exists()`（裸名 `workFile()`／带目录 `bookRelOnDisk()`）。
// ⛔ 提示语表不在这里另抄一份（它只住 `decision-record.js` 的 `PROPOSAL_POINTER_HINTS`）。
import { scanStyleSpecPointers } from '../../style-spec-pointers.js'
// 期二实施那一轮：`values.form` 那一格的形状闸**只有一份**（纯叶子 `src/form-asset.js`）——
// 工具面抛形状错、这一处写点 400（形状 ＋ 存在性 ＋ 支持矩阵），⛔ 不在这里另拼一份。
import { FORM_DIR_REL, FORM_ROUTE_VALUES, formSelectionProblems, packLawSectionOf, packValueProblems } from '../../form-asset.js'
// 写作规范 frontmatter 的唯一解析处（`src/frontmatter.js`）——体式唯一权威那一轮要读
// `style-spec.md` 顶部那一行的 `form:`，⛔ 不在这里另写一份 `---` 围栏正则。
import { splitFrontmatter } from '../../frontmatter.js'
import { readFileSync, existsSync, readdirSync, realpathSync } from 'node:fs'
import { isAbsolute, join, sep } from 'node:path'
import { normalizeTeachingFocus, normalizeKnowledgePointDifficulties, outlinePointsCoverage, chapterRel, chapterName, auditRel, auditName, okMaterialNumbers, standingGate, knowledgeShardRel, FINAL_AUDIT_SCOPES, finalAuditReportName, finalAuditReportRel, placeholderWordingHits, CHAPTER_COUNT_POLICY_TEXT, volumeStructureProblems, volumeNameOf, rawValueText, progressFieldProblem, progressLineShapeProblem, checkBlocksDelivery,
  // 章级知识点覆盖的比对键——**不另写一份规范化**，与 outline 那一跳
  // （`outlinePointsCoverage`）共用 `domain-rules` 这一份（去尾部括注/trim/全半角）。
  normalizeKnowledgePointTitle,
  // 2026-10 剔除流那一轮（F1 的「减」那一半）：本章 points ∩ `effective` 的**唯一派生**——
  // ⛔ 本文件不自己 `points.filter(...)`（那样会在这里长出第二份减法，正是本 effort 要治的病）。
  effectiveChapterPoints,
  // 2026-10 剔除流那一轮（F3）：成品那一跳要问**同一个反问题**（「被划掉的 title 在不在正文里」）
  // ⇒ 「怎么算在场」只此一份（与本章那一跳共用；本文件不另写第二份扫法）。
  excludedTitlesInText,
  // 本 effort 2026-10 知识图那一轮：人的裁决产物（`工作区/knowledge-map-exclusions.json`）
  // 那四个名字——被剔除的知识点**离开覆盖闸门判据面**，收口只此一处。
  KNOWLEDGE_MAP_EXCLUSIONS_REL, EXCLUSION_REASON_NOT_NEEDED, EXCLUSION_REASONS, EXCLUSION_BY_USER, addExclusion, removeExclusion,
  // 「写作规范五节标题在场」的**判定单点**——真书这一跳与演示支写盘之后
  // 共用它。⛔ 别再在本文件里手写第二份节标题数组（之前那份数组就活在本文件下面那一行）。
  styleSpecMissingSections,
  // 读者情况问卷的两个路径常量（书夹相对，唯一出处）。
  READER_QUESTIONNAIRE_ISSUED_FILE_NAME,
  READER_QUESTIONNAIRE_ISSUED_REL,
  READER_QUESTIONNAIRE_RETURNED_FILE_NAME,
  READER_QUESTIONNAIRE_RETURNED_REL,
  // 三件注入里第②件的路径（意图件）——错误文案与交办正文引它，
  // ⛔ 不在这里手拼第二份路径。
  READER_QUESTIONNAIRE_INTENT_REL,
  // 问卷**题面**的文件名与书夹相对路径（唯一出处）——
  // 本文件是它的**唯一写点**（探查交工那一跳），文件名／路径⛔ 不在这里手拼第二份。
  READER_QUESTIONNAIRE_TEXT_FILE_NAME,
  READER_QUESTIONNAIRE_TEXT_REL,
  // 读卷那一路交的**问卷判断**（`工作区/问卷判断.json`）
  // ——它是那一路自己的落点，本文件只拿它进位回包与账本读数（⛔ **不在本文件写它**）。
  READER_QUESTIONNAIRE_VERDICT_REL,
  // 审计读数落点的单一出处（清单那一行按它派生）。
  AUDIT_READINGS_FILE_NAME,
  // 2026-11 可组合板块二期（收口 review 硬①）：身份表的路径常量——写点判「体式的 `boards`
  // 在不在身份表」「正文注解逐不逐字」时按它读盘，⛔ 不在这里手拼第二份 `boards.json` 路径。
  BOARD_IDENTITY_REL,
  // 产物族路径的目录解析出口——本文件里那几处必读／必产件不再手抄清单的值。
  productFamilyPath,
  // 2026-11 书夹迁移那一轮评审修补：撞名回包与引擎那两处用**同一个**显示名。
  collisionDisplayName,
  // `stage-submit` 的 `uses` 只核**本阶段 must 包**——包登记行是唯一选择面
  // （`SPEC_ROWS` 由 `fragments.json` 派生），⛔ 不现扫目录、不另抄第二份包清单。
  SPEC_ROWS,
  // `values.style`／`values.size` 的「未知值 400 并点名可选值」——
  // 可选值从包登记表现算，⛔ 不手写清单。
  packChoicesForAxis,
  // 方案目录／工作区目录的**唯一形状出处**：gate 交工的指针路径按它拼，
  // ⛔ 不在这里手抄第二份 `工作区/方案`。
  PROPOSAL_DIR_REL,
  PROPOSAL_FILE_REF_RE,
  // 方案文件名模板（`关卡<gate>-v<version>.md`）——`vM` 的 400 文案点名叫它要写哪个版次时现拼，
  // ⛔ 不在文案里手抄一遍 `关卡N-vM.md`。
  gateProposalFileName,
  // 指针捕获段 → 书夹相对路径的**补全口径**（裸 `-v<n>.md` 按当前关卡补全、目录段怎么拼）
  // 与文件名形状同住 `domain-rules.js`，⛔ 本文件不另写一份。
  proposalPointerRef,
  WORK_DIR_NAME,
  // 章节安排的书夹相对路径（新 `工作区/outline.json`／老契约 `工作区/outline.md`）——
  // 本文件下面那条 409 文案引它，⛔ 不手抄第二份路径。
  outlineRel,
} from '../../domain-rules.js'
import { artifactDataForChapter, artifactDataForGate, artifactDataForStage, artifactDataForLabel } from '../artifact-fields.js'
// 派单正文的机器代填（纯函数、同输入同输出）——形状出处＝九份派发模板
// ＋ 终检那一节方法论文档，本动作只负责「读形状 ＋ 填值 ＋ 起子代理 ＋ 落账」。
import { DispatchShapeError, EXCERPT_PICK_KIND, auditGuideRelFor, dispatchKindSpec, dispatchKinds, selectPacks } from '../dispatch-assembly.js'
// 一档派单的「按档读盘 → 拼装 → 失败分档」收在这一扇门里：
// 本层只递 reader 表与调用方输入，再把结果翻译成 HTTP 码／落账。
import { buildDispatchPrompt } from '../dispatch-entry.js'
import { defaultSubagentDeadlineTracker, promptWithDeadline } from '../subagent-deadline.js'
// 九份模板的正文（`resources/` 下的原样导出层）：唯一读法是 `readResource`（分档答案，带 mtime+size 缓存）。
// 读不出这一个结局要**显式**处理（500 点名「读不出」），不再靠假串。
import { readResource, RESOURCES_DIR } from '../../content-lib.js'
// 派单档的语料 skill 名由 `shapeRel` 现算（⛔ 不手写「档 → skill」对照表）。
import { corpusSkillName } from '../../skill-corpus.js'
// 小说判决书（`工作区/报告/小说审计-<NN|全书>.json`）的信封判据——
// **纯校验**只住 `../audit-verdict.js`（本文件只做「读盘 ＋ 接线」）；报告路径也只在那一份模块里拼。
import { auditVerdictProblems, chapterBoundaryProblem, novelAuditReportRel } from '../audit-verdict.js'
// 章正文由机器从分片拼（机器是唯一写者）——拼装与拒收文案都只此一份。
import { verifyChapterAtSubmit, chapterAssemblyReject } from '../chapter-assembly.js'
// 拼章不再等主笔手动叫——小助手结算／主笔下一次动作时机器自己对账
// （落账与「只补缺、只重拼过期」的判据都住那一份，⛔ 本文件不另写一套）。
import { assembleChapterAndRecord, assembleStaleChaptersAndRecord, reconcileReadyChapters } from '../chapter-auto-assemble.js'
// 写章途中中断通道的数据面（PEP 幂等信号、按章路由、派发映射）。只由动作族调用，
// `engine.js` 不反向 import 它。
import {
  recordReviewSignal,
  recordWriterDispatch,
  recordWriterDispatchOutcome,
  recordChapterDispatch,
  recordChapterDispatchOutcome,
  CHAPTER_DISPATCH_KINDS,
  WRITER_DISPATCH_KINDS,
  advanceMidrun,
} from '../midrun-channel.js'
// 成品 `工作区/book.md` 的拼装口径**只此一份**（纯函数）——合并那一跳与
// 「最后检查阶段改章后重拼成品」都调它，⛔ 本文件不再自己拼一遍（两份拼装逻辑＝判据自己会漂）。
import { composeBook } from '../book-assembly.js'
import { deliverableCollisionBlock } from '../book-shape.js'
import { CROSS_AUDIT_TEMPLATE_REL, crossAuditRejectReason, judgeCrossAuditReport } from '../cross-audit.js'
// 跨章审计的**逐边清单**——读图那一步只住这里（动作层），
// 算出来的清单**当值**交给派发（`dispatchValues` 的 `edgeLedger`）与验货（`judgeCrossAuditReport`）
// 两边；`dispatchValues` 是纯函数，⛔ 它自己不读盘。
import { readCrossAuditEdgeLedger } from '../cross-audit-ledger.js'
// 那份**人的裁决产物**（`工作区/knowledge-map-exclusions.json`）的
// 读写侧——覆盖闸门与 `outline` 交办读的是**同一份集合**（「知识点 − 被剔除的」），而那份集合的
// 唯一读侧入口就是这个 `readCoverageCollection`（⛔ 闸门自己一个字不改）。
import { readCoverageCollection, readExclusions, writeExclusions, readSelectionScope } from '../knowledge-map-exclusions.js'
// 文海拾贝选材轴（ADR-0070）：模式读侧、选材记录校验、第 3 关／大纲／章交工与下游形状。
import {
  SELECTION_RECORD_REL,
  excerptThirdGateProblems,
  selectionOf,
  selectionRecordProblems,
  selectionValueProblem,
} from '../selection-axis.js'
// 交工那一跳的「outline 与图序」读数——排序本体住 `knowledge-order.js`，
// ⛔ 本文件不自己写拓扑排序，也不把这条读数接进任何拒收分支。
import { knowledgeOrderFromCoverage, orderReadingFieldsOf } from '../knowledge-order.js'
// 站 7 交办的按图清单文件：`buildStageBrief` 是纯读，
// 「每次派单现算并覆盖写」落在下面 `case 'stage-brief'` 的调用方（与终检汇总件同一条口径）。
import { refreshOutlineOrderFile } from '../outline-order-file.js'
// 写作面两个**既有槽**（`{{本章知识链位置说明}}`／`{{知识链前置小节}}`）的
// 「知识链」——读图那一步只住这里（动作层），读出来的两样**当值**交给 `dispatchValues`（它不碰盘）。
import { readKnowledgeChainGraph } from '../knowledge-graph-chain.js'
// 逐章那四档的**读者边界**那一份现算读数（「本章不许写什么」）。
// ⚠️ 它自己只走上面那个唯一读侧入口（`readCoverageCollection`）⇒ 这一层⛔ 不另写一份「怎么减」；
// 而「哪几档要它」只有一处声明（`BOUNDARY_DISPATCH_KINDS`，`DISPATCH_SPECS[kind].inputs` 里那一位
// 就是从它派生的），⛔ 本文件不抄第二份档名清单——**读什么由表驱动**（见 `DISPATCH_INPUT_READERS`）。
import { readReaderBoundary } from '../reader-boundary.js'
// 章级审计的跨轮账（上一轮 findings 含状态、本轮正文 diff、轮数上限与停）。
// 纯函数与读盘都住那一份；本文件只按动作层的位置读／写与接线（⛔ 不再本地抄一份快照／结算）。
import {
  STALE_REAUDIT_META_KEY,
  auditCycleReading,
  auditDispatchRoundVerdict,
  auditIssueKey,
  auditRoundsRowOf,
  auditStatOf,
  bookAuditOpenIssues,
  chapterBlockedNow,
  chapterWriteQueue,
  readAuditRoundInput,
  settleAuditRound,
  snapshotAuditRound,
} from '../chapter-audit-rounds.js'
// 章审计的**唯一读数**（写完没有／新不新鲜／算不算通过／拦不拦交付）与那份 JSON 的唯一解析点：
// 结算行、交工闸、合稿／终检闸、章卡摘要、审计读数快照**都读这一份**，⛔ 本文件不再自己
// `auditVerdict(report, {ledger})` 一次。
import { chapterAuditReading, parseAuditJson, readChapterAudit } from '../chapter-audit-reading.js'
// 交付四数的唯一函数：真书这一支落自查报告时把机器读数**同一笔**带上（与演示终检支同一份实现）。
import { deliveryReadings } from '../delivery-readings.js'
// ⚠️ 2026-10-14 两条 effort 合并：`main` 2026-10 金标准前那一轮把 `final-audit-summary.js` 的出口
// 从「一个 `refreshFinalAuditSummary`」扩成下面五个，本 effort 那一个名字就在其中——两个都保住。
import {
  finalAuditReportsRejectReason,
  finalReportPointer,
  judgeFinalAuditReports,
  refreshFinalAuditSummary,
  styleDisposalsWithoutSourceRejectReason,
  styleLineCitedInReports,
} from '../final-audit-summary.js'
// ⚠️ 同上：`main` 那一侧原样三份，本 effort 2026-10 知识图那一轮再加 `bookLevelProblems`。
import { expectedKnowledgeMap, bookLevelProblems, readerSliceProblems, effectiveReaderSlices } from '../knowledge-map-assembly.js'
// 读者情况问卷的渲染（「给出那一份」）与回卷件的形状判据
// ——纯活都住那个模块，本文件只做接线（读 meta、写件、回包）。
// `readerQuestionnaireOrdering`＝逐条那层「按组轮转取条」的轴（合并件里既有的
// 分组顺序 ＋ 退化的卡片顺序）——取条规则本身（`selectSliceItems`）也住那个模块，⛔ 这里不重算。
import {
  renderReaderQuestionnaire,
  readReaderQuestionnaireKnowledgeMap,
  readerQuestionnaireOrdering,
  selectSliceItems,
} from '../reader-questionnaire.js'
// 读者问卷的**题面**（AI 写的那一份）的**形状闸**与落盘
// 归一化——本文件只接线（写点就在探索段交工这一跳；读侧归那一轮），判据与归一化都住那个模块
// （唯一出处，⛔ 不在这里另写一份「相似的量法」）。
import { readerQuestionnaireProblems, normalizeReaderQuestionnaire, readReaderQuestionnaireText } from '../reader-questionnaire-text.js'
// 合并件成形那一刻的形状闸（唯一的判据出处；拼装那半在上一行）。
import { knowledgeMapGateProblems } from '../knowledge-map-gate.js'
// 对齐结论（`body.alignment`）落成「一条卡 ＋ N 个位置索引」——
// 合并算法与它的结论校验只住这一份模块，本文件只做接线（见探索段交工那一跳的注释）。
import { applyKnowledgeMapMerge } from '../knowledge-map-merge.js'
// 老书那颗「补一份知识点图」的键——**入口只调这一份机制**（落的
// `applyKnowledgeGraphBackfill`：读细目／回原文取行段／重拼／形状闸全在它里面），盘上那份在册形状
// （有没有分片、合并件里有没有图键）也读它那一份（`readBookGraphInputs`，唯一出处）。
// 交工这一跳落盘前也要跑**同一份**传递约简（`reduceTransitivePrereqEdges`，
// 全仓唯一实现就住那个模块）——⛔ 别在这里或拼装器里另写一份约简。
// 删了几条要说出来——那句告知的措辞也走那个模块的**同一处**
// （`reducedPrereqHintText`，与补图那档逐字同一句），⛔ 别在这里另写一句「机器改了什么」。
// 合并件「读出来是什么」只问**一个**出口 `readMergedMap`（严格 JSON
// 对象才算有；缺件／坏 JSON／数组／数字一律 `map === null`）——本文件的 `graph-opinion` 与
// `stage-submit(outline)` 覆盖闸都从这里取，⛔ 不再各手搓一行「读文件 ＋ `JSON.parse`」。
import { applyKnowledgeGraphBackfill, readBookGraphInputs, readMergedMap, readTeachingPointBudget, MERGED_MAP_NAME, reducedPrereqHintText } from '../knowledge-graph-build.js'
// 闸 → 约简 → 渲染 → 写的**唯一入口**（完整理由住它的文件头）。
import { MERGED_MAP_OUTCOMES, landMergedMap } from '../knowledge-map-landing.js'
// 老书维护通路那笔**独立**账（`meta.readerBoundaryBackfill`）
// 的写侧——键名、形状与撤回都在那一份里（⛔ 与补图那笔 `knowledgeGraphBackfill` 不共用）。
import { applyReaderBoundaryBackfillAccount } from '../reader-boundary-backfill.js'
// 知识点图审校那一档的交办值（两条软读数 ＋ 把握档注意力清单）——
// **读盘那一步在动作层**（`readGraphReviewTarget`），因为 `dispatchValues` 被钉成纯函数、不碰盘。
import { readGraphReviewTarget } from '../knowledge-graph-review.js'
// 样式样例的读盘点（选卡／版次／本章材料小节／钉版）——读盘只住这一层，
// 拼装器仍不碰盘。三条判据本体（长度／选中卡／抄源）住那个模块。
import { readStyleSampleInput, styleSampleGateProblem } from '../style-sample.js'
// 写卷那一档要的那一份**机器已选好的条目清单**——
// 读合并件与取条（`selectSliceItems` 那一份）都在这一层做，拼装器仍不碰盘。
import { questionnaireAuthorSlices } from '../questionnaire-author.js'
// 读卷那一档的**三件注入**（�� 提示词原文＝确定性重建；
// ②③ 两份盘上件各自只判在不在）——判据住 `questionnaire-analyze.js`，本层只接线。
import { questionnaireAnalyzeInjectionReading, questionnaireIntentOnDisk, readerQuestionnaireReturnOnDisk } from '../questionnaire-analyze.js'

/**
 * 读卷那一档的**三件注入**。
 *
 * 三件（票面逐字）：
 *   ① `authorPrompt`＝当初写卷那份派单提示词原文——由 `assembleDispatchPrompt('questionnaire-author', …)`
 *      按模板 ＋ 盘上值**确定性重建**（⛔ 不存副本，模板是唯一出处）；
 *   ② `intent`＝`工作区/问卷意图.md` 在不在；
 *   ③ `returned`＝`工作区/读者情况回卷.md` 在不在。
 *
 * ⚠️ **重建失败不抛**（模板读不出／值拼不全 ⇒ `authorPrompt` 是空串）：三件缺一件的处置在拼装器那一跳
 * （`dispatchValues('questionnaire-analyze')` 点名缺哪件并拒派）——两处各自守一件事：这里只回答
 * 「拿得到什么」，那里回答「能不能派」。
 *
 * @param {string} project 书夹 id
 * @returns {{authorPrompt: string, intent: boolean, returned: boolean}}
 */
export function readQuestionnaireAnalyzeTarget(project) {
  let authorPrompt = ''
  try {
    const meta = readMeta(project) ?? {}
    const brief = buildStageBrief(project)
    const merged = readReaderQuestionnaireKnowledgeMap(project)
    const { slices } = effectiveReaderSlices(merged)
    const { groups, cardOrder } = readerQuestionnaireOrdering(merged)
    const { slices: listed } = selectSliceItems(slices, { groups, cardOrder })
    const questionnaireAuthor = { slices: questionnaireAuthorSlices(merged, { slices: listed }) }
    const spec = dispatchKindSpec('questionnaire-author')
    const raw = readResource(spec.shapeRel)
    if (raw.ok) {
      // 写卷那一档也走同一扇派单门。⚠️ 这条路的失败面**照旧全吞**：
      // 预算档与其余错误都只让 `authorPrompt=''`——「三件缺一件」交给下游 `questionnaire-analyze`
      // 的值层点名，⛔ 本票不改这个既有行为。
      const entry = buildDispatchPrompt({
        kind: 'questionnaire-author',
        input: { meta, brief, selectionScope: readSelectionScope(project) },
        readers: { questionnaireAuthor: () => questionnaireAuthor },
        shapeText: raw.text,
      })
      if (entry.ok) authorPrompt = entry.prompt
    }
  } catch {
    authorPrompt = ''
  }
  return {
    authorPrompt,
    intent: questionnaireIntentOnDisk(project),
    returned: readerQuestionnaireReturnOnDisk(project),
  }
}


/**
 * 冷恢复那一跳的正文。
 *
 * 它给**同一个**子助手（当初写卷那一个）：你的卷回来了，现在读它。
 * ⚠️ 三件的路径与形状**全在里面**（它不用去猜自己当初写了什么：真记不得就按这三件读）；
 * ⛔ 不复述判读口径（那在模板与意图件里）——那一句只指向它们。
 *
 * @param {{childId: string, injections: {intent: boolean, returned: boolean}}} input
 * @returns {string}
 */
export function readerQuestionnaireAnalyzeResumePrompt(input = {}) {
  return [
    '你当初写的那份读者情况问卷，收卷人已经填完、造书的人粘回工作台了。现在请你读它。',
    '',
    `- 你当初写的卷：\`${READER_QUESTIONNAIRE_TEXT_REL}\``,
    `- 你当初写的意图件（你自己那时的自述）：\`${READER_QUESTIONNAIRE_INTENT_REL}\``,
    `- 收卷人交回的原样：\`${READER_QUESTIONNAIRE_RETURNED_REL}\``,
    '',
    '判读口径与你当初写卷时那四条硬约束一致：**只认明确勾了「已经会」的条目**；',
    '「不确定」与未勾的一律不落记录；提示不等于会；片级那一勾不产生逐条剔除。',
    '',
    `交一份 \`${READER_QUESTIONNAIRE_VERDICT_REL}\`（严格 JSON）：`,
    '`{ "drop": [{title, why}], "skip": [{title, reason}] }`——两条数组都要在（一条都没有就写 `[]`）。',
    '',
    '⛔ 你不落剔除记录：那份记录只经主笔发 `graph-opinion` 写（你有自己的 sessionId，直调会被拒）。',
    '⛔ 不改回卷件、不改意图件。交完一句话回报：要剔几条、只作读数几条、落盘在哪。',
  ].join('\n')
}

/**
 * 登记表里**每一份包的 `## 铁律` 整节**（包 id → 铁律）。
 *
 * 派单的 `{{提示词包}}` 不能只读体裁包那一份：路线／风格／体量（含 `requires` 闭包补进来的）
 * 也各有一节必须进 prompt。切节只走 `form-asset.js` 的 `packLawSectionOf()`（唯一出处），
 * ⛔ 不把整份包当铁律、⛔ 不在拼装器里现扫目录——本函数按登记行路径逐份读，读不出就留空串，
 * 由拼装器在**选中的那份**读空时响亮失败并点名（未选中的坏包不拖累这次派单）。
 *
 * @returns {Record<string, string>} 包 id → `## 铁律` 整节（读不出＝空串）
 */
function readPackLaws() {
  const laws = {};
  for (const row of SPEC_ROWS) {
    const pack = row?.pack;
    if (pack === null || typeof pack !== 'object' || Array.isArray(pack)) continue;
    if (typeof pack.id !== 'string' || pack.id === '' || typeof row.path !== 'string') continue;
    const rel = row.path.replace(/^resources\//u, '');
    const read = readResource(rel);
    laws[pack.id] = read.ok ? packLawSectionOf(read.text) : '';
  }
  return laws;
}

/**
 * 派单**输入值 → 读盘函数**（读盘只住这一层，⛔ 没搬进 `dispatch-assembly.js`）。
 *
 * 「这一档要哪几位」**不在这里**：那是 `DISPATCH_SPECS[kind].inputs` 一处声明（`boundary` 那一位从
 * `BOUNDARY_DISPATCH_KINDS` 派生）。这张表只回答**「这一位怎么读」**——`agent-assign` 那一跳按声明
 * 逐位来取，⛔ 不再按 `spec.kind ===` 分支决定要不要读（那样「加一档／改一档的输入面」会两处各漂）。
 *
 * ⚠️ **键面**：与 `DISPATCH_SPECS` 里出现过的输入名**逐键一致**（多一位＝死代码、少一位＝那一档派单
 * 拼到一半才响）；判据在 `test-agent-dispatch.mjs` ⑥-B，运行时兜底在下面那个循环里（少了当场 500）。
 * ⚠️ **键的次序＝读盘次序**：本表的插入序就是「先读谁」（今天与当时那几张 落地时的读序逐字相同）；
 * 声明里的次序是**点名次序**（缺件时先点谁的名），两件事分得开。
 *
 * @type {Readonly<Record<string, (projectId: string, meta: object|null) => object>>}
 */
/**
 * 选材判簇那一档的读盘位：知识点图路径与知识点数（拼装器本身不读盘）。
 * 图缺失／形状不对 ⇒ 响着失败（不编一份空图出去）。
 */
export function readExcerptPickTarget(project) {
  const map = readMergedMap(project).map
  const points = Array.isArray(map?.knowledgePoints) ? map.knowledgePoints : null
  if (map === null || points === null) {
    throw new DispatchShapeError('选材判簇派单读不出 工作区/knowledge-map.json 的 knowledgePoints——这是站 2 选材之前必须已有的知识点图；先补探查交工再派')
  }
  return {
    knowledgeMapRel: productFamilyPath('知识地图'),
    knowledgePointsCount: points.length,
  }
}

export const DISPATCH_INPUT_READERS = Object.freeze({
  excerptPick: (project) => readExcerptPickTarget(project),
  graphReview: (project) => readGraphReviewTarget(project),
  graphInputs: (project) => readKnowledgeChainGraph(project),
  // 写作面两档的「本章要写哪些点」——唯一读侧入口原样当值传下去，
  // 派生（points ∩ effective）住 `dispatch-assembly.js` 调 `domain-rules.effectiveChapterPoints`。
  coverage: (project) => readCoverageCollection(project),
  // 写作面两档那一格「这份骨架自己的写法指引」——读
  // `values.form` ＋ 体式文件 `## 写法指引` 那一节的全文。⚠️ 拼装器⛔ 不碰盘，所以这一趟读盘
  // 只住本表；读出来的那一份**当值**传给 `dispatchValues()`（它按「选没选」分两档填）。
  // 同一趟顺带把**体裁判据**读出来（`checks` 非空的体裁才有；
  // 读不出来时把 problem 带回值层，由 `dispatchValues()` **响亮失败**，⛔ 不静默退化成固定句）。
  formGuide: (project) => formAuditGuideReading(formGuideReading(project)),
  // 其余轴（路线／风格／体量）的 `## 铁律`——按登记行路径逐份读、切节，
  // 由 `dispatch-assembly.promptPacksFor()` 只取这次真选中的那几份（⛔ 不在这里做选择）。
  packLaws: () => readPackLaws(),
  // 写作面两档与样例那一档的样式样例。钉版规则（派过的章钉住派单那一刻
  // 那一版）住 `style-sample.js` 的 `styleSamplePinOf()`；本层只把 `body` 里的章号递进去。
  styleSample: (project, meta, body) => readStyleSampleInput(project, meta, body?.dispatchKind ?? null, Number(body?.chapter) || null),
  // 第 14 档的候选清单——身份表 `boards.json` 的每一张卡按 id 读正文
  // （卡池＝内置库那一批），再读这本书的体式（`values.form` 经 `formGuideReading()`）。
  // ⚠️ 这一位**只是读**（没有站 7 的触发与重派；那归那一轮）：那次改动让这一档「能被派」。
  patternSelect: (project) => readPatternSelectInput(project),
  // 2026-12 组合形态那一轮（`spec.md` D9／D10）：写作面两档的**本章章节形态**切片与版本 hash。
  // 老书（没有 07）读到 `{available:false}`（对象，不是 null）⇒ 派单那一格整行不出现（增量口径）。
  // 章号按档取：`gold-writing` 的章号是 `meta.goldChapter`（这一档没有 body.chapter）。
  chapterForm: (project, meta, body) => chapterFormDispatchReading(
    project,
    body?.dispatchKind === 'gold-writing' ? goldN(meta) : Number(body?.chapter),
  ),
  boundary: (project) => readReaderBoundary(project),
  // 章级审计的**跨轮交接**——上一轮 findings（含每条状态）＋ 本轮正文
  // 相对上一轮审计快照的 diff ＋ 本轮轮次／硬上限。读盘只住 `chapter-audit-rounds.js`（⛔ 拼装器不碰盘）。
  auditRound: (project, meta, body) => {
    const n = Number(body?.chapter)
    const placement = discoveryDispatchPlacement(project, n, meta)
    const input = readAuditRoundInput(project, n, meta, { round: placement.floor })
    if (placement.discovery === true) {
      // 发现双审的两路各占一个普通轮号、各写自己的报告文件（避免两路共用 `audit-NN.md`）。
      const round = Number.isSafeInteger(input.lifetimeRound) ? input.lifetimeRound : null
      input.reportRel = discoveryAuditReportRel(n, round)
      input.reportPath = discoveryAuditReportPath(project, n, round)
    }
    return input
  },
  edgeLedger: (project, meta) => readCrossAuditEdgeLedger(project, meta),
  survey: (project, meta) => materialSurveyInput(project, meta),
  // 写卷那一档的条目清单。
  // ⚠️ 取条那一跳**不重算**：`selectSliceItems` 与 `effectiveReaderSlices` 就是发卷那一跳吃的同一份
  // （片由合并件折出、再按组轮转封顶）——两处各算一份就会“子代理写的”与“卷上印的”不是同一批。
  // ⚠️ 合并件读不出 ⇒ 空的片清单（不抛）：'没有题面'是合法的一档，由值块如实点名。
  questionnaireAuthor: (project) => {
    const merged = readReaderQuestionnaireKnowledgeMap(project)
    const { slices } = effectiveReaderSlices(merged)
    const { groups, cardOrder } = readerQuestionnaireOrdering(merged)
    const { slices: listed } = selectSliceItems(slices, { groups, cardOrder })
    return { slices: questionnaireAuthorSlices(merged, { slices: listed }) }
  },
  // 读卷那一档的**三件注入**。
  // ⚠️ ① 提示词原文 = **确定性重建**（`assembleDispatchPrompt('questionnaire-author', …)`，
  //    ⛔ 不存副本、模板是唯一出处）；②③ 两份盘上件各自只判**在不在**（内容归读卷那一路逐字读）。
  // ⚠️ 重建失败（模板读不出／值拼不全）⇒ `authorPrompt` 是空串 ⇒ 拼装器点名「三件缺一件」、不派。
  questionnaireAnalyze: (project) => ({
    ...readQuestionnaireAnalyzeTarget(project),
  }),
})

/**
 * 第 14 档的候选清单读点（`spec.md` D4）。
 *
 * 卡池＝**内置模式库**：身份表 `boards.json` 的每一行 → `resources/references/patterns/<id>.md`
 * 的正文原样当值（切句与两句话的摘取住 `dispatch-assembly.patternSelectCandidateLines()`，
 * ⛔ 不在这里另写解析）。本书自产卡（`工作区/模式卡/`）**不在本票面内**：它们没有 `## 机器面`，
 * 也还没有「解决什么教学问题」这一节的约定（拆书那一票再定），硬塞进来会让候选清单当场缺句。
 *
 * ⚠️ 身份表或某张卡读不出是**仓库里的形状出错**（500），⛔ 不静默跳过：跳过会让候选清单
 * 悄悄少一张，而选卡小助手不知道少的是哪张。体式没选是合法状态（`form: null`）。
 *
 * @param {string} projectId 书夹 id
 * @returns {{form: string|null, cards: {id: string, label: string|undefined, text: string}[]}}
 */
function readPatternSelectInput(projectId) {
  const rows = readBoardIdentityRows()
  if (rows === null) {
    throw new DispatchShapeError(`选卡派单的候选清单读不出来：身份表 resources/${BOARD_IDENTITY_REL} 读不出或不是数组`)
  }
  const cards = rows.map((row) => {
    const id = typeof row?.id === 'string' ? row.id.trim() : ''
    if (id === '') throw new DispatchShapeError('选卡派单的身份表里有一行没有 id')
    const rel = `references/patterns/${id}.md`
    const read = readResource(rel)
    if (!read.ok) {
      throw new DispatchShapeError(`选卡派单的候选卡读不出来：resources/${rel}（${read.reason}）——身份表里有它，盘上没有`)
    }
    return {
      id,
      ...(typeof row?.label === 'string' && row.label !== '' ? { label: row.label } : {}),
      text: read.text,
    }
  })
  const guide = formGuideReading(projectId)
  const form = typeof guide?.slug === 'string' && guide.slug !== '' ? guide.slug : null
  // 2026-12 起始包那一轮 · C：书没选体式 ⇒ 与无包同路（spec：`form` 为空的书不在 24 格里）。
  const starter = outlineStarterPackFor(projectId)
  const labels = new Map(cards.map((card) => [card.id, typeof card.label === 'string' && card.label !== '' ? card.label : card.id]))
  return {
    form,
    cards,
    // 有起点时把包的卡表／默认章／组理由折成派单值；没有起点（或盘上那份
    // 包与账上不一致／stale／书没选体式）⇒ `null`，派单退回今天的全量候选路径（⛔ 不拿账上 id 硬拼）。
    starterPack: starter === null ? null : starterPackDispatchValueOf(starter, labels),
  }
}

/**
 * 起点包 → 站 7 派单值。
 *
 * 只做**折形状**：卡 id → 身份表里的中文名（查不到就回 id，⛔ 不编一个名字）；`rejectedGroups`
 * 原样变成 `[{pattern, reason}]`（组理由的措辞归包正文，⛔ 本文件不写第二份）。默认章按
 * `starter.cell` 取那一份；包里缺这一格的键 ⇒ `DispatchShapeError`。
 *
 * @param {{id: string, cell: string, face: object}} starter `starterPackFor()` 的返回
 * @param {Map<string, string>} labels 身份表的 id → 中文名
 */
function starterPackDispatchValueOf(starter, labels) {
  const face = starter.face
  const rows = (ids) => (Array.isArray(ids) ? ids : [])
    .filter((id) => typeof id === 'string' && id.trim() !== '')
    .map((id) => ({ id: id.trim(), label: labels.get(id.trim()) ?? id.trim() }))
  // 默认章是**格层**的东西——按本书这一格取那一份。
  // 取不到（多格包缺这一格的键）⇒ 响亮失败，⛔ 不静默退回另一格。
  const defaultChapter = starterPackDefaultChapterOf(face, starter.cell)
  if (defaultChapter === null) {
    throw new DispatchShapeError(
      `起点包「${starter.id}」没有本书这一格（${starter.cell}）的默认章——`
      + '认领多格的包要按格各给一份，⛔ 不退另一格',
    )
  }
  const groups = isPlainObject(face.rejectedGroups)
    ? Object.entries(face.rejectedGroups)
      .filter(([pattern, reason]) => typeof pattern === 'string' && pattern.trim() !== ''
        && typeof reason === 'string' && reason.trim() !== '')
      .map(([pattern, reason]) => ({ pattern: pattern.trim(), reason: reason.trim() }))
    : []
  return {
    id: starter.id,
    cell: starter.cell,
    name: typeof face.name === 'string' && face.name !== '' ? face.name : starter.id,
    when: typeof face.when === 'string' ? face.when : '',
    boards: rows(face.boards),
    defaultChapter: rows(defaultChapter),
    rejectedGroups: groups,
  }
}

/**
 * 给 `formGuide` 读数补上**体裁判据**（这个体裁的判据模板）。
 *
 * 触发条件只看登记行：体裁包的 `## 机器面.checks` 非空（今天只有 `novel`）。三条路：
 * · 没有 `checks` ⇒ 原样返回（`dispatchValues` 填固定句「本书未选体裁判据…」）；
 * · 有 `checks`、模板读得出 ⇒ `auditGuide = {rel, text, checks, checkScope}`；
 * · 有 `checks`、模板读不出 ⇒ 把 `problem` 带回去（拼装那一跳**响亮失败**，⛔ 不静默降级）。
 *
 * 映射（id ⇒ `subagent-prompts/<id>-audit-prompt.md`）只住 `dispatch-assembly.auditGuideRelFor()`，
 * ⛔ 不在这里另写一份文件名规则。
 */
function formAuditGuideReading(reading) {
  if (reading === null || typeof reading !== 'object') return reading
  if (typeof reading.slug !== 'string' || reading.slug === '') return reading
  const row = SPEC_ROWS.find((entry) => entry?.pack?.id === reading.slug)
  const checks = Array.isArray(row?.pack?.checks) ? row.pack.checks : []
  if (checks.length === 0) return reading
  const rel = auditGuideRelFor(reading.slug)
  const read = readResource(rel)
  if (!read.ok) {
    return {
      ...reading,
      auditGuide: {
        rel,
        text: '',
        checks,
        problem: `体裁判据读不出来：resources/${rel}（${read.reason}）——体裁「${reading.slug}」声明了 \`checks\`，`
          + '⛔ 不静默退化成「未选体裁判据」；把那份模板补回来再派',
      },
    }
  }
  return { ...reading, auditGuide: { rel, text: read.text, checks, checkScope: row.pack.checkScope } }
}




/** 范例章审计文件名（NN 两位补零；机器身份词，勿改）。⚠️ 形与路径**都只有 `domain-rules.auditName`
 *  一个出口**——这里原先手拼一份 `audit-${String(n).padStart(2, '0')}.md`（复核 findings ⑥：同一族五处各拼一份），
 *  现在只是给「范例章那一份」起个本名，值逐字来自出口。 */
function goldAuditName(n) {
  return auditName(n)
}


/**
 * 第三条「意见」通路认的两种裁决——**闭集**，就这两个值。
 *
 * ⚠️ 它们是**这一屏上的那两个词**（`src/ui/knowledge-graph-map.js` 的 `KG_VERDICTS`：
 * 「🗑 这部分不造进书里」＝`不讲`／「↩ 放回来（要讲）」＝`要讲`），界面递上来的就是它们。
 * 两边各写一份闭集是**有意的**（`AGENTS.md`：判据与被判物不共用一份枚举）——「两边真的同值」
 * 由 `test-collab-backend.mjs` 拿界面那一份 export 逐个真发一次来断，不靠谁记得同步。
 */
const GRAPH_OPINION_VERDICTS = Object.freeze(['不讲', '要讲'])


/**
 * 派单用的子代理 provider 名。
 *
 * ⚠️ 与 `preset/textbook.patch.yml` 里 `tool-subagent` 的 `provider: spawn` **同值**：主笔自己
 * 用 `subagent` 工具派的那几路，与机器代填派出去的那几路，**用的必须是同一个 provider**——
 * 换一个就是「同一个模式里两种子代理」，孩子的形状、工具面与回灌通道都会分家。
 */
const SUBAGENT_PROVIDER = 'spawn'

/**
 * 写卷那一档的 kind。
 *
 * 它只在这一处用：`meta.questionnaireAgentId` 的写侧要判「是不是这一档」。⚠️ 名字**不从这里派生**
 * （真正的声明面是 `DISPATCH_SPECS`）——这一枚只是一个便于读的本地常量；两处不一致时
 * 那个格子会静默不写（哨兵：`test-agent-dispatch.mjs` 的 `meta.questionnaireAgentId` 那一格）。
 */
const QUESTIONNAIRE_AUTHOR_KIND = 'questionnaire-author'

/**
 * 第 14 档（选卡）的 kind 名。
 *
 * 这一档的 `accept` 回包要**在 json 之外**多挂一格 `result`（结算 promise）：AFK 站在站 7
 * 等它交回 JSON 才验六条（见 `afk-takeover.js` 的 `takeOutline`）。HTTP 那一路只发 `reply.json`，
 * 所以这一格不会漏进任何回包；⛔ 它也不进 `values`／账本（派单件本身一个字不变）。
 */
const PATTERN_SELECT_KIND = 'pattern-select'

/**
 * 「哪几档派单的小助手会落分片」——2026-12 站路由那一轮的自动拼章只挂这两档的结算。
 *
 * 从 `DISPATCH_SPECS[kind].writesShards` 标记派生（复核：原先这里有
 * `writing`／`gold-writing` 的第二份手写清单，样例形状闸那处也另写了一遍同一个条件）。
 * ⛔ 不在这里写第二份「哪档写正文」的判据——标记只在 `DISPATCH_SPECS` 声明一次。
 */
const ASSEMBLY_WATCH_KINDS = Object.freeze(new Set(dispatchKinds().filter((kind) => dispatchKindSpec(kind).writesShards === true)))

/**
 * 派审计**之前**把上一轮报告留档——`工作区/audit-NN/round-K.md`
 * （K＝既有快照数＋1）。⛔ 不加事件类型、不加 `agent-start` 字段；没有旧报告就跳过。
 *
 * **同一次快照也留本轮正文**（`body-<轮>.md`）——下一轮审计靠它算 diff。
 * 实现搬进 `chapter-audit-rounds.js`（与跨轮账同一份轮次算法，⛔ 不再在本文件留第二份）。
 *
 * @returns {{round: number, before: {mtimeMs: number, size: number} | null}}
 */
function snapshotChapterAuditBeforeDispatch(project, n, options = {}) {
  return snapshotAuditRound(project, n, options)
}

/**
 * 「这一轮是机器自己派的重审」那一格的读口。
 *
 * 键与形状的唯一出处是 `chapter-audit-rounds.js` 的 `STALE_REAUDIT_META_KEY`（写它的 `stale-reaudit.js`
 * 也 import 那一份）。⛔ 本文件不从 `stale-reaudit.js` import：那个模块 import 本文件，反向就是环。
 *
 * @param {string} project 书夹 id
 * @param {number} n 章号
 * @returns {{at?: number, round?: number, blocked?: string, trigger?: string}|null}
 */
function staleReauditMarkOf(project, n) {
  const row = readMeta(project)?.[STALE_REAUDIT_META_KEY]?.[String(n)]
  return isPlainObject(row) ? row : null
}

/** 结算成功之后清掉那一格（空对象就把整格删掉，不留一个 `{}` 冒充「有账」）。 */
function clearStaleReauditMark(project, n) {
  updateMeta(project, (state) => {
    const marks = state[STALE_REAUDIT_META_KEY]
    if (!isPlainObject(marks) || !Object.hasOwn(marks, String(n))) return
    const next = { ...marks }
    delete next[String(n)]
    if (Object.keys(next).length === 0) delete state[STALE_REAUDIT_META_KEY]
    else state[STALE_REAUDIT_META_KEY] = next
  })
}

/**
 * 机器派的那一路审计交回之后，把状态机再推一趟。
 *
 * 为什么只在这一支 kick：机器一躺派得下的路数是有限的（一趟最多 3 路），剩下的章要靠下一趟；
 * 而主笔自己派审计的节奏归主笔（推状态机是它的节拍，多推一趟只会多一份 `kick` 不幂等的风险）。
 *
 * ⚠️ 已经在跑的那一趟会在它自己的检查点把下一批派出去（`kick` 不幂等）⇒ 先问 `isRunning`。
 * ⚠️ 内务：`kick`／`isRunning` 本身出错不许冒到结算钩子外面。
 */
function continueStaleReaudit(ctx, project) {
  try {
    if (isRunning(project) === false) void kick(ctx, project)
  } catch { /* 推不动的下一次状态机会补；这里不许把结算钩子拖下水 */ }
}

/**
 * 审计异常结束时给主笔的叫醒正文（形状契约见 `notice-text.js`：单行、≤120 code point、
 * 恰一个 `→`、右侧白名单指针）。`detail` 超长时截断，`stopReason`／错误文本必须留可读前缀。
 */
function auditFailureWakeText(n, detail) {
  const prefix = `【工作台】第 ${n} 章审计异常结束（`
  const suffix = '）：按账本 hint 看报告或重派这一章审计 → workbench_act(action=agent-assign)'
  const budget = 120 - [...prefix].length - [...suffix].length
  const raw = String(detail ?? '').replace(/\s+/g, ' ').trim() || '原因不详'
  const points = [...raw]
  const clipped = points.length <= budget
    ? points.join('')
    : `${points.slice(0, Math.max(0, budget - 1)).join('')}…`
  return `${prefix}${clipped}${suffix}`
}

/**
 * 章审计失败支的 AFK 叫醒（2026-12）：AFK 开着且非演示书时叫醒主笔，
 * 让它按刚落到账上的 hint 看报告或重派；AFK 关的手动模式保持只落 hint。
 *
 * ⚠️ 叫醒只是把停住的主笔推回对话流，⛔ 不替它派第二次审计（轮次上限与重派节奏归主笔）。
 * ⚠️ `wakeMainAI` 自己处理 no-session／no-agent 等早退；整段再 try/catch，结算钩子绝不抛。
 */
function wakeMainOnAuditFailure(ctx, project, n, detail) {
  try {
    const meta = readMeta(project)
    if (!afkOn(meta) || meta?.demo === true) return
    wakeMainAI(ctx, project, {
      text: auditFailureWakeText(n, detail),
      summary: `工作台：第 ${n} 章审计异常结束，请重派`,
      idPrefix: 'tb-audit-retry',
    })
  } catch { /* 叫醒是内务：失败不拖垮结算钩子 */ }
}

/**
 * 章审计的结算钩子（commit 26bc9db8）——**三支都要落一条 `textbook/hint`**，三支都不许抛。
 *
 * 判定只有一份：`completed` 支读盘后调 `auditVerdict()`（`src/audit-semantics.js`）；
 * ⛔ 不读自报的 `passed` 布尔、⛔ 不另写「读 JSON 看 issues」的第二套。
 * 失败支也必须说话——A/B 实测审计员跑 13–17 分钟是常态，静默等于让主笔等 `wait_agent` 超时。
 *
 * @param {object} ctx 宿主能力（结算失败要叫醒主笔）
 * @param {string} project 书 id
 * @param {number} n 章号
 * @param {{round: number, before: {mtimeMs: number, size: number} | null}} snapshot
 *   派单前那一刻的快照（轮次 ＋ 旧报告的 mtime/size）
 * @param {{stopReason?: string, error?: unknown}} [outcome] 宿主结算；`error` 存在即 reject 支
 */
export function recordChapterAuditSettlement(ctx, project, n, snapshot, outcome = {}) {
  const round = snapshot.round
  // 检查期发现双审的另一路写自己的报告文件；其余轮次仍是工作区那份 `audit-NN.md`。
  const reportPathFromSnapshot = typeof snapshot?.reportPath === 'string' && snapshot.reportPath !== ''
    ? snapshot.reportPath
    : null
  const reportSourcePath = reportPathFromSnapshot ?? chapterArtifacts(project, n).auditPath
  // 这一轮是不是**机器自己**派的那一路重审：
  // 是 ⇒ 结算那句话要写明「机器自动重审」，让账上一眼看出「谁让它重新变新鲜的」（人／AI／机器）。
  // ⚠️ 标记只在**结算成功**之后才清（见下面 `settled` 之后那一段）：失败／没落盘那几支照旧
  //    留着标记，靠有效期（`stale-reaudit.js` 的 `IN_FLIGHT_TTL_MS`）兜「过了多久才许再派」，
  //    ⛔ 不在失败那一刻就放开（否则审计员一死就会被打车式重派）。
  const machineReaudit = staleReauditMarkOf(project, n)
  const byline = machineReaudit === null ? '' : '，机器自动重审'
  try {
    if (outcome.error !== undefined && outcome.error !== null) {
      const detail = String(outcome.error instanceof Error ? outcome.error.message : outcome.error)
      appendEvent(project, 'textbook/hint', {
        text: `第 ${n} 章检查结算失败（第 ${round} 轮${byline}）：${detail}——没拿到这一轮检查的结算报告，${auditRel(n)} 可能还是上一轮那一份；按需重派。`,
      })
      wakeMainOnAuditFailure(ctx, project, n, detail)
      return
    }
    if (outcome.stopReason !== 'completed') {
      appendEvent(project, 'textbook/hint', {
        text: `第 ${n} 章检查没有正常结束（第 ${round} 轮${byline}）：stopReason=${String(outcome.stopReason)}——它可能被中止／出错／超 tokens／拒答；${auditRel(n)} 不一定更新，先看报告或重派。`,
      })
      wakeMainOnAuditFailure(ctx, project, n, `stopReason=${String(outcome.stopReason)}`)
      return
    }
    // L5：completed 不等于真写过。派单前有旧报告、而此刻它的 `mtimeMs + size` 一个都没变
    // ⇒ 审计员没落盘；⛔ 不许把派单前那份旧报告当本轮判定（那会把上一轮的结论当成这一轮的）。
    const before = snapshot.before
    const after = before === null ? null : auditStatOf(reportSourcePath)
    if (before !== null && after !== null && after.mtimeMs === before.mtimeMs && after.size === before.size) {
      appendEvent(project, 'textbook/hint', {
        text: `第 ${n} 章检查结算了（第 ${round} 轮${byline}），但 ${auditRel(n)} 没更新（mtime 与字节数都没变）——像没写过，不是本轮报告；别把上一轮那份当本轮判定，按需重派。`,
      })
      wakeMainOnAuditFailure(ctx, project, n, '报告没更新')
      return
    }
    // ── **读报告 → 合账 → 求值**（⛔ 不许在合账之前求值）──────────
    // 旧时序先调 `chapterAuditReading`（读的是**旧**账本）再结算：本轮刚标成 `fixed` 的 key 仍以
    // 上一轮的 `open` 留在旧账里，于是同一批 key 被同时数成「已修」和「未处置」，结算行打印出
    // 「open 全 0、未处置 4 条 ⇒ 未通过」，两条分钟后的账本却是 `open=0、passed=true`。
    // 现在只读报告；求值那一次由 `settleAuditRound` 在**合并后的账本**上调用（`evaluate` 回调），
    // 判据仍是那一份 `auditVerdict`（报告 ＋ 合并后的账本），⛔ 不新造第二套「结算专用」读数。
    let report = null
    if (reportPathFromSnapshot === null) {
      report = readChapterAudit(project, n)
    } else {
      try {
        report = parseAuditJson(readFileSync(reportPathFromSnapshot, 'utf8')).audit
      } catch {
        report = null
      }
    }
    if (!isPlainObject(report)) {
      appendEvent(project, 'textbook/hint', {
        text: `第 ${n} 章检查结算了（第 ${round} 轮${byline}），但 ${auditRel(n)} 读不出来（不存在或不是合法 JSON）——没有可判的记录，让检查方补落盘或重派。`,
      })
      wakeMainOnAuditFailure(ctx, project, n, '报告读不出来')
      return
    }
    // ── 2026-12 章审计循环那一轮：跨轮账与轮数上限 ─────────────────────────────────────
    // 落 `工作区/audit-NN/ledger.json` ＋ `meta.auditRounds[章号]`；到上限即停（AFK 走 afk-stop 的唯一停）。
    // ⚠️ 这一跳**不抛**（`settleAuditRound` 自己兜成 `{error}`）⇒ 落账失败只落点名 hint、不再落结算行。
    // ⚠️ ：先结算再落 hint——hint 要带上**本循环**第几轮（`settled.row.cycleRound`），
    //    那是「轮次预算按收敛循环算」在账本上唯一能被人读到的位置；原来的顺序读不到它。
    // ⚠️ 求值只算一次：`evaluate` 在合并后的账本上算，返回的同一份 `verdict` 同时决定
    //    `rounds[].passed`（settleAuditRound 写）与下面这条结算行（⛔ 各算一次）。
    // 发现轮：结算前把这一轮的普通章审计轮号记进 `discovery.rounds[章]`（派单那一跳已记则幂等）。
    recordDiscoveryRound(project, n, round)
    // 冻结后：报告里**不在 O 的阻断级** issue 标 `appendix: true`，并追加进新发现附录；
    // 合账保留该标记（`mergeAuditLedger`），`audit-semantics` 的阻断计数排除它。
    let reportForSettle = report
    const settlementMeta = readMeta(project)
    const checkingAtSettle = settlementMeta?.checkingState
    const checkingFrozen = checkingAtSettle !== null && checkingAtSettle !== undefined
      && checkingAtSettle.frozenAt !== null && checkingAtSettle.frozenAt !== undefined
      && checkingAtSettle.status !== 'discovering'
    const beforeReading = checkingFrozen ? checkingReadings(project, settlementMeta) : null
    if (checkingFrozen && Array.isArray(report.issues)) {
      const obligations = Array.isArray(beforeReading?.obligations?.items) ? beforeReading.obligations.items : []
      const chapterObligations = new Set(obligations.filter((item) => item.origin === 'chapter').map((item) => item.key))
      let marked = false
      const freshAppendix = []
      const issues = report.issues.map((issue) => {
        if (!isPlainObject(issue) || issue.tracked === false) return issue
        if (!auditLevelBlocks(issue.level)) return issue
        // 书级 lane 的 key 带 `b:` 前缀（与书级账同一命名空间）；冻结后新书级阻断项同样标附录。
        const key = issue.scope === 'book' ? `b:${auditIssueKey(issue)}` : auditIssueKey(issue)
        if (chapterObligations.has(key)) return issue
        if (issue.appendix === true) return issue
        marked = true
        freshAppendix.push({ key, origin: 'chapter', chapter: n, level: issue.level ?? null, text: issue.text ?? '' })
        return { ...issue, appendix: true }
      })
      if (marked) reportForSettle = { ...report, issues }
      if (freshAppendix.length > 0) appendCheckingAppendix(project, freshAppendix, settlementMeta)
    }
    const settled = settleAuditRound(project, n, {
      round,
      report: reportForSettle,
      reportPath: reportPathFromSnapshot,
      evaluate: (merged) => auditVerdict(reportForSettle, { ledger: merged }),
    })
    if (settled.error !== undefined) {
      try { console.error('[textbook-workflow] 章审计跨轮账落账失败', settled.error) } catch { /* 日志出口坏了也不外泄 */ }
      // ── 落账失败要**点名**，⛔ 不许只留在日志里 ────────────────────
      // 今天唯一会让结算拒绝的是「跨轮账读不出」（settle 不再拿「读不到」当「没有上一轮」）。
      // 这一条是账本上人能看到的那一句：哪一章、哪一份、下一步做什么。
      // ⛔ 合账失败不是「干净」：没有合并后的账本就没有求值结果，**不许**再打印一条结算行（更不许打印通过）。
      appendEvent(project, 'textbook/hint', {
        text: `⏹ 第 ${n} 章检查结算没能落账（第 ${round} 轮${byline}）：`
          + `${String(settled.error instanceof Error ? settled.error.message : settled.error)}。`
          + '这一轮**不记账**——⛔ 不拿「读不到」当「没有未处置」；把那一份修好（或删掉它让下一轮从零重来）再重审。',
      })
      wakeMainOnAuditFailure(ctx, project, n, `落账失败：${String(settled.error instanceof Error ? settled.error.message : settled.error)}`)
      return
    }
    if (machineReaudit !== null) {
      // 账本刷新完了（`ledger.json` 的 `bodyRevision` 已落到这一轮审的那份正文）⇒
      // 这一章不再是「机器正在重审」，标记清掉；下游读数（`chapterDone`／闸门）读的是盘上事实，
      // 它们自己就绿了，⛔ 本处一个读数都不改。
      clearStaleReauditMark(project, n)
    }
    const verdict = settled.verdict
    if (!isPlainObject(verdict)) {
      // `settleAuditRound` 正常支一定带回求值结果；回不来时按内务错误兜住，⛔ 不编一份读数打印。
      try { console.error('[textbook-workflow] 章审计结算缺少求值结果') } catch { /* 日志出口坏了也不外泄 */ }
      wakeMainOnAuditFailure(ctx, project, n, '结算缺少求值结果')
      return
    }
    const shape = verdict.problems.length === 0 ? '' : `；记录形状问题：${auditShapeRejectReason(verdict.problems)}`
    const cycleRound = settled?.row?.cycleRound
    const cycleText = Number.isSafeInteger(cycleRound) ? `（本循环第 ${cycleRound} 轮）` : ''
    appendEvent(project, 'textbook/hint', {
      text: `第 ${n} 章检查结算（第 ${round} 轮${cycleText}${byline}）：${verdict.passed ? '通过' : '未通过'}——报告读数 ${readingsLine(verdict.readings)}；`
        + `未处置 ${verdict.blockingOpen} 条（阻断级；报告与跨轮账按 key 去重）；报告 ${auditRel(n)}${shape}。`
        + '这份检查对应当时盘上那份正文；正文以后若再改过，这份记录就不算数、要重审。',
      // 机器自动重审那一轮：账上留形状化的标记（文本之外，机器读得到「谁让它变新鲜的、第几轮」）。
      ...(machineReaudit === null ? {} : { staleReaudit: { chapter: n, round, by: 'machine', cleared: true } }),
      ...(Number.isSafeInteger(cycleRound) ? { cycleRound } : {}),
    })
    // 结算之后同步一次检查期：最后一个发现轮到齐就冻结；已冻结则把报告新发现追加进附录。
    try { syncCheckingState(project) } catch { /* 检查期同步是内务：坏了不拖垮结算钩子 */ }
    // 每轮 O 状态变化与回归、O 清空（人话，不把内部 key 上屏）。
    if (beforeReading !== null) {
      const afterReading = checkingReadings(project, readMeta(project))
      const beforeItems = new Map((beforeReading.obligations?.items ?? [])
        .map((item) => [`${item.origin}|${item.key}`, item]))
      const changed = []
      for (const item of afterReading.obligations?.items ?? []) {
        const prior = beforeItems.get(`${item.origin}|${item.key}`)
        if (prior !== undefined && prior.status !== item.status) changed.push({ item, from: prior.status, to: item.status })
      }
      if (changed.length > 0) {
        const statusLabel = (status) => status === 'fixed'
          ? '已修复'
          : (status === 'accepted-risk' ? '已接受' : (status === 'open' ? '未清' : String(status)))
        const describe = (entry) => {
          const where = entry.item.origin === 'chapter'
            ? `第 ${entry.item.chapter} 章`
            : (entry.item.origin === 'final' ? '终检' : '跨章')
          const shortText = String(entry.item.text ?? '').replace(/\s+/gu, ' ').slice(0, 40)
          return `${where}「${shortText}」${statusLabel(entry.from)}→${statusLabel(entry.to)}`
        }
        const openNow = afterReading.obligations?.open ?? 0
        const openBefore = beforeReading.obligations?.open ?? 0
        appendEvent(project, 'textbook/hint', {
          text: `检查期第 ${afterReading.period ?? '?'} 期复核：义务集 O 变化 ${changed.length} 处——${changed.map(describe).join('；')}；`
            + `未清 ${openBefore} → ${openNow} 条。`,
          checkingObligations: {
            period: afterReading.period ?? null,
            changed: changed.map((entry) => ({
              key: entry.item.key,
              origin: entry.item.origin,
              from: entry.from,
              to: entry.to,
            })),
            open: openNow,
          },
        })
        if (openNow === 0 && openBefore > 0) {
          appendEvent(project, 'textbook/hint', {
            text: `检查期第 ${afterReading.period ?? '?'} 期：义务集 O 已清空（未清 0 条）。`,
            checkingObligationsCleared: { period: afterReading.period ?? null },
          })
        }
      }
    }
    // 到界判定（checking-liveness/03）：最后一枚在飞审计结算后仍不清 ⇒ 停在这里交回人。
    try { settleCheckingTerminal(project) } catch { /* 到界判定是内务：坏了不拖垮结算钩子 */ }
  } catch (error) {
    // 结算钩子是内务：读盘／落账坏了不许拖垮派单（更不许让主笔只看到 wait_agent 超时）。
    // 但空吞会让「四支 hint 全没有」在真机上无声无息，所以留一行日志；`console.error` 本身也可能
    // 被宿主换掉／抛错——钩子不许外泄，这一层再兜一次（L4）。
    try {
      console.error('[textbook-workflow] 章审计结算落账失败', error)
    } catch {
      // 日志出口也坏了：仍然不许把结算钩子的异常漏给派单。
    }
  }
}


/** 「机器改写了什么」提示里的**原值**展示——引号/JSON 化/截断
 *  与难度归一化消费 `domain-rules.rawValueText` 的**同一实现**（不各写一份「同一口径」）；
 *  本语境下 undefined 叫「没交」。 */
function describeRawValue(v) {
  return rawValueText(v, '没交')
}


/** 一条机器改写记录 → 人读一行（账本 hint 用）。
 *  书级条目（goldChapter 族，`chapter: null`）不带章前缀。 */
function renderMachineEdit(edit) {
  return edit.chapter === null ? edit.detail : `第${edit.chapter}章：${edit.detail}`
}


/**
 * 2026-10 金标准前那一轮 · 章级知识点覆盖：本章 `points` 里**在正文里读不到着落**的条目（原样写法，点名用）。
 *
 * 承诺面是债-17／R5（`resources/references/subagent-prompts/writing-agent-prompt.md` 第 41 行、
 * 同义句在 `gold-writing-agent-prompt.md`）：「从 `outline.md` 里本章的 `points` 字段读出本章必须覆盖
 * 的知识点清单（一个知识点一条），写完**逐条打钩，不能有知识点遗漏**」。机器原先在**章交工那一跳**
 * 一个字都不判（唯一的 points 判据在 `outline` 那一跳，比的是知识地图 ↔ 骨架各章 `points` 的归属）。
 *
 * ⚠️ **判定强度＝形状级（照实说，不许读成「讲透了没有」）**：一条知识点算「有着落」当且仅当
 *   ① 正文原文含该条目（trim 后的原样写法）；或
 *   ② 正文与条目**走同一份规范化**（`domain-rules.normalizeKnowledgePointTitle`：NFKC 全半角折算、
 *      去尾部括注、trim）之后，正文含归一化后的条目。
 * ①是「正文原样写了这一串」这条最直的形状；②接住「正文写的是全角／带尾部括注的同一串」——
 * 即与 `outlinePointsCoverage` 同一个键口径**下沉到章级**，不在这里另裁一份规范化。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**（纪律）：
 *   · 只判**标题在场**：换一种说法讲同一个知识点（「PUE 计算」写成「PUE 的计算方法」）、缩写、
 *     同义词、错别字、语序颠倒——都不在枚举面内，会走「读不到着落」那一格（点名它，由豁免出口
 *     承接）。⛔ 它**不判**这个知识点讲得对不对、讲透了没有（那归真机层与人类抽查那一面）。
 *   · 标题出现在正文**哪个位置不管**（任何角落、包括被 loader 区块包住的那一段都算在场）——
 *     本判据不做区间裁剪，也不跟脚手架残留那道闸共用扫面。
 *   · 只读盘上这一份正文（`工作区/chapter-NN.md`）：分片里写了但**没拼进来**的，在本判据眼里
 *     就是不在场（与「机器是章正文唯一写者」那条协议一致，verdict 由 `verifyChapterAtSubmit` 给）。
 *   · 条目里的空白项／非字符串进不了比对环（`outline` 交工早已把它们丢掉），不冒充「漏」。
 * **教法** `teachingMethods[]`⛔ 不进本判据：覆盖只查 `knowledgePoints`／`points` 这一族。
 *
 * @param {unknown[]} points 本章 `outline.chapters[n-1].points`
 * @param {unknown} text 盘上那一份章正文（读不到就传空串）
 * @returns {string[]} 读不到着落的条目（trim 后的原样写法，保持 points 里的顺序）
 */
export function missingChapterPoints(points, text) {
  const body = typeof text === 'string' ? text : ''
  const bodyNorm = normalizeKnowledgePointTitle(body)
  const missing = []
  for (const entry of Array.isArray(points) ? points : []) {
    const raw = typeof entry === 'string' ? entry.trim() : ''
    if (raw === '') continue
    if (body.includes(raw)) continue
    const key = normalizeKnowledgePointTitle(raw)
    if (key !== '' && bodyNorm.includes(key)) continue
    missing.push(raw)
  }
  return missing
}

/**
 * **本章正文里出现了哪些「人已划掉」的知识点**（spec `exclusion-flow` 决策 2 的「加」那一半）。
 *
 * 与 {@link missingChapterPoints} **同一把尺子**（原样在场，或同一份 `normalizeKnowledgePointTitle`
 * 下落之后在场），但问的是**反问题**：那边问「该有的缺了没有」，这边问「不该有的有没有」。
 * ⚠️ 单独一条判据、⛔ 不塞进 `missingChapterPoints`——`missingPoints` 的语义是「缺」，不是「多」。
 *
 * ⚠️ **实现已收进 `domain-rules.excludedTitlesInText`**：成品那一跳（F3）
 * 要问同一个反问题，两条判据不许各写一份「怎么算在场」——那是本 effort 要治的病。本函数是章交工
 * 那一跳的**名字**（调用点一个字没改），扫面与规范化都走那一份；枚举面窄处也写在那里。
 * 它**不导出**（全仓零外部消费者，只有本文件
 * `stage-submit(chapters)` 那一处「加」半判据调用它）——零消费者符号留在导出面上＝白付一格
 * interface（`ADR-0044` 决策 2 第六行）。防回潮格在 `test/test-ledger-seq-integrity.mjs` 的
 * 「零消费者符号」那一组。
 *
 * @param {unknown[]} titles 那份件里「今天还算数」的裁决（`live`）的 title
 * @param {unknown} text 盘上那一份章正文（读不到就传空串）
 * @returns {string[]} 命中的 title（trim 后的原样写法，去重、保持传入顺序）
 */
function excludedPointsInChapterText(titles, text) {
  return excludedTitlesInText(titles, text)
}


// 章审计 JSON 的唯一解析点（`parseAuditJson`）与「读一章的审计记录」（`readChapterAudit`）住在
// `../chapter-audit-reading.js`：它们是那份**唯一读数**原材料，⛔ 本文件不再留第二份解析。
// `parseAuditJson` 仍是范例章矩阵那一支（`checkGoldAudit`）用的同一把尺子。
export { readChapterAudit }


/**
 * `/textbook/process` 下发的人读结论摘要，不把机器审计 JSON（含 matrix）整份搬出去。
 *
 * `issues[].text` 的产出契约已经要求用大白话写清「哪里、什么问题、为什么、怎么改」
 * （见 audit-agent/gold-audit prompt），而具体问题与改法是开放文本，无法用有限词表无损翻译；
 * 这里保留这句话本身，只裁成 `{ level, status, text }`，避免词典化后丢掉真正让用户判断的细节。
 *
 * `passed` **不再透传文件里那个自报布尔**——它由
 * `auditVerdict` 从 issues（level＋status）现算（自报字段只回显、不采信），
 * 读数行 `errors_open/warnings_open/fixed/accepted` 一并下发，界面与闸门读同一份语义。
 *
 * 老记录没有文件、形状不足（含 **issue 缺 status**、accepted-risk 缺理由/确认人）、JSON 损坏，
 * 或用户已用 `audit-skip` 豁免本章检查时，一律 null——「读不出」不许冒充「通过了」。
 */
export function readChapterAuditSummary(project, n) {
  if (waived(project, 'audit-skip')) return null
  // 判据读**同一份读数**（章闸／步清单／交付清单／交付四数／结算行都读它）：
  // ⛔ 本函数不再自己 `readChapterAudit` ＋ `readAuditLedger` ＋ `auditVerdict` 拼第二份结论。
  const reading = chapterAuditReading(project, n)
  const audit = reading.report
  if (!reading.reportReadable || !Array.isArray(audit?.issues)) return null
  if (reading.shapeProblems.length > 0) return null
  const issues = []
  for (const issue of audit.issues) {
    if (issue === null || typeof issue !== 'object' || Array.isArray(issue)
        || typeof issue.level !== 'string' || issue.level.trim() === ''
        || typeof issue.text !== 'string' || issue.text.trim() === '') return null
    // 书级 lane 的条目不进章摘要（它们不拦这一章）；账本里的 open 仍由 reading.passed 体现。
    if (auditScopeOf(issue) !== 'chapter') continue
    issues.push({ level: issue.level, status: issue.status, text: issue.text })
  }
  return {
    // `passed` 是**审计那一层**的结论（阻断级清零＋形状）；「这份结论还算不算数」是 `fresh`，
    // 旧稿时它与闸门那句「这份检查记录比正文旧」一起说（⛔ 不许单独印一个没有新鲜度前提的「通过」）。
    // ⚠️ `fresh` 只在**不新鲜**时出现：交付面既有读者逐字断这一份摘要的形状（`test-collab-backend`），
    //    加一个恒在的新键会把那条判据当场弄红；不新鲜的标记则是这张票要加的那一格。
    ...(reading.fresh ? {} : { fresh: false }),
    passed: reading.passed,
    issueCount: issues.length,
    issues,
    errors_open: reading.readings.errors_open,
    warnings_open: reading.readings.warnings_open,
    fixed: reading.readings.fixed,
    accepted: reading.readings.accepted,
  }
}


/** 范例章审计「必读文档矩阵」固定的 5 个必读文件（书夹相对路径）。这份清单的**唯一出处**是
 *  `resources/references/subagent-prompts/gold-audit-prompt.md`（那儿另注明 `工作区/style-line.md` 不进矩阵）；
 * 这里只是它的机器判据，本票不许在别处再抄一份契约。
 *
 *  ⚠️ 矩阵里的 `file` 是**书夹相对路径**（`工作区/…`），且要与那份 prompt 里逐字列的示例对账 ⇒
 *  取 `chapterRel`（相对路径那一个），不是 `chapterName`。
 *
 *  ⚠️ **章节安排那一格按盘上真有的那份解析**：新契约书的盘上可能同时有
 *  `工作区/outline.json`（`outline-confirm` 那一跳写的）与 `工作区/outline.md`（站 9 写回时产品
 *  自己重写的），审计员在矩阵里写的是它**刚读到的那一份**。这一格跟盘走（新名在盘 ⇒ 新名，
 *  否则退回老名），⛔ 不按扩展名判「哪一份才算数」——签名是用户看不见的事，盘面才是事实。 */
function goldAuditFiles(n, projectId) {
  // 前四件从族声明派生（`productFamilyPath`），⛔ 不再逐字照抄清单的 `path` 列；
  // 章节安排那一格是族里唯一「两代落点」的产物，由 `outlineRelOnDisk()`（paths.js）按盘面定。
  return [
    productFamilyPath('探查报告'),
    productFamilyPath('知识地图'),
    outlineRelOnDisk(projectId),
    productFamilyPath('写作规范'),
    chapterRel(n, contract(projectId) ?? 'legacy'),
  ]
}


/** 两个字符串的编辑距离（**只给报错挑「最接近的那一行」用**：短字符串、零依赖、不进判据）。
 *
 * 按**码点**切分（`[...text]`），中文路径不会被算成两个字符；面比「人眼觉得像」窄——
 * 它只量字符级增删改，不认「同一目录不同扩展名」这类语义接近。 */
function editDistance(left, right) {
  const a = [...left]
  const b = [...right]
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost)
    }
    previous = current
  }
  return previous[b.length]
}

/** `matrix` 里与某个必读路径**最接近**的那一行（报错用）：按 `file` 值的编辑距离取最小，同距离取靠前。
 *
 * 只认带字符串 `file` 的行：一行没有 `file` 键时「最接近」无从谈起（报错 ① 那半已经把行键列全）。
 * @returns {{index: number, file: string, distance: number}|null} 没有任何带 `file` 的行 ⇒ `null`
 */
function closestMatrixRow(rows, wanted) {
  let best = null
  rows.forEach((row, index) => {
    if (!isPlainObject(row) || typeof row.file !== 'string') return
    const distance = editDistance(row.file, wanted)
    if (best === null || distance < best.distance) best = { index, file: row.file, distance }
  })
  return best
}

/** 范例章审计被拒时的**可行动报错**：一次说清三件事——
 *  ① 机器实际解析到的行（行键＋**每行实际读到的 `file` 值**＋样例）② 契约要求的行形状与 5 个必读文件
 *  ③ 哪一项不对（由 `detail` 说）。
 *  写入侧 `audit-submit` 与读取侧 `stage-submit(gold)` 共用这一个铸造点：两处不会各写一套说法。
 *
 * ⚠️ **为什么要列出每行的 `file` 值**（2026-12-19 范例章那一笔真机打回的形状）：判据是 `file === rel` 的**严格等值**，
 * 而旧报错只印行键与前两行样例——五行都在、其中一行的 `file` 差一个字符（`outline.json` 而不是
 * `outline.md`、多一个空格、带 `./` 前缀）时，写手看到的是「我明明写了 5 行」，指不出是哪一行。
 * 所以：`wanted` 给了「缺的是哪个必读文件」时，再补一句**最接近的那一行**（距离最近的 `file` 值）。
 * 这一句只改报错，⛔ 不改任何一条判定的结果。 */
function goldAuditError(n, detail, matrix, projectId, wanted = null) {
  const rows = Array.isArray(matrix) ? matrix : []
  const keys = []
  rows.forEach((row, index) => {
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      keys.push(`第 ${index + 1} 行是 ${row === null ? 'null' : (Array.isArray(row) ? '数组' : typeof row)}`)
      return
    }
    for (const key of Object.keys(row)) if (!keys.includes(key)) keys.push(key)
  })
  const fileValues = rows.map((row, index) => {
    if (!isPlainObject(row)) {
      return `第 ${index + 1} 行（${row === null ? 'null' : (Array.isArray(row) ? '数组' : typeof row)}，没有 file）`
    }
    return `第 ${index + 1} 行「${typeof row.file === 'string' ? row.file : '（没有 file 键）'}」`
  })
  const samples = []
  for (const row of rows.slice(0, 2)) {
    try { samples.push(JSON.stringify(row).slice(0, 160)) } catch { /* 序列化不了的行只报行键 */ }
  }
  const near = wanted === null ? null : closestMatrixRow(rows, wanted)
  const nearNote = near === null
    ? ''
    : `；最接近「${wanted}」的是第 ${near.index + 1} 行（file「${near.file}」，差 ${near.distance} 个字符）`
  const got = Array.isArray(matrix)
    ? `机器解析到 ${rows.length} 行，行键：${keys.length > 0 ? keys.join('、') : '（无）'}；`
      + `实际读到的 file 值：${fileValues.length > 0 ? fileValues.join('、') : '（无）'}；`
      + `样例：${samples.length > 0 ? samples.join(' ') : '（无）'}${nearNote}`
    : '机器没能解析出 matrix（整份文件不是合法 JSON，或顶层没有 matrix 键）'
  return `范例章审计不合格（${detail}）。① ${got}。② 契约要求 工作区/${goldAuditName(n)} 是严格 JSON：matrix 对 5 个必读文件各正好一行——${goldAuditFiles(n, projectId).join('、')}；每行形状 {file, quote}，quote 必须从对应文件里逐字复制一行原文。`
}


/** 范例章审计结论的机器判据——**写入侧与读取侧唯一的一份判据与报错**。
 *  返回 `{ passed, rows, readings, error }`：`error !== null` ＝ 拒收，两处都用它当那一条 400 文案。
 *  `passed !== true` 与普通章那支同口径：`audit-skip` 豁免可跳过；`gold-skip` 跳过的是「等用户拍板」
 *  那一步，不是验货豁免（三方一致的口径写在 `GLOSSARY.md`「验货」）。
 *
 * ⚠️ **为什么 export 出来**（影子对账）：它是 gold 那一关生产验货的
 *  **唯一实现**（`stage-submit(gold)` 与 `audit-submit` 两处都调它），而影子对账要把演示书盘上那份
 *  `工作区/audit-NN.md` 喂进**同一段**判据——在判据里另抄一份「看起来一样」的量法，正是
 *  `docs/测试信任边界.md` 总纲第 2 条点名「不算反证」的那种写法。先例：`handoffAndDrive` 就是为
 *  G4 那道门导出给判据用的。**导出不改任何一条判定的结果**（本文件行为一字未动，只是可见性）。 */
/** 逐字整行判据的空白归一：把一行里的连续空白（含全角空格）压成一个空格再比。
 *
 * 为什么是「整行」而不是「子串」：2026-10 流程审计那一轮实测——截成半句、跨两行、
 *  两文件里都出现的同一句互换，旧的 `text.includes(quote)` 全部放行。审计矩阵的全部作用就是
 *  防「写一份审计报告假装读过那 5 份文件」，子串在场证明不了「这一行是那个文件里的原文」。
 *
 *  ⚠️ **枚举面比现实窄在哪里**：它只认「某一行归一空白后逐字相等」。两个文件里**都有一模一样
 *  的整行**时，机器分不清 quote 是从哪一份抄来的（字符串层面不可判定）；它不判「审计员真读了」、
 *  不判 L1–L5 做没做——那两条仍是只有承诺的那一半（见 `checkGoldAudit` 末尾的窄处注释）。 */
function normalizeQuoteLine(line) {
  return String(line).replace(/[\s\u3000]+/g, ' ').trim()
}

/** `quote` 是否是 `text` 里某一行归一空白后的**完整一行**（不是某行的子串）。 */
function hasVerbatimLine(text, quote) {
  const wanted = normalizeQuoteLine(quote)
  if (wanted === '') return false
  return String(text).split(/\r?\n/).some((line) => normalizeQuoteLine(line) === wanted)
}

/**
 * `stage-submit.uses` 的**整行取证**（`spec.md` §5.3／ADR-0059 决策 3）。
 *
 * 列表符归一：契约要求 `quote` 抄句子本身、不带列表符；机器在比对前**各剥一个行首**列表符
 * （`- `／`* `／`+ `／`1. `／`1) `），再归一空白。⚠️ **不改 `hasVerbatimLine` 本身**（它同时服务金标准
 * 审计矩阵，放宽它会把另一道门一起放松）——这一层只负责把两边交给它之前各剥一次。
 *
 * ⚠️ 枚举面：只认「整行」；一行里截半句、跨行拼接都不算（`hasVerbatimLine` 的同一把尺子）。
 */
function stripOneListMarker(line) {
  return String(line).replace(/^[\s\u3000]*(?:[-*+]|\d+[.)])[\s\u3000]+/u, '')
}

/** `quote` 是否与 `text` 里某一行**归一空白后整行相等**（两边各先剥一个行首列表符）。 */
function hasPackQuoteLine(text, quote) {
  const strippedText = String(text).split(/\r?\n/).map(stripOneListMarker).join('\n')
  return hasVerbatimLine(strippedText, stripOneListMarker(quote))
}

/**
 * `stage-submit` 的 `uses` **参数形状**（票面：形状错走裸 400，不落 `submit-rejected` 账）。
 *
 * @returns {string|null} 第一条形状问题；`null`＝形状站得住（语义留给 {@link submitUsesProblem}）
 */
function submitUsesShapeProblem(uses) {
  if (uses === undefined) return null
  if (!Array.isArray(uses)) return 'uses 得是数组：[{id, quote}]（一包一行；可省略＝没报）'
  for (let index = 0; index < uses.length; index += 1) {
    const row = uses[index]
    if (!isPlainObject(row)) return `uses 第 ${index + 1} 条不是对象（要 {id, quote}）`
    if (typeof row.id !== 'string' || row.id.trim() === '') {
      return `uses 第 ${index + 1} 条的 id 不是非空字符串（要包 \`## 机器面.id\`）`
    }
    if (typeof row.quote !== 'string' || row.quote.trim() === '') {
      return `uses 第 ${index + 1} 条（${row.id}）的 quote 不是非空字符串（要从包文件里逐字抄一整行）`
    }
  }
  return null
}

/**
 * 本阶段要核的包 manifest（**只读登记行**：`SPEC_ROWS` 的 `pack` 行，⛔ 不现扫目录）。
 *
 * `stage-submit(gold)` 对应 `gold-writing` 站、`chapters` 对应 `writing` 站——与派单同一份选择函数
 * （`selectPacks()`），所以「派单内联了谁」与「交工要报谁的依据」不可能各算一套。
 *
 * @returns {{required: object[], allowed: object[], guide: object, formId: string|null}}
 *   `required`＝must 包（≤2）**＋ 这本书拍下的体式包**（`formId` 由 `values.form` 现算）
 */
function submitPackManifest(project, subMeta, kind) {
  const guide = formGuideReading(project)
  const selection = selectPacks(
    {
      form: guide.slug,
      route: routeOf(subMeta),
      // 风格/体量也是书侧值；选择面与派单共用同一份四轴。
      // must 变两份（genre＋route）之后，`uses` 的必报清单自动跟着 manifest 走——⛔ 不在这里手写「两份」。
      style: guide.style ?? null,
      size: guide.size ?? null,
    },
    { kind, agent: dispatchKindSpec(kind).agent },
    SPEC_ROWS,
  )
  if (selection.problems.length > 0) {
    throw new DispatchShapeError(`stage-submit 的包选择坏了（${kind}）：${selection.problems.join('；')}——先修包登记再交工`)
  }
  const allowed = selection.packs.map((row) => ({
    id: row.id,
    path: row.path,
    priority: row.pack.priority,
  }))
  // ── 体式唯一权威那一轮：体式那一项的**期望 id 由 `values.form` 现算** ─────────────────────
  // `guide.slug` 只来自 `决策/05.json` 的 `values.form`（`decisionPackAxes` 过 approved 闸），
  // 不再是「顺着包 manifest 收」。两件事一起做：
  //   ① 这本书选了体式、但登记行里没有这一份 ⇒ **响亮失败**（`uses` 无从核对，别静默当成没有）；
  //   ② 它一定进 `required`（哪怕登记行把 priority 写成 should）：用户拍下的体式，交工必须报依据。
  const formId = typeof guide.slug === 'string' && guide.slug !== '' ? guide.slug : null
  const formRow = formId === null ? undefined : allowed.find((row) => row.id === formId)
  if (formId !== null && formRow === undefined) {
    throw new DispatchShapeError(`本阶段体式是「${formId}」，但包登记表（fragments.json 的 pack 行）里没有这一份的登记行——`
      + '先跑生成器补行再交工（⛔ 别拿「manifest 里没有」当成「这本书没选体式」）')
  }
  const required = allowed.filter((row) => row.priority === 'must')
  if (formRow !== undefined && !required.some((row) => row.id === formRow.id)) required.push(formRow)
  return { required, allowed, guide, formId }
}

/**
 * `uses` 的**语义**判据（四类失败，全部走 `rejectSubmit`）。
 *
 * ① 本阶段有 must 包、`uses` 缺报；② `id` 不在本阶段 manifest；③ `quote` 不是该包整行原文；
 * ④ 同一 id 报两次。可选包（should）报了也核，没报不核、不记（`ADR-0059` 决策 3）。
 *
 * @returns {string|null} 第一条失败原因；`null`＝通过
 */
function submitUsesProblem(project, subMeta, kind, uses) {
  const manifest = submitPackManifest(project, subMeta, kind)
  const rows = Array.isArray(uses) ? uses : []
  const seen = new Set()
  for (const row of rows) {
    const id = row.id.trim()
    if (seen.has(id)) return `uses 里同一个 id 报了两遍：「${id}」——一包一行，删掉重复那条再交工`
    seen.add(id)
    const pack = manifest.allowed.find((entry) => entry.id === id)
    if (pack === undefined) {
      return `uses 里的 id「${id}」不在本阶段 manifest 里（本阶段体式是「${manifest.formId ?? '（没选体式）'}」；`
        + `本阶段可选：${manifest.allowed.map((entry) => entry.id).join('、') || '（无包）'}）——`
        + '只许报本阶段真选中的包'
    }
    const rel = String(pack.path ?? '').replace(/^resources\//u, '')
    const read = rel === '' ? { ok: false, reason: '登记行没有路径' } : readResource(rel)
    if (!read.ok) {
      throw new DispatchShapeError(`uses 取证读不出包文件 resources/${rel}（${read.reason}）——`
        + '包是形状资产，读不出就说明登记行与盘上文件不一致，先修包再交工')
    }
    if (!hasPackQuoteLine(read.text, row.quote)) {
      return `uses 里「${pack.id}」的 quote 不是该包文件的整行原文（包：resources/${rel}）——`
        + '从包里逐字抄一整行（不带列表符也行），⛔ 别截半句、别自己改写'
    }
  }
  const missing = manifest.required.filter((pack) => !seen.has(pack.id)).map((pack) => pack.id)
  if (missing.length > 0) {
    return `本阶段有 must 包没报依据：${missing.join('、')}——交工时用 uses: [{id, quote}] 各报一行`
      + '（quote 从包文件里逐字抄一整行）；本阶段体式是「' + (manifest.formId ?? '（没选体式）') + '」，'
      + `本阶段 must 包共 ${manifest.required.length} 份`
  }
  return null
}


/**
 * 写作规范 frontmatter 的 `form:` 与**第 2 关拍下的体式**（`values.form`）对账
 * （体式唯一权威那一轮；用户裁决：体式声明放 frontmatter，⛔ 不再在正文段落里找 `体式：`）。
 *
 * 三判：① frontmatter 里有 `form:` 那一行；② 那个 slug 在盘上真有；③ 与 `values.form` 逐字相等。
 *
 * ⚠️ **老书旁路（票面「老书行为逐字不变」）**：`expectedForm` 为 `null`（这本书没有 `values.form`，
 *    体式功能之前的老书）⇒ 这一项**整个不判**，⛔ 不要求补 frontmatter。
 * ⚠️ 只认 `src/frontmatter.js` 的 `splitFrontmatter()`（同一份围栏解析），⛔ 不在这里另写正则；
 *    frontmatter 不在文件顶部（正文中间的两条 `---`）⇒ 解析不到 `form`，按「缺」报。
 *
 * @param {string} text `工作区/style-spec.md` 全文
 * @param {string|null} expectedForm 第 2 关拍的体式 slug（`values.form`；没选 ⇒ `null`）
 * @returns {string|null} 第一条问题；`null`＝这一项站得住（或老书旁路）
 */
function styleSpecFormProblem(text, expectedForm) {
  if (typeof expectedForm !== 'string' || expectedForm === '') return null
  const { meta } = splitFrontmatter(String(text ?? ''))
  const raw = typeof meta.form === 'string' ? meta.form.trim() : ''
  if (raw === '') {
    return `写作规范 frontmatter 缺 \`form:\` 那一行——这本书第 2 关拍下的体式是「${expectedForm}」，`
      + `把 \`form: ${expectedForm}\` 写进文件顶部那两行 \`---\` 围栏里（与 \`format:\` 并列），⛔ 别写在正文段落里。`
  }
  if (!readFormAssetTexts().has(raw)) {
    return `写作规范 frontmatter 的 \`form: ${raw}\` 在 resources/${FORM_DIR_REL} 下找不到——盘上没有这份体式；`
      + `改回第 2 关拍下的「${expectedForm}」，或回第 2 关重拍。`
  }
  if (raw !== expectedForm) {
    return `写作规范 frontmatter 的 \`form: ${raw}\` 与第 2 关拍下的体式「${expectedForm}」不一致——`
      + '两处是同一个值（values.form 是唯一权威），改一处不够；要换体式先回第 2 关重拍。'
  }
  return null
}

/**
 * 这本书的体裁包**声明了判据面**吗——`checks` 非空 ⇒ 交工要收判决书。
 *
 * 选择面只看**登记行**（`SPEC_ROWS` 的 `pack` 行）与 `values.form`（经 `formGuideReading()`），
 * ⛔ 不现扫目录、⛔ 不另抄第二份包清单。返回 `null`＝这本书的体裁没有 `checks`（老书照旧，零判据）。
 *
 * ⚠️ 报告落点这一票只落地**小说**（`spec.md` §7.3 的 `工作区/报告/小说审计-*.json`）：别的体裁将来
 * 声明了 `checks` 却没有这份落点，在这里**响亮失败**并点名，⛔ 不静默套用小说的文件名。
 */
function novelAuditScope(project) {
  const guide = formGuideReading(project)
  if (typeof guide.slug !== 'string' || guide.slug === '') return null
  const row = SPEC_ROWS.find((entry) => entry?.pack?.id === guide.slug)
  const pack = row?.pack
  if (pack === null || pack === undefined || typeof pack !== 'object' || Array.isArray(pack)) {
    throw new DispatchShapeError(`体裁「${guide.slug}」没有登记行（fragments.json 的 pack 行）——`
      + '判决书该判哪几键无从查起：先跑生成器补行再交工')
  }
  const checks = Array.isArray(pack.checks) ? pack.checks : []
  if (checks.length === 0) return null
  if (!isPlainObject(pack.checkScope)) {
    throw new DispatchShapeError(`体裁「${guide.slug}」的机器面有 checks 却没有 checkScope——`
      + '判决书按单元判不了：先修包的机器面再交工')
  }
  if (guide.slug !== 'novel') {
    throw new DispatchShapeError(`体裁「${guide.slug}」声明了 checks，但当前实现只落地小说判决书的落点`
      + '（工作区/报告/小说审计-<NN|全书>.json）——先给这个体裁补一条报告路径，再开判')
  }
  return { id: guide.slug, checkScope: pack.checkScope }
}

/**
 * 旧书按书夹签名不跑小说专有判据（`coverage`／边界槽；2026-11 提示词包那一轮；⛔ 不追溯）。
 * 判据与 `spec.md` §7.5 同一枚：`contract(projectId) === 'legacy'`。
 */
function novelExtrasSkipped(project) {
  return contract(project) === 'legacy'
}

/**
 * 这本书要不要跑小说专有判据：体裁包声明了判据面（`novelAuditScope() !== null`）**且**不是旧书签名。
 * 非小说、旧书都回 `null`（⛔ 不给它们凭空加一道闸）。
 */
function novelExtrasScope(project) {
  if (novelExtrasSkipped(project)) return null
  return novelAuditScope(project)
}

/**
 * 章末「边界」槽的拒收文案（章交工与合并前**共用**这一份；判定本体是
 * `audit-verdict.chapterBoundaryProblem`，⛔ 这里不另写一套切节）。
 */
function boundaryRejectReason(scope, n, problem) {
  return `第${n}章章末「讲什么」的边界槽不合格（${problem}）——`
    + '章末教学区的「### 讲什么」最后一条非空行要以「边界：」开头、冒号后写清「这一篇成立 ≠ 每篇该这么写」'
    + `那一划（≥8 个字符）；改好再交工（${scope.id} 体裁专有判据）。`
}

/**
 * 判决书里 `evidence[].file` 的**唯一读法**（评审修补）：只许书夹相对路径，且必须真落在书夹内。
 *
 * 病：此前是 `readFileSync(join(projectDir(project), file))`——`file` 写 `../../x`（或绝对路径）
 * 就能读出书夹外的文件，而 `coverage` 那道 `chapterFileRel` 只比字符串、挡不住（它只判「是不是
 * 本章正文」，不是「这个路径出没出去」）。判决书是审计小助手交回的**外部输入**，越界读等于让它
 * 用一条普通 quote 把宿主上的任意文件读进判决链路。
 *
 * 三档拒收，全部回 `null`（调用方按「文件不存在」拒收并**点名那条 path**）：
 * · 绝对路径（含 Windows 盘符／UNC）；
 * · 任意 `..` 段（不先 normalize——先归一再判会让 `a/../..` 这类绕法更难读；
 *   今天没有合法的书夹相对路径需要 `..`）；
 * · 已存在文件再 `realpath` 核前缀（书夹内一个符号链接指向外面，同样不认）。
 *
 * ⚠️ 窄处：只判 `file` 这一格；`quote`／`line` 与文件内容的比对仍归 `audit-verdict.js`（纯函数）。
 * ⚠️ 读盘口径与写作派单的 `readResource` 不同：判决书里的 `file` 是**书夹相对**（不是 `resources/`）。
 */
function readVerdictEvidenceText(project, file) {
  if (typeof file !== 'string' || file.trim() === '') return null
  if (isAbsolute(file) || /^[A-Za-z]:[\\/]/u.test(file) || file.startsWith('\\\\')) return null
  const segments = file.split(/[\\/]/u)
  if (segments.some((segment) => segment === '..')) return null
  const root = projectDir(project)
  try {
    const realRoot = realpathSync(root)
    const realFile = realpathSync(join(root, file))
    if (realFile !== realRoot && !realFile.startsWith(realRoot + sep)) return null
    return readFileSync(realFile, 'utf8')
  } catch {
    return null
  }
}

/**
 * 读一份判决书并按信封判（`coverage` 自那一轮）。`null`＝这本书的体裁没有判据面（不判）。
 *
 * @returns {{rel: string, problems: string[], lineDrift: object[]}|null}
 */
function readNovelAuditVerdict(project, unit, chapter) {
  const scope = novelAuditScope(project)
  if (scope === null) return null
  const rel = novelAuditReportRel(unit, chapter)
  const full = join(projectDir(project), rel)
  let text = ''
  try { text = readFileSync(full, 'utf8') } catch { text = '' }
  if (text.trim() === '') {
    const label = unit === 'book' ? '全书' : `第 ${chapter} 章`
    return {
      rel,
      problems: [`缺${label}小说判决书：${rel}——按 resources/references/subagent-prompts/${scope.id}-audit-prompt.md `
        + '判完把严格 JSON 落在这一份里（⛔ 不拿别的报告顶）'],
      lineDrift: [],
    }
  }
  let report = null
  try {
    report = JSON.parse(text)
  } catch (error) {
    return { rel, problems: [`${rel} 不是合法 JSON（${String(error instanceof Error ? error.message : error)}）`], lineDrift: [] }
  }
  // 章级 `coverage` 的期望点集＝该章 `outline.chapters[n-1].points`；旧书签名整段跳过（不追溯）。
  const meta = readMeta(project) ?? {}
  // 评审修补：期望点集必须与**写作派单同源**——`dispatch-assembly.chapterPointsValues()` 在有 live
  // 裁决时用的是 `effectiveChapterPoints(points, coverage.effective)`（人已划掉的点不进写作清单）。
  // 此前这里直接拿原始 `outline…points` ⇒ 有 live 剔除时审计被要求答一个“不必写”的点，只能
  // `covered:false`，而任一 false 即拒 ⇒ 这一章永远交不了。派生只走同一个出口，⛔ 不另写减法。
  const coverageReading = unit === 'chapter' ? readCoverageCollection(project) : null
  const rawChapterPoints = unit === 'chapter'
    ? (meta?.outline?.chapters?.[Number(chapter) - 1]?.points ?? [])
    : []
  const chapterPoints = coverageReading !== null && coverageReading.live.length > 0
    ? effectiveChapterPoints(rawChapterPoints, coverageReading.effective)
    : rawChapterPoints
  const envelope = auditVerdictProblems(report, {
    checkScope: scope.checkScope,
    chapterPoints,
    chapterFileRel: unit === 'chapter' ? chapterRel(Number(chapter), contract(project) ?? 'legacy') : null,
    legacyBook: novelExtrasSkipped(project),
    // 证据文件按**书夹根**解析，但只认书夹内的相对路径（越界一律按“读不出”拒收并点名）。
    readText: (file) => readVerdictEvidenceText(project, file),
  })
  return { rel, problems: envelope.problems, lineDrift: envelope.lineDrift }
}

/**
 * 交工路径上的判决书闸（章级／全书级共用这一段；⛔ 不新增派单档、⛔ 不新增状态机）。
 *
 * 坏输入走**既有** `rejectSubmit` 语义；`line` 对不上时**只记读数**（`textbook/hint`，machine 词
 * `novel-audit-line-drift`），不拒收。返回 `{ lineDrift, rejected }`：`rejected !== null` 时调用方直接返回它。
 */
function novelAuditVerdictGate(project, unit, chapter, reject) {
  const reading = readNovelAuditVerdict(project, unit, chapter)
  if (reading === null) return { lineDrift: 0, rejected: null }
  if (reading.problems.length > 0) {
    const label = unit === 'book' ? '全书' : `第${chapter}章`
    return { lineDrift: 0, rejected: reject(`${label}小说判决书没过（${reading.rel}）：${reading.problems.join('；')}`) }
  }
  if (reading.lineDrift.length > 0) {
    appendEvent(project, 'textbook/hint', {
      machine: 'novel-audit-line-drift',
      unit,
      chapter: unit === 'chapter' ? chapter : null,
      count: reading.lineDrift.length,
      items: reading.lineDrift,
      text: `⚠️ 小说判决书里有 ${reading.lineDrift.length} 条证据的 line 与原文实际行号不符——`
        + 'quote 已逐字对上，按口径**不拒收**，只记 lineDrift 读数。',
    })
  }
  return { lineDrift: reading.lineDrift.length, rejected: null }
}


export function checkGoldAudit(project, n, raw) {
  const projectId = project
  const parsed = parseAuditJson(raw)
  if (parsed.error !== null) {
    return {
      passed: false,
      rows: 0,
      error: goldAuditError(n, `工作区/${goldAuditName(n)} 不是合法 JSON（${String(parsed.error instanceof Error ? parsed.error.message : parsed.error)}）`, null, projectId),
    }
  }
  const audit = parsed.audit
  const matrix = Array.isArray(audit?.matrix) ? audit.matrix : []
  if (matrix.length === 0) {
    return { passed: false, rows: 0, error: goldAuditError(n, '缺文档矩阵（matrix 缺失、为空或不是数组）', matrix, projectId) }
  }
  // 章节安排那一格的两代落点：新名 `工作区/outline.json` 与老名 `工作区/outline.md`
  // 是**同一件产物**。`goldAuditFiles()` 已按盘面给出「本书那一份」，这里再补两件事：
  //   ① 矩阵写的是**另一代**、且那一份**真在盘上** ⇒ 接受（审计员读到的是同一件东西），回执点名用它；
  //   ② 另一代**不在盘上** ⇒ 不接受，但报错要点名「这本书的章节安排是另一份」（不是含糊的「缺一行」）。
  // ⛔ 四条强度一个字不动：五件必读、各一行、quote 逐字、缺件红。
  const outlineCandidates = outlineRelCandidates()
  const outlineSlot = outlineRelOnDisk(projectId)
  const rowsOnDisk = (rel) => existsSync(join(projectDir(project), rel))
  const outlineOnDisk = outlineCandidates.filter(rowsOnDisk)
  let outlineFile = null
  for (const rel of goldAuditFiles(n, projectId)) {
    const isOutlineSlot = rel === outlineSlot
    // 章节安排那一格：只认**盘上真有的**落点（两份都在就都认；只剩一份就只认那一份）。
    const accepted = isOutlineSlot ? (outlineOnDisk.length > 0 ? outlineOnDisk : outlineCandidates) : [rel]
    const row = matrix.find((m) => isPlainObject(m) && accepted.includes(m.file))
    if (row === undefined) {
      const namedElsewhere = isOutlineSlot
        ? outlineCandidates.filter((candidate) => candidate !== rel && matrix.some((m) => isPlainObject(m) && m.file === candidate))
        : []
      const slotNote = namedElsewhere.length === 0
        ? ''
        : `；这本书的章节安排是「${rel}」（盘上没有「${namedElsewhere.join('、')}」——两份是同一件产物的两代落点，按盘上有的那一份写）`
      // `wanted`＝「缺的是哪一个必读文件」：报错据此挑出**最接近的那一行**（只改文案，判定不变）。
      return { passed: false, rows: matrix.length, error: goldAuditError(n, `matrix 里没有「${rel}」那一行（每行要用 file 键写文件相对路径）${slotNote}`, matrix, projectId, rel) }
    }
    const fileRel = row.file
    const full = join(projectDir(project), fileRel)
    if (!existsSync(full)) {
      // 章节安排那一格：矩阵指的那一份不在、但另一代落点在盘 ⇒ 说清「本书是另一份」。
      const sibling = isOutlineSlot ? outlineCandidates.find((candidate) => candidate !== fileRel && rowsOnDisk(candidate)) : undefined
      if (sibling !== undefined) {
        return {
          passed: false,
          rows: matrix.length,
          error: goldAuditError(n, `章节安排那一格写成了「${fileRel}」，但盘上这本书的章节安排是「${sibling}」——两份是同一件产物的两代落点，按盘上有的那一份写`, matrix, projectId),
        }
      }
      return { passed: false, rows: matrix.length, error: goldAuditError(n, `必读文件 ${fileRel} 还没写出来（先把它写出来，再验审计矩阵）`, matrix, projectId) }
    }
    const text = readFileSync(full, 'utf8')
    if (typeof row.quote !== 'string' || row.quote.trim() === '' || !hasVerbatimLine(text, row.quote)) {
      return { passed: false, rows: matrix.length, error: goldAuditError(n, `「${fileRel}」那一行的 quote 对不上（quote 必须从该文件里逐字复制一行原文）`, matrix, projectId) }
    }
    if (isOutlineSlot) outlineFile = fileRel
  }
  // 2026-10 金标准前那一轮（债-24 · R12）：「matrix 对 5 个必读文件各**正好一行**」。
  //
  // 上面那一支只保证每个必读文件**至少**有一行（`find`），多出来的行、重复行原先一律不判——
  // 而承诺面（`resources/references/subagent-prompts/gold-audit-prompt.md`「每个必读文件正好一行
  // （共 5 行）」）比自己强。这一支补的是**生产闸门**那一半（`stage-submit(gold)` 与 `audit-submit`
  // 两处共用同一份判据与报错），判两件、都**点名**：
  //   ① 5 个必读文件之外的任何一行（含没有 `file` 键的行、非对象行）⇒ 拒收、逐行点名；
  //   ② 同一个必读文件出现 ≥2 行 ⇒ 拒收、点名该文件写了几行。
  // ⚠️ **生产面与测试链的分工**：这条判据长在生产路径上（上面两个调用点），测试链（`test/`）
  // 只喂反例证明它承重——**测试链不冒充这道闸门**（边界③）。反例与正例住在
  // `test-flow-transitions-chapters.mjs` 的 D8 那一族。
  // ⚠️ **我的枚举面比现实窄在哪里**：它只对账「这 5 个必读文件的行数／行键」这两维——
  // quote 那一维的判据在**上面**（`hasVerbatimLine`：必须与目标文件里某一行归一空白后**整行相等**，
  // 已不是此前那种子串匹配）；两个文件里有一模一样的整行时它分不清
  // quote 是从哪一份抄来的（字符串层面不可判定）。「审计员真读没读那 5 份」、「L1–L5 逐层做没做、
  // 试教触发没触发」一条都不在面内；后两条是**只有承诺**（机器零判据，看 `engine.js` 的
  // `case 'gold'` 那两处标注）。判据这一侧的「逐项差集」断言（`test-contract-gap.mjs`）比的是
  // 契约项名，与本题无关、也不冒充它。
  const requiredFiles = goldAuditFiles(n, projectId)
  const rowFileOf = (row) => (isPlainObject(row) ? row.file : undefined)
  // 章节安排那一格的两代落点算**同一格**：两份路径都归到 `outlineSlot`（不然「两份各写一行」
  // 会被当成第 6 行「多出来的」，而它其实是同一件产物写了两遍——两种都是红，但话要说对）。
  const slotOfFile = (file) => {
    if (typeof file !== 'string') return null
    if (outlineCandidates.includes(file)) return outlineSlot
    return requiredFiles.includes(file) ? file : null
  }
  const extraRows = []
  const seenSlots = new Map()
  matrix.forEach((row, index) => {
    const file = rowFileOf(row)
    const slot = slotOfFile(file)
    if (slot === null) {
      extraRows.push(`第 ${index + 1} 行（${typeof file === 'string' ? file : '没有 file 键'}）`)
      return
    }
    if (!seenSlots.has(slot)) seenSlots.set(slot, [])
    seenSlots.get(slot).push(file)
  })
  if (extraRows.length > 0) {
    return {
      passed: false,
      rows: matrix.length,
      error: goldAuditError(n, `matrix 多出 ${extraRows.length} 行、不在这 5 个必读文件里：${extraRows.join('、')}（每个必读文件正好一行，共 5 行）`, matrix, projectId),
    }
  }
  const duplicatedRows = requiredFiles.filter((rel) => (seenSlots.get(rel)?.length ?? 0) > 1)
  if (duplicatedRows.length > 0) {
    const duplicatedText = duplicatedRows.map((rel) => (rel === outlineSlot
      ? `「${rel}」那一格写了 ${seenSlots.get(rel).length} 行（${seenSlots.get(rel).join('、')}——两代落点是同一件产物，只能写一行）`
      : `「${rel}」写了 ${seenSlots.get(rel).length} 行`)).join('、')
    return {
      passed: false,
      rows: matrix.length,
      error: goldAuditError(n, `${duplicatedText}（每个必读文件正好一行，共 5 行；重复行点名拒收）`, matrix, projectId),
    }
  }
  // `passed` 从 issues（level＋status）与跨轮账**现算**，并把读数行说清。
  // ⚠️ 范例章今天没有跨轮账（`{ledger:null}`：只算报告 open，不炸）。
  // ⚠️ 形状（缺 status、accepted-risk 缺 reason/confirmedBy）**不豁免**：`audit-skip` 只跳过
  // 「passed 是否为 true」这一条判定，不跳过审计 JSON 的契约（与 matrix 形状同一口径）。
  const verdict = auditVerdict(audit, { ledger: null })
  if (verdict.problems.length > 0) {
    return { passed: false, rows: matrix.length, error: goldAuditError(n, auditShapeRejectReason(verdict.problems), matrix, projectId) }
  }
  if (verdict.passed !== true && !waived(project, 'audit-skip')) {
    return {
      passed: false,
      rows: matrix.length,
      error: goldAuditError(
        n,
        `passed 不是 true（按 issues 现算：${readingsLine(verdict.readings)}；报告自报 passed=${String(verdict.declaredPassed)}）。`
          + '先按审计意见修订、逐条把 status 改回 fixed（accepted-risk 要写 reason 与 confirmedBy）、重新审计后再交工',
        matrix,
        projectId,
      ),
    }
  }
  // `outlineFile`＝这一份矩阵实际用的章节安排落点（新书两份都在时，写哪一份就点名哪一份）：
  // 回执据此说清「用的哪一代」，不改任何一条判定。
  return { passed: verdict.passed, rows: matrix.length, readings: verdict.readings, outlineFile, error: null }
}


/**
 * 单章审计在**合稿／终检**那一刻的判据（A4）。
 *
 * 章交工闸与合稿／终检闸读的是**同一个** `verdict.passed`（＝按 issues 现算）——
 * ⛔ 不认审计员自报的那个布尔（票面：「`passed` 不再由审计小助手自报」）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：
 *  - **0 章有交工记录**时整条不动（「跳过章交工、直接造 merge 夹具」的测试/演示旁路不在面内）；
 *    一旦有 ≥1 章有记录，就要求**每一章**都有（少一章即点名），⛔ 不允许「十章里只对了一章」。
 *    正常流程里过不了章交工就到不了这一跳，所以真书上是全量对账。
 *  - 只判「记录读得出、issues 形状合格、没有阻断级（`错误`／`警告`）open」；
 *    审计员真读没读、条目判得对不对，仍不在机器面内。
 *
 * @param {string} project
 * @param {number} n
 * @returns {string|null} 不合格时的点名句（含章号与读数行），合格 null
 */
function chapterAuditGateProblem(project, n, { skipPassed = false, residualChapters = null } = {}) {
  // **一份读数**：存在、读得出、账本可读、形状、通过与否都从 `chapterAuditReading` 取，
  // ⛔ 本函数不再自己 `readAuditLedgerReading`／`auditVerdict` 拼第二份。
  // 报告在这一跳只解析一次（`readChapterAudit`），把解析结果交给读数复用——
  // 于是「普通章验货仍读 `readChapterAudit`」这条接线判据（`test-subagent-report-budget.mjs`）
  // 与「同一份报告只读一次」同时成立。
  const reading = chapterAuditReading(project, n, null, readChapterAudit(project, n))
  if (!reading.present) return `第 ${n} 章缺审计记录 ${auditRel(n)}`
  if (!reading.reportReadable) {
    return `第 ${n} 章审计记录读不出（${auditRel(n)} 不是合法 JSON 对象）`
  }
  // 跨轮账**读不出** ⇒ 点名，⛔ 不许当「没有未处置」：「不在」（首轮没有，合法）与「读不出」
  // （不可知，红）在读数里已经是两档。
  if (reading.ledgerStatus === 'unreadable') {
    return `第 ${n} 章跨轮账读不出（${reading.ledgerProblem}）——未处置条数不可知，`
      + '⛔ 不能当「没有未处置」：修好那一份（或删掉它让下一轮从零重来）再判'
  }
  // 级别定效力：`错误`／`警告` 写了 `tracked:false` 是形状问题，但交工那一刻要先把病因
  // 说出来（旧口径只说「未处置 N 条」，读者看不出是 `tracked` 写的），再逐条点名。
  if (reading.untrackedBlocking.length > 0) {
    const named = reading.untrackedBlocking.slice(0, 3)
      .map(({ index, level }) => `第 ${index + 1} 条（${JSON.stringify(level)}）`).join('、')
    const more = reading.untrackedBlocking.length > 3 ? `；另有 ${reading.untrackedBlocking.length - 3} 条` : ''
    return `第 ${n} 章审计记录不合契约（${auditRel(n)}）：tracked:false 只许提示级——`
      + `${named}${more}写了 tracked:false；错误／警告一律进账本、一律阻断，`
      + '删掉 tracked 或改成 true 再交工'
  }
  if (reading.shapeProblems.length > 0) {
    return `第 ${n} 章审计记录不合契约（${auditRel(n)}）：${auditShapeRejectReason(reading.shapeProblems)}`
  }
  if (skipPassed) return null
  if (reading.passed !== true) {
    // 到界收下只把「检查期未清」当残余（唯一来源 `checkingReadings` 的 open O 章节）：
    // 结构条件（缺报告／读不出／形状／跨轮形状）已在上面逐条拒过，这里的残余才允许放过。
    const residualAllowed = residualChapters !== null && residualChapters !== undefined
      && residualChapters.has(n)
      && reading.blockingOpen > 0
      && reading.crossRoundProblems.length === 0
    if (residualAllowed) return null
    // 停住那一档要在这里说出来（合稿／终检闸与章交工闸共用这一句）。
    // ⚠️ 判停与文案**同源**（`chapterBlockedNow`／`auditCycleReading`），
    // ⛔ 不再读 `row.blocked`／`row.stopped` 这个按旧口径存下来的布尔——真书当前那格文案说
    // 「第 5 章已到 7 轮上限」，而循环读数其实是 2/7、`chapterWriteQueue` 的 blocked 是空的：
    // 同一件事两处过时。
    let stopDetail = ''
    if (chapterBlockedNow(project, n)) {
      try {
        const cycle = auditCycleReading(project, n)
        stopDetail = `；本循环已用满 ${cycle.limit} 轮（第 ${cycle.cycleRoundsUsed}/${cycle.limit} 轮）仍未通过`
          + '——⛔ 到上限不是通过'
      } catch {
        stopDetail = '；章级审计已到轮数上限仍未通过——⛔ 到上限不是通过'
      }
    }
    // 拒收文案只报**阻断级那一个数**（读数行在这里不下发；它是分布读数，不是判据）。
    const line = auditRejectLine({
      declaredPassed: reading.declaredPassed,
      open: reading.blockingOpen,
      blocked: reading.ledger?.blocked === true,
    }, { chapter: n })
    return `${line}${stopDetail}`
  }
  return null
}


/**
 * 合稿／终检共用的「每章 `errors_open = 0`」断言（票面 A4）——**单一实现**，两跳都调它。
 *
 * `audit-skip` 与演示书跳过（与章交工那一支同口径：豁免＝用户同意不要求每章独立审查）。
 *
 * @param {string} project
 * @param {object|null} [meta] 已读账本（省一次读盘）
 * @returns {{checked: number, problems: string[]}}
 */
function chapterAuditGateProblems(project, meta = null, { residualChapters = null } = {}) {
  const subMeta = meta ?? readMeta(project)
  if (subMeta === null || subMeta.demo === true || waived(project, 'audit-skip')) return { checked: 0, problems: [] }
  const chapters = Array.isArray(subMeta.outline?.chapters) ? subMeta.outline.chapters : []
  const problems = []
  let checked = 0
  for (let n = 1; n <= chapters.length; n += 1) {
    // 「已交工」只认账本里那枚事件：账本脏的章也要进这一轮对账并逐章点名（⛔ 不许从面内消失）。
    if (!chapterHasSubmitEvent(project, n, subMeta)) continue
    checked += 1
    const problem = chapterAuditGateProblem(project, n, { residualChapters })
    if (problem !== null) problems.push(problem)
  }
  // 有交工记录就要求全量：否则「十章只对了一章」也会绿（票面 A4 的「十章」）。
  if (checked > 0 && checked < chapters.length) {
    problems.unshift(`还有 ${chapters.length - checked} 章没有机器记下的交工（已交工 ${checked}/${chapters.length}）：`
      + '先在章交工那一跳逐章交齐并让它按 issues 现算通过，再合稿')
  }
  return { checked, problems }
}


/** 合稿／终检拒收文案：逐章点名 + 回写要求（两跳共用，⛔ 不各拼一份）。 */
function chapterAuditGateRejectReason({ problems }) {
  return `合稿前审计读数未清零：${problems.join('；')}。合稿要求每一章都没有阻断级（错误／警告）未处置`
    + '：逐条修订、把对应 issue 的 status 回写 fixed'
    + '（或 accepted-risk 并写 reason/confirmedBy）、重新审计后再交工。'
}


/**
 * 从各章 `工作区/audit-NN.md` 现算读数并落 `工作区/审计读数.json`（票面「要的做法」第 3 条）。
 *
 * ⚠️ 写下的是一份**派生的快照**，不是判据：合稿／终检每次都重新从 `audit-NN.md` 现算，
 * ⛔ 不读这份文件当绿证（过期快照不许洗绿）。没读出的章在这份文件里是 `readable:false`，
 * 读数记 `null`（不拿 0 冒充「没有未解决问题」）。
 *
 * @param {string} project
 * @param {object|null} [meta]
 * @returns {object|null} 落盘的那一份（`meta` 读不出时 null）
 */
function refreshAuditReadings(project, meta = null) {
  const subMeta = meta ?? readMeta(project)
  if (subMeta === null) return null
  const chapters = Array.isArray(subMeta.outline?.chapters) ? subMeta.outline.chapters : []
  const entries = chapters.map((_chapter, index) => {
    const n = index + 1
    // 与三道闸同一个裁决点：同一份 `chapterAuditReading`（写完没有／新不新鲜／算不算通过／拦不拦）。
    const reading = chapterAuditReading(project, n, subMeta)
    const readable = reading.reportReadable
    // 读数**按键集生成**（`AUDIT_READING_KEYS` 是唯一出处，⛔ 不在这里手抄第二份键顺序）。
    const readings = Object.fromEntries(AUDIT_READING_KEYS.map((key) => [key, readable ? reading.readings[key] : null]))
    return {
      n,
      readable,
      ...readings,
      open: readable ? reading.blockingOpen : null,
      blocked: reading.ledger?.blocked === true,
      passed: readable && reading.passed,
      problems: readable ? reading.shapeProblems : ['工作区/audit-NN.md 读不出或不是 JSON 对象'],
    }
  })
  const sum = (key) => entries.reduce((total, entry) => total + (Number.isSafeInteger(entry[key]) ? entry[key] : 0), 0)
  const payload = {
    version: 1,
    chapters: entries,
    totals: {
      errors_open: sum('errors_open'),
      warnings_open: sum('warnings_open'),
      prompts_open: sum('prompts_open'),
      open: sum('open'),
      fixed: sum('fixed'),
      accepted: sum('accepted'),
      chapters_unreadable: entries.filter((entry) => entry.readable !== true).length,
    },
    // 票面 A4 的那一句读数：十章（＝每一章）errors_open 全 0 才为真。读不出的章不算 0。
    all_errors_open_zero: entries.length > 0 && entries.every((entry) => entry.errors_open === 0),
  }
  writeWork(project, AUDIT_READINGS_FILE_NAME, `${JSON.stringify(payload, null, 2)}\n`)
  return payload
}


/**
 * 2026-10 确认点重构那一轮（票面落点 (c)）· **站 5 的派单前硬闸**；
 * 2026-10 确认点重构那一轮把它补齐到**每一个有派单通路的站**。
 *
 * 「派单前」＝这一跳（主笔来领任务 / 派小助手那两处），⛔ 不是造派单件那一层——
 * 那一层（`buildStageBrief`）今天被大量判据直调，在那里抛会连带打断别人的夹具。
 *
 * 强度照实认（spec §4.3／05 §3 第 1 条）：机器验的是「**结论件在 ＋ 它指的正文在**」，
 * 「AI 真的读了它」那一半**机器验不了**，这里一个字都不冒充。
 *
 * **站号来源**：⛔ 本文件**不另立第二份站↔关／站↔段映射**——关卡那三站走 `decision-record.js`
 * 那张唯一的 `STATION_OF_GATE`；不是关卡的段（站 7／8）由本函数按「这一段服务的停点是哪一站」直接点名
 * （与 `buildStageBrief` 里那几根指针**同一份事实**，spec §3.2 逐站的「落点」）。
 *
 * | 这一段（`meta.pendingStage`） | 服务的停点 | 吃什么（上游） |
 * | --- | --- | --- |
 * | `goal` | 站 3（学完能做到什么） | 站 2 的结论件 ＋ `工作区/explore.md` |
 * | `gate` ＋ `pendingGate ∈ {1,2,3}` | 站 4／5／6 | 上一站的结论件 ＋ 它指的正文 |
 * | `outline` | 站 7（章节安排） | 站 6 的结论件 ＋ `工作区/方案/关卡3-vM.md` |
 * | `gold` | 站 8（范例章那一趟） | 站 7 的结论件 ＋ `工作区/outline.md` |
 * | 其余（`explore`／`chapters`／`merge`／`final`） | —— | 今天不在本闸的面内（spec §4.3 的 11 条只数站 1–9） |
 *
 * ⚠️ **站 9 不在表里，这是盘上事实不是漏做**：`handoff()` 的 stage 枚举里没有站 9
 * （`src/workflow/engine.js` 的 `function handoff(ctx, projectId, stage, …)`，取值只有
 * `explore／goal／gate／outline／gold／chapters／merge／final`）——谈判桌那一屏是**一次点击**
 * （`gold-target-words-set`：写回字数 ＋ 重写 `工作区/outline.md` ＋ 落 `工作区/决策/09.json`），
 * 机器**不派单** ⇒ 「站 9 的派单前校验」在盘上**无处可挂**。它那一格落成**同一处读侧**的判据
 * （`stationPreconditionProblem(project, 9)`，上游＝站 8）＋ 反证，见
 * `test/test-station-decision-record.mjs` 第七节；那一轮的 `## Answer` 逐字记了这一条。
 *
 * ⚠️ **与站 7 的「章数对账」是两件事**（spec §3.2 当时写「硬闸 **2** 条」，其中章数那一条已被
 * 2026-10 期三硬限那一轮降级为非阻断读数——2026-10-27 维护者裁决章数上下限都不判）：
 *   · **本闸**判的是「**上游的结论件吃不吃得到**」（派单前，缺 ⇒ 不开这一站），仍是硬闸；
 *   · **章数对账**判的是「这一站交上来的 `outline.chapters.length` 与站 6 拍板的 `values.chapters`
 *     对不对得上」（**交工那一刻**，`actions/chapters.js` 的 `case 'outline'` 里那一支）——
 *     **只记一条读数、不拒收**，不再是硬闸。
 *   两者判据不同、时刻不同 ⇒ ⛔ 不合并成第二条口径。
 *
 * @param {string} project 书夹 id
 * @returns {string|null} 缺件时那句当场报错的话；齐了（或这一段不在面内）就 `null`
 */
function stageDispatchPreconditionProblem(project) {
  const meta = readMeta(project)
  if (meta === null) return null
  // 站 3 那一趟（`goal`）：站 2 的结论件（`工作区/决策/02.json`）＋ 它指的那份正文
  // （`工作区/explore.md`）缺一件就**不开这一站**（spec §3.2 站 3 的强度：硬闸 1 条 ＋ 只有承诺 1 条；
  // 旁证缺 —— 剔除件 —— 走降级，不在这里拦）。
  if (meta.pendingStage === 'goal') return stationPreconditionProblem(project, STATION_GOALS)
  // 站 4／5／6（＝第 1／2／3 关）：站号由**那一张唯一的**站↔关映射给（⛔ 不在这里另立一份——
  // `STATION_OF_GATE` 逐字是 `{4:'1', 5:'2', 6:'3'}`，`String(pendingGate)` 上的 `null`／越界值取不到 ⇒ 不判）。
  if (meta.pendingStage === 'gate') {
    const station = STATION_OF_GATE[String(meta.pendingGate)]
    return station === undefined ? null : stationPreconditionProblem(project, station)
  }
  // 站 7（章节安排）／站 8（范例章那一趟）：各吃**上一站**的结论（站 6／站 7）。
  if (meta.pendingStage === 'outline') return stationPreconditionProblem(project, 7)
  if (meta.pendingStage === 'gold') return stationPreconditionProblem(project, 8)
  return null
}


/**
 * 终检交工（`stage-submit final`）与认可交付（`final-approve`）**共用**的交付前硬条件。
 *
 * 2026-10 流程审计那一轮的病因：认可交付那一跳只重跑 `runQualityChecks`（八条硬检查），
 * 而 `stage-submit(final)` 另有五条**不在** `runQualityChecks` 里的门——留言销号、进度账本、
 * 五份分查报告、style-spec 指纹、**每章审计 `errors_open=0`**。
 * 交工之后、认可之前把盘改坏，这几条都不再验，书照样交付。
 *
 * 这里把它们收成**一份只读判据**，两跳都调它（⛔ 不各写一套）。返回 `[{status, message}]`：
 * 第一条就是调用方该回给用户的那条拒收（状态码沿用原来各格：留言 409、其余 400）。
 *
 * ⚠️ **判据面比现实窄在哪**：它只判「这一份在不在、读不读得出、形状对不对」，不判报告内容真假、
 * 不判 style-spec 那一次改动是否真经用户确认（声明行是唯一出口）、也不判进度账本每一行是否真实。
 * 这些仍是只有承诺的那一半。
 *
 * @param {string} project 书夹 id
 * @param {object|null} [meta] 已读的账本（省一次读盘；不传则现读）
 * @param {{report?: string, allowCheckingResidual?: boolean}} [options]
 *   `report` 用于认「style-spec 变更：」声明（认可交付那一跳没有新报告）；
 *   `allowCheckingResidual` 只在到界收下时用：把检查期的残余（章审计闸／封顶清单）放过，
 *   其余非检查期的交付条件照旧拦。
 * @returns {Array<{status: number, message: string}>}
 */
export function finalDeliveryProblems(project, meta = null, { report = '', atApproval = false, allowCheckingResidual = false } = {}) {
  const subMeta = meta ?? readMeta(project)
  if (subMeta === null || subMeta.demo === true) return []
  const problems = []
  const pendingIv = (subMeta.pendingInterventions ?? []).filter((item) => item?.status === 'pending')
  if (pendingIv.length > 0) {
    problems.push({
      status: 409,
      message: `还有 ${pendingIv.length} 条用户留言没处理：${pendingIv.map((item) => item.text).join('；')}。先处理（intervene-done）再交工。`,
    })
  }
  if (!waived(project, 'progress-skip') && !existsSync(workFile(project, 'progress.md'))) {
    problems.push({
      status: 400,
      message: '缺 工作区/progress.md（进度账本）：每章一行（写完/审计/验货），是中途换人/重做的参照。不需要可先豁免「跳过进度账本检查」再交工。',
    })
  }
  // 到界收下的「残余」唯一来源是 `checkingReadings` 的 open O（章来源按章、书级 lane 按 key）；
  // 结构条件（缺交工／缺报告／读不出／形状）不在此列，照旧拦。
  const residualReading = allowCheckingResidual === true ? checkingReadings(project, subMeta) : null
  const residualOpen = residualReading !== null && Array.isArray(residualReading.obligations?.items)
    ? residualReading.obligations.items.filter((item) => item.status === 'open')
    : []
  const residualChapterSet = residualReading === null
    ? null
    : new Set(residualOpen
      .filter((item) => item.origin === 'chapter'
        && !(typeof item.key === 'string' && item.key.startsWith('b:'))
        && Number.isSafeInteger(Number(item.chapter)))
      .map((item) => Number(item.chapter)))
  const residualBookKeys = new Set(residualOpen
    .filter((item) => item.origin === 'chapter' && typeof item.key === 'string' && item.key.startsWith('b:'))
    .map((item) => item.key))
  // 2026-10 审计闸语义那一轮 · A4：合稿／终检前每章 `errors_open = 0`（与 merge 那一跳共用同一份）。
  // 放在分查报告之前：章审计有未解决「错误」时，先修章，不必等终检那五份报告都写完才被告知。
  const auditGate = chapterAuditGateProblems(project, subMeta, { residualChapters: residualChapterSet })
  if (auditGate.problems.length > 0) {
    problems.push({ status: 400, message: chapterAuditGateRejectReason(auditGate) })
  }
  // 封顶不是出口：到 3 轮仍 open 的章标 `blocked`、跳过继续，但**交付闸列清单、不豁免**。
  const queue = chapterWriteQueue(project, subMeta)
  const blockedForGate = residualChapterSet === null
    ? queue.blocked
    : queue.blocked.filter((entry) => !(entry.open > 0 && residualChapterSet.has(entry.n)))
  if (blockedForGate.length > 0) {
    problems.push({
      status: 400,
      message: `这些章已到审计轮数上限、标 blocked（⛔ 到上限不是通过，交付闸不豁免）：`
        + `${blockedForGate.map((entry) => `第 ${entry.n} 章（未处置 ${entry.open} 条）`).join('、')}`
        + `。逐条处置那 ${blockedForGate.length} 章的未处置清单（重修、或由人提高审计轮数上限后重审）再交付。`,
    })
  }
  // 书级 lane：`scope:"book"` 的条目只拦交付（不拦章 done）；列清单、不豁免。
  const bookOpen = bookAuditOpenIssues(project).filter((entry) => !residualBookKeys.has(entry.key))
  if (bookOpen.length > 0) {
    problems.push({
      status: 400,
      message: `书级 lane 还有 ${bookOpen.length} 条未处置（不拦单章、只拦交付）：`
        + `${bookOpen.slice(0, 5).map((entry) => entry.text).filter(Boolean).join('；')}`
        + `${bookOpen.length > 5 ? `；另有 ${bookOpen.length - 5} 条` : ''}。`
        + '修一次清一片：按 工作区/audit-book/ledger.json 的条目改一处、把 status 回写 fixed，再重审。',
    })
  }
  const reportMissing = FINAL_AUDIT_SCOPES
    .filter(({ n }) => !existsSync(join(reportDir(project), finalAuditReportName(n))))
    .map(({ n }) => finalAuditReportRel(n))
  if (reportMissing.length > 0) {
    problems.push({
      status: 400,
      message: `分查报告缺失：${reportMissing.join('、')} —— 五路分查每一路都要有一份落盘报告（由写那份报告的 AI 自落，协调员不转写），缺 ${reportMissing.length} 份。`,
    })
  } else {
    const unreadable = []
    const finalAuditReports = FINAL_AUDIT_SCOPES.map(({ n }) => {
      try {
        return { n, text: readFileSync(join(reportDir(project), finalAuditReportName(n)), 'utf8') }
      } catch {
        unreadable.push(finalAuditReportRel(n))
        return { n, text: '' }
      }
    })
    if (unreadable.length > 0) {
      problems.push({
        status: 400,
        message: `分查报告读不出来：${unreadable.join('、')} —— 报告人自落的那一份必须是一份可读的文本件，补齐再交工。`,
      })
    } else {
      const contentProblems = judgeFinalAuditReports(finalAuditReports)
      if (contentProblems.length > 0) {
        problems.push({ status: 400, message: finalAuditReportsRejectReason(contentProblems) })
      }
    }
  }
  let specNow = null
  try { specNow = specFingerprint(project) } catch { /* spec 被删/不可读：视为已变更（堵「删 spec 逃检查」的逃逸口） */ }
  if (subMeta.styleSpecHash != null && specNow !== subMeta.styleSpecHash && !report.includes('style-spec 变更')) {
    problems.push({
      status: 400,
      message: atApproval
        ? 'style-spec 在范例章定稿后有改动，而认可交付这一跳没有 report 通道：先把它改回定稿时那一版；若这次改动经用户确认，请让 AI 在终检交工时写「style-spec 变更：<改了哪条>」重新交工，再回来认可。'
        : 'style-spec 在范例章定稿后有改动（机器对账发现）：若改动经用户确认，请在 report 末尾写明「style-spec 变更：<改了哪条>」再交工；未经用户确认的改动请改回原样。',
    })
  }
  return problems
}


/**
 * 第 2 关 `values.style`／`values.size` 的写点判据。
 *
 * 形状与「未知值」都走纯叶子 `form-asset.js` 的 `packValueProblems()`（唯一出处）；
 * **可选值从包登记表现算**（`packChoicesForAxis()`，⛔ 手写清单）。
 */
function packValueProblemsOf(values) {
  return packValueProblems(values, {
    allowed: {
      style: packChoicesForAxis('style'),
      size: packChoicesForAxis('size'),
    },
  })
}

/**
 * 体式库存的**全文表**（`slug → 文件全文`）：写点判 `values.form` 是否存在／`supports` 覆不覆盖时读它。
 *
 * 只列 `resources/references/forms/` 下**真住在盘上**的 `.md`（索引页 `README.md` 由
 * `formSelectionProblems()` 自己按 `isFormAssetSlug` 排除，这里⛔ 不另判一次）。
 * 目录读不出 ⇒ 空表（**如实失败**：找不到就选不了，⛔ 不回落任何默认体式——那是第二处出处）。
 *
 * ⚠️ **就像读一遍全族**（今天两份文件、几 KB）：写点只在有人交第 2 关时才走这一趟，
 * 不值得为它造一份缓存或身份表（`ADR-0051` 决策 7 末段：⛔ 不造 `forms.json`）。
 *
 * @returns {Map<string, string>} slug（文件名去 `.md`）→ 全文
 */
function readFormAssetTexts() {
  const map = new Map()
  const dir = join(RESOURCES_DIR, ...FORM_DIR_REL.split('/').filter(Boolean))
  let names = []
  try { names = readdirSync(dir) } catch { return map }
  for (const name of names) {
    if (!name.endsWith('.md')) continue
    try { map.set(name.slice(0, -3), readFileSync(join(dir, name), 'utf8')) } catch { /* 读不出这一份：它就不在可选集里 */ }
  }
  return map
}

/**
 * 身份表的**原样平表**（写点判「体式的 `boards` 在不在表里」「正文注解逐不逐字」时要用它）。
 *
 * 只读、不造第二份缓存：调用点是第 2 关交工那一条路，几 KB 的 JSON 读一次就够。
 * 读不出／不是数组 ⇒ `null`——那份时为 `formSelectionProblems()` 的窄处 ④：
 * 身份表面那两条**不判**，⛔ 不拿空表当「都合法」（`formAssetProblems` 自己也会点名空表）。
 *
 * @returns {{id: string, label: string}[]|null}
 */
function readBoardIdentityRows() {
  const read = readResource(BOARD_IDENTITY_REL)
  if (!read.ok) return null
  try {
    const parsed = JSON.parse(read.text)
    return Array.isArray(parsed) ? parsed : null
  } catch { return null }
}

/**
 * 撞名红线在**交工这一跳**的兜底（ADR-0056 决策 3「merge 写入成品前／final 交付前阻断」）。
 *
 * 病：`engine.runPhase5`／`runPhase6` 只在**交办前**调 `deliverableCollisionBlock`，而直发
 * `stage-submit(stage=merge|final)` 先写成品／先放交付、绕过那两道 ⇒ 红线可被绕过。
 * 这里在写入前再判**同一份**闸（判据不另写），撞名则 409 并点名 `path`／`families`。
 *
 * @returns {null|{status: number, json: object}} 不撞名时 `null`（调用方照常往下走）
 */
function deliverableCollisionReject(project, stage) {
  const block = deliverableCollisionBlock(project, stage)
  if (!block.blocked) return null
  const detail = block.collisions
    .map((collision) => `${collisionDisplayName(collision)}（${collision.path}）`)
    .join('；')
  return reject(409, `交付物撞名：${detail}。同一个文件落进了多个产物族，先处理撞名再${stage === 'merge' ? '合并成书' : '交付'}。`)
}

// ── gate 交工的「指针 → 正文」两件事：认路径、判这一节有没有正文 ─────────────────
// 病（2026-12-08《心理抚慰》）：主笔按站卡契约把完整方案写进 `工作区/方案/关卡N-v<版次>.md`，
// `detail` 只交一句「见文件：…」；旧正则只认 `proposal-*.md`，于是指针原样进账本，
// 随后 `writeProposalDoc()` 又把那份文件重写成「标题＋摘要＋指针」的桩。
// ⚠️ 形状单点化：文件名那一层在 `domain-rules.js` 的
// `PROPOSAL_FILE_REF_RE`／`proposalPointerRef()`，句式那一层在 `decision-record.js` 的
// `PROPOSAL_POINTER_RE`／`isPointerOnlyText()`——⛔ 本文件不手写第三份 `关卡[123]`。

/** `## 完整方案` 那一节的正文；没有这一节返回 `null`（⛔ 不把「没这一节」当成空节）。 */
function fullPlanSectionOf(text) {
  const m = /^##\s*完整方案\s*$/m.exec(text)
  if (m === null) return null
  const rest = text.slice(m.index + m[0].length)
  const next = /^##\s+/m.exec(rest)
  return (next === null ? rest : rest.slice(0, next.index)).trim()
}

/**
 * gate 交工的指针内联 ＋「摘要冒充全文」的 400。
 *
 * 认五种写法（spec §3 修法②；形状与句式都从单点 import，⛔ 本文件不手写文件名正则）：
 * ① 带连接词的 `见文件：…`（句式表还收 `详见`／`参见`／`全文已写入`／`已写入`）；
 * ② 老 `proposal-*.md`；③ `关卡N-vM.md`（`M` ＝ 该关盘上**最新**版次，⛔ 只作兼容兜底）；
 * ④ 裸 `-v<n>.md`（按当前待办关卡补全）；⑤ 无连接词、整段只剩路径与提示语（`isPointerOnlyText`）。
 *
 * 为什么判在**交工那一刻**：三段非空曾放行过一份 `detail` 只有指针的方案——文件随后被机器
 * 覆盖，用户看到的一页摘要就是全部。指针指向的文件没正文时必须在写账本／落盘之前拦住。
 *
 * @param {string} project 书 id
 * @param {string} rawDetail AI 交上来的 detail 原文
 * @param {string} summary AI 交上来的 summary（内联后拼在文末，保住人话摘要）
 * @param {string|number} gate 当前待办关卡（裸 `-v<n>.md` 补全用）
 * @returns {{ok: true, detail: string}|{ok: false, reason: string}}
 */
function inlineProposalPointer(project, rawDetail, summary, gate) {
  const pointer = PROPOSAL_POINTER_RE.exec(rawDetail)
  const bare = pointer === null && isPointerOnlyText(rawDetail) ? PROPOSAL_FILE_REF_RE.exec(rawDetail) : null
  const hit = pointer ?? bare
  if (hit === null) return { ok: true, detail: rawDetail }
  const ref = proposalPointerRef(hit[1] ?? hit[0], gate)
  // `vM` 只作**兼容兜底**：按该关盘上最新版次换算。判据与 `proposalFilesOnDisk()` 同一份
  // （现读方案目录、按数字升序取最后）——⛔ 这里不写第二份扫盘。
  let rel = ref.rel
  if (ref.latest) {
    const versions = proposalFilesOnDisk(project, ref.gate)
    if (versions.length === 0) {
      const shouldWrite = `${PROPOSAL_DIR_REL}/${gateProposalFileName(ref.gate, countProposals(project, ref.gate) + 1)}`
      return {
        ok: false,
        reason: `方案文件里没有正文，只有摘要/指针——你交的 detail 指向 \`${ref.rel}\`，但它指不到文件：`
          + `这一关盘上还没有任何版次（\`M\` 要换算成该关最新版次，这一版要写 \`${shouldWrite}\`）；`
          + '先写完整方案正文，或把正文直接放进 detail，再交。',
      }
    }
    rel = versions[versions.length - 1]
  }
  const full = workFile(project, rel.slice(WORK_DIR_NAME.length + 1))
  const fileText = existsSync(full) ? readFileSync(full, 'utf8').trim() : ''
  if (fileText === '') {
    return {
      ok: false,
      reason: '方案文件里没有正文，只有摘要/指针——你交的 detail 指向的方案文件不存在或为空；先写完整方案正文，或把正文直接放进 detail，再交。',
    }
  }
  const section = fullPlanSectionOf(fileText)
  if (section !== null && (section === '' || isPointerOnlyText(section))) {
    return {
      ok: false,
      reason: '方案文件里没有正文，只有摘要/指针——那份方案的 `## 完整方案` 一节是空的或只是一句指针；先补完整方案正文，再交。',
    }
  }
  return { ok: true, detail: `${fileText}\n\n---\n（原摘要：${summary}）` }
}

/**
 * 读一份交付物 JSON 的旧件（供「写前读旧件」用）：缺件／读不出／不是严格 JSON 都回 `null`。
 *
 * 为什么收成一个命名出口、不在调用点内联：本文件有一条源码判据
 * 要求零内联「读文件 ＋ JSON.parse」。这里读的是章节安排（`工作区/outline.json`／老契约
 * `工作区/outline.md`），**不是**合并件，⛔ 不要并进 `readMergedMap`；解析出来是不是「JSON 对象」
 * 由调用点用 `isPlainObject` 判（与别处同一份对象判据）。
 */
function readOutlineJsonIfReadable(path) {
  try {
    const text = readFileSync(path, 'utf8')
    return JSON.parse(text)
  } catch {
    return null
  }
}

/** 动作族 · 章节执行与审阅：'audit-submit' / 'review' / 'stage-submit' / 'stage-brief' / 'progress'。 */
/**
 * 跟踪一次派给子会话的活：到 `TEXTBOOK_DEADLINE_AT` 时 `dispose()`（有 handle）或
 * `interrupt(childId, {kind:'ancestor', agent:parent})`（无 handle），并落一条带
 * `cappedBy:deadline` 的 `textbook/hint` 证据。未设 deadline 时什么都不做（行为不变）。
 */
function trackSubagentDeadline(ctx, project, { started = null, childId = null, parent = null, label = null } = {}) {
  return defaultSubagentDeadlineTracker.track({
    ctx,
    started,
    childId,
    parent,
    label,
    onCapped: (record) => {
      try {
        appendEvent(project, 'textbook/hint', {
          text: `⏳ 到点取消子助手「${record.label ?? 'unknown'}」：预算截止（cappedBy:deadline，${record.stoppedVia}）。`,
          subagentDeadline: record,
        })
      } catch { /* 落账失败不影响取消 */ }
    },
  })
}

export const actChapters = familyOf('chapters', async ({ ctx: ctx, action: action, sessionId: sessionId, project: project, body: body, machine: machine }) => {
  /** 拒收入账（(d)，铺满交工类）：**交工被机器拒收**时一律落一条账本事件（含 stage 与原因）——
   *  账本与工作台读得到「交工被拒：<原因>」，不再只活在对话轨迹里。
   * 当时的范围：这一族（A 类 · 业务事实）＝ `stage-submit` 各阶段分支里判「这一阶段该交出来的东西」
   * 的那 20 处 + 那一轮落下的 gold 5 处，一律走这个助手（`stage` 实参取 canonical 阶段词）。
   *  参数校验那一族（B 类 · 调用方自己把请求写错：章节号/意见正文/`body.chapter` 范围/未知阶段）照旧裸
   * `reject(400, …)`（**不落这条账**）——把它们记成「交工被拒」会让工作台事件行说假话。
   *
   * ⚠️ 那一轮第 2 步：**25 个调用点全部带 `return`**。这在 helper 内部直接写响应时不是必需的
   * （隐式契约：helper 自己回），改成返回回包后每个调用点都必须显式 return，否则拒收路径不回包。
   * 改这个 helper 之前先数调用点。 */
  const rejectSubmit = (stage, reason) => {
    appendEvent(project, 'textbook/submit-rejected', { stage, reason })
    return reject(400, reason)
  }
  switch (action) {
    case 'review': {
      // 用户抽查提意见（铺章阶段）：记录 → 主 AI 处理。
      assertSessionOwned(project, sessionId)
      const rvMeta = readMeta(project)
      if (rvMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      const n = Number(body.chapter)
      const chapters = rvMeta.outline?.chapters ?? []
      const comment = typeof body.comment === 'string' ? body.comment.trim() : ''
      if (!Number.isSafeInteger(n) || n < 1 || n > chapters.length) {
        return reject(400, '章节号不合法')
      }
      if (comment === '') {
        return reject(400, '请写下你的意见')
      }
      if (rvMeta.phase !== 5) {
        return reject(409, '现在不在写完整本的阶段，没法直接在章节卡写意见；可以在对话里告诉 AI，它会帮你安排')
      }
      // 入账必须自带身份与「待处置」——没有 id 就没有可点名/可撤销的对象，
      // 没有 status='pending' 就没有「未处置」这个机器判据认得的态（id 造型照 gold.js 的既有做法）。
      const opinionId = `pr-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
      // 意见入账 + 置态一次收进改法（当场新读）：原先拿请求开头那份状态整份写回，会把中途
      // 「记一笔」刚推进的账高带回旧值（形状）。`inChaptersReview` / `pendingAfter` 取改法里的值。
      let inChaptersReview = false
      let pendingAfter = null
      updateMeta(project, (state) => {
        const reviews = Array.isArray(state.pendingReviews) ? state.pendingReviews : []
        reviews.push({
          id: opinionId,
          chapter: n, comment, at: Date.now(), status: 'pending',
        })
        state.pendingReviews = reviews
        // 过目态下提意见：转回 running 并交办修订（改完回来继续过目）。
        inChaptersReview = state.status === 'awaiting-chapters-review'
        state.status = 'running'
        if (inChaptersReview) {
          state.pendingStage = null
          state.chaptersReviewed = false
        }
        pendingAfter = state.pendingStage
      })
      const title = chapters[n - 1]?.title ?? `第${n}章`
      // 事件带 `reviewId`（与 meta.pendingReviews 的 id 同源）：深改截断账本时要按它把被删事件对应的
      // 意见一并去掉（engine 的 syncPendingReviewsAfterTruncate），没有这个字段就只能靠
      // 「同章 + 原文」猜，同一章提两次一样的意见就会误留孤儿。
      appendEvent(project, 'textbook/review', { reviewId: opinionId, chapter: n, title, comment })
      // review 写点落账之后接 PEP：生成 durable signal（幂等键 `mr-review:<reviewId>`）。
      // 通道是内务，坏了不许把提意见本身打回去。
      try {
        recordReviewSignal(project, { reviewId: opinionId, chapter: n, text: comment })
      } catch { /* 通道内务不影响原有提意见路径 */ }
      // PEP 成功后推进投递（状态机内务，失败不把提意见本身打回去）。
      try {
        await advanceMidrun(ctx, project)
      } catch { /* 通道内务不影响原有提意见路径 */ }
      // AFK 那一轮 · spec 决定 6：**用户一开口就自动暂停**（ADR-0049 决策 10）。
      // ⚠️ 落在这里（记账之后、交办之前）：先停自动跑，再把这条意见交办给 AI，
      // 否则自动跑可能已经越过下一站。关着 AFK 的书是纯 no-op。
      // 停手交接（数在跑／kill 编排脚本／叫醒主笔）要宿主能力与本书会话 ⇒ 由调用点递进去。
      await pauseAfkOnUserVoice(project, { source: 'review', ctx, sessionId })
      if (inChaptersReview) {
        // 过目态提意见＝把书从「等你过目」翻回「我正在做」并交办修订。**这一处原先漏了演示书那一半**：
        // `handoff` 对 demo 书恒返回「没叫醒」（`wakeMainAI` 对 `meta.demo === true` 早退），
        // 而 demo **没有主 AI 可唤醒** ⇒ 书停在 `running` ＋ `pendingStage='chapters'`，谁都不推，
        // 直到用户自己猜到再点一次「继续／重试」（那条路走 `convert.js` 的 `handoffAndDrive`，
        // 所以能恢复，但那不是用户猜得到的一步）。改走引擎那一处：
        // 真书照旧「只唤醒、不额外 kick」（判据是 `woke === false && meta.demo === true`），
        // demo 书补一趟 kick，由演示占位通道自己把下一步做出来。
        handoffAndDrive(ctx, project, 'chapters')
      } else {
        const pending = pendingAfter
        if (pending === null || pending === undefined || pending === 'chapters') {
          // 机器空闲或正在铺章：唤醒/让主 AI 接着处理意见（交工前必查意见）。
          // ⚠️ 只有**机器空闲**（`pending` 为空）这一支才交办——`pending === 'chapters'` 说明铺章
          // 已经交办过（主 AI 接工时会查意见），再交一次就是重复唤醒。
          // 这一支与上面同族：交办之后同样得有人推，所以同样走 `handoffAndDrive`。
          // 可达性（实施时逐条读过，票面 Answer 记了依据）：`convert.js` 的「重新推状态机」
          // 那一支会留下 `status='running'` ＋ `pendingStage=null`；此刻用户在章节卡写意见就走这里
          // （章卡那颗「✍️ 写意见」只按「这一章有产物 ＋ 书有骨架」渲染，不按 `status`）。
          if (pending === null || pending === undefined) handoffAndDrive(ctx, project, 'chapters')
        }
      }
      // 若正在合并/终检：不打断；主 AI 交工前会查 workbench_status 里的抽查意见并先处理。
      return accept({ project, chapter: n, queued: true })
    }
    case 'review-revoke': {
      // 当时第 4 条＋当时的前置：用户翻案——把一条已被处置的抽查意见退回「未处置」。
      // 写回 'pending'（**不是** 'revoked'）：pending 是机器按章交工唯一拦的那个态，
      // 退回 pending 才谈得上「书被重新拦回」；写 revoked 等于把这条意见永久作废，翻案就成了空话。
      assertSessionOwned(project, sessionId)
      const rkMeta = readMeta(project)
      if (rkMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      const review = (Array.isArray(rkMeta.pendingReviews) ? rkMeta.pendingReviews : [])
        .find((r) => r.id === body.reviewId)
      if (review === undefined) {
        return reject(404, '没有这条抽查意见')
      }
      // 翻案只改这一条意见，走单一入口在**当场新读**的状态上改。原先这里还自己写了一次
      // `updatedAt`——「最后动静时刻」只归「记一笔」所有（ADR-0016 决策 1）；本动作不手写
      // `updatedAt`，它随下面那一笔账前进（这一跳会落一条 hint）。
      let revoked = null
      updateMeta(project, (state) => {
        revoked = (Array.isArray(state.pendingReviews) ? state.pendingReviews : [])
          .find((r) => r.id === review.id)
        if (revoked === undefined) return
        revoked.status = 'pending'
        delete revoked.how // 翻案即撤销「怎么处置的」这句交代，重新处置时再写一条新的
      })
      if (revoked === undefined || revoked === null) {
        return reject(404, '没有这条抽查意见')
      }
      // 翻回「未处置」之后给主会话一条机器指针（「交章前先处理」）——
      // 主 AI 那边原先一笔都没有，它不会知道刚处理过的那一条又回来了。落**既有**类型
      // `textbook/hint`（`machine: 'key-notice'`），⛔ 不新增事件类型。
      appendEvent(project, 'textbook/hint', {
        text: keyNoticeText('review-revoke'),
        machine: KEY_NOTICE_MARKER,
      })
      return accept({ project, reviewId: revoked.id, chapter: revoked.chapter, review: revoked })
    }
    case 'graph-opinion': {
      // 2026-10 知识图那一轮 · **第三条「意见」通路**（spec §6 末段那条落地代价）：
      // 知识点图上那两颗键——「🗑 这部分不造进书里」＝`不讲`、「↩ 放回来（要讲）」＝`要讲`。
      //
      // ## 为什么是**第三条**、以及它认哪一档
      //
      // 既有两条「意见」通路**各自绑死阶段**：`gold-opinion` 的整章支只认
      // `status === 'awaiting-gold' || pendingStage === 'gold'`（`gold.js`），段落支与 `review`
      // 只认 `phase === 5`。而这张图住在**阶段二探查确认卡**上，那一档是
      // `status === 'awaiting-explore'`（`src/ui/view-rules.js` 的 `focusCardKey`）⇒ 那两条
      // 一条都够不着这一屏，这里只能**新开一条**。
      // ⚠️ 三条**互不认领**：各认各的那一档，谁都不认领别人的（两个方向的反例都在
      // `test-collab-backend.mjs`：本条在 `awaiting-gold` 上 409，那两条在 `awaiting-explore` 上 409）。
      //
      // ## 这一跳**落盘**（接上了那半；那一轮当年只做到「界面上成立」）
      //
      // 当时的落点是「不做人的裁决产物」——那一半归本票。现在这一跳把裁决记进
      // `工作区/knowledge-map-exclusions.json`（形状 `{items:[{key,title,reason,by,at}]}`）：
      //   · `不讲`（🗑）⇒ 记一条（`reason` ＝ `不需要`：本书不覆盖这个主题，归本 effort）；
      // 此后可带**理由档**（`body.reason`）：框里那颗键走
      //     `不需要`、图上那把**划子**走 `已经会`（读者已经会了 ⇒ 下沿那一半）——**同一份记录**、
      // 两个理由、两处入口（规划见 2026-10 确认点重构那一轮 §4 的 C5 逐字）。
      //   · `要讲`（↩ 放回来）⇒ 把这一条去掉（那份件照旧在盘上，全部放回来时是 `items: []`）。
      // ⚠️ **主事实仍住那份件**：它不是「交工被拒」那类业务事实，与那一轮的口径一致——这份件
      // 自己带 `by`／`at`，追溯读它。注入面另落一条 hint（见下面
      // `accept` 之前那一行）：不新增事件类型，也不改这份件的形状。
      // ⚠️ **坏形状不覆盖**：那份件是人写的，读出来坏了就**停手并说清**（⛔ 不静默重写掉人的东西）。
      //    形状坏了的硬闸在 `outline` 交工那一跳（那份集合真正被消费的那一刻）。
      assertSessionOwned(project, sessionId)
      const goMeta = readMeta(project)
      if (goMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      // ── 文海拾贝选材轴（ADR-0070）：同一个图上动作的两个附加载荷 ──────────────────────
      // ① `{ selection: 'full' | 'excerpt' }`：站 2 确认前选定材模式（选回整本＝丢弃选材件）；
      //    选 `excerpt` 默认派一路 `excerpt-pick`（`pick: false` 只落模式、不派单）。
      // ② `{ selectionResult: object | string }`：主笔/机器拿到判簇子助手交回的严格 JSON 后，
      //    由这个写点校验并原子落 `工作区/选材.json`（子助手不写书夹）。
      // ⚠️ 站 2 确认之后（`exploreConfirmed === true`）两者都拒改：锁定在站 2 确认（ADR-0070 决策 3）。
      if (body.selection !== undefined || body.selectionResult !== undefined) {
        const onStationTwo = goMeta.status === 'awaiting-explore' && goMeta.exploreConfirmed !== true
        if (!onStationTwo) {
          return reject(409, goMeta.exploreConfirmed === true
            ? '站 2 已确认：选材模式与选材记录已随站 2 锁定，要改请回站 2 重来（⛔ 这里不再改）'
            : '选材模式与选材判簇结果只收在站 2 的知识点图那一屏（还没确认之前）')
        }
        if (body.selection !== undefined) {
          const valueProblem = selectionValueProblem(body.selection)
          if (valueProblem !== null) return reject(400, valueProblem)
          if (body.selection === 'full') {
            updateMeta(project, (state) => { state.selection = 'full' })
            discardSelectionRecord(project)
            return accept({ project, selection: 'full', recordDiscarded: true })
          }
          updateMeta(project, (state) => { state.selection = 'excerpt' })
          if (body.pick === false) return accept({ project, selection: 'excerpt', pickDispatched: false })
          // 重判即作废旧选材件：新结果回来前站 2 确认不许锁住旧簇（确认前可来回切换并重判）。
          discardSelectionRecord(project)
          const dispatched = await actChapters({
            ctx,
            action: 'agent-assign',
            sessionId,
            project,
            body: { dispatchKind: EXCERPT_PICK_KIND },
            humanEvent: null,
          })
          if (dispatched?.json?.ok !== true) {
            return reject(dispatched?.status ?? 500, String(dispatched?.json?.error ?? '选材判簇派单没发出去'))
          }
          return accept({
            project,
            selection: 'excerpt',
            pickDispatched: true,
            kind: EXCERPT_PICK_KIND,
            agentId: dispatched.json?.agentId ?? null,
          })
        }
        // selectionResult：严格 JSON 交回 ⇒ 机器校验形状／成员／最高分／≤20 ⇒ 原子落盘。
        let record = body.selectionResult
        if (typeof record === 'string') {
          try { record = JSON.parse(record) } catch {
            return reject(400, '选材判簇结果不是严格 JSON（收到一段解析不了的文本）——只收 JSON 对象，⛔ 不收散文')
          }
        }
        if (selectionOf(goMeta) !== 'excerpt') {
          return reject(400, `这本书的选材模式不是文海拾贝（meta.selection=${JSON.stringify(goMeta.selection)}），不收选材判簇结果`)
        }
        const map = readMergedMap(project).map
        const points = map !== null && Array.isArray(map.knowledgePoints) ? map.knowledgePoints : null
        if (points === null) {
          return reject(409, '读不出 工作区/knowledge-map.json 的 knowledgePoints——选材判簇要对着当前知识点图验成员，先补探查交工再交回结果')
        }
        const pickProblems = selectionRecordProblems(record, { knowledgePoints: points })
        if (pickProblems.length > 0) {
          if (afkOn(goMeta) && goMeta.demo !== true) {
            stopAfk(project, {
              station: 2,
              reason: `选材判簇结果不成立：${pickProblems.slice(0, 3).join('；')}`,
              shape: AFK_STOP_SHAPE.AWAIT,
            })
          }
          return reject(400, `选材判簇结果不成立（${pickProblems.length} 处）：${pickProblems.join('；')}。⛔ 不静默回落整本；改好 JSON 再交回来`)
        }
        writeSelectionRecord(project, record)
        return accept({
          project,
          selection: 'excerpt',
          selectedCluster: record.selectedCluster,
          clusters: record.clusters.length,
          record: SELECTION_RECORD_REL,
        })
      }
      // ① 阶段守卫（此后**两条入口**；2026-10 读者边界那一轮）：
      //    · **站 2 那张卡**：`awaiting-explore` 且**还没拍过板**（`exploreConfirmed !== true`）——
      //      既有那条，一个字不放宽；
      // **老书维护通路**（spec §4.6）：`exploreConfirmed === true`
      //      的书在阶段 2 那一屏**补一份读者边界**——那是**产品决定**（过了站 2 的书还够得着这张图），
      // 不是本票顺手放宽的：界在那本书**已经交出过材料报告**，而重做探查会把
      //      `exploreConfirmed` 清掉（`deep-modify.js`）⇒「正在重做探查」那一档也进不来。
      // ⚠️ 放宽**只到这两条**：没过站 2 的书照旧 409（下面那句拒绝文案逐字不变）。
      // ⚠️ **2026-10-17 读者边界构建那一轮加注**：这条通路自本票起还有**第三种**走法——
      //    AI 读回卷件**代笔**（`reason` ＝ `已经会`，ADR-0040 决策 2）。它**落在**
      //    `goOldBookMaintenance` 那一支上（回卷件是在站 2 拍板**之后**、站 3 那一趟才被读的），
      //    **不是**新开一条入口：写侧形状、`by`、理由闭集一个字没动。⇒ 那句「只到这两条」按
      //    「**阶段守卫只认这两格**」读，⛔ 别读成「只有两条写路」。
      const goOnExploreCard = goMeta.status === 'awaiting-explore' && goMeta.exploreConfirmed !== true
      const goOldBookMaintenance = goMeta.exploreConfirmed === true
      if (!goOnExploreCard && !goOldBookMaintenance) {
        return reject(409, '现在不在「AI 挑出来的重点」这一步的确认卡上，图上划不了（等那张卡出来再划）')
      }
      // ② 请求形状（B 类：调用方把请求写错 ⇒ 裸 400，**不落**「交工被拒」那条账）。
      const goVerdict = GRAPH_OPINION_VERDICTS.includes(body.verdict) ? body.verdict : null
      const goKey = typeof body.key === 'string' ? body.key.trim() : ''
      if (goVerdict === null || goKey === '') {
        return reject(400, `图上意见需要「哪一张卡」与「${GRAPH_OPINION_VERDICTS.join('／')}」两样`)
      }
      // ②b **理由档**：可选的第三个字段，缺省＝框里那颗键
      //     那一档（`不需要`）。图上那把划子递的是**另一档**（`已经会`）——两档今天都已登记且有
      //     校验（`domain-rules.EXCLUSION_REASONS`），今天补上的只是**第二个入口**。
      //     ⚠️ 出域值当场 400：⛔ 不静默落成缺省那一档（那会把人的另一个意思记成「不需要」）。
      // ⚠️ 缺省这一档**留着**是给老调用方的：`{key, verdict}` 这条载荷一个字不改（契约）。
      const goReason = body.reason === undefined || body.reason === null ? EXCLUSION_REASON_NOT_NEEDED : body.reason
      if (!EXCLUSION_REASONS.includes(goReason)) {
        return reject(400, `图上意见的 reason 是 ${JSON.stringify(body.reason)}，不在「${EXCLUSION_REASONS.join('／')}」里（不写就按「${EXCLUSION_REASON_NOT_NEEDED}」记）`)
      }
      // ③ 这张卡必须真在这次合并件的图上：与 §9 那道覆盖闸门问**同一个读侧出口** `readMergedMap`
      //    ——口径只有一条（严格 JSON 对象才算「有」；缺件／坏 JSON／数组／数字一律 `map === null`），
      //    解析归它，本文件不再自己 `JSON.parse`。判「图在不在」仍走形状闸自己的读数 `graphPresent`
      //    ——⛔ 不在这里另写一套「两个键都在」（那就是第二份口径）。
      //    ⚠️ 这一格是**读屏障**不是裁决：它只知道「这张卡在图上」，不知道「此刻是否轮到它」
      //    （前沿是界面那套模型的事；机器不替人判，也不替界面重算一遍）。
      const goMerged = readMergedMap(project).map
      if (goMerged === null || knowledgeMapGateProblems({ merged: goMerged }).readings.graphPresent !== true) {
        return reject(409, '这本书的合并件里还没有知识点图（老书那一档），图上没得划')
      }
      const goCards = Array.isArray(goMerged.cards) ? goMerged.cards : []
      const goCard = goCards.find((card) => card !== null && typeof card === 'object' && card.key === goKey)
      if (goCard === undefined) {
        return reject(400, `这份知识点图上没有「${goKey}」这张卡`)
      }
      // ④ 落盘那一半（唯一写侧入口在 `workflow/knowledge-map-exclusions.js`）。
      const goExisting = readExclusions(project)
      if (goExisting.present && goExisting.problems.length > 0) {
        return reject(409, `这本书上那份人写的裁决记录（\`${KNOWLEDGE_MAP_EXCLUSIONS_REL}\`）读不出：${goExisting.problems[0]}。它在盘上，修好它再划（⛔ 机器不覆盖人写的东西）`)
      }
      const goTitle = typeof goCard.name === 'string' ? goCard.name : ''
      const goNow = Date.now()
      const goNext = goVerdict === '不讲'
        ? addExclusion(goExisting.items, {
          key: goKey,
          // ⚠️ 记**当时**那个 title：重拼之后卡片改名了，这一条就该判陈旧（spec §9 逐字）。
          title: goTitle,
          reason: goReason,
          by: EXCLUSION_BY_USER,
          at: goNow,
        })
        : removeExclusion(goExisting.items, goKey)
      writeExclusions(project, goNext)
      // ⑤ 老书维护通路的**独立一笔账**（
      //    ⛔ 与补图那笔 `meta.knowledgeGraphBackfill` 不共用键、不共用记号）。
      //    只在**老书那条入口**落：站 2 那张卡上划的那批不算「补的」（那本书的边界是当场定的）。
      //    · 划一条 ⇒ 这笔账在场且清掉撤回（再补一次＝重新生效）；
      //    · **全部放回**（这份件回到空 `items`）⇒ 落 `withdrawnAt`（撤回**真能触发**的落点）。
      //    ⚠️ 这里**不 appendEvent**（与 §④ 那份件同一口径）：这不是「交工被拒」那类业务事实；
      //    这一笔只记「这份**人的**声明是补的、从什么时候起生效」，追溯读 meta 与那份件自带的
      //    `by`／`at`（补图那一笔入账，是因为它改了机器产物，两者不同轴）。
      // ⚠️ **2026-10-17 读者边界构建那一轮加注**：AI 读回卷件代笔那一批**也走这一支**
      //    （见上面 ① 的加注）⇒ 对「刚过站 2、问卷回卷来的那几条」而言，这笔账记的是
      // 「**在站 2 成文之后**补进来的那一批」，与那一轮那句「只对还没写的章生效／已写已交付的章
      //    一个字没动」同义、**不是**假话（代笔发生在站 3 那一趟，早于任何章）。
      // ⛔ 今天**不**给这条入口加第二个判别字段（载荷与站 2 那张卡同形是那一轮的裁决）；
      //    真要把「老书补的」与「回卷代笔的」分开记，那是一次新决定，归决定面。
      if (goOldBookMaintenance) {
        updateMeta(project, (state) => {
          applyReaderBoundaryBackfillAccount(state, {
            now: goNow,
            added: goVerdict === '不讲',
            recordEmpty: goNext.length === 0,
          })
        })
      }
      // 剔除项改了之后给主会话一条机器指针（「取图按这份」）——
      // `workbench_status` 的返回里没有剔除项，下游取图读的就是那份件。落**既有**类型
      // `textbook/hint`（`machine: 'key-notice'`），⛔ 不新增事件类型；主事实仍住那份件。
      appendEvent(project, 'textbook/hint', {
        text: keyNoticeText('graph-opinion'),
        machine: KEY_NOTICE_MARKER,
      })
      return accept({ project, key: goKey, verdict: goVerdict, reason: goReason, persisted: true, excluded: goNext.length })
    }
    case 'chapter-assemble': {
      // 走查 A10「同一文件多写者」的裁决：**机器拼章正文**。
      //
      // 协议（交办说明与派发模板都照这一段说）：写作小助手**只落分片** `工作区/分片/chapter-NN-MM.md`
      // （一路一个号，谁也不碰别人的分片）；分片落齐之后主笔叫**这一步**，机器按分片号升序拼出
      // `工作区/chapter-NN.md`；审计小助手读的就是机器拼出来的那一份。
      //
      // ⚠️ 为什么必须由主笔显式叫一次（而不是只在交工那一刻拼）：审计小助手在**交工之前**就要读正文，
      // 而那一轮的新鲜度闸门比的是正文与检查记录的 mtime——晚拼一步，检查记录就当场变成「审的是旧稿」。
      // 所以「拼」与「验收」是两步：这一步只管把正文做出来（盘上那份若不是拼装件就覆盖它，
      // 因为它的职责不是验收），验收在 `stage-submit`。
      assertSessionOwned(project, sessionId)
      const caMeta = readMeta(project)
      if (caMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      const caChapters = Array.isArray(caMeta.outline?.chapters) ? caMeta.outline.chapters : []
      if (caMeta.pause !== null && caMeta.pause !== undefined) {
        return reject(409, '已在暂停，请先点继续（▶）再拼章正文')
      }
      const caInRange = (value) => Number.isSafeInteger(value) && value >= 1 && value <= caChapters.length
      // ── 批量重拼 ─────────────────────────────────────────
      // 病：真机上 48 次调用只为 11 章——改一处必须重拼才生效，改动又分好几波，主笔只能一章一章点。
      // 口径：不带章号（或给章号数组）⇒ 一次把**点名范围内「分片比正文新」的章**拼完，落**一条**汇总
      // 事件（`data.chapters` 逐章结果）。⛔ 不改成覆盖语义：批量只认「过期」那一档，外来写入更新
      // 的章照旧留着（交工验货拦）。单章（带章号）不走这里，覆盖语义与落账形状原样不动。
      if (body.chapter === undefined || body.chapter === null || Array.isArray(body.chapter)) {
        const listed = Array.isArray(body.chapter) ? body.chapter.map((value) => Number(value)) : null
        if (listed !== null && (listed.length === 0 || !listed.every(caInRange))) {
          return reject(400, 'chapter 数组不合法（每个元素都得是 1 起、不超出大纲章数的整数）')
        }
        const batch = assembleStaleChaptersAndRecord(project, listed)
        return accept({
          project,
          chapters: batch.chapters,
          wrote: batch.wrote,
          bookWrote: batch.book?.wrote === true,
        })
      }
      const caN = Number(body.chapter)
      if (!caInRange(caN)) {
        return reject(400, 'chapter 参数不合法（需要第几章的编号）')
      }
      const ca = assembleChapterAndRecord(project, caN)
      if (ca.status !== 'ok') {
        return rejectSubmit('chapters', chapterAssemblyReject(ca, caN))
      }
      // ── 2026-12 站路由那一轮（commit f5ae5034）：拼装 ＋ 成品重拼 ＋ 落账**收进一个共用实现**（`chapter-auto-assemble.js`）
      // 自动对账（小助手结算／主笔下一次动作）写的是**同一条**账，两处不会各写一套说法。
      // 落账口径（逐字保留在本支的沿革里）：只有真写了才落账；复用 `textbook/hint` ＋
      // `machine:'chapter-assemble'`（不新立事件类型，`engine.js` 的 `announceText` 让这一条不播报）；
      // 结构化事实进 `data`（`{chapter, path, shards, wrote, overwroteExternalWrite, book}`）。
      // ⚠️ 显式这一步仍是**覆盖语义**（`assembleChapter`）：盘上那份若不是拼装件就覆盖它并如实回报
      // `overwroteExternalWrite`——自动对账那条路才走「只补缺／只重拼过期」，⛔ 两条路不许混。
      const bookSync = ca.book
      return accept({ project, chapter: caN, path: ca.rel, shards: ca.shards, wrote: ca.wrote, overwroteExternalWrite: ca.overwroteExternalWrite, bookWrote: bookSync?.wrote === true })
    }
    case 'audit-submit': {
      // 写入侧校验：主笔 AI 拿到范例章审计结论后**先交这里**，机器当场用与交工路径
      // **同一份**判据验形状（5 个必读文件各一行 `{file, quote}`、`quote` 逐字、`passed` 判定），
      // 不合格立刻把可行动报错给回去（并入账）——不拖到「这一关交工」那一刻。
      assertSessionOwned(project, sessionId)
      const asMeta = readMeta(project)
      if (asMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      const asN = goldN(asMeta)
      const asName = goldAuditName(asN)
      const inline = typeof body.auditJson === 'string' && body.auditJson.trim() !== ''
      const asPath = workFile(project, asName)
      const asRaw = inline
        ? body.auditJson
        : (existsSync(asPath) ? readFileSync(asPath, 'utf8') : '')
      if (asRaw.trim() === '') {
        return rejectSubmit('gold', `没拿到范例章审计结论：工作区/${asName} 不在或为空，也没带 auditJson 正文——先让审计 AI 把结论落盘（或把 JSON 正文带来）再提交`)
      }
      const asVerdict = checkGoldAudit(project, asN, asRaw)
      if (asVerdict.error !== null) {
        return rejectSubmit('gold', asVerdict.error)
      }
      // 带了正文就由机器落盘：验过的就是落盘的那一份（写入侧的唯一写入者），中间不再经手。
      if (inline) writeWork(project, asName, asRaw)
      // 回执点名章节安排用的是哪一代落点（新书盘上两份都在时，审计员写哪一份就报哪一份）。
      return accept({ project, chapter: asN, rows: asVerdict.rows, passed: asVerdict.passed, readings: asVerdict.readings, outlineFile: asVerdict.outlineFile ?? null })
    }
    case 'stage-submit': {
      // 主 AI 交工：逐阶段验货，验过才放行（AI 说做了不算，机器验过才算）。
      assertSessionOwned(project, sessionId)
      const subMeta = readMeta(project)
      if (subMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      if (subMeta.pause !== null && subMeta.pause !== undefined) {
        return reject(409, '已在暂停，请先点继续（▶）再交工')
      }
      const stage = String(body.stage ?? '')
      if (subMeta.status === 'awaiting-final-decision' && stage === 'final') {
        const why = checkingStopTextOf(subMeta, CHECKING_DECISION_TITLE)
        return reject(409, why)
      }
      if (subMeta.pendingStage !== stage) {
        return reject(409, `机器现在等的是「${stageLabel(subMeta.pendingStage, subMeta.pendingGate ?? null) ?? '无'}」，不是「${stage}」`)
      }
      // `uses` 是可选的**交工依据**（一包一行）。参数形状错走裸 400
      // （⛔ 不落 `textbook/submit-rejected`：那是「交工被拒」，不是「请求写坏了」）。
      const usesShapeProblem = submitUsesShapeProblem(body.uses)
      if (usesShapeProblem !== null) return reject(400, usesShapeProblem)
      const submittedUses = body.uses === undefined ? [] : body.uses
      switch (stage) {
        // ── 2026-10 确认点重构那一轮：**站 3 那一趟的交工**（站 2 拍板之后另跑）──────
        // 这一趟的产物是**一份带版本号的正文**：`工作区/目标-vM.md`，由机器在交工这一刻写
        // （与「合并件由机器在交工那一刻写」同一先例：AI 交的是**内容**，落盘是机器的活）。
        // ⚠️ **「3–5 条」是提示、不是硬拦**（spec §3.2 站 3）：材料本身可能只撑得起 2 条
        // ⇒ 这里**不设下限**（下限设了就是把提示写成硬闸）；上限只防「整段散文塞进一格」的形状失控，
        // 它不是内容判据（这几条到底够不够「可检验」，机器一个字都不读——那是只有承诺的那一半）。
        case 'goal': {
          // 条目**类型**要校验——`String({text:'…'})` 会把
          // `[object Object]` 写进 `目标-vN.md`（实测真机上出现过）。⛔ 不静默强转。
          const rawGoals = Array.isArray(body.goals) ? body.goals : []
          const nonStringGoal = rawGoals.findIndex((goal) => typeof goal !== 'string')
          if (nonStringGoal !== -1) {
            return rejectSubmit('goal', `goals 第 ${nonStringGoal + 1} 条不是文本（${rawGoals[nonStringGoal] === null ? 'null' : typeof rawGoals[nonStringGoal]}）：这几条目标必须是字符串数组，一条一句话。`)
          }
          const goals = rawGoals.map((goal) => goal.trim()).filter((goal) => goal !== '')
          if (goals.length === 0) {
            return rejectSubmit('goal', '没拿到 goals：这几条目标只能由你产出（字符串数组，一条一句话），交工时带 goals 参数。')
          }
          if (goals.length > GOAL_COUNT_MAX) {
            return rejectSubmit('goal',
              `goals 有 ${goals.length} 条，超了上限 ${GOAL_COUNT_MAX} 条——这几条要一条一句、具体可检验，收敛之后重交。`)
          }
          // 版本号：盘上那一族最大的一版 ＋1（第一次跑 ⇒ v1；「让 AI 重写这几条」之后那一趟 ⇒ 下一版）。
          const goalVersion = nextGoalDocVersion(project)
          writeGoalDoc(project, goalVersion, goals)
          // `meta.goalDocVersion` ＝「界面那张卡该读哪一版」的**指针**（盘上那一族仍是唯一事实）。
          updateMeta(project, (state) => { state.pendingStage = null; state.goalDocVersion = goalVersion })
          // ── 2026-10 确认点重构那一轮：站 3 驳回之后的「让 AI 重写这几条」─────────────
          // 上一次的用户意见随这一趟交办件读（与 `outlineRedoNote` 同一先例）——消费掉就删，
          // 否则下一趟（用户没写意见的那一次）还会看见上一轮那句。
          if (typeof subMeta.goalRedoNote === 'string' && subMeta.goalRedoNote.trim() !== '') {
            updateMeta(project, (state) => { delete state.goalRedoNote })
          }
          // ⚠️ 这一趟的产物名与版本号都**现算**（⛔ 不在 `artifactDataForStage` 里手写
          // `工作区/目标-v1.md`——那一份函数拿不到 projectId，写死版本号就会指着上一版）。
          appendEvent(project, 'textbook/agent-end', { label: '学完能做到什么', outcome: 'ok', path: goalDocRel(goalVersion) }, undefined, 'agent')
          appendEvent(project, 'textbook/hint', { text: STATION_GOALS_DONE_HINT })
          void kick(ctx, project)
          return accept({ project, stage: 'goal', version: goalVersion, goals: goals.length })
        }
        case 'explore': {
          // ── 盘上产物那一面**不再是本文件自己的一套检查**──────
          // 它与「置态」「放行」两处共用 `engine.exploreArtifactProblems`：判据只有一份、报错措辞
          // 也只有一份（下面这条 400 的文案逐字取自那一处，`test-explore-handoff-content.mjs` 锚着它）。
          // 本文件在这里只做**交工那一刻才有答案**的那几件：书级键（含片）、合并件的知识点、材料分量。
          const { problems: artifactProblems, shards, materialRoles } = exploreArtifactProblems(project, subMeta, { atSubmit: true })
          if (artifactProblems.length > 0) return rejectSubmit('explore', artifactProblems[0])
          // 书级键只能由主笔产出（机器不替它编）。teachingFocus 契约是 [string]，AI 偶发写对象
          // 数组——在这里归一化成纯字符串再拼（落盘 / 摘要 / 页面三处看到的都是同一份干净形状，
          // 2026-09 修复 [object Object] 的那条口径照旧）。
          // ⚠️ `teachingFocus` 的**在场检查是新事、不是「照旧」**：旧代码只验 knowledgePoints 与
          // chapterSuggestion，从未验过它（票面 Comments 2026-10-06 第 2 条点名了这处不一致）。
          // ⚠️ 此后，「主笔要交的书级聚合」是**三件**：
          // teachingFocus／chapterSuggestion（逐字搬运族）＋ readerSlices（拼接族）。片**缺席不 400**
          // （老书／没产那一档 ⇒ 退化整书一片，归消费侧现算）；只有**交了的形状**才在这里咬。
          const teachingFocus = normalizeTeachingFocus(body.teachingFocus)
          if (teachingFocus.length === 0) {
            return rejectSubmit('explore',
              '没拿到 teachingFocus：书级的教学重点/难点只能由你产出（纯字符串一条一句，如「重点：分数运算」），交工时带 teachingFocus 参数。')
          }
          const chapterSuggestion = Array.isArray(body.chapterSuggestion) ? body.chapterSuggestion : []
          if (chapterSuggestion.length === 0) {
            return rejectSubmit('explore',
              `没拿到 chapterSuggestion：书级的章节建议只能由你产出（非空数组，${CHAPTER_COUNT_POLICY_TEXT}），交工时带 chapterSuggestion 参数。`)
          }
          // 2026-10-27 维护者裁决：「章节：上限不再限制。」
          // 「章数允许只出一章」——上下限都取消，这里**不再判章数**，1 章与 12 章同样放行。
          // ⛔ 不再从 `domain-rules` 取一个区间常量：章数政策只有 `CHAPTER_COUNT_POLICY_TEXT`
          // 那一句（交办、工具说明与本处同源），⛔ 别在这里新造「建议区间」的软读数。
          // ── 2026-10 知识图那一轮：书级 `edges`（主笔若带了）**必须走到拼装器** ──────
          // 当时把 `edges` 登记进了书级**拼接族**（分片那份在前、书级那份在后）。这里只做接线：
          // 请求体里有 `edges` 就透传，没有就**不带这个键**（⛔ 不带 `undefined`——当时的
          // `bookLevelProblems` 会把拼接族的 `undefined` 当成「非数组」点名，那是把「老书没这键」
          // 误判成坏形状）。族外／非数组的书级键走 `bookLevelProblems` 同一份点名（拼装器遇到它会
          // **当场抛**，所以先在这里收成 400——「两面都走同一份点名」）。
          const bookEdges = Object.hasOwn(body, 'edges') ? body.edges : undefined
          // ── 2026-10 读者边界那一轮：第 4 个书级键「片」（`readerSlices`）──────
          // 与 `edges` 同一条接线口径：请求体里**有**这个键才透传（⛔ 不带 `undefined`——拼接族把
          // `undefined` 当「非数组」点名，那会把「老书没这键」误判成坏形状）；形状闸在下面
          // `readerSliceProblems` 那一段（拼装器不负责片级语义）。
          const bookSlices = Object.hasOwn(body, 'readerSlices') ? body.readerSlices : undefined
          const bookLevel = {
            teachingFocus,
            chapterSuggestion,
            ...(bookEdges === undefined ? {} : { edges: bookEdges }),
            ...(bookSlices === undefined ? {} : { readerSlices: bookSlices }),
          }
          // ── 2026-10 金标准前那一轮：`materials[].role` 由**材料判定产物**来 ──────────────────
          // 并进合并件的那张 `num → {role, basis?}` 表就取自上面那一份判据**同一趟读进来的那份文件**
          // （`exploreArtifactProblems` 的回包）——⛔ 不在这里再读一次盘（两次读之间那份文件
          // 允许被改写，两处读数就可能分叉；判据读到哪一份，并进合并件的就是哪一份）。
          // ⛔ `role`／`basis` **不进** `BOOK_LEVEL_KEYS`：它们是并进 `materials[]` 条目的字段，
          // 走 `expectedKnowledgeMap` 的**第三个输入**（`materialRoles`），不是第三个书级键。
          const levelProblems = bookLevelProblems(bookLevel)
          if (levelProblems.length > 0) return rejectSubmit('explore', levelProblems[0])
          let merged = expectedKnowledgeMap(shards, bookLevel, materialRoles)
          // ── 2026-10 知识图那一轮：**对齐结论**落成「一条卡 ＋ N 个位置索引」 ──────────
          // 对齐小助手（探索段内再派的一路）交回来的两样东西分两条路进合并件：
          // **跨材料的边**走上面的 `body.edges`（拼接族，接在各分片边之后）；
          // · **合并结论**走这里的 `body.alignment`（spec §3：书级那一份走**主笔交工参数**，⛔ 不另落一份）。
          // 口径与落地**只住 `src/workflow/knowledge-map-merge.js`**，本文件只做接线：结论站不住就当场
          // 400（**一个字节都不写**——与 teachingFocus 缺那一支同形）；站得住就把 `locations`／`mergedFrom`
          // 与改指过的边并进 `merged`。⇒ 随后的形状闸（⑥⑦ 条）与 `difficulty` 归一化看到的都是**合并之后**
          // 那一份（spec §5 第 1 条那句「合并之后现算查环」就是靠这个顺序成立的）。
          const mergeResult = applyKnowledgeMapMerge(merged, Object.hasOwn(body, 'alignment') ? body.alignment : undefined)
          if (mergeResult.problems.length > 0) return rejectSubmit('explore', mergeResult.problems[0].message)
          merged = mergeResult.merged
          const mergeReadings = mergeResult.readings
          // 合并件缺 knowledgePoints：今天只可能来自**分片**（合并件已不是主笔交的输入）——
          // 有片就必须有知识点，缺了要点名是哪几片。零片（**零源旧书**没有材料；演示书也走这一路，
          // 但它有 1 份转换完成的源、只是没有分片——当时③ 订正过的旧措辞）时不要求：
          // 那时没有分片可拼，凭空要求一份知识点等于要一份不存在的东西（与「不能凭空要片」同一口径）。
          if (shards.length > 0 && merged.knowledgePoints.length === 0) {
            return rejectSubmit('explore',
              `机器按分片拼出来的知识地图没有 knowledgePoints（每份转换完成的材料那一片都要带这一份的知识点）：${shards.map((shard) => knowledgeShardRel(shard.n)).join('、')}`)
          }
          // ── 2026-10 读者边界那一轮：「片」的**片级形状闸** ──────────────────
          // 片是「读者情况」问卷外层作答面的唯一来源（spec §3.7）。交来的片数 ≥1 且**片级非空**
          // （有名、有成员）、成员按 title 归一化**能在知识点图上对上**；坏形状 ⇒ 当场 400、**一个字节都不写**。
          // 判据与拼装那一侧共用 `readerSliceProblems`（spec §6.2 F 的「不另写相似的量法」）。
          // ⚠️ 片**缺席不 400**：那是「主笔没产」那一档——退化（整本书一片 ＋ 一句如实说明）由
          // 消费侧现算（`effectiveReaderSlices`），⛔ 不往合并件里编一片；老书也没有这个键（spec §3.9）。
          const sliceProblems = readerSliceProblems(bookSlices, merged.knowledgePoints)
          if (sliceProblems.length > 0) return rejectSubmit('explore', sliceProblems[0])
          // ── 2026-11 读者问卷代笔那一轮：读者问卷的**题面**（AI 写的那一份）──────
          // 同一条交工件里多认一个**可选**书级键（AI 刚读完材料、刚切完片，这是它唯一有上下文
          // 写题面的时刻）——⛔ 不新开相位、⛔ 不新开产物流。
          // 两件事按顺序：① 形状闸（七条，唯一出处 `readerQuestionnaireProblems`）——坏形状当场 400
          // 、**一个字节都不写**（同片上那道闸）；② 过闸之后把归一化那一份写进 `工作区/问卷题面.json`
          // ——**本文件是它的唯一写点**（渲染侧只读，那一轮）。
          // ⚠️ 片名对的是**刚过闸的那一份 `bookSlices`**（不是 `merged.readerSlices` 的副本）：
          // 「这一片在不在册」的判据已经由上面那道闸咬过，这里吃同一份输入。
          const questionnaire = Object.hasOwn(body, 'readerQuestionnaire') ? body.readerQuestionnaire : undefined
          const questionnaireProblems = readerQuestionnaireProblems(questionnaire, { slices: bookSlices })
          if (questionnaireProblems.length > 0) return rejectSubmit('explore', questionnaireProblems[0])
          // ── 当时 · pipeline-wiring-gaps · ADR-0023：**材料分量**（standing）逐源表态 ──
          // 「这份材料在什么问题上说了算、在什么问题上不算数」由主笔 AI 逐源写一句声明，落
          // 各分片 materials[].standing（结构化字段是唯一出口——gate/gold 两关读不到 explore.md
          // 散文，交办里散文那份「权威层级」要求已退役）。四条闸门（G1 逐源非空 / G2 单源豁免 /
          // G3 去重不足只记 hint / G4 真题源必须表态有无配套答案与评分标准——机器只验「表态了
          // 没有」不验「带没带」，能力上限写在那份判据的注释里）的判据与反例口径都在
          // `domain-rules.standingGate` 单点，这里只接线：rejects 拒收、hints 账本告知。
          const standing = standingGate(subMeta.sources, merged.materials)
          if (standing.rejects.length > 0) {
            return rejectSubmit('explore', standing.rejects.join('；'))
          }
          // 机器是合并件的**唯一写入者**：它在这一刻才诞生（主笔预先留在盘上的那一份不是输入——
          // 「同一份内容搬两遍」正是本票要收口的那件事）。
          // ── 当时 · pipeline-wiring-gaps：knowledgePoints[].difficulty **出域值归一化写回** ──
          // 与上面 teachingFocus 归一化同一先例（同文件、同一段交工）：那份契约写了形状所以能归一化，
          // 这份此前没有。取值域与别名表只在 `domain-rules`（登记单点）；机器只动 difficulty 一键，
          // 认不出的没收成「无难度」（合法形状）、其余字段照旧只搬不写。**不阻断**（难度是初判
          // 展示档位，不是内容真伪），但件件告知：回包带 `difficultyEdits` 全量、非空另发一条账本
          // hint（用户在探查确认卡拍板之前看得到）——口径照那一轮的 machineEdits/hint 先例，
          // 不另造第二套「机器改了什么」的呈现。
          // ⚠️ 这一步之后合并件＝分片 ＋ 书级键 ＋ **difficulty 归一化**的确定函数；那一轮那条
          // 「重拼逐字相同」的判据其夹具难度都在域内，归一化不咬它（窄处已在判据夹具注明）。
          const { points: mergedPoints, edits: difficultyEdits } = normalizeKnowledgePointDifficulties(merged.knowledgePoints)
          merged.knowledgePoints = mergedPoints
          // ── 2026-10 知识图那一轮：**合并件成形那一刻的形状闸**（spec §5 第 1–5 条）──
          // 落点是「这一跳写下这份件之前」的最后一道；今天以前这里**零形状校验**（拼出来就无条件落盘）。
          // 口径只有一份（`src/workflow/knowledge-map-gate.js`）：①无环（走那一轮的 `prereqShapeProblems`）
          // ②把握档形状 ③卡的字段形状 ④卡↔知识点 1:1 双射 ⑤`cards[]`／`edges[]` 形状与边端
          // ⑥位置索引与 `mergedFrom` ⑦跨材料的边（⑥⑦ 由那一轮落；它们吃的是**上一步合并之后**那一份）。
          // **过渡口径**：合并件没有图键＝老书那一档，照旧放行（盘上无片老书是大多数，⛔ 不判红）。
          // **失败＝两个图键不落地**：这一跳在 400 之前先把 payload 那份（**不含**图键）写回盘上
          // ——于是盘上不会留着一份「图键指着旧分片」的件；⛔ 闸只挡「图落地」这一件事，不阻断
          // 已写的章。⚠️ 载体已知粗：只回 `problems[0]` ⇒ 多条问题要多轮修（照实记，别把「报了」
          // 读成「报全了」）。
          // ── 2026-10 图写序那一轮：闸、约简、渲染、写全走**同一个入口** ─────────────────
          // 次序的完整理由只住 `knowledge-map-landing.js` 的文件头；这里只留指针——闸吃**声明的那一份**、
          // 约简在闸之后，两条都由那个入口保证（⛔ 别再在这里排一遍）。
          // 失败写法也由它定：交工这一跳闸红 ⇒ `payload-only`（剥掉两个图键、只留 payload 写回盘上）。
          // 删了几条的告知仍走 `reducedPrereqHintText`（唯一措辞出处），⛔ 不在本文件另写一句。
          const landing = landMergedMap({
            kind: 'submit',
            projectId: project,
            merged,
            shards,
            target: { path: workFile(project, MERGED_MAP_NAME) },
            // 交工这一跳之前盘上没有图键（章已写、图还没落）⇒ 闸红只能写 payload，不能撤回章。
            hasGraphKeys: false,
          })
          if (landing.outcome === MERGED_MAP_OUTCOMES.payloadOnly) {
            return rejectSubmit('explore',
              `${landing.problems[0]}——本次没有把图的两个键（cards／edges）落盘（图不落地；合并件已按分片重拼、只留 payload），已写的章不受影响。`)
          }
          if (landing.outcome !== MERGED_MAP_OUTCOMES.landed) {
            throw new Error(`交工那一跳落合并件认不出的结局：${landing.outcome}（只可能是 landed／payload-only）`)
          }
          merged = landing.candidate
          const graphReduction = { removed: landing.removed }
          // ── 2026-11 读者问卷代笔那一轮：题面的**唯一写点** ────────────────────
          // 位置有意放在**合并件落地成功之后**：闸红之前（含图闸 payload-only 那条 400）盘上一个字节
          // 都不写，于是不会留下一份「这一轮的题面已落、合并件却没落」的半成品。
          // 过闸那一份在这里过一遍 {@link normalizeReaderQuestionnaire}（键序固定、可选格缺席不长出来）
          // ——⛔ 不改任何文字、不补任何格；**不交这一格就不落文件**（老书／没写那一档：渲染侧
          // 读不到 ⇒ 卷子退回今天的确定性版，`degraded` 先例照旧）。
          // `undefined` 与 `null` 都算「不交」（形状闸判据 7 同一档）——⛔ 不把 `null` 写成一具空壳。
          const questionnaireLanded = questionnaire !== undefined && questionnaire !== null
          if (questionnaireLanded) {
            writeWork(project, READER_QUESTIONNAIRE_TEXT_FILE_NAME,
              `${JSON.stringify(normalizeReaderQuestionnaire(questionnaire), null, 2)}\n`)
          }
          updateMeta(project, (state) => {
            state.pendingStage = null
            state.pendingGate = null
            state.status = 'awaiting-explore'
            delete state.exploreRedoNote // 重做意见只对本轮探查生效
          })
          appendEvent(project, 'textbook/agent-end', { label: '源探查', outcome: 'ok', ...artifactDataForStage('explore') }, undefined, 'agent')
          if (difficultyEdits.length > 0) {
            appendEvent(project, 'textbook/hint', {
              text: `🧭 知识点难度有出域值，机器已按取值域（基础/重点/难点/进阶）归一化并写回 工作区/knowledge-map.json：${difficultyEdits.map((e) => e.detail).join('；')}`,
            })
          }
          // 删了 ≥1 条冗余直接边 ⇒ 一条账本 hint（措辞出自
          // `knowledge-graph-build` 的**同一处**，与补图那档逐字相同 ⇒ 待核对象里只有一套「机器改了什么」）。
          if (graphReduction.removed.length > 0) {
            appendEvent(project, 'textbook/hint', { text: reducedPrereqHintText(graphReduction.removed) })
          }
          // 当时 · G3 的放行告知：去重不足不拒交，但用户在探查确认卡拍板之前要看得见
          // （口径照那一轮的 hint 先例，不另造呈现）。
          if (standing.hints.length > 0) {
            appendEvent(project, 'textbook/hint', {
              text: `⚖️ 材料分量提醒：${standing.hints.join('；')}`,
            })
          }
          appendEvent(project, 'textbook/hint', {
            text: EXPLORE_DONE_HINT,
          })
          // ── 2026-12 站路由那一轮 · **交工之后状态机要自己往前走** ────────────────────────────
          // 病（2026-12-01 站 8 真机读数 2 第 1 条，`.scratch/station-routes/evidence/2026-12-01-station8/`）：
          // 这一支置完 `awaiting-explore` 就 `accept` 收工，而 AFK 代拍只在 `runLoop` 的检查点
          // （开头／phase 刚停下）被叫到——真书是主笔走 HTTP 交工，AI 的 turn 结束后没有第二只手
          // 把循环推起来，AFK 开着也得等人工补一次 `progress`／`skip-step` 才动（取证方真机补推 6 次）。
          // ⇒ 在这里补一次 `kick`（与 `goal`／`outline`／`gold` 三支同一形状）：AFK 关着时它是纯
          // no-op（`runLoop` 的检查点 A 有 `afkOn` 守卫、随后在 `awaiting-explore` 上早退），
          // 关着与否都不改交工结果。⛔ 不在这里另写「怎么代拍站 2」——那仍归 `afk-takeover.js`。
          void kick(ctx, project)
          return accept({ project, stage: 'explore', difficultyEdits, graphEdits: graphReduction.removed, standingHints: standing.hints, merge: mergeReadings, ...(questionnaireLanded ? { readerQuestionnaire: READER_QUESTIONNAIRE_TEXT_REL } : {}) })
        }
        case 'gate': {
          const gate = subMeta.pendingGate ?? '1'
          const title = typeof body.title === 'string' ? body.title.trim() : ''
          const summary = typeof body.summary === 'string' ? body.summary.trim() : ''
          let detail = typeof body.detail === 'string' ? body.detail.trim() : ''
          if (title === '' || summary === '' || detail === '') {
            return rejectSubmit('gate', '方案不完整（需要 title 标题 / summary 人话摘要 / detail 完整方案）')
          }
          // 现象一（2026-10-03 清单 A3）：**非空还不够**——
          // 那一次三个字段都非空，内容却是「测试标题／测试摘要。／测试正文是否可提交（稍后重发完整版）」，
          // 一张要用户拍板的正式卡上摆了占位件。所以这里再咬一口**内容真实性**：
          // 正式拍板卡的入参来自真实方案，命中测试/占位词表就打回。
          //
          // ⚠️ 判的是 **AI 交上来的那三段原文**（排在指针内联**之前**）：内联进来的文件正文是机器读的，
          // 而「AI 自己写了什么」才是这条纪律的对象；顺序反了会让「交一句指针、正文里全是占位」
          // 逃过闸门（内联发生在下面）。
          // ⚠️ 打回要**可行动**（票面 `:22`）：逐条点名「哪个词、在哪个字段」，只说「方案不合法」
          // 等于让 AI 去猜。词表只此一份（`domain-rules.PLACEHOLDER_WORDING`），这里一个字都不手抄。
          const placeholderHits = placeholderWordingHits({ title, summary, detail })
          if (placeholderHits.length > 0) {
            const named = placeholderHits.map((h) => `${h.field}命中「${h.word}」`).join('、')
            return rejectSubmit('gate',
              `方案里有测试/占位文本（${named}）——正式拍板卡的入参来自真实方案，不许出现测试/占位字样。把这几处写成真内容再交。`)
          }
          // 指针内联：AI 常把完整方案写进站卡推荐的文件、detail 只留一句「见文件」。
          // ⚠️ 认的形状含站卡推荐的 `工作区/方案/关卡N-vM.md`（2026-12-08 事故：旧正则只认
          // `proposal-*.md`，指针原样进账本、文件随后被 `writeProposalDoc()` 覆盖成桩）。
          // ⚠️ 文件不存在／为空／`## 完整方案` 一节只有指针 ⇒ **交工这一刻 400**，不放一份
          // 「摘要冒充全文」的方案过去（判据见 `test-collab-backend.mjs` 的「关卡方案内联」族）。
          const inlined = inlineProposalPointer(project, detail, summary, gate)
          if (inlined.ok !== true) return rejectSubmit('gate', inlined.reason)
          detail = inlined.detail
          const version = countProposals(project, gate) + 1
          // 交工载荷可以多带一格**可选**的结构化值
          // （第 3 关的 `{chapters: N}`）——它随提案进账本，拍板那一刻写进 `决策/06.json` 的 `values`，
          // 章数政策与站 7 的章数对账读数读的都是它（**一处真相**；2026-10-27 起对账只留读数、不拒收）。
          // ⚠️ 形状只收**对象**（标量／数组一律当没带：这一格的口径是「机器可读的标量／小数组」装在
          // 对象里，见 04 §1 的 `values` 行）；⛔ 没有值时不写这个键（不填 `null` 占位）。
          const gateValues = isPlainObject(body.values) ? body.values : undefined
          // ── 第 1 关路线同规则：提案的**结构化推荐路线**只认 `human`／`blueprint` ─────────────
          // `values.route` 是提案的建议（照旧可选：旧提案／旧书没这一格，行为与今天一致）；
          // 写了就必须落闭集，否则 400 当场点名、不落提案。真值仍只在通过那一下写进 `meta.route`。
          if (gate === '1' && gateValues !== undefined && Object.hasOwn(gateValues, 'route')) {
            const routeValue = gateValues.route
            if (!(typeof routeValue === 'string' && FORM_ROUTE_VALUES.includes(routeValue))) {
              return rejectSubmit('gate',
                `values.route 必须是 human 或 blueprint 之一（收到 ${describeRawValue(routeValue)}）`
                + '——第 1 关提案的推荐路线只认这两个值。')
            }
          }
          // ── 2026-11 可组合板块一期：`values.boards` 在**写点**当场把关 ───────────────
          // 2026-11 可组合板块那一轮决定 4 第 ③ 档：不是字符串数组／元素不是合法 id 形状 ⇒ **400
          // 当场点名到那一项**（⛔ 不静默丢、⛔ 不等到十章写完才说）。形状判断读的是
          // `src/board-values-contract.js` 那一份——与工具面、与读侧的历史坏值点名**同一个函数**。
          // ⚠️ 这一格**可选**：不写就整格别带（`gateValues === undefined` 时这里一个字都不判，
          // 走老路；跳过第 2 关的书行为与今天逐字一致）。
          // ⚠️ **盘上已存的历史坏值只点名、不拦整本交付**（同一决定的另一半）：那条路住
          // `runQualityChecks` 里那段历史坏值点名（非阻断读数；⛔ 没有抽成命名函数，
          // 取样：`grep -n "历史坏值" src/workflow/engine.js`），⛔ 不在这一处升级成拦。
          // ⚠️ 编号**查不到中文名**不在这里判：那是交付期翻译点的那一项 `fail`（决定 4 第 ④ 档）。
          if (gateValues !== undefined) {
            const valuesProblems = valuesBoardsProblems(gateValues)
            if (valuesProblems.length > 0) {
              return rejectSubmit('gate', `values 写坏了（${valuesProblems.length} 处）：${valuesProblems.join('；')}`)
            }
            // ── 期二实施那一轮：`values.form`（选中的体式）也在**同一个写点**当场把关 ──────────────
            // `ADR-0051` 决策 6 第二行：形状不对／对应不到 `forms/<slug>.md`／`supports` 不覆盖本书的
            // `route × 选材` ⇒ **400 当场点名**（⛔ 不静默丢、⛔ 不等到十章写完才说）。
            // ⚠️ 支持矩阵那两维的取值：`route` 取**已拍板**的 `meta.route`（站 4 拍板即锁定）、
            //    `selection` 恒 `full`（`ADR-0051` 决策 5 的有意窄处）——两者都是写点这一刻就能算清的事实。
            // ⚠️ 这一格**可选**：`gateValues.form` 缺席时这里一个字都不判（与 `values.boards` 同一条纪律）。
            const formProblems = formSelectionProblems(gateValues, {
              route: readMeta(project)?.route ?? null,
              selection: selectionOf(readMeta(project)),
              texts: readFormAssetTexts(),
              identityRows: readBoardIdentityRows(),
            })
            if (formProblems.length > 0) {
              return rejectSubmit('gate', `values.form 写坏了（${formProblems.length} 处）：${formProblems.join('；')}`)
            }
            // ── 2026-11 提示词包那一轮：`values.style`／`values.size` 在**同一个写点**当场把关 ────────
            // 形状＝slug 字符串、缺席＝不选（老书照旧）；未知值 400，并**点名可选值**——可选值从包登记表
            // 现算（`packChoicesForAxis()`），⛔ 不手写清单。`values.form` 那一段一个字没动（⛔ 不改宽／改窄）。
            const packValueProblems = packValueProblemsOf(gateValues)
            if (packValueProblems.length > 0) {
              return rejectSubmit('gate', `values 写坏了（${packValueProblems.length} 处）：${packValueProblems.join('；')}`)
            }
          }
          // ── ADR-0067：第 3 关必收结构化架构值 ＋ 教学点预算（硬闸）─────────────────────
          // 病（2026-12-11）：拍板 11 章、大纲摊成 28 章，机器只有一条非阻断读数；预算件根本不存在。
          // 今天：章数与卷结构在这一跳当场收下（缺／坏 400），预算件按 `chapters × 20` 验完再落盘。
          // ⚠️ 章数政策仍是「1 章也可交付、不设上下限」（2026-10-27 那两条）——这里只加
          //   「大纲必须等于它」那一条窄层；⛔ 不新造区间。
          if (gate === '3') {
            if (gateValues === undefined) {
              return rejectSubmit('gate',
                '第 3 关必须交结构化架构值 values：{chapters: 正整数, volumes: [{name,from,to}]}（volumes 从 1 起无缝覆盖 1..chapters；1 章也可交付、不设上下限）——大纲的章数与卷结构必须等于这一份拍板值。')
            }
            const chapterCountValue = gateValues.chapters
            if (!Number.isSafeInteger(chapterCountValue) || chapterCountValue < 1) {
              return rejectSubmit('gate',
                `values.chapters 必须是正整数（1 章也可交付，⛔ 不设上下限；实为 ${describeRawValue(chapterCountValue)}）——它就是大纲必须对上的章数。`)
            }
            const volumeProblems = volumeStructureProblems(gateValues.volumes, chapterCountValue)
            if (volumeProblems.length > 0) {
              return rejectSubmit('gate', `values.volumes 写坏了（${volumeProblems.length} 处）：${volumeProblems.join('；')}`)
            }
            // 文海拾贝：只造一章 ⇒ 第 3 关拍板值必须 chapters===1 且 volumes 恰好一卷覆盖 1..1。
            if (selectionOf(subMeta) === 'excerpt') {
              const excerptProblems = excerptThirdGateProblems(gateValues)
              if (excerptProblems.length > 0) {
                return rejectSubmit('gate', `选材是文海拾贝时只造一章（${excerptProblems.length} 处）：${excerptProblems.join('；')}`)
              }
            }
            // 预算要对**合并件的全量 title** 验并集：知识地图读不出就没法验，当场点名（不静默放行）。
            const budgetMap = readMergedMap(project).map
            if (budgetMap === null || !Array.isArray(budgetMap.knowledgePoints)) {
              return rejectSubmit('gate',
                '读不出 工作区/knowledge-map.json 的 knowledgePoints——教学点预算要对着合并件的全量 title 验（探查交工时机器落盘这一份）。先补探查交工，再回这一关。')
            }
            // 文海拾贝：教学点预算只喂有效范围（选中簇 − 人已划掉的）；整本书照旧喂全量。
            let gateBudgetPoints = budgetMap.knowledgePoints
            if (selectionOf(subMeta) === 'excerpt') {
              const collection = readCoverageCollection(project, budgetMap)
              if (collection.selectionProblems.length > 0) {
                return rejectSubmit('gate', `选材记录不成立（${collection.selectionProblems.length} 处）：${collection.selectionProblems.slice(0, 3).join('；')}。选材是文海拾贝时，教学点预算要对着有效范围（选中簇 − 人已划掉的）验——先让站 2 的选材记录成立。`)
              }
              gateBudgetPoints = collection.effective
            }
            const budgetIssues = budgetProblems(body.budget, { chapters: chapterCountValue, points: gateBudgetPoints }, { normalizeTitle: normalizeKnowledgePointTitle, isPlainObject })
            if (budgetIssues.length > 0) {
              return rejectSubmit('gate', `教学点预算不成立（${budgetIssues.length} 处）：${budgetIssues.join('；')}`)
            }
            // 验过才写：预算件与合并件同一条纪律——被拒的那一次一个字节都不落。
            writeWork(project, BUDGET_FILE_NAME, `${JSON.stringify(body.budget, null, 2)}\n`)
          }
          // ── 体式唯一权威那一轮：第 2 关的 `values.form` 与**站 1 的预选**对账 ───────────────
          // 病（2026-12-11 真跑）：预选小说体，AI 提案里另荐讲义体，交工照收 ⇒ 预选在落地时被静默
          // 覆盖（spec 未测模式矩阵 1）。预选是用户上传前拍下的值（spec 不变量 1：投影不许改值），
          // 所以这里**当场 400**，文案同时给出两值并说清唯一出口。
          // ⚠️ 只在「AFK 开着且预选带体式」时判：没有预选 ⇒ 照旧只验形状＋支持矩阵（本票不碰老书）；
          //    AFK 关掉之后预选不再是拍板中的值（用户回到手动路），这里也不拦（手动选择归拍板卡）。
          const afkPresetForm = afkOn(subMeta) ? (afkPresetOf(subMeta)?.values?.form ?? null) : null
          if (gate === '2' && afkPresetForm !== null) {
            const submittedForm = isPlainObject(gateValues) && typeof gateValues.form === 'string' ? gateValues.form : null
            if (submittedForm !== afkPresetForm) {
              return rejectSubmit('gate',
                `values.form 与站 1 的预选不一致：预选 ${afkPresetForm}／提案 ${submittedForm === null ? '（未填）' : submittedForm}`
                + '——体式是拍板即锁的值，要改先停跑重拍（停掉自动跑、回站 1 重选，别在提案里换一个）。')
            }
          }
          // ── 2026-12-28 第 2 关改选体裁＝按新体裁重出（ADR-0078 决策 3）：写点硬校验 ──────────────
          // 当前折叠态是「被驳回且有 formRequest」时，本次交工的 `values.form` 必须等于用户选定的
          // 那一份；请求为 `null` 时 `values` 里**不得**有 `form` 键。不一致 ⇒ 400 点名两值，
          // 校验不过不落 `gate-proposal`（请求继续有效，直到新提案落地让 `foldGate` 的 decision 重置）。
          if (gate === '2') {
            const folded = foldGate(project, '2')
            const request = folded !== null && folded.status === 'rejected' ? folded.decision?.formRequest : undefined
            if (request !== undefined && request !== null) {
              const expected = typeof request.form === 'string' && request.form !== '' ? request.form : null
              const hasFormKey = isPlainObject(gateValues) && Object.hasOwn(gateValues, 'form')
              const submitted = hasFormKey ? gateValues.form : undefined
              const matches = expected === null
                ? !hasFormKey
                : (typeof submitted === 'string' && submitted === expected)
              if (!matches) {
                const expectedText = expected === null ? '不选体裁（values 里不带 form 键）' : expected
                const submittedText = hasFormKey ? describeRawValue(submitted) : '（未填）'
                return rejectSubmit('gate',
                  `values.form 与用户选定的体裁不一致：用户选定的 ${expectedText}／提案交的 ${submittedText}`
                  + '——按用户选定的体裁重出方案，交工核对不一致当场 400。')
              }
            }
          }
          // ── 第 1 关路线同规则：改选路线＝按新路线重出（与体裁同规则）───────────────────────
          // 当前折叠态是「被驳回且有 routeRequest」时，本次交工的 `values.route` 必须等于用户选定的
          // 路线；不一致或缺 ⇒ 400 点名两值，校验不过不落 `gate-proposal`（请求继续有效，直到新提案
          // 落地让 `foldGate` 的 decision 重置）。闭集校验已在上面做过。
          if (gate === '1') {
            const folded = foldGate(project, '1')
            const request = folded !== null && folded.status === 'rejected' ? folded.decision?.routeRequest : undefined
            if (request !== undefined && request !== null) {
              const expected = request.route === 'human' || request.route === 'blueprint' ? request.route : null
              const submitted = isPlainObject(gateValues) && typeof gateValues.route === 'string'
                ? gateValues.route
                : null
              if (expected !== null && submitted !== expected) {
                const submittedText = submitted === null ? '（未填）' : submitted
                return rejectSubmit('gate',
                  `values.route 与用户选定的路线不一致：用户选定的 ${expected}／提案交的 ${submittedText}`
                  + '——按用户选定的路线重出方案，交工核对不一致当场 400。')
              }
            }
          }
          updateMeta(project, (state) => {
            state.pendingStage = null
            state.pendingGate = null
          })
          appendEvent(project, 'textbook/agent-end', {
            label: `设计提案·第${gate}关${version > 1 ? `·修订v${version}` : ''}`, outcome: 'ok',
            ...artifactDataForGate(gate, version),
          }, undefined, 'agent')
          if (version === 1) proposeGate(project, gate, title, summary, detail, gateValues)
          else proposeRevision(project, gate, version, title, summary, detail, gateValues)
          // ── 2026-12 站路由那一轮 · **交工之后状态机要自己往前走** ────────────────────────────
          // 病（2026-12-01 站 8 真机读数 2 第 1 条，`.scratch/station-routes/evidence/2026-12-01-station8/`）：
          // 这一支写完提案就 `accept`，而三关的「等」是 `runGate` 里那个 Promise（真书这一侧根本
          // 没有 `runGate` 在等）⇒ AFK 代拍永远等不到入口，取证方只能人工 `skip-step` 三关。
          // ⇒ 在这里补一次 `kick`：`runLoop` 会被叫起来，`runPhase3` 看到「这一关的提案正在等拍板」
          // 就让 AFK 代拍接手（检查点 B 的等价物，见 `engine.js` 的 `runPhase3`）；
          // ⚠️ **不能只 kick 不判 awaiting**：那样 `runPhase3` 会把同一关**再 handoff 一次**
          // （真机 18:35:58 那条重复的 `stage-start{gate:1}` 就是人工 `progress` 推出来的同一形状）。
          // AFK 关着时 `runPhase3` 在「提案在等拍板」上直接 `return 'waiting'`，这一 kick 是纯 no-op。
          void kick(ctx, project)
          return accept({ project, stage: 'gate', gate, version })
        }
        case 'outline': {
          let chapters = Array.isArray(body.chapters) ? body.chapters : null
          if (chapters === null && typeof body.chaptersJson === 'string' && body.chaptersJson.trim() !== '') {
            try { chapters = JSON.parse(body.chaptersJson) } catch { chapters = null }
          }
          if (chapters === null || !Array.isArray(chapters) || chapters.length === 0) {
            return rejectSubmit('outline', '章节骨架不能为空（需要 chapters 数组或 chaptersJson JSON 字符串）')
          }
          // ── 章数政策（2026-10-27 维护者裁决 ＋ ADR-0067 的窄层）──────────────────────────
          // 「章节：上限不再限制。」「章数允许只出一章」⇒ **上下限都不判**：交 1 章合法。
          // `ADR-0067` 只加一条硬的对账：**大纲章数／卷结构必须等于第 3 关拍板值**（不一致 400，
          // 见下面「先比章数/卷」那一段）。⚠️ 值不在（件不在／没写／写坏）⇒ `readDecisionChapterCount`
          // 回 `null`，走老书旧行为 ＋ 一条读数（⛔ 不取默认章数、⛔ 不判错）。
          // ⚠️ **枚举面比现实窄在哪里**：只数交上来的 `chapters` 条数与逐章 `volume` 名；不判
          //   「这个章数对不对得起这份材料」，也不判用户对主笔的自然语言篇幅要求（那条不进机器）。
          const chapterCount = chapters.length
          const decidedChapters = readDecisionChapterCount(project)
          // 文海拾贝只造一章（ADR-0070 决策 2／5）：大纲交工这一刻再拦一次（站 6 写点已拦过）。
          if (selectionOf(readMeta(project)) === 'excerpt' && chapterCount !== 1) {
            return rejectSubmit('outline', `选材是文海拾贝时只造一章：章节安排只能有 1 章（实为 ${chapterCount} 章）。把章节收成 1 章；确要改，请先回站 2 把选材切回整本。`)
          }
          // ── 2026-10 管线接线缺口那一轮：outline 交工的机器改写不再静默 ──
          // 证据（verification.md 第 7 条）：下面每个字段的归一化原先都是「机器放行、用户无感」——
          // 字数不足静默补 6000、points 超上限/强转/空白项静默丢弃、goldChapter 越界静默回落并清空理由。
          // 口径按那一轮（points 口径裁决，2026-09-29 用户拍板）：**缺失放行、失配「放行并记一条
          // 人话提示」、不阻断**——所以这里照旧归一化（入账值与旧口径逐字一致），但每一处改动都记进
          // `machineEdits`：交工回包带全量（提交结果能看出这一章被机器改过什么），非空时另发一条
          // 账本 hint（用户在确认骨架之前看得到）。
          // ⚠️ **不算改写、不记录**的两种：①字段**缺失**落空缺省（裁决「缺失放行」，`points`
          // 的 `?? []` 更是 2026-08-19 契约里有意写的）；②归一化后与原值严格相等（没改东西就不是改写）。
          const machineEdits = []
          // 成功交工那一刻算的「交上来的 outline 与图序」读数；
          // 没有图（老书／图缺失）时保持 null ⇒ 整条读数不落账（与交办那一侧「整段不加」同一口径）。
          let submittedOrderFields = null
          // 这次交工带进来的组合（验过 ＋ 渲染过才放这里；没带 ⇒ null，走老路）。
          let compositionToSave = null
          const cleaned = []
          // 两本账——①`capProblems` 是**拒收**面（哪几章越界、被拒的是哪几条），
          // ②`waivedDrops` 是**逐点豁免**面（哪几条按人的点名放弃）。两者都只在**越界**时才可能非空。
          const capProblems = []
          const waivedDrops = []
          for (let i = 0; i < chapters.length; i += 1) {
            const chapter = chapters[i]
            const title = String(chapter?.title ?? '').trim()
            if (title === '') { return rejectSubmit('outline', '章节缺少 title') }
            const chapterNo = i + 1
            // ① targetWords：不是 ≥500 的数字时补 6000——照样补，但告知补成了什么。
            const rawWords = chapter?.targetWords
            const wordsNum = Number(rawWords)
            let targetWords
            if (Number.isFinite(wordsNum) && wordsNum >= 500) {
              targetWords = Math.round(wordsNum)
              if (targetWords !== rawWords) {
                machineEdits.push({ chapter: chapterNo, field: 'targetWords', detail: `目标字数 ${describeRawValue(rawWords)} 被按 ${targetWords} 收下` })
              }
            } else {
              targetWords = 6000
              machineEdits.push({ chapter: chapterNo, field: 'targetWords', detail: `目标字数 ${describeRawValue(rawWords)} 不是不小于 500 的数字，机器按 6000 收下` })
            }
            // ② points（第 ②④ 条；超上限的处置按那一轮裁决）：非数组落 `[]`（缺失放行；**交了但
            //    形状不对**要告知）、非字符串强转、空白项丢弃、超上限截断——件件告知。
            const rawPoints = chapter?.points
            let points
            if (!Array.isArray(rawPoints)) {
              points = []
              if (rawPoints !== undefined && rawPoints !== null) {
                machineEdits.push({ chapter: chapterNo, field: 'points', detail: `points ${describeRawValue(rawPoints)} 不是数组，机器按「无知识点」收下` })
              }
            } else {
              const nonStringCount = rawPoints.filter((pt) => pt !== null && pt !== undefined && typeof pt !== 'string').length
              let pts = rawPoints.map((pt) => String(pt ?? '').trim())
              const blankCount = pts.filter((pt) => pt === '').length
              pts = pts.filter((pt) => pt !== '')
              if (nonStringCount > 0) {
                machineEdits.push({ chapter: chapterNo, field: 'points', detail: `有 ${nonStringCount} 条知识点不是文本，机器已按文本收下` })
              }
              if (blankCount > 0) {
                machineEdits.push({ chapter: chapterNo, field: 'points', detail: `有 ${blankCount} 条知识点是空白，机器已丢弃` })
              }
              // ── 维护者 2026-10-27「按推荐」：越界**不再静默截断** ──────
              // 裁决原文：「上限 20 保留（它是上限不是预算），但**越界不许静默丢**；豁免必须结构化到点。」
              // 旧形状是 `pts.slice(0, 20)` ＋ 一条 machineEdit——用户看不见被吃掉的是哪几条，书里就少了
              // 那几条的内容，而界面照旧显示「齐全」。今天改成两件事：
              //   ① 越界 ⇒ **交工 400**，文案逐条点名被拒的点（名字，不是「共 N 条」）；
              //   ② 唯一能「少收几条」的出口是**逐点豁免**：`meta.waivers[]` 里那条记录用
              //      `waivedPoints[]` 点名放弃了几条，机器才从那几条里减——⛔ 书级一刀切（只写散文）
              // 一条都减不了。被放弃的点**照样点名**落一条账本 hint（不静默，与那一轮同一口径）。
              // ⚠️ 只在**越界时**才用豁免减：没越界的章一条都不减——豁免是「超限时放弃哪几条」的出口，
              //   不是「顺手把已认领的点删掉」的后门（那会让一条旧记录悄悄改掉本章要写的内容）。
              // 先按逐点豁免**减**（不管有没有越界），再判上限。为什么先减：
              // 豁免的语义是「这几条这条路不写」，那它就不该留在 `points` 里——留着的后果是**三面各说一套**
              // （面板印「豁免放弃 1」、交办清单照旧把它派给执笔、正文闸门又不要求写它）。
              // ⚠️ 这一格只对**点名到本章**的记录生效（`splitWaivedPoints` 的章匹配），所以一条别章的
              //    旧记录不会悄悄改掉本章要写的内容。
              const submittedCount = pts.length
              const split = splitWaivedPoints(project, '知识点覆盖齐全', pts, chapterNo)
              if (split.waived.length > 0) {
                pts = split.kept
                waivedDrops.push({ chapter: chapterNo, title, dropped: split.waived })
              }
              if (pts.length > OUTLINE_POINTS_MAX) {
                capProblems.push({
                  chapter: chapterNo,
                  title,
                  total: submittedCount,
                  rejected: pts.slice(OUTLINE_POINTS_MAX),
                  waivedCount: split.waived.length,
                })
              }
              points = pts
            }
            // ③ outline / source 的 String() 强转（当时点名的第 5-8 处）：缺省落 `''` 按「缺失放行」
            //    不告知；交了非文本被强转要告知。
            const rawOutline = chapter?.outline
            if (rawOutline !== undefined && rawOutline !== null && typeof rawOutline !== 'string') {
              machineEdits.push({ chapter: chapterNo, field: 'outline', detail: `outline ${describeRawValue(rawOutline)} 不是文本，机器已按文本收下` })
            }
            const rawSource = chapter?.source
            if (rawSource !== undefined && rawSource !== null && typeof rawSource !== 'string') {
              machineEdits.push({ chapter: chapterNo, field: 'source', detail: `source ${describeRawValue(rawSource)} 不是文本，机器已按文本收下` })
            }
            // ④ volumeReason 的 slice(0, 200)（当时点名的第 5-8 处）：截断要告知，且只记真的发生了截断。
            const rawVolumeReason = chapter?.volumeReason
            const volumeReason = textCoerced(rawVolumeReason, CHAPTER_SIDE_REASON_MAX)
            if (typeof rawVolumeReason === 'string' && rawVolumeReason.length > CHAPTER_SIDE_REASON_MAX) {
              machineEdits.push({ chapter: chapterNo, field: 'volumeReason', detail: `体量依据 ${rawVolumeReason.length} 字超过 ${CHAPTER_SIDE_REASON_MAX} 字上限，机器截到 ${CHAPTER_SIDE_REASON_MAX} 字` })
            } else if (rawVolumeReason !== undefined && rawVolumeReason !== null && typeof rawVolumeReason !== 'string') {
              machineEdits.push({ chapter: chapterNo, field: 'volumeReason', detail: `体量依据 ${describeRawValue(rawVolumeReason)} 不是文本，机器已按文本收下` })
            }
            // ⑤ `boards`：**这一章在全书基线之外追加**的板块编号平表。
            // 口径由 `ADR-0053` 决策 2 定，生效后的写法住 `ADR-0055` 决策 3 那段围栏。三件必须同时成立：
            //   ① 不交就**整格别带**（⛔ 不写 `[]`、⛔ 不写 `null`）——`[]` 会被读成「这一章一块都不要」，
            //      而那是本决定明写不做的事（要「少一块」走章级豁免，不走这一格）；
            //   ② 写坏**当场 400 并点名第几章、哪一项**（⛔ 不静默丢——与 `values.boards` 同一条纪律）；
            //   ③ 形状判据**只此一份**：`boardIdProblems()`（`src/board-values-contract.js`），
            //      ⛔ 不在这里另写一份 id 正则（那正是「三处各拼一份」那条纪律要治的病）。
            const rawBoards = chapter?.boards
            let boards = null
            if (rawBoards !== undefined && rawBoards !== null) {
              if (!Array.isArray(rawBoards)) {
                return rejectSubmit('outline',
                  `第${chapterNo}章「${title}」的 boards 得是**板块编号的字符串数组**（这一章在全书基线之外追加的板块），`
                  + `收到的是 ${describeRawValue(rawBoards)}。⛔ 不写中文名、⛔ 不写对象数组；`
                  + `内置卡写 assessment/worked-example 这种 <组>/<slug>，书内自造写 book/<卡文件名去 .md>。`)
              }
              if (rawBoards.length === 0) {
                return rejectSubmit('outline',
                  `第${chapterNo}章「${title}」的 boards 是**空数组**——空数组会被读成「这一章一块都不要」，`
                  + '而这一格只表达**追加**、不表达「少一块」（少一块走章级豁免）。'
                  + '不想给这一章加板块就**整格别带**（⛔ 不填空数组占位）。')
              }
              for (let bi = 0; bi < rawBoards.length; bi += 1) {
                const itemProblems = boardIdProblems(rawBoards[bi])
                if (itemProblems.length > 0) {
                  return rejectSubmit('outline',
                    `第${chapterNo}章「${title}」的 boards 第 ${bi + 1} 项（${describeRawValue(rawBoards[bi])}）不是合法的板块编号：`
                    + `${itemProblems.join('；')}。这一格写的是**编号**（⛔ 不写中文名）：`
                    + '内置卡写 assessment/worked-example 这种 <组>/<slug>，书内自造写 book/<卡文件名去 .md>。')
                }
              }
              boards = rawBoards.map((item) => item.trim())
            }
            // ⑥ `volume`（ADR-0067）：这一章属于哪一卷。**可选**——第 3 关拍过卷结构时才必须写，
            //    形状只收非空字符串（⛔ 不收对象／数组：那会让「逐章卷名等于所属分区」无从比对）。
            const rawVolume = chapter?.volume
            let volume = null
            if (typeof rawVolume === 'string' && rawVolume.trim() !== '') {
              volume = rawVolume.trim()
            } else if (rawVolume !== undefined && rawVolume !== null) {
              machineEdits.push({ chapter: chapterNo, field: 'volume', detail: `卷名 ${describeRawValue(rawVolume)} 不是非空文本，机器按「没有这一格」收下` })
            }
            cleaned.push({
              title,
              outline: String(rawOutline ?? ''),
              source: String(rawSource ?? ''),
              targetWords,
              points,
              volumeReason,
              // ⚠️ 这一格**不交就整格不在**：`boards === null` 时一个字都不展开（⛔ 不写 `boards: []`）。
              ...(boards === null ? {} : { boards }),
              // 同上：没交 `volume` 就整格不在（⛔ 不写 `volume: ''` 占位）。
              ...(volume === null ? {} : { volume }),
            })
          }
          // ── 单章点数越界 ⇒ **交工 400**，逐条点名被拒的点 ─────────────
          // 旧形状是 `slice(0, 20)` 静默截断（只留一条 machineEdit）：真书第 6／9 章各交 23／22 条，
          // 盘上落成 20／20，那 5 条知识点**不带任何章节归属**，而界面照旧显示 143 齐全。
          // 裁决（维护者 2026-10-27「按推荐」）：「上限 20 保留，但越界不许静默丢。」
          // ⇒ 今天：要么 AI 自己把点数收进 20 条内，要么经用户同意后用 `waive` 的 `waivedPoints[]`
          //   **逐条点名放弃**（那是唯一能少收的出口，见上面 points 那一格）。⛔ 不再有第三条路。
          // 文案要点（票面判据「人眼可读」）：哪一章、交了几条、上限几条、**被拒的是哪几条的名字**，
          // 以及下一步能做什么（两条出路都写出来——AI 拿到 400 要能自己往下走）。
          if (capProblems.length > 0) {
            const lines = capProblems.map((problem) => {
              const waivedNote = problem.waivedCount > 0
                ? `已按豁免放弃 ${problem.waivedCount} 条，剩下的还超`
                : `这 ${problem.total} 条里没有一条被豁免点名放弃`
              return `第${problem.chapter}章「${problem.title}」交了 ${problem.total} 条知识点（${waivedNote}）：`
                + `超过单章上限 ${OUTLINE_POINTS_MAX}，被拒的是这 ${problem.rejected.length} 条——`
                + `「${problem.rejected.join('」「')}」`
            })
            return rejectSubmit('outline',
              `单章知识点超过上限（每章最多 ${OUTLINE_POINTS_MAX} 条，这是**上限不是预算**）：`
              + `${lines.join('；')}。`
              + '两条出路：①把这几条写进别的章的 points（它们就都有人认领了）；'
              + `②确要这本不写其中某几条，经用户明确同意后让 AI 调 waive（item=other、scope.check=「知识点覆盖齐全」、`
              + `waivedPoints 逐条点名那几条的 title）再交工——豁免**只放行点名的点**，没点名的一条都少不了。`
              + '⛔ 机器不再替你静默丢弃（旧行为：超出的部分直接不进本章，用户与读者都无从知道）。')
          }
          // ── ADR-0067：章数／卷结构 ≠ 已拍板架构 ⇒ 400（先比章数/卷，再覆盖闸）──────────
          // 病（2026-12-11）：第 3 关拍下 11 章、站 7 摊成 28 章，机器只记一条非阻断读数。
          // 老书按**在场**判定：`06.json` 的 `values.chapters` 不在 ⇒ 旧行为 ＋ 一条读数
          // （⛔ 不替老书补拍、⛔ 不回落任何默认章数）。
          const decisionValues = readDecisionValues(project, '06')
          const decidedVolumes = isPlainObject(decisionValues) && Array.isArray(decisionValues.volumes)
            ? decisionValues.volumes
            : null
          if (decidedChapters !== null) {
            if (chapterCount !== decidedChapters) {
              return rejectSubmit('outline',
                `章节安排是 ${chapterCount} 章，与第 3 关拍板的 ${decidedChapters} 章不一致——章数是拍板即锁的架构值（${CHAPTER_COUNT_POLICY_TEXT}）。`
                + `把章数收成 ${decidedChapters} 章；确要改章数，请用户回第 3 关重拍（⛔ 机器不静默改骨架）。`)
            }
            if (decidedVolumes !== null) {
              const volumeProblems = volumeStructureProblems(decidedVolumes, decidedChapters)
              if (volumeProblems.length > 0) {
                return rejectSubmit('outline',
                  `第 3 关拍板的卷结构读不出来（${volumeProblems.length} 处）：${volumeProblems.slice(0, 3).join('；')}。`
                  + '这份值住在 工作区/决策/06.json 的 values.volumes，是人的拍板产物——改好它或回第 3 关重拍，⛔ 机器不替它编。')
              }
              for (let i = 0; i < cleaned.length; i += 1) {
                const expected = volumeNameOf(decidedVolumes, i + 1)
                const got = typeof cleaned[i].volume === 'string' ? cleaned[i].volume.trim() : ''
                if (expected === null || got === '') {
                  return rejectSubmit('outline',
                    `第${i + 1}章没有写它属于哪一卷（volume）——第 3 关拍板的卷结构把这一章划进「${expected ?? '（读不出）'}」，逐章 volume 必须等于所属分区的名字。`)
                }
                if (got !== expected) {
                  return rejectSubmit('outline',
                    `第${i + 1}章的 volume 是「${got}」，拍到的是「${expected}」——大纲每章的卷名必须等于第 3 关拍板的卷结构（工作区/决策/06.json 的 values.volumes）。`)
                }
              }
            }
          }
          // ── ADR-0067：教学点预算（读点）────────────────────────────────────────────
          // 有拍板章数 ⇒ 必须有预算件，且预算要对着**合并件的全量 title** 验并集（不受「这本书有
          // 没有转换完成的源」影响——拍过架构就说明勘察段产出过合并件）。老书没有就跳过。
          let budget = null
          if (decidedChapters !== null) {
            const hardMap = readMergedMap(project).map
            if (hardMap === null || !Array.isArray(hardMap.knowledgePoints)) {
              return rejectSubmit('outline',
                '读不出 工作区/knowledge-map.json 的 knowledgePoints——本书有第 3 关拍板的章数，教学点预算要对着合并件的全量 title 验（探查交工时机器落盘这一份）。先补探查交工，再写章节。')
            }
            const budgetRead = readTeachingPointBudget(project)
            let budgetProblem = null
            if (budgetRead.text === null) {
              budgetProblem = `这本书有第 3 关拍板的章数，却读不到 ${BUDGET_REL}——教学点预算是架构拍定后、章节安排前的强制产物（探查交工那一刻的合并件定它的全量 title）。先回第 3 关交工补上预算，再来写章节。`
            } else if (budgetRead.error !== null) {
              budgetProblem = `读不出 ${BUDGET_REL}（${budgetRead.error}）——它是机器在第 3 关交工那一刻落的件，改好或回第 3 关重交。`
            } else {
              budget = budgetRead.budget
            }
            if (budgetProblem === null) {
              // 文海拾贝：教学点预算只喂有效范围（选中簇 − 人已划掉的）；整本书照旧喂全量。
              let outlineBudgetPoints = hardMap.knowledgePoints
              if (selectionOf(readMeta(project)) === 'excerpt') {
                const selectionCollection = readCoverageCollection(project, hardMap)
                if (selectionCollection.selectionProblems.length > 0) {
                  return rejectSubmit('outline', `选材记录不成立（${selectionCollection.selectionProblems.length} 处）：${selectionCollection.selectionProblems.slice(0, 3).join('；')}。选材是文海拾贝时，教学点预算要对着有效范围（选中簇 − 人已划掉的）验。`)
                }
                outlineBudgetPoints = selectionCollection.effective
              }
              const budgetIssues = budgetProblems(budget, { chapters: decidedChapters, points: outlineBudgetPoints }, { normalizeTitle: normalizeKnowledgePointTitle, isPlainObject })
              if (budgetIssues.length > 0) {
                return rejectSubmit('outline', `教学点预算不成立（${budgetIssues.length} 处）：${budgetIssues.join('；')}——它是第 3 关交工那一刻机器落的件；回第 3 关重交，⛔ 不在这一站改它。`)
              }
            } else {
              return rejectSubmit('outline', budgetProblem)
            }
          }
          // 老书那一档：没有 `values.chapters` 也没有预算件 ⇒ 旧行为（不判规模），只留一条读数。
          // ⚠️ 演示书不记（回放按事件类型序列对拍，多一笔等于改基线）。
          if (decidedChapters === null && subMeta?.demo !== true) {
            const already = readEvents(project).some((event) => event.type === 'textbook/hint' && event.data?.kind === 'scale-budget-legacy-reading')
            if (!already) {
              appendEvent(project, 'textbook/hint', {
                kind: 'scale-budget-legacy-reading',
                text: '📊 这本书没有第 3 关拍板的章数（工作区/决策/06.json 的 values.chapters 不在），也没有教学点预算件——本次按老规矩不判规模对账（章数与预算都不拦）。',
              })
            }
          }
          // ── 2026-10 管线接线缺口那一轮 · 知识点覆盖闸门 ──
          // 证据（verification.md 第 8、11 条）：知识地图的 knowledgePoints 与骨架 points 之间
          // 没有任何机器约束，「每个知识点都要有章节认领」全靠 AI 自查或用户人眼，14 项质量门
          // 无一项触碰这两个字段。现在两头都查：知识地图里每条知识点都要在某一章的 points 里
          // 找到归属；points 里出现知识地图没有的条目同样拒——各自点名。
          // 口径按那一轮（2026-09-29 用户拍板）：**title 单键**、比对前**先规范化**
          // （去尾部括注/trim/全半角——真书 54 条里唯一的失配就是尾部括注）、id 不进比对环；
          // 口径单点在 `domain-rules.outlinePointsCoverage`（交办/闸门/界面三面同一份）。
          // 豁免出口与 chapters 交工的 scaffold-keep/other 那两格同口径：**`other`**（用户手输原因、
          // AI 调 waive）——豁免时**不放静默行**：漏了哪些照样发一条账本 hint 点名（裁决的
          // 「人话提示」那一半，用户马上要在 awaiting-outline 拍板，看得到）。
          // ⚠️ **枚举面比现实窄在哪里**：无源书的知识点清单本就是空的（关卡③交办明写骨架那一列
          // 改写「锚定的源任务或概念」），书没有转换完成的源时这门闸**没有可比对的面**，不判——
          // 凭空要求一份不存在的东西与 explore 分片那格「零片不要求」同一口径。有转换完成的源
          // 却读不出知识地图是流水线破坏（探查交工时机器必落盘这一份），当场拒并点名，不当静默放行。
          //
          // ── 2026-10 知识图那一轮：喂给这道闸门的集合 ＝「知识点 − **被剔除的**」 ──
          // ADR-0039 决策 1／2：闸门的规则、实现与豁免**一个字都不改**（下一行 `outlinePointsCoverage`
          // 照旧只比 title 单键），变的是**喂进去的那一份集合**——它来自人那份裁决产物，是人的产物。
          // ⚠️ **形状坏了是硬闸、陈旧是软读数**（spec §9 两档）：那份件读不出／不合形状 ⇒ 当场拒
          //    （⛔ 不静默当成「没有裁决」——那等于把人写的东西悄悄忽略掉）；而「键没了／title 变了」
          //    由读侧现算成 `stale`，**不进闸门**（那些条目本就不再生效，报数是界面的事）。
          // ⚠️ 副作用一处，如实记：一条被剔除的知识点若仍被写进某章 `points`，它现在**不在**喂进去的
          //    集合里 ⇒ 会走 `foreign` 那一支（「不在知识地图里」）。这是「离开判据面」的必然结果，
          //    ⛔ 不为它改闸门文案；交办正文（`engine.js` 的 outline 支）已明说「划掉的不许写进 points」。
          const outlineMeta = readMeta(project)
          if (okMaterialNumbers(outlineMeta?.sources).length > 0) {
            // 与 §9 上面那道「图上划一笔」问**同一个读侧出口** `readMergedMap`：合并件读成什么，
            // 全仓只有那一个答案（缺件／坏 JSON／数组／数字 ⇒ `map === null`）。⛔ 下面这三个条件
            // 是**覆盖闸的判据**（不只是「读没读出来」，还要求非空 `knowledgePoints`），一个字不改。
            const knowledgeMap = readMergedMap(project).map
            if (knowledgeMap === null || !Array.isArray(knowledgeMap.knowledgePoints) || knowledgeMap.knowledgePoints.length === 0) {
              return rejectSubmit('outline',
                '读不出 工作区/knowledge-map.json（文件不在、不是 JSON 或没有 knowledgePoints）：本书有转换完成的源，知识地图是知识点覆盖判定的对照面（探查交工时机器落盘这一份）。先补探查交工；确要跳过，经用户同意后豁免「其他」再交工。')
            }
            const collection = readCoverageCollection(project, knowledgeMap)
            if (collection.present && collection.problems.length > 0) {
              return rejectSubmit('outline',
                `这本书上那份人写的裁决记录（${KNOWLEDGE_MAP_EXCLUSIONS_REL}）读不出：${collection.problems.slice(0, 3).join('；')}。它是「图上划掉的那些卡」的归属处，读不出就没法知道该把哪几条从「必须覆盖」里拿出去——所以这里当场拦下。那份件是人写的：改好它的形状、或删掉它（删掉＝这一本书上没有任何裁决），再交工。`)
            }
            // 文海拾贝：大纲 points 用归一化 title 只许落在选中簇的有效范围内（簇外不要求列进“裁”）。
            if (collection.selection === 'excerpt') {
              if (collection.selectionProblems.length > 0) {
                return rejectSubmit('outline', `选材记录不成立（${collection.selectionProblems.length} 处）：${collection.selectionProblems.slice(0, 3).join('；')}。选材是文海拾贝时，大纲 points 只能落在选中簇内。`)
              }
              const scopeKeys = new Set(collection.effective.map((point) => normalizeKnowledgePointTitle(point?.title)).filter((key) => key !== ''))
              const outside = []
              cleaned.forEach((chapter, i) => {
                for (const point of chapter.points) {
                  const key = normalizeKnowledgePointTitle(point)
                  if (key !== '' && !scopeKeys.has(key)) outside.push({ chapter: i + 1, title: point })
                }
              })
              if (outside.length > 0) {
                const named = outside.slice(0, 5).map((row) => `第${row.chapter}章「${row.title}」`).join('；')
                const more = outside.length > 5 ? `……共 ${outside.length} 处` : ''
                return rejectSubmit('outline', `文海拾贝选材：大纲 points 里出现了选中簇外的知识点：${named}${more}。选材是文海拾贝时，points 用归一化 title 只许落在选中簇的有效范围（选中簇 − 人已划掉的）内；簇外知识点不要求列进“裁”，把它们从 points 里拿掉再交工。`)
              }
            }
            // 覆盖闸只认必教集（ADR-0067 决策 7）：`required ∩ effective`——被剔除的不再要求。
            let requiredTitles
            if (budget !== null && decidedChapters !== null) {
              const effectiveKeys = new Set(collection.effective
                .map((point) => normalizeKnowledgePointTitle(point?.title))
                .filter((key) => key !== ''))
              const required = budget.required.map((row) => row.title)
              requiredTitles = required.filter((title) => effectiveKeys.has(normalizeKnowledgePointTitle(title)))
              const ineffective = required.length - requiredTitles.length
              if (ineffective > 0) {
                appendEvent(project, 'textbook/hint', {
                  kind: 'scale-budget-ineffective-reading',
                  count: ineffective,
                  text: `📊 预算里 ${ineffective} 条必教知识点已被你在图上剔除——它们不再要求章节认领（覆盖闸只认「必教 ∩ 有效」）；备查与裁掉的那些也不要求。`,
                })
              }
            }
            const coverage = outlinePointsCoverage(collection.effective, cleaned, requiredTitles)
            // ── 未认领的点先过**逐点豁免**这一关 ────────────────────────
            // 旧形状：`otherWaiverFor(project, '知识点覆盖齐全')` 为真就**整句放行**——于是书级那条
            // 记录（`scope.chapter: null` ＋ 散文里写 5 个点）一票放行全部未认领点，覆盖闸门带着
            // 豁免报绿，而「哪 5 条被放弃」机器一件都不知道（真书 143 承诺 / 138 实写就是这么来的）。
            // 今天：**只有 `waivedPoints[]` 里逐条点名的点**才放行；没点名的照旧 400 并点名。
            // ⛔ 书级一刀切没有第二份实现——`waivedPointSet` 只读点名清单，散文（`userNote`）只作放行必要条件。
            const unclaimedSplit = splitWaivedPoints(project, '知识点覆盖齐全', coverage.unclaimed)
            const coverageMisses = [
              ...unclaimedSplit.kept.map((t) => `知识点「${t}」还没有任何一章认领`),
              ...coverage.foreign.map((f) => `第${f.chapter}章 points 里的「${f.title}」不在知识地图里`),
            ]
            if (coverageMisses.length > 0) {
              const named = coverageMisses.slice(0, 5).join('；')
              const more = coverageMisses.length > 5 ? `……共 ${coverageMisses.length} 处` : ''
              return rejectSubmit('outline',
                `知识点覆盖不完整：${named}${more}。知识地图里每条知识点都要在某一章的 points 里找到归属，points 也不能写知识地图没有的条目（title 口径，比对前机器先规范化：去尾部括注/trim/全半角）。把漏的认领进章节、或删掉地图外的条目再交工；确要这本不写其中某几条，经用户明确同意后让 AI 调 waive（item=other、scope.check=「知识点覆盖齐全」、waivedPoints 逐条点名那几条的 title）再交工——豁免**只放行点名的点**。`)
            }
            if (unclaimedSplit.waived.length > 0) {
              appendEvent(project, 'textbook/hint', {
                kind: 'coverage-waived-points',
                text: `⚠️ 按你的逐点豁免放行「知识点覆盖齐全」：这 ${unclaimedSplit.waived.length} 条知识点没有章节认领，`
                  + `是你点名放弃的——「${unclaimedSplit.waived.join('」「')}」。它们不会出现在任何一章正文里，`
                  + '后续派章时记得交代去向（要讲它们就收回豁免）。',
              })
            }
            // ⚠️ `otherWaiverFor(project, '知识点覆盖齐全')` 这个读取点在本跳**已删**：书级一刀切
            // 放行是本票要收掉的那一半。单章那两个覆盖读取点（缺覆盖 / 写进已划掉的点）走同一份
            // 逐点判据（见下面 `case 'chapters'`），⛔ 各写一份 `filter` 就是第二份「怎么算被点名」。
            // ── 章骨架那一轮：交上来的 outline 与图序的**非阻断读数** ──────────────
            // 只在「有图 ＋ 覆盖闸已放行」之后算：被别的判据打回的这次交工没资格留读数。
            // ⛔ 不拒收、⛔ 不改骨架：`cleaned` 已经定稿，这里只读它。
            const ordered = knowledgeOrderFromCoverage(collection, cleaned)
            // 空卡表不冒充「对过账」：没有图序时那条 0 处读数是空转。
            if (ordered !== null && ordered.status !== 'empty') {
              submittedOrderFields = orderReadingFieldsOf(ordered.readings)
            }
          }
          // ── 2026-12 组合形态那一轮（`spec.md` D2／D3／D5／D7／D8）：站 7 交工收组合 ──────────────
          // 组合在**人跑**时是必填格（老书不会再交一次 outline，
          // 所以不需要额外的兼容分支——⛔ 不拿日期／版本号当豁免判据）。交了就必须是**好形状**：
          //   · `values.boards` 必填且非空（D7：靠必填，⛔ 不靠日期）；
          //   · 六条判据（覆盖／预算／去重／理由／id／schema）全部走 `compositionProblems`——
          //     ⛔ 本文件不另写一套判据，只把问题清单折成 400 并**逐条点名**（哪条底线／哪章／哪张卡）；
          //   · 通过之后**渲染**（D8：派生件，可重算）并把 `cardHash` 钉进 07 的 values。
          // ⚠️ 下面这段「交上来的 values」校验放在所有既有拒收分支之后：被别的判据（值写坏了／渲染不出来）
          // 打回的这次交工不该留下 07／渲染件。
          // ── **交工边界只认 `values`，⛔ 不设 AFK 豁免** ─────────────────
          // AFK 开着也**不是**「可以先收下、再把组合延后补」：这次交工照样 400，07 不许留「延后」
          // 那类事实格。**交工被拒 ≠ 组合没定**：缺 `values` 这一支里，AFK 开着时机器先复用选卡回路
          // 把组合取到（派 pattern-select → 验六条），过了就落盘（07 的 values ＋ 渲染件），这次交工仍按
          // 缺 values 拒收——主笔带机器写好的那份重交；两路都不过才停 AFK（⛔ 不是因为缺 values 就悄悄停）。
          // D15「不因选卡停下」由**收下之前**这一跳满足。
          if (body.values === undefined) {
            if (afkOn(subMeta)) {
              const collected = await collectOutlineComposition(ctx, project, subMeta, actChapters, {
                // 这次交工没被收下 ⇒ 没有「有稿可拍」的那一档，落普通态（⛔ 不假装 awaiting-outline）。
                stopShape: AFK_STOP_SHAPE.IDLE,
                // 这一支**不停 AFK**（交工本身 400，书还在自动跑）⇒ 派单没成立时那句 hint ⛔ 不许说「停住」。
                fromSubmit: true,
              })
              // 取到了就落盘（07 的 values ＋ 渲染件）：主笔带 values 重交时用的就是这份；⛔ 本次仍 400。
              // 落完另起一处 hint 告知人「组合已补好、带这份 values 重交」——⛔ 不把这句话抽成参数／常量：
              // 账本产物字段表（`docs/协作模型.md` 表 B）的锚点必须是这次 `appendEvent` 里的**字面正文**。
              if (collected?.from === 'dispatch') {
                saveOutlineComposition(project, collected.composition)
                appendEvent(project, 'textbook/hint', {
                  text: '这次交工没带 values，机器已经把组合补上了：决策/07.json 与 工作区/章节形态.md 已写好，带这份 values 重交即可。',
                })
              }
            }
            return rejectSubmit('outline',
              '这次交工没带章节形态组合：交工前派 pattern-select 拿四格 values（boards／perChapter／rejected／cardHash）再交工；'
              + '⛔ 不收散文、⛔ 别自己编组合。')
          }
          if (!isPlainObject(body.values)) {
            return rejectSubmit('outline',
              `章节形态组合 values 得是对象（{boards, perChapter, rejected, cardHash?}），收到的是 ${describeRawValue(body.values)}。`)
          }
          {
            // ⚠️ 判据与渲染只走 `prepareOutlineComposition`（AFK 选卡回路
            // 吃的是同一份实现）：本文件只负责把问题清单折成 400 并逐条点名，⛔ 不另写判据。
            const prepared = prepareOutlineComposition(project, body.values)
            if (!prepared.ok) {
              const named = prepared.problems.map((problem) => `${problem.where}：${problem.detail}`).join('；')
              if (prepared.stage === 'render') {
                return rejectSubmit('outline', `章节形态渲染不出来（${prepared.problems.length} 处）：${named}`)
              }
              return rejectSubmit('outline',
                `章节形态组合写坏了（${prepared.problems.length} 处）：${named}。`
                + '改的是 values 那四格（boards 全书基线／perChapter 每章块表／rejected 每张没选的卡一句理由／cardHash 可交可不交，机器会按卡正文现算）；'
                + '每章 ≤6 块、每块 ≤300 字符；覆盖 I1–I6＋H1＋H2（H3 书级豁免）。')
            }
            compositionToSave = prepared.composition
          }
          // ⑤ goldChapter：越界/非法静默回落 1 并清空理由——回落与「理由没收」都告知；
          // 理由超长被截（当时点名的第 5-8 处）只在理由真的被用上时记「截断」（被丢弃时记在⑤里）。
          const rawGold = body.goldChapter
          const goldNum = Number(rawGold)
          const goldReason = textCoerced(body.goldChapterReason, CHAPTER_SIDE_REASON_MAX)
          const goldValid = Number.isSafeInteger(goldNum) && goldNum >= 1 && goldNum <= cleaned.length
          if (!goldValid) {
            const why = rawGold === undefined || rawGold === null
              ? '没交建议范例章'
              : `建议范例章 ${describeRawValue(rawGold)} 越界（共 ${cleaned.length} 章）`
            const reasonGiven = body.goldChapterReason !== undefined && body.goldChapterReason !== null
              && String(body.goldChapterReason).trim() !== ''
            machineEdits.push({
              chapter: null,
              field: 'goldChapter',
              detail: `${why}，机器回落第 1 章${reasonGiven ? '；交来的理由没有收' : ''}`,
            })
          } else if (typeof body.goldChapterReason === 'string' && body.goldChapterReason.length > CHAPTER_SIDE_REASON_MAX) {
            machineEdits.push({ chapter: null, field: 'goldChapterReason', detail: `范例章理由 ${body.goldChapterReason.length} 字超过 ${CHAPTER_SIDE_REASON_MAX} 字上限，机器截到 ${CHAPTER_SIDE_REASON_MAX} 字` })
          }
          // ── 写前读旧件 ────────────────────────────────
          // 这份文件是机器落的 JSON（站卡同票改了口径），但盘上可能已有主笔按旧卡面手写进去的键。
          // 旧件是 JSON 对象 ⇒ 合并、保留未知键（P1：机器只补缺，不覆盖）；不是 ⇒ 当场 409，
          // ⛔ 不写盘、原文一个字不动。拒收形状照 `工作区/knowledge-map-exclusions.json` 那条 409。
          const outlineFile = outlinePath(project)
          let outlineToWrite = { chapters: cleaned }
          if (existsSync(outlineFile)) {
            const oldOutline = readOutlineJsonIfReadable(outlineFile)
            if (!isPlainObject(oldOutline)) {
              return reject(409, `这本书的章节安排（${outlineRel(contract(project) ?? 'legacy')}）读不出：它不是 JSON 对象。这份文件是 JSON，机器不覆盖它——请先自己备份，再把这份文件改好（怎么处置由你决定，机器不会替你删它）后交工。`)
            }
            outlineToWrite = { ...oldOutline, chapters: cleaned }
          }
          updateMeta(project, (state) => {
            if (goldValid) {
              state.goldChapter = goldNum
              state.goldChapterReason = goldReason
            } else {
              state.goldChapter = 1
              state.goldChapterReason = ''
            }
            state.outline = { chapters: cleaned }
            // 章数这一刻定下来 ⇒ 章级流水线按章数铺满 `null`
            // （`null` ＝「这一章还没上报」，不是「没有这一章」）。真机九章的书原来只有 4 格。
            ensureChapterPipelineSize(state, cleaned.length)
            // **这次交工真放弃了哪几条**（按章记），供面板读「豁免放弃 M」。
            // 为什么要有这一格：豁免记录是「人点了名」的**授权**，但它未必带章号（书级记录 + 只给 title
            // 时机器根本推不出这个点归哪一章）；而「本章的 points 里少了哪几条」这件事，只有**交工那一刻**
            // 机器才知道——所以把**结果**记下来，而不是让面板去猜授权里的章号。
            // 每次 outline 交工按本次重算（不是累加）：旧一轮放弃、这一轮没放弃的点不该留在屏上。
            state.waivedPointDrops = waivedDrops.map((drop) => ({ chapter: drop.chapter, points: drop.dropped }))
            state.pendingStage = null
            state.pendingGate = null
          })
          // ⚠️ 这个文件**内容是 JSON**：所以
          // `domain-rules.productOpenMode` 判它 `'inline'`、不开右栏预览——与 `工作区/audit-NN.md`
          // 同一条理由。人读形态：章节安排确认卡（拍板前就在屏上）与阶段页第 3 阶段的就地折叠
          // 清单（`chapters-map.foldOutline`）。演示模式（`engine.js` 那一行）落同一份 JSON，口径相同。
          writeDeliverableFile(project, 'outline', JSON.stringify(outlineToWrite, null, 2))
          // 好形状 ⇒ 写 `决策/07.json` 的 `values` ＋ 渲染 `工作区/章节形态.md`（2026-12 那一轮起
          // 这是**唯一**一条把组合写进 07 的交工路径：缺 values 的那一次根本不走到这里）。
          // ⚠️ 写在 outline 落盘之后、账本那笔之前：交工成功回包里两份件都已经在盘上。
          if (compositionToSave !== null) saveOutlineComposition(project, compositionToSave)
          appendEvent(project, 'textbook/agent-end', { label: '整理章节骨架', outcome: 'ok', ...artifactDataForStage('outline', null, 1, project) }, undefined, 'agent')
          // ── 章骨架那一轮：图序与交上来的 outline 的**非阻断读数** ──────────────────
          // 体例照 `scale-budget-legacy-reading`：只记一条、只报数、⛔ 不拒收、⛔ 不进任何 400、⛔ 不改覆盖闸。
          // 一致时也记一条「0 处」（防空跑：不能只有不一致才记账）；每次成功交工各一条（数相同也不吞）。
          if (submittedOrderFields !== null) {
            // 每次**成功交工**各记一条（含 0 处）：⛔ 不因为「上一次也是这个数」就不记——
            // 用户可能换了一版顺序而带出的四个数恰好相同，那一次也该留下读数。
            appendEvent(project, 'textbook/hint', {
              kind: 'outline-order-reading',
              ...submittedOrderFields,
              text: `📊 章节安排与图序对账（非阻断）：交上来的 outline 与按图排出的先后有 `
                + `${submittedOrderFields.outlineVsGraph} 处不一致——端点没被任何章认领的**前置边** `
                + `${submittedOrderFields.unresolvedPrereq === null ? '—' : submittedOrderFields.unresolvedPrereq} 条、`
                + `端点不在卡表的前置边 ${submittedOrderFields.danglingPrereq} 条、`
                + `没有前置入边的卡 ${submittedOrderFields.noInEdge} 张、`
                + `完全孤立的卡 ${submittedOrderFields.isolated} 张。已按你交的 outline 继续，不拒收、不改骨架。`,
            })
          }
          // 机器改写了交上来的骨架就发一条账本 hint——用户马上要在 awaiting-outline 拍板，
          // 提示就落在这之前（豁免 outline-skip 时用户不过目，但交工回包里照样带全量 machineEdits）。
          if (machineEdits.length > 0) {
            appendEvent(project, 'textbook/hint', {
              text: `机器改写了交上来的骨架，请过目再确认：${machineEdits.map(renderMachineEdit).join('；')}`,
            })
          }
          // **被豁免放弃的点不静默**——哪一章放弃了哪几条，逐条点名落账。
          // 它与上面那条「机器改写了」分开：豁免不是机器改写（人点的名），所以不进 `machineEdits`；
          // 但它必须**看得见**：用户下一屏就在拍板，读者最终读到的书里也不会有这几条。
          for (const drop of waivedDrops) {
            appendEvent(project, 'textbook/hint', {
              kind: 'points-waived-drop',
              chapter: drop.chapter,
              dropped: drop.dropped,
              text: `⚠️ 第${drop.chapter}章「${drop.title}」按你的逐点豁免放弃了 ${drop.dropped.length} 条知识点`
                + `（它们不会出现在这一章正文里）：「${drop.dropped.join('」「')}」。`
                + `每章预算 ${OUTLINE_POINTS_MAX} 条（ADR-0067）；要讲它们就收回豁免（waive-revoke）。`,
            })
          }
          if (waived(project, 'outline-skip')) {
            advance(project, 3, 4)
            void kick(ctx, project)
          } else {
            updateMeta(project, (state) => { state.status = 'awaiting-outline' })
            appendEvent(project, 'textbook/hint', {
              text: '📐 章节安排出来了，请在工作台查看：满意点「✅ 通过」，不满意点「🔁 提改进方向」让 AI 修订。',
            })
            // ── 2026-12 组合形态那一轮：站 7 交工之后 AFK 要能自己接着走 ─────────────────────────
            // 与 `explore`／`gate`／`gold` 那三支同一形状：AFK 代拍只在 `runLoop` 的检查点被叫到，
            // 而主笔走 HTTP 交工之后没有第二只手把循环推起来。没有这一下，站 7 交工之后
            // `awaiting-outline` 上**没人叫**机器去补组合（票面：站 7 交工后自动派 `pattern-select`）。
            // ⚠️ AFK 关着时它是纯 no-op（检查点 A 有 `afkOn` 守卫，随后在 `awaiting-outline` 上早退）。
            void kick(ctx, project)
          }
          return accept({ project, stage: 'outline', chapters: cleaned.length, machineEdits })
        }
        case 'gold': {
          const gN = goldN(subMeta)
          const auditName = goldAuditName(gN)
          // 审计矩阵实际用的章节安排落点（新书两份都在时点名写的是哪一份），进交工回执。
          let goldOutlineFile = null
          // 本阶段 must 包的「依据」——没报／报错 id／坏 quote／重复 id 一律拒收。
          const goldUsesProblem = submitUsesProblem(project, subMeta, 'gold-writing', submittedUses)
          if (goldUsesProblem !== null) return rejectSubmit('gold', goldUsesProblem)
          // 范例章同样按派单那一版比对（这一档也是写作面，同一把尺子）。
          const staleGoldChapterForm = chapterFormStaleProblem(project, gN)
          if (staleGoldChapterForm !== null) return rejectSubmit('gold', staleGoldChapterForm)
          // ── 写作规范里的指针：悬空与自指都在交工前拒收 ─────────────
          // 病：第 2 项被规定成「只写一句指针」，指针指向的 `工作区/章节形态.md` 可以从来不存在；
          // 写手把指针改成本节自指（「见本规范第 2 项」）之后悬空就消失了。**改指向 ≠ 补正文。**
          // ⚠️ 位置在 `verifyChapterAtSubmit` **之前**：坏指针的 400 要先于「章没拼好」出现。
          // 三件确认存在那道闸在下面——style-spec 还没落盘时这里读不到内容、不判这一项
          //（由下面 `missing` 那道点名）⇒ 不在这里另写一份「文件在不在」的判据。
          const styleSpecPath = workFile(project, 'style-spec.md')
          const styleSpecText = existsSync(styleSpecPath) ? readFileSync(styleSpecPath, 'utf8') : ''
          // 指针里的文件名怎么落到盘上：**裸名**走 `workFile()`（`工作区/<名>`），**带目录**的按
          // 书夹相对路径解析（`bookRelOnDisk()`，老书兜底同族）——⛔ 本文件不拼第二份书夹路径表。
          // 解析抛错按「不在」处理：扫描器不抛，一次坏路径不该把交工打成 500。
          const styleSpecPointerTargetExists = (ref) => {
            const rel = typeof ref === 'string' ? ref.trim() : ''
            if (rel === '') return false
            try {
              return existsSync(rel.includes('/') ? bookRelOnDisk(project, rel) : workFile(project, rel))
            } catch {
              return false
            }
          }
          const styleSpecPointerFindings = scanStyleSpecPointers(styleSpecText, { exists: styleSpecPointerTargetExists })
          const missingPointers = styleSpecPointerFindings.filter((entry) => entry.kind === 'missing')
          if (missingPointers.length > 0) {
            return rejectSubmit('gold', '写作规范里的指针指向书夹里没有的文件：'
              + missingPointers.map((entry) => `第 ${entry.line} 行：指向 \`${entry.ref}\`，书夹里没有这一份`).join('；'))
          }
          const selfReferencePointers = styleSpecPointerFindings.filter((entry) => entry.kind === 'self-reference')
          if (selfReferencePointers.length > 0) {
            return rejectSubmit('gold', '写作规范第 2 项没有点名书夹里的章形态件。'
              + '改指向不算补文件：第 2 项要点名书夹里的「章节形态.md」（或写「章形态件」），且它必须真的存在；'
              + '写成「见本规范第 N 项」不改变形态正文仍然缺件这件事。')
          }
          // 范例章正文与普通章同口径——**由机器从分片拼**，机器是唯一写者。
          // 交工这一格验的是「盘上那份正文就是那几片分片的拼装件」；机器还没拼过（文件不在）时它补拼。
          // ⚠️ demo 书不受这一格约束：演示通道**不派真小助手**，那一章的正文本来就由机器写
          // （`demoWriteChapters` / `runPhase4` 的演示支），「同一文件多写者」在那里结构上不存在。
          if (subMeta.demo !== true) {
            const assembled = verifyChapterAtSubmit(project, gN)
            if (assembled.status !== 'ok') {
              return rejectSubmit('gold', chapterAssemblyReject(assembled, gN))
            }
          }
          // ⚠️ 这三个名字**都是基名**（`workFile` 自己拼 `工作区/`，喂相对路径会变成 `工作区/工作区/…`），
          // 而且它们还要原样进 `missing.join('、')` 那句人话——同一条消息里三个词得是同一族。
          // 章正文按**签名**落（新契约在 `书稿/`），另两件仍在工作区根。
          const chapterContract = contract(project) ?? 'legacy'
          const missing = [
            { name: chapterName(gN, chapterContract), target: chapterAbsPath(project, gN) },
            { name: 'style-spec.md', target: workFile(project, 'style-spec.md') },
            { name: auditName, target: workFile(project, auditName) },
          ].filter(({ target }) => !existsSync(target) || readFileSync(target, 'utf8').trim() === '').map(({ name }) => name)
          if (missing.length > 0) {
            return rejectSubmit('gold', `范例章文件缺失或为空：${missing.join('、')}`)
          }
          // style-spec 节标题软验：写作规范十九项契约要求节标题齐全，缺了就拦下让 AI 补全。
          // ⚠️ 那一轮已知失效路径：这是**软验**（查节标题在不在），**不查列表内容合不合理**——
          // AI 写一个 30 字的长标题照样过。所以「宽声明 → 误报 → 用户 waive 一次 → 硬编码地板被永久关掉」
          // 这条路径没有被机器堵死，处置写在那一轮的 `## Comments`（人工边界）。
          // 这一格**不再有 demo 守卫**——演示书的 `style-spec.md` 从此
          // 由演示支按同一套形制产出（五节标题在场、逐节有正文），所以「演示书那份额外放行」的理由不成立了；
          // 判定与那份节标题表**都搬进了 `domain-rules`**（`styleSpecMissingSections`），
          // 真书这一跳与演示支写盘之后（`engine.js` 的 `runPhase4`）**共用同一份**。
          // ⚠️ 那五个词的来历（搬走了、别丢）：第四项「脚手架标题列表」由后来的一轮加（否则「AI 被要求写」
          // 与「机器查它写了」之间还是同一根断线）；第五项「多源同级声明」由那一轮加，同一轮把契约第 17 项
          // 改成**无条件节**（单源书也要写「本书无并行权威源，不存在同级冲突」）——两步必须同时落，
          // 只加表不改契约就是把一条合规行为判成违规。词形对账（契约源文 ↔ 那份表）在
          // `test-scaffold-declaration.mjs`，⛔ 不在这里或那里硬编码第二份词表。
          // 同一份正文上面已经读过一次（指针扫描要用）；三件非空那道闸刚过 ⇒ 这里不再读第二遍。
          const spec = styleSpecText
          // ── 体式唯一权威那一轮：写作规范 frontmatter 的 `form:` 与 `values.form` 对账 ─────────
          // 位置在「缺节标题」之前：frontmatter 是这一份文件的头部契约，缺了它先点名它（与
          // style-spec 三件存在性那道闸同一层）。老书旁路见 `styleSpecFormProblem()` 的注释。
          const styleSpecFormIssue = styleSpecFormProblem(spec, formGuideReading(project).slug)
          if (styleSpecFormIssue !== null) {
            return rejectSubmit('gold', styleSpecFormIssue)
          }
          const missingSections = styleSpecMissingSections(spec, formGuideReading(project))
          if (missingSections.length > 0) {
            return rejectSubmit('gold', `style-spec 缺节标题：${missingSections.join('、')}（写作规范十九项契约见任务说明）`)
          }
          // ── 范例章交工也要过 G3′（**同一把尺子**，`eval-chain/15` 的 A 半）──────────────
          // 病：G3′ 的唯一调用点原来是下面 `case 'chapters'` 那一跳，而范例章被 `chapterDone`
          // 过滤出 `remaining`、自己交工时从不过闸 ⇒ 锚里带着 `### Definition:`／`**读题**：…`
          // 进了写作派单（「先读它，作为『这书长什么样』的锚」），每章照着写、再被逐章打回。
          // 这里调**同一份** `chapterHandbookReading()`（同一份声明面、同一个判据本体），
          // 只取 G3′ 那一半：G1′（教学区在场且位置一致）不在这跳加，本票不扩它的射程。
          // 豁免与逐章同形（`other` 点名「正文没有板块表外的块头」＋ 范例章章号），放行时落一条 hint。
          if (subMeta.demo !== true) {
            const goldHandbook = chapterHandbookReading(project, readFileSync(chapterAbsPath(project, gN), 'utf8'), subMeta)
            const goldBlockHeads = goldHandbook.problems.filter((problem) => problem.code === 'G3')
            if (goldBlockHeads.length > 0
              && !otherWaiverFor(project, '正文没有板块表外的块头', gN)) {
              return rejectSubmit('gold', `第${gN}章（范例章）章末带读手册没过（${chapterRel(gN, chapterContract)}）：`
                + `${goldBlockHeads.map((problem) => `${problem.name}——${problem.message}`).join('；')} `
                + '范例章是每章照抄的锚，它过闸之后才进写作派单：先把这几行改到过闸再交工；'
                + `确因本书设计不适用，经用户同意后让 AI 调 waive（item=other、scope.check=正文没有板块表外的块头、章号 ${gN}）再交工。`)
            }
            if (goldBlockHeads.length > 0) {
              appendEvent(project, 'textbook/hint', {
                text: `⚠️ 第${gN}章（范例章）按你的豁免放行章末带读手册「正文没有板块表外的块头」。`,
              })
            }
          }
          // 干净审计（真实模式）：范例章交工前 audit 必须带机器可逐条核对的文档矩阵（必读清单逐份摘录原文），
          // 且 `passed === true`（(e)：范例章与普通章同口径，`audit-skip` 豁免可跳过 passed 判定；
          // `gold-skip` 跳过的是「等用户拍板」，不是验货豁免）。判据与报错跟写入侧 `audit-submit` 共用同一份。
          if (subMeta.demo !== true) {
            const auditText = readFileSync(workFile(project, auditName), 'utf8')
            const verdict = checkGoldAudit(project, gN, auditText)
            if (verdict.error !== null) {
              return rejectSubmit('gold', verdict.error)
            }
            // 回执点名章节安排用的是哪一代落点（与写入侧 `audit-submit` 同一份读数）。
            goldOutlineFile = verdict.outlineFile ?? null
          }
          // 小说体裁的**章级判决书**（金标准章也是章，走同一份信封判据）。
          // 判据是纯函数（`audit-verdict.js`）；这里只读盘、接既有 `rejectSubmit` 语义。
          // `audit-skip` 与演示书与本章其余验货同口径跳过（用户已同意「不要求独立审查」）。
          let goldNovelLineDrift = 0
          if (subMeta.demo !== true && !waived(project, 'audit-skip')) {
            const novelVerdict = novelAuditVerdictGate(project, 'chapter', gN, (reason) => rejectSubmit('gold', reason))
            if (novelVerdict.rejected !== null) return novelVerdict.rejected
            goldNovelLineDrift = novelVerdict.lineDrift
          }
          let handledThisRound = 0
          updateMeta(project, (state) => {
            state.pendingStage = null
            state.pendingGate = null
            state.status = 'awaiting-gold'
            delete state.goldRedoNote // 重做意见只对本轮生效
            // style-spec 指纹定格（Q9）：终检交工时对账，spec 变了而报告未声明 → 打回（契约修改必须留痕）。
            // 这里**有意不落账**——「该定格而没有定格」那一笔的唯一写入点是
            // `engine.js` 的 `noteStyleSpecUnfrozen`（**定稿那一刻**）。挂在这个 catch 上会漏掉票题点名的场景：
            // 展示期直接定稿时**这一跳根本没走过**，catch 一次都不会响；而同一个请求此前已经要求这份文件
            // 存在且非空、并为节标题读过它一遍，真盘面上「读不到」极难成立（那一支仍归同一个函数）。
            try { state.styleSpecHash = specFingerprint(project) } catch { /* spec 读不到时不记账（后续对账跳过） */ }
            if (Array.isArray(state.goldOpinions)) {
              for (const o of state.goldOpinions) if (o.status === 'sent') o.status = 'applied'
            }
            // 交工提示带上**本轮处置**——第一稿与第 N 次修订落同一句，
            // 用户拿不到"你这轮提的意见已经落到新版里了"的任何信号。数的是**本轮真被交办出去的**
            // 那些（sent → applied 这一批），与状态迁移同源、不另记一份账。
            handledThisRound = (subMeta.goldOpinions ?? []).filter((o) => o.status === 'sent').length
          })
          const goldArtifact = artifactDataForChapter(gN, project)
          appendEvent(project, 'textbook/agent-end', { label: '最佳范例章', outcome: 'ok', path: goldArtifact.path, chapter: goldArtifact.chapter }, undefined, 'agent')
          // 当时④（Answer 第 4 条）：补 `gold-skip` 的读取点——与既有 gate-skip/outline-skip/
          // audit-skip 同构，语义就是「跳过一道已存在的用户确认闸门」（「最佳范例章确认」），
          // 不是新能力、也没有放松任何判据。豁免须由主笔 AI 先得到用户明确同意才调（waive 动作自身的约束）。
          // 金标准定稿沉淀**照走**：意见转风格线 + 记 goldSealed + 落 gold-seal 事件，只跳过「等用户拍板」
          // 那一步（sealGoldStandard 与 gold-approve 共用同一份沉淀逻辑）。
          if (waived(project, 'gold-skip')) {
            sealGoldStandard(project)
            appendEvent(project, 'textbook/hint', { text: '✅ 你已同意跳过范例章确认：范例章照旧定稿沉淀，直接开始写全书。' })
            advance(project, 4, 5)
            void kick(ctx, project)
            return accept({ project, stage: 'gold', skipped: 'gold-confirm' })
          }
          appendEvent(project, 'textbook/hint', {
            text: handledThisRound > 0
              ? `📖 最佳范例章改好了（本轮照着改了 ${handledThisRound} 条意见），请在工作台查看：满意点「✅ 满意，继续写全书」，不满意点「❌ 重写」。`
              : '📖 最佳范例章写好了，请在工作台查看：满意点「✅ 满意，继续写全书」，不满意点「❌ 重写」。',
          })
          // ── 无人值守 trial 那一轮 · **交工之后状态机要自己往前走** ────────────────────────
          // 病：`stage-submit(gold)` 置完 `awaiting-gold` 就 `accept`，与 explore／gate／outline／
          // final 不同没有补 `kick` ⇒ AFK 开着也停在站 8/9 等人再开一次。AFK 关着时它是纯 no-op
          // （`runLoop` 的检查点 A 有 `afkOn` 守卫、随后在 `awaiting-gold` 上早退），行为不变。
          void kick(ctx, project)
          return accept({
            project,
            stage: 'gold',
            ...(goldNovelLineDrift > 0 ? { novelAuditLineDrift: goldNovelLineDrift } : {}),
            ...(goldOutlineFile === null ? {} : { outlineFile: goldOutlineFile }),
          })
        }
        case 'chapters': {
          const chapters = subMeta.outline?.chapters ?? []
          const n = Number(body.chapter)
          if (!Number.isSafeInteger(n) || n < 1 || n > chapters.length) {
            return reject(400, 'chapter 参数不合法（需要第几章的编号）')
          }
          // 本阶段 must 包的「依据」（与派单共用 `selectPacks()` 的选择）。
          // 放在章节号形状闸之后、产物验货之前：must 缺报是交工内容不齐，不是请求形状错。
          const chapterUsesProblem = submitUsesProblem(project, subMeta, 'writing', submittedUses)
          if (chapterUsesProblem !== null) return rejectSubmit('chapters', chapterUsesProblem)
          // 2026-12 组合形态那一轮（`spec.md` D10）：这一章照的那份章节形态过期了没有。
          // 派单时钉了 hash、这里现算一次（同一个渲染器）；不一致 ⇒ 400 点名「规范过期，重领 brief」。
          // ⚠️ 只在这一跳比对——写作中途一个字节都不拦（`chapterFormStaleProblem()` 的注释写了三种不拦的情形）。
          const staleChapterForm = chapterFormStaleProblem(project, n)
          if (staleChapterForm !== null) return rejectSubmit('chapters', staleChapterForm)
          const { chapterPath, auditPath } = chapterArtifacts(project, n)
          // 走查 A10 的裁决：**机器是章正文的唯一写者**。
          // 判据不是「文件在不在」（那是**单写者假设**：两个写者先后落盘之后，只要终态齐全它就绿），
          // 而是「盘上那份正文就是这几片分片的拼装件」——分片是子助手的产品、正文是机器的派生件。
          // 三条路各有各的话：① 一片分片都没有 ⇒ 有人（老协议里就是执笔小助手）直写了正文，拒收；
          // ② 盘上那份与拼装件不一致 ⇒ 机器之外有人在写这份文件（同一文件多写者），拒收、**不覆盖**；
          // ③ 机器还没拼过（文件不在）⇒ 机器当场补拼（它本来就是唯一写者）。
          // ⚠️ demo 书不受这一格约束（演示通道不派真小助手，正文本来就由机器写）——判据一个字没放宽。
          if (subMeta.demo !== true) {
            const assembled = verifyChapterAtSubmit(project, n)
            if (assembled.status !== 'ok') {
              return rejectSubmit('chapters', chapterAssemblyReject(assembled, n))
            }
          }
          // 这一格原先在真书上**是死代码**——`verifyChapterAtSubmit`
          // 已经先拒了「一片分片都没有」与「正文字面为空」，走到这里时 `chapterPath` 必然非空。
          // 收成**只给演示书**那一支（演示通道不派小助手、上面那道拼装判据整条跳过）：它是演示
          // 正文的兜底，不再冒充真书的第二道判据。
          if (subMeta.demo === true && (!existsSync(chapterPath) || readFileSync(chapterPath, 'utf8').trim() === '')) {
            // ⚠️ 报错文案里给的是**书夹相对路径**（上面 `chapterPath` 是绝对路径，进人话不合适）
            // ⇒ 那一族取 `chapterRel`，与 `:607` 落账的 `path` 逐字同一形状。
            return rejectSubmit('chapters', `第${n}章正文缺失或为空：${chapterRel(n, contract(project) ?? 'legacy')}`)
          }
          if (!existsSync(auditPath)) {
            return rejectSubmit('chapters', `第${n}章缺少自查记录：${auditRel(n)}`)
          }
          // 章审计机器验货（2026-08-27 用户拍板 Q4'；本轮收口）：
          // **单一裁决点** `chapterAuditGateProblem()`——`auditVerdict()` 把「报告里 错误／警告 的
          // open ∪ 跨轮账同一档的 open」算一次，形状问题与「未处置 N 条」都在那一句里；
          // ⛔ 本跳不再自己读第二套。
          // `audit-skip` 只跳过「passed 是否清零」这一条（形状照拦），所以传 `skipPassed`。
          if (subMeta.demo !== true) {
            const gateProblem = chapterAuditGateProblem(project, n, { skipPassed: waived(project, 'audit-skip') })
            if (gateProblem !== null) return rejectSubmit('chapters', gateProblem)
          }
          // 小说体裁的**章级判决书**（与金标准章共用同一份信封判据）。
          // 放在既有 `audit-NN.md` 那道闸之后：先确认审计过没过，再核对它交回的判决书形状齐不齐。
          let chapterNovelLineDrift = 0
          if (subMeta.demo !== true && !waived(project, 'audit-skip')) {
            const novelVerdict = novelAuditVerdictGate(project, 'chapter', n, (reason) => rejectSubmit('chapters', reason))
            if (novelVerdict.rejected !== null) return novelVerdict.rejected
            chapterNovelLineDrift = novelVerdict.lineDrift
          }
          // 章末「边界」槽。判定本体 `chapterBoundaryProblem` 与合并前
          // 那一跳**同一份函数**；旧书签名（`novelExtrasScope` 回 null）与演示书整段跳过，⛔ 不追溯。
          const chapterBoundaryScope = subMeta.demo !== true ? novelExtrasScope(project) : null
          if (chapterBoundaryScope !== null) {
            const boundary = chapterBoundaryProblem(readFileSync(chapterPath, 'utf8'))
            if (boundary !== null) {
              return rejectSubmit('chapters', boundaryRejectReason(chapterBoundaryScope, n, boundary))
            }
          }
          // 前置验货（检查点前置）：单章阶段就查脚手架残留与练习/答案，不让问题流到合并后。
          // demo 书走旧通道不受此约束；scaffold-keep / other 豁免可跳过对应项（与终检 runQualityChecks 同口径）。
          if (subMeta.demo !== true) {
            const chapterText = readFileSync(chapterPath, 'utf8')
            // ── 2026-10 字数兜底那一轮（commit 3caa2a75）· 字数兜底下限（维护者 2026-10-27 裁决）──────────
            // 逐字：「字数要求：为兜底字数，不设上限」⇒ `targetWords` 是**至少要有这么多**。
            // 低于兜底 ⇒ 拒收并给三个数（兜底／实际／差）；**达到或超过一律放行、零告警**——
            // ⛔ 这里不判上限、不产生任何「超了」的读数（超了不提示错）。
            // 没有兜底值（老账本没填过）⇒ 不判：⛔ 不拿 6000 之类的默认值去拦旧书。
            // demo 通道不出现在这一支：演示正文由机器确定性生成（几十字），与真书的兜底不可比；
            // 与本节其余内容验货同一条 `subMeta.demo !== true` 口径（登记处见 `demo-exemptions.js`）。
            const wordReading = chapterWordReading(project, n, subMeta, chapterText)
            const { wordsFloor: floor, actualHanzi: actual } = wordReading
            if (floor !== null && actual !== null && actual < floor) {
              // 豁免出口（ADR-0008 修订 2026-08-27 决策 1 / 2026-10-06 裁决）：新检查项不能被卡死。
              // 与其他章级检查同一形状——`other` **点名「字数兜底」＋本章**才放行，且不静默：
              // 放行时照样落一条 hint 点名差了多少。
              if (otherWaiverFor(project, '字数兜底', n)) {
                appendEvent(project, 'textbook/hint', {
                  text: `⚠️ 第${n}章按你的豁免放行「字数兜底」：兜底 ${floor} 汉字 / 实际 ${actual} 汉字 / 差 ${floor - actual} 字。`,
                })
              } else {
                return rejectSubmit('chapters',
                  `第${n}章正文低于兜底：兜底 ${floor} 汉字 / 实际 ${actual} 汉字 / 差 ${floor - actual} 字。`
                  + '字数是兜底下限（达到或超过都放行，不设上限），请补写到至少兜底字数再交工；'
                  + '确因本书设计不写这么多，经用户同意后豁免「其他 · 字数兜底」（点名本章）再交工。')
              }
            }
            if (!waived(project, 'scaffold-keep')) {
              // 通用残留 + **写作规范声明过的本书标题**两个来源都查（复用 engine 的 `scaffoldResidue`，
              // 与终检 `runQualityChecks` 同一份判据、同一份护栏：escapeRegExp、数量/长度上限、
              // 没声明就整项不追加、读不到 style-spec 就干净退回通用那一条）。
              const residue = scaffoldResidue(project, stripLoaderRegion(chapterText))
              // 加上交付清单那 8 类的**逐类**判据（同一份 `scaffoldResidue`
              // 给的 `categories`）——只算**硬类**，措辞类（②「新增」／⑥「可追溯」）在终检那一条上
              // 也只提示、不拦，前置验货同样不拿它卡人。
              const hits = [...residue.declared, ...residue.generic, ...residue.categories.hard]
              if (hits.length > 0) {
                const kinds = [
                  residue.declared.length > 0 ? '本书声明过的脚手架标题' : null,
                  residue.generic.length > 0 ? '通用脚手架标记' : null,
                  residue.categories.hard.length > 0 ? '交付清单那 8 类过程元数据' : null,
                ].filter(Boolean).join(' ＋ ')
                return rejectSubmit('chapters', `第${n}章正文残留 ${kinds}：${hits.slice(0, 3).join('；')}。先拆干净再交工（豁免「保留 AI 的笔记不删」可跳过）。`)
              }
            }
            // ── 章末带读手册那一轮 · 章末带读手册（G1′／G3′；G2′ 已退役）──────────
            // 挂点＝**章交工验的前置验货**（与「练习与答案齐全」同层），⛔ 不进 `runQualityChecks`
            // （它只在终检／交付／急验三处调用，10 章一起在终检爆——那正是主笔上下文最紧的一刻）。
            // 只判形状与在场：题量、字数只出读数；「四子项在不在、顺序对不对」自 `ADR-0052` 决策 2 起
            // 机器完全不判（权威归卡片正文，人读），⛔ 别在这里补回一条形态闸。
            // 豁免按章给：点名该检查自己的名字（`other` 的作用域口径见 `waived()`），放行时落一条 hint。
            const handbook = chapterHandbookReading(project, chapterText, subMeta)
            // ⚠️ 每个 `other` 读取点都要**点名**它放行的是哪一条检查（`test-gate-write-points.mjs`
            // 从源码文本里认那个字面量）⇒ 这里按 code 分支写两个字面量，⛔ 不传 `problem.name` 变量。
            const handbookWaivedFor = (problem) => {
              switch (problem.code) {
                case 'G1': return otherWaiverFor(project, '章末教学区在场且位置一致', n)
                case 'G3': return otherWaiverFor(project, '正文没有板块表外的块头', n)
                default: return false
              }
            }
            const handbookOpen = handbook.problems.filter((problem) => !handbookWaivedFor(problem))
            const handbookWaived = handbook.problems.filter((problem) => handbookWaivedFor(problem))
            if (handbookWaived.length > 0) {
              appendEvent(project, 'textbook/hint', {
                text: `⚠️ 第${n}章按你的豁免放行章末带读手册：${[...new Set(handbookWaived.map((problem) => `「${problem.name}」`))].join('、')}。`,
              })
            }
            if (handbookOpen.length > 0) {
              return rejectSubmit('chapters', `第${n}章章末带读手册没过（${chapterRel(n, contract(project) ?? 'legacy')}）：${handbookOpen.map((problem) => `${problem.name}——${problem.message}`).join('；')}。手册住在章末已有的 H2 教学区里（⛔ 不新开一节）；确因本书设计不适用，经用户同意后让 AI 调 waive（item=other、scope.check=该检查名、章号 ${n}）再交工。`)
            }
            // 契约原则（Q9）：style-spec 声明「本书不设练习」→ 练习/答案检查自动跳过；否则仍要齐全。
            // 「其他」豁免在这里是**按章**读的（点名「练习与答案齐全」＋ 章号 N）
            // ——点名到第 1 章的豁免管不到第 2 章（作用域真的进判定，见 `test-flow-transitions-chapters.mjs`）。
            // ⚠️ 章末带读手册那一轮把扫描面**收窄到正文**（教学区之前）：带读手册里的
            // 「练习／答案」会替正文满足这条闸门，而正文自己仍然必须有练习与答案（真书 10/10 章收窄后仍绿）。
            if (!otherWaiverFor(project, '练习与答案齐全', n) && !styleSpecDeclaresNoExercises(project) && !/练习|答案|习题/.test(handbook.bodyText)) {
              // 同上：文案里是**书夹相对路径** ⇒ `chapterRel`（`工作区/audit-NN.md` 那一行属
              // audit 族、由 `auditRel` 单点——见上面那两条拒收文案；收口复核过）。
              return rejectSubmit('chapters', `第${n}章正文没有练习或答案（成品要求练习与答案齐全；若本书设计为不设练习，请在 style-spec 写明「不设练习」）：${chapterRel(n, contract(project) ?? 'legacy')}`)
            }
            // ── 2026-10 金标准前那一轮 · 章级知识点覆盖（承诺面＝债-17／R5；见 `missingChapterPoints`）──
            // 放在「抽查意见销号」**之前**：销号是写账（置 applied），本判据是纯读——放在它后面会让
            // 一次被拒的交工先消费掉用户的意见（半写半退），与上面「未知 id 先整体验明再应用」同一顾虑。
            // 判定强度照实标：**形状级**（逐条 title 在同一份规范化下于正文在场），⛔ 不判「讲透了没有」。
            // 豁免出口与 `outline` 那一跳同名（`other` 点名「知识点覆盖齐全」），但**按章点名**：
            // 第 N 章交工只认「这一章」的豁免（作用域为 null 的书级豁免照旧放行全章，与既有口径一致）。
            //
            // ── 2026-10 剔除流那一轮 · F1（spec `exclusion-flow` 决策 1／2）：判据面改读「生效点集」──
            // 划卡**从不改 `meta.outline`**（史实不改）⇒ 本章 points 里可能还留着人已划掉的那条。
            // 两半都要，且共用上面那个豁免出口（⛔ 不新造检查名）：
            //   · 「减」：本章该写的点 ＝ points ∩ effective（`effectiveChapterPoints`，`src/` 里唯一派生）；
            // 「加」：正文里出现了人已划掉的那批 title ⇒ 拒（章交工这一刻能改；成品那一跳是兜底，另开一轮）。
            // ⚠️ 两半共用同一个豁免出口是**最小面**的选择（不新造检查名、不动 `waived()` 的形状）；
            // 代价如实记：放行一条误报（正文里的正常引用）会**连带放行**那一章的缺覆盖——已在 spec
            // `.scratch/exclusion-flow/spec.md` 的待签项里写明，不在实现里另造放宽面。
            // ⚠️ `live.length === 0` 时**一个字节都不改**（没有那份件的书、以及「全部放回来」之后的
            // `items: []`）：不做交集、不做「多」的判据——这是「老书行为逐字相同」的保证。⛔ 不许改成
            // 「无条件与 effective 求交」：没有知识地图的书 effective 是空数组，那会把覆盖闸整个关掉。
            // ⚠️ 那份件坏形状 ⇒ 硬闸（与 `outline` 那一跳同一个口径），⛔ 不许章级静默当成「没有裁决」。
            const rawChapterPoints = Array.isArray(chapters[n - 1]?.points) ? chapters[n - 1].points : []
            const coverageCollection = readCoverageCollection(project)
            if (coverageCollection.present && coverageCollection.problems.length > 0) {
              return rejectSubmit('chapters', `这本书上那份人写的裁决记录（${KNOWLEDGE_MAP_EXCLUSIONS_REL}）读不出：${coverageCollection.problems.slice(0, 3).join('；')}。它是「图上划掉的那些卡」的归属处，读不出就没法知道哪几条不该再写——所以这里当场拦下。那份件是人写的：改好它的形状、或删掉它（删掉＝这一本书上没有任何裁决），再交工。`)
            }
            const liveExclusions = Array.isArray(coverageCollection.live) ? coverageCollection.live : []
            const excerptSelection = coverageCollection.selection === 'excerpt'
            if (excerptSelection && coverageCollection.selectionProblems.length > 0) {
              return rejectSubmit('chapters', `选材记录不成立（${coverageCollection.selectionProblems.length} 处）：${coverageCollection.selectionProblems.slice(0, 3).join('；')}。选材是文海拾贝时，本章的覆盖检查与正文越界检查都要对着有效范围（选中簇 − 人已划掉的）走。`)
            }
            let chapterPoints = rawChapterPoints
            if (excerptSelection) {
              chapterPoints = effectiveChapterPoints(rawChapterPoints, coverageCollection.effective)
              const scopeKeys = new Set(coverageCollection.effective.map((point) => normalizeKnowledgePointTitle(point?.title)).filter((key) => key !== ''))
              const outsideTitles = []
              for (const point of coverageCollection.points) {
                const title = typeof point?.title === 'string' ? point.title.trim() : ''
                if (title === '') continue
                const key = normalizeKnowledgePointTitle(title)
                if (key === '' || !scopeKeys.has(key)) outsideTitles.push(title)
              }
              const outsideHits = excludedPointsInChapterText(outsideTitles, chapterText)
              if (outsideHits.length > 0) {
                const hitSplit = splitWaivedPoints(project, '知识点覆盖齐全', outsideHits, n)
                const named = hitSplit.kept.slice(0, 5).map((t) => `「${t}」`).join('、')
                const more = hitSplit.kept.length > 5 ? `……共 ${hitSplit.kept.length} 条` : ''
                if (hitSplit.kept.length > 0) {
                  return rejectSubmit('chapters', `第${n}章正文里出现了选材有效范围外的知识点：${named}${more}。本书选材＝文海拾贝：有效范围＝选中簇 − 人已划掉的（见 ${SELECTION_RECORD_REL} 与 ${KNOWLEDGE_MAP_EXCLUSIONS_REL}），正文不该写它们——把这${hitSplit.kept.length}条从正文里删掉再交工；若只是正常引用、确要保留，经用户同意后让 AI 调 waive（scope.check=「知识点覆盖齐全」、waivedPoints 逐条点名那几条）再交工——豁免只放行点名的点。`)
                }
                appendEvent(project, 'textbook/hint', {
                  text: `⚠️ 第${n}章按你的逐点豁免放行「知识点覆盖齐全」：${hitSplit.waived.slice(0, 5).map((t) => `「${t}」`).join('、')}${hitSplit.waived.length > 5 ? `……共 ${hitSplit.waived.length} 条` : ''} 是选材有效范围外的知识点（你点名放弃），正文里仍然出现了。`,
                })
              }
            } else if (liveExclusions.length > 0) {
              chapterPoints = effectiveChapterPoints(rawChapterPoints, coverageCollection.effective)
              const droppedHits = excludedPointsInChapterText(liveExclusions.map((item) => item?.title), chapterText)
              if (droppedHits.length > 0) {
                // 放行只到**点名放弃的那几条**（不再按章一刀切）。
                const hitSplit = splitWaivedPoints(project, '知识点覆盖齐全', droppedHits, n)
                const named = hitSplit.kept.slice(0, 5).map((t) => `「${t}」`).join('、')
                const more = hitSplit.kept.length > 5 ? `……共 ${hitSplit.kept.length} 条` : ''
                if (hitSplit.kept.length > 0) {
                  return rejectSubmit('chapters', `第${n}章正文里出现了人已划掉的知识点：${named}${more}。它们不在「本书要写的」那一份里（见 ${KNOWLEDGE_MAP_EXCLUSIONS_REL}），正文不该再写——把这${hitSplit.kept.length}条从正文里删掉再交工；若只是正常引用、确要保留，经用户同意后让 AI 调 waive（scope.check=「知识点覆盖齐全」、waivedPoints 逐条点名那几条）再交工——豁免只放行点名的点。`)
                }
                // 豁免时不放静默行：写进去的是哪几条照样记一条账本 hint 点名（与缺覆盖那半同口径）。
                appendEvent(project, 'textbook/hint', {
                  text: `⚠️ 第${n}章按你的逐点豁免放行「知识点覆盖齐全」：${hitSplit.waived.slice(0, 5).map((t) => `「${t}」`).join('、')}${hitSplit.waived.length > 5 ? `……共 ${hitSplit.waived.length} 条` : ''} 是人已划掉的知识点（你点名放弃），正文里仍然出现了。`,
                })
              }
            }
            const missingPoints = missingChapterPoints(chapterPoints, chapterText)
            if (missingPoints.length > 0) {
              // 与 `outline` 那一跳同一份判据——只有**点名放弃的点**才免写。
              const missSplit = splitWaivedPoints(project, '知识点覆盖齐全', missingPoints, n)
              const named = missSplit.kept.slice(0, 5).map((t) => `「${t}」`).join('、')
              const more = missSplit.kept.length > 5 ? `……共 ${missSplit.kept.length} 条` : ''
              // 只有**这一章**真有点被交集拿掉时才说那句；否则「人已划掉的那些不在其中」是假话（别章划的与本区无关）。
              const derivedNote = chapterPoints.length === rawChapterPoints.length ? '' : '（人已划掉的那些不在其中）'
              if (missSplit.kept.length > 0) {
                return rejectSubmit('chapters', `第${n}章正文里读不到本章 points 的 ${missSplit.kept.length} 条知识点：${named}${more}。本章要覆盖的知识点清单在 工作区/outline.md 第${n}章的 points 字段${derivedNote}（机器只认「这一串在正文里出现」，同一份规范化：全半角折算/去尾部括注；换一种说法讲同一个知识点机器认不出来）——完整 title 可以集中放在章首「本章要点」列表或章末小结（按本书体式），正文用核心词自然行文；逐条补进正文再交工；确要这本不写其中某几条，经用户明确同意后让 AI 调 waive（scope.check=「知识点覆盖齐全」、waivedPoints 逐条点名那几条）再交工——豁免只放行点名的点。`)
              }
              // 豁免时不放静默行：漏了哪些照样记一条账本 hint 点名（与 `outline` 那一跳同口径）。
              appendEvent(project, 'textbook/hint', {
                text: `⚠️ 第${n}章按你的逐点豁免放行「知识点覆盖齐全」：${missSplit.waived.slice(0, 5).map((t) => `「${t}」`).join('、')}${missSplit.waived.length > 5 ? `……共 ${missSplit.waived.length} 条` : ''} 在正文里读不到着落（你点名放弃）。`,
              })
            }
            // 用户抽查意见（Q5'，那一轮）：先按 handledReviews **点名销号**——机器只给点名的置 applied，
            // 不搞「交工自动全销号」；再只拦显式 status==='pending' 的意见：老账本里缺 status 的意见
            // （undefined）不再永久卡人（spec 不变量 3）。applied / revoked 都不拦。
            const handled = Array.isArray(body.handledReviews) ? body.handledReviews : []
            const reviews = Array.isArray(subMeta.pendingReviews) ? subMeta.pendingReviews : []
            // 未知 id 语义（本票拍板）：不在本书 pendingReviews 里 → 不认识的 id；别章的意见不在本次
            // 交工范围内 → 同样按未知处理（消息里说清是哪个 id）。先整体验明再应用，防半写半退。
            const unknownIds = handled
              .map((entry) => (typeof entry?.id === 'string' ? entry.id : ''))
              .filter((id) => id === '' || !reviews.some((r) => r.id === id && r.chapter === n))
            if (unknownIds.length > 0) {
              return rejectSubmit('chapters', `不认识的抽查意见 id：${unknownIds.join('、')}。只能点名第${n}章还没处置的意见（id 见 workbench_status 的 pendingReviews）。`)
            }
            // 这份 `reviews` 只用来判断：未知 id 已在上方整体验明（防半写半退）；「点名后还有没有没处置的」
            // 按 pending 且未被点名来算（applied 才销号、revoked 是用户收回的，重复点名幂等忽略）。
            const handledIds = new Set(handled
              .filter((entry) => reviews.some((r) => r.id === entry.id && r.chapter === n && r.status === 'pending'))
              .map((entry) => entry.id))
            const pendingForChapter = reviews.filter((r) => r.chapter === n && r.status === 'pending' && !handledIds.has(r.id))
            if (pendingForChapter.length > 0) {
              return rejectSubmit('chapters', `第${n}章还有 ${pendingForChapter.length} 条未处置的抽查意见：先按意见修订、重新审计（audit passed），交工时用 handledReviews 逐条点名（每条 id + 一句怎么处置的）后再交工。`)
            }
            // 销号落账走单一入口（当场新读）。
            updateMeta(project, (state) => {
              const list = Array.isArray(state.pendingReviews) ? state.pendingReviews : []
              for (const entry of handled) {
                const review = list.find((r) => r.id === entry.id && r.chapter === n)
                if (review === undefined || review.status !== 'pending') continue
                review.status = 'applied'
                review.how = textField(entry.how, CHAPTER_SIDE_REASON_MAX)
              }
            })
          }
          const title = chapters[n - 1]?.title ?? `第${n}章`
          appendEvent(project, 'textbook/agent-end', {
             label: `第${n}章《${title}》完成（小助手执笔 + 小助手审计 + 机器验货）`, outcome: 'ok',
             // 落账的 `path` 是**书夹相对路径**（前端拿它读产物、过程图谱与事件行都按这个形状认）⇒ `chapterRel`。
             // 与 `artifactDataForChapter` 那条是同一份形状的两个消费者，不必也不该另拼。
             path: chapterRel(n, contract(project) ?? 'legacy'), chapter: n,
           }, undefined, 'agent')
          // 当时 · P36（2026-09-27 用户拍板「逐章交工各存一次」）：铺章是**一个阶段**
          // （`stage-start {"stage":"chapters"}` 只发生一次），所以整段 40 万字的写作原先只配发一个存档
          // （交办「写完整本」之前那一个）——界面那句「随时能回到最近一次存档」字面为真，回的却是「一章未写」。
          // 这里在**交工成功之后**落一份，于是「最近一次存档」＝**上一章交完的地方**。
          // 排在 agent-end 之后：存档要含这一章的完成事件，回退到它才真的回到「这一章已交工」那一刻。
          writeSnapshot(project, `交工「第 ${n} 章《${title}》」之后`)
          // 原先这里 appendEvent 之后又拿请求开头那份旧状态整份写回（还自己写了一次 `updatedAt`）：
          // 账高被拉回交工前那份（形状）。「最后动静时刻」只归「记一笔」所有，改法里不再碰它。
          const allDone = chapters.every((_chapter, index) => chapterDone(project, index + 1))
          if (allDone) {
            updateMeta(project, (state) => {
              state.pendingStage = null
              state.pendingGate = null
            })
            // 全章交齐：不直接交办合并，kick 让 runPhase5 先裁决过目闸门（F18）。
            void kick(ctx, project)
          }
          // 还有章节：pendingStage 保持 'chapters'（主 AI 在同一回合里继续，不重复唤醒）。
          // 交工通过之后刷新 `工作区/审计读数.json`（派生快照，不当事后判据），
          // 并把这一跳的读数随响应回给主笔（可复算，与闸门同一份 `auditVerdict`）。
          const readingsSnapshot = refreshAuditReadings(project, subMeta)
          return accept({
            project,
            stage: 'chapters',
            chapter: n,
            allDone,
            ...(readingsSnapshot === null ? {} : { auditReadings: readingsSnapshot }),
            ...(chapterNovelLineDrift > 0 ? { novelAuditLineDrift: chapterNovelLineDrift } : {}),
          })
        }
        case 'merge': {
          // 过目闸门硬校验：章节还在等人过目时不许合并（F18；demo 书不会进入此态，不拦 demo）。
          if (subMeta.status === 'awaiting-chapters-review') {
            return reject(409, '章节还在等你过目：先在工作台完成全章过目（或先提意见让 AI 改），再合并。')
          }
          // **合并前**再判一次章末「边界」槽——与章交工那一跳**同一份函数**
          // （`chapterBoundaryProblem`）。放在跨章审计之前：这是逐章正文的结构槽，先看清它再谈跨章语义。
          // 旧书签名与演示书整段跳过（⛔ 不追溯《取景》与老书）。
          if (subMeta.demo !== true) {
            const mergeBoundaryScope = novelExtrasScope(project)
            if (mergeBoundaryScope !== null) {
              const mergeChapters = subMeta.outline?.chapters ?? []
              for (let index = 0; index < mergeChapters.length; index += 1) {
                const n = index + 1
                const { chapterPath } = chapterArtifacts(project, n)
                const text = existsSync(chapterPath) ? readFileSync(chapterPath, 'utf8') : ''
                const boundary = chapterBoundaryProblem(text)
                if (boundary !== null) {
                  return rejectSubmit('merge', boundaryRejectReason(mergeBoundaryScope, n, boundary))
                }
              }
            }
          }
          // 合并前跨章审计（Q6，2026-08-27 用户拍板；context-budget 那一轮扩面，已结）：
          // 这一层是**跨章审计小助手**做的（ADR-0030 决策 2 · 改派第一刀 · merge 段）——
          // 派发模板 `references/subagent-prompts/cross-audit-prompt.md`，报告人自落 audit-cross.md，
          // 主笔只派发、按点名条目派修复小助手、汇总裁决追加进同一份文件。
          //
          // ⚠️ 旧判据只验「文件存在且非空」——实测主笔凭协调记忆写了 2,780 字符即放行
          // （merge 窗口 +0 token，一个章都没读）。所以现在逐项断**那五项核对都有交代**。
          // ⚠️ 这一层只断**接线与形状**（在不在、有没有交代）：「它到底读没读章」是真机层，
          // 机器判据不许冒充。
          // ⚠️ 五项判定词与判定口径**只住在派发模板**（由 cross-audit.js 从那份模板解析）——
          // 拒收文案里点名的是**运行时算出来的**缺项，不在这里抄一份清单。
          if (subMeta.demo !== true) {
            const crossPath = workFile(project, 'audit-cross.md')
            if (!existsSync(crossPath) || readFileSync(crossPath, 'utf8').trim() === '') {
              return rejectSubmit('merge', `合并前缺跨章审计记录 工作区/audit-cross.md：按 resources/${CROSS_AUDIT_TEMPLATE_REL} 派一个上下文干净的跨章审计 AI 读全部章做五项核对，它自己把报告落在这份文件里（五项判定词与判定口径只见那一份模板），补齐再交工合并。`)
            }
            const verdict = judgeCrossAuditReport(readFileSync(crossPath, 'utf8'), undefined, { ledger: readCrossAuditEdgeLedger(project, subMeta) })
            if (verdict.wiringBroken || verdict.missing.length > 0) {
              return rejectSubmit('merge', crossAuditRejectReason(verdict))
            }
          }
          // 小说体裁的**全书判决书**（`工作区/报告/小说审计-全书.json`）——
          // 跨章审计小助手的五项核对之外，再按体裁判据面逐键对账（同一份纯函数信封）。
          // `audit-skip` 与演示书与其余验货同口径跳过；缺文件／坏形状都走既有 `rejectSubmit`。
          let mergeNovelLineDrift = 0
          if (subMeta.demo !== true && !waived(project, 'audit-skip')) {
            const novelVerdict = novelAuditVerdictGate(project, 'book', null, (reason) => rejectSubmit('merge', reason))
            if (novelVerdict.rejected !== null) return novelVerdict.rejected
            mergeNovelLineDrift = novelVerdict.lineDrift
          }
          // 2026-10 审计闸语义那一轮 · A4：**合稿前**每章 `errors_open = 0`，否则不许出合稿
          // （与终检 `finalDeliveryProblems` 共用 `chapterAuditGateProblems`，⛔ 不各写一份）。
          // 位置在跨章审计之后：先确认跨章审计做过了，再对账逐章读数；两条都过才写 book.md。
          const auditGate = chapterAuditGateProblems(project, subMeta)
          if (auditGate.problems.length > 0) {
            return rejectSubmit('merge', chapterAuditGateRejectReason(auditGate))
          }
          const preface = typeof body.preface === 'string' ? body.preface.trim() : ''
          if (preface === '') {
            return rejectSubmit('merge', '需要 preface（书的引言/使用说明文本）')
          }
          // commit 494ece77：前言是**一段给人读的话**——指针样不算正文。
          // 判法复用 `decision-record.js` 的纯函数 `isPointerOnlyText`（⛔ 不在这里再写一份句式表），且**落在任何写盘之前**：
          // 被拒时 `前言.md` 与 `book.md` 都不落。⛔ 不判字数（「约 300 汉字」是软目标）、⛔ 不判文采（P3）。
          if (isPointerOnlyText(preface)) {
            return rejectSubmit('merge', '前言是一段给人读的话，指针不算——把那段话本身写在 preface 里，再交')
          }
          // 2026-11 书夹迁移那一轮评审修补：撞名红线在**写入成品前**再判一次（ADR-0056 决策 3）。
          // 交办前那一道只挡「引擎自己推进」；直发 stage-submit 从这条路过，所以这一跳必须有。
          const mergeCollision = deliverableCollisionReject(project, 'merge')
          if (mergeCollision !== null) return mergeCollision
          // 合稿这一刻把读数刷成最新快照（派生件；闸门刚才的判定已从 audit-NN.md 现算过）。
          refreshAuditReadings(project, subMeta)
          writeDeliverableFile(project, 'preface', preface)
          // 伴生交付件（章级切片）——从知识地图 ＋ 章节安排
          // **确定性派生**，随 book.md 一起交付；⛔ 不拼进 book.md。老书的清单没声明这一族 ⇒ 不补。
          writeKnowledgeStructure(project, subMeta)
          const chapters = subMeta.outline?.chapters ?? []
          // 拼装口径收进**一个纯函数**（`book-assembly.js`）——成品重拼
          // （`chapter-assemble` 之后）与成品判据（`runQualityChecks`）读的是同一个函数，
          // 不再有「合并时一份拼法、判据另一份量法」。本跳只负责「读盘上的章正文 ＋ 写下去」。
          // loader 段（human 路线）、章间 `---`、`# 第N章 <标题>` 这一行都是那个函数的拼装契约（逐字未动）。
          writeDeliverableFile(project, 'book', composeBook({
            name: subMeta.name ?? '',
            preface,
            route: subMeta.route,
            chapters: chapters.map((chapter, index) => {
              const { chapterPath } = chapterArtifacts(project, index + 1)
              return {
                title: chapter?.title ?? '',
                text: existsSync(chapterPath) ? readFileSync(chapterPath, 'utf8') : '',
              }
            }),
          }))
          updateMeta(project, (state) => {
            state.pendingStage = null
            state.pendingGate = null
          })
          appendEvent(project, 'textbook/agent-end', { label: '合并成书（机器拼装 + AI 前言）', outcome: 'ok', ...artifactDataForStage('merge', null, 1, project) }, undefined, 'agent')
          advance(project, 5, 6)
          void kick(ctx, project)
          return accept({ project, stage: 'merge', ...(mergeNovelLineDrift > 0 ? { novelAuditLineDrift: mergeNovelLineDrift } : {}) })
        }
        case 'final': {
          const report = typeof body.report === 'string' ? body.report.trim() : ''
          if (report === '') {
            return rejectSubmit('final', '需要 report（你的最后检查报告）')
          }
          // 燃料 0 之后又改稿：下一次复核无波可扣 ⇒ 立即到界、不继续交工（03）。
          const finalWaveBlock = checkingDispatchBlocked(project, subMeta)
          if (finalWaveBlock !== null) return reject(409, finalWaveBlock.message)
          // 交终检也是一次「复核启动」：正文改过就按指纹扣一波（同一指纹批里不重复扣）。
          noteCheckingWave(project)
          // 交工之前同步检查期：三路发现到齐就冻结；已冻结则把报告里的新发现记进附录。
          try { syncCheckingState(project) } catch { /* 检查期同步是内务：不挡交付闸自己的判据 */ }
          // 2026-11 书夹迁移那一轮评审修补：撞名红线在**交付前**再判一次（ADR-0056 决策 3）——
          // 与 merge 那一跳同一条理由：交办前那一道挡不住直发 stage-submit。
          const finalCollision = deliverableCollisionReject(project, 'final')
          if (finalCollision !== null) return finalCollision
          // ── 2026-10 走查修复那一轮 · 驳回意见的**逐条交代**（真实模式；演示书从不经这一跳）──────
          // 病：用户那句意见整段进 `finalRedoNote`、整段注入交办说明，重新交工只要一份 `report`
          // ⇒ 「四件事做了几件、漏了哪几件」在账本与界面两边都读不出来。
          // 现在的形状（与 `styleCheck` 同一强度）：
          //   · 拆条落账（`final-redo-items`）没做 ⇒ 这一跳直接拒（否则「漏项」从一开始就不可见）；
          //   · `redoCheck` 与落账那份条目集**逐条对齐**，漏一条点名拒收；
          //   · ⚠️ 机器只断「**有没有逐条交代**」，⛔ 不断「办得对不对」——`done` 仍然是自述，
          //     那条边界在 `docs/adr/0005`（§「这条没改什么」第 2 条：没人做出的判断仍然是空的）。
          const redoNote = typeof subMeta.finalRedoNote === 'string' ? subMeta.finalRedoNote : ''
          let finalRedoCheck = null
          if (redoNote.trim() !== '') {
            const redoItems = Array.isArray(subMeta.finalRedoItems) ? subMeta.finalRedoItems : []
            if (redoItems.length === 0) {
              return rejectSubmit('final', '这一轮是照用户的驳回意见改的，但那条意见还没拆成条目落账：先 workbench_act(action=final-redo-items, redoItems=[…]) 把意见逐条拆好（每条照原文抄一段），再重新交工。')
            }
            const redoProblem = finalRedoCheckProblem(redoItems, body.redoCheck)
            if (redoProblem !== null) {
              return rejectSubmit('final', redoProblem)
            }
            finalRedoCheck = mergeFinalRedoCheck(redoItems, body.redoCheck)
          }
          // ── 2026-10 流程审计那一轮＋审计闸语义那一轮：交付前五条硬条件收成**一份只读判据** ──
          // 留言销号／进度账本／五份分查报告／style-spec 指纹／每章审计 errors_open=0。原先它们只长在**这一跳**，
          // 认可交付（`gates.js` 的 `final-approve`）只重跑 `runQualityChecks`，交工之后改坏这四件
          // 照样能交付。现在两跳调同一个 `finalDeliveryProblems`，⛔ 不各写一套。
          // ⚠️ 先补记 style-spec 变更那一笔再对账（①）：工作台没开过、这一路也没人轮询时，
          // 那一笔不在账本里；补检让「留痕」不依赖「有人正开着界面」。
          try { noteStyleSpecChange(project) } catch { /* 补记失败不许挡住对账本身 */ }
          const deliveryProblems = finalDeliveryProblems(project, subMeta, { report })
          if (deliveryProblems.length > 0) {
            const first = deliveryProblems[0]
            if (first.status === 409) return reject(409, first.message)
            return rejectSubmit('final', first.message)
          }
          // 终检硬条件刚过（含「每章 errors_open = 0」那一格），
          // 把读数快照刷成终检这一刻的版本。⚠️ 它是派生件，不是通过凭据：上面那道判据已从
          // `audit-NN.md` 现算过；⛔ 以后读这份快照的人不许拿它当「检查过」的证据。
          refreshAuditReadings(project, subMeta)
          // 走到这里 ⇒ 五份分查报告都在且可读（上一条判据刚验过）——读回来喂 styleCheck 的
          // 「去向要有原文为据」那一格（与 `judgeFinalAuditReports` 同一个条目枚举，⛔ 不另读一份）。
          // ⚠️ 演示书走 `stage-submit(final)` 时五份分查不在盘上（它由演示终检支自己产）——这一跳
          // 只做「真实模式的 styleCheck 出处」那一格，demo 不读那五份（否则 500 ENOENT）。
          const finalAuditReports = subMeta.demo === true
            ? []
            : FINAL_AUDIT_SCOPES.map(({ n }) => ({
              n,
              text: readFileSync(join(reportDir(project), finalAuditReportName(n)), 'utf8'),
            }))
          // styleCheck 处置契约（真实模式 + 存在 active 风格线时必交）。
          if (subMeta.demo !== true) {
            const active = (subMeta.styleNotes ?? []).filter((n) => n.status === 'active')
            const disposals = Array.isArray(body.styleCheck) ? body.styleCheck : []
            if (active.length > 0 || disposals.length > 0) {
              const byId = new Map(disposals.map((d) => [d.id, d]))
              const missing = active.filter((n) => !byId.has(n.id)).map((n) => n.text)
              if (missing.length > 0) {
                return rejectSubmit('final', `这些风格意见没有处置：${missing.join('；')}。每条都要给出去向（落实在哪章 / 冲突理由 / 已收回）。`)
              }
              for (const d of disposals) {
                if (!['adopted', 'conflict', 'superseded'].includes(d.status)) {
                  return rejectSubmit('final', 'styleCheck 的 status 只能是 adopted / conflict / superseded')
                }
                if (d.status === 'conflict' && (typeof d.note !== 'string' || d.note.trim() === '')) {
                  return rejectSubmit('final', 'conflict（冲突）必须写一句理由，说明向用户确认过')
                }
              }
              // 2026-10 金标准前那一轮 · 债-18：去向的**来源**——「交代由五份分报告各自做」。
              // `adopted`／`conflict` 那两种去向必须在五份分报告之一里有**原文为据**（逐字写着那条
              // 风格线的原文，或它的 id）；`superseded` 不要求（那是协调员对用户后来那句话的记账）。
              // ⚠️ 断的是「**有据**」，不断「协调员那条去向与报告里那句是同一句」（判断，真机层）。
              const noteById = new Map((subMeta.styleNotes ?? []).map((n) => [n.id, n]))
              const noSource = disposals
                .filter((d) => d.status === 'adopted' || d.status === 'conflict')
                .map((d) => noteById.get(d.id))
                .filter((n) => n !== undefined
                  && String(n.text ?? '').trim() !== ''
                  && !styleLineCitedInReports(finalAuditReports, n))
                .map((n) => n.text)
              if (noSource.length > 0) {
                return rejectSubmit('final', styleDisposalsWithoutSourceRejectReason(noSource))
              }
              // 权威翻转：meta 状态只在这里改。⚠️ 此后这一下走**唯一写入口**
              // （`engine.applyStyleDisposals`，它一并刷新 `工作区/style-line.md` 镜像）——演示书的
              // 终检那一趟调的是**同一个函数**，两处不再各写一份「改 meta ＋ 刷镜像」。
              // 本行的行为逐字未变：同一个闭包、同一个 `textFieldRaw` 表达式，只是搬进了那个函数。
              applyStyleDisposals(project, disposals)
            }
          }
          // style-spec 对账（Q9，2026-08-27）：范例章定稿后 spec 被改过 → 契约修改必须留痕。
          // 判据已收进 `finalDeliveryProblems`（与认可交付共用）。这里只做**通过之后的锚定**：
          // 报告里声明了「style-spec 变更：」⇒ 这一版是用户确认过的新契约，把指纹推进到当前值，
          // 否则认可交付那一跳会拿旧指纹把一次已声明的合法修改再挡一次（两跳各判一次、口径必须同源）。
          // ⚠️ 没声明时上一条判据已经拒收，走不到这里。
          if (report.includes('style-spec 变更')) {
            try {
              const now = specFingerprint(project)
              updateMeta(project, (state) => { state.styleSpecHash = now })
            } catch { /* spec 读不到 ⇒ 不推进指纹；认可交付那一跳仍会按对不上拒 */ }
          }
          // 2026-10 上下文预算那一轮 · ADR-0030 决策 18–20：**机器按固定形状无损拼装一份派生汇总件**，
          // 落 `工作区/报告/final-summary.md`（路径单一持有：`domain-rules.finalAuditSummaryRel`）。
          // 汇总件 = 五份分报告**逐条点名条目的并集（去重）**，同输入同输出；
          // **机器不出裁决**：通过／不通过仍归主笔，五份各自的结论一份都不合并、不替代。
          //
          // ⚠️ **为什么写在这里而不是只在交办说明里写**：`buildStageBrief` 已经拼过一次（主笔读它），
          // 这一处是**交工那一刻的权威刷新**——五份可能在最后一次领任务之后才改过。
          // 两处走的是**同一个** `refreshFinalAuditSummary`，不存在两份拼装口径。
          // ⚠️ demo 豁免那一族：演示通道不派真小助手，五份不在盘上 ⇒ 拼不出汇总件
          // （`refreshFinalAuditSummary` 返回 `null`），于是指针是 `path: null` 而不是指向一份空件。
          //
          // 那一格的**形状与那句话**搬进了 `finalReportPointer`——因为
          // **演示书的终检支现在也产这一格**（原来只有真书这一支产）。一个字段一种形状，两处都从那个
          // 函数取；本行的行为逐字未变（同一个表达式、同一个句子）。
          //
          // ⚠️ **本地量叫 `reportPointer`、不叫 `finalReportPointer`**（第一版撞过：本地量与 import
          // 同名 ⇒ 下面那个 `updateMeta`（硬检查过的那一支）里的 `state.finalReport = finalReportPointer`
          // 悄悄赋成了**函数对象本身**，500 报的是「could not be cloned」——形状闸/类型闸都没有这一条，
          // 是 `test-flow-transitions-chapters.mjs`／`test-collab-backend.mjs` 的真跑把它逮住的）。
          const summary = refreshFinalAuditSummary(project)
          const reportPointer = finalReportPointer(report, summary)
          updateMeta(project, (state) => { state.finalReport = reportPointer })
          appendEvent(project, 'textbook/ai-report', { report, readings: deliveryReadings(project) })
          // 机器硬检查兜底：全过才交付，否则打回主 AI 修。
          const machineChecks = runQualityChecks(project)
          // 2026-10 走查修复那一轮③：第三态 `state:'skipped'`（用户跳过的关卡）**不是没过**——
          // 跳过＝把验货推迟并记账，不是取消验货、也不是新增一道闸；它照样逐条进清单
          // （那一族的 `ok` 仍是 false，所以下游读 `ok` 的地方仍看到「未验」）。
          // `state:'not-checked'`（没有基线、这一格不知道查什么）
          // 与 `state:'skipped'` 同档——**不算没过**，但也不折进「全过」，交付账照旧逐条列着它。
          // 检查期成功终态的三件事实：义务集清空 ＋ 机器检查全过 ＋ 五份终检报告不早于最新章改。
          // 机器检查仍只有 `runQualityChecks` 这一份；检查期只补「发现已冻结、O 清空、报告新鲜」。
          const checkingProblems = checkingConvergenceProblems(project)
          if (machineChecks.every((check) => !checkBlocksDelivery(check)) && checkingProblems.length === 0) {
            // 终检结果认可闸门（2026-08-26 用户拍板）：硬检查全过也不直接交付——
            // 先落 awaiting-final-approval，把自查报告 + 检查结果展示给用户做「对整本书的最终认可」。
            // demo 与真实共用认可闸门（2026-09-01 全镜像：演示书也走完整确认流程）。
            // 三件齐了才把检查期置 `converged`（旧书没有检查期对象 ⇒ 空操作，行为不变）。
            markCheckingConverged(project, { machineChecksPassed: true })
            const awaitingMeta = updateMeta(project, (state) => {
              state.pendingStage = null
              state.pendingGate = null
              state.status = 'awaiting-final-approval'
              state.finalChecks = machineChecks
              state.finalReport = reportPointer
              delete state.finalRedoNote // 终检修订意见销号：本轮交工已通过，意见已落实（2026-08-27 grill 修订）
              // 这一轮的**逐条去向**留在 meta 上——认可卡要先把它们摆给用户看
              // （「哪条没办」要在他点「认可」之前就看得见）。下一轮驳回或交付那一刻才清（`gates.js`）。
              if (finalRedoCheck !== null) state.finalRedoCheck = finalRedoCheck
            })
            appendEvent(project, 'textbook/quality', { checks: machineChecks })
            appendEvent(project, 'textbook/agent-end', { label: '最后检查（AI 自查 + 机器兜底）', outcome: 'ok', ...artifactDataForStage('final', null, 1, project) }, undefined, 'agent')
            // 去向**逐条进账本**（`data.finalRedoCheck` 机器读，`text` 人读）——
            // 「哪条没办」不只活在 AI 的自查报告里，流水账与《过程记录.md》都能逐条读到。
            if (finalRedoCheck !== null) {
              appendEvent(project, 'textbook/hint', {
                text: finalRedoCheckText(finalRedoCheck),
                finalRedoCheck,
                finalRedoItems: subMeta.finalRedoItems ?? [],
              })
            }
            appendEvent(project, 'textbook/hint', {
              text: FINAL_CHECK_DONE_HINT,
            })
            // ── AFK 那一轮：AFK 的书在这一刻**自己**再推一趟状态机 ────────────────────────────
            // 病（2026-12-01 真跑）：这一支置完 `awaiting-final-approval` 就 `accept` 收工，而
            // `takeFinalApprove` 只在 `runLoop` 的检查点 A（开头）／`runPhase6` 的「刚停下」那两处被叫到。
            // 真书的终检是**主 AI 走 HTTP 交工**，不是引擎里的 `runPhase6` 演示支 ⇒ AI 的 turn 结束后
            // 没有第二只手把循环推起来，AFK 开着也得等人再开一次 AFK（那一开会 `kick`）才会交付。
            // ⇒ 在这里补一次 `kick`，接管本身仍走 `takeFinalApprove`（它自己调 `final-approve` 200／非 200
            // 两条路；⛔ 这里不碰交付闸门、不另写一份「怎么拍站 11」）。
            // ⚠️ 三个守卫，一个都不省：
            //   · `afkOn` —— 关着时这里是纯 no-op（⛔ 不给普通书凭空加一趟状态机）；
            //   · `demo !== true` —— 演示书由 `demoStep` 自己推进（文件头「枚举面窄在哪」第 1 条）；
            //   · `isRunning(project) === false` —— `kick` 不幂等：已经在跑的那一趟会在它自己的检查点
            //     接管，再来一趟就是第二条状态机（`engine.js` 的 `runners`）。
            // ⚠️ 排在 `appendEvent` **之后**：接管会落 `textbook/final-approve`／交付那几笔，
            //    账本顺序必须是「终检交工的 hint 在前、认可交付在后」。
            if (afkOn(awaitingMeta) && awaitingMeta.demo !== true && isRunning(project) === false) {
              void kick(ctx, project)
            }
            return accept({ project, stage: 'final', awaitingApproval: true, checks: machineChecks })
          } else {
            const issues = [
              ...machineChecks.filter(checkBlocksDelivery).map((check) => `${check.name}：${check.note ?? ''}`),
              ...checkingProblems,
            ]
            // 到界判定（03）：燃料用满或 O 清不掉 ⇒ 停在这里，回 409；不再往下派审计。
            const stoppedNow = settleCheckingTerminal(project, { ignorePendingFinal: true })
            if (stoppedNow.stopped === true) {
              return reject(409, stoppedNow.reason.text)
            }
            // ──  **终检闸门求值那一刻**是第三个触发点 ────────────────────
            // 病（真机 2026-12-14 · 账本 seq 643）：这一支只说「请 AI 修复后重新交工」，而「修」的那
            // 一步（重审正文改过的章）在终检那一段**没有门**（`agent-assign(audit)` 409、豁免没有入口）
            // ⇒ 这句话把书钉死在终检。现在：判红之后机器**自己**把过期的章派出去重审
            // （`stale-reaudit.js`），并把这件事写进回给主笔的那句话里——不是「等它想起来」。
            // ⚠️ 只在**真有**过期章时才派（`reauditStaleChapters` 自己判：非终检段／全新鲜 ⇒ 什么都不做）；
            // ⚠️ 这一段**不改任何检查结论**：红的照旧红，`delivered:false` 照旧，⛔ 不拿「已派重审」冒充通过。
            const reaudit = await runStaleReaudit(ctx, project, { kind: 'final-gate' })
            const reauditNote = reaudit !== null && Array.isArray(reaudit.dispatched) && reaudit.dispatched.length > 0
              ? `机器已经把 ${reaudit.dispatched.length} 章的过期检查记录自己重审了一遍`
                + `（第 ${reaudit.dispatched.map((row) => `${row.n} 章第 ${row.round} 轮`).join('、')}）——`
                + '审计交回后账本自动刷新，再交工一次即可；不需要谁点豁免。'
              : ''
            appendEvent(project, 'textbook/error', {
              task: '最后检查',
              message: `机器兜底发现 ${issues.length} 项没过：${issues.join('；')}。${reauditNote}请 AI 修复后重新交工。`,
              ...(reauditNote === '' ? {} : { reaudit }),
            })
            updateMeta(project, (state) => { state.status = 'running' })
            // 不自动再唤醒：问题已随响应返回主 AI，它会在同一回合修复并重交；用户也可点重试。
            return accept({
              project, stage: 'final', delivered: false, issues: issues.map((text) => ({ text })),
              ...(reauditNote === '' ? {} : { reaudit }),
            })
          }
          return
        }
        default:
          return reject(400, `未知交工阶段: ${stage}`)
      }
    }
    case 'agent-assign': {
      // ── 派单正文改**机器代填**（ADR-0030 决策 4 的延续）──
      //
      // 病（实测 `.scratch/context-budget/evidence/ctx-audit-live-*.json`）：整份派单 prompt 是主笔
      // 自己写进 `subagent` 工具入参的——两本书 74,041／73,930 字符（8.06%／4.84%，24／32 次），
      // 而宿主剪枝器只遍历 `tool/result`，`tool/call` 的入参**一个字都不剪** ⇒ 这一栏是整场永久占位。
      // 它是**搬运不是判断**：模板自己就写着「填好的 dispatch ＝ 模板 ＋ 实际值」。
      //
      // 现在：主笔只给「哪一档 ＋ 章号 ＋ 一句叮嘱」，机器按模板（形状的**唯一**出处）＋ 这一段
      // brief／meta 的实际值拼好整份 prompt，再由本动作起子代理，把 `agentId` 回给主笔。
      //
      // ⛔ 边界（票面红线，一条都不许越）：
      //   · **只接管**九份派发模板 ＋ 终检那一节对应的那一族派单（`DISPATCH_SPECS` 十档）；
      //     模板覆盖不到的派单（改章小助手那类）仍走主笔自己的 `subagent` 工具。
      //   · **不接管** `send_message`（中途引导）／`list_agents`（召回）／审计员的 `audit-submit`。
      //   · **不改**落盘路径契约（`chapterRel` / `audit-<NN>.md` / `工作区/报告/` 那一族照旧）。
      //   · 插件里**不抄第二份骨架**：模板正文逐字进 prompt，缺一段就报断线（`DispatchShapeError`）。
      assertSessionOwned(project, sessionId)
      const assignMeta = readMeta(project)
      if (assignMeta === null) return reject(404, '项目不存在')
      // 派小助手也是「派单」⇒ 同一道前置闸（缺件不开这一站）。
      {
        const blocked = stageDispatchPreconditionProblem(project)
        if (blocked !== null) return reject(409, blocked)
      }
      const spec = dispatchKindSpec(body.dispatchKind)
      if (spec === null) {
        return reject(400, `未知派单类型: ${String(body.dispatchKind)}（认这些：${dispatchKinds().join(' / ')}）`)
      }
      // ── 2026-12 章审计二期：`audit` 档的章号必须在本书 outline 里 ─────────────────────────────
      // 病（A/B 实测）：`chapter=99` 回 `ok:true`、真起了 `agent-5`——审计员去检查一本不存在的第 99 章。
      // ⛔ 不在 `dispatch-assembly.js` 里加第二份 outline 读取：动作层已经读过 `assignMeta`，就用这一份。
      if (spec.kind === 'audit') {
        const auditN = Number(body.chapter)
        const chapterCount = Array.isArray(assignMeta.outline?.chapters) ? assignMeta.outline.chapters.length : 0
        if (!Number.isSafeInteger(auditN) || auditN < 1 || auditN > chapterCount) {
          return reject(400, `agent-assign(audit) 的 chapter 越界：第 ${String(body.chapter)} 章不在 outline 里`
            + `（本书共 ${chapterCount} 章，合法范围 1..${chapterCount}）`)
        }
      }
      // 2026-12 站路由那一轮（ADR-0061 决策 4）：skill 名做**一致性闸**，⛔ 不换参数名——
      // `final-check` 的 `shapeRel` 指向共享文档，没有一一对应的独立模板。传了就必须等于这一档的
      // 语料 skill 名（`corpusSkillName(shapeRel)` 现算）；不等是**这次请求不成立**（400），
      // 不是仓内形状坏了（500），所以放在读模板之前。
      // 样例只属于站 5（第 2 关）。别的关派不到它——这一档的值是
      // 「第 2 关拍板时选的那几张卡」，不在第 2 关时那几张卡还没有被用户拍过。
      if (spec.kind === 'style-sample' && String(assignMeta.pendingGate ?? '') !== '2') {
        return reject(409, '样式样例只在第 2 关（站 5）派：先在站 5 拍板卡上选卡、换卡后重拼')
      }
      // 写作面两档派单前先过样例形状闸——最新一版样例存在却没通过
      // （长度／选中卡／抄源）就**拒派**：驳回重拼由用户换卡触发，机器不自己重试。
      if (spec.writesShards === true) {
        const sampleProblem = styleSampleGateProblem(project, assignMeta)
        if (sampleProblem !== null) return reject(400, sampleProblem)
      }
      if (typeof body.skill === 'string' && body.skill.trim() !== '') {
        const expected = corpusSkillName(spec.shapeRel)
        if (String(body.skill) !== expected) {
          return reject(400, `agent-assign 的 skill 与 dispatchKind 不一致：${spec.kind} 这一档是 ${expected}，实得「${body.skill}」`)
        }
      }
      // 每档的值本来就来自身处那一段的 brief（章级的值在 chapters、范例章的值在 gold……），
      // 所以「只在领到那一段任务时派」是**值从哪来**这条事实本身，不是额外限制。
      // 按需校验预算：`pattern-select`／`excerpt-pick` 的派单件只读 `stage`／`resourceRoot`／
      // `dir`／`dispatch`（它们的模板不消费 task／outputs／promptPack），不该被当前站的交办
      // 8,192 预算连坐；其余各档仍逐字消费该段 brief，照旧在拼派单前过同一把尺子。
      const enforceBudget = spec.kind !== PATTERN_SELECT_KIND && spec.kind !== EXCERPT_PICK_KIND
      let assignBrief = buildStageBrief(project, { enforceBudget })
      // 选材判簇只在站 2（知识点图那一屏、还没确认之前）派：那时 `pendingStage` 可能是 null
      // （卡片已在等人看），所以给它一份最小 brief（resourceRoot／dir 与空登记行），⛔ 不放宽别的档。
      if (spec.kind === EXCERPT_PICK_KIND) {
        if (assignMeta.status !== 'awaiting-explore' || assignMeta.exploreConfirmed === true) {
          return reject(409, '选材判簇只在站 2（知识点图那一屏、确认之前）派：先在站 2 上选文海拾贝再派')
        }
        if (assignBrief === null) {
          assignBrief = {
            stage: spec.stage,
            resourceRoot: RESOURCES_DIR,
            dir: projectDir(project),
            dispatch: { read: [], produce: [] },
          }
        }
      }
      // ── 2026-12-14：`audit` 这一档在**终检**那一段也能派 ────────────
      // 病（真机 `book-mxle087e`）：终检按分查点名改了 10 章正文（合法动作：P1/P2 要改）⇒ 那 10 章的
      // `工作区/audit-NN.md` 当场比正文旧（`chapterGateMiss` 判「这一章没验过」，那条判据**不放宽**），
      // 而机器唯一接受的重审口子 `agent-assign(audit)` 只认 `brief.stage === 'chapters'` ⇒ 想在终检补审
      // 只能 409，于是只剩豁免一条路（没有人类入口）⇒ 书永久停在终检。
      // 为什么这条窄例外不违反「值是 brief 给的」：`audit` 那一档的值**一条都不来自终检 brief**——
      // 章号是调用方给的、`auditRound`／`boundary`／`formGuide`／`packLaws` 全是读盘／读登记，
      // 拼装器从 brief 只取 `resourceRoot`／`dir`（与哪一段无关）＋ 一张审计模板不用的登记表。
      // ⛔ 不放宽别的档：其余各档的值仍逐字来自**它们自己那一段**的 brief。
      const briefStage = assignBrief === null ? null : assignBrief.stage
      const finalAuditDispatch = spec.kind === 'audit' && briefStage === 'final'
      if (assignBrief === null || (briefStage !== spec.stage && finalAuditDispatch === false)) {
        const where = assignBrief === null ? '当前没有在等主笔动手（先 stage-brief 领任务）' : `当前在等的是「${assignBrief.stage}」那一段`
        return reject(409, `这一档派单要等「${spec.stage}」那一段的任务说明（${where}）——${spec.kind} 的值逐字来自那一段的 brief`)
      }
      // 形状出处：九份是模板文件全文；终检那一档是 `audit-and-testing.md` §十 的「终检分查」一节。
      // 读口回分档答案——**缺 ⇒ 仍在同一处 500 拒收**（状态码不变：
      // 这是仓内形状坏了，不是这本书的问题），但文案**点名「读不出」＋ rel ＋ reason**，不再让它
      // 溜到拼装器那里报成「模板缺承重段」（那句属于「模板在、但少了某段」，不是这一档）。
      // ⚠️ `final-check` 那一档带 `section`：迁移后也走同一个显式 500（先读全文、再切节、切不出仍是
      // 「读不出」的形状）——它今天已经是对的，⛔ 不许把那个好形状改坏。
      const rawShape = readResource(spec.shapeRel)
      const shapeText = rawShape.ok
        ? (spec.section === undefined ? rawShape.text : pickSections(rawShape.text, [spec.section]))
        : ''
      if (!rawShape.ok || String(shapeText).trim() === '') {
        const why = rawShape.ok ? (spec.section === undefined ? '' : ` 的「${spec.section}」切不出正文`) : ` 读不出（${rawShape.reason}）`
        return reject(500, `派单形状读不出来：resources/${spec.shapeRel}${why}——模板是这一档形状的唯一出处，读不到就不许给半份骨架`)
      }
      let entry
      let values
      let prompt
      try {
        // ── 2026-12 派单入口 ─────────────────────────────────────────────────────────────────
        // 「这一档要哪几位读盘结果」仍住在 `DISPATCH_SPECS[kind].inputs`（唯一一处声明）；入口按
        // **声明序**逐位调下面这张零参闭包表。⚠️ **读盘只住这一层**（`dispatchValues` 是纯函数：
        // 不读时钟、不写随机数、**不碰盘**）；读出来的那几位**当值**传给值层，拼装器一个字节都不读盘。
        // 动作层从此只剩「结果 → HTTP 码 ＋ 落账」：⛔ 不再自己逐位读盘、⛔ 不再从错误消息认预算。
        const readers = Object.fromEntries(
          Object.entries(DISPATCH_INPUT_READERS).map(([name, read]) => [name, () => read(project, assignMeta, body)]),
        )
        entry = buildDispatchPrompt({
          kind: spec.kind,
          input: {
            meta: assignMeta, brief: assignBrief,
            // 本书签名（章节安排那一格按它投影）：契约在这一跳按书夹签名算好，⛔ 拼装器不读盘、不猜。
            contract: contract(project) ?? 'legacy',
            // ⚠️ `chapter`／`material`／`scope` 转数（缺＝NaN⇒400）；`shard` **原样传**——
            // 它可省（缺＝只派一路），但填了就必须合法，静默归一是在替主笔编一个分片号。
            chapter: Number(body.chapter), shard: body.shard,
            material: Number(body.material), scope: Number(body.scope),
            note: textField(body.note, AGENT_ASSIGN_NOTE_MAX),
            // 下游交办注入（ADR-0070 决策 7）：按书读出的选材模式／选中簇／有效范围；拼装器不读盘。
            selectionScope: readSelectionScope(project),
          },
          readers,
          // `{{提示词包}}` 的预算要量「模板填完后的正文」——形状原文已经在上面的读盘点拿到了。
          shapeText,
        })
      } catch (error) {
        // 形状断线是**仓库里的形状出错**（500）；章号／材料号／分路号越界是**这次请求不成立**（400）。
        if (error instanceof DispatchShapeError) return reject(500, error.message)
        return reject(400, String(error instanceof Error ? error.message : error))
      }
      if (!entry.ok) {
        // 失败面是**封闭结果**（决定 1）：今天只长 `reason:'budget'` 这一档。预算档先落一条
        // `textbook/hint`（**既有**事件类型）再 500：带档位、实际字符数、上限，全部读结果字段。
        // ⛔ 不改 500 的文案、不改 400／500 的判法、不截断派单；⛔ 不再从消息文本里正则认预算。
        if (entry.reason === 'budget') {
          appendEvent(project, 'textbook/hint', {
            kind: spec.kind,
            chars: entry.chars,
            limit: entry.limit,
            text: `⚠️ 派单超预算被拒：${spec.kind} 拼出 ${entry.chars} 字符，超了 ${entry.limit} 的硬上限——`
              + '这一路没有派给子助手，账本记这一条备查。',
          })
        }
        return reject(500, entry.message)
      }
      values = entry.values
      // 子会话 prompt 末尾带咨询性的绝对 deadline（真正取消靠下一格 track 的父侧 timer）。
      prompt = promptWithDeadline(entry.prompt)
      // ── 2026-12 章审计循环那一轮：**轮数上限到了就不再派** ──────────────────────────────────
      // 上限判定只住 `chapter-audit-rounds.js`（`auditRoundLimitVerdict()` 判停、
      // `auditDispatchRoundVerdict()` 判「派单这一刻还能不能再开一轮」）；本跳只把那一份判定读出来的
      // 结论与拒绝文案接上。⚠️ 到上限**不是通过**：书停在站 10 等人，⛔ 不静默进站 11。
      // ⚠️ 2026-12-14：`values.auditRound.round` 是**本循环**的下一轮
      // （`readAuditRoundInput()` 按 `auditCycleReading()` 给，⛔ 不是这一生的第几轮）——额度按
      // 「一次收敛循环用了几轮」算；同一个循环里不通过照旧累加、撞上限照旧停。⛔ 不再读
      // `meta.auditRounds[].blocked` 这个按一生轮次存下来的旧布尔（真书第 5 章就是被它挡住的）。
      if (spec.kind === 'audit') {
        const round = values.auditRound.round
        const limit = values.auditRound.limit
        const verdict = auditDispatchRoundVerdict({ round, limit })
        if (verdict.refuse) {
          const row = auditRoundsRowOf(assignMeta, values.chapter)
          appendEvent(project, 'textbook/hint', {
            text: `⏹ 第 ${values.chapter} 章审计本循环第 ${round} 轮被拒：${verdict.reason}。`
              + '这一路没有派给子助手——按设计停在站 10 等人处置（⛔ 不静默进站 11）。',
            auditRounds: row,
          })
          return reject(409, `第${values.chapter}章审计本循环已到 ${limit} 轮上限（第 ${round} 轮不再派）：`
            + `${verdict.reason}。先按未处置清单逐条处置；确实还要多审几轮，由人把本书的 auditRoundsMax 调高之后重派。`)
        }
      }
      // 到界闸（03）：燃料 0 之后又改稿 ⇒ 无波可扣，立即到界、不派发；到界态也一律不再派。
      if (spec.kind === 'audit' || spec.kind === 'cross-audit' || spec.kind === 'final-check') {
        const blocked = checkingDispatchBlocked(project, assignMeta)
        if (blocked !== null) return reject(409, blocked.message)
      }
      if (ctx.subagents === undefined || typeof ctx.subagents.startActivation !== 'function') {
        return reject(500, '宿主没有 AI 服务，这一档派单派不出去——升级宿主或先按老路自己用 subagent 工具派')
      }
      // ── 2026-10 金标准前那一轮（债-15）：并发上限从**承诺**变成**真判据** ────────────────────────
      // 承诺面：九份派发模板（`resources/references/subagent-prompts/` 各带那一节）与各段交办件都逐字写着
      // 「到上限就等一个回来再派下一路——**这是硬约束不是建议**」（模板侧那九份一个字不动；
      // `material-survey` 那一份是书级一路，同一句话换了措辞照旧写着）。
      // 这一跳从前零计数零比较，只会校验档位／章号／材料号就起子代理——超派没人拦。
      //
      // 上限**同源**：逐字取本轮 `buildStageBrief` 的那个字段（`brief.maxConcurrentSubagents`，
      // 由 `workbench-knobs.readMaxConcurrentSubagents(meta.maxConcurrentSubagents)` 派生）
      // ——派单模板里那个数与这里判的那个数是同一份读数，⛔ 不在本跳另读一次 meta／另设一个默认。
      // 计数**同源**：复用暂停那一族的 `countRunningSubagents`（engine）——⛔ 不另写一份计数实现。
      //
      // ⚠️ 判据声称的强度＝实现的强度：`countRunningSubagents` 数的是宿主的**活性位**
      // （`activity` 那一格为 `running` 的条目；**含编排脚本成员**，且「驻留但空闲」也算在跑，
      //  见 engine 那一处注释），不是「正在写」——所以文案只说「在跑」，不说「在写」。
      // ⚠️ `null` ＝ **数不出来**（宿主服务缺席／`listDescendants` 抛错）⇒ **不拦人**：
      // 「不知道」不是「有人在跑」，与 `gates.js` 重做前那道闸同一条口径（`null` 不是 0）。
      // ⚠️ 次序：这一跳排在**参数错（400）与形状断线（500）之后**——上面的档位／章号／shard／模板
      // 校验先说话，超派是「这次请求成立但此刻不该发」⇒ 409。
      // ⛔ 不排队、不等待（那会新开一个机制）：只**拒收并点名**，让主笔自己等一路回来。
      // ── 返工优先 ＋ WIP ≤ 3 ─────────────────────────────────────────────────────────────
      // 章写队列（返工／待写／blocked）只住 `chapter-audit-rounds.chapterWriteQueue()` 一处；
      // 本跳只按它拒单：① blocked 章跳过继续（⛔ 不再派返工）② 有返工时先写返工 ③ WIP 硬上限 3。
      if (spec.kind === 'writing') {
        const queue = chapterWriteQueue(project, assignMeta)
        const wantN = Number(body.chapter)
        if (Number.isSafeInteger(wantN) && queue.blocked.some((entry) => entry.n === wantN)) {
          return reject(409, `第 ${wantN} 章已到审计轮数上限、标 blocked：这一章跳过继续（⛔ 不再派返工也不派新写），`
            + '先把未处置清单交人处置；别的章照旧往前走。')
        }
        if (Number.isSafeInteger(wantN) && queue.rework.length > 0 && !queue.rework.some((entry) => entry.n === wantN)) {
          return reject(409, `返工优先：还有 ${queue.rework.length} 章带着未处置的审计条目（${queue.rework.map((entry) => `第 ${entry.n} 章 ${entry.open} 条`).join('、')}）。`
            + '先把这些章修完、销账，再派新的写作 AI。')
        }
      }
      const configuredCap = Number(assignBrief.maxConcurrentSubagents)
      // WIP ≤ 3（票面硬上限）：用户把旋钮拧得更大也按住 3；拧得更小按用户的。
      const cap = Number.isSafeInteger(configuredCap) && configuredCap >= 1 ? Math.min(configuredCap, 3) : 3
      if (Number.isSafeInteger(cap) && cap >= 1) {
        const runningNow = await countRunningSubagents(ctx, sessionId)
        if (runningNow !== null && runningNow >= cap) {
          return reject(409, `并发上限是 ${cap} 路，现在已经有 ${runningNow} 路在跑——等一路回来再派这一路`
            + '（交办件与派发模板里那句「到上限就等一个回来再派下一路」就是这一条）。')
        }
      }
      // ⚠️ **父级必须是主笔本人**（落地时实测钉死的一条）：这一跳要的是
      // **续接型**子代理（宿主 `startActivation` ＋ `delivery: 'parent'`）。
      // ⚠️ **接口沿革（0.2.2-rc.3）**：旧的「续接型专用起法」已并进
      // `startActivation({ provider, label, prompt, parent, signal, delivery })`——`prompt`／`parent`
      // **平铺在 spec 顶层**（rc.1 的 `request` 子对象上游已撤掉，出处见
      // `docs/reference/dsh-subagent-contracts.md` §6），`delivery` 决定拿回来
      // 的是哪一种：`'parent'` 才把结算报告送回直接父级（续接型那一支），`'caller'` 只把结果交给
      // 调用方。本仓另外两处一次性调用（`content-lib.js`／`patterns-ops.js`）用的正是后者。
      // ⛔ 别照旧字段名硬套。
      // 另：出货 `standard` 已撤掉 `backgroundMode: continuable` 那个配置键（可续接直接写在实现里），
      // 所以 `preset/textbook.patch.yml` 的 tool-subagent 那一行**不再有**这一项。
      // 续接型子代理**没有 run 句柄**，它的结果由宿主在结算时送回**它的直接父级**，
      // 而 `send_message`（中途引导）的许可判据也是「发送者的直接父级／直接续接子代理」。
      // 所以只有把子代理挂在主笔自己的会话下，「报告回得来 + 中途引导够得着」这两条才同时成立。
      // ⛔ 不另造第二套接线：`parents`/`getParent` 那一套是给「一次性子代理 ＋ 调用方自己 await 结果」
      // 的既有调用点（`content-lib.js` / `debug-spawn`）用的，投递模型与本票不同，不动它。
      const parent = typeof ctx.agents?.get === 'function' ? ctx.agents.get(sessionId) : undefined
      if (parent === undefined) {
        return reject(500, '派单派不出去：找不到这个会话的主 AI（子代理要挂在主笔自己的会话下，报告才回得来）——确认主笔正活着再重试')
      }
      // ── 2026-12 章审计二期：审计派单前先给**上一轮**报告留档 ────────────────────────────────
      // 必须在 `startActivation` 之前：审计员一开跑就可能覆盖同一个 `audit-NN.md`。
      // 没有旧报告时跳过（第一轮没有历史可留）；轮次＝既有快照数 ＋（有旧报告 ? 2 : 1），hint 里带它。
      const auditSnapshot = spec.kind === 'audit'
        ? snapshotChapterAuditBeforeDispatch(project, values.chapter, {
          round: values.auditRound?.lifetimeRound ?? null,
          reportPath: values.auditRound?.reportPath ?? null,
        })
        : null
      let started
      try {
        started = await ctx.subagents.startActivation({
          provider: SUBAGENT_PROVIDER,
          label: values.label,
          prompt: [{ type: 'text', text: prompt }],
          parent,
          // 这个 signal 只掌「入队握手」那一段（上游：`owning the operation only until inbox acceptance`），
          // **不是子代理的寿命上限**——子代理被收下之后照旧自己跑完。
          signal: AbortSignal.timeout(60 * 1000),
          // **续接型那一支**：结算报告送回直接父级（主笔），本地孩子进父级目录、可跨重启冷恢复。
          delivery: 'parent',
        })
      } catch (error) {
        return reject(500, `派子代理失败：${String(error instanceof Error ? error.message : error)}`)
      }
      trackSubagentDeadline(ctx, project, {
        started,
        childId: typeof started?.childId === 'string' && started.childId !== '' ? started.childId : null,
        parent,
        label: values.label ?? null,
      })
      // 复核启动那一跳：章审计（含机器自动重审/主笔自派）、跨章审计、终检五路的派发都计波；
      // 同一份指纹批里后续并行的多路由 `noteCheckingWave` 按指纹去重，只扣第一次。
      if (spec.kind === 'audit' || spec.kind === 'cross-audit' || spec.kind === 'final-check') {
        noteCheckingWave(project)
      }
      // 发现轮双审：派出去的这一个普通章审计轮号记进 `checkingState.discovery.rounds[章]`
      // （当前稿已有两次／不在发现期 ⇒ 这一跳空转；幂等）。
      if (spec.kind === 'audit') {
        recordDiscoveryRound(project, values.chapter, values.auditRound?.lifetimeRound ?? auditSnapshot?.round)
      }
      // 派单记录进账本（`label` 那一栏照用）：工作台照旧看得见每一路，产物入口照旧按 label 派生。
      // 派单那一刻把样式样例版次记进账本——这就是**钉版**的落点：
      // 已派出的章从此不再因换样例而改写（`style-sample.js` 的 `styleSamplePinOf()` 按它读）。
      appendEvent(project, 'textbook/agent-start', {
        label: values.label,
        ...artifactDataForLabel(values.label, goldN(assignMeta), project),
        ...(values.styleSample === undefined || values.styleSample === null
          ? {}
          : { styleSample: { version: values.styleSample.version, path: values.styleSample.path } }),
        // 2026-12 组合形态那一轮（`spec.md` D10）：派单那一刻钉下所依据的 `章节形态.md` 内容 hash——
        // 章交工那一跳拿它跟现算的版本比（不一致 400「规范过期，重领 brief」）。
        // ⚠️ 只在这本书真有组合（07）且渲染得出 hash 时写；老书这一格不出现（没有钉子就没有比对）。
        ...(values.chapterForm?.available === true && typeof values.chapterForm.hash === 'string'
          ? { chapterForm: { hash: values.chapterForm.hash } }
          : {}),
        // 机器自己发起的那一路（过期检查记录自动重审）记 `machine`——
        // 账本上要能看出「谁让它重新变新鲜的」，⛔ 不冒充主笔派的。
        ...(machine === true ? { reaudit: { by: 'machine' } } : {}),
      }, undefined, machine === true ? 'machine' : 'agent')
      const startedChildId = typeof started?.childId === 'string' && started.childId !== '' ? started.childId : null
      // 派发映射的唯一写点：成功拿到 childId 之后为**章级四档**（写两档 ＋ 检查两档）各落一条
      // 派发记录；其它档位不进。⛔ 不改 `agent-start` 事件（不把 childId 写进任何用户可见事件／文案）。
      // 写作两档仍走 `recordWriterDispatch`（与旧的写作映射逐字同形）；检查两档只进派发记录。
      if (CHAPTER_DISPATCH_KINDS.has(spec.kind) && startedChildId !== null) {
        const dispatchChapter = spec.kind === 'gold-writing' || spec.kind === 'gold-audit'
          ? goldN(assignMeta)
          : values.chapter
        try {
          if (WRITER_DISPATCH_KINDS.has(spec.kind)) {
            recordWriterDispatch(project, {
              childId: startedChildId,
              kind: spec.kind,
              chapter: dispatchChapter,
              shard: values.shard ?? null,
              label: values.label,
            })
          } else {
            recordChapterDispatch(project, {
              childId: startedChildId,
              kind: spec.kind,
              chapter: dispatchChapter,
              label: values.label,
            })
          }
        } catch { /* 映射内务坏了不拖垮派单 */ }
      }
      if (ASSEMBLY_WATCH_KINDS.has(spec.kind) && startedChildId !== null) {
        // 派单成功后推进投递：之前因没有写作小助手而等待的 signal 按新映射补投。
        try {
          await advanceMidrun(ctx, project)
        } catch { /* 通道内务坏了不拖垮派单 */ }
      }
      // ── 2026-12 站路由那一轮 · **分片落齐后由机器自己拼章**（真机基线：主笔手动调 24 次）────────
      // 触发点＝执笔小助手**结算**（宿主 `SubagentActivation.result`，形状出处
      // `docs/reference/dsh-subagent-contracts.md` §6）：小助手只落分片，它一交回，分片就在盘上，
      // 机器立刻按分片对账拼章（同输入不重复写；判据全在 `chapter-auto-assemble.js`）。
      // ⚠️ 只挂 `writing`／`gold-writing` 两档（写分片的那两档）——别的档结算时没有分片要拼，
      //    多扫一遍是白读盘（而且 `audit` 那一档结算时正文早该在盘上了）。
      // ⚠️ **不 kick**：拼章不改状态机进度（下一步仍是主笔派审计），多推一趟状态机只会多一份
      //    `kick` 不幂等的风险。
      // ⚠️ `result` 缺席（旧桩／外部 provider）⇒ 什么都不挂：⛔ 不假装能观察结算。
      if (ASSEMBLY_WATCH_KINDS.has(spec.kind)
        && started?.result !== undefined && started?.result !== null
        && typeof started.result.then === 'function') {
        void started.result
          .then(
            () => {
              if (startedChildId !== null) {
                try { recordWriterDispatchOutcome(project, startedChildId, 'settled') } catch { /* 映射内务 */ }
              }
              try { reconcileReadyChapters(project) } catch { /* 对账是内务，坏了不许拖垮派单 */ }
            },
            () => {
              if (startedChildId !== null) {
                try { recordWriterDispatchOutcome(project, startedChildId, 'failed') } catch { /* 映射内务 */ }
              }
            },
          )
          .catch(() => { /* 结算钩子是内务：钩子本身抛了不许拖垮派单 */ })
      }
      // ── 2026-12 章审计二期（commit 26bc9db8）：**章审计的结算钩子**（三支都在 `recordChapterAuditSettlement` 里）──────
      // 形状与上面 `.then` 同一族：宿主的 `SubagentActivation.result` 结算时才醒（契约见
      // `docs/reference/dsh-subagent-contracts.md` §6）。⚠️ 只挂 `audit` 一档：
      // `gold-audit` 走自己的 `audit-submit`，别的档没有「章审计报告」要判。
      // ⚠️ 两个回调**都传**（而不是 `.then(...).catch(...)`）：reject 支要带错误文本落 hint，
      // 不是被当成 teardown 静默吞掉；`.catch` 只兜「落账本身抛了」这一种，保证钩子永不外泄。
      if (spec.kind === 'audit'
        && started?.result !== undefined && started?.result !== null
        && typeof started.result.then === 'function') {
        void started.result
          .then(
            (result) => {
              if (startedChildId !== null) {
                try { recordChapterDispatchOutcome(project, startedChildId, 'settled') } catch { /* 映射内务 */ }
              }
              recordChapterAuditSettlement(ctx, project, values.chapter, auditSnapshot, { stopReason: result?.stopReason })
              // **机器自己派的那一路**交回之后要接着走下一批
              // （真书 10 章过期、一趟最多 3 路 ⇒ 不收这一下，剩下 7 章就再没人派）。
              // ⚠️ 只对机器派的那一路 kick：主笔自己派的审计照旧**不** kick（推状态机是主笔的节拍，
              //    多推一趟只会多一份 `kick` 不幂等的风险——与上面「不 kick」那条同一条理由）。
              if (machine === true) continueStaleReaudit(ctx, project)
            },
            (error) => {
              if (startedChildId !== null) {
                try { recordChapterDispatchOutcome(project, startedChildId, 'failed') } catch { /* 映射内务 */ }
              }
              recordChapterAuditSettlement(ctx, project, values.chapter, auditSnapshot, { error })
            },
          )
          .catch(() => { /* 结算钩子是内务：落账坏了不许拖垮派单 */ })
      }
      // `gold-audit` 的结算报告由主笔经 `audit-submit` 交回，这里只把派发记录收口
      // （它跑完了就不该再被界面说成「正在检查」）。
      if (spec.kind === 'gold-audit'
        && started?.result !== undefined && started?.result !== null
        && typeof started.result.then === 'function') {
        void started.result
          .then(
            () => { if (startedChildId !== null) try { recordChapterDispatchOutcome(project, startedChildId, 'settled') } catch { /* 映射内务 */ } },
            () => { if (startedChildId !== null) try { recordChapterDispatchOutcome(project, startedChildId, 'failed') } catch { /* 映射内务 */ } },
          )
          .catch(() => { /* 结算钩子是内务：落账坏了不许拖垮派单 */ })
      }
      // ── 2026-11 读者问卷代笔那一轮：**写卷那一档的 `childId` 要落账** ─────────────
      // 回卷之后靠它找回**同一个**子助手（冷恢复 `send_message(agent_id=meta.questionnaireAgentId)`）。
      // ⛔ 不落 `state`（那是会话层临时态，宿主机一重启就没了）、⛔ 不另开账本、⛔ 不写进
      // `project.json` 之外的地方——就这一格。
      // ⚠️ 只在**写卷那一档**写：其它十档的 `childId` 不需要回卷后找回（一次性小助手）。
      // ⚠️ 只写真拿到的那个（`childId` 缺失⇒ 不写一个 `null` 冒充“已记着”）；下一次派写卷小助手会覆盖它
      // （那是**对**的：旧那一份的意图件已被新一轮替代，回卷该由写这一份卷的人来读）。
      if (spec.kind === QUESTIONNAIRE_AUTHOR_KIND && startedChildId !== null) {
        updateMeta(project, (state) => { state.questionnaireAgentId = startedChildId })
      }
      const reply = accept({
        project,
        agentId: started?.childId ?? null,
        label: values.label,
        kind: spec.kind,
        template: spec.shapeRel,
        promptChars: prompt.length,
      })
      // ── 2026-12 组合形态那一轮：选卡那一档把**结算 promise** 挂在回包对象上（不进 json）──────
      // AFK 的站 7 要等它交回那份四格 JSON 才验六条；`delivery: 'parent'` 的 `result` 结算时带
      // 子代理最后一条 assistant 输出（`docs/reference/dsh-subagent-contracts.md` §6 的
      // `SubagentResult.output`）。⚠️ 走 HTTP 的主笔读不到它——这一格有意只给进程内调用方
      // （`afk-takeover.js`）；宿主不给 `result`（旧桩／外部 provider）⇒ 不挂，⛔ 不假装能观察结算。
      if ((spec.kind === PATTERN_SELECT_KIND || spec.kind === EXCERPT_PICK_KIND) && started?.result !== undefined && started?.result !== null) {
        reply.result = started.result
      }
      return reply
    }
    case 'map': {
      // **只读**操作地图。回包四项事实 ＋ 当前可用的语料条目名单；
      // 事实全部现算（来源表见 `src/workflow/workbench-map.js` 的文件头），⛔ 不写盘、⛔ 不改 meta。
      // 归属守卫与同族 `session-book` 动作同一条。
      const mapMeta = assertSessionOwned(project, sessionId)
      return accept({ project, map: await workbenchMapOf({ project, meta: mapMeta }) })
    }
    case 'stage-brief': {
      // 主 AI 领任务：当前 pendingStage 的**站卡／起草卡** ＋ 交付所必需的机器格（
      // `stageBriefPayload()` 按站裁；方法论与整份 brief 自此后不再上这一跳）。
      assertSessionOwned(project, sessionId)
      // 2026-10 确认点重构那一轮（票面落点 (c)）· **派单前的硬闸**：
      // 站 5 的前置（站 4 的结论件 ＋ 它指的那份正文）缺一件 ⇒ 这一站**不开**、当场报错，
      // ⛔ 不交一份指不到东西的派单件出去（旁证缺**不**走这里——那是降级：指针块里多一句照开）。
      {
        const blocked = stageDispatchPreconditionProblem(project)
        if (blocked !== null) return reject(409, blocked)
      }
      // **拼装写盘从读函数里挪出来**——`buildStageBrief` 从此只读；
      // 终检汇总件（读齐五份 → 写 `工作区/报告/final-summary.md`）由这一处调用方显式拼。
      // ⚠️ 只在**终检那一站**拼：其余阶段不该因为一次「领任务」就写别人的产物。
      if (readMeta(project)?.pendingStage === 'final') refreshFinalAuditSummary(project)
      // 站 7 的按图清单同理：领任务这一跳现算并覆盖写 `工作区/outline-order.md`（⛔ 读函数不写盘）。
      if (readMeta(project)?.pendingStage === 'outline') refreshOutlineOrderFile(project)
      const brief = buildStageBrief(project)
      if (brief === null) {
        return accept({ brief: null, message: '当前没有待办任务（机器没在等你）。' })
      }
      // 2026-12 站路由那一轮（ADR-0061 决策 3／10）：**站 8 的注入面切到站卡**——回包只给
      // `card` ＋ 交付所必需的机器格（清单在 `STAGE_BRIEF_CARD_ONLY_STAGES`）。2026-12 深度第五轮
      // 补上 `merge` 之后**八站全覆盖**（生产枚举 `ACT_STAGES` 的每个成员都登记在两张表里，漏一格由
      // 覆盖判据红）。⚠️ 切换只在**回包**这一跳：`buildStageBrief()` 本身一个字不动，
      // 既有判据与 `agent-assign` 照旧按字段读它。
      return accept({ brief: stageBriefPayload(brief) })
    }
    case 'progress': {
      // 主 AI 上报进度（工作台状态卡实时显示；不需要征求用户同意）。
      assertSessionOwned(project, sessionId)
      const progressMeta = readMeta(project)
      if (progressMeta !== null && progressMeta.pause !== null && progressMeta.pause !== undefined) {
        return reject(409, '已在暂停，请先点继续（▶）再上报进度')
      }
      // 2026-10 金标准前那一轮 · 债-11：越界 `chapter`／枚举外 `stage` 以前在这里判成 `null`
      // ——**不拒收、不提示、不记账**（另一半「静默丢而不报错」是 `.scratch/premature-announce/02`
      // 的地盘；本票只做**强度**那一半）。今天：**拒收并点名**，判据单一出处＝
      // `domain-rules.progressFieldProblem`（上限那一半由这里把本书章数传进去才判得动）。
      // ⚠️ 处置沿用既有的 B 类（调用方自己把请求写错）：裸 400，**不落**「交工被拒」那条账
      // （记成「交工被拒」会让工作台事件行说假话——见本文件那段 A/B 分类注释）。
      const chapterTotal = Array.isArray(progressMeta?.outline?.chapters) ? progressMeta.outline.chapters.length : 0
      const fieldProblem = progressFieldProblem(body.chapter, body.stage, chapterTotal)
      if (fieldProblem !== null) return reject(400, fieldProblem)
      const label = textFieldRaw(body.label, PROGRESS_LABEL_MAX)
      const detail = textFieldRaw(body.detail, PROGRESS_DETAIL_MAX)
      // 2026-10 金标准前那一轮 · 债-13：这一行会**原样上屏**（`src/ui/event-cards.js` 的
      // `⏳ ${extra}`），所以先过最薄的形状判据（替用户记动作／承诺没发生的事）——命中即拒收并点名。
      const lineProblem = progressLineShapeProblem(`${label}${detail === '' ? '' : ` ${detail}`}`)
      if (lineProblem !== null) return reject(400, lineProblem)
      appendEvent(project, 'textbook/progress', { label, detail })
      // F35（2026-08-20 走查）：主 AI 上报章节流水线阶段（chapter+stage）→ 结构化账本
      // meta.chapterPipeline[n-1]={stage,updatedAt}；demo 豁免；旧账本 ?? [] 兜底。
      // 走单一入口（当场新读）：原先这里还自己写了一次 `updatedAt`（形状）；
      // 「最后动静时刻」只归上面那记「记一笔」所有。
      // 合法性**已经在上面由 `progressFieldProblem` 判过**
      // （判据单一出处）——这里只取结构化值，不再自己判一次「这个 stage 在不在枚举里」
      // （第二份判据必然与第一份漂；原先那一行就是同一个 `includes` 的第二份副本）。
      const chapterN = body.chapter === undefined || body.chapter === null ? null : Number(body.chapter)
      const stage = body.stage === undefined || body.stage === null ? null : String(body.stage)
      if (chapterN !== null && stage !== null) {
        // 这一段抽成**唯一写入口**（`engine.recordChapterStage`）——
        // 演示支从那一票起也落这一笔（它自己那几步，见 `demoWriteChapters`），两边共用同一处口径。
        // ⚠️ 原先这里那条 `if (state.demo === true) return` 的 **demo 守卫已删**：它护的那句话是
        // 「演示通道不上报 `progress`，这一段没有内容可记」，而本票之后演示支**自己也记**这一格 ⇒
        // 那句话不再成立，守卫留着只会变成「同一份上报，真书记、演示书记一半」的无理由不对称。
        // 那条分叉的登记（`src/demo-exemptions.js` 的 `chapter-pipeline-ledger`）随之**关闭**。
        recordChapterStage(project, chapterN, stage)
      }
      // 上报进度后让状态机照账本重推导（幂等，runLoop 会在等待点停下）：
      // 铺章全写完的瞬间在这里停下等人过目（F18）；其它阶段照旧推进。
      void kick(ctx, project)
      return accept({ project })
    }
    // ── 2026-10 知识图那一轮：老书那颗「补一份知识点图」的键（**入口**这一半）──────────
    // 机制一个字都不在这里：读细目／回原文取行段／重拼／形状闸全在 `../knowledge-graph-build.js`
    // 这一格只做入口该做的三件——归属、**把界面那三条可见性在盘上兑现一遍**（界面读的是
    // 回包里的 `meta` ＋ 合并件正文，这里是权威事实的那一份）、把动作交出去并把结果译成人话。
    // ⚠️ 三条守卫只用来说「界面那颗键不该出现、却有人直接把动作发了过来」：界面侧由
    //    `src/ui/knowledge-graph-backfill.js` 的 `graphBackfillEntry` 同一条判据挡住。
    // ⛔ 这一格**不预告成败**、不自己读材料：落不落得下来只有机制知道。
    case 'knowledge-graph-backfill': {
      assertSessionOwned(project, sessionId)
      const backfillMeta = readMeta(project)
      if (backfillMeta === null) throw new Error(`unknown project ${JSON.stringify(project)}`)
      // ③ 非演示书：演示书的产物是**录制基线**，机器补图会把基线弄过期（§四.1）。
      if (backfillMeta.demo === true) {
        return reject(409, '演示书补不了知识点图（它那条流程是录好的，图补不进去）')
      }
      // ① 老书＝已交出过材料报告（合并件就是那一步落的）。
      if (backfillMeta.exploreConfirmed !== true) {
        return reject(409, '这本书还没交出过材料报告，先走完那一步再来补图')
      }
      // ② 合并件缺图键（两个图键都在＝图已在）：⛔ 不在已有图上再补一遍——那会把两个键整个重写，
      // 而那一轮对齐出来的跨材料边正是写在 `edges` 里的。
      const backfillInputs = readBookGraphInputs(project)
      if (Array.isArray(backfillInputs.merged?.cards) && Array.isArray(backfillInputs.merged?.edges)) {
        return reject(409, '这本书已经有知识点图了，不用再补')
      }
      const backfill = applyKnowledgeGraphBackfill({
        projectId: project,
        ledger: { updateMeta, appendEvent },
      })
      if (!backfill.ok) {
        // 失败＝图不落地（那一跳已经把这趟的两个键撤掉／一个字节都没写）⇒ 回一句人话。
        // 零源书那一档（形状闸的空扫守卫判 `cards-empty`）单独说清，别让用户对着「形状闸」猜。
        const codes = new Set((backfill.gate?.problems ?? []).map((problem) => problem?.code))
        if (codes.has('cards-empty')) {
          return reject(400, '这本书还没有可用的重点（一条知识点都没有）——图要有知识点才拼得出来。原来那些东西一个字没动。')
        }
        return reject(400, backfill.stage === 'gate'
          ? '拼出来的图没通过形状检查，没让它落到盘上。原来那些东西一个字没动。'
          : '这本书的文件里凑不出一张图（缺材料正文，或回不到原文那一行）。原来那些东西一个字没动。')
      }
      return accept({ project })
    }
    // ── 2026-10 读者边界那一轮：读者情况问卷的往返通道（给出 → 手粘 → 落书夹）──
    // ⚠️ 这一对动作**不是闸门、不是放行条件**：不改相位、不驱动流程（回卷件自己就是证据；
    // 「回卷件在不在」不驱动任何流程，spec §6.2 H）；注入面各落一条 hint（
    //    两跳各自的 `return accept` 之前那一行）。连「必须有一次表态」也不看——它是可选动作
    //    （老书那一档由 §3.9 的入口判据管，不在这里拦）。
    case 'reader-questionnaire-issue': {
      // 归属守卫：与目录里 `session-book` 的其余 48 个动作同一条（闭包）。
      assertSessionOwned(project, sessionId)
      const questionnaireMeta = readMeta(project)
      if (questionnaireMeta === null) return reject(404, '项目不存在')
      // 合并件缺失／没有知识点 ⇒ 发不出卷（说清是哪一条，⛔ 不写半份空问卷）。
      const merged = readReaderQuestionnaireKnowledgeMap(project)
      if (merged === null) {
        return reject(409, '这本书还没有知识地图（合并件不在）——先等探查那一步把知识点挑出来，再来发问卷')
      }
      const { slices, degraded, note } = effectiveReaderSlices(merged)
      if (slices.length === 0) {
        return reject(409, '这本书的知识点还是空的——等探查挑出知识点之后才发得出问卷')
      }
      // 逐条那层的取条规则（合计 ≤30、按组轮转）要**轮转的轴**——它就是合并件里
      // 既有的分组顺序（`chapterSuggestion`）；没有任何分组时退化成按卡片顺序（`knowledgePoints`）。
      // ⚠️ 两样都只从**这一个合并件**现读（⛔ 不在动作层另算一份）。
      const { groups, cardOrder } = readerQuestionnaireOrdering(merged)
      // AI 写的那份题面（`工作区/问卷题面.json`）经
      // **唯一读侧**读（`readReaderQuestionnaireText`）——读不到（没交／被归档走）⇒ `null` ⇒ 卷子
      // 退回今天的干清单（⛔ 不抛、⛔ 不卡发卷）；读到了就插进固定行型（**行型一个字不改**）。
      const questionnaireText = readReaderQuestionnaireText(project)
      const text = renderReaderQuestionnaire({ bookName: questionnaireMeta.name, slices, degraded, note, groups, cardOrder, questionnaireText })
      writeWork(project, READER_QUESTIONNAIRE_ISSUED_FILE_NAME, text)
      // 发卷之后给主会话一条机器指针（「回卷再处理」）——状态回包不含问卷，
      // 这份件是「发出去的是哪一份」唯一的盘上落点。落**既有**类型 `textbook/hint`
      // （`machine: 'key-notice'`），⛔ 不新增事件类型、不改相位。
      appendEvent(project, 'textbook/hint', {
        text: keyNoticeText('reader-questionnaire-issue'),
        machine: KEY_NOTICE_MARKER,
      })
      // 「给出方式」＝写进书夹，交给**通用下载路由**（`/textbook/download`，书夹内任何文件都能下载；
      // 文件名会被硬编成 `<书名>.md`，正文首行的标题兜住可读性）。
      return accept({ file: READER_QUESTIONNAIRE_ISSUED_REL, degraded, note })
    }
    case 'reader-questionnaire-submit': {
      assertSessionOwned(project, sessionId)
      const submitMeta = readMeta(project)
      if (submitMeta === null) return reject(404, '项目不存在')
      // ── 2026-10 界面展示重设计那一轮：回卷载荷加 `answerer`（闭集、回卷时必填）────────────
      // 它是「这份是谁填的？」那一声：**此时才问**（发卷时不知道收卷人，不设系统默认）。
      // 形状是 B 类错误 ⇒ 裸 400 点名，⛔ 不落账、⛔ 不写半份回卷件、⛔ 不落半格 meta。
      const answerer = body.answerer
      if (!EXPLORE_CONFIRM_ANSWERERS.includes(answerer)) {
        return reject(400, `请先选「这份是谁填的」（${EXPLORE_CONFIRM_ANSWERERS.join('／')}）——缺了或不在这一档里的回卷不算收回来`)
      }
      // **原文逐字落盘**：⛔ 不 `trim()`、⛔ 不 `slice()` ——「回来那一份与粘的文本一致、长文本不截断」
      // 就是这一条通路存在的理由（现有 note 类字段是 `trim().slice(0,max)`，静默截断）。
      const raw = typeof body.text === 'string' ? body.text : ''
      if (raw.trim() === '') return reject(400, '请先把收卷人填好的内容粘进来（空文本不算收回来）')
      writeWork(project, READER_QUESTIONNAIRE_RETURNED_FILE_NAME, raw)
      // ── 那一轮：收卷人的**唯一写点**（从 `explore-confirm` 挪来）─────────────────────────
      // `meta.answerer`＝谁填了这份问卷（闭集值已在上面验过）；`meta.answererAt`＝收到它的时刻——
      // 面板回执要印「谁填的＋时间」而回卷件正文**不许回写 header**（体例不动），所以时刻只能落在这里。
      // ⚠️ 回卷仍是**可选动作**：不推相位、不落账户流水、不是放行条件；它只是把两格事实记进书账本。
      const answererAt = new Date().toISOString()
      updateMeta(project, (meta) => {
        meta.answerer = answerer
        meta.answererAt = answererAt
      })
      // 回卷到货之后给主会话一条机器指针（「派读卷那一路」）——下一步就是
      // `reader-questionnaire-analyze`，只指文件会把「读卷」留给 AI 自己读，那不是设计路径。
      // 落**既有**类型 `textbook/hint`（`machine: 'key-notice'`），⛔ 不新增事件类型、不改相位。
      appendEvent(project, 'textbook/hint', {
        text: keyNoticeText('reader-questionnaire-submit'),
        machine: KEY_NOTICE_MARKER,
      })
      // 这一跳**不派子代理**——它只是把回卷件落盘。
      // 「读卷那一路」是主笔下一步叫的那支动作 `reader-questionnaire-analyze`（冷恢复／干净重派两档），
      // ⛔ 不在人粘完回卷的同一发里附带起子代理（那一跳的失败该让主笔看见并处置）。
      // 回包给「落在哪 ＋ 多长 ＋ 这一次的收卷人/时刻」：不给正文（正文在盘上；下游读它走同一个文件）。
      return accept({ file: READER_QUESTIONNAIRE_RETURNED_REL, chars: raw.length, answerer, answererAt })
    }
    // ── 2026-11 读者问卷代笔那一轮：**读卷那一路**（回卷件落盘之后由主笔叫）──────
    //
    // 两档，判读口径与结论形状**完全相同**：
    // `resumed`——冷恢复 `meta.questionnaireAgentId` 那**一个**子助手（`send_message`，那一轮实测可行）；
    //   · `rehydrated`——唤不醒（未知 id／历史没了）就新起一路 `questionnaire-analyze`，
    //     交办里注入三件（① 提示词原文可确定性重建／② 意图件／③ 回卷件）。
    // ⚠️ **退回确定性卷不是退路**：题面是 AI 写的，判读也必须是 AI 的（spec「退化与已知窄处」）。
    // ⚠️ **意图件不在盘上 ⇒ 这一路不跑**（退回站 3 `brief.hints` 那条既有教学句）：不拿空意图硬读。
    // ⚠️ **落记录仍由主笔**：这一跳只把「读卷」这一路派出去，`graph-opinion` 一条不在这里发。
    // ⚠️ **判据强度**（票面验收最后一条）：⛔ 不断它读得对，只断「意图件被要求读、结论形状合法、
    //   落笔走同一条路」。
    case 'reader-questionnaire-analyze': {
      assertSessionOwned(project, sessionId)
      const analyzeMeta = readMeta(project)
      if (analyzeMeta === null) return reject(404, '项目不存在')
      // ① 回卷件不在盘上 ⇒ 没得读（不是本票新造的：今天的教学句也是「有件才写」）。
      if (!readerQuestionnaireReturnOnDisk(project)) {
        return reject(409, `这本书还没有回卷件（\`${READER_QUESTIONNAIRE_RETURNED_REL}\` 不在盘上）——先等收卷人交回、你粘回工作台，再来叫读卷这一路`)
      }
      // ② 意图件不在盘上 ⇒ **这一路不跑**，退回今天的教学句（⛔ 不拿空意图硬读）。
      //    ⚠️ 不走派单：那不是错误，是一个合法的「没有可判依据」——所以 200 ＋ `skipped`。
      if (!questionnaireIntentOnDisk(project)) {
        return accept({
          project,
          skipped: 'no-intent',
          message: `写卷那份意图件（\`${READER_QUESTIONNAIRE_INTENT_REL}\`）不在盘上 ⇒ 读卷这一路不跑：`
            + '不拿空意图硬读（不知道当初为什么这么问，判出来的「已经会」就只是字面猜）。'
            + '回卷件仍照旧由你逐条读（站 3 交办里那条既有教学句说的就是那一路）。',
        })
      }
      // ③ 三件注入齐不齐（缺一件 ⇒ 不派，点名缺哪件）。
      const target = readQuestionnaireAnalyzeTarget(project)
      const injections = questionnaireAnalyzeInjectionReading({ ...target })
      if (!injections.ok) return reject(409, injections.message)
      // ④ 冷恢复优先：`meta.questionnaireAgentId` 那**一个** id。
      const childId = typeof analyzeMeta.questionnaireAgentId === 'string' ? analyzeMeta.questionnaireAgentId : ''
      const parent = typeof ctx.agents?.get === 'function' ? ctx.agents.get(sessionId) : undefined
      if (parent === undefined) {
        return reject(500, '读卷那一路派不出去：找不到这个会话的主 AI（子代理要挂在主笔自己的会话下，报告才回得来）——确认主笔正活着再重试')
      }
      // 冷恢复那一跳的正文：把「你上一轮写的那份卷回来了」＋ 三件的路径 ＋ 形状交给它。
      const resumePrompt = promptWithDeadline(readerQuestionnaireAnalyzeResumePrompt({ childId, injections }))
      let resumeTier = null
      let coldError = null
      if (childId !== '' && typeof ctx.subagents?.sendMessage === 'function') {
        try {
          await ctx.subagents.sendMessage(parent, childId, [{ type: 'text', text: resumePrompt }], {
            signal: AbortSignal.timeout(60 * 1000),
          })
          resumeTier = 'resumed'
          // 冷恢复没有 `started` handle ⇒ 到点走 `interrupt(childId, {kind:'ancestor', agent:parent})`。
          trackSubagentDeadline(ctx, project, {
            childId,
            parent,
            label: '读者情况问卷读卷（冷恢复）',
          })
        } catch (error) {
          coldError = String(error instanceof Error ? error.message : error)
        }
      } else if (childId !== '') {
        coldError = '宿主没有 AI 服务（ctx.subagents.sendMessage），冷恢复那一档派不出去'
      } else {
        coldError = '书账本里没有 `meta.questionnaireAgentId`（没派过写卷 AI）'
      }
      if (resumeTier === null) {
        // ⑤ 唤不醒 ⇒ 新起一路上下文干净的重派（三件注入补齐）。
        if (ctx.subagents === undefined || typeof ctx.subagents.startActivation !== 'function') {
          return reject(500, '宿主没有 AI 服务，读卷那一路派不出去——升级宿主再试')
        }
        let prompt
        try {
          const spec = dispatchKindSpec('questionnaire-analyze')
          const raw = readResource(spec.shapeRel)
          if (!raw.ok) {
            return reject(500, `读卷模板读不出来：resources/${spec.shapeRel}（${raw.reason}）——模板是这一档形状的唯一出处，读不到就不许给半份骨架`)
          }
          // 读卷那一档同票接入口：失败面照旧——`DispatchShapeError` ⇒ 500、
          // 其余 ⇒ 400；预算档也落 500（同一 message，**不落 hint**，与今天一致）。
          const entry = buildDispatchPrompt({
            kind: 'questionnaire-analyze',
            input: { meta: analyzeMeta, brief: buildStageBrief(project), selectionScope: readSelectionScope(project) },
            readers: { questionnaireAnalyze: () => target },
            shapeText: raw.text,
          })
          if (!entry.ok) return reject(500, entry.message)
          prompt = promptWithDeadline(entry.prompt)
        } catch (error) {
          if (error instanceof DispatchShapeError) return reject(500, error.message)
          return reject(400, String(error instanceof Error ? error.message : error))
        }
        try {
          const started = await ctx.subagents.startActivation({
            provider: SUBAGENT_PROVIDER,
            label: '读读者情况问卷',
            prompt: [{ type: 'text', text: prompt }],
            parent,
            signal: AbortSignal.timeout(60 * 1000),
            // 与派单那一跳同一支：**续接型**（报告回直接父级、可跨重启冷恢复）。
            delivery: 'parent',
          })
          trackSubagentDeadline(ctx, project, {
            started,
            childId: typeof started?.childId === 'string' && started.childId !== '' ? started.childId : null,
            parent,
            label: '读读者情况问卷',
          })
        } catch (error) {
          return reject(500, `重派读卷子代理失败：${String(error instanceof Error ? error.message : error)}`)
        }
        resumeTier = 'rehydrated'
      }
      // ⑥ **哪一档走过要留账**：`meta.questionnaireAgentResume`（界面与账本两处都读它）。
      updateMeta(project, (state) => { state.questionnaireAgentResume = resumeTier })
      // 账本那一处：沿用既有事件型（⛔ 不新增事件类型、⛔ 不改三处登记面）。
      appendEvent(project, 'textbook/hint', {
        text: resumeTier === 'resumed'
          ? '问卷读卷那一路：冷恢复原来那个写卷 AI（它带着自己当初为什么这么问）。'
          : `问卷读卷那一路：唤不醒原来那个（${coldError ?? '原因读不出'}）⇒ 新起一路上下文干净的读卷子代理，三件注入已补齐。`,
        questionnaireResume: resumeTier,
      })
      return accept({
        project,
        tier: resumeTier,
        childId: resumeTier === 'resumed' ? childId : null,
        verdictPath: READER_QUESTIONNAIRE_VERDICT_REL,
        injections: { authorPrompt: true, intent: true, returned: true },
        coldError,
      })
    }
  }
})
