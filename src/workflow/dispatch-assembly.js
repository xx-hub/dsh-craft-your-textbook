/**
 * 派单正文的**机器代填**（ADR-0030 决策 4 的延续）。
 *
 * ## 它做什么／不做什么（这一段就是本模块的边界，别在别处另写一句）
 *
 * - **做**：把「九份派发模板 ＋ 终检那一节方法论文档」当**形状的唯一出处**读进来，把模板里的
 *   `{{占位符}}` 按本书的实际值填掉，再在前面挂一节**机器代填的本书实际值**（章号／标题／目标字数／
 *   本章知识点清单／落盘路径／该读与该产出的登记行／主笔的一句叮嘱）。填好的整份 prompt 直接交给
 *   子代理——主笔的入参从此降到「哪一档 ＋ 章号（或材料号／分路号）＋ 一句叮嘱」。
 * - **不做**：**不产判断**（叮嘱那一行是主笔的原话，机器一个字符不改），**不抄第二份骨架**
 *   （模板正文逐字进 prompt；本模块里没有一句模板的散文），**不落盘、不发子代理**（那两件归动作层）。
 *
 * ## 病与先例
 *
 * 实测（`.scratch/context-budget/evidence/ctx-audit-live-*.json`）：主笔把整份派单自己写进 `subagent`
 * 工具入参，两本书分别 **74,041 字符（8.06%）／73,930 字符（4.84%）**，24／32 次；宿主剪枝器
 * `pruneSession()` 只遍历 `tool/result`，`tool/call` 入参**一个字都不剪**（单条 2–5.7K 全在 8192
 * 阈值之下）⇒ 这一栏是**整场永久占位**。而它是**搬运不是判断**：模板自己就写着
 * 「填好的 dispatch ＝ 模板 ＋ 实际值」。
 *
 * 先例是当时的 `final-audit-summary.js` 与当时的 `knowledge-map-assembly.js`：
 * 纯函数、同输入同输出、判据与拼装**共用同一段**（不另写一份「相似的量法」）。
 *
 * ## 这一层只断接线与形状（判据声称的强度＝实现强度）
 *
 * {@link judgeDispatchPrompt} 断的是「这份 prompt 是不是那份模板 ＋ 那批值的确定函数」：
 * 模板里必须有的锚一个不少、占位符一个不剩、值块在里面且只有一份、本章的值逐字在内、
 * 同一 `(rel, 节集合)` 切片至多一份。它**不证**子代理拿到之后产出的质量（真机层，ADR-0005），
 * 也不证「主笔真读了回灌」。
 *
 * ⚠️ **判定只有一处**（ADR-0057 决策 3）：{@link assembleDispatchPrompt}
 * 拼完就调这个判定函数，非空即抛 `DispatchShapeError`（消息由**全量** problems 拼）。⛔ 别在拼装期
 * 再手写一段「先断锚」——那会让测试守的尺子与生产守的尺子分家（本期之前就是这个形状）。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里（`AGENTS.md` 窄处纪律）
 *
 * ① **锚（`anchors`）是逐字的字符串表**：它只能证明「这些句子还在模板里」，证明不了「模板没有
 *    在别处被悄悄改弱」——判据强度＝「这几段在场」。
 * ② **能填的值只有 `dispatchValues()` 列出的那几样**：模板里新增一个机器不认识的占位符 ⇒
 *    {@link assembleDispatchPrompt} 响着失败（不静默给半份骨架），不会自动变出一个值来。
 * ②b **逐章那四档还多一样必填的当值**（当时的 `boundary`：
 *    读者边界那一份现算读数，见 `reader-boundary.js` 的 `BOUNDARY_DISPATCH_KINDS`）——它与
 *    `graphInputs`／`edgeLedger` 同一条纪律（读盘在调用方、缺了响着失败），**不在**模板的占位符里：
 *    它渲染进值块那一格「本章不许写什么」。
 * ②c **「这一档要哪几位读盘结果」有一处声明**：`DISPATCH_SPECS[kind].inputs`
 *    ——动作层按它读盘、`dispatchValues()` 按它点名（缺了当场抛）。⚠️ 我是从**声明面**导出的判据：
 *    若某档在别处**又**读了一样声明里没有的值，这里看不出来（见 `AGENTS.md` 的窄处一节）。
 * ②d **写作面两档另要 `coverage`**：唯一读侧入口 `readCoverageCollection()`
 *    的 `live`／`effective` 当值传进来，用来把「本章知识点清单」派生成「本书要写的」那一份。
 *    派生只走 `domain-rules.effectiveChapterPoints`（⛔ 本模块不写第二套减法）。
 * ③ **`final-check` 的形状出处是方法论文档的一节**（`### 终检分查`），不是独立模板文件——
 *    口径依据是 `audit-and-testing.md §九` 那张逐类一档表自己把「终检分查」的派发模板写成
 *    「本文件 §10.b」（该表六行里唯一一行没有独立文件的）。
 */
import {
  MATERIAL_JUDGMENT_REL,
  MATERIAL_SURVEY_HEAD_CHARS,
  SPEC_ROWS,
  auditRel,
  chapterRel,
  chapterShardRel,
  chapterWordsFloor,
  convertedSourceRel,
  effectiveChapterPoints,
  goldChapterNo,
  knowledgeShardRel,
  okMaterialShards,
  productFamilyPath,
  productFamilyPathFor,
  readingRel,
  READER_QUESTIONNAIRE_INTENT_REL,
  READER_QUESTIONNAIRE_RETURNED_REL,
  READER_QUESTIONNAIRE_TEXT_REL,
  READER_QUESTIONNAIRE_VERDICT_REL,
} from '../domain-rules.js'
// 知识点图审校那一档的值块里有一段**机器现算的注意力清单**
// （两条软读数 ＋ 把握档排序）——渲染只住一处（`knowledge-graph-review.js`），本模块只把它拼进值块。
// ⚠️ 那个模块**不碰盘**（读盘那半在动作层：`readGraphReviewTarget`，见 `actions/chapters.js`），
// 所以「本模块不落盘、不发子代理、同输入同输出」这条纪律不变。
import { graphReviewValueLines } from './knowledge-graph-review.js'
// 跨章审计那一档的**条数对账句**只有一处出处（`cross-audit.js`，
// 它自己又走 `cross-audit-ledger.js` 的 `ledgerCountsClause()`）——⛔ 不在这里另拼一份措辞。
import { ledgerClaimLine } from './cross-audit.js'
// 写作面两个**既有槽**的「知识链」（本章每个 `points` 的 `prereq`
// 上游闭包 ＋ 直接后继 ＋ 位置索引）——渲染只住一处（`knowledge-graph-chain.js`）。
// ⚠️ 那个模块的**计算面**是纯函数（不读时钟、不写随机数、不碰盘）；读图那一步在**调用方**
// （`readKnowledgeChainGraph()`，见 `actions/chapters.js`）——本模块只把读出来的两样当值传进纯函数。
import { CHAIN_SECTION_HEADING, knowledgeChainFeed } from './knowledge-graph-chain.js'
// 写卷那一档的值块里那一段**机器已选好的条目清单**
// （逐片逐条 ＋ 三条字数上限 ＋ 「本卷合计 N 条」）——渲染只住一处（`questionnaire-author.js`）；
// 读合并件与取条那一步在动作层，⛔ 本模块不碰盘。
import { questionnaireAuthorValueLines } from './questionnaire-author.js'
// 读卷那一档的值块（三件注入的落点与读数 ＋ 交工形状）——
// 渲染只住一处（`questionnaire-analyze.js`）；重建「当初写卷那份派单提示词原文」那一步在动作层
// （它要读模板），⛔ 本模块不碰盘。
import { questionnaireAnalyzeValueLines, questionnaireAnalyzeInjectionReading } from './questionnaire-analyze.js'
// **读者边界那一份现算的派生视图**那一格
//（四份逐章派单正文里的「本章不许写什么」）。渲染只住一处（`reader-boundary.js`），
// 本模块只把它拼进值块——读盘那半在动作层（`readReaderBoundary()`），⛔ 本模块不碰盘。
import { BOUNDARY_DISPATCH_KINDS, STYLE_SPEC_BOUNDARY_INSTRUCTION, readerBoundaryDispatchLines } from './reader-boundary.js'
// 期二实施：「没选体式」那一格填的那句固定兜底话**只有一处出处**（`src/form-asset.js`
// 的 `FORM_GUIDE_FALLBACK_TEXT`，与体式的机器面解析器同一份纯叶子）——本模块⛔ 不另写一份中文，
// 判据也按那一份逐字比（两句不同的话机器发现不了）。
// `FORM_GUIDE_HEADING`：去重判据要认「体式写法指引」那一节的名字——
// 节名也只有一处出处，与体式的加载期校验同一份纯叶子（⛔ 不在这里手写 `'## 写法指引'`）。
import { FORM_GUIDE_FALLBACK_TEXT, FORM_GUIDE_HEADING } from '../form-asset.js'
import { contract } from './engine/paths.js'
// 路线默认出口只有一处（ADR-0066）：缺 `meta.route` 时落到 `DEFAULT_ROUTE`（人读）。
import { routeOf } from './route-default.js'
import {
  SELECTION_RECORD_REL,
  excerptPickContractJson,
  excerptPickContractLine,
  selectionAxisLineOf,
  selectionOf,
} from './selection-axis.js'
// 第 14 档 `pattern-select` 的**卡面解析与判据常量**都只住各自那一处——
// 卡正文怎么读走 `format-spec.js` 的 `cardFaceOf()`（与章节形态渲染同一个解析器），
// 覆盖底线／预算／输出契约的字段名走 `composition.js` 的常量（与组合校验同一份）。
// ⛔ 本模块不另写一套解析或判据：这一档的「候选清单」只是把卡面里的两句摘出来。
import {
  CARD_PROBLEM_HEADING,
  CARD_WHEN_HEADING,
  CHAPTER_FORM_BLOCK_MAX_CHARS,
  CHAPTER_FORM_MAX_BLOCKS,
  cardContentHash,
  cardFaceOf,
} from './format-spec.js'
import {
  COMPOSITION_BOARDS_CELL,
  COMPOSITION_BOOK_WAIVED_LINES,
  COMPOSITION_CARD_HASH_CELL,
  COMPOSITION_PER_CHAPTER_CELL,
  COMPOSITION_REJECTED_CELL,
  compositionRequiredLinesForRoute,
} from './composition.js'
/** 派单路径里的章正文按**这本书的签名**给（老书老名／新书新名）。 */
const chapterRelFor = (projectId, n) => {
	if (typeof projectId !== 'string' || projectId === '') return chapterRel(n, 'legacy')
	try {
		return chapterRel(n, contract(projectId) ?? 'legacy')
	} catch {
		// 纯函数夹具（`dispatchValues` 的样张没有注册书夹）⇒ 沿保守那一档：老名。
		return chapterRel(n, 'legacy')
	}
}


// ── 形状出处（九份模板文件 ＋ 终检那一节）────────────────────────────────────
//
// 路径**逐字取自 `src/domain-rules.js` 的两张清单**（九份模板与 `audit-and-testing.md` 是
// `SPEC_ROWS` 的行；`写作规范`／`章节安排`／… 那几份共用文档是产物行，走 `productFamilyPath`）
// ——**不在这里手写第二份路径清单**（手抄的那份会漂）。
//
// ⚠️ 传进来的 `rel` 是**资源根相对的完整路径**，清单行必须与它**逐字相等**
//（`resources/` ＋ rel）——**不用 basename ＋ `endsWith` 那种宽松匹配**：清单里
// `writing-agent-prompt.md` 与 `gold-writing-agent-prompt.md` 是后缀关系、gold 行还排在前面，
// 宽松匹配会把写作那一档匹配到执笔那一行（落地时真撞过；那次之所以响，是因为返回值改成了
// 「取清单行自己的 path」，宽松键才露出马脚）。
// 返回值取的是**清单行自己那个 `path`** 剥掉 `resources/` 前缀（不是把入参原样还回去）。

/** 九份模板／方法论文档在清单里的资源根相对 rel（**一条**查找口径，两处都走它）。 */
function manifestRel(rel) {
  const prefix = 'resources/'
  const wanted = `${prefix}${rel}`
  const row = SPEC_ROWS.find((candidate) => candidate.path === wanted)
  if (row === undefined) throw new Error(`产物清单里没有 ${rel} 这一行——形状出处读不出来`)
  // 清单行的 `path` 是仓内路径（带 `resources/`）；读口要的是资源根相对的那一段。
  return row.path.slice(prefix.length)
}

/** 九份派发模板的 rel（**逐字**是清单里那九行；查找键用完整 rel，见上面的 ⚠️）。 */
const templateRel = manifestRel

/** `audit-and-testing.md` 的 rel（终检那一档的形状出处是它的 §十）。 */
const AUDIT_DOC_REL = manifestRel('references/audit-and-testing.md')
/** 不变量原文的 rel（第 14 档「选择规则」里 I1–I6／H1–H2 的出处；`SPEC_ROWS` 里那一行）。 */
const INVARIANTS_REL = manifestRel('references/invariants.md')

/** 模式卡的资源根相对目录（卡 id 就是它下面的相对路径；候选清单逐条给路径）。 */
const PATTERN_CARDS_DIR_REL = 'references/patterns/'

/**
 * 第 14 档输出契约的字段名（`spec.md` D3／D4）。
 *
 * ⚠️ **从 `composition.js` 的常量派生**：那四个就是 `compositionProblems()` 读的格子
 * （`values.boards`／`perChapter`／`rejected`／`cardHash`），⛔ 不在这里另写一份并列清单。
 */
export const PATTERN_SELECT_CONTRACT_KEYS = Object.freeze([
  COMPOSITION_BOARDS_CELL,
  COMPOSITION_PER_CHAPTER_CELL,
  COMPOSITION_REJECTED_CELL,
  COMPOSITION_CARD_HASH_CELL,
])

/**
 * 输出契约的 JSON 骨架（模板槽 `{{输出契约JSON}}` 的当值）。
 *
 * 字段名逐字来自上面那四个常量；值是**占位示例**，由选卡小助手按本书替换。
 */
export function patternSelectContractJson() {
  return JSON.stringify({
    [COMPOSITION_BOARDS_CELL]: ['<卡 id>'],
    [COMPOSITION_PER_CHAPTER_CELL]: { '<章名>': ['<卡 id>'] },
    [COMPOSITION_REJECTED_CELL]: { '<没选的卡 id>': '一句非空理由' },
    [COMPOSITION_CARD_HASH_CELL]: { '<入选卡 id>': '<候选清单给的 hash>' },
  }, null, 2)
}
/** 终检分查那一节的标题（逐字；`pickSections` 按层级切到下一个同级或更高级标题）。 */
export const FINAL_CHECK_SECTION = '### 终检分查（每一路）：报告形状与预算'

/** 九份模板共用的那一节（登记表口径）——派发面走同一张表那句话的住处。 */
const REGISTRY_SECTION = '## 登记表口径（派发时随活一起给你，不靠主笔措辞）'

/**
 * 12 份子代理模板的**公共头**（ADR-0061 决策 10）。
 *
 * 并发上限与登记表口径是每份模板都付一遍的同一段话：从模板里删掉，由
 * {@link assembleDispatchPrompt} 在拼装那一刻统一前置。模板里不再各抄一份
 * ⇒ 改一处、12 档一起变；模板只留「这一档自己那段」。
 *
 * ⚠️ **只对 `subagent-prompts/` 那族模板生效**；终检那一档的形状出处是
 * `audit-and-testing.md` 的一节，不走这里（它的锚也不含登记表口径）。
 * ⚠️ **那一轮复核**：`writing`／`audit` 两份已删掉自带的登记表口径，和其他
 * 模板一样走这一头；`commonHeadFor()` 的「模板自己带着就不前置」那一支仍保留——它是防「同一段话
 * 拼两遍」的幂等守卫，不是给哪两份留的迁移口。判据：`test-agent-dispatch.mjs` 断两份拼装件里
 * 「登记表口径」恰好一遍。
 */
export const COMMON_HEAD = Object.freeze([
  '> ⚠️ **并发上限（硬约束）**：你要是把活再拆给下级助手，一次最多派 `maxConcurrentSubagents` 路（默认 5）；到上限就等一个回来再派下一路。',
  '',
  REGISTRY_SECTION,
  '',
  '主笔派活时会随 prompt 给你**两行清单**，它们来自这本书的产物登记表，不是主笔临时写的措辞：',
  '',
  '- **你该读的登记行** —— 每行一句「这份管什么／什么时候要」＋ 一个精确路径。你只读这几行指向的东西。',
  '- **你该产出的登记行** —— 每行一个落盘点（角色 ＋ 路径）。**你的产出必须落在这些路径上**，别的路径不算交工。',
  '',
  '- 工具纪律：文件 I/O 用 read／write／edit／glob／grep，不用 shell 读写搜文件；工具纪律与回灌形状的单一事实源是 `resources/references/audit-and-testing.md §九`。',
].join('\n'))

/** 这一档的形状出处要不要机器前置公共头（模板自己还带着登记表口径时不前置）。 */
function commonHeadFor(spec, shapeText) {
  if (!String(spec.shapeRel).startsWith('references/subagent-prompts/')) return ''
  if (String(shapeText).trim() === '') return ''
  if (String(shapeText).includes(REGISTRY_SECTION)) return ''
  return COMMON_HEAD
}

/**
 * **可选槽**的哨兵值：值等于它 ⇒ 模板里含有该占位符的**那一整行**
 * 从派单里去掉（`fillSlots()` 实现）。不是 `null`、不是空串——那两个在填槽语义里分别是「没给」
 * 与「给了空值」，都**必须响亮失败**（半份骨架不许静默）。
 *
 * ⚠️ 为什么需要它：写作面那两档的「本章章节形态」是**增量**——只有带组合（07）的书才有；
 * 老书（无 07）那份模板必须逐字保持原形（`spec.md`「老书…派单形状不变」）。
 */
export const DISPATCH_SLOT_ABSENT = Symbol('dispatch-slot-absent')

/**
 * `alignment` 那一档的「你该产出的登记行」。
 *
 * 它**不照搬这一步（explore）那张产物表**：表里那两份（细目与知识地图分片）是**精读**那一档的落点，
 * 对齐小助手一个都不写（它的结论随回灌带回、由主笔当书级参数交工）。照搬＝机器对小助手说一句假话，
 * 而「该产出的登记行」这一行的全部意义就是它不撒谎。⚠️ 这一档**不落盘**是有意的（spec §3：
 * 书级那一份走主笔交工参数，⛔ 不另落一份），不是「忘了给它一个落点」。
 */
const ALIGNMENT_PRODUCE_NOTE = '（这一档不落盘：你的结论随最终回复带回，由主笔在 stage-submit(explore) 当书级参数交工——细目与知识地图分片是精读那一档的落点，不是你的）'

/**
 * `graph-review` 那一档的「你该产出的登记行」。
 *
 * 与 `alignment` 同一条理由、同一个口径：这一档**不落盘**。照搬这一步（outline）那张产物表
 * 会把「章节骨架」说成它的落点＝机器对小助手说一句假话。⚠️ 它带回的是**条目级清单**，
 * 由主笔与用户读（机器一个字都不解析），所以这一行不写任何路径。
 */
/**
 * `excerpt-pick` 那一档的「你该产出的登记行」：**子助手不写书夹**——它只回交严格 JSON，
 * 由机器校验后落 `工作区/选材.json`（写文件只归机器）。
 */
const EXCERPT_PICK_PRODUCE_NOTE = '（这一档不直接落盘：你只回交严格 JSON（候选簇＋选中簇 id），由机器校验后原子落 工作区/选材.json——⛔ 别自己写书夹里的任何文件，也⛔ 不改知识点图或人的剔除件）'

const GRAPH_REVIEW_PRODUCE_NOTE = '（这一档不落盘：你交回的是一份**条目级清单**（点名到卡），随最终回复带回即可——章节骨架与知识地图都不是你的落点，⛔ 也别往书夹里写文件）'

/**
 * `questionnaire-author` 那一档的「你该产出的登记行」。
 *
 * 它**不是**不落盘：这一档确实交两份文件（题面 JSON ＋ 意图 `.md`），路径逐字取自 `domain-rules`
 * 的唯一出处。⚠️ 不照搬这一步（goal）那张产物表：那是站 3 的目标件，不是它的落点——照搬就是让机器
 * 对小助手说一句假话。
 */
const QUESTIONNAIRE_AUTHOR_PRODUCE_NOTE = `${READER_QUESTIONNAIRE_TEXT_REL}（题面 JSON）与 ${READER_QUESTIONNAIRE_INTENT_REL}（意图件）——就这两份，⛔ 别往书夹里写别的文件`

/**
 * `questionnaire-analyze` 那一档的「你该产出的登记行」。
 *
 * ⚠️ 只一份（`工作区/问卷判断.json`）——**不是**剔除记录：那份记录只经主笔发既有的「图上意见」通路
 * 写（子助手调 `workbench_act` 会被归属闸拒，那是有意的）。
 */
const QUESTIONNAIRE_ANALYZE_PRODUCE_NOTE = `${READER_QUESTIONNAIRE_VERDICT_REL}（问卷判断 JSON）——就这一份，⛔ 别往书夹里写剔除记录（那一份只经主笔发 \`graph-opinion\` 写，你有自己的 sessionId，直调会被拒）`

/**
 * 这一档要哪几个**读盘结果当值**的输入（**唯一**一份「谁要哪几位」的声明）。
 *
 * ⚠️ **`boundary` 那一位从 `BOUNDARY_DISPATCH_KINDS` 派生，不在这里手写**（票面二选一里的第二种）。
 * 理由：那四份逐章派单的清单是 spec 口径（§4.2／§6.2 D）的一处既有声明，`reader-boundary.js` 自己的
 * 渲染与文档都引它，动作层的读盘也按它落地过；并进这张表就得把那份口径整段搬走（多一次搬迁、
 * 多一份「哪边才是真的」的悬案）。派生只是**只读映射**：一处声明、一处派生，⛔ 不产生第二份档名清单。
 * 代价如实写：`dispatch-assembly.js` 因此仍要 import `BOUNDARY_DISPATCH_KINDS`（在 `reader-boundary.js`
 * 里改那四档名字，这里跟随，不会漂）。
 *
 * ⚠️ 次序**就是点名次序**：{@link dispatchValues} 按这个数组逐个查「给了没有」，第一个缺的就点它
 * ——今天的次序是「这一档自己那一位在前、`boundary` 在后」（与那一轮落地时的形状逐字相同）。
 *
 * @param {string} kind 这一档的 kind（只用来判 `boundary` 那一位是否派生进来）
 * @param {...string} own 这一档**自己**要的输入名（取值域＝动作层 `DISPATCH_INPUT_READERS` 的键面；
 *   `test-agent-dispatch.mjs` ⑥-A／⑥-B 两面都断）
 * @returns {readonly string[]} 冻结的输入名数组
 */
function dispatchInputs(kind, ...own) {
  const declared = [...own]
  if (BOUNDARY_DISPATCH_KINDS.includes(kind)) declared.push('boundary')
  return Object.freeze(declared)
}

/**
 * 一派一档的形状说明（**唯一**一份：动作层、拼装、判据都读它）。
 *
 * `stage` 是这一档派单**属于哪一段工序**：动作层据此要求「只在领到这一段任务时派」——
 * 每档的值本来就来自那一段的 `brief`（章级的值在 `chapters`、范例章的值在 `gold`……），
 * 拿错一段的 brief 就是把别的工序的值填进这一档。
 *
 * `inputs` 是这一档**要哪几位读盘结果当值**：⛔ 本模块不读盘，读在调用方；
 * 这一格是「谁要哪几位」的唯一声明——动作层按它读、{@link dispatchValues} 按它点名。
 */
/** 选材判簇那一档的 kind（动作层/测试与表共用一份字面量）。 */
export const EXCERPT_PICK_KIND = 'excerpt-pick'

export const DISPATCH_SPECS = Object.freeze({
  writing: Object.freeze({
    kind: 'writing',
    label: '铺章写作',
    stage: 'chapters',
    // 站的身份（选择器 `selectPacks()` 要「站 {kind, agent}」）。
    // ⚠️ 只有本轮接上的两档填它；别的档接包时同批补这里，⛔ 不在调用点另抄一份「哪档对哪个 agent」。
    agent: 'writer',
    // 知识链那一格（当时的图）＋「本章要写哪些点」那一份（`readCoverageCollection`
    // 的 `live`／`effective`）＋「本章不许写什么」那一格＋「这份骨架自己的写法指引」
    // （读 `values.form` 指的体式的那一节）——四位都要读盘，缺任一位就响。
    // 那一轮（`spec.md` D9／D10）：本章章节形态切片与版本 hash——三档里只有写作面
    // 这两档要它（审计面不照组合写正文）。读盘在动作层（`chapterFormDispatchReading`），
    // 老书读到的是 `{available:false}`（不是 null）⇒ 那一格整行不出现。
    inputs: dispatchInputs('writing', 'graphInputs', 'coverage', 'formGuide', 'packLaws', 'styleSample', 'chapterForm'),
    // 那一轮复核：「这一档的小助手落分片」只有一个声明点——自动拼章钩子
    // （`ASSEMBLY_WATCH_KINDS`）与样例形状闸都从这里派生，⛔ 不在动作层另写 `writing || gold-writing`。
    writesShards: true,
    shapeRel: templateRel('references/subagent-prompts/writing-agent-prompt.md'),
    // 这一档的模板有占位符，「抽掉哪一段 ⇒ 报断线」的锚取四段承重的——第四段是当时的知识链那一节：
    // 抽掉它，`{{本章知识链位置说明}}` 就不在形状里了，图会静默地不上路。
    // 再加一条**完成条件**锚（`**完工回报契约**`）——05 的第二轮真跑里，
    // 执笔小助手能 4 分 37 秒落分片，靠的就是「写到哪、回报到什么形状」这条完工条件；它要是被
    // 悄悄删掉，prompt 仍能拼出来，但小助手拿不到「什么时候算写完」。
    anchors: Object.freeze([REGISTRY_SECTION, '## 必带内容（按顺序）', '## 章正文不归你写：你只落分片（机器拼）', CHAIN_SECTION_HEADING, '**完工回报契约**：']),
  }),
  'gold-writing': Object.freeze({
    kind: 'gold-writing',
    label: '范例章执笔',
    stage: 'gold',
    agent: 'writer',
    // 与 writing 同面：范例章也写正文，清单同样只许取「本书要写的」那一份（⛔ 不各自过滤）。
    // 范例章那一档同样带「这份骨架自己的写法指引」——它在书里
    // 是第一份成品，写法指引先给它，后面各章照它写的形状。
    inputs: dispatchInputs('gold-writing', 'graphInputs', 'coverage', 'formGuide', 'packLaws', 'styleSample', 'chapterForm'),
    // 与 writing 同一条标记：两档的小助手都落分片，自动拼章与样例形状闸都按它派生。
    writesShards: true,
    shapeRel: templateRel('references/subagent-prompts/gold-writing-agent-prompt.md'),
    anchors: Object.freeze([REGISTRY_SECTION, '## 对象与输入', '## 样式样例与范例章', '## 写作规范十九项契约', CHAIN_SECTION_HEADING]),
  }),
  audit: Object.freeze({
    kind: 'audit',
    label: '章级审计',
    stage: 'chapters',
    // 站的身份（选择器 `selectPacks()` 要「站 {kind, agent}」）。
    // 审计三档都拿 `auditor`——与体裁包机器面 `agents` 里的那一位同名。
    agent: 'auditor',
    // `formGuide` 是**提示词包＋体裁判据**的同一个读点（选中体裁的 `## 铁律` 与判据模板）。
    // ⚠️ 它排在 `boundary` **之后**（`dispatchInputs()` 派生出来的），保持既有缺件点名的次序：
    // 审计这一档先点「本章不许写什么」那一位，再点体裁判据这一位。
    // `auditRound` 是本轮／上限与两块交接材料（上一轮 findings 含状态、
    // 本轮正文 diff）。读盘在动作层（`chapter-audit-rounds.js` 的 `readAuditRoundInput()`），本模块仍不碰盘。
    inputs: Object.freeze([...dispatchInputs('audit'), 'formGuide', 'packLaws', 'auditRound']),
    shapeRel: templateRel('references/subagent-prompts/audit-agent-prompt.md'),
    // 再加一条**完成条件**锚（「完整报告落盘 ……」那一项）——审计小助手
    // 必须自己把严格 JSON 落到 `工作区/audit-NN.md`，而不是回一篇聊天报告；05 真跑里机器按章验货
    // 读的就是这份落盘件。锚在，prompt 才拆不掉「交什么、交给谁」。
    anchors: Object.freeze([REGISTRY_SECTION, '## 必带内容', '## 审计要求', '5. **完整报告落盘']),
    // 自那一轮（2026-12-04）起，**这一档就是铺章那一跳的正常路由**：主笔用
    // `workbench_act(action=agent-assign, dispatchKind=audit, chapter=N)` 派，机器按这份模板代填。
    // 从那一轮起模板是这一档形状的**唯一出处**（编排脚本骨架与 fallback 一起退役）；
    // 这一档也仍是「重审／直派一个章级审计小助手」的**唯一**口子，是九份模板各自成档的完整性
    // （少一档，`dispatchKinds` 就不再等于「九份模板 ＋ 终检」）。⛔ 别为了「消灭空闲档」删它。
  }),
  'gold-audit': Object.freeze({
    kind: 'gold-audit',
    label: '范例章审计',
    stage: 'gold',
    agent: 'auditor',
    // ⚠️ 这一档**不要**读者边界那一格（`BOUNDARY_DISPATCH_KINDS` 点名的是那四份，不含它）——
    // 声明由那张表派生，所以这里一个字都不写：写一个 `'boundary'` 才是第二份清单。
    inputs: dispatchInputs('gold-audit', 'formGuide', 'packLaws'),
    shapeRel: templateRel('references/subagent-prompts/gold-audit-prompt.md'),
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 对象与输入',
      '## 判什么（五项，逐项过）',
      '## 输出契约',
    ]),
  }),
  // 探查段开头那一趟**书级材料判定**（角色不再在上传那一刻猜）。
  // 它排在这里（`close-reading` **之前**）也是工序事实：判定小助手插在逐源精读之前（spec §4.2 的七格卡）。
  'material-survey': Object.freeze({
    kind: 'material-survey',
    label: '书级材料判定',
    stage: 'explore',
    // 读物（每份转换稿的路径 ＋ 有界读法）由调用点现读现给（`engine.materialSurveyInput`）。
    inputs: dispatchInputs('material-survey', 'survey'),
    shapeRel: templateRel('references/subagent-prompts/material-survey-prompt.md'),
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 你手上是什么',
      '## 判什么',
      '## 输出',
      '## 硬护栏',
    ]),
  }),
  'close-reading': Object.freeze({
    kind: 'close-reading',
    label: '源探查精读',
    stage: 'explore',
    // 这一档的值全在 `meta`／`brief` 里，没有读盘结果当值（`role` 那半也从 brief 来）。
    inputs: dispatchInputs('close-reading'),
    shapeRel: templateRel('references/subagent-prompts/close-reading-prompt.md'),
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 对象',
      '## 判什么',
      '## 输出',
      '## 硬护栏',
    ]),
  }),
  // **探索段内再派的一路**——精读把每份材料变成一片卡片之后，
  // 这一路读**全部**卡片，只下两件判断：跨材料的边 ＋「同一件事在几份材料里各出现一次」合并成一条。
  // ⚠️ 它**不是新阶段、不进 `ACT_STAGES`、不让用户多等一次异步**：`stage` 与精读同是 `explore`
  // （值也从那一段的 brief／meta 来，动作层「只在领到这一段任务时派」那条守卫口径不变）。
  // 它与 `close-reading` 的分工是**读者面**的分工，不是工序的分工（spec §1：交工者仍是主笔）。
  'alignment': Object.freeze({
    kind: 'alignment',
    label: '跨材料对齐',
    stage: 'explore',
    inputs: dispatchInputs('alignment'),
    shapeRel: templateRel('references/subagent-prompts/alignment-prompt.md'),
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 你手上是什么',
      '## 两件事',
      '## 输出',
      '## 硬护栏',
    ]),
  }),
  // **图的语义那一半的唯一读者**（spec §5 那两条软读数的去向、
  // §11 落地清单第 6 条那条接缝）。它读**全部卡片与边**（合并件那一份），按把握档排的注意力清单
  // 先复核「待核」、再全量扫一遍，判**卡的语义四类**（一卡一事／复述名字／容器卡／`testable` 可判）
  // **＋ 边的一类**（边的语义问题：方向三选一／该有前置而图上没有／看着像同一件事却不是 `alias`；
  // 那一轮），交一份**条目级清单**回灌
  // ——⛔ 不落盘、⛔ 不出「通过／不通过」结论键。
  // ⚠️ `stage: 'outline'` 不是随手挑的：合并件是**探索段交工那一刻**才由机器拼出来的
  //（`actions/chapters.js` 的 `stage-submit(explore)`），所以「第一轮结果出来后审一遍」最早
  // 只能落在**下一段**；而 outline 这一步的登记行里正好有 `工作区/knowledge-map.json`
  //（`STEP_INPUT_ROWS.outline`）⇒ 它是「值从哪来」这件事本身，不是额外限制。
  'graph-review': Object.freeze({
    kind: 'graph-review',
    label: '知识点图审校',
    stage: 'outline',
    // 这一档的值**全部**是调用方读盘现算出来的那一份（`readGraphReviewTarget(project)`）。
    inputs: dispatchInputs('graph-review', 'graphReview'),
    shapeRel: templateRel('references/subagent-prompts/graph-review-prompt.md'),
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 对象',
      '## 判什么（五类）',
      '## 输出',
      '## 硬护栏',
    ]),
  }),
  // **写卷**那一档。主笔在探查交工之后、发卷之前派这一路
  // 续接型小助手：它读合并件（⛔ 不读材料正文），交题面 JSON ＋ 意图 `.md`。
  // ⚠️ `stage: 'goal'` 不是随手挑的，理由与 `graph-review` 那一档同形：合并件是**探索段交工那一刻**
  // 才由机器拼出来的（`actions/chapters.js` 的 `stage-submit(explore)`），所以这一路最早只能落在
  // **下一段**；而 goal 这一步的登记行里正好有 `工作区/knowledge-map.json`（`STEP_INPUT_ROWS.goal`）
  // ⇒ 它是「值从哪来」这件事本身。⚠️ 题面没交回也**不阻塞发卷**（用户点「发问卷」照发今天的确定性版）。
  // ⚠️ 值里的条目清单**从合并件与取条规则现算**（`questionnaire-author.js` 的 `questionnaireAuthorSlices`），
  // 读盘那一步在调用方（`DISPATCH_INPUT_READERS.questionnaireAuthor`），本模块仍不碰盘。
  'questionnaire-author': Object.freeze({
    kind: 'questionnaire-author',
    label: '写读者问卷题面',
    stage: 'goal',
    inputs: dispatchInputs('questionnaire-author', 'questionnaireAuthor'),
    shapeRel: templateRel('references/subagent-prompts/questionnaire-author-prompt.md'),
    // 六个承重锚（票面逐字）：缺一个 `assembleDispatchPrompt` 就抛 `DispatchShapeError`。
    // ⚠️ 第一段是几份共用的「登记表口径」；中间四段是这一档自己的骨架（身份／读物／翻话法／硬约束），
    // 后两段是它交什么（意图件 ＋ 交工形状）。
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 对象',
      '## 步骤',
      '## 输出',
      '## 硬护栏',
      '四条硬约束：',
      '**做完的标志：**',
    ]),
  }),
  // **读卷**那一档。回卷件落盘之后，主笔先试冷恢复
  // `meta.questionnaireAgentId` 那一个子助手（`resumed`）；唤不醒就新起一路上下文干净的读卷子代理
  // （`rehydrated`），交办里把三件注入补齐（提示词原文可确定性重建／意图件／回卷件）。
  // ⚠️ `stage: 'goal'` 与写卷那一档同形：回卷件是**站 2 拍板之后**、站 3 那一趟才被读的，而站 3 的
  // 派单值就从那一段的 brief 来——否则「只在领到这一段任务时派」那道守卫会与本票的产品行为打架。
  // ⚠️ 值里的**三件注入**由调用方读盘／现算当值传进来（`DISPATCH_INPUT_READERS.questionnaireAnalyze`），
  // 本模块仍不碰盘。
  'questionnaire-analyze': Object.freeze({
    kind: 'questionnaire-analyze',
    label: '读读者情况问卷',
    stage: 'goal',
    inputs: dispatchInputs('questionnaire-analyze', 'questionnaireAnalyze'),
    shapeRel: templateRel('references/subagent-prompts/questionnaire-analyze-prompt.md'),
    // 四个承重锚（缺一个就抛 `DispatchShapeError`）：
    // ① 共用的登记表口径；② 身份与两档来历（冷恢复／干净重派——口径完全相同）；
    // ③ 交工形状（`drop` ／ `skip` 两条数组，那是唯一被机器验的东西）；④ 铁律（不改件、不补答、不代笔）。
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 对象',
      '## 判什么',
      '## 输出',
      '## 硬护栏',
    ]),
  }),
  // 那一轮（ADR-0061 决策 7）：**站 5 的样式样例**。用户在第 2 关拍板卡上选卡，
  // 机器把选中的卡与本章材料小节交给这一档，子 AI 写 `工作区/样式样例-vN.md`（600–1000 汉字），
  // 机器再按形状闸（长度／选中卡逐个在场／不抄源）验。⚠️ `stage: 'gate'` 不是随手挑的：选卡发生在
  // 第 2 关，值也只能从那一段的 brief／meta 来（动作层「只在领到这一段任务时派」那条守卫同一口径）。
  // ⚠️ 它**不落 `boundary`**（读者边界是逐章那四档的事），选卡与材料小节由 `styleSample` 一位当值给。
  'style-sample': Object.freeze({
    kind: 'style-sample',
    label: '样式样例',
    stage: 'gate',
    agent: 'planner',
    inputs: dispatchInputs('style-sample', 'styleSample'),
    shapeRel: templateRel('references/subagent-prompts/style-sample-prompt.md'),
    // 四段逐字是票面点名的形状；缺哪段样例就不成立（子 AI 拿不到「照着哪几张卡、写哪一节材料」）。
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 选中的卡',
      '## 本章材料小节',
      '## 写法约束',
      '## 完成条件',
    ]),
  }),
  'cross-audit': Object.freeze({
    kind: 'cross-audit',
    label: '跨章审计',
    stage: 'merge',
    agent: 'auditor',
    // 逐边清单＋「本章不许写什么」——两位都由调用方读盘现算。
    // `formGuide` 供 `{{提示词包}}` 与 `{{体裁判据}}`（这一站只给判据模板的**路径指针**）。
    inputs: Object.freeze([...dispatchInputs('cross-audit', 'edgeLedger'), 'formGuide', 'packLaws']),
    // 那一轮／ADR-0059 决策 1：**这一站的值块按站关闭**（数据开关，不是按 kind 写死）。
    // 原因逐字：模板填完 ＋ 值块会顶破 12,000；关掉值块后 12,000 不动，must 仍内联。
    valueBlock: false,
    shapeRel: templateRel('references/subagent-prompts/cross-audit-prompt.md'),
    anchors: Object.freeze([
      REGISTRY_SECTION,
      '## 输入（值块逐条给路径，从零读）',
      '## 五项（判定词与口径的唯一起处）',
      '## 报告形状（机器按它验，⛔ 别改词）',
    ]),
  }),
  'final-check': Object.freeze({
    kind: 'final-check',
    label: '最后检查分查',
    stage: 'final',
    // 站的 agent（终检分查的包选择靠它；体裁包机器面的 `agents` 里
    // 就写着 `checker`）。与其余有 `agent` 的档同一条纪律：⛔ 不在调用点另抄一份。
    agent: 'checker',
    // 值全在 brief 的分查范围里（`finalScopes`），没有读盘结果当值——
    // 从那一轮起多一位 `formGuide`：`{{提示词包}}` 与写作/审计三档**同一个读点**（同一份选中体裁的 `## 铁律`）。
    inputs: dispatchInputs('final-check', 'formGuide', 'packLaws'),
    shapeRel: AUDIT_DOC_REL,
    section: FINAL_CHECK_SECTION,
    anchors: Object.freeze([
      '#### 10.b 报告形状：结论 + 条目级点名 + 预算（防错条款）',
      '#### 10.h 提示词包：本书的写法铁律',
    ]),
  }),
  // 那一轮（`spec.md` D4／D5）：**第 14 档**——站 7 交工之后派一路选卡小助手，
  // 输入四份（本书约束／候选清单／选择规则／输出契约），只交 JSON、⛔ 不收散文。
  // ⚠️ `stage: 'outline'` 不是随手挑的：组合在站 7 定盘（D2），而`graph-review` 那一档的注释
  // 已经写明「值从哪一段来」的同一口径——这一档只在领到 outline 那一段任务时派。
  // ⚠️ 这一档**不落盘**：结论（四格 JSON）随最终回复带回，由主笔在 `stage-submit(outline)` 当
  // `values` 交工（D2）；它的「该产出的登记行」因此不能照搬这一步（outline）那张产物表。
  // ⚠️ 它**不是**「模式卡进主 AI 视野」的口子：`patterns/` 那族对主 AI 仍是 `never`（`SPEC_ROWS`
  // 的通配行），这一档拿到的只是候选清单里那两句＋机器面，卡正文的「已知陷阱」「变体」两节
  // 一个字都不进派单（`patternSelectCandidateLines()` 只摘 `cardFaceOf()` 的 `problem`／`when`）。
  'pattern-select': Object.freeze({
    kind: 'pattern-select',
    label: '选卡（章节形态）',
    stage: 'outline',
    // 值全部是调用方读盘现算的那一份（卡池正文 ＋ 这本书的体式）。读盘在调用方
    // （那一轮接线）；本模块不碰盘，没拿到就响。
    inputs: dispatchInputs('pattern-select', 'patternSelect'),
    shapeRel: templateRel('references/subagent-prompts/pattern-select-prompt.md'),
    // 五段承重锚：三份输入的节名 ＋ 输出契约那一节（改成散文就缺这一节）＋ 完工条件。
    anchors: Object.freeze([
      '**做完的标志：**',
      '## 一、本书约束',
      '## 二、候选清单',
      '## 三、选择规则',
      '## 四、输出契约（JSON，⛔ 不收散文）',
    ]),
  }),
  // 文海拾贝选材轴（ADR-0070 决策 1／7）：选材模式选了 excerpt 时，机器派的**选最高分簇**
  // 那一路。它读知识点图（路径与条数由值块注入），把知识点归成候选簇并选最高分的一簇，
  // 只回交严格 JSON；机器校验后才原子写 工作区/选材.json（子助手不写书夹）。
  // ⚠️ `stage: 'explore'` 与站 2 对齐：选材发生在知识点图那一屏（站 2 确认之前）——动作层
  // 对它在「站 2 确认之前」这一档放行（pendingStage 可能是 null，值从 meta＋读盘值来）。
  'excerpt-pick': Object.freeze({
    kind: 'excerpt-pick',
    label: '选材判簇（文海拾贝）',
    stage: 'explore',
    // 只读一份当值：知识点图路径与知识点数（读盘在调用方，拼装器不碰盘）。
    inputs: dispatchInputs('excerpt-pick', 'excerptPick'),
    shapeRel: templateRel('references/subagent-prompts/excerpt-pick-prompt.md'),
    anchors: Object.freeze([
      '## 对象',
      '## 判什么',
      '## 输出（严格 JSON，⛔ 不收散文）',
      '## 硬护栏',
    ]),
  }),
})

/** 这一档的形状说明；kind 认不出时返回 null（动作层据此回 400）。 */
export function dispatchKindSpec(kind) {
  return Object.prototype.hasOwnProperty.call(DISPATCH_SPECS, String(kind)) ? DISPATCH_SPECS[String(kind)] : null
}

/** 全部 kind（数据表顺序；错误文案与测试都用它，不另排一份）。 */
export function dispatchKinds() {
  return Object.freeze(Object.keys(DISPATCH_SPECS))
}

// ── 提示词包：选择、槽位、预算（ADR-0058 决策 3／ADR-0059 决策 1）──

/**
 * 没有选中任何提示词包时，`{{提示词包}}` 那一格填的**固定句**（`spec.md` §6 逐字）。
 *
 * ⚠️ 这句话只有一处出处：判据按它逐字比（两句不同的话机器发现不了）。⛔ 不是空串、⛔ 不是 `null`。
 */
export const PACK_EMPTY_SLOT_TEXT = '本书未选中提示词包：按本模板正文'

/** 槽里**一份包**的正文：一行 `why` ＋ `## 铁律` 整节（`## 例子` 不进派单）。 */
const packBlockOf = (candidate) => `- 为什么是这份包：${candidate.why}\n## 铁律\n${candidate.law}`

/** 值块里一条「未内联」的指针（票面逐字：「未内联，需要时读：路径」）。 */
const packPointerLineOf = (pointer) => `- 未内联，需要时读：\`${pointer.path}\`（${pointer.id}；${pointer.priority}）`

/**
 * 一份/一组提示词包的超限提示（⛔ 不截断、⛔ 不砍模板任务段——只有这一句拒发）。
 *
 * ⚠️ 这一档是**预算**：错误对象带 `reason='budget'`／`chars=reading.used`／`limit=reading.allowance`，
 * 调用方按**字段**认它（⛔ 不再从 message 文本里正则认；见 `dispatch-entry.js` 的失败分档）。
 */
const packOverflowError = (ids, reading) => {
  const error = new DispatchShapeError(
    `提示词包放不下：must 包${ids.length === 0 ? '（没有 must）' : `「${ids.join('、')}」`}与指针合计 ${reading.used} 字符，`
    + `超预算 ${reading.used - reading.allowance} 字符（本槽上限 ${reading.allowance}，已占 ${reading.occupied}/${PACK_PROMPT_MAX_CHARS}）。`
    + '⛔ 不截断，也不砍模板任务段——先把包铁律改短，或让 must 少一份；非 must 已按 priority 从低到高降为指针。',
  )
  error.reason = 'budget'
  error.chars = reading.used
  error.limit = reading.allowance
  return error
}

/** 新槽合计上限（`spec.md` §5.1：`min(4,000, 整份上限 − 已占)`）。 */
export const PACK_SLOT_MAX_CHARS = 4000
/**
 * 整份 prompt 的自定硬上限（`ADR-0059` 决策 1；不是宿主保证）。
 *
 * **12,000 → 24,000**。依据（可复算）：
 * · 真机 2026-12-02 那本 3 章书的 `writing` 派单实测 **19,700–20,066** 字符（`.scratch/afk/evidence/2026-12-02-rerun/index.md`），
 *   12,000 在真书上早就破了；
 * · 本仓判据夹具「3 章 × 每章 6 块章节形态 ＋ 6 个知识点/章」三章分别拼出
 *   **13,182／16,918／18,964** 字符（`test/test-audit-convergence.mjs` 的预算读数）；
 * ⇒ 取 24,000：比夹具最大一章大 5,036（约 27%），比真机最坏值大 3,934。⛔ 不是「不设上限」，
 * 只是把一条**已经挡掉真书正常形态**的线抬到够用；must 包仍不截断、超了仍拒发。
 */
export const PACK_PROMPT_MAX_CHARS = 24000
/** 「已占」之外留的呼吸量（分隔线、换行与判据面那几行；票面 `＋100`）。 */
export const PACK_BUDGET_SLACK_CHARS = 100
/**
 * **交办核心**的上限（`spec.md` §5.2：每站 ≤1 份、≤1,500 字符）。
 *
 * ⚠️ 量的是 `## 铁律` 整节的 **Unicode 码点**数（与试点壳 `[...rules].length` 同一把尺子）；
 * ⛔ 超了不截断——交办核心是 must，超限就响亮失败并点名那份包。
 */
export const BRIEF_PACK_CORE_MAX_CHARS = 1500
/**
 * **交办新增段**的自定上限（`ADR-0059` 决策 2 的 8,192）。
 *
 * ⚠️ **只量本票新增/拥有的交办正文**：`{task, outputs, gateTask?, promptPack}` 的
 * `JSON.stringify(...)` **UTF-8 字节数**。既有 `brief.methodology`／`hints`／`bookDirs` 不在这一格里
 * （它们保留原样，整份 `JSON.stringify(brief)` 的实测欠账见当时的 `## Answer` 与 08 收口）。
 * ⛔ 不是「整份 brief ≤8,192」——判据与测试都按这个名字说。
 */
export const BRIEF_INSTRUCTION_MAX_CHARS = 8192

/**
 * 没有体裁判据时 `{{体裁判据}}` 那一格填的**固定句**（`spec.md` §6 逐字）。
 *
 * ⚠️ 只有这一处出处（判据按它逐字比）；⛔ 空串／`null`／省略。
 */
const AUDIT_GUIDE_EMPTY_SLOT_TEXT = '本书未选体裁判据：按本模板原有审计项判'

/**
 * 当时的**最小映射**：体裁包 id ⇒ 判据模板路径
 * `references/subagent-prompts/<id>-audit-prompt.md`。
 *
 * 只对 `checks` 非空的体裁包生效（没有 `checks` 的体裁填固定句）；解析到路径而盘上读不出时，
 * 调用方（`actions/chapters.js` 的读点）把它变成 `DispatchShapeError`——**响亮失败**，
 * ⛔ 不静默退化成「没选体裁判据」。⛔ 不新增第二份包清单：id 就是 `## 机器面.id`。
 */
export function auditGuideRelFor(genreId) {
  const id = String(genreId ?? '').trim()
  if (id === '') throw new DispatchShapeError('体裁判据要一个体裁 id（包的 `## 机器面.id`），拿到空串')
  return `references/subagent-prompts/${id}-audit-prompt.md`
}


/** 四轴 → 书侧取值键（`spec.md` §3.3：genre→values.form、route→meta.route、style/size→values.*）。 */
const BOOK_AXIS_KEY = Object.freeze({ genre: 'form', route: 'route', style: 'style', size: 'size' })

/** 站 `kind` 是不是 golden 那一族（`stage` 轴只看 `value === "gold"` 与站的 kind）。 */
const isGoldStation = (kind) => typeof kind === 'string' && kind.startsWith('gold')

/**
 * 按**四轴合取**选包（`spec.md` §4；那一轮立、05 复用）。
 *
 * 四条合取：① `agents` 含站 agent；② `stages` 含站 kind（`stage` 轴另看 `value === "gold"`）；
 * ③ 非 `stage` 轴的书侧值 === 包的 `value`；④ `requires` 按依赖闭包补全、禁环。
 *
 * ⚠️ **纯函数**：只读传进来的登记行（`SPEC_ROWS`／`fragments.json` 的 `pack` 行），⛔ 不现扫目录。
 * 未写包的轴（今天 route／style／size／stage）自然选不中，不报错（那是 05 的活）。
 *
 * @param {{form?: string, route?: string, style?: string, size?: string}} bookValues 书的四轴值
 * @param {{kind: string, agent: string}} station 站（kind 取自 `DISPATCH_SPECS`）
 * @param {Array<{path?: string, pack?: object, manages?: object}>} rows 登记行
 * @returns {{packs: Array<{id: string, path: string|null, pack: object, manages: object|null}>, problems: string[]}}
 *   `problems` 非空＝依赖面坏了（环／指向不存在的包）；调用方决定响不响。
 */
export function selectPacks(bookValues = {}, station = {}, rows = []) {
  const packRows = []
  for (const row of Array.isArray(rows) ? rows : []) {
    const pack = row?.pack
    if (pack === null || pack === undefined || typeof pack !== 'object' || Array.isArray(pack)) continue
    if (typeof pack.id !== 'string' || pack.id === '') continue
    packRows.push({
      id: pack.id,
      path: typeof row.path === 'string' ? row.path : null,
      pack,
      manages: row.manages !== null && typeof row.manages === 'object' ? row.manages : null,
    })
  }
  const byId = new Map(packRows.map((row) => [row.id, row]))
  const problems = []
  const selected = []
  const done = new Set()
  const stack = []

  const addWithRequires = (row) => {
    if (done.has(row.id)) return
    const at = stack.indexOf(row.id)
    if (at !== -1) {
      problems.push(`requires 成环：${[...stack.slice(at), row.id].join(' → ')}——包依赖必须是一张无环图`)
      return
    }
    stack.push(row.id)
    for (const required of Array.isArray(row.pack.requires) ? row.pack.requires : []) {
      const dependency = byId.get(required)
      if (dependency === undefined) {
        problems.push(`包「${row.id}」的 requires 指向不存在的包「${required}」`)
        continue
      }
      addWithRequires(dependency)
    }
    stack.pop()
    if (done.has(row.id)) return
    done.add(row.id)
    selected.push(row)
  }

  const matches = (row) => {
    const pack = row.pack
    if (!Array.isArray(pack.agents) || !pack.agents.includes(station.agent)) return false
    if (pack.axis === 'stage') {
      // 那一轮评审修补：`stage` 轴的 `stages` 写的是**阶段名**（`stages/novel-gold.md`
      // 写 `stages: ["gold"]`，与交办站 `BRIEF_STAGE_STATION.gold` 同名），而派单站的 `station.kind`
      // 是 `gold-writing`／`gold-audit`。此前一律按 kind 比 ⇒ 交办（kind=`gold`）选得中、派单选不中，
      // 于是「范例章铁律」只进交办不进 prompt。这一轴按「kind 或它的阶段名」任一命中即可；
      // `isGoldStation()` 仍把生效面钉在 gold 那一族（writing／audit 站不受影响）。
      if (pack.value !== 'gold' || !isGoldStation(station.kind)) return false
      // 阶段包靠 `requires` 把自己钉在某一族体裁上（`novel-gold` 写 `requires: ["novel"]`）：
      // 书选的体式与它要求的 genre 包不一致 ⇒ 这一份不适用（⛔ 别把小说范例章标准塞进讲义书）。
      // 只对**genre 轴**的 requires 判；其余轴的依赖仍由 `addWithRequires()` 无条件补全。
      const requires = Array.isArray(pack.requires) ? pack.requires : []
      if (requires.some((id) => {
        const dependency = byId.get(id)
        return dependency?.pack?.axis === 'genre' && bookValues.form !== dependency.pack.value
      })) return false
      if (!Array.isArray(pack.stages)) return false
      const stationStage = dispatchKindSpec(station.kind)?.stage
      return pack.stages.includes(station.kind) || (typeof stationStage === 'string' && pack.stages.includes(stationStage))
    }
    if (!Array.isArray(pack.stages) || !pack.stages.includes(station.kind)) return false
    const key = BOOK_AXIS_KEY[pack.axis]
    if (key === undefined) return false
    return bookValues[key] === pack.value
  }

  for (const row of packRows) if (matches(row)) addWithRequires(row)
  selected.sort((a, b) => {
    if (a.pack.priority !== b.pack.priority) return a.pack.priority === 'must' ? -1 : 1
    return a.id < b.id ? -1 : (a.id > b.id ? 1 : 0)
  })
  return { packs: selected, problems }
}

/**
 * 交办件的**核心包**选择——与派单同一份 `selectPacks()`（四轴合取 ＋
 * `requires` 闭包），再按 `spec.md` §5.2 取一份核心：**`genre` 包优先，没有体裁包才取 `route` 包**。
 *
 * ⚠️ **纯函数**：只读传进来的登记行（`SPEC_ROWS`／`fragments.json` 的 `pack` 行），⛔ 不现扫目录。
 * ⚠️ 其余选中包**只给路径**（`others`）——它们不进交办正文，⛔ 不在这里读它们的铁律。
 *
 * @returns {{core: object|null, others: object[], problems: string[]}} `core` 是 `{id, path, pack, manages}`
 *   那一行（与 `selectPacks()` 同形）；一份都没选中时 `core === null`，由调用方填固定句。
 */
export function selectBriefPacks(bookValues = {}, station = {}, rows = []) {
  const selection = selectPacks(bookValues, station, rows)
  const core = selection.packs.find((row) => row?.pack?.axis === 'genre')
    ?? selection.packs.find((row) => row?.pack?.axis === 'route')
    ?? null
  return {
    core,
    others: selection.packs.filter((row) => row !== core),
    problems: selection.problems,
  }
}

/**
 * `{{提示词包}}` 的预算读数（**测试可复算**；口径逐字照 `ADR-0059` 决策 1）：
 *
 * `已占 ＝ 值块（不含提示词包指针行）＋ 模板填完后的正文（提示词包那一格记 0）＋ 100`
 * `本槽上限 ＝ min(4,000, 整份上限 − 已占)`
 *
 * ⚠️ 值块里那几条「未内联，需要时读」的指针行**算在本槽的用量里**（它们也是这次派单为包多付的字符）
 * ——所以 `planPromptPacks()` 判的是「槽位正文 ＋ 指针行 ≤ 本槽上限」，整份 prompt 因此不会顶破
 * `PACK_PROMPT_MAX_CHARS`（从那一轮起是 24,000）。
 *
 * @param {string} kind 写作面两档之一
 * @param {object} values `dispatchValues()` 的返回（`promptPacks` 这一格会被剔掉再算）
 * @param {string} shapeText 模板原文
 * @returns {{occupied: number, allowance: number}}
 */
export function promptPackBudget(kind, values, shapeText) {
  const baseValues = { ...(values ?? {}), promptPacks: null }
  const occupied = renderDispatchValues(kind, baseValues).length
    + fillSlots(kind, String(shapeText ?? ''), baseValues, { '提示词包': '' }).length
    + PACK_BUDGET_SLACK_CHARS
  return { occupied, allowance: Math.max(0, Math.min(PACK_SLOT_MAX_CHARS, PACK_PROMPT_MAX_CHARS - occupied)) }
}

/**
 * 把候选包排成「内联／指针」两档（`spec.md` §5.1：降级不截断）。
 *
 * 规则：`must` 先、同档按 id；超限时**非 must 从低 priority 起**（今天只有 `should`）降为指针并重算；
 * 只剩 must 与指针仍放不下 ⇒ **拒发**并点名 must 包与超出字符（⛔ 不截断、⛔ 不砍任务段）。
 *
 * @param {string} kind
 * @param {object} values `dispatchValues()` 的返回
 * @param {string} shapeText 模板原文
 * @param {Array<{id: string, path: string, law: string, why: string, priority: string}>} candidates
 * @returns {{text: string, inline: object[], pointers: object[], candidates: object[], reading: object}}
 */
export function planPromptPacks(kind, values, shapeText, candidates = []) {
  const budget = promptPackBudget(kind, values, shapeText)
  const all = Array.isArray(candidates) ? candidates : []
  if (all.length === 0) {
    return {
      text: PACK_EMPTY_SLOT_TEXT,
      inline: [],
      pointers: [],
      candidates: [],
      reading: { ...budget, used: PACK_EMPTY_SLOT_TEXT.length, inlineIds: [], pointerIds: [], downgraded: [], empty: true },
    }
  }
  let inline = all.slice()
  const pointers = []
  const usedOf = () => {
    const blocks = inline.map(packBlockOf)
    const body = blocks.join('\n\n').length
    const pointerChars = pointers.map(packPointerLineOf).join('\n').length
    return body + (body > 0 && pointerChars > 0 ? 1 : 0) + pointerChars
  }
  // 「非 must 按 priority 从低到高」：同档里从排序的末尾开始降（候选已按 must 先、id 升序排过）。
  const downgradeOrder = all.filter((candidate) => candidate.priority !== 'must').slice().reverse()
  for (const candidate of downgradeOrder) {
    if (usedOf() <= budget.allowance) break
    inline = inline.filter((entry) => entry.id !== candidate.id)
    pointers.unshift(candidate)
  }
  const reading = {
    ...budget,
    used: usedOf(),
    inlineIds: inline.map((entry) => entry.id),
    pointerIds: pointers.map((entry) => entry.id),
    downgraded: pointers.map((entry) => entry.id),
    empty: false,
  }
  if (reading.used > budget.allowance) {
    const mustIds = all.filter((candidate) => candidate.priority === 'must').map((candidate) => candidate.id)
    throw packOverflowError(mustIds, reading)
  }
  const block = inline.map(packBlockOf).join('\n\n')
  return {
    // 全被降为指针时不能说「未选中」（那是假话）：给一句同样固定的「都超出预算」话术。
    text: inline.length > 0
      ? block
      : '本书选中的提示词包都超出预算：按本模板正文（未内联的路径见值块「未内联，需要时读」）',
    inline,
    pointers,
    candidates: all,
    reading,
  }
}

/**
 * 「缺了响着失败」是**判据**：这一档声明了要它而调用方没给 ⇒ 抛，
 * 错误原文点名**哪一档、缺哪一位**。
 *
 * ⚠️ 只断**在不在场**（`undefined`／`null`）：形状对不对归各分支那几段自己查（`edgeLedger` 还得有
 * `.text`／`.counts`、`survey` 还得有 `materials[]`）——两件事分开守，坏的时候才说得清是哪一样破了。
 * ⚠️ 次序＝`spec.inputs` 的声明次序（见 `dispatchInputs()`）：这一档自己那一位先点，`boundary` 后点。
 *
 * ⚠️ 那一轮复核：`styleSample` 原先在 `writing`／`gold-writing` 两档留了一个
 * 「可缺」的放行口。核过生产读盘（`DISPATCH_INPUT_READERS.styleSample` →
 * `readStyleSampleInput()`）：它**永远返回一个对象**（没有样例时 `available:false`、路径仍写最新一版），
 * 所以真书从来不会缺这一位；那个放行口只让判据对样例不咬，已删除。⛔ 再补例外前先证明生产读盘
 * 有一条真会返回 `undefined`／`null` 的路径。
 */
function requireDeclaredInputs(spec, input) {
  for (const name of spec.inputs) {
    const value = input[name]
    if (value === undefined || value === null) {
      throw new DispatchShapeError(`${spec.kind} 派单声明了要 ${name}（这一档的输入值之一），但调用方没给：`
        + '读盘那一步在调用方做（`DISPATCH_SPECS[kind].inputs` 就是这一档要哪几位）——'
        + '本模块不碰盘，也不替它编一份空的')
    }
  }
}

// ── 本书实际值（纯函数：meta ＋ brief ＋ 槽位 → 值对象）────────────────────────

/**
 * 共用文档的书夹相对路径（`写作规范` / `章节安排` / `探查报告` / `知识地图` / `风格线`）。
 *
 * ⚠️ **章节安排按本书签名投影**（新书 `工作区/outline.json`，老书 `工作区/outline.md`）：契约由
 * **调用链**算好传进来（`input.contract`），⛔ 本模块不读盘、不猜。其余四份两代同名，走族声明。
 */
function docPathsFor(contract) {
  return {
    styleSpec: productFamilyPath('写作规范'),
    outline: productFamilyPathFor('章节安排', { contract }),
    explore: productFamilyPath('探查报告'),
    knowledgeMap: productFamilyPath('知识地图'),
    styleLine: productFamilyPath('风格线'),
  }
}

/** `资料N：小节` 拆开（`source` 字段的实际写法）。认不出形状时返回 null，由调用方点名。 */
function splitMaterialSource(text) {
  const match = /^\s*资料\s*(\d+)\s*[：:]\s*(.*)$/u.exec(String(text ?? ''))
  if (match === null) return null
  return { n: Number(match[1]), section: match[2].trim() }
}

/**
 * 本章的源材料定位：`outline` 的 `source`（`资料N：小节`）＋ `meta.sources` 里转换完成的那几份。
 * 认不出形状／序号越界时**返回一条点名**（`{ note }`），不猜一份材料出来。
 */
function materialFor(sources, sourceText) {
  const split = splitMaterialSource(sourceText)
  if (split === null) {
    const raw = String(sourceText ?? '').trim()
    return { note: raw === '' ? '本章 outline 没有填 source（哪份材料的哪一节）' : `本章 source 是「${raw}」，认不出「资料N：小节」的形状` }
  }
  const shard = okMaterialShards(sources).find((entry) => entry.n === split.n)
  if (shard === undefined) {
    return { note: `source 写的是「资料${split.n}」，但本书没有第 ${split.n} 份**转换完成**的材料` }
  }
  const md = convertedSourceRel(shard.source.md)
  return { n: split.n, file: shard.source.file, md, stem: md.replace(/\.md$/u, ''), section: split.section }
}

/** 一章的 `points` 逐字（空数组＝真的空，机器不替它编、也不拿别的章顶上）。 */
function pointsOf(chapter) {
  return Array.isArray(chapter?.points) ? chapter.points.filter((point) => typeof point === 'string' && point.trim() !== '') : []
}

/** 知识链位置那两句话（前章讲了什么／后章会用到什么），逐字取自 `outline` 的章名与 points。 */
function chainText(chapters, n) {
  const label = (chapter, at) => {
    const points = pointsOf(chapter)
    return `第 ${at} 章《${chapter?.title ?? ''}》${points.length === 0 ? '' : `（知识点：${points.join('、')}）`}`
  }
  const before = n >= 2 ? chapters[n - 2] : null
  const after = n < chapters.length ? chapters[n] : null
  const parts = []
  parts.push(before === null ? '这是第 1 章，前面没有前置章。' : `前面 ${label(before, n - 1)} 讲过——这一章若用到，说法要与它一致。`)
  parts.push(after === null ? '这是最后一章，后面没有章了。' : `后面 ${label(after, n + 1)} 会用到这一章的内容——提到还没写的章时只到大纲承诺粒度，禁止编造具体数字／结论／例题。`)
  return parts.join('')
}

/** 前置章逐条（范例章执笔模板的 `{{知识链前置小节}}`）。 */
function beforeChaptersText(chapters, n) {
  if (n < 2) return '（这是第 1 章，前面没有前置章。）'
  return chapters.slice(0, n - 1).map((chapter, index) => {
    const points = pointsOf(chapter)
    return `- 第 ${index + 1} 章《${chapter?.title ?? ''}》${points.length === 0 ? '' : `：${points.join('、')}`}`
  }).join('\n')
}

/** 该读／该产出的登记行（当时的两行清单；brief 不在手上时点名，不静默）。 */
function registryLines(brief) {
  const read = Array.isArray(brief?.dispatch?.read) ? brief.dispatch.read : null
  const produce = Array.isArray(brief?.dispatch?.produce) ? brief.dispatch.produce : null
  const half = (rows) => (rows === null
    ? '（这一档没从 brief 拿到登记表——机器不替它编）'
    : rows.length === 0 ? '（这一步没有）' : rows.map((row) => `${row.path}（${row.role}）`).join('、'))
  return { read: half(read), produce: half(produce) }
}

/**
 * 第 14 档的候选清单：卡池正文 → **每张卡三行**（`spec.md` D4）。
 *
 * 形状逐字稳定（判据按它断「每张卡两句都在」）：
 *
 * ```text
 * - <id>「<中文名>」（认领：I1、I3；hash=<16 位>；路径：resources/references/patterns/<id>.md）
 *   - 解决什么教学问题：<一句>
 *   - 什么时候用：<一句>
 * ```
 *
 * ⚠️ 三样都来自**同一个解析器** `format-spec.js` 的 `cardFaceOf()`（与章节形态渲染共用），
 * hash 来自同一份纯叶子的 `cardContentHash()`；⛔ 本模块不另写解析。
 * ⛔ 两条：「已知陷阱」「变体」两节的正文**一个字都不摘**（选卡只看两句话）；
 * 摘不出那两句的卡**响亮失败**（点名是哪张卡、缺哪一句），⛔ 不拿空串或占位句顶上。
 *
 * @param {Array<{id: string, text: string, label?: string}>} candidates 卡池（正文由调用方读盘）
 * @returns {string} 逐张三行的清单正文
 */
export function patternSelectCandidateLines(candidates) {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    throw new DispatchShapeError('pattern-select 派单需要候选清单（卡池里至少一张卡）：'
      + '读卡正文那一步在调用方做——本模块不碰盘，也不替它编一份空的候选清单')
  }
  const blocks = []
  const seen = new Set()
  for (const candidate of candidates) {
    const id = typeof candidate?.id === 'string' ? candidate.id.trim() : ''
    if (id === '') throw new DispatchShapeError('pattern-select 候选清单里有一张卡没有 id（卡 id 是 `boards.json` 那一格）')
    if (seen.has(id)) throw new DispatchShapeError(`pattern-select 候选清单里卡 ${id} 出现了两次——同一张卡只许列一遍`)
    seen.add(id)
    if (typeof candidate.text !== 'string' || candidate.text.trim() === '') {
      throw new DispatchShapeError(`pattern-select 候选清单里的卡 ${id} 没有正文——读卡那一步没把它读出来（⛔ 机器不替它编）`)
    }
    const face = cardFaceOf(candidate.text, { label: candidate.label })
    const label = typeof face.label === 'string' && face.label !== '' ? face.label : id
    if (face.problem === '' || face.when === '') {
      const missing = face.problem === '' ? `${CARD_PROBLEM_HEADING} 那一段` : `${CARD_WHEN_HEADING} 那一句`
      throw new DispatchShapeError(`pattern-select 候选清单里的卡 ${id} 缺${missing}——`
        + '候选清单每张卡必须有两句（解决什么教学问题／什么时候用），⛔ 不拿占位句顶上')
    }
    const satisfies = Array.isArray(face.machine?.satisfies)
      ? face.machine.satisfies.filter((line) => typeof line === 'string' && line.trim() !== '').map((line) => line.trim())
      : []
    const hash = cardContentHash(candidate.text)
    blocks.push([
      `- ${id}「${label}」（认领：${satisfies.length === 0 ? '不认领底线' : satisfies.join('、')}；hash=${hash}；路径：resources/${PATTERN_CARDS_DIR_REL}${id}.md）`,
      `  - 解决什么教学问题：${face.problem}`,
      `  - 什么时候用：${face.when}`,
    ].join('\n'))
  }
  return blocks.join('\n')
}

/**
 * 第 14 档的「起点」值：`null` ⇒ 无包（今天的全量路径）；
 * 非空 ⇒ 起点包的卡表／默认章／组理由，**形状坏掉响亮失败**（⛔ 不静默丢一半）。
 *
 * 期望形状由动作层折好（`actions/chapters.js` 的 `starterPackDispatchValueOf()`）：
 * `{id, cell, name, when, boards:[{id,label}], defaultChapter:[{id,label}], rejectedGroups:[{pattern,reason}]}`。
 *
 * @param {{starterPack?: unknown}|null|undefined} selection `values.patternSelect`
 * @returns {object|null}
 */
function patternSelectStarterPackOf(selection) {
  const value = selection?.starterPack
  if (value === undefined || value === null) return null
  if (typeof value !== 'object' || Array.isArray(value)) {
    throw new DispatchShapeError('pattern-select 的起点（starterPack）应是对象或 null——动作层折错了形状')
  }
  const text = (field) => (typeof value[field] === 'string' ? value[field].trim() : '')
  const id = text('id')
  const cell = text('cell')
  if (id === '' || cell === '') {
    throw new DispatchShapeError('pattern-select 的起点缺 id／cell——⛔ 不拿一个没有格或没有包名的起点去拼派单')
  }
  const rows = (field) => {
    const list = value[field]
    if (!Array.isArray(list)) throw new DispatchShapeError(`pattern-select 起点包的 ${field} 应是数组（动作层折错了形状）`)
    return list.map((row) => {
      const rowId = row !== null && typeof row === 'object' && typeof row.id === 'string' ? row.id.trim() : ''
      if (rowId === '') throw new DispatchShapeError(`pattern-select 起点包的 ${field} 里有一项没有卡 id`)
      const label = typeof row.label === 'string' && row.label.trim() !== '' ? row.label.trim() : rowId
      return { id: rowId, label }
    })
  }
  const boards = rows('boards')
  if (boards.length === 0) {
    throw new DispatchShapeError('pattern-select 起点包的卡表（boards）为空——起点要么给卡，要么整格别交；⛔ 不拼一个空起点')
  }
  const defaultChapter = rows('defaultChapter')
  const groupsRaw = value.rejectedGroups
  if (!Array.isArray(groupsRaw) || groupsRaw.length === 0) {
    throw new DispatchShapeError('pattern-select 起点包缺组理由（rejectedGroups）——包外卡的拒绝理由要能按组写，⛔ 不逐张编')
  }
  const rejectedGroups = groupsRaw.map((group) => {
    const pattern = group !== null && typeof group === 'object' && typeof group.pattern === 'string' ? group.pattern.trim() : ''
    const reason = group !== null && typeof group === 'object' && typeof group.reason === 'string' ? group.reason.trim() : ''
    if (pattern === '' || reason === '') throw new DispatchShapeError('pattern-select 起点包的 rejectedGroups 里有一项缺 pattern／reason')
    return { pattern, reason }
  })
  return { id, cell, name: text('name') || id, when: text('when'), boards, defaultChapter, rejectedGroups }
}

/** 候选清单从包出发：起点用到的卡排前面（包内顺序），其余卡保持原顺序。 */
function candidatesFromStarter(candidates, starter) {
  const order = [...new Set([...starter.boards, ...starter.defaultChapter].map((row) => row.id))]
  const rank = new Map(order.map((id, index) => [id, index]))
  return candidates
    .map((card, index) => ({ card, index }))
    .sort((left, right) => {
      const a = rank.has(left.card.id) ? rank.get(left.card.id) : Infinity
      const b = rank.has(right.card.id) ? rank.get(right.card.id) : Infinity
      if (a !== b) return a - b
      return left.index - right.index
    })
    .map((row) => row.card)
}

/** 起点段（卡表＋默认章＋组理由）；⛔ 无包时**一行都不出现**（兜底路径逐字回到今天）。 */
function patternSelectStarterPackLines(starter) {
  const cardLine = (row) => `    - \`${row.id}\`「${row.label}」`
  return [
    '- 起点（这只起始组合包是本书的默认组合；先按它来，你只写差量）：',
    `  - 格：\`${starter.cell}\``,
    `  - 包：\`${starter.id}\`「${starter.name}」${starter.when === '' ? '' : `——${starter.when}`}`,
    `  - 卡表（全书基线默认用这 ${starter.boards.length} 张；要加、要换、要拿掉的在候选清单里写差量）：`,
    ...starter.boards.map(cardLine),
    `  - 默认章（本书这一格（\`${starter.cell}\`）的默认章；每章默认按这个顺序摆这些块，可按本书调整）：`,
    ...(starter.defaultChapter.length === 0 ? ['    - （这只包没有默认章）'] : starter.defaultChapter.map(cardLine)),
    '  - 包外卡的组理由（没选这些组的卡时按组写 `rejected`，⛔ 不用逐张编）：',
    ...starter.rejectedGroups.map((group) => `    - \`${group.pattern}\`：${group.reason}`),
  ]
}

/**
 * 第 14 档的**本书约束那一段**（路线／体式／章目录／材料要点）＋候选清单，渲染成值块行。
 *
 * ⚠️ 路径逐字来自 `dispatchValues()` 算好的 `values.paths`／`values.patternSelect`，这里不做推导；
 * 章目录的每一行走 `dispatchValues()` 用 `materialFor()` 折好的那一条（认不出的来源**照实点名**）。
 */
export function patternSelectValueLines(values) {
  const selection = values?.patternSelect
  if (selection === null || selection === undefined) return []
  const paths = values?.paths ?? {}
  const route = values?.route === 'human' ? 'human（人读教材）' : 'blueprint（AI 教学蓝本）'
  const form = selection.form === null || selection.form === undefined
    ? '（这本书没选体式）'
    : `\`resources/references/forms/${selection.form}.md\``
  const lines = [
    '- 本书约束（四样：路线／体式／章目录／材料要点）：',
    `  - 路线：${route}`,
    `  - 体式：${form}`,
    `  - 章目录：\`${paths.outline}\`（逐章：标题／来源／转换稿／知识点）`,
    `  - 写作规范：\`${paths.styleSpec}\`（路线与体式的落点）`,
    `  - 不变量原文：\`${paths.invariants}\``,
  ]
  for (const chapter of selection.chapters ?? []) {
    const material = chapter.material ?? null
    const where = material === null
      ? '（没有来源材料）'
      : material.note !== undefined
        ? `（⚠️ ${material.note}）`
        : `\`${material.md}\``
    const points = Array.isArray(chapter.points) && chapter.points.length > 0 ? chapter.points.join('、') : '（没写知识点）'
    lines.push(`  - 第 ${chapter.n} 章《${chapter.title}》｜来源：${chapter.source === '' ? '（没写）' : chapter.source}｜材料：${where}｜知识点：${points}`)
  }
  if ((selection.chapters ?? []).length === 0) {
    lines.push('  - ⚠️ 这本书还没有章目录（outline.chapters 是空的）——先回站 7 把章目录交上来，别凭空编章名。')
  }
  const materials = Array.isArray(selection.materials) ? selection.materials : []
  if (materials.length === 0) {
    lines.push('- 材料要点：这本书没有转换完成的材料')
  } else {
    lines.push('- 材料要点（每份转换稿的路径，逐条给）：')
    for (const material of materials) {
      lines.push(`  - 资料${material.n}：\`${material.md}\`（原件 ${material.file}）`)
    }
  }
  // 有起点时多一段（卡表＋默认章＋组理由），候选清单**从包出发**；
  // 无起点（`null`／整格缺席）时**一行都不加**——兜底路径与今天逐字相同（本段不读盘、不猜）。
  const starter = selection.starterPack === undefined ? null : selection.starterPack
  if (starter !== null && starter !== undefined) lines.push(...patternSelectStarterPackLines(starter))
  if (starter === null || starter === undefined) {
    lines.push('- 候选清单（每张卡两句＋路径）：')
    lines.push(patternSelectCandidateLines(selection.candidates))
  } else {
    lines.push('- 候选清单（从起点出发：先列起点用到的卡，再列其余卡；你只写差量）：')
    lines.push(patternSelectCandidateLines(candidatesFromStarter(selection.candidates, starter)))
  }
  return lines
}

/**
 * 那一轮立、05 接通四轴：各档的 `{{提示词包}}` 那一格。
 *
 * 选择走 {@link selectPacks}（四轴合取 ＋ requires 闭包／环检测），数据是 `SPEC_ROWS` 里的 `pack` 行
 * ——⛔ 不现扫目录。书侧四值：`values.form`（体裁，经 `formGuide` 读点）、`values.route`、
 * `values.style`／`values.size`（后三格随 `formGuide` 读点的同一份读数进来）。
 *
 * **每份选中包的 `## 铁律` 都要读到**：体裁包取 `formGuide.text`（`formGuideReading()` 已经切好那一节），
 * 其余轴（路线／风格／体量，含 `requires` 闭包补进来的）取动作层 `DISPATCH_INPUT_READERS.packLaws`
 * 按包路径切好的那一节——⛔ 不拿整份包当铁律、⛔ 不拿空串顶。
 *
 * ⚠️ 预算口径在 {@link promptPackBudget}／{@link planPromptPacks}（测试可复算）；这里只做派生。
 * ⚠️ `shapeText` 由调用方给（拼装路径一定给）：没有它也能给出槽位正文，但那一次不量模板的字符。
 * @param {string} kind 派单档名
 * @param {object} values `dispatchValues()` 的返回
 * @param {string} [shapeText] 模板原文
 * @param {Record<string, string>} [packLaws] 包 id → `## 铁律` 整节（`DISPATCH_INPUT_READERS.packLaws` 的返回）
 * @returns {object} `planPromptPacks()` 的返回（`text`／`pointers`／`reading`）
 */
export function promptPacksFor(kind, values, shapeText, packLaws = null, rows = SPEC_ROWS) {
  const guide = values?.formGuide
  const hasGenre = guide !== null && typeof guide === 'object'
    && typeof guide.slug === 'string' && guide.slug !== ''
  const book = {
    form: hasGenre ? guide.slug : null,
    route: typeof values?.route === 'string' && values.route !== '' ? values.route : null,
    style: typeof guide?.style === 'string' && guide.style !== '' ? guide.style : null,
    size: typeof guide?.size === 'string' && guide.size !== '' ? guide.size : null,
  }
  const selection = selectPacks(book, { kind, agent: dispatchKindSpec(kind).agent }, rows)
  if (selection.problems.length > 0) {
    throw new DispatchShapeError(`${kind} 派单的提示词包选择坏了：${selection.problems.join('；')}`)
  }
  if (hasGenre) {
    const chosen = selection.packs.find((row) => row.id === guide.slug)
    if (chosen === undefined) {
      throw new DispatchShapeError(`${kind} 派单：这本书选的是体式「${guide.slug}」，但登记表（fragments.json）`
        + '里没有它的 pack 行——先跑生成器补行再派（⛔ 运行期不现扫目录）')
    }
  }
  const candidates = []
  for (const row of selection.packs) {
    // 体裁包用 `formGuide` 已经切好的那一节；其余轴从动作层的 `packLaws` 读点按包路径取。
    const law = hasGenre && row.id === guide.slug
      ? guide.text
      : (packLaws !== null && typeof packLaws === 'object' && typeof packLaws[row.id] === 'string' ? packLaws[row.id] : '')
    if (typeof law !== 'string' || law.trim() === '') {
      throw new DispatchShapeError(`${kind} 派单：选中包「${row.id}」（${row.path}）的 \`## 铁律\` 读不出来——`
        + '⛔ 不拿空串顶、也不静默跳过；其余轴的铁律由 `DISPATCH_INPUT_READERS.packLaws` 按包路径切节，'
        + '先确认那份包在盘上、`## 铁律` 那节有内容')
    }
    candidates.push({
      id: row.id,
      path: row.path,
      priority: row.pack.priority,
      why: typeof row.manages?.what === 'string' ? row.manages.what : '',
      law,
    })
  }
  return planPromptPacks(kind, values, String(shapeText ?? ''), candidates)
}


/**
 * 本书实际值（**同输入同输出**：不读时钟、不写随机数、不碰盘）。
 *
 * ⚠️ **最前面那道闸是声明面**：下面那几位读盘结果当值（`graphReview`／
 * `graphInputs`／`boundary`／`edgeLedger`／`survey`）里，**这一档声明了的那几位**（`spec.inputs`）
 * 缺一位就抛并点名；补上就照旧。⇒ 「缺了响着失败」从每档各写一句注释，变成一处可断的判据。
 *
 * @param {string} kind 十档之一（`DISPATCH_SPECS`）
 * @param {object} input
 * @param {object} input.meta 书的 `project.json`（机器身份词那几栏：`outline` / `sources` / `route`）
 * @param {object|null} input.brief 这一段的 brief（`buildStageBrief` 的那一份；章级的表在它里面）
 * @param {number|null} [input.chapter] 章号（`writing` / `audit`）
 * @param {number} [input.shard] 分片号 MM（`writing`，从 1 起；只录一路时是 1）
 * @param {number|null} [input.material] 材料号（`close-reading`）
 * @param {number|null} [input.scope] 分路号（`final-check`）
 * @param {object} [input.graphReview] 知识点图审校的交办值（`graph-review`；由**调用方**读盘现算，
 *   见 `knowledge-graph-review.js` 的 `graphReviewTarget` —— 本函数是纯函数，⛔ 不读盘）
 * @param {object} [input.edgeLedger] 机器现算的**逐边清单**（`cross-audit`；由调用方读盘算好当值传进来
 *   ——`cross-audit-ledger.js` 的 `readCrossAuditEdgeLedger()`，⛔ 本模块不碰盘）
 * @param {object} [input.graphInputs] 图那两样**当值**（`writing` / `gold-writing`；由调用方读盘读出来
 *   ——`knowledge-graph-chain.js` 的 `readKnowledgeChainGraph()`：合并件 ＋ 被划掉的卡键）。
 *   ⚠️ 章号**不在这里**：本章的图那一份由本函数按它自己算出来的 `n` 现算（纯函数），
 *   ⇒ 不存在「调用方按第 2 章算、这一档派的是第 3 章」那种错配。
 * @param {object} [input.coverage] 唯一读侧入口 `readCoverageCollection()` 的返回（`writing` /
 *   `gold-writing`）：本函数只用它的 `live`／`effective` 两栏来派生「本章要写的点」——⛔ 不在这里
 *   另写一套减法（派生只走 `domain-rules.effectiveChapterPoints`）。读盘同样在调用方。
 * @param {string} [input.note] 主笔的一句叮嘱（**原话**，机器一个字符不改）
 * @param {'new'|'legacy'} [input.contract] 本书的契约代（由调用链按 `书.json`／`project.json`
 *   签名算好传进来）：章节安排那一格按它投影成 `工作区/outline.json` 或老名。缺省沿老契约
 *   （纯函数夹具／老书路径逐字不变）。
 * @param {string} [input.shapeText] 模板原文（`{{提示词包}}` 的预算要量「模板填完后的正文」；
 *   拼装路径一定给，纯函数夹具可不给——`assembleDispatchPrompt()` 拿到后会按同一段重排）
 * @returns {object} 值对象（{@link renderDispatchValues} 与 {@link dispatchSlots} 的输入）
 */
export function dispatchValues(kind, input = {}) {
  const spec = dispatchKindSpec(kind)
  if (spec === null) throw new Error(`未知派单类型：${String(kind)}`)
  // 声明面就是判据面——这一档声明了要哪几位，缺一位就在这里当场抛并点名。
  // ⚠️ 这是**唯一**一处统一点名缺件；下面各分支里那几段只剩「形状对不对」（缺件已在上面拦掉）。
  requireDeclaredInputs(spec, input)
  const meta = input.meta ?? {}
  const brief = input.brief ?? null
  const chapters = Array.isArray(meta.outline?.chapters) ? meta.outline.chapters : []
  const registry = registryLines(brief)
  const note = typeof input.note === 'string' ? input.note.trim() : ''
  // 文海拾贝的下游交办注入（ADR-0070 决策 7 · 第二处）：站 3 起（stage !== 'explore'）按书注入；
  // 整本不注入、探查这一趟不注入。值块与 stage brief 读同一句措辞（`selectionAxisLineOf()`）。
  const selectionAxis = spec.stage === 'explore'
    ? null
    : selectionAxisLineOf({
      selection: selectionOf(meta),
      record: input.selectionScope?.record ?? null,
      effectiveTitles: Array.isArray(input.selectionScope?.effectiveTitles) ? input.selectionScope.effectiveTitles : null,
    })
  const base = {
    kind: spec.kind,
    kindLabel: spec.label,
    stage: spec.stage,
    shapeRel: spec.shapeRel,
    note,
    registry,
    selectionAxis,
    resourceRoot: typeof brief?.resourceRoot === 'string' ? brief.resourceRoot : null,
    // 本书夹的**绝对路径**：子代理的 cwd 归宿主那条继承链管（它挂的是主笔的会话），
    // 所以凡是相对路径（`工作区/…`、`材料/转换稿/…`）都要有这一个基准才落得对地方。
    dir: typeof brief?.dir === 'string' ? brief.dir : null,
  }
  // 本书签名下的共用文档路径（章节安排那一格按 `input.contract` 投影；契约由调用链传，⛔ 不读盘）。
  const DOC_PATH = docPathsFor(input.contract)

  /**
   * 写作面那两个**既有槽**的「知识链」正文（本章每个 `points` 的
   * `prereq` 上游闭包按距离分层 ＋ 直接后继 ＋ 位置索引）。
   *
   * ⚠️ **读图那一步在调用方**（`readKnowledgeChainGraph()`）：本函数是纯函数，⛔ 不碰盘；缺了那两样
   * **响着失败**（⛔ 不替它编一份「图是空的」——「没有图」这件事也必须是读出来的事实）。
   * ⚠️ **缺件**（`undefined`／`null`）已由 {@link requireDeclaredInputs} 在入口点过名；这里守的是
   * **形状**（给了一个不像图的东西）——两件事分开，坏的时候才说得清是哪一样破了。
   * ⚠️ 章号用的是**本函数自己那一份 `n`**（不是调用方算的）：两处各算一次就会错配。
   */
  const chainFeedOfChapter = (n) => {
    const inputs = input.graphInputs
    if (inputs === null || typeof inputs !== 'object') {
      throw new DispatchShapeError('这一档派单需要 graphInputs（合并件 ＋ 被划掉的卡键）：'
        + '读图那一步在调用方做（`knowledge-graph-chain.js` 的 `readKnowledgeChainGraph()`）——本模块不碰盘，也不替它编一份空图')
    }
    return knowledgeChainFeed({ merged: inputs.merged, chapters, chapter: n, excludedKeys: inputs.excludedKeys })
  }

  /**
   * 逐章那四档的**读者边界**那一份现算读数。
   *
   * ⚠️ 与 `graphInputs`／`edgeLedger` 同一条纪律：**读在调用方**（`reader-boundary.js` 的
   * `readReaderBoundary()`），本函数不碰盘；缺了**响着失败**——⛔ 不替它编一份「没有剔除」
   *（那等于机器替这本书说「一条都没划」）。⚠️ **哪几档要它**由 `spec.inputs` 说（`boundary` 那一位
   * 从 `BOUNDARY_DISPATCH_KINDS` 派生）；**缺件**由 {@link requireDeclaredInputs} 在入口点过名，
   * 这里只守**形状**。
   */
  const boundaryOf = () => {
    const boundary = input.boundary
    if (boundary === null || typeof boundary !== 'object') {
      throw new DispatchShapeError(`${spec.kind} 派单需要 boundary（读者边界那一份现算读数）：`
        + '读那份人的裁决在调用方做（`reader-boundary.js` 的 `readReaderBoundary()`）——'
        + '本模块不碰盘，也不替它编一份「没有剔除」')
    }
    return boundary
  }

  /**
   * 那一轮（F2）：「本章要写哪些点」取**生效点集**（`readCoverageCollection().effective`）。
   *
   * ⚠️ **派生只走 `domain-rules.effectiveChapterPoints`**（本仓「本章 points ∩ effective」的唯一实现）：
   * 这里⛔ 不再写一遍 `points.filter(...)`——四处各写一份、任何一份漂了都不会红，正是本 effort 要治的病。
   * ⚠️ **`live.length === 0` 时一个字节不改**（与 F1 的守卫同一个口径）：没有那份件／没有知识地图的
   * 老书 `effective` 可能是空数组，无条件求交会把「本章要写的点」整个清空。
   * ⚠️ **读在调用方**：`coverage` 是 `readCoverageCollection()` 的返回当值传进来，本模块仍不碰盘；
   * 缺件已由 {@link requireDeclaredInputs} 点过名，这里只守形状（`live`／`effective` 两栏）。
   */
  const coverageOf = () => {
    const coverage = input.coverage
    if (coverage === null || typeof coverage !== 'object'
      || !Array.isArray(coverage.live) || !Array.isArray(coverage.effective)) {
      throw new DispatchShapeError(`${spec.kind} 派单需要 coverage（readCoverageCollection 的返回：live／effective）：`
        + '读那份人的裁决在调用方做（`knowledge-map-exclusions.js` 的 `readCoverageCollection()`）——'
        + '本模块不碰盘，也不替它编一份「没有被划掉的」')
    }
    return coverage
  }

  /**
   * 期二实施：「这份骨架自己的写法指引」那一格（`{{体式写法指引}}`）。
   *
   * 三档分工写死，⛔ 别把它折成一档：
   * · **没选体式**（`slug === null`）⇒ 填**那一句固定兜底话**（`FORM_GUIDE_FALLBACK_TEXT`）——
   *   ⛔ 不是空串、⛔ 不是 `null`：`fillSlots()` 对填不出来的槽位会抛，留空等于让整条派单走不下去。
   * · **选了体式**（`slug !== null`）⇒ 填该体式 `## 写法指引` 那一节的**全文**（人读形态，⛔ 不截断、⛔ 不加前言）。
   * · **选了但那一节读不出来**（`guide` 不是非空字符串）⇒ **响亮失败**（`DispatchShapeError`）：
   *   ⛔ 不静默退化成兜底句——「没选体式」与「选了、文件却没了」是两件事，折成一件事就等于
   *   告诉执笔的人「这本书没选体式」，而其实是他选的那份文件被删了。
   *
   * ⚠️ **读盘在调用方**（`DISPATCH_INPUT_READERS.formGuide`，见 `actions/chapters.js`）：
   * 本函数是纯函数，不碰盘。缺件（`undefined`／`null`）已由 {@link requireDeclaredInputs} 在入口点过名，
   * 这里只守**形状**与**两档的分界**。
   */
  const formGuideOf = () => {
    const reading = input.formGuide
    if (reading === null || typeof reading !== 'object') {
      throw new DispatchShapeError(`${spec.kind} 派单需要 formGuide（这本书选的体式 ＋ 它写法指引那一节的全文）：`
        + '读 `values.form` 与体式文件那一步在调用方做（`actions/chapters.js` 的 `DISPATCH_INPUT_READERS.formGuide`）——'
        + '本模块不碰盘，也不替它编一份「没选体式」')
    }
    // 同一份读点顺带给出另外两轴的书侧值（风格／体量）——缺席＝没选，不是错。
    const axisOf = (key) => (typeof reading[key] === 'string' && reading[key].trim() !== '' ? reading[key].trim() : null)
    const axes = { style: axisOf('style'), size: axisOf('size') }
    const slug = typeof reading.slug === 'string' && reading.slug.trim() !== '' ? reading.slug.trim() : null
    if (slug === null) return { slug: null, text: FORM_GUIDE_FALLBACK_TEXT, ...axes }
    const guide = typeof reading.guide === 'string' ? reading.guide.trim() : ''
    if (guide === '') {
      throw new DispatchShapeError(`${spec.kind} 派单：这本书选的是体式「${slug}」，但它的 \`## 写法指引\` 此刻读不出来——`
        + '⛔ 不静默退化成「没选体式」那句兜底（那会让执笔的人以为这本书没选体式）。'
        + '把那份文件补回来再派，或先回第 2 关重拍一次体式')
    }
    // `rel` 一并带出：去重判据要按 `(rel, 节集合)` 认这一件切片；
    // 它不印进任何一行，值块的渲染面一个字符都不变。
    return { slug, rel: typeof reading.rel === 'string' ? reading.rel : null, text: guide, ...axes }
  }

  /**
   * 写作面两档的**本章章节形态**那一格（`{{本章章节形态}}`）。
   *
   * 读盘在调用方（`chapterFormDispatchReading(project, n)`）：本函数是纯函数，只守形状。
   * · `available:false`（老书／没有 07）⇒ 返回 `{available:false}`，槽位映射成 {@link DISPATCH_SLOT_ABSENT}
   *   ⇒ 模板那**一行整行去掉**（老书的派单形状逐字不变）；
   * · `available:true` 但 `text` 是空串 ⇒ **响亮失败**（有组合却渲染不出章节形态，是仓库/组合坏了，
   *   ⛔ 不静默当「老书」）。
   *
   * ⚠️ hash 可以为 `null`（渲染失败时调用方给 null）——那一档不钉版本、交工比对跳过；
   * 但正文仍照实注入（块是块，版本是版本，两件事）。
   */
  const chapterFormOf = () => {
    const reading = input.chapterForm
    if (reading === null || typeof reading !== 'object') {
      throw new DispatchShapeError(`${spec.kind} 派单需要 chapterForm（本章章节形态切片与版本 hash）：`
        + '读组合与卡池那一步在调用方做（`engine.chapterFormDispatchReading()`）——本模块不碰盘，'
        + '也不替它编一份「这本书没有组合」')
    }
    if (reading.available !== true) return { available: false, hash: null, text: '' }
    const text = typeof reading.text === 'string' ? reading.text : ''
    if (text.trim() === '') {
      throw new DispatchShapeError(`${spec.kind} 派单：这一章的组合在，但章节形态正文是空的——`
        + '有组合却渲染不出块，⛔ 不静默退化成一格空白（先查 07 的 values 与卡池）')
    }
    return {
      available: true,
      hash: typeof reading.hash === 'string' && reading.hash !== '' ? reading.hash : null,
      text,
      chapter: reading.chapter,
      expected: reading.expected,
      rendered: reading.rendered,
    }
  }

  /**
   * 其余轴（路线／风格／体量）的 `## 铁律` 读数（动作层 `DISPATCH_INPUT_READERS.packLaws`）。
   *
   * ⚠️ 只收**包 id → 铁律整节**这一份形状；缺件由入口 `requireDeclaredInputs()` 点过名，这里只守形状。
   * 具体「选中的那份读没读出来」由 `promptPacksFor()` 判（没读出来响亮失败并点名包与路径）。
   */
  const packLawsOf = () => {
    const reading = input.packLaws
    if (reading === null || typeof reading !== 'object' || Array.isArray(reading)) {
      throw new DispatchShapeError(`${spec.kind} 派单需要 packLaws（包 id → 各包 \`## 铁律\` 整节）：`
        + '按包登记行路径读 `## 铁律` 那一步在调用方做（`actions/chapters.js` 的 `DISPATCH_INPUT_READERS.packLaws`）'
        + '——本模块不碰盘')
    }
    return reading
  }

  /**
   * **样式样例**这一位。读盘（选卡、版次、本章材料小节）在调用方
   * （`style-sample.js` 的 `readStyleSampleInput()`），本函数只守形状——本模块仍不碰盘。
   * 写作面两档与 `style-sample` 那一档共用这一份当值。
   */
  const styleSampleOf = () => {
    const sample = input.styleSample
    if (sample === null || typeof sample !== 'object'
      || !Number.isSafeInteger(Number(sample.version)) || Number(sample.version) < 1
      || typeof sample.path !== 'string' || sample.path === '') {
      throw new DispatchShapeError(`${spec.kind} 派单需要 styleSample（样式样例的版次与路径）：`
        + '读选卡／版次／本章材料小节那一步在调用方做（`style-sample.js` 的 `readStyleSampleInput()`）——本模块不碰盘')
    }
    return sample
  }

  /**
   * 本章 points 的那一份「要写的」：原样（没有 live 裁决）或 `points ∩ effective`（有 live 裁决）。
   *
   * 返回值直接铺进值块：`points` 是清单那几条，`pointsRawCount` 与 `pointsDerived` 只给渲染分清
   * 「outline 压根没写 points」与「写了 N 条、但全都不在『本书要写的』那一份里」——
   * ⛔ 不把后一件事印成前一件。`pointsDerived` 是**显式**的：不靠「某几个读数在不在」反推。
   */
  const chapterPointsValues = (chapter) => {
    const coverage = coverageOf()
    const raw = pointsOf(chapter)
    const derived = coverage.live.length > 0
    return {
      points: derived ? effectiveChapterPoints(raw, coverage.effective) : raw,
      pointsRawCount: raw.length,
      pointsDerived: derived,
    }
  }

  if (spec.kind === 'writing') {
    const n = Number(input.chapter)
    if (!Number.isSafeInteger(n) || n < 1) throw new Error('writing 派单需要 chapter（第几章，1 起）')
    const chapter = chapters[n - 1] ?? null
    if (chapter === null) throw new Error(`writing 派单的第 ${n} 章不在 outline 里`)
    // ⚠️ `shard` 只许**缺**或**合法**：缺＝只派一路（1）；填了不合法就响——它决定落盘分片号
    // （`工作区/分片/chapter-NN-MM.md`），静默归一成 1 会把「第 2 路」写进第 1 片（与本章
    // 「空着被点名、不替它编」同一口径）。0、负数、小数、NaN 都算填错。
    const shardRaw = input.shard
    const shard = shardRaw === undefined || shardRaw === null ? 1 : Number(shardRaw)
    if (!Number.isSafeInteger(shard) || shard < 1) {
      throw new Error(`writing 派单的 shard 不合法（${String(shardRaw)}）：第几号分片，1 起；不拆成多路就不用填`)
    }
    const gold = goldChapterNo(meta)
    const shardRel = chapterShardRel(n, shard)
    // 本章在知识链中的位置：**今天那两句章级的话照旧**（前章／后章），后面接当时的图那一份。
    const chain = chainText(chapters, n)
    // ⚠️ 次序（**形状**那一层）：知识链那一格先跑，边界那一格跟在后面。缺件的点名次序不在这里——
    // 已在入口按 `spec.inputs` 的声明次序点过（`graphInputs` 在前、`boundary` 在后）。
    const chainFeedText = chainFeedOfChapter(n).text
    const boundary = boundaryOf()
    // 清单取生效点集（同一处派生；⛔ 不在渲染处再过滤一遍）。
    const values = {
      ...base,
      label: `写第${n}章《${chapter.title ?? ''}》`,
      chapter: n,
      gold,
      title: chapter.title ?? '',
      targetWords: chapterWordsFloor(meta, n),
      ...chapterPointsValues(chapter),
      shard,
      material: materialFor(meta.sources, chapter.source),
      paths: {
        gold: chapterRelFor(meta.id, gold),
        chapter: chapterRelFor(meta.id, n),
        write: shardRel,
        styleSpec: DOC_PATH.styleSpec,
        outline: DOC_PATH.outline,
        explore: DOC_PATH.explore,
        knowledgeMap: DOC_PATH.knowledgeMap,
        styleLine: DOC_PATH.styleLine,
      },
      chain,
      // `{{本章知识链位置说明}}` 那一格＝章级那两句 ＋ 图上现算的知识链（**同一个槽，不新开**）。
      knowledgeChain: `${chain}\n\n${chainFeedText}`,
      // `{{体式写法指引}}` 那一格——选体式⇒那一节全文／没选⇒固定兜底句
      // （两档的分界与「选了但读不出」那一档写在 `formGuideOf()` 里，⛔ 不在这里再判一次）。
      formGuide: formGuideOf(),
      // `{{本章章节形态}}` 那一格（只有带组合的书有；老书是 `available:false`）。
      chapterForm: chapterFormOf(),
      // 那一格「本章不许写什么」（整批剔除集合 ＋ 逐条点名）——⛔ 不新开槽位，只进值块。
      boundary,
      // 写作面拿的那一版样例（派过的章按账本钉住，没派过用最新）。
      ...(input.styleSample === undefined || input.styleSample === null ? {} : { styleSample: styleSampleOf() }),
      route: routeOf(meta),
    }
    // `{{提示词包}}` 那一格（选中包的铁律 ＋ 一行 why；没选中⇒固定句）。
    values.promptPacks = promptPacksFor(spec.kind, values, input.shapeText, packLawsOf())
    // 调用方没给模板原文时这一遍没量模板的字符；`assembleDispatchPrompt()` 拿到 shapeText 后会按同一段重排。
    values.promptPacks.shapeKnown = typeof input.shapeText === 'string' && input.shapeText !== ''
    return values
  }

  if (spec.kind === 'gold-writing') {
    const n = goldChapterNo(meta)
    const chapter = chapters[n - 1] ?? null
    const source = brief?.chapterSource ?? chapter?.source ?? ''
    // 范例章那一格照旧先给「前置各章逐条」（`beforeChaptersText()`），后面接同一份图上现算的知识链。
    const beforeChapters = beforeChaptersText(chapters, n)
    // ⚠️ 次序（**形状**那一层）同 `writing`：知识链那一格先跑，边界那一格跟在后面。
    const chainFeedText = chainFeedOfChapter(n).text
    const boundary = boundaryOf()
    const values = {
      ...base,
      label: `最佳范例章 · 写第${n}章《${chapter?.title ?? brief?.title ?? ''}》`,
      chapter: n,
      title: brief?.title ?? chapter?.title ?? '',
      targetWords: chapterWordsFloor(meta, n),
      ...chapterPointsValues(chapter),
      shard: 1,
      material: materialFor(meta.sources, source),
      paths: {
        gold: chapterRelFor(meta.id, n),
        chapter: chapterRelFor(meta.id, n),
        write: chapterShardRel(n, 1),
        audit: auditRel(n),
        styleSpec: DOC_PATH.styleSpec,
        outline: DOC_PATH.outline,
        explore: DOC_PATH.explore,
        knowledgeMap: DOC_PATH.knowledgeMap,
        styleLine: DOC_PATH.styleLine,
      },
      chain: chainText(chapters, n),
      // `{{知识链前置小节}}` 那一格＝前置各章逐条 ＋ 图上现算的知识链（**同一个槽，不新开**）。
      // ⚠️ 槽名里那个「小节」是**已知的混轴债**（槽名说小节、机填物是章／卡那一轴），本票**不改槽名**：
      // 改名会让「槽位清单逐项相同」这条判据当场破，而「把机填物改成小节」在图上做不到（锚是材料局部
      // 的行段，图里没有小节边界——spec §5 明写不验「锚跨小节」）。债与理由记在当时的 `## Answer`。
      knowledgeChain: `${beforeChapters}\n\n${chainFeedText}`,
      // 范例章那一格同形——它是这本书的第一份成品，写法指引先给它。
      formGuide: formGuideOf(),
      // 范例章那一档同样拿「本章章节形态」（它是这本书的第一份成品）。
      chapterForm: chapterFormOf(),
      // 那一格「本章不许写什么」——这一档还多一条**下游成文**的指令（`style-spec` 两格）。
      boundary,
      // **样例是声音基线**——范例章按钉住的那一版样例定声音；定稿后范例章只作声音参考，
      // 结构与覆盖归体式铁律与写作规范（按域管优先级，渲染在 `styleSampleValueLines()`）。
      ...(input.styleSample === undefined || input.styleSample === null ? {} : { styleSample: styleSampleOf() }),
      route: routeOf(meta),
    }
    // 范例章那一档同样走提示词包（第一份成品先拿到这本书的铁律）。
    values.promptPacks = promptPacksFor(spec.kind, values, input.shapeText, packLawsOf())
    values.promptPacks.shapeKnown = typeof input.shapeText === 'string' && input.shapeText !== ''
    return values
  }

  /**
   * `{{体裁判据}}` 那一格（`spec.md` §7.2／ADR-0059 决策 4）。
   *
   * 三档分工写死：
   * · 没选体裁、或选的体裁包没有 `checks` ⇒ 填**固定句**（⛔ 空串／`null`）；
   * · `cross-audit` ⇒ 只给**模板路径指针**（`resources/references/subagent-prompts/<id>-audit-prompt.md`），
   *   不内联（这一站的值块也关了，两处一起守 12,000）；
   * · `audit`／`gold-audit` ⇒ 内联整份判据模板正文；
   * · 选了、声明了 `checks`、模板却读不出 ⇒ **响亮失败**（⛔ 不静默退化成「没选体裁判据」）。
   *
   * 读盘在调用方（`actions/chapters.js` 的 `DISPATCH_INPUT_READERS.formGuide`）：本函数仍是纯函数。
   */
  const auditGuideOf = () => {
    const reading = input.formGuide
    if (reading === null || typeof reading !== 'object') {
      throw new DispatchShapeError(`${spec.kind} 派单需要 formGuide（这本书选的体裁 ＋ 它的体裁判据读数）：`
        + '读盘在调用方做（`actions/chapters.js` 的 `DISPATCH_INPUT_READERS.formGuide`）——本模块不碰盘')
    }
    if (typeof reading.slug !== 'string' || reading.slug === '') {
      return { mode: 'none', text: AUDIT_GUIDE_EMPTY_SLOT_TEXT }
    }
    const guide = reading.auditGuide
    if (guide === null || guide === undefined) {
      // 这个体裁没有 `checks`：本模板原有审计项照判（⛔ 不是坏件、也不是「选了却没读出来」）。
      return { mode: 'none', text: AUDIT_GUIDE_EMPTY_SLOT_TEXT }
    }
    if (typeof guide.problem === 'string' && guide.problem !== '') {
      throw new DispatchShapeError(guide.problem)
    }
    const text = typeof guide.text === 'string' ? guide.text.trim() : ''
    if (text === '') {
      throw new DispatchShapeError(`${spec.kind} 派单：体裁「${reading.slug}」声明了 \`checks\`，但判据模板读不出来——`
        + '⛔ 不静默退化成「未选体裁判据」；把那份模板补回来再派')
    }
    const rel = typeof guide.rel === 'string' && guide.rel !== '' ? guide.rel : auditGuideRelFor(reading.slug)
    return spec.kind === 'cross-audit'
      ? { mode: 'pointer', rel, text: `resources/${rel}` }
      : { mode: 'inline', rel, text }
  }

  if (spec.kind === 'audit' || spec.kind === 'gold-audit') {
    const goldAudit = spec.kind === 'gold-audit'
    const n = goldAudit ? goldChapterNo(meta) : Number(input.chapter)
    if (!Number.isSafeInteger(n) || n < 1) throw new Error(`${spec.kind} 派单需要 chapter（第几章，1 起）`)
    const chapter = chapters[n - 1] ?? null
    // 章级审计那一档必须带跨轮交接（上一轮 findings ＋ 本轮 diff）。
    // 形状守在这里；读盘与渲染在调用方（`chapter-audit-rounds.js`），⛔ 本模块不碰盘。
    if (!goldAudit) {
      const round = input.auditRound
      if (round === null || typeof round !== 'object' || Array.isArray(round)
        || !Number.isSafeInteger(Number(round.round)) || Number(round.round) < 1
        || !Number.isSafeInteger(Number(round.limit)) || Number(round.limit) < 1
        || typeof round.previousFindingsText !== 'string' || round.previousFindingsText.trim() === ''
        || typeof round.diffText !== 'string' || round.diffText.trim() === '') {
        throw new DispatchShapeError('audit 派单需要 auditRound（本轮轮次／上限 ＋ 上一轮 findings 正文 ＋ 本轮正文 diff）：'
          + '读盘与渲染在调用方做（`chapter-audit-rounds.js` 的 `readAuditRoundInput()`）——'
          + '本模块不碰盘，也不替它编一份「没有上一轮」的交接')
      }
    }
    const values = {
      ...base,
      label: goldAudit ? `检查第${n}章 · 范例章` : `检查第${n}章`,
      chapter: n,
      title: chapter?.title ?? '',
      targetWords: null,
      points: pointsOf(chapter),
      shard: null,
      material: materialFor(meta.sources, chapter?.source ?? ''),
      paths: {
        chapter: chapterRelFor(meta.id, n),
        // 检查期发现双审：每一路写自己的报告文件（读盘侧在动作层给 `reportRel`），
        // 免得两路并发共用 `工作区/audit-NN.md`。其余时候仍是既有的那一份。
        audit: !goldAudit && typeof input.auditRound?.reportRel === 'string' && input.auditRound.reportRel !== ''
          ? input.auditRound.reportRel
          : auditRel(n),
        styleSpec: DOC_PATH.styleSpec,
        outline: DOC_PATH.outline,
        explore: DOC_PATH.explore,
        knowledgeMap: DOC_PATH.knowledgeMap,
        styleLine: DOC_PATH.styleLine,
      },
      chain: null,
      // 章级审计那一档要那一格「本章不许写什么」（范例章审计那一档**不在**那四份里，
      // 见 `BOUNDARY_DISPATCH_KINDS` 的注释）。⚠️ 「要不要这一位」问的是 `spec.inputs`（同一处声明，
      // `boundary` 那一位从 `BOUNDARY_DISPATCH_KINDS` 派生）——⛔ 这里不再直接比那张档名清单。
      boundary: spec.inputs.includes('boundary') ? boundaryOf() : undefined,
      route: routeOf(meta),
      // 章级审计的跨轮交接（两种槽位正文在 `dispatchSlots()` 里映射）。
      ...(goldAudit ? {} : { auditRound: input.auditRound }),
    }
    // 审计两档的 `{{提示词包}}` 与 `{{体裁判据}}`（选中体裁的 `## 铁律` 与判据模板）。
    // ⚠️ **次序是判据**（评审修补）：`promptPacksFor()` 的预算按 `values` 现值算「已占」，
    // 体裁判据是**内联进模板槽**的一大段正文（小说 3,693 字符）——先算 promptPacks 再赋
    // `auditGuide`，预算只会按固定兜底句（19 字符）量，少算约 3.6k，包就可能被多内联而顶破 12,000。
    // ⇒ 先把 `auditGuide` 放好，再让 `planPromptPacks()` 用同一把尺子排包。
    values.formGuide = formGuideOf()
    values.auditGuide = auditGuideOf()
    values.promptPacks = promptPacksFor(spec.kind, values, input.shapeText, packLawsOf())
    values.promptPacks.shapeKnown = typeof input.shapeText === 'string' && input.shapeText !== ''
    return values
  }

  if (spec.kind === 'material-survey') {
    // 这一档的值里带着**机器抽的读物**（每份转换稿的开头 N 字符 ＋ 标题行清单
    // ＋ 那份转换稿的路径）。抽取本身要读盘，而本模块**不碰盘**（同输入同输出）⇒ 由调用点现读现给
    // （`engine.materialSurveyInput`）。缺了就响：不给半份骨架，也不静默派一路「什么读物都没有」的判定
    // ——判定小助手拿不到读物，只会编角色出来。
    const survey = input.survey
    if (survey === null || typeof survey !== 'object' || !Array.isArray(survey.materials)) {
      throw new Error('material-survey 派单需要 survey（{headChars, materials:[{n,file,md,head,headings}]}）——机器抽读物要读盘，归调用点')
    }
    return {
      ...base,
      label: '书级材料判定',
      chapter: null,
      points: [],
      survey,
      paths: { judgment: MATERIAL_JUDGMENT_REL },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'close-reading') {
    const shards = okMaterialShards(meta.sources)
    const n = Number(input.material)
    const shard = shards.find((entry) => entry.n === n)
    if (shard === undefined) throw new Error(`close-reading 派单的材料号 ${String(input.material)} 不是一份转换完成的材料`)
    const md = convertedSourceRel(shard.source.md)
    // ⚠️ 这一份的**角色**逐字取自 `brief.parallelReads[].role`——那一份又
    // 逐号取自**判定产物**（`工作区/材料判定.json`，见 `engine.buildStageBrief`）。
    // ⛔ 不在这里回落 `meta.sources[].role`（老值只读、不冒充新事实），也⛔ 不在这里另读一遍盘
    // （本模块「同输入同输出」的纪律：读盘归调用点）。
    const row = (Array.isArray(brief?.parallelReads) ? brief.parallelReads : []).find((entry) => entry.n === n)
    const role = row?.role === undefined ? undefined : row.role
    return {
      ...base,
      label: `精读资料${n}`,
      chapter: null,
      material: { n, file: shard.source.file, md, stem: md.replace(/\.md$/u, ''), section: '', ...(role === undefined ? {} : { role }) },
      paths: { reading: readingRel(n), shard: knowledgeShardRel(n) },
      points: [],
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'alignment') {
    // 这一档的输入是**全部**知识地图分片（它读全部卡片），值就两样——
    // 分片清单与各材料的转换稿路径（判「同一件事」时按卡的 `anchor` 回读那一段）。
    // ⚠️ **这一档不落盘**：结论（跨材料的边 ＋ 合并）随回灌带回，由主笔当书级参数交工
    // （spec §3「书级那一份走主笔交工参数」）⇒ 它的「该产出的登记行」不能照搬这一步（explore）
    // 那张产物表（表里那两份是**精读**那一档的落点）——照搬就是让机器对小助手说一句假话。
    const shards = okMaterialShards(meta.sources)
    return {
      ...base,
      label: '跨材料对齐',
      chapter: null,
      points: [],
      materialSources: shards.map(({ n, source }) => ({ n, file: source.file, md: convertedSourceRel(source.md) })),
      shardPaths: shards.map(({ n }) => knowledgeShardRel(n)),
      registry: { ...base.registry, produce: ALIGNMENT_PRODUCE_NOTE },
      paths: { knowledgeMap: DOC_PATH.knowledgeMap },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'graph-review') {
    // 这一档的值**全部**是调用方读盘现算出来的那一份
    //（`readGraphReviewTarget(project)`：两条软读数 ＋ 按把握档排的注意力清单 ＋ standing 上下文）。
    // ⚠️ 缺了它这一档就没有任何可审的东西 ⇒ 响着失败（⛔ 不许静默拼一份「图是空的」出去：
    //    「没有图」这件事也必须是**读出来的事实**，由 `graphReviewTarget(null)` 那条路给
    //    `available:false`，不是由本函数兜底编一个）。
    const review = input.graphReview
    if (review === null || typeof review !== 'object') {
      throw new Error('graph-review 派单需要 graphReview（机器现算的注意力清单与两条软读数，来自 knowledge-graph-review.js）——本函数不读盘、也不替它编一份空图')
    }
    return {
      ...base,
      label: '知识点图审校',
      chapter: null,
      points: [],
      // 那一轮（上游 spec §5 落地清单第 5 条）：这一档**此前拿不到任何
      // 转换稿路径**——模板两处早就要求「回原文要定点」，那句话于是**无路径可依**（那一轮
      // §2-4 实撞）。这里照 `alignment` 那一档**同一个映射**补上各材料转换稿路径；⚠️ 渲染那一句
      // **只有一处**（下面 `renderDispatchValues()` 里那一行，两档共用），⛔ 不在这里另写措辞、
      // 也⛔ 不给别的档（其余几档要的是整份材料或一条路径，不是这一格）。
      materialSources: okMaterialShards(meta.sources).map(({ n, source }) => ({ n, file: source.file, md: convertedSourceRel(source.md) })),
      review,
      registry: { ...base.registry, produce: GRAPH_REVIEW_PRODUCE_NOTE },
      paths: { knowledgeMap: DOC_PATH.knowledgeMap },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'questionnaire-author') {
    // 这一档的值里最承重的那一份是**机器已选好的条目清单**
    // （逐片逐条，用的是 `selectSliceItems` 那一份）——它由**调用方**读盘现算当值传进来
    // （`readQuestionnaireAuthorTarget(project)`），与 `graphReview`／`edgeLedger` 同一条纪律：
    // 本函数不碰盘，没拿到就响（⛔ 不替它编一份空清单）。
    const author = input.questionnaireAuthor
    if (author === null || typeof author !== 'object' || !Array.isArray(author.slices)) {
      throw new DispatchShapeError('questionnaire-author 派单需要 questionnaireAuthor（机器已选好的条目清单）：'
        + '读合并件与取条那一步在调用方做（`actions/chapters.js` 的 `readQuestionnaireAuthorTarget()`）——'
        + '本模块不碰盘，也不替它编一份空清单')
    }
    const total = author.slices.reduce((sum, slice) => sum + (Array.isArray(slice?.items) ? slice.items.length : 0), 0)
    return {
      ...base,
      label: '写读者问卷题面',
      chapter: null,
      points: [],
      author: { ...author, total },
      // ⚠️ 这一档要的是**合并件**（不是知识地图那份共用文档）：子代理的语义来源就是它。
      paths: {
        knowledgeMap: DOC_PATH.knowledgeMap,
        questionnaireText: READER_QUESTIONNAIRE_TEXT_REL,
        intent: READER_QUESTIONNAIRE_INTENT_REL,
      },
      registry: { ...base.registry, produce: QUESTIONNAIRE_AUTHOR_PRODUCE_NOTE },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'questionnaire-analyze') {
    // 这一档的**三件注入**由**调用方**读盘／现算当值传进来
    // （`DISPATCH_INPUT_READERS.questionnaireAnalyze`）：① 提示词原文（`assembleDispatchPrompt` 重建）、
    // ② 意图件在不在、③ 回卷件在不在。与 `graphReview`／`edgeLedger` 同一条纪律：本函数不碰盘，
    // 没拿到就响；**三件缺一件也不派**（点名缺哪件，⛔ 不拿半份口径硬读）。
    const analyze = input.questionnaireAnalyze
    if (analyze === null || typeof analyze !== 'object') {
      throw new DispatchShapeError('questionnaire-analyze 派单需要 questionnaireAnalyze（三件注入的读数）：'
        + '读盘与重建提示词那一步在调用方做（`actions/chapters.js` 的 `readQuestionnaireAnalyzeTarget()`）——'
        + '本模块不碰盘，也不替它编一份空口径')
    }
    const injections = questionnaireAnalyzeInjectionReading({ ...analyze, authorPrompt: analyze.authorPrompt })
    if (!injections.ok) throw new DispatchShapeError(injections.message)
    return {
      ...base,
      label: '读读者情况问卷',
      chapter: null,
      points: [],
      analyze: { ...analyze },
      paths: {
        intent: READER_QUESTIONNAIRE_INTENT_REL,
        returned: READER_QUESTIONNAIRE_RETURNED_REL,
        verdict: READER_QUESTIONNAIRE_VERDICT_REL,
      },
      registry: { ...base.registry, produce: QUESTIONNAIRE_ANALYZE_PRODUCE_NOTE },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'style-sample') {
    // 这一档的输出就是 `工作区/样式样例-vN.md`，输入是选中的卡 ＋ 本章材料小节
    // （都由调用方读盘当值传进来）。值块与模板槽都从这一份 `styleSample` 里取，本模块不做推导。
    const sample = styleSampleOf()
    return {
      ...base,
      label: `样式样例 v${sample.version}`,
      chapter: null,
      points: [],
      styleSample: sample,
      paths: {
        sample: sample.path,
        material: typeof sample.material?.path === 'string' ? sample.material.path : null,
      },
      // 「你该产出的登记行」逐字就是样例路径（⛔ 不是 brief 里 gate 那一步的方案正文）。
      registry: { ...base.registry, produce: `${sample.path}（样式样例，机器按长度／选中卡／抄源验形状）` },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'cross-audit') {
    // 这一档多一份**机器现算的逐边清单**（`prereq` 边，跨章 ＋ 章内
    // 都在），它由**调用方**读盘算好**当值传进来**——`dispatchValues` 的纯函数纪律（不读时钟、不写
    // 随机数、**不碰盘**）不许在这里破：本模块一个字都不读盘，没拿到清单就响（⛔ 不替它编一份空的）。
    const ledger = input.edgeLedger
    if (ledger === null || typeof ledger !== 'object' || typeof ledger.text !== 'string' || typeof ledger.counts !== 'object') {
      throw new DispatchShapeError('cross-audit 派单需要 edgeLedger（机器现算的逐边清单）：读图那一步在调用方做，清单当值传进来（`cross-audit-ledger.js` 的 `readCrossAuditEdgeLedger()`）——本模块不碰盘，也不替它编一份空的')
    }
    const list = chapters.map((_chapter, index) => chapterRelFor(meta.id, index + 1))
    // ⚠️ 次序（**形状**那一层）：逐边清单那一格先跑，边界那一格跟在后面。缺件的点名次序在入口
    //（`spec.inputs`：`edgeLedger` 在前、`boundary` 在后），不在这里。
    const boundary = boundaryOf()
    const values = {
      ...base,
      label: '跨章审计',
      chapter: null,
      points: [],
      chapterPaths: list,
      totalChapters: list.length,
      // ⚠️ 清单**原样带过去**（本模块不改它一个字符、也不从它推导别的值）。
      edgeLedger: ledger,
      // 那一格「本章不许写什么」（这一档是**逐章核**：全书那一批剔除集合逐章核一遍）。
      boundary,
      paths: { report: productFamilyPath('跨章审计'), outline: DOC_PATH.outline, knowledgeMap: DOC_PATH.knowledgeMap, styleSpec: DOC_PATH.styleSpec, styleLine: DOC_PATH.styleLine },
      route: routeOf(meta),
    }
    // `{{提示词包}}`（must 内联）与 `{{体裁判据}}`（**只给路径指针**）。
    // ⚠️ 次序同审计两档（评审修补）：预算按 `values` 现值算「已占」，先把 `auditGuide` 放好再排包。
    values.formGuide = formGuideOf()
    values.auditGuide = auditGuideOf()
    values.promptPacks = promptPacksFor(spec.kind, values, input.shapeText, packLawsOf())
    values.promptPacks.shapeKnown = typeof input.shapeText === 'string' && input.shapeText !== ''
    return values
  }

  if (spec.kind === 'excerpt-pick') {
    const pick = input.excerptPick
    if (pick === null || typeof pick !== 'object' || Array.isArray(pick)
      || typeof pick.knowledgeMapRel !== 'string' || pick.knowledgeMapRel.trim() === ''
      || !Number.isSafeInteger(pick.knowledgePointsCount) || pick.knowledgePointsCount < 0) {
      throw new DispatchShapeError('excerpt-pick 派单需要 excerptPick（知识点图路径与知识点数）：'
        + '读盘在调用方做（`actions/chapters.js` 的 `DISPATCH_INPUT_READERS.excerptPick`）——本模块不碰盘、也不替它编一份空图')
    }
    return {
      ...base,
      label: '选材判簇（文海拾贝）',
      chapter: null,
      points: [],
      excerptPick: { knowledgeMapRel: pick.knowledgeMapRel, knowledgePointsCount: pick.knowledgePointsCount },
      paths: { knowledgeMap: DOC_PATH.knowledgeMap, selectionRecord: SELECTION_RECORD_REL },
      registry: { ...base.registry, produce: EXCERPT_PICK_PRODUCE_NOTE },
      route: routeOf(meta),
    }
  }

  if (spec.kind === 'pattern-select') {
    // 那一轮（`spec.md` D4／D5）：四份输入里**只有卡池与本书体式**要读盘，
    // 读盘在调用方（那一轮接线）——本函数是纯函数，没拿到就响，⛔ 不替它编一份空候选。
    const selection = input.patternSelect
    if (selection === null || typeof selection !== 'object' || !Array.isArray(selection.cards)) {
      throw new DispatchShapeError('pattern-select 派单需要 patternSelect（{ form, cards: [{id, text, label?}] }）：'
        + '读卡池与这本书的体式那一步在调用方做——本模块不碰盘，也不替它编一份空的候选清单')
    }
    const form = typeof selection.form === 'string' && selection.form.trim() !== '' ? selection.form.trim() : null
    // 章目录逐章折成纯数据：材料定位与知识点都走本模块既有的那两个函数（⛔ 不另写一份减法）。
    const chapterRows = chapters.map((chapter, index) => ({
      n: index + 1,
      title: typeof chapter?.title === 'string' ? chapter.title : '',
      source: typeof chapter?.source === 'string' ? chapter.source : '',
      points: pointsOf(chapter),
      material: materialFor(meta.sources, chapter?.source ?? ''),
    }))
    const materials = okMaterialShards(meta.sources)
      .map(({ n, source }) => ({ n, file: source.file, md: convertedSourceRel(source.md) }))
    // 候选清单先算一遍（它自己会挡坏卡）：值里存的是**折好的三行**所需的最小面，
    // 渲染与判据共用 `patternSelectValueLines()`。
    const candidates = selection.cards.map((card) => ({
      id: typeof card?.id === 'string' ? card.id.trim() : '',
      text: typeof card?.text === 'string' ? card.text : '',
      ...(typeof card?.label === 'string' && card.label !== '' ? { label: card.label } : {}),
    }))
    // 先跑一次渲染：坏卡（缺两句／缺 id／重复）在这里就响，而不是等拼装期。
    patternSelectCandidateLines(candidates)
    // 起点那一格先折形状（坏形状在这里响亮失败），无起点 ⇒ `null`。
    const starterPack = patternSelectStarterPackOf(selection)
    const starterLabel = starterPack === null ? '' : ` · 起点 ${starterPack.id}`
    return {
      ...base,
      label: `选卡：${chapterRows.length} 章 · ${candidates.length} 张候选${starterLabel}`,
      chapter: null,
      points: [],
      patternSelect: { form, chapters: chapterRows, materials, candidates, starterPack },
      // 选择规则里的数字与底线**从各自那一处派生**（⛔ 模板里不手写第二份）。
      rules: {
        requiredLines: [...compositionRequiredLinesForRoute(routeOf(meta))],
        waivedLines: [...COMPOSITION_BOOK_WAIVED_LINES],
        maxBlocks: CHAPTER_FORM_MAX_BLOCKS,
        maxChars: CHAPTER_FORM_BLOCK_MAX_CHARS,
      },
      contract: { keys: [...PATTERN_SELECT_CONTRACT_KEYS], json: patternSelectContractJson() },
      paths: {
        outline: DOC_PATH.outline,
        styleSpec: DOC_PATH.styleSpec,
        invariants: `resources/${INVARIANTS_REL}`,
        form: form === null ? null : `resources/references/forms/${form}.md`,
      },
      registry: {
        ...base.registry,
        produce: '（这一档不落盘：四格 JSON 随最终回复带回，由主笔在 stage-submit(outline) 当 values 交工——章节骨架是主笔的落点，不是你的）',
      },
      route: routeOf(meta),
    }
  }

  // final-check
  const n = Number(input.scope)
  const scope = (Array.isArray(brief?.finalScopes) ? brief.finalScopes : []).find((row) => row.n === n)
  if (scope === undefined) throw new Error(`final-check 派单的分路号 ${String(input.scope)} 不在这一次的分查范围里（finalScopes）`)
  // ⚠️ 报告落点**不许兜底**（复核 N4）：`finalScopes[].report` 逐字来自 brief（`engine.js` 恒设），
  // 缺了就响——原先这里 `?? finalAuditReportRel(n)` 会替它编一个「看起来对」的路径，
  // 与同模块「认不出就点名、不替它编」的口径相反。
  const reportRel = scope.report
  if (typeof reportRel !== 'string' || reportRel.trim() === '') {
    throw new Error(`final-check 派单的第 ${n} 路没有报告落点（finalScopes[].report 逐字来自 brief）——机器不替它编一个路径`)
  }
  const values = {
    ...base,
    label: `最后检查 第${n}路`,
    chapter: null,
    points: [],
    scope: { n, scope: scope.scope, report: reportRel },
    paths: { report: reportRel },
    route: routeOf(meta),
  }
  // `{{提示词包}}` 那一格（与写作/审计三档同一个选择器与同一个读点）。
  // 没有选中包时由 `planPromptPacks()` 给固定句（`PACK_EMPTY_SLOT_TEXT`），⛔ 空串／`null`。
  values.formGuide = formGuideOf()
  values.promptPacks = promptPacksFor(spec.kind, values, input.shapeText, packLawsOf())
  values.promptPacks.shapeKnown = typeof input.shapeText === 'string' && input.shapeText !== ''
  return values
}

// ── 占位符与值块（拼装与判据共用这一段）────────────────────────────────────

/** `{{提示词包}}` 那一格：选中包的正文（或固定句）。⛔ 空串。 */
const packSlotTextOf = (values) => (typeof values?.promptPacks?.text === 'string' && values.promptPacks.text !== ''
  ? values.promptPacks.text
  : PACK_EMPTY_SLOT_TEXT)

/** `{{体裁判据}}` 那一格（内联正文／路径指针／固定句）。⛔ 空串。 */
const auditGuideSlotTextOf = (values) => (typeof values?.auditGuide?.text === 'string' && values.auditGuide.text !== ''
  ? values.auditGuide.text
  : AUDIT_GUIDE_EMPTY_SLOT_TEXT)

/**
 * `cross-audit` 关掉值块之后，原来住在值块里的「本章不许写什么」那一格改走模板槽。
 * 渲染只住 `reader-boundary.js` 那一份（⛔ 不在这里另写措辞）；没拿到读数时如实说没拿到。
 */
const boundarySlotTextOf = (values, kind) => {
  if (values?.boundary === null || values?.boundary === undefined) {
    return '（这一档没拿到读者边界读数——按本模板正文核）'
  }
  return readerBoundaryDispatchLines(values.boundary, { kind }).join('\n')
}

/**
 * `cross-audit` 的 `{{逐边清单}}` 那一格。
 *
 * 值块关了之后，原来住在值块里的**条数对账句**改随这一格进模板：判「通过」时逐字照抄的那一行
 * 与清单正文必须在同一处给（模板正文里那两段话不可能指回一个不存在的值块）。判定只住这里一处。
 */
function crossAuditLedgerSlotTextOf(values) {
  const ledger = values?.edgeLedger
  const counts = ledger?.counts
  if (counts === null || typeof counts !== 'object' || Array.isArray(counts)) return null
  if (typeof ledger?.text !== 'string' || ledger.text === '') return null
  return [
    `- 逐边清单（机器现算的 \`prereq\` 边，逐条见下）：共 ${counts.total} 条（跨章 ${counts.across}／章内 ${counts.within}），其中章序倒置 ${counts.inverted} 条`,
    `- 「知识递进链」判「通过」时逐字照抄的交代行：${ledgerClaimLine(counts)}`,
    '',
    ledger.text,
  ].join('\n')
}

/**
 * 一个 `{{占位符}}` 该填什么。填不出来时返回 `undefined` ⇒ 拼装器报断线（**不许**留半份骨架）。
 *
 * 两条纪律：
 * · 不变量那两个槽位（`{{pure-blueprint: I1-I9}}` / `{{human-readable: …}}`）的**值写在槽位名里**
 *   ——编号随模板走，本模块不另抄一份；按本书路线只填适用的那一半，另一半写明不适用。
 * · 值一律来自 `dispatchValues()`，这里**不做推导**（推导只住在上面那一处）。
 */
export function dispatchSlots(kind, values) {
  const spec = dispatchKindSpec(kind)
  if (spec === null) throw new Error(`未知派单类型：${String(kind)}`)
  const p = values.paths ?? {}
  const mat = values.material ?? null
  /**
   * 源材料认不出形状时，那三个槽位填**一条点名**而不是留空／报断线：
   * 形状是好的（模板一个字没缺），缺的是**这一本书的值**——点名它，让子代理与主笔都看见，
   * 比让整条派单走不下去更诚实（同 points 清空那一路的口径：空着被点名，不拿别的顶上）。
   */
  const materialUnresolved = '（⚠️ 机器认不出本章 source 的形状，这一格要主笔补——见值块里的点名）'
  const matStem = mat === null ? null : (mat.note !== undefined ? materialUnresolved : mat.stem)
  const matMd = mat === null ? null : (mat.note !== undefined ? materialUnresolved : mat.md)
  const matSection = mat === null ? null : (mat.note !== undefined ? materialUnresolved : mat.section)
  const common = {
    'style-spec.md 路径': p.styleSpec,
    'outline.md 路径': p.outline,
    'explore.md 路径': p.explore,
    'knowledge-map.json 路径': p.knowledgeMap,
    'style-line.md 路径': p.styleLine,
  }
  // 共用层派发模板改成**形态无关的路径槽**。这些槽只给
  // **真用到它的那一档**（⛔ 不塞进 `common`：一个槽在所有档里都出现，等于把一个错误映射
  // 藏进别的档的模板里），值仍由本书实际路径填；不改变注入面与模板承重段。
  const writingPaths = {
    '知识点清单路径': p.knowledgeMap,
    '章正文路径': p.chapter,
    '本章分片路径': p.write,
  }
  const auditPaths = {
    '审计报告路径': p.audit,
    '章正文路径': p.chapter,
    '知识点清单路径': p.knowledgeMap,
  }
  const kindSlots = {
    writing: {
      '金标准章路径': p.gold,
      '范例章号': Number.isSafeInteger(values.gold) ? String(values.gold) : null,
      '材料文件': matStem,
      '材料/转换稿 材料路径': matMd,
      '本章源材料小节': matSection,
      '本章知识链位置说明': values.knowledgeChain,
      // 这一格的值**已经判好**（选体式⇒那一节全文／没选⇒固定兜底句），
      // 由 `dispatchValues()` 的 `formGuideOf()` 给；本函数只映射，⛔ 不在这里再判一次两档。
      // 旧槽 `{{体式写法指引}}` 在这两档**退休**（模板里已无此槽）；
      // 映射一并删掉——留着就是第二套填法，`{{提示词包}}` 是唯一的正文出口。
      // `{{提示词包}}`（选中包的铁律整节 ＋ 一行 why；没选中⇒固定句）。
      '提示词包': packSlotTextOf(values),
      // `{{本章章节形态}}`——本章那几块的正文（不是路径）；没有组合 ⇒ 整行不出现。
      '本章章节形态': values.chapterForm?.available === true ? values.chapterForm.text : DISPATCH_SLOT_ABSENT,
      ...common,
      ...writingPaths,
    },
    'gold-writing': {
      '章号': values.chapter === null ? null : String(values.chapter),
      '章标题': values.title ?? null,
      // 样例是范例章的种子；没有样例时如实写「没有」，不留空槽。
      '样式样例路径': typeof values.styleSample?.path === 'string' && values.styleSample.path !== '' ? values.styleSample.path : '（这本书还没有样式样例）',
      '样式样例版本': Number.isSafeInteger(values.styleSample?.version) ? String(values.styleSample.version) : '（未生成）',
      '材料/转换稿 材料路径': matMd,
      '本章源材料小节': matSection,
      '知识链前置小节': values.knowledgeChain,
      // 范例章同槽（第一份成品先拿这本书的铁律）。
      '提示词包': packSlotTextOf(values),
      // 范例章同槽（只有带组合的书有；老书整行不出现）。
      '本章章节形态': values.chapterForm?.available === true ? values.chapterForm.text : DISPATCH_SLOT_ABSENT,
      ...common,
      ...writingPaths,
      '写作规范路径': p.styleSpec,
      '审计报告路径': p.audit,
    },
    audit: {
      '审计对象：范例章 / 某章 / 附录 / 约束或基础设施文件路径': p.chapter,
      '材料文件': matStem,
      '源文件路径': matMd,
      // 审计三档的 `{{提示词包}}`（选中体裁包铁律）与 `{{体裁判据}}`（这一档内联全文）。
      '提示词包': packSlotTextOf(values),
      '体裁判据': auditGuideSlotTextOf(values),
      // 同一份派单里**同时**给上一轮 findings（含状态）与本轮正文 diff。
      // 值只从 `dispatchValues()` 那份 `auditRound` 取；缺了在那一档入口已响亮失败。
      '上一轮 findings（含每条状态）': typeof values.auditRound?.previousFindingsText === 'string'
        ? values.auditRound.previousFindingsText
        : null,
      '本轮正文改动（相对上一轮）': typeof values.auditRound?.diffText === 'string'
        ? values.auditRound.diffText
        : null,
      ...common,
      ...auditPaths,
    },
    'gold-audit': {
      '提示词包': packSlotTextOf(values),
      '体裁判据': auditGuideSlotTextOf(values),
      ...common,
      ...auditPaths,
    },
    // 判定那一档的模板只认这一个槽位（读物与路径都在值块里，
    // 模板不重复它们——值块是机器填的那一份）。
    'material-survey': { '材料判定产物路径': MATERIAL_JUDGMENT_REL },
    'close-reading': {
      ...common,
      '精读细目路径': p.reading,
      '分片路径': p.shard,
      '材料序号': mat === null ? null : String(mat.n),
    },
    // 对齐那一档的模板**不带占位符**（它要的值都在值块里：
    // 分片清单、各材料转换稿、合并件落点）⇒ 这一格只给共用文档路径，不给它编槽位。
    'alignment': { ...common },
    // 审校那一档的模板同样**不带占位符**（图、清单、standing
    // 都在值块里给）⇒ 与对齐那一档同形：只给共用文档路径，不编槽位。
    'graph-review': { ...common, '知识点清单路径': p.knowledgeMap },
    // 选材判簇那一档：模板只有输出契约那一格；路径与条数都在值块里。
    'excerpt-pick': { ...common, '知识点清单路径': p.knowledgeMap, '输出契约JSON': excerptPickContractJson() },
    // 写卷那一档的模板同样**不带占位符**（合并件、两个交付
    // 路径、条目清单、字数上限都在值块里给）⇒ 与审校那一档同形：只给共用文档路径，不编槽位。
    'questionnaire-author': { ...common, '知识点清单路径': p.knowledgeMap },
    // 读卷那一档的模板同样**不带占位符**（三件注入、落盘路径、
    // 交工形状都在值块里给）⇒ 与写卷那一档同形：只给共用文档路径，不编槽位。
    'questionnaire-analyze': { ...common },
    'cross-audit': {
      '全部章路径清单': (values.chapterPaths ?? []).join('、'),
      'N': values.totalChapters === undefined ? null : String(values.totalChapters),
      // 清单那一格的正文逐字来自 `dispatchValues()` 带过来的值
      // （本模块**不生成清单**：它由调用方读盘现算，见 `cross-audit-ledger.js`）。
      // 值块关闭后，条数对账句与清单正文一起进这一格（见 `crossAuditLedgerSlotTextOf()`）。
      '逐边清单': crossAuditLedgerSlotTextOf(values),
      // 值块关了，但「这一份派单跟的是哪份模板」「主笔叮嘱了什么」两位不能跟着消失——
      // 它们现在是**模板槽**（与其余槽同一条纪律：值一律来自 `dispatchValues()`）。
      '模板路径': `resources/${spec.shapeRel}`,
      '主笔的叮嘱': typeof values.note === 'string' && values.note !== ''
        ? values.note
        : '（无额外叮嘱——照上面的值与后面的模板照做）',
      // 原来住在值块里的「本章不许写什么」那一格，值块关掉后走模板槽（逐章核照旧）。
      '本章不许写什么': boundarySlotTextOf(values, spec.kind),
      // `{{提示词包}}`（must 内联）与 `{{体裁判据}}`（**只给模板路径指针**，不内联）。
      '提示词包': packSlotTextOf(values),
      '体裁判据': auditGuideSlotTextOf(values),
      ...common,
      '跨章审计报告路径': p.report,
      '知识点清单路径': p.knowledgeMap,
    },
    // 样例那一档的五个槽（选中的卡／本章材料小节／材料路径／版次／落点）。
    // ⚠️ 选卡与材料都是**当值**，渲染只从 `values.styleSample` 取，⛔ 不在这里另读盘。
    'style-sample': {
      '选中的卡': styleSampleCardLines(values.styleSample),
      '本章材料小节': typeof values.styleSample?.material?.text === 'string' && values.styleSample.material.text !== ''
        ? values.styleSample.material.text
        : '（这一版机器没拿到本章材料小节——先回站 5 确认材料在盘上）',
      '材料路径': typeof values.styleSample?.material?.path === 'string' ? values.styleSample.material.path : '（材料路径读不出）',
      '样式样例版本': String(values.styleSample?.version ?? ''),
      '样式样例路径': typeof values.styleSample?.path === 'string' ? values.styleSample.path : '',
      ...common,
    },
    // 第 14 档的六个槽——四个是**规则里的数字与编号**（从 `composition.js`
    // ／`format-spec.js` 的常量派生），一个是契约骨架（字段名从 `composition.js` 派生），
    // 一个是底线原文路径。模板里⛔ 不手写第二份，改常量就改这一档的正文。
    'pattern-select': {
      '不变量原文路径': p.invariants,
      '必覆盖底线': (values.rules?.requiredLines ?? []).join('／'),
      '书级豁免底线': (values.rules?.waivedLines ?? []).join('／'),
      '每章块数上限': Number.isSafeInteger(values.rules?.maxBlocks) ? String(values.rules.maxBlocks) : '',
      '每块字符上限': Number.isSafeInteger(values.rules?.maxChars) ? String(values.rules.maxChars) : '',
      '输出契约JSON': typeof values.contract?.json === 'string' ? values.contract.json : '',
    },
    'final-check': {
      // 这一档的形状出处是 `audit-and-testing.md` 的「### 终检分查」一节，
      // `{{提示词包}}` 由值块按选中体裁包填（没选中⇒固定句；⛔ 空串／`null`／未填槽）。
      '提示词包': packSlotTextOf(values),
      ...common,
      '终检分查报告路径': p.report,
    },
  }
  return kindSlots[spec.kind] ?? {}
}

/** 一个槽位名是不是「按路线二选一」的不变量槽；是则返回它适用的那一半（不适用时给一句说明）。
 *
 * ⚠️ 左半那两个名字（`pure-blueprint` / `human-readable`）是**模板槽位名**，不是 `meta.route` 的取值——
 * 右边那个比较值才是 route 取值（写点只产 `'human'` / `'blueprint'`；那一轮
 * 正名前这里写的是 `'human-readable'`，于是「自己也要读」的书拿到的是给 AI 老师用的那一半）。
 * ⛔ 两条词汇别互相借：槽位名随模板走，route 取值随 `meta.route` 走。 */
function routeSlotValue(name, route) {
  const match = /^(pure-blueprint|human-readable)\s*:\s*(.+)$/u.exec(String(name ?? ''))
  if (match === null) return undefined
  const blueprint = match[1] === 'pure-blueprint'
  const mine = blueprint ? route !== 'human' : route === 'human'
  return mine ? match[2].trim() : '（这本书不走这一条路线，看前一半）'
}

/** 把模板里的占位符按本书实际值填掉；填不出来的那个槽位**响着失败**（点名是哪一个）。
 *
 * `slotOverrides` 只给「算预算时把某一格记成空」这一种用途（`promptPackBudget`）：**覆盖值允许是空串**，
 * 因为那一次量的就是「不含这一格」的正文。⛔ 别拿它给生产路径塞值——生产值一律来自 `dispatchSlots()`。
 */
function fillSlots(kind, shapeText, values, slotOverrides = {}) {
  const slots = dispatchSlots(kind, values)
  const hasOverride = (raw) => Object.prototype.hasOwnProperty.call(slotOverrides, raw)
  const slotValueOf = (raw) => {
    if (hasOverride(raw)) return slotOverrides[raw]
    const fromRoute = routeSlotValue(raw, values.route)
    return fromRoute !== undefined ? fromRoute : slots[raw]
  }
  // **可选槽**（值为 {@link DISPATCH_SLOT_ABSENT}）⇒ 去掉它所在的那一整行。
  // ⚠️ 先按行筛、再填：只去掉「这一行里有缺省槽」的行，别的行逐字不动（老书派单形状因此不变）。
  // ⚠️ 一行里若同时有可选槽与别的槽，整行都会消失——模板作者不许把两种槽写在同一行（今天没有）。
  const kept = String(shapeText ?? '').split('\n').filter((line) => {
    const names = [...line.matchAll(/\{\{([^{}]*)\}\}/gu)].map((match) => match[1].trim())
    return !names.some((name) => !hasOverride(name) && slotValueOf(name) === DISPATCH_SLOT_ABSENT)
  }).join('\n')
  const filled = kept.replace(/\{\{([^{}]*)\}\}/gu, (_all, name) => {
    const raw = name.trim()
    // ⚠️ 覆盖值允许是空串（`promptPackBudget()` 量「不含这一格」的正文就靠它）；生产值仍走下面那条非空闸。
    if (hasOverride(raw)) return slotOverrides[raw]
    const value = slotValueOf(raw)
    if (typeof value !== 'string' || value === '') {
      throw new DispatchShapeError(`派单模板里的占位符「{{${raw}}}」机器不知道怎么填（${dispatchKindSpec(kind).shapeRel}）——`
        + '模板是形状的唯一出处，填不出来的槽位不许静默留半份骨架：要么把它从模板里去掉，要么在 dispatchSlots() 里给它一个逐字来自 brief/meta 的值')
    }
    return value
  })
  const leftover = /\{\{([^{}]*)\}\}/u.exec(filled)
  if (leftover !== null) {
    throw new DispatchShapeError(`填完之后还剩占位符「{{${leftover[1].trim()}}}」——值里不许再带占位符（同输入同输出的前提）`)
  }
  return filled
}

/** 形状断线（模板缺了承重的那一段／占位符填不出来）——**不是**请求参数错，是仓库里的形状出错。 */
export class DispatchShapeError extends Error {
  constructor(message) {
    super(message)
    this.name = 'DispatchShapeError'
  }
}

/** 值块里的一行**点名**（空的／认不出的值各自说清是哪一格，不静默略过）。 */
function missingLine(what, why) {
  return `- ⚠️ ${what}：${why}——机器不替它编，也不拿别的章顶上；请主笔先补（或交办里点出来）。`
}

/** 本章知识点清单那一段（清空 ⇒ **空着被点名**，绝不拿上一章的串）。 */
function pointsLines(values, spec) {
  // 只有写作面两档带 `pointsDerived`（清单取的是生效点集）；审计那两档的清单仍是 outline 原样。
  const derived = values.pointsDerived === true
  if (values.points.length === 0) {
    // 全被排除与 outline 真没写点是**两件事**——⛔ 不许合成同一句，
    // 也⛔ 不许复用 `missingLine()` 那句「请主笔先补」：刚说「没有要覆盖的点」又要人补被划掉的，
    // 正是 F2 要治的自相矛盾。
    if (derived && values.pointsRawCount > 0) {
      return [`- 本章知识点清单（points）：outline 第 ${values.chapter} 章的 ${values.pointsRawCount} 条 points `
        + '都不在「本书要写的」那一份里（人已划掉的；有知识地图时，地图外的也不在）——'
        + '本章没有要覆盖的点（这与「outline 没写 points」是两件事）；按 outline 的其余内容正常写，不必把点补回来。']
    }
    return [missingLine('本章知识点清单（points）', `outline 第 ${values.chapter} 章的 points 是空的`)]
  }
  // ⚠️ 措辞按**角色**分档：写的那几档是「写完逐条打钩」，审的那两档是「逐条打钩核有没有交代」——
  // 值块与量法共用是对的，但别让审计员读到「写完」这种写作向的字（复核 N7；「打钩」这个说法
  // 是仓里的通用口径，审计模板自己也用它）。
  const tail = spec.kind === 'audit' || spec.kind === 'gold-audit'
    ? '逐条打钩核这几条有没有交代'
    : '写完逐条打钩'
  // 有 live 裁决时清单已经是「本书要写的」那一份 ⇒ 抬头⛔ 不许再说
  // 「逐条来自 outline 第 N 章的 points」（那是假话）；无 live 裁决时逐字不变，审计两档也不跟着改口。
  // ⚠️ 不说「都被人划掉了」：有知识地图时，地图外的 points 也会被交集拿掉（与 `effectiveChapterPoints`
  // 的注释同一个窄处），只点名一个原因就会说假话。
  const source = derived
    ? `逐条来自「本书要写的」那一份（outline 第 ${values.chapter} 章的 points 减去人已划掉的；有知识地图时，地图外的也不在清单里）`
    : `逐条来自 outline 第 ${values.chapter} 章的 points`
  return [
    `- 本章知识点清单（${source}；${tail}）：`,
    ...values.points.map((point) => `  - ${point}`),
  ]
}

/** 源材料定位那一行。 */
function materialLine(material) {
  if (material === null) return []
  if (material.note !== undefined) return [missingLine('本章源材料定位', material.note)]
  const section = material.section === '' ? '' : ` 的「${material.section}」一节`
  return [`- 本章源材料定位：资料${material.n}：${material.section === '' ? '（没写小节）' : material.section} → \`${material.md}\`${section}`]
}

/**
 * 判定小助手的那份**读物**（当时立起来，R5 改过形状）
 * ——每份转换稿一段：序号 ＋ 转换稿路径 ＋ 原件名 ＋ **有界读法**（读哪一段／读哪几行）。
 *
 * ⚠️ **从那一轮起正文不再内联**（先例＝ `close-reading` 那一支：机器只给路径，材料正文由小助手自己读）。
 * 换掉的正是原先那两件当值读物（开头 N 字符正文 ＋ 整份标题行清单）；**界没有变**：
 * · 读法①＝读**开头 `MATERIAL_SURVEY_HEAD_CHARS` 个字符**为止（原先机器就是**按字符数截**这一段）；
 * · 读法②＝读整份文件的 `^#{1,6} ` **标题行**（⛔ 不许把界收到前 N 字符那一截里，深处的标题行原先靠它带出来）。
 * ⚠️ 代价如实写：**多一趟读盘 × N 份**。收益＝派单件不再随源数增长。
 */
function surveyLines(values) {
  const rows = Array.isArray(values.survey?.materials) ? values.survey.materials : []
  if (rows.length === 0) {
    return [missingLine('材料判定的读物（每份转换稿的路径 ＋ 有界读法）', '本次一份转换完成的源都没有——零源书不派这一路')]
  }
  const headChars = Number.isSafeInteger(values.survey?.headChars) ? values.survey.headChars : MATERIAL_SURVEY_HEAD_CHARS
  // ── 那一轮 · R5（先例＝ `close-reading` 那一支）────────────────
  // 原先这里把每份转换稿的**开头 N 字符正文**与**整份标题行清单**当值内联进派单件（随书增长：
  // 一份一段，N 份就是 N 段）。从那一轮起改成「**路径 ＋ 有界读法**」——正文由小助手自己按界去读。
  // ⚠️ **代价如实写**：多一趟读盘 × N 份。收益＝派单件不随源数增长（机器原先截那 N 段，
  // 截了还是要传，传了还是占上下文）。
  // ⚠️ **界就是机器原先那两件读物各自的界**：①开头 `headChars` 个**字符**（机器原先按字符数截的
  // 就是这个界，⛔ 不是机器挑的重点）；②整份的 `^#{1,6} ` 标题行（**不限前 N 字符**——深处的标题行
  // 原先就靠这一件带出来，界不能收）。两半缺一，这条指针就会变成「读一次爆一次」。
  const lines = [`- 机器**不替你抽转换稿正文**了（R5）：读物是每份转换稿的**路径 ＋ 有界读法**，自己按下面的界去读（**多一趟读盘**是这条的代价；下面都是**书夹相对**路径，先 cd 到本书夹或按它拼绝对路径）：`]
  for (const row of rows) {
    lines.push(`  - 资料${row.n}：转换稿 \`${row.md}\`（原件 ${row.file}）`)
    if (row.unreadable === true) {
      lines.push(`    - ⚠️ 机器读不出这份转换稿（\`${row.md}\`）——按这条路径自己读它；确实读不出来就照实说。`)
      continue
    }
    lines.push(`    - 有界读法①（判角色够用就停）：读它的**开头 ${headChars} 字符**为止。`)
    lines.push(`    - 有界读法②（要看目录时）：读它的 \`^#{1,6} \` **标题行**——整份文件的标题行都要（第 ${headChars} 字符之后的不许漏），⛔ 别把正文整份读进来。`)
  }
  lines.push('  - ⛔ 抽不到标题行的情形不再由机器替你表态：自己读了才下结论，⛔ 不许假装有目录（兜底＝上面的路径 ＋ 读法①）。')
  return lines
}

/**
 * 样式样例的**值块行**（写作面两档与样例那一档共用一份措辞）。
 *
 * 路径逐字出现（当时的声明路径闸自动管住）；`styleSample` 这一位是**当值**，读盘在调用方。
 */
export function styleSampleValueLines(sample) {
  if (sample === null || sample === undefined || typeof sample !== 'object') return []
  const status = sample.available === true
    ? ''
    : '（盘上还没有这一版：本书无样式样例；按体式铁律、写作规范与风格线写）'
  const pinned = sample.pinned === true ? `，本章钉版 v${sample.version}` : ''
  const lines = [
    `- 样式样例（v${sample.version}${pinned}；路径：\`${sample.path}\`）${status}`,
    `- 写法优先级（按域）：${sample.precedence ?? '结构／覆盖／不变量：体式铁律＋写作规范；声音／节奏：风格线 > 样式样例 > 范例章（范例章只作声音参考）'}`,
    `- 全书选卡记录（不是本章块表；本章块表见章节形态）：${(sample.cards ?? []).map((card) => card.label).join('、') || '（没选卡）'}`,
  ]
  if (typeof sample.material?.path === 'string' && sample.material.path !== '') {
    const suffix = sample.kind === 'style-sample' ? '（样例只写这一节里的内容）' : ''
    lines.push(`- 本章材料小节：\`${sample.material.path}\`${suffix}`)
  }
  return lines
}

/** 样例模板的 `{{选中的卡}}` 那一格（三张卡逐条给人话名与它管什么）。 */
export function styleSampleCardLines(sample) {
  const cards = Array.isArray(sample?.cards) ? sample.cards : []
  if (cards.length === 0) return '（这一版没有选中任何卡——先回站 5 选卡）'
  return cards.map((card) => {
    const kind = card.kind === 'style' ? '风格卡' : card.kind === 'form' ? '体式卡' : '板块卡'
    const why = typeof card.description === 'string' && card.description !== '' ? `：${card.description}` : ''
    return `- ${kind}「${card.label}」${why}`
  }).join('\n')
}

/**
 * `excerpt-pick` 值块：知识点图路径与条数、选材规则（最高分簇）与输出契约（机器可验的字段名）。
 * 渲染只此一处；拼装判据按行核它确实进了 prompt。
 *
 * @param {object} values `dispatchValues('excerpt-pick', …)` 的返回
 * @returns {string[]}
 */
export function excerptPickValueLines(values) {
  const pick = values?.excerptPick ?? {}
  const mapRel = typeof pick.knowledgeMapRel === 'string' && pick.knowledgeMapRel !== ''
    ? pick.knowledgeMapRel
    : (values?.paths?.knowledgeMap ?? productFamilyPath('知识地图'))
  const count = Number.isSafeInteger(pick.knowledgePointsCount) ? pick.knowledgePointsCount : 0
  return [
    `- 知识点图路径：\`${mapRel}\`（knowledgePoints 共 ${count} 条——逐条读每条 title 与 summary，值块不替你抄内容）`,
    '- 选材规则：把知识点按教学价值与主线归成若干候选簇；每簇给一个一维分值（必须是数）＋一句理由；选分值最高的那一簇（选中簇成员不超过 20 条）。',
    `- 输出契约（严格 JSON，只交一个 \`\`\`json 围栏，⛔ 不收散文）：${excerptPickContractLine()}`,
    `- 选材记录落点：${values?.paths?.selectionRecord ?? SELECTION_RECORD_REL}（由机器校验后落盘，⛔ 你不写）`,
  ]
}

/**
 * 值块的正文行（**拼装与判据共用**：两处不会各写一套说法）。
 *
 * @param {string} kind
 * @param {object} values {@link dispatchValues} 的返回
 * @returns {string[]} 行数组（不含块标题）
 */
export function dispatchValueLines(kind, values) {
  const spec = dispatchKindSpec(kind)
  if (spec === null) throw new Error(`未知派单类型：${String(kind)}`)
  const lines = [
    `- 派单类型：${values.kindLabel}（kind=${spec.kind}）｜这一档属于「${spec.stage}」那一段`,
    `- 模板（形状的唯一出处）：resources/${spec.shapeRel}${spec.section === undefined ? '' : ` 的「${spec.section}」那一节`}`,
  ]
  if (values.resourceRoot !== null && values.resourceRoot !== undefined) {
    lines.push(`- 方法论根目录（本机绝对路径）：${values.resourceRoot}`)
  }
  if (typeof values.dir === 'string' && values.dir !== '') {
    lines.push(`- 本书夹绝对路径：${values.dir}（下面所有 \`工作区/…\`、\`材料/…\` 的相对路径都相对它拼——先 cd 到它，或按它拼绝对路径）`)
  }
  if (typeof values.selectionAxis === 'string' && values.selectionAxis !== '') lines.push(values.selectionAxis)
  if (values.excerptPick !== null && values.excerptPick !== undefined) lines.push(...excerptPickValueLines(values))
  if (values.chapter !== null && values.chapter !== undefined) {
    lines.push(`- 章号：第 ${values.chapter} 章`)
    if (typeof values.title === 'string' && values.title !== '') lines.push(`- 章标题：${values.title}`)
    if (Number.isFinite(values.targetWords)) lines.push(`- 目标字数：${values.targetWords} 汉字（**兜底下限**——低于它交工会被拒收；达到或超过都放行，不设上限）`)
  }
  if (Number.isSafeInteger(values.shard)) {
    lines.push(`- 分片号 MM：${String(values.shard).padStart(2, '0')}（你这一路只写自己的分片，别碰别人的号）`)
  }
  if (values.chapter !== null && values.chapter !== undefined) lines.push(...pointsLines(values, spec))
  // 轮次与硬上限也进值块（模板正文里的两块交接材料由槽位给）。
  if (spec.kind === 'audit' && values.auditRound !== null && values.auditRound !== undefined) {
    // 轮次预算按**收敛循环**算（`chapter-audit-rounds.js` 的 `auditCycleOf`），
    // 所以这里写的是「本循环第 N 轮」——一次都没通过就是第 1 轮，通过之后再改稿也是第 1 轮。
    lines.push(`- 本章审计轮次：本循环第 ${values.auditRound.round} 轮（硬上限 ${values.auditRound.limit} 轮；`
      + '到顶即停、停在站 10 等人，⛔ 不静默进站 11）')
  }
  // 那一格「本章不许写什么」（整批剔除集合 ＋ 逐条点名）。
  // ⚠️ 渲染只住一处（`reader-boundary.js`）：本行不做推导、也不另写一份措辞。
  // ⚠️ `gold-writing` 那一档多一句**下游成文**的指令（`style-spec` 两格）——那一句也住在同一处。
  if (values.boundary !== undefined && values.boundary !== null) {
    lines.push(...readerBoundaryDispatchLines(values.boundary, { kind: spec.kind }))
    if (spec.kind === 'gold-writing') lines.push(STYLE_SPEC_BOUNDARY_INSTRUCTION)
  }
  // 样式样例（写作面两档拿钉住那一版；样例那一档拿自己这一版）。
  if (values.styleSample !== null && values.styleSample !== undefined) {
    lines.push(...styleSampleValueLines(values.styleSample))
  }
  // 超出本槽预算的非 must 包降为指针——值块逐条点名「未内联，需要时读」。
  if (Array.isArray(values.promptPacks?.pointers) && values.promptPacks.pointers.length > 0) {
    lines.push(...values.promptPacks.pointers.map(packPointerLineOf))
  }
  if (values.material !== null && values.material !== undefined) {
    if (spec.kind === 'close-reading') {
      lines.push(`- 材料号 NN：${values.material.n}（原件 ${values.material.file}）`)
      lines.push(`- 转换稿路径：\`${values.material.md}\``)
      // 这一份的**角色**由机器从判定产物取来给到派单里（那一轮的 §6 末那条
      // 「它的 `role` 从判定结果来（派单里给）」）。⚠️ 判定产物里没有这一号时**照实说**，
      // ⛔ 不回落 `meta`、⛔ 不替它编一个角色。
      lines.push(values.material.role === undefined
        ? '- 这份材料的角色：**书级材料判定里还没有这一号**（判定产物里没有它）——先按你自己读到的判断，别去别处找角色。'
        : `- 这份材料的角色（**来自探查段开头的书级材料判定**，由机器随派单给你）：${values.material.role}——你这一份读下来若有不同看法，在回灌里当异议提。`)
    } else {
      lines.push(...materialLine(values.material))
    }
  }
  if (typeof values.chain === 'string' && values.chain !== '') lines.push(`- 本章在知识链中的位置：${values.chain}`)
  if (spec.kind === 'material-survey') lines.push(...surveyLines(values))
  if (typeof values.scope === 'object' && values.scope !== null) {
    lines.push(`- 分路号：第 ${values.scope.n} 路 —— ${values.scope.scope}`)
  }
  if (Number.isSafeInteger(values.totalChapters)) lines.push(`- 全书章数：${values.totalChapters} 章`)
  // 对齐那一档的两样输入（全部卡片在哪、判「同一件事」时去哪回读原文）。
  // ⚠️ 值一律来自 `dispatchValues()`（这里的 `shardPaths` / `materialSources` 只有它会给），本行不做推导。
  // ⚠️ **`materialSources` 今天两档给**：`alignment`（判「同一件事」）与 `graph-review`
  // （判一条边的**方向**时同样要定点回原文——那一轮补的那一格）。
  // 两档**共用这一行渲染**（同一句话），⛔ 不按档各写一份。
  if (Array.isArray(values.shardPaths) && values.shardPaths.length > 0) {
    lines.push(`- 全部知识地图分片（**逐片都读**，你的输入就是这些卡片）：${values.shardPaths.map((rel) => `\`${rel}\``).join('、')}`)
  }
  if (Array.isArray(values.materialSources) && values.materialSources.length > 0) {
    lines.push(`- 各材料转换稿（判「同一件事」时按卡的 \`anchor\` 行段回读那一段，⛔ 别整份读）：${values.materialSources.map((row) => `资料${row.n} → \`${row.md}\``).join('、')}`)
  }
  // 审校那一档的三样定向输入（图的落点 ＋ 两条软读数 ＋ 把握档清单）。
  // ⚠️ 渲染只住一处（`knowledge-graph-review.js`）：本行不做推导、也不另抄一份清单格式。
  if (values.review !== null && values.review !== undefined) {
    // ⚠️ 值只从 `dispatchValues()` 那一份取（这一档的 `paths.knowledgeMap` 恒由它给）：
    // 渲染层不再摸模块级的路径常量，免得「值块按书签名、渲染那半按老名」两处各说一套。
    lines.push(...graphReviewValueLines(values.review, { knowledgeMapRel: values.paths?.knowledgeMap }))
  }
  // 写卷那一档的条目清单与三条字数上限。
  // ⚠️ 渲染只住一处（`questionnaire-author.js`）：本行不做推导、也不另抄一份清单格式。
  if (values.author !== null && values.author !== undefined) {
    lines.push(...questionnaireAuthorValueLines(values))
  }
  // 读卷那一档的三件注入与交工形状。
  // ⚠️ 渲染只住一处（`questionnaire-analyze.js`）：本行不做推导、也不另抄一份口径。
  if (values.analyze !== null && values.analyze !== undefined) {
    lines.push(...questionnaireAnalyzeValueLines(values))
  }
  // 第 14 档的四份输入里「本书约束」与「候选清单」两段（另两份在模板里：
  // 选择规则与输出契约，由槽填）。⚠️ 渲染只住 `patternSelectValueLines()` 一处——判据按它逐行量。
  if (values.patternSelect !== null && values.patternSelect !== undefined) {
    lines.push(...patternSelectValueLines(values))
  }
  // 那一轮＋：跨章审计那一档的逐边清单——
  // 条数对账句与清单正文**都进模板的 `{{逐边清单}}` 那一格**（那一站值块关闭，值块里没有它们）；
  // 渲染只住 `crossAuditLedgerSlotTextOf()` 一处，⛔ 不在这里另写一份。
  // ⚠️ 条数那一行是**照抄面**（判「通过」时逐字抄进报告，机器拿它跟自己现算的数对账）。
  const paths = values.paths ?? {}
  const pathLines = []
  if (typeof paths.write === 'string') pathLines.push(`  - 你写这一份：\`${paths.write}\``)
  if (typeof paths.reading === 'string') pathLines.push(`  - 你写这一份（细目）：\`${paths.reading}\``)
  if (typeof paths.shard === 'string' && spec.kind === 'close-reading') pathLines.push(`  - 你写这一份（知识地图分片）：\`${paths.shard}\``)
  if (typeof paths.judgment === 'string' && spec.kind === 'material-survey') pathLines.push(`  - 你写这一份（材料判定）：\`${paths.judgment}\``)
  if (typeof paths.chapter === 'string' && spec.kind !== 'cross-audit') pathLines.push(`  - 被写的章正文（**由机器从分片拼**，你不许写）：\`${paths.chapter}\``)
  if (typeof paths.audit === 'string') pathLines.push(`  - 你的审计记录（你自己落盘）：\`${paths.audit}\``)
  if (typeof paths.report === 'string') pathLines.push(`  - 你写这一份（报告）：\`${paths.report}\``)
  if (typeof paths.sample === 'string') pathLines.push(`  - 你写这一份（样式样例）：\`${paths.sample}\``)
  if (typeof paths.material === 'string') pathLines.push(`  - 本章材料小节（照着取材，⛔ 整份抄）：\`${paths.material}\``)
  if (Array.isArray(values.chapterPaths)) pathLines.push(`  - 全部章正文（一位都不能少）：${values.chapterPaths.map((rel) => `\`${rel}\``).join('、')}`)
  if (pathLines.length > 0) lines.push('- 落盘路径（逐字来自产物清单）：', ...pathLines)
  lines.push(`- 你该读的登记行：${values.registry.read}`)
  lines.push(`- 你该产出的登记行：${values.registry.produce}`)
  lines.push(values.note === ''
    ? '- 主笔的叮嘱：（无额外叮嘱——照上面的值与后面的模板照做）'
    : `- 主笔的叮嘱（判断在他那里，形状在上面那一份模板里）：${values.note}`)
  return lines
}

/** 值块标题（逐字是形状的一部分；判据按它认「值块在不在、有没有两份」）。 */
export const VALUES_BLOCK_HEAD = '【本书实际值 · 机器代填】'

/** 值块与模板之间的分隔线（逐字是形状的一部分）。 */
const VALUES_BLOCK_TAIL = '（分隔线以下 = 派发模板原文，形状的唯一出处；模板里的占位符已由机器按上面的值填好）'

/** 值块全文（拼装与判据共用）。⚠️ `DISPATCH_SPECS[kind].valueBlock === false` 的站**不渲染**
 *  ——回空串（不是回一个空块）；拼装与预算都按「这一站没有值块」算。 */
export function renderDispatchValues(kind, values) {
  const spec = dispatchKindSpec(kind)
  if (spec === null) throw new Error(`未知派单类型：${String(kind)}`)
  if (spec.valueBlock === false) return ''
  return [
    VALUES_BLOCK_HEAD,
    ...dispatchValueLines(kind, values),
    '',
    VALUES_BLOCK_TAIL,
  ].join('\n')
}

// ── 拼装（纯函数：形状 ＋ 值 → 一份 prompt，逐字确定）──────────────────────────

/**
 * 形状 ＋ 本书实际值 → 整份派单 prompt。**同输入同输出**。
 *
 * ⚠️ **拼装与判定同源**（ADR-0057 决策 3）：拼完之后交给
 * {@link judgeDispatchPrompt}，它返回**全量** problems；非空就抛 `DispatchShapeError`，
 * 消息由那一条条 problems join 成（一次报全，⛔ 不是首个失败即抛的另一套逻辑）。
 *
 * @param {string} kind `writing` / `gold-writing` / `audit` / `gold-audit` / `close-reading` / `alignment` / `graph-review` / `cross-audit` / `final-check`
 * @param {{shapeText: string, values: object}} input `shapeText` 是模板原文（终检那一档是 §十 那一节）
 * @returns {string}
 * @throws {DispatchShapeError} 模板缺了承重的锚（抽掉那段）／占位符填不出来／同一 `(rel, 节集合)` 进了两遍
 */
export function assembleDispatchPrompt(kind, input = {}) {
  const spec = dispatchKindSpec(kind)
  if (spec === null) throw new Error(`未知派单类型：${String(kind)}`)
  let values = input.values
  if (values === null || typeof values !== 'object') throw new Error('assembleDispatchPrompt 需要 values（dispatchValues() 的那一份）')
  const shapeText = String(input.shapeText ?? '')
  // 那几轮：`dispatchValues()` 不一定拿得到模板原文（纯函数夹具常不给）；
  // 拼装这一跳一定拿得到 ⇒ 在这一层按同一段 `planPromptPacks()` 重排一次预算（**同一把尺子**，
  // 不是在拼装处另写一套量法）。已经按形状量过的那一份原样用。
  // ⚠️ 「哪几档有提示词包槽」问的是 `spec.inputs` 里有没有 `formGuide`（数据声明，⛔ 不按 kind 写死）。
  if (spec.inputs.includes('formGuide')) {
    if (values.promptPacks === undefined || values.promptPacks === null) {
      // 手工搭的 values（判据／旧调用点）没有这一格：按同一段 `promptPacksFor()` 现算（⛔ 不在
      // 拼装处另写一套「选谁、填什么」）；`formGuide` 也没有时按「没选中包」填固定句。
      values = {
        ...values,
        promptPacks: { ...promptPacksFor(spec.kind, values, shapeText, values.packLaws ?? null), shapeKnown: true },
      }
    } else if (values.promptPacks.shapeKnown !== true) {
      values = {
        ...values,
        promptPacks: {
          ...planPromptPacks(spec.kind, values, shapeText, Array.isArray(values.promptPacks.candidates)
            ? values.promptPacks.candidates
            : []),
          shapeKnown: true,
        },
      }
    }
  }
  // 值块按**站的数据**决定渲不渲染（cross-audit 关掉）。
  const valueBlock = renderDispatchValues(kind, values)
  const filled = fillSlots(kind, shapeText, values)
  const commonHead = commonHeadFor(spec, shapeText)
  const body = valueBlock === ''
    ? `${filled}\n`
    : `${valueBlock}\n\n────────────────────────────────────────────\n\n${filled}\n`
  const prompt = commonHead === '' ? body : `${commonHead}\n\n${body}`
  // 评审修补：**拼装层也量长度**。`planPromptPacks()` 的预算只保证「已占 ＋ 槽位正文 ≤ 整份上限」，
  // 前提是「已占」把它算进去了；少了这一步，任何一格（例如内联体裁判据）漏算都会让整份 prompt
  // 悄悄超限。⛔ 不截断：超限按既有「拒发」语义响亮失败并点名档位（包已在预算里排过）。
  const promptChars = [...prompt].length
  if (spec.inputs.includes('formGuide') && promptChars > PACK_PROMPT_MAX_CHARS) {
    // ⚠️ 这一档与 `packOverflowError()` 同属**预算**：错误对象带 `reason='budget'`／`chars`／`limit`，
    // 调用方按字段认它（⛔ 不再从 message 文本里正则认）。⛔ 不改文案一个字。
    const error = new DispatchShapeError(`派单拼出来 ${promptChars} 字符，超了 ${PACK_PROMPT_MAX_CHARS} 的硬上限 ${PACK_PROMPT_MAX_CHARS}`
      + `（${spec.kind}／${spec.shapeRel}）——提示词包预算与拼装不同源：先看 promptPackBudget()`
      + `（occupied ＋ 槽位正文 ≤ ${PACK_PROMPT_MAX_CHARS}），⛔ 不截断、不砍任务段`)
    error.reason = 'budget'
    error.chars = promptChars
    error.limit = PACK_PROMPT_MAX_CHARS
    throw error
  }
  // ⚠️ 唯一闸门：拼装期不再手写第二段锚检查（那一轮删掉了那一份）；判定函数返回全量 problems，
  // 生产把它们**全部**带进抛错消息——「一次报全」与「首个失败即抛」从此是同一个数组的两种用法。
  const problems = judgeDispatchPrompt(prompt, { kind, values, shapeText })
  if (problems.length > 0) {
    throw new DispatchShapeError(`派单拼装没过形状判据（${spec.kind}／${spec.shapeRel}）：\n${problems.map((problem) => `· ${problem}`).join('\n')}`)
  }
  return prompt
}

// ── 判据（那把尺子；坏形状喂进**同一段**它，不另写一份「相似的量法」）──────────────

/**
 * 拼装后的形状正文（判据数「这一件切片出现了几次」用）。
 * 填不出来时回空串：那一档的槽位缺口由 ② 那一条点名（`fillSlots` 在拼装期已经先响一次），
 * 这里⛔ 不再抛，判定函数只返回 problems。
 */
function filledShapeOf(kind, shapeText, values) {
  try {
    return fillSlots(kind, shapeText, values)
  } catch {
    return ''
  }
}

/**
 * 第 14 档的**输出契约闸**：拼出来的 prompt 里必须有一个可解析的 ```json 围栏，且四个字段逐字在。
 *
 * ⚠️ 判的是「契约是不是 JSON」，⛔ 不判「选出来的卡对不对」（那是覆盖闸／人读的面）。
 * 散文版（把围栏换成一段建议、或少了任一字段）在这里**响亮点名**——这一档的产物就是那四格。
 *
 * @param {string} text 拼出来的整份 prompt
 * @returns {string[]} 逐条问题
 */
function patternSelectContractProblems(text) {
  const bodies = [...String(text).matchAll(/```json\s*\n([\s\S]*?)```/gu)].map((match) => match[1])
  let firstObject = null
  for (const body of bodies) {
    let parsed = null
    try {
      parsed = JSON.parse(body)
    } catch {
      continue
    }
    if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) continue
    if (firstObject === null) firstObject = parsed
    if (PATTERN_SELECT_CONTRACT_KEYS.every((key) => Object.prototype.hasOwnProperty.call(parsed, key))) return []
  }
  if (firstObject === null) {
    return ['输出契约不是一个可解析的 ```json 围栏对象——这一档只收 JSON，⛔ 不收散文']
  }
  return PATTERN_SELECT_CONTRACT_KEYS
    .filter((key) => !Object.prototype.hasOwnProperty.call(firstObject, key))
    .map((key) => `输出契约里少了 JSON 字段「${key}」——契约必须是 JSON，⛔ 不收散文`)
}

/**
 * 判一份派单 prompt 是不是**那份模板 ＋ 那批值的确定函数**。返回问题清单，空数组＝站得住。
 *
 * ⚠️ **扫面非空下限**（防空跑）：形状为空、值块为空时后面几句都恒真，所以先断「形状有内容」
 * 「值块恰一份」「锚一个不少」；反证正是把「抽掉那段锚」「清空 values」喂回**这一段**。
 *
 * 五条判据（从那一轮起是**唯一**闸门，{@link assembleDispatchPrompt} 调它）：
 * ① 承重锚逐字在场；② 模板自己声明的槽位一个不剩；③ 值块恰一份；④ 机器代填的每一行逐字在内；
 * ⑤ 同一 `(rel, 节集合)` 切片至多一份（本期唯一新增，见下面那段注释的切片面与窄处）。
 *
 * @param {string} prompt 拼出来的整份 prompt
 * @param {{kind: string, values: object, shapeText: string}} input
 * @returns {string[]} 逐条点名的问题
 */
export function judgeDispatchPrompt(prompt, input = {}) {
  const problems = []
  const spec = dispatchKindSpec(input.kind)
  if (spec === null) return [`未知派单类型：${String(input.kind)}`]
  const text = String(prompt ?? '')
  const shapeText = String(input.shapeText ?? '')
  if (text.trim() === '') return ['派单正文是空的（防空跑：空正文上「模板在不在」恒真）']
  if (shapeText.trim() === '') problems.push(`形状出处是空的：${spec.shapeRel} 读不出内容`)

  // ① 模板的承重段一个不少（抽掉哪一段就点哪一段的名）。
  for (const anchor of spec.anchors) {
    if (!text.includes(anchor)) problems.push(`缺模板承重段「${anchor}」（${spec.shapeRel}）——那份模板是形状的唯一出处`)
  }
  // ①b 第 14 档的输出契约：四格 JSON（散文版在这一条点名）。
  if (spec.kind === 'pattern-select') problems.push(...patternSelectContractProblems(text))
  // ② 模板**自己声明的那几个槽位**一个不剩（留一个就是半份骨架）。
  // ⚠️ 扫的是「形状里出现过的 `{{…}}` 原文」，**不是「正文里任何 `{{`」**：书里的值本身可能带花括号
  //（讲模板语法的教材就举 `{{ name }}` 当例子），拿「任意花括号」当判据会对好 prompt 恒误报；
  // 而「模板缺口」在 `fillSlots` 那一步就抛了，本来也走不到这里（复核 N5）。
  const slotTokens = [...new Set(shapeText.match(/\{\{[^{}]*\}\}/gu) ?? [])]
  const stillThere = slotTokens.find((token) => text.includes(token))
  if (stillThere !== undefined) problems.push(`正文里还剩模板的槽位「${stillThere}」——那一格没填上（半份骨架）`)
  // ③ 值块**按站的数据**：常规站恰一份；`valueBlock: false` 的站（cross-audit）恰零份。
  // ⚠️ **围栏代码块里的值不算一个值块**：
  // `questionnaire-analyze` 那一档把**当初写卷那份派单原文**当值嵌进来（它是确定性重建，
  // 自己就带一份值块）——那不是「第二个写点」，是**值**。所以数之前先把围栏块剔掉；
  // 机器自己那一份值块永远不在围栏里。⚠️ 窄处：有人把真值块写进一个围栏块里，这一句数不出来。
  const unfenced = text.replace(/```[^\n]*\n[\s\S]*?```/gu, '')
  const blocks = unfenced.split(VALUES_BLOCK_HEAD).length - 1
  const valueBlockExpected = spec.valueBlock === false ? 0 : 1
  if (blocks !== valueBlockExpected) {
    problems.push(spec.valueBlock === false
      ? `值块「${VALUES_BLOCK_HEAD}」出现 ${blocks} 次（这一站的值块按站关闭，应 0 次）`
      : `值块「${VALUES_BLOCK_HEAD}」出现 ${blocks} 次（应恰好 1 次）`)
  }
  // ④ 本章的值逐字在内（读者拿到的就是这一章那一份，不是邻章的）。值块关闭的站没有这一面。
  const values = input.values
  if (values === undefined || values === null) {
    problems.push('判据没拿到 values——「值逐字在内」这一句会空转')
    return problems
  }
  if (spec.valueBlock !== false) {
    for (const line of dispatchValueLines(input.kind, values)) {
      if (!text.includes(line)) problems.push(`值块里少了机器代填的那一行：「${line}」`)
    }
  }
  // ⑤ 去重：同一 `(rel, 节集合)` 在一份组装结果里至多一份（`05` 判据 #5）。
  // 切片面＝这一档**该带**的那几件：① 形状出处（整份模板；`section` 那一档只算它点名的那一节）；
  // ② 选了体式时，那一份的 `## 写法指引`（没选体式时填的是兜底句，不是文件切片，不进这一面）。
  // 判法：这件切片的**正文**在这份 prompt 里出现了几次——>1 次就是同一份切片进了两遍。
  // ⚠️ 数的是 `fillSlots()` **填好之后**的那一份（模板带槽位时，模板原文不会逐字出现在 prompt 里）；
  //    也因此它证的是「这份结果里没有重复切片」，⛔ 不证「该进的都进了」（那是锚那一条的事）。
  // ⚠️ 窄处：某一行的**值**里若逐字包含了另一件切片的整段正文（例如材料原文里抄了整份模板），
  //    这一条会把它算成重复；今天没有这种值，真长出来时先看这里。
  const slices = [{
    rel: spec.shapeRel,
    sections: spec.section === undefined ? [] : [spec.section],
    text: filledShapeOf(input.kind, shapeText, values),
  }]
  const guide = values.formGuide
  if (guide !== null && typeof guide === 'object'
    && typeof guide.rel === 'string' && guide.rel !== ''
    && typeof guide.slug === 'string' && guide.slug !== ''
    && typeof guide.text === 'string' && guide.text.trim() !== '') {
    slices.push({ rel: guide.rel, sections: [FORM_GUIDE_HEADING], text: guide.text })
  }
  const seenSlices = new Set()
  for (const slice of slices) {
    const label = slice.sections.length === 0
      ? `${slice.rel} 全文`
      : `${slice.rel} 的「${slice.sections.join('／')}」`
    const key = `${slice.rel}\u0000${slice.sections.join('\u0000')}`
    if (seenSlices.has(key)) problems.push(`同一份切片「${label}」在这一次组装里登记了两遍（同一 (rel, 节集合) 只许一份）`)
    seenSlices.add(key)
    const body = String(slice.text ?? '').trim()
    if (body === '') continue
    const times = text.split(body).length - 1
    if (times > 1) problems.push(`切片「${label}」在这份派单里出现了 ${times} 次（同一 (rel, 节集合) 至多一份）`)
  }
  return problems
}
