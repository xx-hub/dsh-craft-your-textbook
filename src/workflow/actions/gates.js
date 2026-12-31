/**
 * 动作族模块（架构评审候选 3，2026-09-01 拆分）：actGates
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
// 章节正文路径／审计记录路径：正文那份在 `domain-rules.js`，
// 审计记录那份同处（复核把 `工作区/audit-NN.md` 的拼法也收进单点）；
// `gateHuman` 是闸门名的唯一读法（那一族）。
import { basename } from 'node:path'
import { escapeRegExpLiteral } from '../../regex-text.js'
import { chapterRel, auditRel, readingName, knowledgeShardName, WORK_DIR_NAME, DETAIL_DIR_REL, PROPOSAL_DIR_REL, outlineRel, gateHuman, checkBlocksDelivery, checkIsResidualAccepted, READER_QUESTIONNAIRE_TEXT_FILE_NAME, GOAL_CONFIRM_REWRITE_LABEL, EXPLORE_CONFIRM_REWRITE_LABEL, skipStepKindOf, declaredExemptSkipNote, SKIP_BY_AFK, SKIP_BY_USER } from '../../domain-rules.js'
// 站 2 确认动作的**载荷与落点唯一写点**（共享件）——`values` 那一格的形状闸
// （出口闭集；那一轮收窄成两条，退役的 `answerer`／`draft` 当场点名）都从它读（⛔ 本文件不另写枚举）。
// 收卷人的写点**已搬走**（回卷动作 `reader-questionnaire-submit` 写 `meta.answerer`），
// 本文件不再从 `values.answerer` 落 meta。
import { exploreConfirmValuesProblems } from '../../explore-confirm-contract.js'
// 2026-10 确认点重构那一轮（票面落点 (a)）：结论件的**唯一写点**。
// ⛔ 本文件只调它一次（与下面那一笔账同一处），不在这里拼第二个形状。
import { recordStationDecision, STATION_OF_GATE, STATION_EXPLORE, STATION_EXPLORE_BODY_REL, STATION_GOALS, STATION_GOALS_TITLE } from '../decision-record.js'
// 站 7 交工那一刻写进 `决策/07.json` 的 `values`（组合）要在拍板／驳回
// 那一份里**原样带过去**——读口只此一处（`readDecisionValues`），⛔ 本文件不自己拼路径、不自己解析。
import { readDecisionValues } from '../decisions.js'
// 站 3 的正文（`工作区/目标-vM.md`）与「那 3–5 条」的形状上限。
// ⚠️ 文件名的拼法、版本号怎么数、渲染成什么样**只有 `goal-doc.js` 一处**——本文件不手拼。
import { goalDocRel, GOAL_COUNT_MAX, readGoalDocOnDisk, writeGoalDoc } from '../goal-doc.js'
// 三关的「这本书开着上传后自动跑完没有」只走这一个读面（⛔ 不手写
// `meta.afk?.on === true`——缺这一格＝关、坏格子当没有，两条口径都住 `afk.js`）。
// `decisionRightsOf()` 是同一处的「这一跳现在谁能按」：
// 交付那一刻的最后认可用它判，⛔ 不在这里另算一遍 AFK。
import { AFK_PRESET_REASON, afkOn, afkPresetOf, afkPresetProblems, decisionRightsOf, readFormAssetTexts } from '../afk.js'
// 体式唯一权威那一轮：手动单选的体式在**拍板写点**当场验收（形状／存在性／`meta.route × 整本`），
// 判法只此一份（纯叶子 `form-asset.js` 的 `formSelectionProblems`），⛔ 不在本文件另拼一份。
import { FORM_ROUTE_VALUES, formSelectionProblems } from '../../form-asset.js'
// 路线默认出口只有一处（ADR-0066）：缺 `meta.route` 时落到 `DEFAULT_ROUTE`（人读）。
import { routeOf as bookRouteOf } from '../route-default.js'
// 文海拾贝选材轴（ADR-0070）：模式读侧、选材记录校验与第 3 关的一章硬规则。
import { selectionOf, excerptThirdGateProblems } from '../selection-axis.js'
import { readSelectionScope } from '../knowledge-map-exclusions.js'
import { EXCERPT_PICK_KIND } from '../dispatch-assembly.js'
// 丢弃旧选材件走既有归档原语（切回整本／让 AI 重挑）。
import { discardSelectionRecord } from '../engine.js'
// 「预选的体裁现在还能不能落地」要一个**普通对象**判定（与 `afk.js` 同一口径）——
// 拿现成叶子，⛔ 不在本文件手写第三份 `typeof x === 'object'`。
import { isPlainObject } from '../../plain-object.js'
import {
  assertSessionOwned,
  // 源探查「盘上产物齐没齐」的唯一一份判据（置态/放行/交工三处共用）。
  exploreArtifactProblems,
  // 同票：章节骨架那一段的就绪判据（比探查那份窄，窄处写在它自己的注释里）。
  outlineArtifactProblems,
  // 同票：交付不可撤回 ⇒ 放行那一刻当场重算一次硬检查（不拿账上那份快照当现状）。
  runQualityChecks,
  noteStyleSpecChange,
  // 同票：`countRunningSubagents` 搬进了 engine（暂停与「重做/归档前」两处共用同一份实现）。
  countRunningSubagents,
  readMeta,
  updateMeta,
  appendEvent,
  writeSnapshot,
  restoreSnapshot,
  foldGate,
  workDir,
  outlinePath,
  contract,
  chapterGateMiss,
  resolveGateDecision,
  handoffAndDrive,
  advance,
  kick,
  // AFK 在站 7 是**在状态机里**调这一跳的（代拍 outline-confirm）——
  // 那一趟的循环正跑着，再 `kick` 一趟就是第二条状态机（`kick` 不幂等，见 engine 的 `runners`）。
  isRunning,
  wakeMainAI,
  // 归档（「驳回→重做」那条链的判据）与它的保留策略上移到 engine，
  // 六条路径共用同一份实现——本文件不再内联任何归档循环，也不再持有 `ARCHIVE_KEEP`。
  archiveWorkArtifacts,
  ARCHIVE_KEEP,
  // 驳回章节安排那两条 hint 的**唯一出口**（两取值：真书／演示书，
  // 见它自己的注释）——⛔ 本文件不再持第二份措辞。
  outlineRedoHint,
// 2026-10 演示通道那一轮（清仓）：探查驳回那两条 hint ＋ 终检「不满意」那两条（错误条与 hint）
// ——同一族的两个取值（真书／演示书），出口收在 engine，⛔ 本文件不拼第二份措辞。
exploreRedoHint,
finalRejectNeedsNote,
finalRejectedHint,
// 站 4／5 起点判定的读点与那笔账的人话都收在 engine／labels 簇——
// 本文件只调，⛔ 不在这里拼第二份「无匹配起点」。
readStarterPackCatalog,
starterPackHintText,
} from '../engine.js'
// 检查期开期（01）／到界残余收下与读数（03）：人提意见重新进入最后检查、或回退把书带回 final 段都经开期；
// 到界收下只走读数出口与残余落账，不在这里另算一份未清。
import { CHECKING_STOP_TITLE, acceptCheckingResidual, checkingReadings, checkingStopTextOf, openCheckingPeriod } from '../checking-readings.js'
// 站 4／5 的判定是纯函数（读盘在 engine 那一处）——⛔ 本文件不读
// grid.json、也不猜最近的包。
import { starterPackGrantOf, starterPackRematchOf } from '../starter-packs.js'
// payload 字段词汇层（层一）。本文件三个 case（拍板 / 两条重做）
// 读的是**同一个** `note` 字段、同一个 500 字上限 ⇒ 共用 `GATE_NOTE_MAX` 一个常量。
import { textField, GATE_NOTE_MAX } from './payload-fields.js'
// 驳回意见的拆条契约（形状与判据只住那一份，⛔ 本文件不另写一份）。
import { finalRedoItemsProblem, normalizeFinalRedoItems, clipQuote } from '../final-redo.js'
// 站 5 拍板卡上「换卡重拼」的唯一动作。选卡合法性、版次、人话名都住
// 那一份模块（⛔ 本文件不另写一份「哪几张卡存在」）。
import { normalizeStyleSampleSelection, styleSampleCardsOf, styleSampleLatestVersion, styleSampleSelectionProblems } from '../style-sample.js'
// 交付前四条硬条件（留言／进度账本／五份分查报告／style-spec 指纹）
// 与 `stage-submit(final)` **共用同一份只读判据**——⛔ 两跳各写一套。
import { actChapters, finalDeliveryProblems } from './chapters.js'
import { familyOf, reject, accept } from '../action-runner.js'
import { readdirSync } from 'node:fs'
import { join } from 'node:path'


/**
 * 拍板动作的两条校验报错（错误条 / 回给主 AI 的话都算界面词，判定线①③；界面不叫「关卡」）。
 * 导出以便用词不变量断言直调**真实报错文本**，不在测试里复制文案。
 */

/** 提案对不上号（gate/version 不匹配，或压根没有待拍板的提案）。 */
export function gateMismatchError(current) {
  return `拍板状态不匹配（当前: ${current === null ? '无' : `${current.gate} v${current.version} ${current.status}`}）`
}

/** 该次拍板已经拍过了（不能重复拍板）。 */
export function gateAlreadyDecidedError(current) {
  return `第 ${current.gate} 次拍板已${current.status === 'approved' ? '通过' : '驳回'}，不能重复拍板`
}

/**
 * `gate-decide` 第 2 关卡上那个**显式体式单选**交上来的值（体式唯一权威那一轮）。
 *
 * 三档，缺一不可（「不选」与「没表态」必须分得开，否则一次老客户端的请求会把提案里的体式删掉）：
 * · `undefined` ＝ 请求里**没有** `form` 键 ⇒ 这一次没表态，决策件原样用提案带来的值；
 * · `null`（或空串）＝ 用户明确选了「不选体式」⇒ 决策件里**不长** `form` 键；
 * · 字符串 ＝ 选中的 slug（交给 `formSelectionProblems` 当场验）；
 * · `{invalid: true}` ＝ 形状写坏（非字符串），调用方 400 点名。
 *
 * @param {object|null|undefined} body `gate-decide` 请求体
 * @returns {undefined|null|string|{invalid: true}}
 */
function formChoiceOfGateBody(body) {
  if (!isPlainObject(body) || !Object.hasOwn(body, 'form')) return undefined
  const raw = body.form
  if (raw === null) return null
  if (typeof raw !== 'string') return { invalid: true }
  const slug = raw.trim()
  if (slug === '') return null
  if (slug !== raw) return { invalid: true }
  return slug
}

/**
 * `gate-decide` 第 1 关交上来的 `route`（`human`／`blueprint` 闭集）。
 *
 * 三档，与 `formChoiceOfGateBody` 同形（没有“不选路线”那一档）：
 * · `undefined` ＝ 请求里**没有** `route` 键 ⇒ 没表态，不写、也不提重出请求；
 * · 字符串 ＝ 合法的 `human`／`blueprint`；
 * · `{invalid: true}` ＝ 形状或取值不合法（调用方 400 点名两个合法值）。
 *
 * @param {object|null|undefined} body `gate-decide` 请求体
 * @returns {undefined|string|{invalid: true}}
 */
function routeChoiceOfGateBody(body) {
  if (!isPlainObject(body) || !Object.hasOwn(body, 'route')) return undefined
  const raw = body.route
  if (typeof raw !== 'string' || raw.trim() === '' || raw.trim() !== raw) return { invalid: true }
  const route = raw.trim()
  return FORM_ROUTE_VALUES.includes(route) ? route : { invalid: true }
}

/**
 * 第 1 关**此刻的路线**（用来判“同值不需要重出”）：提案的结构化推荐优先，其次 `meta.route`
 * （缺格／不认识的值由 `routeOf()` 落 `DEFAULT_ROUTE`）。
 *
 * @param {{values?: unknown}|null|undefined} current `foldGate()` 的当前提案
 * @param {object|null|undefined} meta 书状态
 * @returns {'human'|'blueprint'}
 */
function currentRouteOfGateOne(current, meta) {
  const proposed = isPlainObject(current?.values) && FORM_ROUTE_VALUES.includes(current.values.route)
    ? current.values.route
    : null
  return proposed ?? bookRouteOf(meta)
}


/**
 * 探查重做要归档的两件产物（归档与清点都只认这一份清单，不在别处再抄一遍文件名）。
 * `knowledge-map.json` 可能压根没生成（那一版探查没写知识地图），循环里按存在性跳过。
 *
 * ⚠️ 此后它只管**两份固定名**的件；精读派发按材料落下的 `reading-NN.md` /
 * `knowledge-map-NN.json` 由 {@link exploreRedoArtifactNames} 现场枚举（份数随材料数变，
 * 写死清单装不下）——重做那一圈两份都不搬的话，新旧分片会混在同一本书的 `工作区/` 里。
 *
 * ⚠️ 此后多一份：**AI 写的题面**（`工作区/问卷题面.json`，
 * 文件名取自 `domain-rules` 的唯一出处）。它确实由**这一站**产出（`stage-submit` 的 `stage=explore`）
 * ⇒ 不归档的话，重做之后渲染侧会把上一轮那份题面当成这一轮的问法印上去，
 * 而新那一轮既没交也没过闸——那正是「新旧混账」，同上面那两族的理由。
 * （它在盘上与否不影响本清单：`archiveWorkArtifacts` 按存在性跳过。）
 */
const EXPLORE_REDO_ARTIFACTS = Object.freeze(['explore.md', 'knowledge-map.json', READER_QUESTIONNAIRE_TEXT_FILE_NAME])

/**
 * 当时 · ADR-0030 决策 2：精读派发落下的两族**按材料分号**的产物（`NN` = 材料序号，两位）。
 * 这一条正则同时认两种形状：`工作区/` 原位的裸件、`_旧版产物/` 里带 base36 时间戳的归档件。
 *
 * ⚠️ **形状从 `domain-rules` 的两个出口派生**（`readingName` / `knowledgeShardName`），不另写一份
 * （code-review S2）：这里原先手抄 `reading-\d{2}\.md|knowledge-map-\d{2}\.json`，于是
 * 「改名」变成**静默失配**——生产者（brief 的 `parallelReads`）已经按新名写了，认领这一族
 * 归档的正则却还认旧名，重做时 `工作区/` 原位那几片搬不走、`_旧版产物/` 里那几片清不掉，
 * 而新旧的混账一直长胖。派生的做法把这一族钉回它的单一出处：
 * **改 `domain-rules` 那两个函数就同时改了这里**。
 *
 * 派生方式：基名逐字转义后，把那个**两位序号**换成 `\d{2}`——序号位可匹配，其余一个字都不动。
 * （`escapeRegExpLiteral` 不转义数字，所以转义后的字符串里 `01` 仍以原样出现；它不是本文件私有的
 * 一份——零依赖叶子 `src/regex-text.js` 是它唯一写处，2026-11 坏味道循环那一轮。）
 */
const shardNameShape = (name) => escapeRegExpLiteral(name).replace(/\d{2}/g, String.raw`\d{2}`)
const EXPLORE_SHARD_ARTIFACT_RE = new RegExp(
  `^(?:${shardNameShape(readingName('01'))}|${shardNameShape(knowledgeShardName('01'))})(?:\\.[0-9a-z]+)?$`,
)

/**
 * 本次探查重做要归档的产物全集 = 两份固定件 ∪ 盘上现存的精读分片件／细目件。
 *
 * ⚠️ **那一轮：精读细目换家了**（工作区根 → `工作区/细目/`），所以这一族现在**跨两个目录**，
 * 只扫 `工作区/` 会让细目留在原位、和新一轮混在同一本书里——而 `stage-submit(explore)`
 * 的细目存在性断言会把上一轮的旧细目当这一轮的交账（正是探查笔记 §6.9 说的那个静默失配）。
 * 于是这里扫**两个源目录**，并把每一件的**书夹相对路径**一起交出去（`rel`）：
 * 动作层若靠 `workFile(project, name)` 反推，它只会拼工作区根、对细目恒 miss。
 *
 * 三处各答一个问题：
 * - `work`：这一轮留下什么（要搬走的正是这些）；
 * - `detail`：细目那一族（在子目录里）；
 * - `archive`：清理策略认得哪些产物名（某一轮材料比现在多时，早先搬走的那几片照样归
 *   `ARCHIVE_KEEP` 管，否则 `_旧版产物/` 会随着材料数单调长胖——那正是这族当初「只进不出」的病）。
 *
 * 归档件那边的名字要**还原成基名**（`精读-01.md.m3fk2` → `精读-01.md`）：归档件的真名
 * 是「基名 + 时间戳」，直接把整个 entry 当产物名会让 {@link trimExploreArchive} 的
 * `<名>.<时间戳>` 匹配对不上（等于没纳入清理）。
 *
 * @param {string} work 该书的 `工作区/` 目录
 * @param {string} archive `工作区/_旧版产物/` 目录（可与 `work` 同一个，默认如此）
 * @returns {Array<{name: string, rel: string}>} 文件名（不含目录）＋ 它的书夹相对路径
 */
export function exploreRedoArtifactEntries(work, archive = work) {
  const detail = join(work, ...DETAIL_DIR_REL.split('/').slice(1))
  // 键＝产物基名（清理策略按它归堆），值＝那一件在书夹里的相对路径（动作层按它搬）。
  const out = new Map(EXPLORE_REDO_ARTIFACTS.map((name) => [name, `${WORK_DIR_NAME}/${name}`]))
  for (const [dir, relDir, inArchive] of [
    [work, `${WORK_DIR_NAME}`, false],
    [detail, DETAIL_DIR_REL, false],
    [archive, `${WORK_DIR_NAME}/_旧版产物`, true],
  ]) {
    let entries = []
    try { entries = readdirSync(dir) } catch { continue }
    for (const entry of entries) {
      if (!EXPLORE_SHARD_ARTIFACT_RE.test(entry)) continue
      const name = inArchive ? entry.slice(0, entry.lastIndexOf('.')) : entry
      if (!out.has(name)) out.set(name, `${relDir}/${name}`)
    }
  }
  return [...out].map(([name, rel]) => ({ name, rel }))
}

/**
 * 本次探查重做要归档的**文件名**全集——{@link exploreRedoArtifactEntries} 的一份投影
 * （`trimExploreArchive` 与判据要的只是名字；动作层要的是来处，那份用 entries）。
 *
 * ⚠️ 签名保持 `(work, archive = work)`：它是判据直调的那一个出口，别为了加第三个参数改形状。
 *
 * @param {string} work 该书的 `工作区/` 目录
 * @param {string} archive `工作区/_旧版产物/` 目录（可与 `work` 同一个，默认如此）
 * @returns {string[]} 文件名（不含目录）
 */
export function exploreRedoArtifactNames(work, archive = work) {
  return exploreRedoArtifactEntries(work, archive).map((entry) => entry.name)
}

/**
 * **站 3 那一个停点的拍板**。
 *
 * 它与站 2 那一支**不是**同一件事，所以是另一个函数（同一个 `awaiting-explore` 状态值下的
 * **第二个**停点，由 `meta.exploreConfirmed` 折出；见 `case 'goal-confirm'` 那条注释）：
 *
 * - **粒度＝整批一次过**（spec §3.2 站 3）：`approved:true` ⇒ 把（可能被人逐条改／删／加过的）
 *   那一批**整份**认下来；`approved:false` ⇒ **整份驳回重拟**，⛔ 不逐条勾。
 *   ⇒ 载荷里的 `goals` 是**用户拍板的那一份**（界面逐条编辑的结果），机器用它**原地重写**
 *   `工作区/目标-vM.md`——下游（站 4）读的就是这一份，所以「拍过板的那几条」必须落盘，
 *   否则 AI 的原稿会冒充人认下来的那一份。
 * - **落点**：`工作区/决策/03.json`（走当时那个统一写点函数，
 *   `proposal: {file: 工作区/目标-vM.md, version: M}`）。⚠️ 站 3 **不写 `values`**——
 *   spec 明写站 6 是唯一带结构化值的一站；这几条目标的正文就是那份文件本身。
 * - **驳回也留**（纪律②）：`approved:false` 照写一份同形的，它的读者是「重写这几条」
 *   那一次交办件。
 * - ⛔ **不连带作废目标**：这一支**不归档**那一份文件（重写那一趟写的是**下一版**，
 *   上一版留在原地——与 `关卡N-vM.md` 的多版共处同形）。
 *
 * ⚠️ 机器验的只有「那一份在 ＋ 它有几条」；「这几条到底算不算可检验」机器一个字都不读
 * （spec §3.2 站 3 的强度：硬闸 1 条 ＋ 只有承诺 1 条）。
 */
async function confirmStationGoals(ctx, project, body, humanEvent) {
  const approved = body.approved === true
  const onDisk = readGoalDocOnDisk(project)
  if (onDisk.version === 0) {
    // 硬闸：站 3 那一趟的产物不在 ⇒ 没有可拍板的东西。它不在只有一种可能——那一趟没跑或被人删了。
    return reject(409, `还没有可拍的「学完能做到什么」：${goalDocRel(1)} 一族的目标件不在盘上。先让 AI 跑完那一趟再来。`)
  }
  const proposal = { file: goalDocRel(onDisk.version), version: onDisk.version }
  if (approved) {
    // 人在卡上逐条改／删／加之后交回来的那一份；没带就认盘上那一份（「不改」也是一次正当拍板）。
    const edited = Array.isArray(body.goals) ? body.goals : null
    const rawGoals = edited ?? onDisk.goals
    const nonStringGoal = rawGoals.findIndex((goal) => typeof goal !== 'string')
    if (nonStringGoal !== -1) {
      return reject(400, `这几条目标的第 ${nonStringGoal + 1} 条不是文本：目标卡交回来的必须是字符串数组（一条一句话）。`)
    }
    const goals = rawGoals.map((goal) => goal.trim()).filter((goal) => goal !== '')
    if (goals.length === 0) {
      return reject(409, `这几条目标一条都不剩了——要么留下至少一条，要么点「${GOAL_CONFIRM_REWRITE_LABEL}」。`)
    }
    if (goals.length > GOAL_COUNT_MAX) {
      return reject(409, `这几条目标有 ${goals.length} 条，超了上限 ${GOAL_COUNT_MAX} 条——请先收敛到一条一句。`)
    }
    if (edited !== null) writeGoalDoc(project, onDisk.version, goals)
    // 界面那张卡要知道「该读哪一版」——版本号随盘上那一份一起记在账本上（**指针**，不是第二份真相）。
    updateMeta(project, (meta) => { meta.goalDocVersion = onDisk.version })
    const event = appendEvent(project, 'textbook/hint', { text: '🎯 「学完能做到什么」已确认，开始做教学设计。' })
    recordStationDecision(project, STATION_GOALS, {
      approved: true,
      decidedAt: new Date(event.time ?? Date.now()).toISOString(),
      // 调用方声称 human 只是**声称**——`humanEvent` 在账本里
      // 查得到才落 human，否则写点强制降级 machine＋autoSkipped（⛔ 不再靠「只有人点得动」的口头假设）。
      decidedBy: 'human',
      humanEvent,
      // ⚠️ 正名：`stationTitle(3)` 只回「第 3 站」（`GATE_OF_STATION` 只有 4／5／6），
      // 而 spec §3.2 站 3 那一节的主题是这一句——落点名归文案面那一票，本票只把 `title` 给值。
      title: STATION_GOALS_TITLE,
      proposal,
    })
    // 站 3 拍完 ⇒ 才真正离开源探查那一段（站 2 拍板时**不**推进：那时站 3 那一趟还没跑）。
    advance(project, 2, 3)
    void kick(ctx, project)
    return accept({ project, approved: true, version: onDisk.version, goals: goals.length })
  }
  const reasons = Array.isArray(body.reasons)
    ? body.reasons.filter((item) => typeof item === 'string' && item.trim() !== '').slice(0, 5)
    : []
  const note = textField(body.note, GATE_NOTE_MAX)
  const feedback = [...reasons, note].filter((text) => text !== '')
  const redoEvent = appendEvent(project, 'textbook/hint', {
    text: feedback.length > 0
      ? `🔁 这几条目标不合格，AI 会照你的意见重写（${feedback.join('；')}）。`
      : '🔁 这几条目标不合格，AI 会重写一份。',
  })
  updateMeta(project, (meta) => { meta.goalRedoNote = feedback.length > 0 ? feedback.join('；') : null })
  // 驳回也留（纪律②）：它的读者是下面那次交办（重写那一趟要看用户上一句说了什么）。
  // ⚠️ 写在交办**之前**：交办那一刻会快照，而结论件是「这一站拍过什么」的件，不是那一次的输入。
  recordStationDecision(project, STATION_GOALS, {
    approved: false,
    decidedAt: new Date(redoEvent.time ?? Date.now()).toISOString(),
    decidedBy: 'human',
    humanEvent,
    reasons,
    userNote: note,
    title: STATION_GOALS_TITLE,
    proposal,
  })
  // 「让 AI 重写这几条」与探查驳回同一条口径（走 `handoffAndDrive`：演示书没有主 AI 可唤醒，
  // 由它补一次 kick）。⚠️ 这里**只归档不搬件**——目标那一份留着，重写写的是下一版。
  handoffAndDrive(ctx, project, 'goal', null, '重写「学完能做到什么」这几条之前')
  return accept({ project, approved: false })
}

/**
 * 站 4／5 的起点结论。
 *
 * **只有通过才调**（驳回＝一个字都不写）。两种产出：
 * - 返回 `{starterPack: {id, cell, at}}` ⇒ 通过；
 * - 返回 `{starterPack: {id: null, cell: null, reason}}` ⇒ 未识别的一等路径。
 *
 * ⚠️ 站 4 只认同一版提案 `values.starterPack` 的结构化值（`starterPackGrantOf()` 自校验盘上那份
 * 包，⛔ 不读提案正文、⛔ 不信任 AI 写的包名）。
 * ⚠️ 站 5 只在**体式真的换了**时重匹配（`values.form` 与原格的体式不同）；没换就返回 `null`
 * ⇒ 一个字都不动。原格是未识别（`cell: null`）时不重匹配：没有 goal 可对齐，硬猜就是
 * 「硬套最近的包」。
 *
 * @returns {{value: object}|null} `null` ＝ 这一关不写起点格
 */
function starterPackOutcomeFor({ project, gateId, current, routeChoice, at }) {
  const meta = readMeta(project)
  // ⚠️ 演示书**不落起点格、也不落这笔账**：演示通道的事件类型序列是录制基线
  // （`cassettes/demo-full.json`），而演示提案本来就不带 `values.starterPack`——多出来的
  // 只会是一条「无匹配起点」的账，把整份 cassette 冲掉。演示流程要展示起点时由专门的
  // 演示夹具另开一票（本票不改演示通道）。
  if (meta?.demo === true) return null
  const catalog = readStarterPackCatalog()
  const route = typeof routeChoice === 'string' ? routeChoice : (typeof meta?.route === 'string' ? meta.route : null)

  const finish = (starterPack, reason) => ({
    value: starterPack === null
      ? { id: null, cell: null, reason: reason ?? 'no-pack' }
      : { id: starterPack.id, cell: starterPack.cell, at },
  })

  if (gateId === '2') {
    const savedCell = typeof meta?.starterPack?.cell === 'string' ? meta.starterPack.cell : ''
    const formValue = typeof current?.values?.form === 'string' ? current.values.form.trim() : ''
    const savedForm = savedCell.split('/')[0] ?? ''
    if (savedCell === '' || formValue === '' || formValue === savedForm) return null
    if (catalog === null) return null // 读不出目录：不知道新格有没有包，⛔ 不凭猜测改写
    const decision = starterPackRematchOf({
      cell: savedCell, form: formValue, route, grid: catalog.grid, packs: catalog.packs,
    })
    return finish(decision.starterPack, decision.reason)
  }

  // 第 1 关：无论匹配不匹配都要落一个结论（「通过」≠「一定用上了包」）。
  const formValue = typeof current?.values?.form === 'string' ? current.values.form.trim() : ''
  if (catalog === null) return finish(null, 'no-pack')
  const decision = starterPackGrantOf({
    declared: current?.values?.starterPack,
    grid: catalog.grid,
    packs: catalog.packs,
    route,
    form: formValue,
  })
  return finish(decision.starterPack, decision.reason)
}

/** 动作族 · 关卡拍板：'gate-decide' / 'explore-confirm'（含站 3 那一个停点）/ 'outline-confirm' / 'chapters-review-confirm' / 'final-approve' / 'final-redo-items' / 'rollback'。 */
export const actGates = familyOf('gates', async ({ ctx: ctx, action: action, sessionId: sessionId, project: project, body: body, humanEvent: humanEvent, machine: machine }) => {
  switch (action) {
    case 'gate-decide': {
      const { gate, version, approved, mode, reasons, note } = body
      const gateId = String(gate)
      if ((gateId === '' || gateId === 'undefined') || typeof version !== 'number' || typeof approved !== 'boolean') {
        return reject(400, 'gate-decide 需要 gate/version/approved')
      }
      assertSessionOwned(project, sessionId)
      // ── AFK 那一轮：AFK 开着时**主笔 AI 不许自己拍三关** ─────────────────────────────
      // 病（2026-11-30 18:48–18:54 真跑）：AI 自己在 AI 通道上调本动作，把三关签成
      // `approved:true`（note 是它自己写的「代为拍板通过」），`decision-record` 只能把它降级成
      // machine＋`no-human-event`——账上却长得像人拍过了。`ADR-0049` 决策 11 明令：代拍由**机器**
      // 在拍板动作里落结论件，主笔 AI 不需要、也不许自己去点那颗键。
      //
      // 两件事在入口上本来就分得开：AFK 接管路径（`afk-takeover.js` 的 `takeGate`）**不进这里**，
      // 它直接 `recordStationDecision`＋`markUnverified`；所以「没有人类动作事件」（`humanEvent == null`，
      // AI 通道不落证据）就是「主笔 AI 自己在按」。
      //
      // 预选面那一轮 开了一个**唯一的例外**：站 5 的**预选落实**（`body.afkPreset === true`）。
      // 它仍由接管路径发起（机器照用户上传前选好的体裁落件），但走本动作是为了：
      //   ① `gate-decision` 账那一笔只有这一处写点（`foldGate`／`gateApproved` 只认它）；
      //   ② 起点包重匹配（`starterPackOutcomeFor`）与「补验」清理同在这条路上。
      // ⚠️ 例外只对「AFK 开着 ＋ 第 2 关 ＋ 通过」成立；其余形状照旧 400／409，⛔ 不给 AI 开一条
      //    「自己拍板」的后门（它不会带这个旗标，也不该带）。
      //
      // ⚠️ 这里**只拒收**，⛔ 不改写成 `approved:false`＋`afk-no-judge`：那会消费掉这一次等待，
      //    并与接管路径重复（同一站落两次结论件）。「记成未验」只归接管路径。
      // ⚠️ `meta.demo !== true` 不可省：演示书不接管（`afk-takeover.js` 文件头已声明），
      //    演示通道还要靠 AI 拍板。人点的板（`humanEvent` 非空）照旧放行——`ADR-0049` 决策 10
      //    只要求「人写了意见才暂停」。
      const afkMeta = readMeta(project)
      const presetLanding = body.afkPreset === true
      if (presetLanding) {
        if (!afkOn(afkMeta) || afkMeta.demo === true) {
          return reject(409, '这本书不是「上传后自行运行到交付」的书：没有可落实的预选')
        }
        if (gateId !== '2' || approved !== true) {
          return reject(400, '预选落实只发生在第 2 关的「通过」上')
        }
      }
      if (afkOn(afkMeta) && afkMeta.demo !== true && humanEvent == null && !presetLanding) {
        return reject(409, '这本书开着「上传后自动跑完」，三关由机器代拍，别自己按：按你的设定这一站不需要人判。')
      }
      const current = foldGate(project)
      if (current === null || current.gate !== gateId || current.version !== version) {
        return reject(409, gateMismatchError(current))
      }
      if (current.status !== 'awaiting') {
        return reject(409, gateAlreadyDecidedError(current))
      }
      // ── 预选面那一轮 · 站 5 的**预选落实**：体裁那一格照站 1 选的那一份落 ──────────────
      // `presetForm` 从 `meta.afk.preset.values.form` 取（预选那一刻已经校验过一次）；这里**再验一次**
      // 是「落地那一刻盘上还成立吗」——文件被删／改坏／支持矩阵变了 ⇒ 响亮拒绝，由接管路径停 AFK
      // （spec 决定 3 第 4 条：做不到就停，⛔ 不静默改值）。判法仍是 `formSelectionProblems` 那一份。
      let presetRef = null
      let presetForm = null
      if (presetLanding) {
        presetRef = afkPresetOf(afkMeta)
        if (presetRef === null) {
          return reject(409, '这本书没有可落实的预选：勾上之后先在站 1 把体裁选清')
        }
        presetForm = typeof presetRef.values.form === 'string' ? presetRef.values.form : null
        if (presetForm !== null) {
          const formProblems = afkPresetProblems(presetRef.values, { texts: readFormAssetTexts() })
          if (formProblems.length > 0) {
            return reject(409, `预选的体裁现在落不了地：${formProblems.join('；')}`)
          }
        }
      }
      // 预选那一份的值：提案带来的结构化值（若有）＋ 预选的体裁（覆盖同一格）。
      const presetValues = presetForm === null
        ? (isPlainObject(current.values) ? { ...current.values } : undefined)
        : { ...(isPlainObject(current.values) ? current.values : {}), form: presetForm }
      // ── 体式唯一权威那一轮：预选落实**不再静默覆盖提案里另一个体式** ──────────────────
      // 病（2026-12-11 真跑）：用户预选小说体，提案里另荐讲义体，落地那一刻被上面那一行
      // 无声盖成小说体——账上看起来像 AI 也同意。spec 不变量 1：投影与值不一致，拒收投影。
      // ⇒ 提案写了**另一个**体式 ⇒ 409、不落件，由接管路径停 AFK（「做不到就停」那条既有出口）。
      // ⚠️ 提案**没写** form（AI 没推荐）不算「另一个值」：预选照旧落地（老行为一个字不改，
      //    `test-afk-preset.mjs` 的站 5 落实夹具正是这一档）。
      const proposalForm = isPlainObject(current.values) && typeof current.values.form === 'string' && current.values.form !== ''
        ? current.values.form
        : null
      if (presetForm !== null && proposalForm !== null && proposalForm !== presetForm) {
        return reject(409, `提案里的体式「${proposalForm}」与站 1 预选的「${presetForm}」不一致——`
          + '体式是拍板即锁的值，要改先停跑重拍（停掉自动跑、回站 1 重选）；这一次不落件。')
      }
      // ── 体式唯一权威那一轮：手动模式第 2 关的**显式体式单选** ────────────────────────
      // 卡随「通过」交 `body.form`（字段名逐字 `form`）：
      // · 字符串 ⇒ 选它（`formSelectionProblems` 判形状＋存在性＋`meta.route × 整本` 支持矩阵）；
      // · `null`／空串 ⇒ 用户明确「不选体式」⇒ 决策件里**不长** `form` 键（⛔ 不填空串占位）；
      // · 键缺席 ⇒ 这一次没表态（老客户端／预选落地那一趟）⇒ 一个字不动（提案值原样进决策件）。
      // ⚠️ 只认第 2 关的「通过」：驳回不锁任何值（与 `routeChoice` 的三条边界同一条纪律）。
      const formChoice = gateId === '2' && approved === true ? formChoiceOfGateBody(body) : undefined
      if (formChoice !== undefined && formChoice !== null && typeof formChoice === 'object') {
        return reject(400, `form 得是体式 slug 字符串（不选体式就传 null）——收到 ${JSON.stringify(body.form)}`)
      }
      if (typeof formChoice === 'string') {
        const choiceProblems = formSelectionProblems({ form: formChoice }, {
          route: afkMeta?.route ?? null,
          selection: selectionOf(afkMeta),
          texts: readFormAssetTexts(),
        })
        if (choiceProblems.length > 0) {
          return reject(400, `体式选择不成立（${choiceProblems.length} 处）：${choiceProblems.join('；')}`)
        }
      }
      // ── 2026-12-28 第 2 关改选体裁＝按新体裁重出方案（ADR-0078 决策 3）────────────────
      // 仅当第 2 关**驳回**且请求体**有** `form` 键：这一次不是锁值，而是「按这个体裁重出方案」。
      // 解析、形状与支持矩阵复用通过路径那一套（`formChoiceOfGateBody` ＋ `formSelectionProblems`）；
      // 与当前提案的 `values.form`（缺 ⇒ null）相同则 400（没有必要重出）。请求只记进这一笔
      // `textbook/gate-decision` 事件的 `data.formRequest`，⛔ 不落 meta、⛔ 不改结论件键形。
      const formRequestChoice = gateId === '2' && approved === false ? formChoiceOfGateBody(body) : undefined
      if (formRequestChoice !== undefined && formRequestChoice !== null && typeof formRequestChoice === 'object') {
        return reject(400, `form 得是体裁 slug 字符串（不选体裁就传 null）——收到 ${JSON.stringify(body.form)}`)
      }
      if (typeof formRequestChoice === 'string') {
        const requestProblems = formSelectionProblems({ form: formRequestChoice }, {
          route: afkMeta?.route ?? null,
          selection: selectionOf(afkMeta),
          texts: readFormAssetTexts(),
        })
        if (requestProblems.length > 0) {
          return reject(400, `重出请求选的体裁不成立（${requestProblems.length} 处）：${requestProblems.join('；')}`)
        }
      }
      if (formRequestChoice !== undefined) {
        const currentForm = isPlainObject(current.values) && typeof current.values.form === 'string' && current.values.form !== ''
          ? current.values.form
          : null
        if (currentForm === formRequestChoice) {
          return reject(400,
            `所选体裁与当前方案一致（提案 ${currentForm === null ? '不选体裁' : currentForm}／请求 ${formRequestChoice === null ? '不选体裁' : formRequestChoice}），不需要重出`)
        }
      }
      // 拍板那一份 `values`：预选落地读合并后的那一份；手动单选只动 `form` 这一格；
      // 没表态就原样用提案带来的值（⛔ 不把 `undefined` 写成 `{}`）。
      const currentValuesCopy = isPlainObject(current.values) ? { ...current.values } : undefined
      let decisionValues
      if (presetLanding) {
        decisionValues = presetValues
      } else if (formChoice === undefined) {
        decisionValues = current.values
      } else if (formChoice === null) {
        const next = currentValuesCopy
        if (next !== undefined) delete next.form
        decisionValues = next === undefined || Object.keys(next).length === 0 ? undefined : next
      } else {
        decisionValues = { ...(currentValuesCopy ?? {}), form: formChoice }
      }
      // 文海拾贝：站 6（第 3 关）拍板写点也必须只造一章——values.chapters 必须 1、volumes 恰好一卷 1..1。
      if (gateId === '3' && approved === true && selectionOf(afkMeta) === 'excerpt') {
        const excerptProblems = excerptThirdGateProblems(decisionValues)
        if (excerptProblems.length > 0) {
          return reject(400, `选材是文海拾贝时只造一章（${excerptProblems.length} 处）：${excerptProblems.join('；')}`)
        }
      }
      // ── 2026-10 确认点重构那一轮：**站 4（第 1 关）在这里把「这本书主要怎么学」拍定** ──
      // 站 4 那张卡（`GatePanel` 的 `isStation4` 支）随「通过」交上 `human` / `blueprint` 两个
      // **生产取值**之一；拍板这一刻写进 `meta.route`，**拍板即锁定**——⛔ 没有单独的「改路线」动作。
      // ⚠️ 三条边界，缺一不可：① 只有**第 1 关**认这一格（第 2／3 关那两张卡不问它）；
      // ② 只有**通过**才写（驳回＝让 AI 重做，不锁任何值）；③ 值只认那两个（⛔ 不在这里收一个
      // 「生产永不产出的写法」——那正是这一格要收掉的活漂移）。通过带非法值 ⇒ **照旧忽略**
      // （不写、不拒绝）；驳回带 `route` 另走下面的重出请求（非法 400）。
      // ── 第 1 关路线同规则：改选路线＝按新路线重出（与第 2 关体裁同规则）────────────────────
      // 第 1 关**驳回**且请求体带 `route`：这一次不是锁值，而是「按这条路线重出第 1 关方案」。
      // 请求只记进这一笔 `textbook/gate-decision` 事件的 `data.routeRequest`（⛔ 不落 meta、
      // ⛔ 不改结论件键形）；与提案推荐（缺推荐时取 `meta.route`）相同则 400（不需要重出）。
      const routeChoiceRaw = gateId === '1' ? routeChoiceOfGateBody(body) : undefined
      // 非法 route 只拦「驳回＋route」这条新通道；`approved:true` 下的非法值仍按旧行为忽略。
      if (approved === false && routeChoiceRaw !== undefined && typeof routeChoiceRaw === 'object') {
        return reject(400, `route 得是 human 或 blueprint 之一——收到 ${JSON.stringify(body.route)}`)
      }
      const routeChoice = gateId === '1' && approved === true && typeof routeChoiceRaw === 'string'
        ? routeChoiceRaw
        : null
      const routeRequestChoice = gateId === '1' && approved === false && typeof routeChoiceRaw === 'string'
        ? routeChoiceRaw
        : undefined
      if (routeRequestChoice !== undefined) {
        const currentRoute = currentRouteOfGateOne(current, afkMeta)
        if (currentRoute === routeRequestChoice) {
          return reject(400,
            `所选路线与当前方案一致（当前 ${currentRoute}／请求 ${routeRequestChoice}），不需要重出`)
        }
      }
      const event = appendEvent(project, 'textbook/gate-decision', {
        gate: gateId,
        version,
        approved,
        mode: typeof mode === 'string' ? mode : null,
        reasons: Array.isArray(reasons) ? reasons.filter((item) => typeof item === 'string') : [],
        note: typeof note === 'string' ? note : '',
        ...(formRequestChoice === undefined ? {} : { formRequest: { form: formRequestChoice } }),
        ...(routeRequestChoice === undefined ? {} : { routeRequest: { route: routeRequestChoice } }),
      })
      // ── 2026-12 起始包那一轮：站 4（第 1 关）落起点、站 5（第 2 关）换体式后重匹配 ──────────
      // 三关里只有这两关碰起点：站 4 无论匹不匹配都要落一个结论（「通过」≠「一定用上了包」），
      // 站 5 只在体式真的换了时重写（见 `starterPackOutcomeFor()`）。**驳回零写入**：这一格在
      // `approved === true` 之外不计算、也不落任何账。
      // 预选落实那一趟把 `current.values` 换成「合并了预选体裁的那一份」——起点包重匹配读的正是
      // `current.values.form`（否则站 1 选的新体裁在起点包那一格看不见）。
      // 体式唯一权威那一轮：手动单选换了体式时同理（新体式要重新匹配起点包）。
      const effectiveCurrent = (presetLanding || formChoice !== undefined) && decisionValues !== undefined
        ? { ...current, values: decisionValues }
        : current
      const starterOutcome = approved === true && (gateId === '1' || gateId === '2')
        ? starterPackOutcomeFor({
          project,
          gateId,
          current: effectiveCurrent,
          routeChoice,
          at: new Date(event.time ?? Date.now()).toISOString(),
        })
        : null
      // 2026-10 确认点重构那一轮 · 结论件（票面落点 (a)）：**拍板那一刻**由机器落一份
      // `工作区/决策/NN.json`——与上面那一笔账**同一处**调用（「一个统一函数、⛔ 不十处各写一遍」）。
      // 「站 0 不留／从站 1 起一站一份／驳回也留」三条纪律的出处见 `decision-record.js` 文件头。
      // ⚠️ 站号只对得上 4／5／6（＝关卡 1／2／3，同一处写的三站）。其余各站的写点（站 2／3／8／9）
      // 归别的票：本票不替它们编一份假的结论件，`STATION_OF_GATE` 里没有就**不写**。
      // ⚠️ `proposal.file` 照 spec §4.1 那张表写**规范形状**的书夹相对路径（老书上盘里那份是
      // 旧名那一份，读侧由 `bookRelOnDisk` 自己兜底——⛔ 不在这里按盘上名字写死）。
      const station = STATION_OF_GATE[gateId]
      if (station !== undefined) {
        recordStationDecision(project, station, {
          approved,
          decidedAt: new Date(event.time ?? Date.now()).toISOString(),
          // `humanEvent` 由工作台 adapter 落、AI 通道不落 ⇒
          // 人点的那一跳记 human，AI 代拍的那一跳被写点降级成 machine＋autoSkipped。
          // 预选落实那一趟**显式**记 machine＋`afk-preset`（⛔ 不签 human：预选在几十分钟前，
          // 5 分钟署名校验会把它降级成 `no-human-event`，账反而更脏），并带 `preset` 引用。
          ...(presetLanding
            ? { autoSkipped: true, skipReason: AFK_PRESET_REASON, preset: presetRef }
            : { decidedBy: 'human', humanEvent }),
          reasons: Array.isArray(reasons) ? reasons.filter((item) => typeof item === 'string') : [],
          userNote: typeof note === 'string' ? note : '',
          proposal: { file: `${PROPOSAL_DIR_REL}/关卡${gateId}-v${version}.md`, version },
          // 本关提案带进来的**结构化值**（第 3 关的 `{chapters, volumes}`，从 `stage-submit`
          // 的 `values` 经账本折到 `current.values`）——拍板这一刻落进结论件的 `values`，大纲
          // 章数／卷结构**硬对账**（`chapters.js` 的 `case 'outline'`）读的就是它（**一处真相**；
          // `ADR-0067`）。
          // 预选落实／手动单选落的是合并后的那一份（含 `form`）；⛔ 没有值就不长这个键。
          ...(decisionValues === undefined ? {} : { values: decisionValues }),
        })
      }
      // 2026-10 走查修复那一轮③ · **补验**：用户回到这一关做出了裁决 ⇒ 那条「已跳过（未验）」
      // 不再是这一关的现状——**通过**时它转成「已验」（补验那一条路），**驳回**时这一关回到
      // 「等你拍板」（跳过被取代；否则 `stepSkipped` 会让状态机继续越过一个刚被驳回的关）。
      // ⚠️ 与豁免不同：这里**不写** `meta.waivers`（跳过与豁免不是同一条通路）。
      updateMeta(project, (state) => {
        state.skippedSteps = (state.skippedSteps ?? []).filter((s) => s?.step !== `gate-${gateId}`)
        // 站 4 拍板即锁定路线（见上面 `routeChoice` 那三条边界；`null` ⇒ 这一格不动）。
        if (routeChoice !== null) state.route = routeChoice
        // 起点结论与路线**同一次**写（通过＝`{id, cell, at}`；
        // 未识别＝`{id: null, cell: null, reason}`）。`null` ⇒ 这一格不动（第 3 关／驳回）。
        if (starterOutcome !== null) state.starterPack = starterOutcome.value
      })
      // 两种结论都要落一条账（spec：「两种都落一条账本 hint」）；`check` 是指给机器的那个锚，
      // 人话只有 `starterPackHintText()` 一处出处（⛔ 本文件不手抄「无匹配起点」）。
      if (starterOutcome !== null) {
        appendEvent(project, 'textbook/hint', {
          text: starterPackHintText(starterOutcome.value),
          check: 'starter-pack',
          starterPack: starterOutcome.value,
        })
      }
      // 原先这里还「读状态 → meta.updatedAt = event.time → 整份写回」：那个写回纯属多余
      // （appendEvent 已经把 updatedAt 记成 event.time），却会把账高带回读状态那一刻的旧值。已删。
      // 原先这里直接 `gateWaiters.get(project)`、比对 `gate`/`version`
      // 两个字段、再 `.resolve()`——也就是 `gateWaiters` 的三字段协议**有一半住在这个文件里**。
      // 现在只说「兑现这一次的拍板」，比对与兑现都在 engine 内（`resolveGateDecision`）。
      // **这一笔已经兑现了等在 `runGate` 里的那一趟**——
      // 它会被唤醒并继续跑下一关；再 `kick` 就是第二条 runLoop，两趟会各生成一份同版提案。
      // 只有「没有在等的 runLoop」（重启后/账本已推进）才需要新起一趟。
      if (resolveGateDecision(project, gateId, version) === false) void kick(ctx, project)
      return accept({ project, event })
    }
    // 2026-12 站路由那一轮（ADR-0061 决策 7）：站 5 拍板卡上的「换卡重拼」。
    //
    // 它**不**直接起子代理：机器只做三件——记下用户新选的卡（`meta.styleSample`）、算下一版号、
    // 唤醒主笔按新选卡派 `agent-assign(dispatchKind=style-sample)`。派单与拼装仍走既有那一跳
    // （模板／值块／形状闸同一份实现）；本动作只回答「用户选了哪几张卡」。
    // ⛔ 机器不在这里重试：样例不达标时用户再点一次，就是产品动作的第二次，而不是循环。
    case 'style-sample-rebuild': {
      assertSessionOwned(project, sessionId)
      const styleMeta = readMeta(project)
      if (styleMeta === null) return reject(404, '项目不存在')
      if (!(styleMeta.pendingStage === 'gate' && String(styleMeta.pendingGate ?? '') === '2')) {
        return reject(409, '样式样例只在第 2 关（站 5）可选卡：等站 5 的拍板卡出现后再换')
      }
      const selection = normalizeStyleSampleSelection(body)
      const problems = styleSampleSelectionProblems(project, selection)
      if (problems.length > 0) return reject(400, `样式样例选卡不成立：${problems.join('；')}`)
      const version = styleSampleLatestVersion(project) + 1
      const cards = styleSampleCardsOf(selection)
      const labels = cards.map((card) => card.label).join('、')
      updateMeta(project, (state) => {
        state.styleSample = {
          ...selection,
          requestedVersion: version,
          requestedAt: new Date().toISOString(),
        }
      })
      appendEvent(project, 'textbook/hint', {
        text: `用户换了样式样例卡（${labels}）：按新选卡重拼 工作区/样式样例-v${version}.md——`
          + 'workbench_act(action=agent-assign, dispatchKind=style-sample)；机器会按长度、选中卡、抄源验形状，'
          + '不达标就按点名的那一条重拼（由用户再点一次，机器不自己循环）。',
        styleSample: { version, selection },
      })
      // ⚠️ 只取 `.woke` 那一格（布尔）：`wakeMainAI` 从 2026-12 那一轮起返回
      // `{woke, reason}`，整格塞进回包会把 `woke` 从 `true`／`false` 变成对象——回包面是
      // 「叫醒发出去没有」的一个布尔事实，`reason` 只归启动恢复消费（spec D4）。
      const { woke } = await wakeMainAI(ctx, project)
      return accept({ ok: true, version, selection, labels, woke })
    }

    case 'explore-confirm': {
      // 用户确认探查结果：true → 进设计；false → 归档重做（可带一句"哪里不满意"，重做时 AI 必看）。
      assertSessionOwned(project, sessionId)
      const exMeta = readMeta(project)
      if (exMeta === null || exMeta.status !== 'awaiting-explore') {
        return reject(409, '当前没有等待确认的探查结果')
      }
      // ── 2026-10 确认点重构那一轮：**同一个停点状态、两个停点** ────────────────────
      // 站 2 与站 3 共用 `awaiting-explore` 这一个值（⛔ 不新增 `awaiting-*` 值），
      // 「现在是哪一件事」由**账本折出**：`meta.exploreConfirmed` 是站 2 拍板那一刻写下的那一格
      // （先例＝关卡那一路的 `foldGate`：状态值不变、折叠出子状态）。
      //
      // ⚠️ **第二个停点上要一声明确的「这是站 3 那件事」**（`stage: 'goal'`）：不认的话，
      // 站 2 那一颗键**重复发一次**（用户连点、界面重发）就会把 AI 刚拟的那几条**默默**认下来
      // ——人根本没上过那一屏，而这一票的全部意义就是让他上。⇒ 没带那一声的请求在这里 409
      // （它想拍的**站 2** 那件事已经拍过了），⛔ 不静默分流。
      if (exMeta.exploreConfirmed === true) {
        if (String(body.stage ?? '') !== 'goal') {
          return reject(409, '这一屏已经是「学完能做到什么」那一个停点了（上一件事已经拍过板）：请在那一张卡上表态（`stage: goal`）。')
        }
        return confirmStationGoals(ctx, project, body, humanEvent)
      }
      const approved = body.approved === true
      // ── 2026-10 确认点重构那一轮：**载荷不再闭集** ────────────────────────────
      // 病（spec §6 末段那条硬事实）：站 2 那个确认动作原先只能带「过没过 ＋ 理由若干条 ＋ 意见若干字」
      // （而且放行那一支连理由与意见都没有），**带不上问卷的结果**；而 rcb 的读者情况问卷那一块
      // 正要落在这张卡上（rcb spec §2：收卷人 ＋ 填卷入口 ＋ 回卷粘贴）⇒ 载荷必须开一个口。
      //
      // 口径：`body.values` —— **这一站的结构化值**（rcb 那一族）：把调用方递进来的那个对象**原样**
      // 交给结论件的 `values`（spec §4.1：`values` ＝「这一站的结构化值，机器可读的标量／小数组」；
      // 没有值的站不长这个键）。
      // ⚠️ 形状闸：不是对象／数组就当场 400（调用方把请求写错了是 B 类，⛔ 不静默丢掉它——
      //    丢掉就等于「用户填的问卷结果在结论件里不见了」，而那正是这条口子要治的病）。
      // —— 2026-10 读者边界构建那一轮＋2026-10 界面展示重设计那一轮：`values.exit` 这一格的形状闸住**唯一写点**
      //    `explore-confirm-contract.js`（出口闭集；退役的 `answerer`／`draft` 当场点名）。
      //    ⚠️ 它**只对界面那条路**声称强度：`agent-tool` 那条窄路不带 `values`（spec §6.8 裁决一）。
      // 收卷人的写点**已搬走**——这里不再从 `values.answerer` 写 `meta.answerer`
      //    （它由回卷动作 `reader-questionnaire-submit` 写；见 `actions/chapters.js`）。
      const exValues = body.values === undefined || body.values === null ? undefined : body.values
      const exValuesProblems = exploreConfirmValuesProblems(exValues)
      if (exValuesProblems.length > 0) {
        return reject(400, `explore-confirm 的 values（这一站的结构化值，如问卷结果）形状不对：${exValuesProblems.join('；')}`)
      }
      const exSelection = selectionOf(exMeta)
      // 文海拾贝（ADR-0070 决策 2／3）：站 2 确认前必须有成立的选材记录；驳回（让 AI 重做）是重挑一簇，
      // 不重做整段探查（站 2 的既有确认卡接受或退回）。
      if (approved && exSelection === 'excerpt') {
        const scope = readSelectionScope(project)
        if (scope.problems.length > 0) {
          return reject(409, `还不能确认探查结果：选材是文海拾贝，但选材记录不成立（${scope.problems.slice(0, 3).join('；')}）。先让判簇结果落盘，或把选材切回整本。`)
        }
      }
      if (!approved && exSelection === 'excerpt') {
        discardSelectionRecord(project)
        const repick = await actChapters({
          ctx,
          action: 'agent-assign',
          sessionId,
          project,
          body: { dispatchKind: EXCERPT_PICK_KIND },
          humanEvent: null,
        })
        if (repick?.json?.ok !== true) {
          return reject(repick?.status ?? 500, String(repick?.json?.error ?? '选材判簇派单没发出去'))
        }
        return accept({ project, approved: false, selectionRepick: true })
      }
      if (approved) {
        // ── 2026-10 提前宣告那一轮：**放行那一跳过同一份就绪判据**────────────────────
        // 病（2026-10-10 实跑）：这一段还没做完就点「满意」，原先会 200 并 `advance(2,3)` 把书推过去，
        // 而 `工作区/knowledge-map.json` 只在交工成功支里诞生 ⇒ 它**永久缺位**；回去的路又被
        // `stage-submit` 的 pendingStage 闸焊死（那条 400 指着「先补探查交工」，而那一跳当天走不通）。
        // ⚠️ 判据与置态、交工验货**同一份**（`exploreArtifactProblems`）——⛔ 不许在这里另抄一份枚举。
        // ⚠️ 这不是「调用方把请求写错了」那类 409：是**用户的一次真实动作被系统挡住**，所以照本文件
        //    「归档没生效」那条先例**落一条账再拒收**（`GLOSSARY.md`「验货」词条 2026-10-10 的例外条）。
        const notReady = exploreArtifactProblems(project, exMeta).problems
        if (notReady.length > 0) {
          appendEvent(project, 'textbook/hint', {
            text: `⛔ 还不能确认探查结果：${notReady.join('；')}。这几件是机器验过的产物——等它们落齐再确认；要重来就点「${EXPLORE_CONFIRM_REWRITE_LABEL}」。`,
          })
          return reject(409, `还不能确认探查结果：${notReady.join('；')}`)
        }
      }
      if (approved) {
        updateMeta(project, (meta) => {
          meta.exploreConfirmed = true
          meta.status = 'running'
          meta.pendingStage = null
          meta.pendingGate = null
          delete meta.exploreRedoNote
          // 这一轮「来回 N 次」到此为止——用户认了这份报告，下一轮再计数。
          delete meta.exploreRedoCount
          // `meta.answerer` 的写点**已搬走**——它由回卷动作
          // `reader-questionnaire-submit` 的 `answerer` 字段写（`actions/chapters.js`）。
          // 这一跳⛔ 不再写它：`values.answerer` 已被形状闸 400 拒收，收卷人也不该由「拍板」冒充。
          // 「那一版的身份」⛔ 不在这里落：身份由结论件 `values.exit` 现算（spec §6.8 裁决二）。
        })
        const exEvent = appendEvent(project, 'textbook/hint', { text: '✅ 探查结果已确认，开始拟「学完能做到什么」。' })
        // ── 2026-10 确认点重构那一轮：**站 2 的结论件**（`工作区/决策/02.json`）──────
        // 与上面那一笔账**同一处**调用当时那个统一写点函数（⛔ 不另写一份写侧）。
        // ⚠️ 站号＝**2**（`STATION_EXPLORE`）：站 2 **不是关卡站**，`STATION_OF_GATE` 里没有它
        // ⇒ 这里直接给站号，⛔ 不借关卡那条派生（`STATION_OF_GATE['2']` 指的不是站 2，是站 5）。
        // `proposal.file` 照 spec §3.2 站 2 那一行写探查报告；这一站没有「第几版」的概念 ⇒ `version: null`。
        recordStationDecision(project, STATION_EXPLORE, {
          // 停点主题**正名**（同一个停点、总数不变）。
          // ⚠️ 这里**不传 `title`**：`stationTitle(2)` 现在自带「第 2 站 · AI 读得对不对 ＋ 这本书
          // 教到哪儿」（登记在 `decision-record.js` 的 `STATION_TOPIC`）——传一份带前缀的字符串
          // 就是同一个名字的第二处来源（那时必须显式传，是因为那时那张表里还没有站 2）。
          approved: true,
          decidedAt: new Date(exEvent.time ?? Date.now()).toISOString(),
          // 与 `gate-decide` 同一口径——人类事件在账本里查得到
          // 才落 human；`agent-tool.js` 的代点没有那条事件 ⇒ 降级 machine＋autoSkipped。
          decidedBy: 'human',
          humanEvent,
          proposal: { file: STATION_EXPLORE_BODY_REL, version: null },
          // 问卷结果（`body.values`）**原样**进结论件；
          // 没带就不长这个键（「没有值的站不写这个键」那条口径不动）。
          ...(exValues === undefined ? {} : { values: exValues }),
        })
        // ── 2026-10 确认点重构那一轮：站 2 拍完**不直接进设计** ─────────────────────
        // 站 3 那 3–5 条目标**由站 2 拍板之后另跑的一趟**产出（Q9 甲：那一趟要吃站 2 刚划掉的
        // 那些卡 ⇒ ⛔ 不跟探查同一趟）⇒ 这里交办 `goal` 那一趟，`advance(2,3)` 挪到站 3 拍板
        // 那一支（`confirmStationGoals`）。⚠️ 走 `handoffAndDrive`：演示书没有主 AI 可唤醒，
        // 由它补一次 kick（与既有六条确认闸门同一条口径）。
        handoffAndDrive(ctx, project, 'goal', null, '拟「学完能做到什么」之前')
        return accept({ project, approved: true })
      } else {
        // ── 2026-10 提前宣告那一轮：**重做前先看还有几个小助手在写**（反向那一支）──────────
        // 病：这一段还在被写的时候点「让 AI 重做」，下面那段归档会把小助手**正在写**的产物一起搬进
        // `_旧版产物/`（搬走的那一份它再也写不回来）。
        // ⚠️ 处置**不是**去收回它们：`ctx.subagents.interrupt` 在本仓是登记过的禁读成员
        // （`dev/host-contract-gate/catalog/web-chat.js` 的 `forbiddenMemberReads`），
        // 「收回小助手是主笔 AI 自己的事」——所以这里只**拒收 ＋ 说明**。
        // ⚠️ `null` ＝ 数不出来 ⇒ **不拦人**（「不知道」不是「有人在跑」；同「读不出不判旧」那条口径）。
        const running = await countRunningSubagents(ctx, sessionId)
        if (running !== null && running > 0) {
          appendEvent(project, 'textbook/hint', {
            text: `⛔ 现在还不能重做：还有 ${running} 路 AI 在写这一段的产物，这一刻归档会把它们正在写的东西一起搬走。等它们回来再点「让 AI 重做」；想马上重做，先在对话里让 AI 停掉它们。`,
          })
          return reject(409, `还有 ${running} 路 AI 在写这一段的产物，现在归档会把它们正在写的东西一起搬走——等它们回来再重做。`)
        }
        // 用户意见（可选）：理由点选 + 一句话，随重做交办带给 AI（重做唯一的改进方向）。
        const reasons = Array.isArray(body.reasons)
          ? body.reasons.filter((r) => typeof r === 'string' && r.trim() !== '').slice(0, 5)
          : []
        const note = textField(body.note, GATE_NOTE_MAX)
        const feedback = [...reasons, note].filter((t) => t !== '')
        // 归档不再「尽力」——逐件记成败，**任一件没搬走就当场回错误**。
        // 旧件留在原位时，下一轮 `runPhase2`（engine.js「产物已存在 → 等人确认」）见到
        // `explore.md` 还在就直接短路返回，于是用户点完「让 AI 重做」看到的还是上一轮那份
        // 一模一样的报告，他写的意见又会在点「满意」时被删掉——那一次重做从来没发生过，
        // 而整条路径全程静默。
        // 那三段内联循环收进 `engine.archiveWorkArtifacts`——
        // 它是六条「驳回→重做」路径**共用**的那一份判据（三档结局、保留策略都在那儿），
        // 本文件只负责「拿 misses 拼话术 ＋ 决定拒收」。文案逐字未动。
        // 清单是**算出来的**（固定两件 + 盘上现存的精读分片件／细目件），不是写死的那两个字面量。
        // 取 entries 而不是 names——细目在 `工作区/细目/` 子目录里，
        // `workFile(project, name)` 对它恒 miss（那会拼成 `工作区/<name>`），所以来处要一起带上。
        const work = workDir(project)
        const redoEntries = exploreRedoArtifactEntries(work, join(work, '_旧版产物'))
        const archived = archiveWorkArtifacts(project, redoEntries)
        const archiveMisses = archived.misses
        if (archiveMisses.length > 0) {
          // 一件都没交办：既不改状态，也不写 meta.exploreRedoNote——用户点「满意」时
          // 旧报告原样还在，意见没被消费过，也就不该在这里被「用掉」。
          // 意见本身记进账本（hint），所以它不会随这一次失败悄悄消失。
          appendEvent(project, 'textbook/hint', {
            text: `↩️ 探查重做没有生效：旧报告没能归档（${archiveMisses.join('、')}），它还留在原位。`
              + (feedback.length > 0 ? `你的意见（${feedback.join('；')}）已经记在这条账里，不会丢。` : '')
              + '请把正在占用这些文件的程序关掉（编辑器、同步盘、杀毒软件都可能占着）再点一次。',
          })
          return reject(409, `旧报告没能归档（${archiveMisses.join('、')}），这次「让 AI 重做」没有生效：旧报告还留在原位，直接重做会拿它当新结果。请关掉占用这些文件的程序后重试。`)
        }
        const trimmed = archived.trimmed
        let redoCount = 0
        updateMeta(project, (meta) => {
          meta.status = 'running'
          meta.pendingStage = null
          meta.pendingGate = null
          meta.exploreRedoNote = feedback.length > 0 ? feedback.join('；') : null
          // 探查侧的「来回几次了」（关卡侧是 `countRejections` 从账本折叠出来的，
          // 探查没有 gate-decision 事件，所以这份计数记在账本 meta 上，**唯一写入点就是这一行**）。
          // 记的是「真的重做过几次」：归档被闸门拒掉的那一次不算——那一次重做没有发生。
          meta.exploreRedoCount = (meta.exploreRedoCount ?? 0) + 1
          redoCount = meta.exploreRedoCount
        })
        const redoEvent = appendEvent(project, 'textbook/hint', {
          // 这两句的措辞收进 `engine.exploreRedoHint(note, meta)`
          // （两取值；演示书那侧不许说「AI 在重新探查」——读数见那个函数的注释）。
          text: exploreRedoHint(feedback.join('；'), exMeta),
        })
        // 2026-10 确认点重构那一轮 · 站 2 的结论件：**驳回也留**（`approved: false`）——
        // 它的读者是「重做这一站」那次交办件（纪律②）。⚠️ 写在归档成功之后：上面那条
        // `reject` 的路径（旧件没搬走 ⇒ 这次重做**没有发生**）不该留下一份说「用户驳回了」的件。
        recordStationDecision(project, STATION_EXPLORE, {
          // **驳回那一支也带同一份开口**——主题正名走
          // `stationTitle(2)`（⛔ 不在这里再写一份），`body.values` 两支同形。
          approved: false,
          decidedAt: new Date(redoEvent.time ?? Date.now()).toISOString(),
          decidedBy: 'human',
          humanEvent,
          reasons,
          userNote: note,
          ...(exValues === undefined ? {} : { values: exValues }),
          // ⚠️ 归档把旧报告搬进了 `_旧版产物/`，这一刻这个路径上**没有**文件——但它就是这一站的
          // 正文（重跑出来的新报告还写在这里），照 spec §3.2 那一行写**规范形状**。
          proposal: { file: STATION_EXPLORE_BODY_REL, version: null },
        })
        if (trimmed.removed > 0 || trimmed.failed > 0) {
          appendEvent(project, 'textbook/hint', {
            text: `🧹 归档清理：清掉了 ${trimmed.removed} 份更早的旧件（每种产物只留最近 ${ARCHIVE_KEEP} 份）`
              + (trimmed.failed > 0 ? `，另有 ${trimmed.failed} 份没清掉（文件被占用），留着不影响重做。` : '。'),
          })
        }
        // 措辞与关卡那一族一致（`runGate` 每 3 次一条）：反复驳回时提醒用户换思路，
        // 而不是让 AI 一份份地交几乎一样的报告。
        if (redoCount % 3 === 0) {
          appendEvent(project, 'textbook/hint', {
            text: `探查已经来回 ${redoCount} 次了。如果一直不满意，可以在对话里调整目标或换一种思路，或者用「定点修改」回到源探查重新来。`,
          })
        }
        handoffAndDrive(ctx, project, 'explore', null, '驳回探查结果、重做之前')
        return accept({ project, approved: false })
      }
      return
    }
    case 'outline-confirm': {
      assertSessionOwned(project, sessionId)
      const meta = readMeta(project)
      if (meta === null || meta.status !== 'awaiting-outline') {
        return reject(409, '当前没有等待确认的章节安排')
      }
      if (body.approved === true) {
        // ── 2026-10 提前宣告那一轮：放行那一跳过一遍**这一段自己的**就绪判据 ──────────────
        // 与探查那两跳同一条纪律：不拿「状态已经推到 awaiting-outline」当「这一段真做完了」。
        // ⚠️ 这一份判据比探查那份窄（它只断盘上那两件）——窄处写在 `engine.outlineArtifactProblems`
        //    的注释里，别在这里另立一份。
        const notReady = outlineArtifactProblems(project, meta)
        if (notReady.length > 0) {
          appendEvent(project, 'textbook/hint', {
            text: `⛔ 还不能确认章节安排：${notReady.join('；')}。`,
          })
          return reject(409, `还不能确认章节安排：${notReady.join('；')}`)
        }
      }
      const note = textField(body.note, GATE_NOTE_MAX)
      const pick = Number(body.goldChapter)
      // ── 2026-10 深度评审那一轮：**归档先于记账** ───────────────────────────────────
      // 原先这一支是「先 updateMeta（清 outline、把意见记进 outlineRedoNote）、再记
      // `outline-decision`、最后才尽力归档 ＋ 静默 catch」——旧稿搬不走时，账上已经写着
      // 「章节安排已驳回、你的意见已带给 AI」，而 `工作区/outline.md` 原样躺在原位，下一轮
      // 直接把旧稿当新结果。现在归档搬到这一支的**最前面**：任一件没搬走就当场 409，
      // 状态一个字不改、意见一个字不记（也就没被消费），用户点得到重试。
      // ⚠️ 只挡**驳回**那一支：放行（approved=true）本来就不归档。
      if (body.approved !== true) {
        // 归档的是**这本书按签名**的那一份大纲（新名 `outline.json`）。
        const archived = archiveWorkArtifacts(project, [basename(outlinePath(project))])
        if (archived.misses.length > 0) {
          return reject(409, `章节安排的旧稿没能归档（${archived.misses.join('、')}），这次驳回没有生效：旧稿还留在原位，直接重排会拿它当新结果。请关掉占用这些文件的程序后重试。`)
        }
      }
      // 改选最佳范例章也要改在改法里（当场新读那份状态）：下面两笔事件之间原先夹着一次整份写回，
      // 会把账高带回读状态那一刻的旧值。
      let pickedGold = false
      updateMeta(project, (state) => {
        if (body.approved === true && Number.isSafeInteger(pick) && pick >= 1 && pick <= (state.outline?.chapters ?? []).length) {
          if (state.goldChapter !== pick) {
            state.goldChapter = pick
            pickedGold = true
          }
        }
        if (body.approved === true) {
          state.status = 'running'
          delete state.outlineRedoNote
          // 驳回重排时 handoff 记过 pendingStage='outline'；拍板通过必须清掉，
          // 否则 stale 残留到 phase4/5（2026-09-03 实测：UI 误显「AI 干活中·章节骨架」）。
          state.pendingStage = null
          state.pendingGate = null
        } else {
          delete state.outline
          state.status = 'running'
          state.pendingStage = null
          state.pendingGate = null
          if (note !== '') state.outlineRedoNote = note
        }
      })
      if (pickedGold) {
        // 当时（判定一 #3/#4）：「样例章」是界面词表外的叫法，这条 hint 会渲染到人眼，统一成「最佳范例章」。
        appendEvent(project, 'textbook/hint', { text: `📐 最佳范例章定为第 ${pick} 章。` })
      }
      const outlineEvent = appendEvent(project, 'textbook/outline-decision', { approved: body.approved === true, note })
      // ── 2026-10 确认点重构那一轮：**站 7（章节安排）的写点** ─────────────────────
      // spec §3.2 站 7 的「落点」＝`工作区/决策/07.json`；「产出」那一行逐字给了正文
      // （`proposal.file = 工作区/outline.md`、`version = null`——章节安排**没有「第几版」**
      // 这个概念，重排写的是同一个文件名，与 `explore.md` 同形）。
      // ⛔ 形状只走那一轮那一个统一写点（九个键 ＋「没有值就不长 `values`」），本处不拼第二份；
      // ⛔ **两支都要留**（spec §4.1「驳回也留」）：**通过**那一份是站 8 的「上一站结论」
      // （下游那句指针指的就是它），**驳回**那一份的读者是「重做这一站」那次交办件。
      // ⚠️ 写在归档**之后**（驳回那一支的归档在这一支的最前面，搬不走就当场 409 了）：走到这里
      // ＝「这次驳回真的生效了」——与站 2 那条先例同口径（没发生的重做不落一份说「用户驳回了」的件）。
      // ⚠️ `version`（这一站第几次拍板）由 `recordStationDecision` 从盘上上一份 ＋1 现读，⛔ 不在这里数。
      // `humanEvent` 由工作台 adapter 落、AI 通道不落；写点据此
      // 决定 human／machine（与站 2／3 同一处判定，⛔ 不在这里做第二份判断）。
      // 组合是站 7 交工那一刻写的（`决策/07.json` 的 `values`）；这一跳是
      // 同一份件的**第二次写**（拍板／驳回），⛔ 不许把交工带进来的组合丢掉。读口只此一处。
      // 交工边界只认 `values` ⇒ 07 不会有「延后」那类事实格要带过去。
      const outlineCompositionValues = readDecisionValues(project, '07')
      recordStationDecision(project, 7, {
        approved: body.approved === true,
        decidedAt: new Date(outlineEvent.time ?? Date.now()).toISOString(),
        decidedBy: 'human',
        humanEvent,
        userNote: note,
        ...(outlineCompositionValues === null ? {} : { values: outlineCompositionValues }),
        // ⚠️ 路径按**这本书的签名**取（`outlineRel` 是那一族的单一出口）：新书 `工作区/outline.json`、
        // 老书仍是 `工作区/outline.md`——与站 9 那条 `gold-target-words-set` 写的是**同一个文件**
        // （spec §4.1 那张表的第 9 行「它改的那一份」），也与交工那一刻真正落盘的那一份逐字相同。
        // `contract()` 两个身份文件都不在时回 `null` ⇒ 按老契约保守落名（与 `outlinePath`／
        // `outlineArtifactProblems` 的读法同一条，⛔ 不让指针和盘上那一份分家）。
        proposal: { file: outlineRel(contract(project) ?? 'legacy'), version: null },
      })
      if (body.approved === true) {
        appendEvent(project, 'textbook/hint', { text: '✅ 章节安排已确认，开始写最佳范例章。' })
        advance(project, 3, 4)
        // AFK 站 7 代拍这一跳时，状态机**正在跑**（那一趟就在
        // `afk-takeover` 里）⇒ 这里不能再起第二条循环；人工点击那一趟循环已经退出，照旧 kick。
        if (isRunning(project) === false) void kick(ctx, project)
      } else {
        // 归档已在上面（这一支的最前面）做完——搬不走就在那儿 409 了，走到这里说明旧稿
        // 确实搬走了，下面这几笔才是「这次重做真的生效」的记账。
        // 这两句的措辞收进 `engine.outlineRedoHint(note, meta)`
        // （两取值；演示书那侧不许说「AI 在重新安排」——读数与约束见那个函数的注释）。
        appendEvent(project, 'textbook/hint', { text: outlineRedoHint(note, meta) })
        handoffAndDrive(ctx, project, 'outline')
      }
      return accept({ project, approved: body.approved === true })
    }
    case 'chapters-review-confirm': {
      // 全章过目确认：**只接受 approved:true**。
      // 原先还留着 `approved:false` 一条「记账 chaptersReviewed=false」的分支：界面发不出（只发 true）、
      // AFK 代拍只发 true、AI 工具描述写着「需 approved=true」⇒ 一条**无人可走**的暗路，而且它
      // 改完状态**一个字都不注入**。要退回改意见走 `review`／`review-revoke`，不是靠否掉过目。
      assertSessionOwned(project, sessionId)
      if (body.approved !== true) {
        return reject(400, '全章过目这一站只接受 approved:true；要退回改意见请走 review（抽查意见），⛔ 不用这一站表达「不通过」')
      }
      const meta = readMeta(project)
      if (meta === null || meta.status !== 'awaiting-chapters-review') {
        return reject(409, '当前没有等你过目的章节')
      }
      // 当时的服务端收口（死条件收口 · 当时的连带）：**确认过目时重验全书 chapterDone**。
      // 原先这里只看 status，于是「用户点翻案（review-revoke 把意见写回 pending）」之后书仍停在
      // awaiting-chapters-review，能直接确认 → 合并 → 交付——当时「退回去之后这本书重新被这条意见拦住」
      // 就成了空话（真旁路）。判据复用 engine 的同一份 chapterDone / chapterGateMiss，**不写第二份**。
      const chapters = meta.outline?.chapters ?? []
      const misses = chapters
        .map((chapter, index) => ({ n: index + 1, chapter, miss: chapterGateMiss(project, index + 1, meta) }))
        .filter((row) => row.miss !== null)
      if (misses.length > 0) {
        const why = misses.slice(0, 3).map((row) => {
          const title = row.chapter?.title ?? ''
          // 两项都取 `domain-rules` 的出口：正文是 `chapterRel`（书夹相对路径，票
          // depth-review-2026-10/05）、审计记录是 `auditRel`（复核
          // findings ⑥ 收掉这处手拼）——两者同属一句人话、同一族词，所以都是相对路径形。
          const what = row.miss.reason === 'artifact'
            ? `缺产物（${chapterRel(row.n)} / ${auditRel(row.n)}）`
            : row.miss.reason === 'stale'
              ? '检查记录比正文旧（正文改过之后没重新审计，那份「审过」是旧稿的）'
              : row.miss.reason === 'review'
                ? '还有未处置的抽查意见'
                : row.miss.reason === 'audit'
                  ? '账本还有未处置条目（任何级别都阻断：修完、重新审计、销账）'
                  : '没有机器记下的交工通过（还没按章交工）'
          return `第${row.n}章${title === '' ? '' : `《${title}》`}：${what}`
        })
        return reject(409, `还没到能交工的时候：${why.join('；')}。逐章处置完（改稿 → 重新审计 → 交工点名）机器才会放行过目。`)
      }
      // 过目记账与「开始合并」的置态一次收进改法（原先分两次整份写回，后一次还落在
      // 「记一笔」之后——账高会被带回旧值，那一轮）。
      updateMeta(project, (state) => {
        state.chaptersReviewed = true
        state.status = 'running'
        state.pendingStage = null
      })
      appendEvent(project, 'textbook/chapters-review', { approved: true })
      appendEvent(project, 'textbook/hint', { text: '✅ 全章过目通过，开始合并成书。' })
      handoffAndDrive(ctx, project, 'merge')
      return accept({ project })
    }
    case 'final-approve': {
      // 终检结果认可（2026-08-26 用户拍板）：approved=true → 交付；false + note → 交办终检修订（原地循环）。
      assertSessionOwned(project, sessionId)
      const meta = readMeta(project)
      // ── **决定权守卫**（契约 2）──────────────────────────────
      // 交付那一刻的最后一次认可是**人手的表态**：AI 通道够不着它（动作目录里 `agentCallable:false`），
      // 这一句兜的是「万一还有别的机器入口摸进来」——当场 400，点名只许人手。
      // ⚠️ 判据只有一处：`afk.js` 的 `decisionRightsOf()`，⛔ 不在这里另算 `afkOn`。
      // ⚠️ **别用 `humanEvent` 有没有来判**：AFK 开时的机器路是 `afk-takeover.js` 的
      //    `takeFinalApprove`（内部直调本 handler，传的 `humanEvent` 就是 `null`）；而人手那一跳
      //    今天**不落人工动作事件**（`final-approve` 不在 `workflow.js` 的
      //    `HUMAN_ACTION_EVIDENCE_ACTIONS` 里）⇒ 拿它判「是不是人」会把真人一起拒掉。
      //    这里认的是**自报机器来源**那两格：`ActionRequest.machine`（「机器自己发起」的标志）
      //    与 `source:'chat'`（`agent-tool` 代记那一档的既有形状，与 `waive` 用的是同一格）。
      // ⚠️ 窄处：一个两格都不声明的机器入口照样过得去——这是既有动作层的事实，不是本守卫能补的；
      //    这一格只保证「自报了机器来源的入口，在 AFK 关着时进不来」。
      const machineEntry = machine === true || body?.source === 'chat'
      const decisionState = meta !== null && meta.status === 'awaiting-final-decision'
      const approvalState = meta !== null && meta.status === 'awaiting-final-approval'
      // 到界态只许人：AFK 开着时的机器路也一律拒（409），说明要不要收下由人决定。
      if (decisionState && machineEntry) {
        return reject(409, `${CHECKING_STOP_TITLE}，要不要收下由你决定。`)
      }
      if (!decisionState && decisionRightsOf(meta) === 'human' && machineEntry) {
        return reject(400, 'AFK 关着时这一跳只许人手：交付前的最后认可只能由你在工作台上亲手点'
          + '（要机器代拍就先开「上传后自动跑完」）。')
      }
      if (meta === null || (!approvalState && !decisionState)) {
        return reject(409, '当前没有等你认可的最后检查结果')
      }
      if (body.approved === true) {
        // ── 2026-10 提前宣告那一轮：交付**撤不回**，所以放行那一刻**当场重算**一次硬检查 ──────
        // 原先这一支只判 `meta.status === 'awaiting-final-approval'`，一条产物、一项检查都不验；
        // 而那个状态另有别的写入点（演示支就在不判检查结果的情况下置它）。
        // ⚠️ **演示书是这条闸的分叉**（登记在 `src/demo-exemptions.js` 的 `final-approve-hard-checks`）：
        //    演示通道的 `awaiting-final-approval` 由 `engine.js` 的演示支置下、**有意不判检查结果**
        //    （它跑的是内置回放夹具，硬检查里那几项在它身上没有来源）——这是登记过的结构性到不了，
        //    不是本闸放水；真书一律当场重算。
        // ⚠️ 这里**不列**失败项的名字：检查名的界面译法住在前端（`src/ui/view-rules.js` 的 `CHECK_UI`），
        //    服务端不 import 前端模块。但**要列它自己的 `note`**——那一行是人读的、已点名到章／文件，
        // 拒收没有落点时用户只能再猜是哪一章。
        //    逐项结论仍由工作台那一屏完整呈现；这里只带前几条，避免 409 被一串长注文撑爆。
        // ⚠️ **重跑本身会抛**（实测：盘上什么都没有时 `runQualityChecks` 直接 ENOENT）——那也算「不能交付」，
        //    所以这里连异常一起收下：**验不了就不放行**（⛔ 不许因为「检查跑不起来」把书放过去）。
        let rerunChecks = null
        if (meta?.demo !== true) {
          let failed = null
          try {
            // 2026-10 走查修复那一轮③：第三态 `state:'skipped'`（用户跳过的关卡）**不算没过**——
            // 跳过是推迟＋记账，不是取消验货、也不是新增一道拦人的闸。它照样逐条进交付清单
            // （`runQualityChecks` 里那一族行的 `ok` 仍是 false，所以下游读 `ok` 的地方仍看到「未验」）。
            rerunChecks = runQualityChecks(project, { allowCheckingResidual: decisionState })
            // 到界收下：检查期未清（residual-accepted）按残余放行，不写成通过；结构条件照旧拦。
            failed = rerunChecks.filter(checkBlocksDelivery)
          } catch (error) {
            const why = error instanceof Error ? error.message : String(error)
            ctx?.logger?.warn?.(`textbook: 交付放行时重跑最后检查出错（按「不能交付」处置）: ${why}`)
            appendEvent(project, 'textbook/hint', {
              text: `⛔ 还不能交付：机器当场重跑最后检查时出错（${why}）——验不了就不放行。`,
            })
            return reject(409, `还不能交付：机器当场重跑最后检查时出错（${why}）——验不了就不放行，先修好再认可。`)
          }
          if (failed.length > 0) {
            // 拒收要**点名**（哪一章、正文与检查记录各是什么时间），
            // 不能只报「有 N 项没过」——人拿到一句没有落点的拒收，只能再猜是哪一章的旧稿。
            // 取的是检查行自己的 `note`（点名的唯一出处；⛔ 不在这里另拼一份，⛔ 不拿机器名顶替）。
            // ⚠️ 带**前三条**而不是只带第一条：`成品文件齐全` 之类排在前面时，只带第一条会把
            // 「有章节 stale」那条挤掉，而它才是本票要人看见的那一格。
            const details = failed
              .slice(0, 3)
              .map((check) => String(check?.note ?? '').trim())
              .filter((text) => text !== '')
            const detailClause = details.length === 0
              ? ''
              : `：${details.join('；')}${failed.length > details.length ? '；…' : ''}`
            appendEvent(project, 'textbook/hint', {
              text: `⛔ 还不能交付：机器当场又核了一遍最后检查，有 ${failed.length} 项没过${detailClause}（工作台那一屏逐项看得到是哪几项）。`,
            })
            return reject(409, `还不能交付：机器当场又核了一遍最后检查，有 ${failed.length} 项没过${detailClause}`)
          }
          // ── 2026-10 流程审计那一轮：**四条不在 `runQualityChecks` 里的交付前硬条件** ──────────
          // 留言全部销号／进度账本在位／五份分查报告在位可读／style-spec 指纹对得上。它们原先只在
          // `stage-submit(final)` 验过一次；交工之后、认可之前改坏，旧实现照样交付。
          // 判据与交工那一跳**共用** `finalDeliveryProblems`（⛔ 不另写一套），逐条点名。
          // ⚠️ 排在 `runQualityChecks` **之后**：空盘/红项那些既有拒收（409「项没过／出错」）的读数
          // 一个字不变；这一层只补上硬检查**根本不看**的那四件。
          // 当时 · ①：先把「写作规范变更」那一笔补记进账（这一跳没有 report，但留痕仍要落），
          // 再判「对不上」；atApproval 让拒收文案说清「这一跳没有 report 通道」的出路。
          try { noteStyleSpecChange(project) } catch { /* 补记失败也照旧判 */ }
          const deliveryProblems = finalDeliveryProblems(project, readMeta(project), {
            atApproval: true,
            allowCheckingResidual: decisionState,
          })
          if (deliveryProblems.length > 0) {
            const first = deliveryProblems[0]
            appendEvent(project, 'textbook/hint', { text: `⛔ 还不能交付：${first.message}` })
            return reject(first.status, first.message)
          }
        } else {
          // 演示书是**登记过的结构性豁免**（`src/demo-exemptions.js` 的 `final-approve-hard-checks`）：
          // 它不重跑硬检查。但交付账上⛔ 不许静默变成 0 条——显式记一行「未当场重跑」，
          // 让「这一格没验」在交付面看得见（判据：抹空 `meta.finalChecks` 后账上仍有 it）。
          rerunChecks = [{
            name: '认可交付当场重跑',
            ok: false,
            state: 'not-rechecked',
            note: '演示书按登记豁免（src/demo-exemptions.js 的 final-approve-hard-checks）未当场重跑：交付账上复用的是交工那一刻的读数，标为「未检查」，不算通过。',
          }]
        }
        // 到界收下（03）：把 O 里仍 open 的落成 accepted-risk；交付账另立一条显式残余行，不写成通过。
        let residualAccept = null
        let residualRow = null
        if (decisionState === true) {
          const beforeAccept = checkingReadings(project, readMeta(project))
          const stopText = checkingStopTextOf(meta)
          residualAccept = acceptCheckingResidual(project, { meta: readMeta(project) })
          const openBefore = residualAccept?.openBefore ?? beforeAccept.obligations?.open ?? 0
          residualRow = {
            name: '检查期未清（你选择收下）',
            ok: false,
            state: 'residual-accepted',
            note: `检查期未清：${stopText} 未清 ${openBefore} 条；你选择收下，不写成通过。`,
          }
        }
        // 交付账取**这一次**的结果：真书＝刚重跑那一份；演示书＝
        // 只有那一行显式的 `not-rechecked`。⛔ 不抄 `delivered.finalChecks`、也不把旧读数混进来
        // ——旧 `ok:true` 行会被渲染成 ✅，那就是把「没重跑」说成「过了」。
        const deliveryChecks = meta?.demo === true ? [...rerunChecks] : (rerunChecks ?? [])
        const deliveryChecksFinal = decisionState === true
          ? [...deliveryChecks.filter((check) => !checkIsResidualAccepted(check)), residualRow]
          : deliveryChecks
        const delivered = updateMeta(project, (state) => {
          state.status = 'delivered'
          state.finalApprovedAt = Date.now()
          // 交付是终态，交办标记不许残留（旧实现留着 `pendingStage=merge`）。
          state.pendingStage = null
          state.pendingGate = null
          // 交付账读的就是这一份：本次重跑（演示书：显式 not-checked ＋ 旧读数）。
          state.finalChecks = deliveryChecksFinal
          // 交付之后这份逐条去向已经「用过」——认可卡不再显示，
          // 留着它只会让下一轮（定点修改／回退）读到上一轮的条目。
          delete state.finalRedoItems
          delete state.finalRedoCheck
        })
        appendEvent(project, 'textbook/final-approve', { approved: true })
        if (decisionState === true && residualAccept !== null) {
          const period = checkingReadings(project, readMeta(project)).period
          appendEvent(project, 'textbook/hint', {
            text: `检查期第 ${period ?? '?'} 期：你选择收下这本书——${CHECKING_STOP_TITLE}，还有 ${residualAccept.openBefore} 条未清；`
              + '这些记为「你选择接受这个风险」，不写成通过。',
            checkingAccepted: {
              period,
              openBefore: residualAccept.openBefore,
              at: residualAccept.at,
              mode: 'residual',
            },
          })
        }
        // 2026-10 走查修复那一轮③ · **交付面**：被跳过的每一步在交付那一刻**逐条可见**，
        // ⛔ 不许被折进「已通过」的计数。那一族的机器行由 `runQualityChecks` 出（`skipped`／
        // `not-applicable`），这里再落一条人读的账，让「交付完了、但哪几关没验」在流水账里也逐条点得到名。
        // 2026-12-14 维护者裁决：**两档分开说**——`by:'afk'` 的那几站是「已声明免验」（按用户的
        // 「上传后自动跑完」设定不需要人判），⛔ 不再对它说「未验／补验落在…」（那句做不到，见
        // `domain-rules.skippedStepCheckRow`）；`by:'user'`／认不出的那几站才是「已跳过（未验）」。
        const skippedAtDelivery = delivered.skippedSteps ?? []
        const exemptAtDelivery = skippedAtDelivery.filter((s) => skipStepKindOf(s) === SKIP_BY_AFK)
        const pendingAtDelivery = skippedAtDelivery.filter((s) => skipStepKindOf(s) !== SKIP_BY_AFK)
        if (exemptAtDelivery.length > 0) {
          appendEvent(project, 'textbook/hint', {
            text: `⏭ 交付清单里有 ${exemptAtDelivery.length} 条「已声明免验」：`
              + exemptAtDelivery.map((s) => declaredExemptSkipNote(s.label ?? s.step)).join('；')
              + '。它们不算「未验」，也没有被算进「已通过」。',
          })
        }
        if (pendingAtDelivery.length > 0) {
          // 这两档**确实还能补验**（`gate-decide` 仍受理被跳过的关）⇒ 补验措辞照旧；
          // 更完整的补验写点（按关号折／站 3 重新确认／终检卡上那颗真键）另开票，⛔ 本轮不实现：
          // 见「真要补验的写点」。
          appendEvent(project, 'textbook/hint', {
            text: `⏭ 交付清单里有 ${pendingAtDelivery.length} 条「已跳过（未验）」：`
              + pendingAtDelivery.map((s) => (skipStepKindOf(s) === SKIP_BY_USER
                ? `${s.label ?? s.step}（结论未知，补验落在${s.makeupAt ?? '交付前'}）`
                : `${s.label ?? s.step}（跳过来源认不出，结论未知）`)).join('；')
              + '。它们没有被算进「已通过」'
              // 「在拍板卡上补拍」这句只对 `by:'user'` 成立（来源认不出的那一档不知道能不能补）。
              + (pendingAtDelivery.some((s) => skipStepKindOf(s) === SKIP_BY_USER)
                ? '——想补验就在拍板卡上把那一关补拍一次。'
                : '。'),
          })
        }
        appendEvent(project, 'textbook/delivery', {
          checks: deliveryChecksFinal,
          note: `交付完成！点「下载《${delivered.name ?? ''}》.md」保存成品。`,
        })
        return accept({ project, delivered: true })
      }
      const note = textField(body.note, GATE_NOTE_MAX)
      if (note === '') {
        // 这一句原样上屏（错误条）⇒ 同族的两个取值。
        return reject(400, finalRejectNeedsNote(meta))
      }
      // 原地循环：交办终检修订，AI 按意见改整本 → 重新硬检查 → 再给用户认可。
      updateMeta(project, (state) => {
        state.status = 'running'
        state.pendingStage = null
        state.pendingGate = null
        state.finalRedoNote = note
        // **新一轮驳回，上一轮的拆条与去向一律作废**——
        // 留着它们会让「这一轮交代了几条」读成上一轮的答案（同样的病只在账本里换个位置复发）。
        delete state.finalRedoItems
        delete state.finalRedoCheck
      })
      // 人提意见后重新进入最后检查＝新开一期（燃料与指纹复位）。
      openCheckingPeriod(project)
      const reopened = readMeta(project)?.checkingState
      if (reopened !== null && reopened !== undefined) {
        appendEvent(project, 'textbook/hint', {
          text: `检查期开第 ${reopened.period} 期：燃料重新发 ${reopened.fuel?.total ?? 3} 波，`
            + '旧一期的停因与未清留在过程记录里；AI 会按你的意见修整本后重新做最后检查。',
          checkingPeriodOpened: { period: reopened.period },
        })
      }
      appendEvent(project, 'textbook/final-approve', { approved: false, note })
      appendEvent(project, 'textbook/hint', { text: finalRejectedHint(meta) })
      handoffAndDrive(ctx, project, 'final')
      return accept({ project, redo: true })
    }
    case 'final-redo-items': {
      // 2026-10 走查修复那一轮 · 拆条落账：驳回那一刻由主笔把用户那句意见拆成条目、**落进 meta 与账本**。
      // 为什么机器不自己拆：拆条是自然语言活（哪一段算一条意见只有读得懂的人判得了）；机器能做的是
      // 把「这一段是不是原文里连续的一段」验掉 ⇒ 编造／改写当场拒收，漏项由人看拆出来的条数。
      assertSessionOwned(project, sessionId)
      const meta = readMeta(project)
      if (meta === null) return reject(404, '项目不存在')
      const note = typeof meta.finalRedoNote === 'string' ? meta.finalRedoNote : ''
      if (note.trim() === '') {
        return reject(409, '现在没有要逐条交代的驳回意见：等用户在最后检查结果卡上点「不满意」并写下意见之后再来')
      }
      const problem = finalRedoItemsProblem(note, body.redoItems)
      if (problem !== null) return reject(400, problem)
      const items = normalizeFinalRedoItems(body.redoItems)
      updateMeta(project, (state) => {
        state.finalRedoItems = items
        // 重拆 ⇒ 上一份去向对不上新编号了，一并作废（重新交工时按新条目集逐条交代）。
        delete state.finalRedoCheck
      })
      appendEvent(project, 'textbook/hint', {
        text: `🧾 你上一轮的意见已拆成 ${items.length} 条，重新交工时逐条交代去向：`
          + items.map((item) => `第 ${item.index} 条「${clipQuote(item.quote)}」`).join('；'),
        finalRedoItems: items,
      })
      return accept({ project, items })
    }
    case 'skip-step': {
      // ── 2026-10 走查修复那一轮③ · 「跳过的口子」────────────────────────────────────────
      // **定义一句话：跳过 ＝ 把验货推迟并记账，不是取消验货。**
      //
      // 它与既有四类豁免（`gate-skip` / `audit-skip` / `progress-skip` / `other`）**不是一回事**：
      // 那四类经 `waived()` 读 `meta.waivers`，是**取消该检查**（那一行下游变成 `ok:true` ＋
      // 「你已同意：…」）；这一格读写的都是 `meta.skippedSteps`，被跳过的那一关在机器验货面上
      // 是**独立第三态**（`state:'skipped'`：`ok` 不是 true ⇒ 下游仍看到「未验」）。
      // ⛔ **不许把两者实现成同一条通路**——所以这里一个 `meta.waivers` 的写点都没有。
      //
      // 出口的**位置**是关卡层（拍板卡那一层），不是活性行那颗按钮的第二个含义、
      // 也不是那一屏的第二颗按钮（「这一屏只留一个出口」那条维持）。
      assertSessionOwned(project, sessionId)
      const current = foldGate(project)
      if (current === null || current.status !== 'awaiting') {
        return reject(409, `现在没有等你拍板的方案（${current === null ? '这一关还没有提案' : `当前是 ${current.gate} v${current.version} ${current.status}`}）`)
      }
      const step = `gate-${current.gate}`
      const label = gateHuman(current.gate)
      // 「补验落在哪一步」：不编一个时间，只写**落在哪一步**（可执行的那一步）。
      // ⚠️ 这句话**只属于 `by:'user'` 这一档**（用户自己跳的、之后还能回到这一关补拍）。
      // AFK 代拍跳过的那一关不写 `makeupAt`（`afk-takeover.markUnverified`），因为它不占焦点区、
      // 拍板卡不会为它挂补拍键；真要补验的写点另开票
      // （⛔ 本轮不实现）。
      const makeupAt = '交付前的最后检查认可那一刻——在拍板卡上把这一关补拍一次即可'
      const record = {
        step,
        label,
        at: Date.now(),
        // 谁跳的：**用户**。这个动作 `agentCallable: false`（见 `contract-actions.js`），
        // 所以账上这句是机器保证的，不是 AI 的自述。
        by: 'user',
        // 那一关的验货结论＝**未知**（不是通过）——这一格是第三态的全部意义所在。
        verdict: 'unknown',
        makeupAt,
      }
      updateMeta(project, (state) => {
        state.skippedSteps = [...(state.skippedSteps ?? []).filter((s) => s?.step !== step), record]
        state.pendingStage = null
        state.pendingGate = null
        state.status = 'running'
      })
      // 复用**既有**通道（`textbook/hint`），⛔ 不新开事件类型（ADR-0009「三件事都不许另开通道」）。
      // 四件齐：谁跳的（`skip.by`）／跳的是哪一步（`skip.step`＋人话 `label`）／
      // 结论＝未知（`skip.verdict`）／补验落在哪一步（`skip.makeupAt`）。
      appendEvent(project, 'textbook/hint', {
        text: `⏭ 你跳过了「${label}」：这一关的验货结论＝未知（不是通过），补验落在${makeupAt}；`
          + '交付与最后检查的清单里会逐条列着它，不会被算进「已通过」。',
        skip: record,
      })
      // 兑现这一次等待（与 `gate-decide` 同一条兑现口径）：状态机醒来后按 `stepSkipped` 越过这一关，
      // 而**不会**把它记成通过（`gateApproved` 读的是 `approved === true` 的决策事件）。
      if (resolveGateDecision(project, current.gate, current.version) === false) void kick(ctx, project)
      return accept({ project, skip: record })
    }
    case 'rollback': {
      assertSessionOwned(project, sessionId)
      const { snapshot } = body
      const seq = Number(snapshot)
      if (!Number.isSafeInteger(seq) || seq < 0) {
        return reject(400, 'rollback 需要合法的 snapshot 序号')
      }
      writeSnapshot(project, `回退到快照 ${seq} 之前`)
      // 把「谁点的、为什么」一起交给回退事件（`body.note` 可选；
      // 工作台通道带 `humanEvent` ⇒ human，AI 通道 ⇒ agent）。
      const rollbackNote = textField(body.note ?? body.reason, GATE_NOTE_MAX)
      const event = restoreSnapshot(project, seq, { by: humanEvent === null || humanEvent === undefined ? 'agent' : 'human', note: rollbackNote })
      // 回退后清掉交办标记，让状态机根据账本重新推导（文件产物保留，由验货逻辑复用）。
      // 注意走 updateMeta：账本刚被 rollbackLedger 截短、账高已回到笔数，这里不许再整份写回。
      updateMeta(project, (meta) => {
        delete meta.pendingStage
        delete meta.pendingGate
        delete meta.wakeToken
        meta.status = 'running'
      })
      // 回退若把书带回了阶段 6（final 段），同样新开一期；回退到更早阶段时 `openCheckingPeriod`
      // 自己按阶段 6 守卫空转。
      openCheckingPeriod(project)
      void kick(ctx, project)
      return accept({ project, event })
    }
  }
})
