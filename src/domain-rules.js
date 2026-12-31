/**
 * 造书工作台 · 领域规则单一事实来源
 *
 * 前后端共享的领域常量与纯推导函数：素材角色、范例章、六阶段、账本事件类型。
 * 双端约束（架构评审候选 3 敲定）：本文件被 esbuild 打进前端 bundle
 * （入口 src/client-entry.js），也被 node ESM 后端直接 import——
 * 必须保持零 node 内置依赖、零 react 依赖、零第三方依赖；
 * 只放「两侧都必须知道」的规则，单侧展示文案（进度条短标签等）不进这里。
 * 术语见 GLOSSARY.md（素材角色 / 范例章 / 金标准）。
 *
 * 2026-09-01 增补（架构评审候选 1 拍板）：EVENT_META 是「账本事件的双端含义表」
 * （label/emoji/announce 沉默策略）——账本事件双端都要渲染（后端过程记录与播报、
 * 前端账本列表），属于两侧共有知识，故入本文件；各端自己的句子行文
 * （logEntryText / announceText / cardText 各自的措辞与冗长）仍是单侧展示，不进这里。
 */

// 片段登记表的数据文件（ADR-0057 决策 1 · commit b520ed86）。
// ⚠️ 用 JSON 模块导入而不是 `node:fs`：本文件被打进前端 bundle（见文件头「零 node 内置依赖」）。
import FRAGMENT_ROWS from "../resources/references/fragments.json" with { type: "json" };
// 包行（`ADR-0058` 决策 3／4）：机器面键闭集与跨行 lint 的唯一出处是 `src/form-asset.js` 的
// 纯叶子（零 import）；本文件只做「登记行 + 默认值」的视图，⛔ 不另写一份键表。
import { isPackPath, packLintProblems, packMachineProblems } from "./form-asset.js";

// ── 书夹形状 · 段名常量（那一轮落 · 那一轮改名 · ADR-0031 决策 1）──
//
// ✅ **双轨命名已经结束**（那一轮 · spec 实现决策 24–26）：
// 阶段一（那几轮）代码里的字面名是旧英文名、文档写目标名；那一轮把**字面名**
// 一并改成目标名，于是下面这些常量就是**书夹当前形状的唯一一份**——文档、判据、模板、派发文案
// 逐字写的都是它们拼出来的形状。四个旧段名的**逐字清单**在 ADR-0031 的「改名补记」与
// 当时的落地记录里（**本文件刻意不重写一遍**：重写一遍就是第二份会漂的清单）；
// 旧形状的**唯一例外**是下面「老段名」那一组常量（读侧兼容**必须**逐字认得它们），
// `test-book-dir-rename.mjs` 逐条点名这三块记账区，块数被钉死；
// 再一个例外是 `skill-offline/SKILL-APPENDIX.md`（上游 skill 侧、不在本仓维护面，见那一轮落地记录）。
//
// ⚠️ **老书读侧兜底**（当时的有意取舍**已被维护者推翻**，见下面「老段名」一段）：
// 改名只对**新书**生效（**写侧永远用新名**），但**读侧认得老名**——老书照常打开，
// **不做一次性搬迁**（spec「范围外」明写「不做一次性搬迁」）。
//
// 段名住在**这个**纯模块（不是 `engine/paths.js`）是因为它两侧都要知道：
// 后端用它拼路径（`paths.js`），前端用它按路径形状分类产物（`productOpenMode`）。
// 「一个名字一处来源」——写成第二份就是 `test-artifact-path.mjs` 治的那个病。

/** 工作区目录名（书夹形状轴之一；那一轮由旧英文名改成这个）。 */
export const WORK_DIR_NAME = "工作区";
/** 方案目录名（拍板方案；**工作区下的子目录**；那一轮从书夹根下平级的一层搬进来）。 */
export const PROPOSAL_DIR_NAME = "方案";
/** 过程目录名（账本登记与关键节点存档；阶段一由那一轮新建，那一轮把存档搬进来）。 */
export const PROCESS_DIR_NAME = "过程";
/** 存档目录名（回退快照与定点修改存档；那一轮从书夹根下平级的一层搬进 `过程/`）。 */
export const ARCHIVE_DIR_NAME = "存档";
/** 材料目录名（原件与转换稿分列其下；ADR-0056 决策 1／4：原件由 `sources/` 搬进 `材料/原件/`）。 */
export const MATERIAL_DIR_NAME = "材料";
/** 转换稿目录名（由原件转出的 Markdown；那一轮从书夹根下平级的一层搬进 `材料/`）。 */
export const CONVERTED_DIR_NAME = "转换稿";
/** 产物清单文件名：**应当有什么**（建档时探形状生成、书内只读）。 */
export const MANIFEST_FILE_NAME = "产物清单.json";

/** 章节形态渲染件的文件名（书夹 `工作区/` 下；`D13` 只加这一份文件 · commit 1b21c7b7）。 */
export const CHAPTER_FORM_FILE_NAME = "章节形态.md";

/**
 * 逐章审计读数（`工作区/审计读数.json`）——**机器**从各章 `audit-NN.md` 现算后落盘的快照。
 *
 * 审计产物必须给出可复算的读数行
 * `{errors_open, warnings_open, fixed, accepted}`，并进 `产物清单.json`（本常量是路径的单一出处，
 * 清单那一行按它派生）。⚠️ 它是**派生的读数**，不是审计结论本身：闸门每次都从 `audit-NN.md`
 * 现算，⛔ 不拿这份快照当判据（过期快照不许把红的说成绿的）。
 * ⚠️ 必须定义在 `BOOK_PRODUCT_FAMILIES` 之前：那一族的 `path` 直接取本常量（ESM 的 TDZ）。
 */
export const AUDIT_READINGS_FILE_NAME = "审计读数.json";
export const AUDIT_READINGS_REL = `工作区/${AUDIT_READINGS_FILE_NAME}`;

/** 登记文件名：**实际有什么**（机器每次扫盘写回）。 */
export const REGISTRY_FILE_NAME = "登记.json";
/** 细目目录名：小助手产的全文细目（那一轮接线落盘）。 */
export const DETAIL_DIR_NAME = "细目";
/** 章正文分片目录名（子助手**只落分片**，`工作区/chapter-NN.md` 由机器拼）。 */
export const CHAPTER_SHARD_DIR_NAME = "分片";
/** 报告目录名：审计与检查报告（那几轮接线落盘）。 */
export const REPORT_DIR_NAME = "报告";
/**
 * 交付物目录名（`书稿/`；书夹根下一层，ADR-0056 决策 1）。
 *
 * ⚠️ 必须定义在这里（而不是「识别面」那一节）：`BOOK_DIR_ROWS` 在模块初始化时就要拼这一层，
 * 而那张表在识别面之前——`const` 的 TDZ 会让晚定义的常量在初始化时当场抛。
 */
export const DELIVERABLE_DIR_NAME = "书稿";
/**
 * 那份**人的裁决产物**的文件名（⛔ 与 `工作区/knowledge-map.json`
 * 分家：机器重拼会冲掉合并件里的任何手写标记）。口径与判据住在下面「被剔除的知识点」那一节；
 * 常量放这里是因为 {@link SWEEP_EXCLUDED} 在模块初始化时就要引用它。
 */
export const KNOWLEDGE_MAP_EXCLUSIONS_FILE_NAME = "knowledge-map-exclusions.json";
/** 那份人产物的**书夹相对**路径（唯一出处；⛔ 别在别处手拼第二份）。 */
export const KNOWLEDGE_MAP_EXCLUSIONS_REL = `${WORK_DIR_NAME}/${KNOWLEDGE_MAP_EXCLUSIONS_FILE_NAME}`;

// ── 材料判定产物：「应当有什么」在模块初始化时就要引用它（`BOOK_PRODUCT_FAMILIES`）──────
//
// ⚠️ **常量放这里、判据留在下面「材料判定」那一节**：本表（`BOOK_PRODUCT_FAMILIES`）在模块初始化
// 时就要拼那一族的 `path`，而 `const` 有 TDZ ⇒ 常量必须先于那张表定义（与
// `KNOWLEDGE_MAP_EXCLUSIONS_REL`／`DECISION_DIR_REL` 同一条理由）。判定那一半的注释与口径
// 仍住在 `materialJudgmentProblems()` 上方，⛔ 不在这里复述第二份。
/** 判定产物的基名（`工作区/材料判定.json`）——**判定小助手是它唯一的写入者**。 */
export const MATERIAL_JUDGMENT_NAME = "材料判定.json";
/** 与 {@link MATERIAL_JUDGMENT_NAME} 同一份契约的书夹相对形（`工作区/材料判定.json`）。 */
export const MATERIAL_JUDGMENT_REL = `${WORK_DIR_NAME}/${MATERIAL_JUDGMENT_NAME}`;

// ── 读者情况问卷────────────────────
//
// 一次异步往返的两个落点，都在 `工作区/` 根下（与 `style-line.md` 同一层）：
// · **问卷件**＝「给出那一份」在盘上的副本（服务端动作写件 → 造书用户经通用下载路由交给收卷人）；
// · **回卷件**＝造书用户从收卷人那里**手粘回来**的原文（⛔ 不是从材料上传通道进来的，也⛔ 不是
//   从 `note` 那种 200–500 字字段收的——那样会**静默截断**）。
//
// ⚠️ 两份都是**可选动作**的产物：没发过卷的书本来就不该有它们。所以它们**不进**
// `BOOK_PRODUCT_FAMILIES`（「应当有什么」），而是进 `SWEEP_EXCLUDED`（扫盘排除表）——
// 声明进「应当有什么」会给每一本新书凭空多一条**恒缺件**（同 `knowledge-map-exclusions.json`
// 那一行的理由）；不排掉又会让盘上真多出来的这两份以「多件」身份把形状对账**永远弄红**。
// 它们**不是第二份事实源**：问卷件只是给出那一刻的抄本，回卷件是人的输入原文（下游由 AI 逐条读、
// 代笔落剔除记录，归那一轮），形状判据见 `src/workflow/reader-questionnaire.js`。
/** 「给出那一份」的文件名（书夹 `工作区/` 下）。 */
export const READER_QUESTIONNAIRE_ISSUED_FILE_NAME = "读者情况问卷.md";
/** 回卷件的文件名（书夹 `工作区/` 下）。 */
export const READER_QUESTIONNAIRE_RETURNED_FILE_NAME = "读者情况回卷.md";
/** 「给出那一份」的**书夹相对**路径（唯一出处；动作回包/下载/判据都引它）。 */
export const READER_QUESTIONNAIRE_ISSUED_REL = `${WORK_DIR_NAME}/${READER_QUESTIONNAIRE_ISSUED_FILE_NAME}`;
/** 回卷件的**书夹相对**路径（唯一出处；形状判据与下游代笔都引它）。 */
export const READER_QUESTIONNAIRE_RETURNED_REL = `${WORK_DIR_NAME}/${READER_QUESTIONNAIRE_RETURNED_FILE_NAME}`;

// ── 读者问卷的**题面**────────────────────────
//
// 第三份问卷侧落点：AI 写的那份**题面**（每一问问什么、为什么问、提示是什么）。
// 它**只经探查交工（`stage-submit` 的 `stage=explore`）那一条路写**（`readerQuestionnaireProblem(s)`
// 是它的形状闸、唯一出处）；渲染侧只读它（当时的读侧入口）。
//
// ⚠️ 它与上面两份同一档：**可选动作的产物** ⇒ ⛔ 不进 `BOOK_PRODUCT_FAMILIES`（「应当有什么」），
// 而是进 `SWEEP_EXCLUDED`。理由逐字同上面那两行：声明进「应当有什么」等于给每一本新书凭空多一条
// **恒缺件**；不排掉又会让盘上真多出来的那一份以「多件」身份把形状对账**永远弄红**。
/** 「题面」的文件名（书夹 `工作区/` 下；AI 写的那一份）。 */
export const READER_QUESTIONNAIRE_TEXT_FILE_NAME = "问卷题面.json";
/** 「题面」的书夹相对路径（唯一出处；交工写点与渲染读侧都引它）。 */
export const READER_QUESTIONNAIRE_TEXT_REL = `${WORK_DIR_NAME}/${READER_QUESTIONNAIRE_TEXT_FILE_NAME}`;

/**
 * 「意图件」的文件名（书夹 `工作区/` 下；写卷小助手交的**第二份**，那一轮）。
 *
 * 它是**写卷与读卷之间唯一能带过去的东西**（两者之间隔着真人填写，可能是几天）：
 * 每片一段，写「这一片探的是哪个缺口、为什么这么问、哪句是提示、提示允许被理解到哪」。
 * ⇒ 回卷之后那一路**必读它**，否则读卷的人不知道当初为什么这么问。
 * ⚠️ 它**不是**机器判据的输入面（机器一个字都不读它的内容）——它只给读卷那一路（AI）用。
 */
export const READER_QUESTIONNAIRE_INTENT_FILE_NAME = "问卷意图.md";
/** 意图件的**书夹相对**路径（唯一出处；派单值块与读卷交办都引它）。 */
export const READER_QUESTIONNAIRE_INTENT_REL = `${WORK_DIR_NAME}/${READER_QUESTIONNAIRE_INTENT_FILE_NAME}`;

/**
 * 「问卷判断」的文件名（书夹 `工作区/` 下；**读卷子代理**交的那一份，那一轮）。
 *
 * 形状 `{ drop: [{title, why}], skip: [{title, reason}] }`：`drop` ＝回卷件上**明确勾了「已经会」**的
 * 条目（主笔照它逐条发 `graph-opinion` 落进剔除记录）；`skip` ＝「不确定」／未勾／片级没答的那一批
 * （**只作读数，⛔ 一条都不落记录**）。
 * ⚠️ 机器**只验形状**（是不是这个对象形状、两条数组），⛔ 不验它读得对不对（归真机层与人工边界
 * `docs/测试信任边界.md`）。
 */
export const READER_QUESTIONNAIRE_VERDICT_FILE_NAME = "问卷判断.json";
/** 问卷判断的**书夹相对**路径（唯一出处；读卷交办与界面／账本读数都引它）。 */
export const READER_QUESTIONNAIRE_VERDICT_REL = `${WORK_DIR_NAME}/${READER_QUESTIONNAIRE_VERDICT_FILE_NAME}`;

/**
 * 结论件（每个确认点一份「站结论」）所在的那一层目录名。
 * ⛔ **不拿主题当文件名**——主题名已经改过一次（给谁用 → 这本书怎么学），站号才稳。
 * 常量放这里是因为 {@link SWEEP_EXCLUDED} 在模块初始化时就要引用它（与上面那份人产物同一条理由）。
 */
export const DECISION_DIR_NAME = "决策";
/** 结论件目录的**书夹相对**路径（唯一出处；⛔ 别在别处手拼第二份）。 */
export const DECISION_DIR_REL = `${WORK_DIR_NAME}/${DECISION_DIR_NAME}`;

/** 方案目录的**书夹相对**形状（`工作区/方案`）——正则／账本 `data.path`／模板都引它。 */
export const PROPOSAL_DIR_REL = `${WORK_DIR_NAME}/${PROPOSAL_DIR_NAME}`;
/** 存档目录的**书夹相对**形状（`过程/存档`）。 */
export const ARCHIVE_DIR_REL = `${PROCESS_DIR_NAME}/${ARCHIVE_DIR_NAME}`;
/** 转换稿目录的**书夹相对**形状（`材料/转换稿`）。 */
export const CONVERTED_DIR_REL = `${MATERIAL_DIR_NAME}/${CONVERTED_DIR_NAME}`;

// ── ADR-0056 决策 1 的四段名─────────────────────
//
// 段名住在**这个**纯模块的理由同上面那一组：后端拼绝对路径（`engine/paths.js` 消费），
// 前端按形状分类产物（识别面归那一轮）。⛔ 别处（含构造点）不写第二份字面量。
// 老名（`sources/`／`模式库/自定义/`／`timeline.jsonl`／`过程记录.md`）只在下面记账块里。
/** 原件目录名（`材料/原件/`；ADR-0056 决策 1 C05）。 */
export const ORIGINAL_DIR_NAME = "原件";
/** 本书自产模式卡目录名（`工作区/模式卡/`；ADR-0056 决策 1 C21，一层、内置卡从不进书夹）。 */
export const PATTERNS_DIR_NAME = "模式卡";
/** 账本文件名（`过程/账本.jsonl`；ADR-0056 决策 1 C08）。 */
export const LEDGER_FILE_NAME = "账本.jsonl";
/** 过程记录文件名（`过程/记录.md`；ADR-0056 决策 1 C09）。 */
export const PROCESS_LOG_FILE_NAME = "记录.md";

/** 原件目录的**书夹相对**形状（`材料/原件`）——写侧路径与识别面都引它。 */
export const ORIGINAL_DIR_REL = `${MATERIAL_DIR_NAME}/${ORIGINAL_DIR_NAME}`;
/** 模式卡目录的**书夹相对**形状（`工作区/模式卡`）。 */
export const PATTERNS_DIR_REL = `${WORK_DIR_NAME}/${PATTERNS_DIR_NAME}`;
/** 账本的**书夹相对**形状（`过程/账本.jsonl`）。 */
export const LEDGER_REL = `${PROCESS_DIR_NAME}/${LEDGER_FILE_NAME}`;
/** 过程记录的**书夹相对**形状（`过程/记录.md`）。 */
export const PROCESS_LOG_REL = `${PROCESS_DIR_NAME}/${PROCESS_LOG_FILE_NAME}`;

/**
 * 一份**转换稿**的书夹相对路径（`材料/转换稿/<md>`）——**唯一出口**。
 *
 * 病：派单值块、阶段页导航指针、探究读物三处各自拼
 * `` `材料/转换稿/${md}` ``，换段名只改得动一半。它只答**规范形状**，落盘定位仍归
 * `engine/paths.js` 的 `convertedDir()`（老书老名的那一份由那一层兜底）。
 *
 * @param {unknown} md 转换稿文件名（`meta.sources[].md`）
 * @returns {string} 书夹相对路径
 */
export function convertedSourceRel(md) {
	return `${CONVERTED_DIR_REL}/${String(md ?? "")}`;
}

/**
 * 章节安排的**书夹相对**形状（`工作区/outline.json`；ADR-0056 决策 3 C16：只换扩展名，
 * 基名仍 `outline`、内容仍是机器 JSON、仍判 `inline`）。识别面与写侧都已换代：
 * 写侧走 {@link outlineRel}（按根签名给 `outline.json` 或老书那份 `outline.md`）。
 *
 * ⚠️ **必须定义在改名记账块之前**：那个块的「章节安排」那一行的新名引本常量（TDZ），
 * 同时那是「新名侧一律引常量、不重抄字面量」那条注记的落点。
 */
export const OUTLINE_JSON_REL = `${WORK_DIR_NAME}/outline.json`;

// ── 改名记账区 · BEGIN ───────────────────────────────────────────────────
// 老段名只允许出现在下面这个块与 `test-book-dir-rename.mjs` 的记账区里（判据逐字点名）。
// ⚠️ **注意这一块是普通 `//` 注释，不是 `<!-- -->`**：ES module 里不许 HTML 注释
// （`scripts/check-syntax.mjs` 会当场报「Legacy HTML single-line comments」）。
// ── 老段名（**只为读侧兼容存在；写侧永远用新名**）──────────────────────────────
//
// ⚠️ **这四个字面量是 2026-10-04 改名之前的老名，只为读侧兼容存在；
// 写侧永远用上面那组新名常量。** 全仓**只有这一份**——`engine/paths.js`、正则、文案、注释
// 都不许手写第二份（`test-book-dir-rename.mjs` 的记账区**三块**里，这一块是第三块）。
//
// | 老名 | 现在的段名 | 谁定的 |
// | --- | --- | --- |
// | `work/` | `工作区/` | `LEGACY_WORK_DIR_NAME` |
// | `提案/` | `工作区/方案/` | `LEGACY_PROPOSAL_DIR_NAME` |
// | `snapshots/` | `过程/存档/` | `LEGACY_ARCHIVE_DIR_NAME` |
// | `sources-md/` | `材料/转换稿/` | `LEGACY_CONVERTED_DIR_NAME` |
//
// **为什么要有这一层**（维护者复核那一轮后**推翻**了「老书不兜底」那条裁决）：spec 那两句是冲突的——
// 「范围外」写「老书的自动迁移（读侧兜底，不做一次性搬迁）」，实现决策 26 写「老书迁移策略：读侧兼容旧名优先」。
// 实测证据（真书 `当代中国政府与政治精要`）：老书盘上是 `work/`＋`提案/`＋…，
// 而新代码的 `workDir('book-…')` 解析成 `…/工作区`，**并当场把这个空目录建了出来**——
// 于是老书在工作台里变成「一本书都没有产物」，而旧目录被新目录**遮住**。裁法是
// **冲突时选可逆的那一半**：读侧兜底是加法、可撤；让现存书夹静默变空既不可逆也最伤。
//
// ⚠️ **只读不搬**：解析到老名时**不许顺手把内容搬过去**——spec 范围外明写「不做一次性搬迁」。
// 老书因此永远是「老名读、新名写」；哪天它重新落一份新产品，新旧两套就会并存
// （解析层的判法：新名优先，并把这件事显式报出来，见 `paths.legacyDirConflicts`）。
//
// ⚠️ **与组件编码的先后**：归一发生在**解码之后**（本仓的路径判据一律吃**书夹相对、未编码**的形状，
// 与 `GLOSSARY.md`「界面用词表」判定线⑤「产物路径」同一口径）。`encodeURIComponent` 出来的
// 百分号形态**不在**这一层的射程——它在传输层，进判据之前必须先 `decodeURIComponent`。
// 反过来在这里加一次 `decodeURIComponent` 就会把「编码错了」当成「老名」静默兜底掉。

/** 工作区目录的老名（改名之前）——**只读兼容**，写侧一律用 {@link WORK_DIR_NAME}。 */
export const LEGACY_WORK_DIR_NAME = "work";
/** 拍板方案目录的老名（改名之前在书夹根下平级）——**只读兼容**。 */
export const LEGACY_PROPOSAL_DIR_NAME = "提案";
/** 存档目录的老名（改名之前在书夹根下平级）——**只读兼容**。 */
export const LEGACY_ARCHIVE_DIR_NAME = "snapshots";
/** 转换稿目录的老名（改名之前在书夹根下平级）——**只读兼容**。 */
export const LEGACY_CONVERTED_DIR_NAME = "sources-md";

// ── 文件级旧名（ADR-0056 决策 4 的十一对 · 那一轮）──────────
//
// ⚠️ **旧文件名只许住这一块**：`engine/paths.js` 只消费，⛔ 不手写第二份；判据
// （`test-legacy-book-read.mjs` 的「旧名表」那一节）逐条点名。
//
// ⚠️ **写侧按签名落名**（那几轮）：`timelinePath`／`processLogPath`／
// `sourcesDir`／`customPatternsDir` 与身份件（`metaPath`）、交付物四族（`chapterRel`／`prefaceRel`／
// `knowledgeRel`／`outlineRel`）都已改成按签名分叉；本块的表仍是旧名的**唯一出处**，⛔ 别处不抄第二份。
//
// ⚠️ 带 `<书名>`／`NN` 的两行是**形状占位**：真实落点要等 `书.json` 的 `name` 或章号才答得出来。
// 表只作记账与冲突检测的枚举面；`existingBookPath(current, legacy)` 吃的是调用方算好的两条
// 绝对路径，不在这里反推动态名。
//
// | 级 | 旧 | 新 |
// | --- | --- | --- |
// | 文件 | `project.json` | `书.json` |
// | 文件 | `README.md` | `说明.md` |
// | 文件 | `工作区/outline.md` | `工作区/outline.json` |
// | 文件 | `工作区/book.md` | `书稿/<书名>.md` |
// | 文件 | `工作区/chapter-NN.md` | `书稿/第NN章.md` |
// | 文件 | `工作区/preface.md` | `书稿/前言.md` |
// | 文件 | `工作区/知识结构.md` | `书稿/知识结构.md` |
// | 目录 | `sources/` | `材料/原件/` |
// | 目录 | `模式库/自定义/` | `工作区/模式卡/` |
// | 文件 | `timeline.jsonl` | `过程/账本.jsonl` |
// | 文件 | `过程记录.md` | `过程/记录.md` |

/** 新契约的根身份文件名（签名；ADR-0056 决策 4）。 */
export const NEW_CONTRACT_SIGNATURE = "书.json";
/** 老契约的根身份文件名（签名；老书永续老契约，见 ADR-0056 决策 4）。 */
export const LEGACY_CONTRACT_SIGNATURE = "project.json";
/** 原件目录的老名（书夹根下平级；ADR-0056 决策 4 第 8 对）。 */
export const LEGACY_SOURCES_DIR_NAME = "sources";
/** 本书自定义模式卡目录的老名（书夹根下两层；ADR-0056 决策 4 第 9 对）。 */
export const LEGACY_PATTERNS_DIR_REL = "模式库/自定义";
/** 账本文件的老名（书夹根下平级；ADR-0056 决策 4 第 10 对）。 */
export const LEGACY_TIMELINE_FILE_NAME = "timeline.jsonl";
/** 过程记录的老名（书夹根下平级；ADR-0056 决策 4 第 11 对）。 */
export const LEGACY_PROCESS_LOG_FILE_NAME = "过程记录.md";

/**
 * 老文件名 → 新文件名的**十一对**（ADR-0056 决策 4 兜底表的机器可读形态）。
 *
 * `level` 分文件／目录；`dynamic` 是「新名随 `书.json` 的 `name` 变」那一行；
 * `numbered` 是「新名带至少两位章号」那一行。三项都是**记账列的语义**，不另开第二张形状表。
 * ⚠️ 新名那一侧一律引上面的段名常量／相对形状，⛔ 不在这里重抄字面量（重抄就是第二份）。
 */
export const LEGACY_FILE_RELS = Object.freeze([
	Object.freeze({ legacy: LEGACY_CONTRACT_SIGNATURE, current: NEW_CONTRACT_SIGNATURE, level: "file" }),
	Object.freeze({ legacy: "README.md", current: "说明.md", level: "file" }),
	Object.freeze({ legacy: `${WORK_DIR_NAME}/outline.md`, current: OUTLINE_JSON_REL, level: "file" }),
	Object.freeze({ legacy: `${WORK_DIR_NAME}/book.md`, current: "书稿/<书名>.md", level: "file", dynamic: true }),
	Object.freeze({ legacy: `${WORK_DIR_NAME}/chapter-NN.md`, current: "书稿/第NN章.md", level: "file", numbered: true }),
	Object.freeze({ legacy: `${WORK_DIR_NAME}/preface.md`, current: "书稿/前言.md", level: "file" }),
	Object.freeze({ legacy: `${WORK_DIR_NAME}/知识结构.md`, current: "书稿/知识结构.md", level: "file" }),
	Object.freeze({ legacy: `${LEGACY_SOURCES_DIR_NAME}/`, current: `${ORIGINAL_DIR_REL}/`, level: "dir" }),
	Object.freeze({ legacy: `${LEGACY_PATTERNS_DIR_REL}/`, current: `${PATTERNS_DIR_REL}/`, level: "dir" }),
	Object.freeze({ legacy: LEGACY_TIMELINE_FILE_NAME, current: LEDGER_REL, level: "file" }),
	Object.freeze({ legacy: LEGACY_PROCESS_LOG_FILE_NAME, current: PROCESS_LOG_REL, level: "file" }),
]);

/** 入口文件的老名（`README.md`；ADR-0056 决策 4 第 2 对，只写不读的一件）。 */
export const LEGACY_README_FILE_NAME = "README.md";

/** 老契约章正文的相对形状模板（`工作区/chapter-NN.md`）——从 {@link LEGACY_FILE_RELS} 那一行取。 */
const LEGACY_NUMBERED_CHAPTER_REL = LEGACY_FILE_RELS.find((row) => row.numbered === true).legacy;
/** 老契约成品的书夹相对路径（`工作区/book.md`）——同上，⛔ 不另抄一份。 */
export const LEGACY_PRODUCT_REL = LEGACY_FILE_RELS.find((row) => row.dynamic === true).legacy;

/**
 * 新名 → 老名的**查表**（ADR-0056 决策 4 的十一对；⛔ 调用点不许手写第二份）。
 *
 * @param {string} current 新名字面量（逐字取自上面那张表）
 * @returns {string} 老名字面量
 */
function legacyRelOfNew(current) {
	const row = LEGACY_FILE_RELS.find((candidate) => candidate.current === current);
	if (row === undefined) throw new Error(`旧名表里没有「${current}」这一行——老名读不出来`);
	return row.legacy;
}

// ── 改名记账区 · END ─────────────────────────────────────────────────────

/**
 * 契约冲突的**四类闭集**（ADR-0056 决策 4）。
 *
 * 闭集是判据与界面两侧的共同取值域：报告里多出第五类，等于口径外长出了新东西，
 * 而消费方要么静默丢掉它、要么把一句没写过的冲突渲染上屏。
 * 取值是机器身份词（`GLOSSARY.md`「界面用词表」判定线）：界面要给人读就翻译，⛔ 不拿来当文案。
 * ⚠️ 写成对象而不是数组：`paths.js` 按**名字**取，取值域的顺序不承载语义（判据按值集断）。
 */
export const BOOK_CONTRACT_CONFLICTS = Object.freeze({
	doubleSignature: "double-signature",
	legacyBookNewArtifact: "legacy-book-new-artifact",
	newBookLegacyArtifact: "new-book-legacy-artifact",
	dirCoexistence: "dir-coexistence",
});

/**
 * 老前缀 → 新前缀的四条配对（**归一的唯一一份**；四个老名逐字取自上面那组常量，不重抄）。
 *
 * ⚠️ **只此一份**：任何地方要判「这条书夹相对路径是不是老形状」都引它，
 * 不许在调用点写 `rel.replace(<老名>, <新名>)` 那种就地替换——
 * 那正是 `test-artifact-path.mjs` 治的病（构造点散在十几处，改目录名只改得动一半）。
 */
export const LEGACY_DIR_RELS = Object.freeze([
  { legacy: `${LEGACY_WORK_DIR_NAME}/`, current: `${WORK_DIR_NAME}/` },
  { legacy: `${LEGACY_PROPOSAL_DIR_NAME}/`, current: `${PROPOSAL_DIR_REL}/` },
  { legacy: `${LEGACY_ARCHIVE_DIR_NAME}/`, current: `${ARCHIVE_DIR_REL}/` },
  { legacy: `${LEGACY_CONVERTED_DIR_NAME}/`, current: `${CONVERTED_DIR_REL}/` },
].map(Object.freeze));

/**
 * 书夹相对路径 → **斜杠归一后的形状**（Windows 反斜杠折成 `/`、去掉 `./` 前缀）。
 *
 * ⚠️ **只做这一步**：它**不做**老名→新名的映射（那是 {@link normalizeBookRel} 的另一半）。
 * 单独拆出来，是因为「盘上定位」那一侧（`engine/paths.js` 的 `bookRelOnDisk`）要的是**归一之前**
 * 的形状——它答的是「这条路径在盘上落在哪」，把老名映成新名就答反了。
 * ⚠️ **归一的单一出处是本文件**：两个方向各要一步时，两边都引它，不各写一遍斜杠替换
 * （手抄一份就是「第二份量法」，改归一口径时会只改掉一半）。
 *
 * @param {string} rel 书夹相对路径（**未组件编码**）
 * @returns {string} 斜杠已归一的形状（段名仍可能是老名）
 */
export function posixBookRel(rel) {
	return stripDotPrefix(posixSlashes(rel));
}

/**
 * 归一的第一步：**只把反斜杠折成 `/`**（不碰 `./` 前缀）。
 *
 * 谁要这半刀：`./` 前缀无所谓、但反斜杠必须归一的地方——界面地址拼装里的绝对路径
 * （`fileAddressFor`）、书夹目录（`bookFileAddress` 的 `bookDir`）、产物事实的路径
 * （`workflow.js` 的 `buildArtifactFacts`）、指针路径（`agent-tool.js` 的 `gateDetailPointer`）。
 * 它们原先各自手抄了一遍 `/\\/g` 替换；收编的判据是 `test-book-shape.mjs` §6j。
 *
 * ⚠️ **不许**用 `posixBookRel` 顶替它：那会把 `./` 前缀也去掉，是**另一个语义**。
 *
 * @param {string} value 任意路径串
 * @returns {string} 反斜杠已折成 `/` 的串
 */
export function posixSlashes(value) {
	return String(value ?? "").replace(/\\/g, "/");
}

/** 归一的第二步（内部）：去掉开头的 `./`（可叠加多次；⛔ 不动路径中段的 `./`）。 */
function stripDotPrefix(text) {
	return text.replace(/^(?:\.\/)+/, "");
}

/**
 * 书夹相对路径 → **规范形状**（老名前缀映成新名）。
 *
 * ⚠️ **单向**：老名 → 新名；**新名原样返回**（不做任何反向映射）。
 * 反向的那一步（「这条新名形状在盘上落在哪个老名目录里」）**不是归一**，
 * 它住在 `engine/paths.js` 的盘上定位里（要 `existsSync` 才答得出来，纯函数答不了）。
 * 两条方向混在一起就会有人拿反向映射去归一，于是老书里的新名路径被映成老名。
 *
 * **谁该调它**：凡是拿**书夹相对路径**去**分类／匹配**的地方——`productOpenMode`、
 * `isSweepExcluded`／`manifestPathMatches` 的输入、扫盘产出的行——都先过这里。
 * 只做斜杠归一不做老名归一，等于老书的每一行都判成「机器件／认不出」。
 *
 * @param {string} rel 书夹相对路径（**未组件编码**）
 * @returns {string} 规范形状（新名）
 */
export function normalizeBookRel(rel) {
	const path = posixBookRel(rel);
	for (const pair of LEGACY_DIR_RELS) {
		if (path.startsWith(pair.legacy)) return `${pair.current}${path.slice(pair.legacy.length)}`;
	}
	return path;
}

// ── 产物清单的行形状（六问 · 取值域闭式 · ADR-0031 决策 2）───────────────────
//
// 一行答六问：`role`／`path`／`producer`／`scope`／`disclose`／`deliverable`。
// ⚠️ **`status` 不进清单**（handoff §4.2 · Q10）：清单的定义是「应当有什么」，建档时生成、
// 书内只读；而**状态会过期**——一份建档当天就写死的文件装不下它（写完的当天「已审计」就已经是假的）。
// 状态是**派生视图**，见下面「环节状态」那一段。
//
// 取值域**闭式**：注入面把 `disclose` 当成唯一判据，枚举不封闭就没有「注入件集合」可言。
//
// `role` 的取值域来自 `docs/共用层产物对照表.md` 的产物角色（那是共用层判定器
// `test-shared-artifacts.mjs` 的唯一期望值来源），外加**规范行**固定的那一个 `规范`。
// ⚠️ **改对照表＝改判据的期望值**（它自己的「加新行 / 改行的规矩」第 1 条）——票
// 按 ADR-0056 决策 9 改过一次：成品书改「同行并列」，并新增「前言」「检查记录」两行
// ⇒ 前言族与那四族检查记录从此有正式角色，不再按「职责最贴近的一条」临时挂。
// 对照表**仍没有**登记的几类本仓自产产物（章节正文、章节正文分片）按「职责最贴近的一条」挂靠，
// 逐条理由写在 ADR-0031 的挂靠表里。

/** 规范行的固定角色名（文档名放 `path`；**不改对照表**——见上）。 */
export const SPEC_ROLE = "规范";

/**
 * 披露档位——「这一步该给 AI 多少」。
 *
 * · `never`：一个字都不给（机器件、过程记录）；
 * · `pointer`：只给**一行**＋路径（要读时自己去读）；
 * · `inline`：**摘要常驻**（今天只有 §九 的 `residentLines`；正文按指针回读，handoff §4.6）。
 *
 * ⚠️ 「**什么时候**给」**不在这一列**——那是当时的「状态迁移 → 节」注入表。
 * 两件事混在一列，注入面就没法按状态重算。
 */
export const DISCLOSE_MODES = Object.freeze(["never", "pointer", "inline"]);

/** 产物的粒度：一个 `book` 级、`chapter` 级、`material` 级，或一份 `reference`（规范）。 */
export const ARTIFACT_SCOPES = Object.freeze(["book", "chapter", "material", "reference"]);

/** 谁写它：`ai`（主笔）／`subagent`（小助手）／`machine`（机器自己）／`user`（用户）。 */
export const ARTIFACT_PRODUCERS = Object.freeze(["ai", "subagent", "machine", "user"]);

/** 清单一行的**键集合**：六问，少一个都不是清单行（多一个同样不是——`status` 不在这里）。 */
export const MANIFEST_ROW_KEYS = Object.freeze([
	"role",
	"path",
	"producer",
	"scope",
	"disclose",
	"deliverable",
]);

// ── 环节状态（handoff §4.6 · ADR-0031 决策 4）────────────────────────────────
//
// `状态 = f(产物, 审计件, 人工确认事件)`，四档 `missing`／`stale`／`unconfirmed`／`ready`。
// ⚠️ **取值域沿用既有的四档判据，不新造词**：`chapterDone`／`chapterGateMiss` 今天已经在这四档上
// 做闸门（过目闸门与它共用同一份），而 `src/workflow.js` 里那句「写第二份就是本程要消灭的
// 『两个数字打架』」的注释早就把它写死了。所以本段是那一份的**搬移**，不是新增。
// ⚠️ 值是**机器身份词**（`GLOSSARY.md`「界面用词表」判定线）：界面要说人话就翻译，
// 不拿界面词当状态值。
//
// ⚠️ **「这一行有没有配对检查件」的那一份事实住在文件末尾的「产物行的配对检查件」一节**
// （`pairedAuditRels`）——它要用五份分报告的名字，那几个出口声明在后面；按符号引用，不按行号。

/** 环节状态的四档取值域（机器身份词，注入面的触发词表取的就是这一份）。 */
export const STAGE_STATES = Object.freeze(["missing", "stale", "unconfirmed", "ready"]);

/**
 * 既有四档判据的 `reason` → 四档状态的映射。**沿用既有 reason 词、不新造**：
 * `artifact`（产物不在）⇒ `missing`；`stale`（审计/确认早于产物）⇒ `stale`；
 * `review`／`submit`（人工确认没到位）⇒ `unconfirmed`；满足（`reason === null`）⇒ `ready`。
 */
export const STAGE_STATE_BY_REASON = Object.freeze({
	artifact: "missing",
	stale: "stale",
	review: "unconfirmed",
	submit: "unconfirmed",
});

/**
 * 「这份检查记录审的是不是当前这份产物」——**指纹优先、时序兜底**。
 *
 * 为什么指纹优先：mtime 会被 `git checkout`、复制、跨盘搬运整体推后，一份**对旧稿**的检查记录
 * 因此可能「看起来比正文新」。指纹（内容摘要）没有这个毛病。
 * 时序兜底是因为**老账本没有指纹**：那批书只能按 mtime 判。
 *
 * ⚠️ **读不出就不判旧**（两个时间戳都拿不到 ⇒ `true`）：「读不出」当成「有问题」会让一本正常书
 * 凭空被拦住。两份产物在不在由上一层判据扛住，那才是最要紧的那一半。
 *
 * @param {object} facts
 * @param {string} [facts.productRevision] 产物指纹/版本（账本记的）
 * @param {string} [facts.auditedRevision] 检查记录记下的那份指纹
 * @param {number} [facts.productModifiedAt] 产物 mtime（毫秒）
 * @param {number} [facts.auditedModifiedAt] 检查记录 mtime（毫秒）
 * @returns {boolean} true = 审的就是当前这份
 */
export function auditCoversProduct({ productRevision, auditedRevision, productModifiedAt, auditedModifiedAt } = {}) {
	const hasRevision = (v) => typeof v === "string" && v !== "";
	if (hasRevision(productRevision) && hasRevision(auditedRevision)) return productRevision === auditedRevision;
	const productAt = Number(productModifiedAt);
	const auditedAt = Number(auditedModifiedAt);
	if (Number.isFinite(productAt) && Number.isFinite(auditedAt)) return auditedAt >= productAt;
	return true;
}

/**
 * 环节状态——**只此一份实现**（服务端／前端／注入面都读它）。
 *
 * 四个输入都是**事实**，本函数不读盘、不读账本：调用方把事实取来，这里只判档。
 * 判据的**顺序**就是既有的 `chapterGateMiss` 那一串（产物不在 → 审的是旧稿 → 人工没到位 → 齐了），
 * 顺序不能换：换了，「产物不在」就会被后面的判据说成别的意思。
 *
 * ⚠️ **`ready` 不是终态**：产物一动（指纹变了或 mtime 推后）就回 `stale`，它会被重新捞回来，
 * 不会「消失即遗忘」（借 `.scratch` issue 仓库那条先例：`deferred` 故意不做终态）。
 *
 * @param {object} facts
 * @param {boolean} [facts.artifactPresent] 产物与它的检查件都在不在
 * @param {boolean} [facts.auditFresh] 检查记录审的是不是当前这份
 * @param {boolean} [facts.reviewPending] 有没有未处置的抽查意见
 * @param {boolean} [facts.submitRecorded] 有没有机器记下的交工
 * @returns {{state: string, reason: string|null}} `reason` 沿用既有的四个词
 */
export function stageStateOf({ artifactPresent, auditFresh, reviewPending, submitRecorded } = {}) {
	if (artifactPresent !== true) return { state: "missing", reason: "artifact" };
	if (auditFresh === false) return { state: "stale", reason: "stale" };
	if (reviewPending === true) return { state: "unconfirmed", reason: "review" };
	if (submitRecorded !== true) return { state: "unconfirmed", reason: "submit" };
	return { state: "ready", reason: null };
}

// ── 两份表的对账（handoff §4.2 · ADR-0031 决策 3）───────────────────────────
//
// 「**应当有什么**」与「**实际有什么**」分两份（本仓处理「权威源 vs 生成物」的既有手法）：
// · `工作区/产物清单.json` —— 建档时**探本书形状**生成、书内只读；
// · `过程/登记.json` —— 机器每次扫盘写回；
// · **门禁 = 两者对账**：`清单 ∖ 登记` ＝ 缺件；`登记 ∖ 清单` ＝ 多件，各自点名。
//
// ⚠️ **对账的域是「产物」**，不是整个书夹：规范行（`scope === 'reference'`）指向
// `resources/references/**`，那不是书夹里的文件，进差集等于让它**永远缺件**。
// 而机器自己的中间件（检查记录 JSON、进度账本、清单自身、归档旧稿）按 `productOpenMode`
// 判成 `'machine'`／被排除表收掉——**它们不是产物**，那一族归「环节状态」管。

/** 路径里代表「一个序号」的占位段（`工作区/chapter-{n}.md` 那一族）。 */
const NUMBERED_SEGMENT = "{n}";

/**
 * 本书产物的**族声明**——清单行的唯一来源（下游那几轮都往这张表加行，不另写清单）。
 *
 * `onlyWhen: 'sources'` ＝ 只在**有源材料**的书上生成（无源的书不探查，也就没有探查那一族）。
 * ⚠️ `route`／`science` **今天不改变行集合**，它们只进清单头部的 `book` 段——理由见 ADR-0031：
 * 这两个探针今天改变的是**产物内容与注入时机**，不是**盘上多一件**；凭空给它们安一个行集合差异
 * 就是编事实。它们是那一轮（按 `disclose` 切片注入）的探针入口。
 *
 * ⚠️ `role` 的挂靠理由逐条写在 ADR-0031 的挂靠表里；那一轮按 ADR-0056 决策 9
 * 改过一次：前言族挂「前言」，章审计／审计读数／跨章审计／报告四族挂「检查记录」（对照表同批新增这两行）；
 * 章节正文与分片仍挂「成品书」，知识结构仍挂「知识地图」。⛔ 取值域仍从对照表派生，不另抄一份清单。
 */
export const BOOK_PRODUCT_FAMILIES = Object.freeze([
	{
		family: "写作规范",
		role: "写作规范",
		path: `${WORK_DIR_NAME}/style-spec.md`,
		producer: "ai",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		family: "章节安排",
		role: "章节骨架",
		path: `${WORK_DIR_NAME}/outline.md`,
		producer: "machine",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		family: "章节正文",
		// ⚠️ 对照表仍没有「章节正文」这一角色（它是 `书稿/第NN章.md` 这一层，不是共用层里的一个产物名），
		// 按「它由 merge 拼进成品书」挂到成品书（ADR-0056 决策 9 明定本章正文与分片**仍挂「成品书」**）。
		role: "成品书",
		path: `${WORK_DIR_NAME}/chapter-${NUMBERED_SEGMENT}.md`,
		// ⚠️ **这里的 `producer` 从 `subagent` 改成 `machine`**：
		// 这一族原先由执笔小助手**直接写**，于是「拆两半派」时两个写者写同一个文件、零互斥零合并
		// （走后查 A10）。换协议之后章正文**由机器从分片拼**（唯一写入者），小助手写的是下面那一族。
		producer: "machine",
		scope: "chapter",
		disclose: "pointer",
		deliverable: true,
	},
	{
		family: "章节正文分片",
		role: "成品书",
		// 挂靠理由同「章节正文」：对照表没有这一角色，按「它被拼进那份交付物」挂（ADR-0056 决策 9 仍挂这里）。
		// ⚠️ **目录族**（与「细目」「报告」同款）：一份分片叫什么、有几份，由派工那一路决定
		// （一路一个号），清单不该手抄。落在这族内 ⇒ 对账自动对上（ADR-0031 的接口清单口径）。
		path: `${WORK_DIR_NAME}/${CHAPTER_SHARD_DIR_NAME}/*`,
		producer: "subagent",
		scope: "chapter",
		disclose: "pointer",
		deliverable: false,
	},
	{
		family: "前言",
		// ADR-0056 决策 9：对照表从这一票起有「前言」这一行（dsh 独有，skill 侧没有独立前言文件）。
		role: "前言",
		path: `${WORK_DIR_NAME}/preface.md`,
		producer: "ai",
		scope: "book",
		disclose: "pointer",
		deliverable: true,
	},
	{
		family: "成品",
		role: "成品书",
		path: `${WORK_DIR_NAME}/book.md`,
		producer: "machine",
		scope: "book",
		disclose: "pointer",
		deliverable: true,
	},
	{
		family: "细目",
		role: "源材料索引",
		// ⚠️ 那一轮把**精读细目本身**收编进这一族（它原先单独占一行 `工作区/reading-{n}.md`）。
		// **那一行随票退役，不留第二份**：同一族既声明 `工作区/细目/*` 又声明一个更窄的具体名，
		// 「缺件」就会把同一件事点名两次（目录族已覆盖），而「多件」判定又不受影响——
		// 两头都不划算。收窄形状的合法改法写在 ADR-0031「给下游票的接口清单 · 那一轮」那一节。
		path: `${WORK_DIR_NAME}/${DETAIL_DIR_NAME}/*`,
		producer: "subagent",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		family: "报告",
		// ADR-0056 决策 9：检查记录四族之一，挂「检查记录」（对照表自这一票起有这一行）。
		role: "检查记录",
		path: `${WORK_DIR_NAME}/${REPORT_DIR_NAME}/*`,
		producer: "subagent",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		family: "探查报告",
		role: "源材料索引",
		path: `${WORK_DIR_NAME}/explore.md`,
		producer: "ai",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
		onlyWhen: "sources",
	},
	{
		family: "知识地图",
		role: "知识地图",
		path: `${WORK_DIR_NAME}/knowledge-map.json`,
		producer: "machine",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
		onlyWhen: "sources",
	},
	{
		// 站 3 那份正文：**AI 交内容、机器落盘**，带版本号
		// （`工作区/目标-v1.md`、`-v2`…，与 `工作区/方案/关卡N-vM.md` 同一条先例）。
		// 改前它**不在族表里** ⇒ `artifactDataForStage('goal')` 返回 `{}`、`stage-start` 事件不带
		// 产物路径、`产物清单.json` 里也没有它 —— 而它实实在在是一个有版本号、被界面读、
		// 被站 3／站 4 的结论件指向的产物。
		// ⚠️ 路径用族声明（`{n}` 序号族），⛔ 不写死 `目标-v1.md`：版本号是**盘上那一族最大的一版 ＋1**
		// 现算的（`nextGoalDocVersion`），写死就会指着上一版。
		// ⚠️ 读者是人（那一屏上逐条改／删／加的人），所以 `disclose: "pointer"` 与探查报告同档；
		// `productOpenMode` 另有一条 `isGoalDocRel` 把它判成 `'preview'`。
		family: "应用目标",
		role: "源材料索引",
		path: `${WORK_DIR_NAME}/目标-v${NUMBERED_SEGMENT}.md`,
		producer: "machine",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		// git 历史里那一轮的收口记录：**章级切片**的伴生交付件。
		// 机器从知识地图 ＋ 章节安排确定性派生（零 LLM，见 `workflow/knowledge-structure.js`），
		// 跟着 book.md 一起交付，但⛔ **不拼进 book.md**（书的正文边界不变）。
		// `onlyWhen: 'sources'`：没有知识地图的书本来就没有可派生的结构 ⇒ 不凭空多一条恒缺件。
		family: "知识结构",
		role: "知识地图",
		path: `${WORK_DIR_NAME}/知识结构.md`,
		producer: "machine",
		scope: "book",
		disclose: "pointer",
		deliverable: true,
		onlyWhen: "sources",
	},
	{
		family: "知识地图分片",
		role: "知识地图",
		path: `${WORK_DIR_NAME}/knowledge-map-${NUMBERED_SEGMENT}.json`,
		producer: "subagent",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
		onlyWhen: "sources",
	},
	// ⚠️ **这里曾经有一行 `工作区/reading-${NUMBERED_SEGMENT}.md`（family「精读细目」），
	// 那一轮把它并进上面的「细目」目录族了**——退役理由见那一行的注记。
	// 留这句注释是刻意的：哪天有人以为「精读细目该有自己的行」而加回来，
	// 「缺件点名两次」这件事就在注记里等着他。
	// ── 下面四行是 **2026-10-04 复核补的**：扫盘面原先用 `productOpenMode(...) === 'machine'`
	// 当「这是不是产物」的判据，于是**所有不开预览的产物都进不了登记**，而它们又在清单里被声明着
	// ⇒ 「前言」「知识地图分片」两族**恒缺件**（真书 `当代中国政府与政治精要/工作区/` 里
	// `preface.md` 与 `knowledge-map-01.json` 都在盘上，却永远点不出「在」）。
	// 一个恒红的判据比没有判据更坏（它教人忽略缺件那一半）。根因见 `SWEEP_EXCLUDED` 上方注记。
	{
		family: "章审计",
		// ADR-0056 决策 9：检查记录四族之一（章审计／审计读数／跨章审计／报告），挂「检查记录」。
		role: "检查记录",
		path: `${WORK_DIR_NAME}/audit-${NUMBERED_SEGMENT}.md`,
		producer: "subagent",
		scope: "chapter",
		disclose: "pointer",
		deliverable: false,
	},
	{
		// 审计读数行（`{errors_open, warnings_open, fixed, accepted}`）
		// 的落点。它由**机器**从各章 `audit-NN.md` 现算写回（`refreshAuditReadings`），不是审计员交的件。
		// ⚠️ 它是**派生快照**：闸门只从 `audit-NN.md` 现算，不读这份文件当判据（⛔ 过期快照不许洗绿）。
		// 为什么仍要进「应当有什么」：它落在书夹里；不声明就会被盘面对账报成「多件」，而多件恒红。
		family: "审计读数",
		// ADR-0056 决策 9：检查记录四族之一（派生快照也是检查读数）。
		role: "检查记录",
		path: AUDIT_READINGS_REL,
		producer: "machine",
		scope: "book",
		disclose: "never",
		deliverable: false,
	},
	{
		family: "跨章审计",
		// ADR-0056 决策 9：检查记录四族之一。
		role: "检查记录",
		path: `${WORK_DIR_NAME}/audit-cross.md`,
		producer: "subagent",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		family: "风格线",
		role: "风格与语法",
		// 风格线是**真产物**（gold/chapters 的 `brief.references` 必读件），今天不开预览只是
		// `productOpenMode` 白名单里没有它——那是界面取词那一面的事，不该由清单替它回避。
		path: `${WORK_DIR_NAME}/style-line.md`,
		producer: "user",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
	},
	{
		// **材料判定产物**从这一票起进「应当有什么」。
		//
		// 病（同票 ④′ 那条判据实测）：`工作区/材料判定.json` 是**探查段交工验货要的一件**
		// （`exploreArtifactProblems` → `materialJudgmentProblems`，缺了当场 400），却既不在本表、
		// 也不在 `SWEEP_EXCLUDED` ⇒ 它以「**多件**」的身份进每一本真书的产物对账
		// （「多件任何时候都是红的」，见 `book-shape.js` 文件头），而恒红那一半没人再看。
		// 同形实测见 `docs/测试信任边界.md` 演示通道那一行：真书今天同一形状。
		//
		// ⚠️ **只声明「有源的书」要它**（`onlyWhen: 'sources'`）：零源的书不探查、没有角色可判，
		// 凭空要一份等于给每一本零源书多一条**恒缺件**（`materialJudgmentProblems` 窄处②同一条理由）。
		// ⚠️ **不是读者成品**（`deliverable: false`）：它是机器与判定小助手之间的中间产物；
		// `producer` 取 `subagent`——写入者是那一趟书级材料判定小助手（派发档 `material-survey`），
		// 不是 `machine`（机器只读它、并进合并件）。
		family: "材料判定",
		role: "源材料索引",
		path: MATERIAL_JUDGMENT_REL,
		producer: "subagent",
		scope: "book",
		disclose: "pointer",
		deliverable: false,
		onlyWhen: "sources",
	},
	// ⚠️ **这里曾经有一族「大纲契约」`工作区/outline-contract.md`**——那一轮
	// 把它**退役**了，理由是**它没有任何生产者**：`src/**` 里除本表之外零处提到这一族
	// （票面第 3 条要的「死条目不许静静躺着」，判据见 `test-premature-announce.mjs` 的 ④′
	// `deadDeclarationFamilies`）。它当年的职责（机器写的章节契约）今天由 `workflow/actions/chapters.js`
	// 的 `outline` 那一支在**交工那一刻**落进 `工作区/outline.md`（契约字段 `chapters[].points` /
	// `volumeReason` 就在那一份里），所以「契约」不再是**另一份文件**，而是那份大纲的一个字段面。
	// ⚠️ 留这句注释是刻意的（与「细目」那一族退役 `reading-{n}.md` 同一纪律）：哪天有人以为
	// 「大纲契约该有自己的文件」而加回来，上面那条判据会**当场点名**——声明一族就得有生产者。
]);

/**
 * 产物行里找一族**共用的那一份文件**的书夹相对路径（`写作规范` / `章节安排` / `跨章审计` …）。
 *
 * ⚠️ 找不到就**抛**，不给兜底路径：这一族的路径是产物契约（改名＝改契约），兜一个「看起来对」的
 * 路径出来，读的人会以为它就是契约里的那一份。收口前，`artifact-fields`
 * 写的是 `find(...) ?? '工作区/audit-cross.md'`（静默兜底 ＋ 手抄第二份），`dispatch-assembly`
 * 又自己写了一遍同样的查找 ⇒ 合成这一个出口（见那张票落地记录的「复核 findings」一节）。
 *
 * @param {string} family 产物族的族名（逐字，见 `BOOK_PRODUCT_FAMILIES`）
 * @returns {string} 形如 `工作区/audit-cross.md`
 */
export function productFamilyPath(family) {
	const row = BOOK_PRODUCT_FAMILIES.find((candidate) => candidate.family === family);
	if (row === undefined) throw new Error(`产物清单里没有「${family}」这一族——路径读不出来`);
	return row.path;
}

/**
 * 产物族在**本书签名**下的书夹相对路径（写侧／指针侧的唯一投影出口）。
 *
 * ⚠️ **`productFamilyPath` 仍是识别面**：族表持老契约那一列，读侧靠它认老书；本函数不动它、
 * 也不改它一个字节的语义。这里是它的**写侧对偶**：同一族在老书上是老名、在新书上是签名名
 * （`书稿/<书名>.md`／`工作区/outline.json`／`书稿/第NN章.md`…）。
 *
 * ⚠️ **不新增并列清单**：五族的投影一律落到既有的单族出口（`deliverableBookRel`／`prefaceRel`／
 * `outlineRel`／`knowledgeRel` 与 `DELIVERABLE_CHAPTER_TEMPLATE_REL`）；本函数只负责
 * 「按签名挑哪一族走哪一支」。`manifestRowsFor` 的产物行投影也吃这一份（原先那里有一份**只在
 * 函数内**的同形映射——两处并存时改一处只会改掉一半，正是本仓「第二份量法」那条病）。
 *
 * @param {string} family 产物族的族名（逐字，见 `BOOK_PRODUCT_FAMILIES`）
 * @param {{contract?: 'new'|'legacy', bookName?: string|null}} [options]
 *   `contract` 由**调用链**按本书签名算好传进来（本模块不读盘、不猜）；缺省沿老契约。
 *   `bookName` 只影响「成品」那一族（新名的动态段）。
 * @returns {string} 书夹相对路径（章节正文那一族是带 `{n}` 的模板形状）
 */
export function productFamilyPathFor(family, { contract = "legacy", bookName = null } = {}) {
	if (contract !== "new") return productFamilyPath(family);
	if (family === "成品") return deliverableBookRel(bookName ?? "");
	if (family === "前言") return prefaceRel("new");
	if (family === "章节安排") return outlineRel("new");
	if (family === "知识结构") return knowledgeRel("new");
	if (family === "章节正文") return DELIVERABLE_CHAPTER_TEMPLATE_REL;
	return productFamilyPath(family);
}

export const ASSEMBLY_MOMENTS = Object.freeze(["brief", "dispatch", "pre-step"]);

/** 规范层的四列恒量：JSON 行不再逐行写它们（`role`／`producer`／`scope`／`deliverable`）。 */
export const FRAGMENT_LAYER_DEFAULTS = Object.freeze({
	role: SPEC_ROLE,
	producer: "machine",
	scope: "reference",
	deliverable: false,
});

/** 一行登记数据的合法键（`residentLines` 只许出现在 inline 行上；`pack` 只许五族包行带）。 */
const FRAGMENT_ROW_KEYS = Object.freeze(["path", "sections", "disclose", "assemblies", "manages", "residentLines", "pack"]);

/**
 * 登记数据的形状问题（空数组＝合法）。装载期对 JSON 现跑一遍（坏数据 fail closed），
 * 判据侧喂**同一段**（坏行必须逐条点名，⛔ 不另写一份「相似的量法」）。
 *
 * ⚠️ 这里只断**形状**与**跨行可判的闭集**：档位定得对不对、`assemblies` 标得准不准，是判断题，机器判不了。
 * `pack` 的内部按 `spec.md` §3.2 的键闭集判（{@link packMachineProblems}）；`id` 撞名／同站 must>2
 * 是跨行的（{@link packLintProblems}）。未知站名要调用方给 `options.stations`（装载期没有那份闭集，
 * ⛔ 本文件不手抄第二份）——**不给就不判那一条**，这一点见 `docs/测试信任边界.md`。
 * @param {unknown} rows
 * @param {{stations?: string[]}} [options]
 * @returns {string[]}
 */
export function fragmentRowProblems(rows, options = {}) {
	const problems = [];
	if (!Array.isArray(rows) || rows.length === 0) return ["登记表不是非空数组（防空跑：下面每一条都会恒绿）"];
	const seenPaths = new Set();
	for (const [index, row] of rows.entries()) {
		const at = `第 ${index + 1} 行`;
		if (row === null || typeof row !== "object" || Array.isArray(row)) { problems.push(`${at}不是对象`); continue; }
		for (const key of Object.keys(row)) if (!FRAGMENT_ROW_KEYS.includes(key)) problems.push(`${at}有未声明的键「${key}」`);
		if (typeof row.path !== "string" || !row.path.startsWith("resources/")) { problems.push(`${at}的 path 不是 resources/ 起头的非空字符串`); continue; }
		if (seenPaths.has(row.path)) problems.push(`${at}的 path 重复：${row.path}`);
		seenPaths.add(row.path);
		if (!DISCLOSE_MODES.includes(row.disclose)) problems.push(`${row.path} 的 disclose=${JSON.stringify(row.disclose)} 不在三档闭集里`);
		const assemblies = Array.isArray(row.assemblies) ? row.assemblies : null;
		if (assemblies === null) problems.push(`${row.path} 缺 assemblies 数组`);
		else {
			const bad = assemblies.filter((value) => !ASSEMBLY_MOMENTS.includes(value));
			if (bad.length > 0) problems.push(`${row.path} 的 assemblies 有越界值：${bad.join("、")}`);
			if (new Set(assemblies).size !== assemblies.length) problems.push(`${row.path} 的 assemblies 有重复值`);
			if (row.disclose === "never" && assemblies.length > 0) problems.push(`${row.path} 判 never 却挂了装配时刻：never 一个字都不给`);
			if (row.disclose !== "never" && assemblies.length === 0) problems.push(`${row.path} 不是 never 却没有任何装配时刻`);
		}
		if (row.sections !== undefined && (!Array.isArray(row.sections) || row.sections.length === 0 || row.sections.some((value) => typeof value !== "string" || value === ""))) problems.push(`${row.path} 的 sections 必须是非空字符串数组`);
		if (row.residentLines !== undefined && (!Array.isArray(row.residentLines) || row.residentLines.some((value) => typeof value !== "string" || value.trim() === ""))) problems.push(`${row.path} 的 residentLines 必须是非空字符串数组`);
		if (row.disclose !== "inline" && (row.sections !== undefined || row.residentLines !== undefined)) problems.push(`${row.path} 不是 inline 却声明了 sections／residentLines（那两格只属于常驻那一档）`);
		if (row.disclose === "inline" && (row.sections === undefined || row.residentLines === undefined)) problems.push(`${row.path} 判 inline 却没把 sections／residentLines 两格说全`);
		if (row.manages !== undefined && (row.manages === null || typeof row.manages !== "object" || typeof row.manages.what !== "string" || row.manages.what === "" || typeof row.manages.when !== "string" || row.manages.when === "")) problems.push(`${row.path} 的 manages 必须带非空 what／when`);
		// 包行（`ADR-0058` 决策 4）：只有五族目录下的包文件能带 `pack`，且内部按 §3.2 判。
		const packPath = isPackPath(row.path);
		if (row.pack !== undefined) {
			if (!packPath) problems.push(`${row.path} 带 pack 但不在五族包目录下（只许五族：forms/routes/styles/sizes/stages 的 <slug>.md）`);
			else {
				problems.push(...packMachineProblems(row.pack).map((problem) => `${row.path} 的 pack：${problem}`));
				if (row.disclose !== "pointer") problems.push(`${row.path} 的包行 disclose 必须是 pointer`);
				if (!Array.isArray(row.assemblies) || row.assemblies.length !== 1 || row.assemblies[0] !== "dispatch") problems.push(`${row.path} 的包行 assemblies 必须恰好是 ["dispatch"]`);
			}
		} else if (packPath) {
			problems.push(`${row.path} 是五族目录下的包文件却没有 pack 行——跑生成器补行（⛔ 手写登记表）`);
		}
	}
	problems.push(...packLintProblems(rows.filter((row) => row !== null && typeof row === "object" && row.pack !== undefined), options));
	return problems;
}

const fragmentProblems = fragmentRowProblems(FRAGMENT_ROWS);
if (fragmentProblems.length > 0) {
	throw new Error(`片段登记表 resources/references/fragments.json 有 ${fragmentProblems.length} 处形状问题：\n${fragmentProblems.join("\n")}`);
}

/**
 * 方法论规范行（指向 `resources/**` 的共用层）——与产物行**共用 `role` 与 `disclose` 两列**，
 * 一份登记表同时管产物与规范（handoff §4.2）。
 *
 * ⚠️ **表的真源是 `resources/references/fragments.json`**（`ADR-0057` 决策 1）：
 * 文档行五键（`path`／`sections`／`disclose`／`assemblies`／`manages`；inline 行多一格 `residentLines`），
 * 包行另多一格 `pack`（`ADR-0058` 决策 4；由五族目录的 md 生成），
 * `role`／`producer`／`scope`／`deliverable` 四列在这些行上恒量 ⇒ 改成**按层的默认值**
 * （{@link FRAGMENT_LAYER_DEFAULTS}），不再逐行写。本模块只做「补默认值 ＋ 保留旧的导出面」，
 * 下游读点（`discloseOf`／`registryRowsFor`／`manifestRowsFor`／`residentDeclaration`／包地图／
 * `manifestRel`）一个都不动；`SPEC_ROWS` 的逐行形状仍是「四列层默认值 ＋ JSON 那几键」。
 * ⛔ **不在代码里再写第二份表**：加／删一份片段＝改 JSON（迁移用的生成器只跑过一次、没入库，
 * 那一轮决策 7）。
 * ⛔ **不用 `node:fs` 读它**：本文件被打进前端 bundle（见文件头「零 node 内置依赖」），
 * 所以用 JSON 模块导入（`with { type: "json" }`），随 npm 包走、运行期读。
 *
 * ⚠️ `scope` 恒为 `reference`，所以它们**不进对账差集**（不在书夹里）。
 * `deliverable` 恒 `false`：共用层不是交付物，它是**方法论**。
 *
 * ── 第 1 层之后，`disclose` 这一列是**注入的唯一判据**（ADR-0031「给下游票的接口清单 → 那一轮」）──
 * 注入件集合＝这些行里 `disclose !== "never"` 的切片，**一份一行登记（一句话 ＋ 路径）**。
 * 逐档口径（与 `GLOSSARY.md`「disclose」词条同文）：
 * · `pointer` —— 只给**一行** ＋ 精确路径，正文要读时自己回读（注入面那一行是
 *   `engine.onepagerLine()` 的「管什么 ＋ 何时需要」，指针兜底块另给节号台账）。
 * · `inline`  —— **摘要常驻 ＋ 正文按指针回读**（2026-10-29 · 那一轮）。
 *   今天**只有一份**：`audit-and-testing.md` 的 **§九**；它常驻的是那一行声明的
 *   `residentLines`（两行规则 ＋ 两条内容词），§九 正文留在 `resources/references/` 当单一事实源。
 *   ⚠️ 它管的是**那一节**，不是整份文档：同一份文档的其余小节仍走 pointer／状态迁移→节表。
 *   ⚠️ 旧口径是「整节正文常驻」（约 5 千字符）；真机读数证明宿主剪枝把中段剪掉、到达率只有 17.9%
 *   ⇒ 声明面把交付形态从「整节」改成「摘要」，`disclose` 这一档仍叫 `inline`（不新增档位）。
 * · `never`   —— 一个字都不给，连指针都没有。今天这一档收着**模式卡那一族**（`patterns/` 下的卡）：
 *   它们只能经 `patterns/README.md`（那一行是 pointer，行 ＋ 路径）按教学问题翻，不进任何交办说明。
 *
 * ⚠️ **为什么 `patterns/` 的卡判 never、README 判 pointer**：判据是「这一步的 brief 要不要给」，
 * 不是「仓里有没有这份文件」。入口那一行必须始终是 pointer，否则那些卡就真的成了死文件。
 *
 * ⚠️ **`assemblies` 记的是「哪一刻读它」**（取值域 {@link ASSEMBLY_MOMENTS}；人设零行、不进表）：
 * `brief`＝交办说明（含常驻块与状态迁移注入）；`dispatch`＝派单件（`DISPATCH_SPECS` 的形状出处那几份）；
 * `pre-step`＝每步注入（本票还没有行）。⚠️ 本票只**登记**它：取值域与「`never` ⇒ 空」由判据断，
 * 消费者在期二／期三才出现（ADR-0057 决策 2）。⛔ 派单面本身**不进这张表**（那一轮决策 3：
 * `DISPATCH_SPECS.shapeRel` 独立声明自己的节）。
 *
 * ⚠️ **`never` 那一族的逐行理由**（表本身在 JSON，JSON 不带注释，理由留这一处；逐字来由见引入
 * 那一笔提交与它点的票）：模式卡 `patterns/` 两级目录下的卡只能经 `patterns/README.md` 翻；
 * `two-routes.md`／`chapter-grammar-starter.md`／`auditor-prompt-template.md`／`mechanism.md` 在
 * 2026-10-28 的九份真 brief 取证里零命中（那一轮按裁决 §5 降级，行与文件都留着）；
 * `knowledge-list-organization.md` 是方法论（与模式卡同档：入口 pointer、本体 never）。
 * 非 never 行里，派单模板另走 `dispatch`（见 `assemblies`）；`forms/` 的包行也只有派单面读
 * （第 2 关的 `{{体式写法指引}}`；包行由 `scripts/gen-pack-rows.mjs` 从五族目录生成）。
 *
 * ⚠️ **上一版有一行指向不存在的文件**（`references/tool-discipline.md`）：工具纪律那一页纸住在
 * `audit-and-testing.md` 的 §九 里（`engine.pickSections()` 按层级切出来——那一轮
 * 起认 `##`／`###` 两级，对 `##` 锚点与旧口径逐字等价），共用层并没有那份独立文件。
 * 它当时是绿的，因为判据只断「行数 ≥3」。按 `disclose` 切片注入之后这种悬空声明会取到空气，
 * 所以 `test-book-shape.mjs` 现在断「每条非 never 声明至少解析得出一份盘上真在的文件」。
 */
export const SPEC_ROWS = Object.freeze(
	FRAGMENT_ROWS.map((row) => Object.freeze({ ...FRAGMENT_LAYER_DEFAULTS, ...row })),
);

/**
 * `path` → 清单行（**视图，不是第二份来源**）：注入面要按路径问「这一份该给多少」，
 * 每次线性扫会逼调用点自己判「没找到怎么办」——那正是第二份默认值的温床。
 * @type {Readonly<Record<string, object>>}
 */
export const SPEC_ROW_BY_PATH = Object.freeze(
	Object.fromEntries(SPEC_ROWS.map((row) => [row.path, Object.freeze({ ...row })])),
);

/**
 * 某一根轴**能选的 slug**（`spec.md` §3.3）。
 *
 * 唯一来源是 `fragments.json` 的包行（`SPEC_ROWS` 的 `pack` 行）——⛔ 手写清单、⛔ 现扫目录。
 * 第 2 关写点判 `values.style`／`values.size` 的「未知值 400 并点名可选值」时读它。
 *
 * @param {"genre"|"route"|"style"|"size"|"stage"} axis 轴名
 * @returns {string[]} 该轴所有包的 `value`（去重、升序；空数组＝这一轴还没写包）
 */
export function packChoicesForAxis(axis) {
	const choices = SPEC_ROWS
		.filter((row) => row?.pack?.axis === axis && typeof row.pack.value === "string" && row.pack.value !== "")
		.map((row) => row.pack.value);
	return [...new Set(choices)].sort();
}

/**
 * 路径 → 清单行（**带通配的那一族也认**）：`SPEC_ROW_BY_PATH` 只认逐字相等的键，
 * 而清单里有一行是**声明式的族**（`resources/references/patterns/＜组＞/＜卡＞.md` 那一行）。
 * 判据侧要问「这条被点名的路径在不在声明面上」时，逐字查会把那一族的成员全判成「没登记」。
 *
 * ⚠️ **通配的语义就一种**：`*` 匹配**一段**（不含 `/`），与 `manifestPathMatches` 的 `/*` 尾巴**不是同一件事**
 * （那一份答「书夹里这条实际路径属不属于这条声明」，本函数答「这条共用层路径解析到哪一行」）。
 * ⛔ 不合并两者：一个是书夹对账、一个是声明面查表，混起来会让「老名归一」被套到共用层路径上。
 *
 * @param {string} path `resources/…` 形态或包内 rel
 * @returns {object|null} 命中的那一行（逐字命中优先），没有＝`null`
 */
export function specRowFor(path) {
	const text = String(path ?? "");
	const exact = SPEC_ROW_BY_PATH[text] ?? SPEC_ROW_BY_PATH[`resources/${text}`] ?? null;
	if (exact !== null) return exact;
	const rel = text.replace(/^resources\//, "");
	for (const row of SPEC_ROWS) {
		const declared = row.path.replace(/^resources\//, "");
		if (!declared.includes("*")) continue;
		const pattern = `^${declared.split("/").map((seg) => seg.split("*").map((part) => escapeRegExpLiteral(part)).join("[^/]*")).join("/")}$`;
		if (new RegExp(pattern).test(rel)) return row;
	}
	return null;
}

/**
 * 声明面里**判 `inline` 的那几行**（＝唯一常驻的正文面），逐行连它声明的**节号**与**摘要行**一起给出来。
 *
 * 病（spec §5.4 D1）：声明面原先只有**文件粒度**（整份 `audit-and-testing.md` 判 inline），
 * 而实现常驻的只有 `## 九、` 那一节约 5 千字符 ⇒ **声明面比实现面宽了两万多字符**。
 * 这一份就是「声明面自己说常驻哪几节」，注入面照它取正文（⛔ 不许在代码里再写一个节号字面量）。
 *
 * 2026-10-29：返回形状加一格 `lines`——
 * `sections` 仍声明**来源**，`lines` 声明**交付形态**（摘要）。`lines` 为空时注入面退回按
 * `sections` 取节正文；四行文本的单一出处仍是 `SPEC_ROWS`，本函数只给副本。
 *
 * @returns {Array<{path: string, rel: string, sections: string[], lines: string[]}>}
 */
export function residentDeclaration() {
	return SPEC_ROWS.filter((row) => row.disclose === "inline").map((row) => ({
		path: row.path,
		rel: row.path.replace(/^resources\//, ""),
		sections: [...(row.sections ?? [])],
		lines: [...(row.residentLines ?? [])],
	}));
}

/** 一份包内 rel 的**声明面 rel**（清单行以 `resources/` 起头，挂载面与一页纸登记表用裸 rel）。 */
export const specRelOf = (path) => String(path ?? "").replace(/^resources\//, "");

/**
 * 声明面上每一行**路径里的目录**（去重、按层级升序）。
 *
 * ⚠️ 从那一轮起**包地图不再渲染文件夹**（目录树是宿主一眼可查的事实）。
 * 它今天是 `PACKAGE_DIR_ROWS` 那张解释表的**目录面出处**：`test-path-index.mjs` ④ 用它两向对账
 * （派生出来的每个目录都要有一行非空解释，解释表里也不许有落不到的目录），所以这里 ⛔ 不是备用出口。
 *
 * ⚠️ **带通配的段不进目录面**（`patterns/＜组＞/` 那种不是真目录）；根 `resources/` 也在里面
 * （它是模式资产层的入口，映射的基准由 `RESOURCE_ROOT_LINE` 给）。
 *
 * @param {string[]} paths 清单行路径
 * @returns {string[]} 形如 `resources/`、`resources/references/subagent-prompts/`
 */
export function packageDirsOf(paths) {
	const dirs = new Set()
	for (const path of paths) {
		const segments = String(path ?? "").split("/").filter((s) => s !== "")
		for (let i = 1; i <= segments.length - 1; i += 1) {
			const head = segments.slice(0, i)
			if (head.some((s) => s.includes("*"))) continue
			dirs.add(`${head.join("/")}/`)
		}
	}
	return [...dirs].sort((a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b))
}

/**
 * 模式资产层**目录**的一行说明（每个文件夹「管什么 ＋ 什么时候该读」）。
 *
 * ⚠️ 从那一轮起它**不再参与包地图渲染**：包地图只登记可注入的**文件**行，
 * 目录树是宿主一眼可查的事实。这一份留给**书夹投影**（`bookDirExplanationOf()`）解释
 * `resources/…` 那几族登记行落到的目录。
 *
 * ⚠️ **键面与声明面闭包**：这张表的键恰好是 `packageDirsOf(SPEC_ROWS)` 派生出来的那些目录
 * （多一条＝永远不会被命中的死行，少一条＝投影里一行空白解释），由 `test-path-index.mjs` ④ 两向对账。
 */
export const PACKAGE_DIR_ROWS = Object.freeze({
	"resources/": { what: "模式资产层的根（入口 SKILL.md ＋ 这份包地图 ＋ references/）", when: "任何时候——先在这里认清哪一层管什么，再按需下钻" },
	"resources/references/": { what: "共用的方法论文档（规范、契约、清单、不变量、审计细则）", when: "要判某一步该按哪条规矩做、或产物的字段契约长什么样时" },
	"resources/references/patterns/": { what: "内置教学模式库（README 是入口，全部卡按教学问题翻）", when: "关卡②选教学模式、给每章设计板块结构时" },
	"resources/references/forms/": { what: "体式库（README 是索引，每份体式自带必含板块平表与写法指引）", when: "第 2 关选体式、或要读某一份骨架的写法指引时" },
	"resources/references/routes/": { what: "路线包（每份一条路线的写作铁律）", when: "写作/审计/交办按四轴选中这条路线时" },
	"resources/references/styles/": { what: "风格包（每份一种写法风格的铁律）", when: "第 2 关选了这种风格、或派单要内联它的铁律时" },
	"resources/references/sizes/": { what: "体量包（每份一种篇幅取向的铁律）", when: "第 2 关选了这种体量、或派单要内联它的铁律时" },
	"resources/references/stages/": { what: "阶段包（每份一段工序自己的追加铁律；今天只有范例章那一份）", when: "gold 站（范例章）选中这一阶段时" },
	"resources/references/subagent-prompts/": { what: "小助手派发模板（一档一份：写、审、对齐、图审校…）", when: "要派哪一档小助手时按对应那一份填" },
	"resources/references/starters/": { what: "起始组合包目录（每格一份包：默认卡表、默认章与包外卡的组理由）", when: "站 4 给起点建议、站 7 从包出发时要读它的机器面时" },
});

/**
 * **包地图**（spec §5.5 E1；那一轮去缓存）：模式资产层里每个**可注入**文件
 * 「什么时候该读 ＋ 谁产出它」。
 *
 * ⚠️ **只登记 `disclose !== "never"` 的行**：包地图是**注入索引**，`never` 一个字都不给、
 * 也不进索引（文件本体仍可按路径人工查）。目录树与每份的「管什么」都是 AI 一眼能查到的宿主事实，
 * 不再抄进地图；真正查不到的三件事——路径、什么时候该读、谁产出它——才是这张表的内容。
 *
 * ⚠️ **由声明面生成，⛔ 不手写第二份**：`when` 只认两处——`onepage`（挂载面那一页纸登记表）
 * 或那一行自己的 `manages`（**互斥**，判据断「两样不许同时有、也不许都没有」）；
 * `producer` 逐行取自声明面那一格。
 *
 * @param {Record<string, {what: string, when: string}>} onepage 挂载面的一页纸登记表（`METHODOLOGY_ONEPAGE`）
 * @returns {{path: string, when: string, producer: string}[]}
 */
export function packageMapRows(onepage = {}) {
	return SPEC_ROWS
		.filter((row) => row.disclose !== "never")
		.map((row) => {
			const rel = specRelOf(row.path);
			const entry = onepage[rel];
			return {
				path: row.path,
				when: entry?.when ?? row.manages?.when ?? "",
				producer: row.producer ?? "",
			};
		});
}

/** 包地图的 Markdown 渲染（生成物 `resources/package-map.md` 的正文；判据拿它与生成结果逐字比）。
 *
 * ⚠️ **⛔ 不落任何本机绝对路径**（spec §5.5 E1 点名的第三个来源 `RESOURCE_ROOT_LINE` 只取它的**形式**）：
 * 把某台机器的 `RESOURCES_DIR` 写进一份入库文件，正是 git 历史里那一轮的收口记录 那个病
 * （代码里出现某台机器的路径）。基准那一行改成**说清它是运行时的哪一格**，值由运行时的 `brief.resourceRoot` 给。
 */
export function packageMapMarkdown(onepage = {}) {
	const rows = packageMapRows(onepage)
	const line = (row) => `- \`${row.path}\`：什么时候该读：${row.when}｜产出：${row.producer}`
	return [
		"# 模式资产层的包地图（生成物）",
		"",
		"> ⛔ **这份文件是生成的**：`node scripts/gen-package-map.mjs --write` 照 `src/domain-rules.js` 的",
		"> `SPEC_ROWS` 与挂载面的一页纸现算。手改它等于改一份下一趟就被覆写的临时件。",
		"> 判据 `test/test-path-index.mjs` 双向对账：地图里每一项都在**可注入的**声明行里、可注入的每一行都在地图里（`never` 不进索引）。",
		">",
		"> 映射的基准：下面每条 `resources/…` 都相对**运行时**的方法论根目录拼",
		"> ——就是 `brief.resourceRoot` 那一格（交办件里的 `RESOURCE_ROOT_LINE` 也印它，本机绝对路径）。",
		"> ⛔ 这里不印那个绝对路径：印了就是把某台机器的路径写进入库文件。",
		"",
		"## 文件",
		"",
		...rows.map(line),
		"",
	].join("\n")
}

/**
 * 书夹（书里的那一层）每个目录的**一行解释**——「讲这类活 ⇒ 模式的资产」，所以它住在模式这一侧。
 *
 * ⚠️ 与包地图的分工（spec §5.5 的载体归属判据）：**讲这本书 ⇒ 书里的产物；讲这类活 ⇒ 模式的资产**。
 * `工作区/`「里头是这本书的产物」是**这类活**的规矩（每本书都一样）⇒ 归这里；
 * 而「这本书的 12 个目录到底是什么」随流程在变 ⇒ 由 {@link bookDirIndex} **现算**，
 * ⛔ **不落「每本书的说明书」**（书夹 `README.md` 只在建档写一次，实测真书 12 个目录里 5 个没被解释）。
 */
export const BOOK_DIR_ROWS = Object.freeze({
	// ⚠️ 路径由**目录名常量**现拼（⛔ 不用 `PROPOSAL_DIR_REL` 那几个 `_REL`）：
	// 那几条 `_REL` 在本文件里定义在**下面**（当时的那一节附近），模块初始化时还在 TDZ
	// ⇒ 这里引它们会当场 `ReferenceError`。目录名这一层仍是**同一份常量**（名字没有第二处）。
	".": { what: "书夹根：这本书的身份件与说明书（新契约 `书.json`／`说明.md`，老书 `project.json`／`README.md`）＋四个层目录", when: "要知道这本书从哪来、改过什么时" },
	"sources": { what: "老书的上传原件目录（老段名，只读兼容）", when: "翻阅此前建的书时才可能碰到" },
	[MATERIAL_DIR_NAME]: { what: "材料层：原件与转换稿（下游只读）", when: "读材料、抽结构、定知识点时" },
	[`${MATERIAL_DIR_NAME}/${ORIGINAL_DIR_NAME}`]: { what: "你上传的原件（机器一个字都没改过）", when: "要回看原件、或核对转换稿有没有失真时" },
	[`${MATERIAL_DIR_NAME}/${CONVERTED_DIR_NAME}`]: { what: "每份材料的 Markdown 转换稿", when: "精读、抽结构、抽知识点时（真相源）" },
	[WORK_DIR_NAME]: { what: "机器写出来的内容（书里的产物都在它下面）", when: "找这本书的任何产物时先来这里" },
	[`${WORK_DIR_NAME}/${PROPOSAL_DIR_NAME}`]: { what: "每一次拍板的设计方案（含修订版次）", when: "要看某一关当时凭什么拍板、或回看上一版方案时" },
	[`${WORK_DIR_NAME}/${DECISION_DIR_NAME}`]: { what: "确认点的结论件（每站一份，机器读的下游输入）", when: "要判「上一站拍了什么」、或下游要拿结论时" },
	[`${WORK_DIR_NAME}/${CHAPTER_SHARD_DIR_NAME}`]: { what: "章正文分片（小助手一人一片，章正文由机器拼）", when: "要看某一路执笔写了什么、或重拼章正文时" },
	[`${WORK_DIR_NAME}/${DETAIL_DIR_NAME}`]: { what: "精读小助手落的全文细目（每份材料一份）", when: "要看某份材料读出来的细节原文时" },
	[`${WORK_DIR_NAME}/${REPORT_DIR_NAME}`]: { what: "审计与检查报告（机器按落盘件读）", when: "要看某一章／某一趟审计查出了什么时" },
	[`${WORK_DIR_NAME}/${PATTERNS_DIR_NAME}`]: { what: "这本书自产的模式卡（一层；内置卡从不进书夹）", when: "关卡②模式选型、写写作规范时" },
	[`${WORK_DIR_NAME}/_旧版产物`]: { what: "归档的旧稿（深改／重做把上一版搬进来留底）", when: "要回看被替换掉的那一版时" },
	"模式库": { what: "老书的模式卡目录（老段名，只读兼容）", when: "翻阅此前建的书时才可能碰到" },
	"模式库/自定义": { what: "老书里用户粘贴描述、AI 提炼出来的模式卡（老段名，只读兼容）", when: "同上——它必须与内置卡一起被逐张读过" },
	[PROCESS_DIR_NAME]: { what: "过程层：只增的账本／记录（新契约 `账本.jsonl`／`记录.md`，老书 `timeline.jsonl`／`过程记录.md`）、关键节点存档与派生登记", when: "要回退到最近一次存档、或看账本与登记时" },
	[`${PROCESS_DIR_NAME}/${ARCHIVE_DIR_NAME}`]: { what: "关键节点自动存的档（可回退）", when: "回退、或定点修改前留底时" },
	// ── 老书只读兼容（写侧永远用新名；那一轮只读不搬）──
	[LEGACY_WORK_DIR_NAME]: { what: "老书的工作区（老名，只读兼容）", when: "翻阅此前建的书时才可能碰到" },
	[LEGACY_PROPOSAL_DIR_NAME]: { what: "老书的方案目录（老名，只读兼容）", when: "同上" },
	[LEGACY_ARCHIVE_DIR_NAME]: { what: "老书的存档目录（老名，只读兼容）", when: "同上" },
	[LEGACY_CONVERTED_DIR_NAME]: { what: "老书的转换稿目录（老名，只读兼容）", when: "同上" },
	[DELIVERABLE_DIR_NAME]: { what: "交付物层：读者成品（成品书／章正文／前言／知识结构，封闭集）", when: "要看这本书的成书与各章正文时" },
});

/** 书夹相对路径所属的**目录**（`a/b/c.md` → `a/b`；根下的文件 → `.`）。 */
export function bookDirOf(path) {
	const segments = posixBookRel(path).split("/").filter((s) => s !== "")
	return segments.length <= 1 ? "." : segments.slice(0, -1).join("/")
}

/**
 * 目录 → 一行解释。「书夹那一层」与「模式资产层」各有一份表，**同一个目录只从一份里取**
 * （⛔ 不合并成一张大表：那会把「这本里的产物」与「这类活的资产」混成一份，判据再也分不开两者）。
 * @param {string} dir 书夹相对或包内相对的目录（根为 `.`）
 */
export function bookDirExplanationOf(dir) {
	// ⚠️ 两个键形都要试：包地图的文件夹键带尾斜杠（`resources/references/`），
	// 而书夹这边由 `bookDirOf()` 派生出来的是**不带尾斜杠**的形状（`resources/references`）。
	return BOOK_DIR_ROWS[dir] ?? PACKAGE_DIR_ROWS[dir] ?? PACKAGE_DIR_ROWS[`${dir}/`] ?? null
}

/**
 * **书夹现算投影**（spec §5.5 E2）：把这一本书**此刻**的目录面算成一份索引，
 * 每个目录一行解释，并把 `outputs`／`references`／`materials`／`registry` 那几族登记行**合并进来**
 * （同一事实只落一处：登记行在投影里**逐行归到自己那个目录下**，不再散在四处）。
 *
 * ⚠️ **不落新件**：它是**投影**，随流程现算——书夹的形状每走一步都在变，
 * 落盘的地图一天就烂（书夹 `README.md` 的实证：真书 12 个目录里 5 个没被解释，四条目录的时间都晚于它）。
 * ⛔ **也不改成「每次注入」**：这一份进的是结构化字段（`brief.bookDirs`），
 * 与「交办件正文」是两回事，常驻面的体积不受它影响。
 *
 * ⚠️ **共享层那几族（`registry`）的路径以 `resources/` 起头**——它们不在书夹里，所以
 * 它们归到的是**模式资产层**那几个目录（解释取自 `PACKAGE_DIR_ROWS`）。两层的解释各出一份表，
 * 而「哪个目录由哪一份解释」是**确定的**（不是二选一兜底）：`resources/…` 归模式层，其余归书夹层。
 *
 * @param {{dirs?: string[], rows?: {family: string, path: string}[]}} input
 *   `dirs` ＝ **盘上真的建出来的**目录（书夹相对）；`rows` ＝ 四族登记行（已归一成 `{family, path}`）
 * @returns {{dir: string, what: string, when: string, rows: object[]}[]}
 */
export function bookDirIndex({ dirs = [], rows = [] } = {}) {
	const all = new Set([".", ...dirs.map((d) => posixBookRel(d)).filter((d) => d !== "")])
	// ⚠️ **同一事实只落一处**：同一个路径在四族里会重复出现（`brief.registry` 由未去重的挂载面派生；
	// chapters 那一段的 `references` 里也点着同一批共用层文档）⇒ 照单全收会让投影里同一行出现两次，
	// 那正是「同一事实落两处」的形状。**按路径去重**（先到的那一族留下，⛔ 不是按 `(family, path)`——
	// 那样同一个文件仍会以两族身份各占一行）。
	const uniqueRows = []
	const seen = new Set()
	for (const row of rows) {
		if (typeof row?.path !== "string" || row.path === "") continue
		if (seen.has(row.path)) continue
		seen.add(row.path)
		uniqueRows.push(row)
	}
	for (const row of uniqueRows) all.add(bookDirOf(row.path))
	return [...all]
		.sort((a, b) => (a === "." ? -1 : b === "." ? 1 : a.split("/").length - b.split("/").length || a.localeCompare(b)))
		.map((dir) => {
			const line = bookDirExplanationOf(dir)
			return {
				dir,
				what: line?.what ?? "",
				when: line?.when ?? "",
				rows: uniqueRows.filter((row) => bookDirOf(row.path) === dir),
			}
		})
}

/**
 * 扫盘写登记时的**排除表**：这些路径不是「产物」，不进登记。
 *
 * ⚠️ **这一份判据刻意不引用 `productOpenMode`**（2026-10-04 复核改）。原先扫盘用
 * 「`productOpenMode(rel) === 'machine'` 就跳过」当「这是不是产物」的判据——那是**两个不同的问题**：
 * `productOpenMode` 答的是「这份东西怎么给人看」（白名单之外的**默认**是 machine），
 * 扫盘答的是「工作区里有没有产物」。拿前者当前者会连坐：**凡是不开预览的产物都进不了登记**，
 * 而清单照样声明着它们 ⇒ 「前言」「知识地图分片」两族恒缺件。真书
 * `当代中国政府与政治精要/工作区/` 的盘上清单证实了这件事（`preface.md`、
 * `knowledge-map-01.json`、`audit-01.md`、`style-line.md` 全在，都点不出「在」）。
 * 一个恒红的判据比没有判据更坏——它教人忽略缺件那一半。
 *
 * 逐条带理由，是因为「排除」是把红变绿的方向——一条没有理由的排除就是给自己开后门。
 * 与 `test-contract-action-catalog.mjs` 的 `GATE_EXCLUDED_SOURCES` 同一纪律。
 */
export const SWEEP_EXCLUDED = Object.freeze([
	{
		path: `${WORK_DIR_NAME}/_旧版产物/*`,
		reason: "归档的旧稿：深改/重做把上一版搬走留底（`deep-modify.js`）。它已经**不再是应当有的产物**，"
			+ "留在登记里会让「多件」永远红。",
	},
	{
		path: `${WORK_DIR_NAME}/${MANIFEST_FILE_NAME}`,
		reason: "产物清单自己：它是**应当有什么**那一半，让它进「实际有什么」等于自己对自己对账。",
	},
	{
		path: `${WORK_DIR_NAME}/progress.md`,
		reason: "进度账本：它是**协调用的中间件**（谁做到哪一步），不是给读者看的产物。"
			+ "那一族归「环节状态」管——按 ADR-0031 决策 4，状态是**派生**的，不从产物里数。",
	},
	{
		// 那一轮（§C10 那条「人的产物在产物清单那一层没有类目」的落地）。
		path: KNOWLEDGE_MAP_EXCLUSIONS_REL,
		reason: "**人的裁决记录**（图上划掉的那几条，那一轮那份件）：它是**追溯与协调用的中间件**，"
			+ "不是「应当有」的读者产物——**没划过任何卡的书本来就不该有它**，把它声明进"
			+ "「应当有什么」（`BOOK_PRODUCT_FAMILIES`）会给每一本新书凭空多一条**恒缺件**"
			+ "（一个恒红的判据比没有判据更坏）。而它今天真的会落到 `工作区/` 里 ⇒ 不进这张排除表，"
			+ "它就会以「多件」的身份让形状对账**永远红**（「多件任何时候都是红的」，见"
			+ "`book-shape.js` 文件头）。⇒ 排除掉它，两半都对。"
			+ "⚠️ 「人的产物」那一档今天**不叫 `human`、叫 `user`**（`ARTIFACT_PRODUCERS` 里已在册，"
			+ "`style-line.md` 就是同一档）⇒ 本票**不给 producer 加档**（加一个同义的 `human` 只会让"
			+ "同一档有两个名字）。",
	},
	{
		// 结论件（确认点的拍板结论，`工作区/决策/NN.json`）。
		path: `${DECISION_DIR_REL}/*`,
		reason: "**确认点的拍板结论**（一站一份，含驳回也留的那一份）：它是**追溯与协调用的中间件**，"
			+ "不是「应当有」的读者产物——**跳过的站本来就不该有它**，声明进「应当有什么」会给每一本"
			+ "跳站的书凭空多一条**恒缺件**；而它今天真的会落到 `工作区/` 里 ⇒ 不进这张排除表，"
			+ "它就会以「多件」的身份让产物形状对账**永远红**（「多件任何时候都是红的」，见"
			+ "`book-shape.js` 文件头）。⚠️ 目录族按 `*` 前缀匹配（见下面 {@link isSweepExcluded}）。",
	},
	{
		// 那一轮（真书抽样发现的缺口）：关卡 1–3 的设计提案与修订件。
		path: `${PROPOSAL_DIR_REL}/*`,
		reason: "**关卡 1–3 的设计提案（含修订件）**：版本数按拍板轮次长（`关卡N-vM.md`），"
			+ "不是清单能预先声明的一族；走豁免跳关的书本来就不该有它 ⇒ 声明进「应当有什么」会给"
			+ "每一本书凭空多一条恒缺件。而它真的会落到 `工作区/方案/` 里 ⇒ 不进这张排除表，"
			+ "它就会以「裸目录 ＋ 裸文件」的身份让四层准入与产物形状对账永远红"
			+ "（ADR-0056 决策 5 的开口是「清单一行 ∪ 排除一行」）。",
	},
	{
		// 「给出那一份」在书夹里的副本。
		path: READER_QUESTIONNAIRE_ISSUED_REL,
		reason: "**可选动作「发一份读者情况问卷」写出的那一份**（屏一用的 `.md` 抄本）："
			+ "没发过卷的书本来就不该有它 ⇒ 声明进「应当有什么」会给每一本新书凭空多一条**恒缺件**"
			+ "（一个恒红的判据比没有判据更坏）；而它真的会落到 `工作区/` 里 ⇒ 不进这张排除表，"
			+ "它就会以「多件」的身份让产物形状对账**永远红**。⚠️ 它**不是**第二份事实源：只是给出那一刻的"
			+ "抄本（收卷人拿到的就是它，经通用下载路由）。它是否在盘上**不作任何放行条件**。",
	},
	{
		// 造书用户手粘回来的回卷原文。
		path: READER_QUESTIONNAIRE_RETURNED_REL,
		reason: "**人粘回来的回卷原件**：它是人的输入与追溯证据，不是「应当有」的读者产物"
			+ "——没发过卷／还没回卷的书本来就不该有它，声明进「应当有什么」会凭空多一条**恒缺件**；"
			+ "而它真的会落到 `工作区/` 里 ⇒ 不进这张排除表，它就会以「多件」的身份让产物形状对账"
			+ "**永远红**。⚠️ 它的形状判据只在**有件时**生效（件在就要非空；无件＝不适用，"
			+ "⛔ 不是违约、⛔ 不是放行条件）——判据住 `src/workflow/reader-questionnaire.js`，"
			+ "下游（AI 逐条读、代笔落剔除记录）归那一轮。",
	},
	{
		// AI 写的那份**题面**（`工作区/问卷题面.json`）。
		path: READER_QUESTIONNAIRE_TEXT_REL,
		reason: "**可选件：AI 写的读者问卷题面**：\n"
			+ "它只在**探查交工**那一条路上被写（`stage-submit` 的 `stage=explore`，形状闸\n"
			+ "`readerQuestionnaireProblem` 是唯一判据），而**不交也合法**（卷子退回今天的确定性版）⇒\n"
			+ "声明进「应当有什么」会给每一本没写题面的书凭空多一条**恒缺件**（一个恒红的判据比没有\n"
			+ "判据更坏）；而它真的会落到 `工作区/` 里 ⇒ 不进这张排除表，它就会以「多件」的身份让\n"
			+ "产物形状对账**永远红**（「多件任何时候都是红的」，见 `book-shape.js` 文件头）。\n"
			+ "⚠️ 它**不是**第二份事实源：题面写的是「怎么问」，机器印的行型与回卷解析一个字不动；\n"
			+ "它是否在盘上**不作任何放行条件**（不在＝按条退回干清单印）。",
	},
	{
		// 写卷小助手交的**意图件**（`工作区/问卷意图.md`）。
		path: READER_QUESTIONNAIRE_INTENT_REL,
		reason: "**可选件：写卷小助手交的那份意图件**：\n"
			+ "它是写卷与读卷之间唯一能带过去的东西（两者之间隔着真人填写）——只有派过写卷小助手、\n"
			+ "且它真交了这一份的书才有它。⇒ 声明进「应当有什么」会给每一本没派过写卷小助手的书凭空\n"
			+ "多一条**恒缺件**；不进这张排除表，它就会以「多件」的身份让产物形状对账**永远红**。\n"
			+ "⚠️ 机器**一个字都不读**它的内容（它不是判据的输入面）；它在不在也不作任何放行条件——\n"
			+ "缺它时读卷那一路不跑（退回今天的教学句），⛔ 不拿空意图硬读。",
	},
	{
		// 读卷子代理交的**问卷判断**（`工作区/问卷判断.json`）。
		path: READER_QUESTIONNAIRE_VERDICT_REL,
		reason: "**可选件：读卷子代理交的那份问卷判断**：\n"
			+ "只有「回卷件在盘上＋意图件在盘上＋派过写卷小助手」三个条件同时成立、且那一路真交了\n"
			+ "这一份的书才有它。⇒ 声明进「应当有什么」会给每一本没走过读卷那条路的书凭空多一条\n"
			+ "**恒缺件**；不进这张排除表，它就会以「多件」的身份让产物形状对账**永远红**。\n"
			+ "⚠️ 机器只验形状（`drop`／`skip` 两条数组），⛔ 不验它读得对不对；它也不作任何放行条件\n"
			+ "（落记录仍由主笔发 `graph-opinion`，那份件只当读数的出处）。",
	},
	{
		path: `${WORK_DIR_NAME}/outline-contract.md`,
		reason: "**老书里那份已退役的「大纲契约」遗留件**（那一轮把它从"
			+ "`BOOK_PRODUCT_FAMILIES` 退役：`src/**` 里零生产者，它当年的职责已并进 `工作区/outline.md`"
			+ " 的 `chapters[].points`／`volumeReason` 字段面）。老书盘上真可能还留着这一份"
			+ "（真书取样见 `docs/测试信任边界.md` 的故事 04 一节）⇒ 不进这张排除表，它就会以「多件」的"
			+ "身份让那本书的产物形状对账**永远红**（「多件任何时候都是红的」，见 `book-shape.js` 文件头），"
			+ "而那是**改名/退役留下的痕迹**，不是这本书做错了什么。⚠️ 排除它≠假装没有过：退役这件事与"
			+ "「它为什么不再声明」逐字写在这一条里；新书不会再产出它。",
	},
	{
		// 那一轮（`spec.md` D13）：站 7 交工那一刻由机器生成的渲染件（派生件，可重算）。
		path: `${WORK_DIR_NAME}/${CHAPTER_FORM_FILE_NAME}`,
		reason: "**章节形态渲染件**（`spec.md` D8／D13）：它是组合 ＋ 卡正文的"
			+ "派生件（可重算），站 7 交工那一刻由机器生成、书内只读——**老书没有它是正常态**。"
			+ "它不在「应当有什么」清单里（清单在建档时生成，那一刻还没有组合）⇒ 不进这张排除表，"
			+ "它就会以「多件」的身份让产物形状对账**永远红**（「多件任何时候都是红的」，见 "
			+ "`book-shape.js` 文件头），而老书还会凭空多一条「缺件」。⇒ 排除掉它，两半都对。",
	},
]);

/**
 * 该路径是否被排除表收掉（登记扫盘面用；目录族按 `*` 之前的那个前缀匹配）。
 *
 * ⚠️ **输入先过 {@link normalizeBookRel}**：老书扫出来的行带的是老名前缀（老名那一段的进度账本），
 * 不归一的话排除表一条都对不上——`progress.md` 会以「多件」的身份永远红着，
 * 而它明明是中间件（下面那条理由白写了）。
 */
export function isSweepExcluded(rel) {
	const path = normalizeBookRel(rel);
	return SWEEP_EXCLUDED.some((entry) =>
		entry.path.endsWith("/*")
			? path === entry.path.slice(0, -2) || path.startsWith(entry.path.slice(0, -1))
			: path === entry.path,
	);
}

/**
 * 排除表一行**凭什么成立**的唯一判据：`reason` 是字符串，且 **trim 后长度 > 30**。
 *
 * ⚠️ **当时的等量替换（ADR-0056 决策 8）**：这条规则原先在判据里
 * 抄了三处（`test-book-shape.mjs` 一处通用 `>20` ＋ 两份问卷检测各一处 `>30`）。三处各量一遍的
 * 两个洞：① **不 trim** ⇒ 一串纯空白能过「理由非空」；② 抄三份 ⇒ 改一处漏两处（阈值还会漂）。
 * 现在规则只住这里，判据逐条喂 `SWEEP_EXCLUDED`，反证直接喂假的 reason。
 *
 * ⚠️ 它**只判理由**，不判那条路径该不该排除：排除的方向是把红变绿，理由写得清不等于排得对；
 * 后者归「清单 ∪ 排除表」那一层（`bookAdmissionReport` 的白名单）。
 *
 * @param {{path?: string, reason?: unknown}} entry 排除表的一行
 * @returns {string[]} 问题（空数组＝这一行成立）
 */
export function sweepExclusionEntryProblems(entry) {
	const problems = [];
	const reason = entry?.reason;
	if (typeof reason !== "string" || reason.trim().length <= 30) {
		problems.push("「reason」必须是 trim 后超过 30 个字符的字符串");
	}
	return problems;
}

/**
 * 一个清单行的 `path` 声明**匹配**哪些实际路径。
 *
 * 三种声明形状（各有各的必要，不是一份正则硬套）：
 * · 逐字（`工作区/book.md`）：只匹配那一个；
 * · **序号族**（`工作区/chapter-{n}.md`）：一段 `\d+` ——章节数是**排定之后**才知道的，
 *   清单在建档时就写死它，所以只能按族声明；
 * · **目录族**（`工作区/细目/*`）：该前缀下的任意路径 ——那一族里有多少件、叫什么，
 *   由**谁产出**决定（当时的每份细目按材料分号），清单不该手抄。
 *
 * ⚠️ 路径一律是**书夹相对**（带 `工作区/` 前缀），不是工作区相对——那是 `productOpenMode`
 * 与清单两边的共同口径；写成工作区相对的话 `productOpenMode` 会把每一行都判成 `'machine'`。
 *
 * ⚠️ **两侧都先过 {@link normalizeBookRel}**：老书的登记行带老名前缀（老名那一段的章节正文），
 * 而清单声明的永远是新名（`工作区/chapter-{n}.md`）——不归一的话老书**每一族都恒缺件**，
 * 而「多件」那一族还会在同一次对账里把它们逐条点名两次。归一是单向的，新名原样穿过。
 *
 * @param {string} declared - 清单行声明的 path
 * @param {string} actual - 登记行里的实际路径
 * @returns {boolean}
 */
export function manifestPathMatches(declared, actual) {
	const a = normalizeBookRel(declared);
	const b = normalizeBookRel(actual);
	if (a === "") return false;
	if (a.endsWith("/*")) {
		const prefix = a.slice(0, -1);
		return b === prefix.slice(0, -1) || b.startsWith(prefix);
	}
	// ⚠️ **章节族是唯一宽度有契约的序号族**（至少两位，ADR-0056 决策 3）：通用 `{n}` 的 `\d+`
	// 会把合法书名 `第1章` 当成章正文（它不在保留区，`第1章.md` 是成品、不是章）。这里走与
	// {@link deliverableChapterNo} 同一条识别锚点；其它序号族（`chapter-{n}.md`／`目标-v{n}.md`…）
	// 各有各的宽度契约，仍按通用 `\d+` 走（决策 10 的答复：不许把通用 `{n}` 全局收紧成两位）。
	if (a === DELIVERABLE_CHAPTER_TEMPLATE_REL) return DELIVERABLE_CHAPTER_RE.test(b);
	if (!a.includes(NUMBERED_SEGMENT)) return a === b;
	// `{n}` 是**段内的一个占位**（`chapter-{n}.md`），必须逐段替换：整段换成 `\d+` 认不出带前缀的段名，
	// 而只认「整段等于 `{n}`」会让 `chapter-{n}.md` 永远匹配不上（第一版就是这么写的，见本函数上方注记）。
	const pattern = a
		.split("/")
		.map((segment) =>
			segment
				.split(NUMBERED_SEGMENT)
				.map((part) => escapeRegExpLiteral(part))
				.join("\\d+"),
		)
		.join("/");
	return new RegExp(`^${pattern}$`).test(b);
}

/**
 * 产物清单里**规范行**的列序（`family` 之后那六问）。与 `MANIFEST_ROW_KEYS` **同集、不同序**：
 * 六问的**集合**由那个常量唯一持有，这里的**序**是既存字节形状（见 `manifestRowsFor()` 的注记）。
 */
const SPEC_MANIFEST_ORDER = Object.freeze(["role", "path", "producer", "scope", "deliverable", "disclose"]);

/**
 * 本书**应当有什么**的清单行——按本书形状**探出来**（handoff §4.2）。
 *
 * @param {{route?: string, science?: boolean, hasSources?: boolean}} bookShape 建档时的探针结果
 * @returns {object[]} 清单行（六问齐全）
 */
export function manifestRowsFor({ hasSources = false } = {}, { contract = "legacy", bookName = null } = {}) {
	// ⚠️ **产物行也必须显式投影成「清单那六问」**——
	// `BOOK_PRODUCT_FAMILIES` 是**声明面**，它另带自己的过滤列（`onlyWhen: "sources"`，见那一族的注记）。
	// 原先这里写的是 `({ family, ...six }) => ({ family, ...six })`，于是带 `onlyWhen` 的那几族
	// 把**过滤输入**漏进了书里：`产物清单.json` 是**键闭集**（`family` ＋ 六问，见上面的
	// `MANIFEST_ROW_KEYS`），多一个键就是违约。这条病是**既存**的（那一轮那次合并带进来），
	// 不是那一轮造的——那一票只是让它在演示书上显形。
	// 既往没被抓住，是因为 `test-book-shape.mjs` 的键闭包那一格只喂**无源**夹具：`hasSources === false`
	// ⇒ 带 `onlyWhen` 的四族全被过滤掉，那一格永远看不到多余键。判据已随本票补上**有源**那一档 ＋ 反证。
	// ⇒ `onlyWhen` 只做**过滤输入**，不进输出（⛔ 不是写侧删字段：那样读侧与写侧各存一份形状，
	// 而 `engine.declaredStageRowsMissingFromManifest` 与 `test-tool-discipline.mjs` 拿到的仍是脏行）。
	// ⚠️ **列名从 `MANIFEST_ROW_KEYS` 现取，不手抄第三份**（收口 review）：键集合的唯一出处是上面
	// 那个常量；手抄一份「相似的六问」在键集变了时不会自己红。列序 ＝ `family` ＋ 那个常量的顺序，
	// 与原先手写的顺序**逐字节相同**（所以这一改动不动盘上那份清单的一个字节）。
	// **四族交付物的路径按签名投影**（ADR-0056 决策 1／3／4）。
	// 族表本身仍持**老契约**那一列（识别面 `productFamilyPath` 靠它认老书，见决策 4 的「读逐文件」）；
	// 新契约书落 `书稿/`，所以清单行在建档／改名那一刻按签名换一列。老契约默认值逐字不变。
	const deliverablePathFor = (family) => (
		contract === "new" ? productFamilyPathFor(family, { contract, bookName }) : null
	);
	// **起始组合包不进书夹产物清单**。它是机器读的起点数据（与
	// `resources/references/starters/grid.json` 同类：读它的只有站 4／5／7 的动作层与派单层），
	// 不是主笔在某一站要打开读的规范。进清单会让**每本新书**的 `工作区/产物清单.json` 多一行，
	// 而演示通道的 cassette 逐字节指纹会把这一行当成流水线变化（`test-collab-replay.mjs`）。
	// ⚠️ 这是**清单里的呈现面**，不是注入面：它照旧在片段登记表里登记 `disclose: never`。
	const manifestSpecRows = SPEC_ROWS.filter((row) => !String(row.path ?? "").startsWith("resources/references/starters/"))
	const productRows = BOOK_PRODUCT_FAMILIES.filter((entry) => entry.onlyWhen !== "sources" || hasSources === true).map(
		(entry) => {
			const row = Object.fromEntries(["family", ...MANIFEST_ROW_KEYS].map((key) => [key, entry[key]]));
			const projected = deliverablePathFor(entry.family);
			if (projected !== null) row.path = projected;
			return row;
		},
	);
	// ⚠️ **规范行也要投影成「清单那六问」**：登记行的键比产物清单多（`sections`／`manages`／
	// `assemblies`／`residentLines`），而写进书夹的 `产物清单.json` 是一个**键闭集**
	// （`test-book-shape.mjs` 的 `MANIFEST_ROW_KEYS` 断「多了哪一列」）。`...row` 直铺会把声明面的列
	// 带进书里，那既不是产物清单该装的东西，也会把「多了『manages』」判红。
	// ⇒ 列名与列序**只有这一处**（`[SPEC_MANIFEST_ORDER]`），值从登记行现取（四列恒量已由层默认值补上）。
	// ⚠️ 这一支的列序与上面那一支**不同**（`deliverable` 在 `disclose` 前）：那是既存字节形状，
	// **有意不动**——改成统一列序会让盘上那份清单里规范行的字节一起变；列序是 JSON 对象里
	// **无语义**的差异，不值得为它再动一次基线。⛔ 别把它「顺手」对齐成 `MANIFEST_ROW_KEYS` 的顺序。
	return [...productRows, ...manifestSpecRows.map((row) => Object.fromEntries([
		["family", "规范"],
		...SPEC_MANIFEST_ORDER.map((key) => [key, row[key]]),
	]))];
}

/**
 * 两份表对账：`清单 ∖ 登记` ＝ 缺件、`登记 ∖ 清单` ＝ 多件，**各自点名**；外加 **撞名**
 * （`collisions`，ADR-0056 决策 3／那一轮）。
 *
 * ⚠️ **域**：`scope === 'reference'` 的规范行不进差集（它们指向共用层，不在书夹里）；
 * 排除表收掉的路径也不进差集（归档旧稿与清单自身不是产物）。
 *
 * ⚠️ **防空跑**：两侧各解析出 0 行时差集恒为空、这道判据恒绿。所以调用方（与判据）必须各自
 * 带**下限**——两侧行数下限、每类产物的份数下限。先例：`test-shared-artifacts.mjs:41`。
 *
 * ⚠️ **撞名两层都报，且不改差集**（决策原文：「一个实际路径只要命中多族，就仍算被覆盖，不额外制造
 * missing」）：声明层（清单两族的路径可能落到同一个具体文件，文件还不存在时就判）＋实际层
 * （登记里的同一路径命中多族）。碰撞判定的实现住在 {@link manifestCollisionsFor}（在文件后半，
 * 因为它要新契约交付物的识别常量；函数声明提升，调到这里不踩 TDZ）。
 *
 * @param {object[]} manifestRows
 * @param {object[]} registryRows
 * @returns {{missing: object[], extra: object[], collisions: object[]}}
 */
export function reconcileManifestRows(manifestRows, registryRows) {
	const manifest = Array.isArray(manifestRows) ? manifestRows : [];
	const registry = (Array.isArray(registryRows) ? registryRows : []).filter((row) => !isSweepExcluded(row?.path));
	const targets = manifest.filter((row) => row?.scope !== "reference");
	const covered = (path) => targets.some((row) => manifestPathMatches(row.path, path));
	const missing = targets
		.filter((row) => !registry.some((found) => manifestPathMatches(row.path, found?.path)))
		.map((row) => ({ family: row.family, role: row.role, path: row.path, scope: row.scope }));
	const extra = registry
		.filter((row) => !covered(row?.path))
		.map((row) => ({ path: row.path, open: row.open ?? null }));
	const collisions = manifestCollisionsFor(targets, registry);
	return { missing, extra, collisions };
}

// ── 字数口径 ────────────────────────────────────────────────────────────────

/**
 * 全书唯一的汉字计数判据（GLOSSARY.md「字数」词条）：只数 CJK 统一汉字，
 * 数字、字母、标点、空白均不计。展示与派生都调用这里，禁止别处再写一份量法。
 */
const HANZI_RE = /[\u4e00-\u9fff]/g;

/** 统计文本中的汉字数；非字符串按空文本处理。 */
export function countHanzi(text) {
	return String(text ?? "").match(HANZI_RE)?.length ?? 0;
}

/**
 * 某一章的**字数兜底**（汉字）——`targetWords` 自从那一轮起是
 * 「至少要有这么多」，⛔ 不再是上限/参考区间。
 *
 * 取值顺序与交办说明同一个口径（`engine.js` 的铺章 brief）：本章 `targetWords` →
 * 旧书书级 `meta.targetWords`。**两处都没有 ⇒ `null`（没有兜底，不判）**：
 * 老书没填过这个字段时不许凭空造一个 6000 去拦它——那是把「没预算」读成「预算 6000」。
 * 真书/新书在 outline 交工时已把逐章目标归一成 ≥500 的数（`actions/chapters.js`），
 * 所以 `null` 只落在没走过那一跳的老账本上。
 *
 * ⚠️ 这是全仓唯一的兜底口径：交工闸门、交付清单与章节面板都读它，⛔ 别处不再拼一份
 * 「`targetWords ?? meta.targetWords ?? 6000`」。
 *
 * @param {object|null|undefined} meta 书级账本
 * @param {number} n 1 基章号
 * @returns {number|null} 兜底汉字数；没有目标值时为 `null`
 */
export function chapterWordsFloor(meta, n) {
	const chapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : [];
	const chapter = chapters[Number(n) - 1];
	for (const value of [chapter?.targetWords, meta?.targetWords]) {
		const words = Number(value);
		if (Number.isFinite(words) && words > 0) return Math.round(words);
	}
	return null;
}

// ── 主 AI 上下文占用（宿主会话投影）──────────────────────────────────────────────
//
// 折算口径为何在这里而不在 UI 侧：**a 两侧都必须知道的规则**。
// 界面那一半要把宿主的 `contextPressure` 投影值折成百分比，
// 领任务说明那一半也要折同一份数（否则同一个数在两屏上说两个话）——
// 所以口径只有这里一份。只有“界面那句话怎么写”（`contextOccupancySentence`）
// 才算单侧展示文案，它留在 `src/ui/rules.js`。
//
// 数据源：宿主 `@deepseek-ai/dsh-token-meter` 的 `contextPressure` 会话投影
// （与宿主输入区角标「上下文已用 51%」同一份数据）。快照与来源路径见
// `docs/reference/dsh-context-occupancy-contracts.md`。

/**
 * 宿主 `contextPressure` 投影值 → 占用百分比（0-100 的整数）。
 *
 * 口径逐字照宿主 `@deepseek-ai/dsh-client-ui-conversation` 的 `contextOccupancy()`：
 *   分子 = `projectedTokens ?? pressureTokens`（下一个请求真正要花多少，不是上一次报的）
 *   分母 = `contextWindow`（最新一条路由容量）
 *   结果 = `Math.min(100, Math.round(分子 / 分母 * 100))`
 *   **任一缺失 → null**。
 *
 * ⚠️ 宿主自陈这三个字段各自 last-wins、**不是一次原子观测**：
 * 换模型时可能配成「新容量 + 旧用量」直到下一次请求报用量。
 * 它是**u7ed9人看的参考，不是计费或闸门输入**（上游逐字说法见快照）。
 *
 * **读不到就返回 null**：没报过用量、没适配器报容量、投影整个缺席，一律 null；
 * 调用方必须照此**不渲染**（不显示 0%、不编一个百分比）。
 * @param {unknown} pressure 宿主会话投影值 `ContextPressureProjection | undefined`
 * @returns {number | null} 占用百分比，或 null（读不到）
 */
export function contextOccupancyPercent(pressure) {
	if (pressure === null || typeof pressure !== "object") return null
	const used = pressure.projectedTokens ?? pressure.pressureTokens
	const capacity = pressure.contextWindow
	if (!Number.isFinite(used) || !Number.isFinite(capacity) || capacity <= 0) {
		return null
	}
	return Math.min(100, Math.round((used / capacity) * 100))
}

// ── 素材角色 ────────────────────────────────────────────────────────────────

/** 素材角色六分类（canonical 集合；顺序即上传区下拉顺序）。
 *
 * 第六档 `底本`（`spec.md` §7.7）：小说的底本是**被讲的对象**
 * （不是被改写的对象，也不是学生用书）。它**只由 AI 判定**——{@link guessRoleFromName} 刻意
 * 不加猜测规则：猜错比不猜更贵。 */
export const ROLES = Object.freeze([
	"学生用书",
	"教师用书",
	"考纲",
	"讲义",
	"真题",
	"底本",
]);

/** 按文件名猜素材角色（规则兜底，AI 识别失败时用）。 */
export function guessRoleFromName(name) {
	const n = String(name ?? "").toLowerCase();
	if (/(教师|教参|teacher|教学参考|教师用书)/.test(n)) return "教师用书";
	if (/(考纲|大纲|课标|syllabus|课程标准)/.test(n)) return "考纲";
	if (/(真题|试卷|试题|卷子|exam|paper|test)/.test(n)) return "真题";
	if (/(讲义|教案|课件|笔记|handout|notes)/.test(n)) return "讲义";
	return "学生用书";
}

// ── 材料格式（受理白名单）─────────────────────────────────────────────────────
//
// 那一轮（那次裁决：只先拆这一档）：整段搬进**零依赖**的 `./material-formats.js`，
// 本处**原样再导出**这些名字（当时的 13 个 ＋ 当时的 3 个）——7 个 `src/`
// 消费点与既有测试的 import 面一行不改。该档的解释与
// 裁决记录（第三方事实镜像、白名单的代价、「别只改名单不改那份 `## Comments`」）跟着搬去了那一边，
// 本处不复述。
//
// ⚠️ `export … from` **不建本地绑定**：本文件其余段落里还在用的那个名字（`judgeMaterialUploadSize`
// 那一档调 `isAutoSplittableMaterial`）必须**单独 import 一次**，否则是运行期 ReferenceError
// ——那一轮实施时实测撞到过一次（`test-upload-size-precheck.mjs` 与
// `test-material-gap-stance.mjs` 当场红），而这条路径没有静态闸能提前看见。
// 通用对象判据从零依赖叶子取（同形不同名的抄件已清）。
import { isPlainObject } from "./plain-object.js";
import { isNonEmptyText } from "./plain-text.js";
// 正则元字符转义从零依赖叶子取（同一段字符类原本在本文件三处与
// `workflow/engine.js`／`workflow/actions/gates.js` 各写一遍，共 5 处；`-` 那一支是同一件事的第二种写法）。
import { escapeRegExpLiteral } from "./regex-text.js";
import { isAutoSplittableMaterial, isDirectTextMaterial, isLocalConvertMaterial } from "./material-formats.js";
// 站 3 正文文件名那一族的**唯一判据**（`goal-doc-format.js` 零依赖、
// 双侧可用）。⚠️ 写侧 `workflow/goal-doc.js` 的**读**用的是同一个文件的 `GOAL_DOC_RE`（不是这个谓词），
// 界面那张卡引的是 `renderGoalDoc`／`readGoalDoc`／`goalDocRel`——三处**共用同一份文件名形状**，
// 但**只有本文件与 `ui/view-rules.js` 这两个消费点**调 `isGoalDocRel`。
import { isGoalDocRel } from "./goal-doc-format.js";
export {
	MINERU_KNOWN_EXTENSIONS,
	MATERIAL_FORMATS,
	MATERIAL_FORMAT_EXCLUSIONS,
	MATERIAL_FORMAT_EXTENSIONS,
	// 本地直读格式（md／markdown／txt）那一张表与受理面（并集）。
	DIRECT_TEXT_FORMATS,
	DIRECT_TEXT_EXTENSIONS,
	// 本地转换格式（epub／html／htm／xhtml）那一张表、扩展名与判据。
	LOCAL_CONVERT_FORMATS,
	LOCAL_CONVERT_EXTENSIONS,
	ACCEPTED_MATERIAL_EXTENSIONS,
	isDirectTextMaterial,
	isLocalConvertMaterial,
	stripDirectTextExtension,
	stripLocalConvertExtension,
	notTextBinaryMessage,
	notUtf8TextMessage,
	// 云端通道不收的那几档（mobi／azw3）＋ 两侧共用的受理判定 ＋ 各档结局。
	MATERIAL_FORMAT_OFF_CHANNEL,
	MATERIAL_INTAKE,
	judgeMaterialFileIntake,
	materialExtensionOf,
	isAcceptedMaterialFormat,
	materialFormatOf,
	originalSourceRel,
	originalPreviewOpenable,
	materialFormatFamily,
	isAutoSplittableMaterial,
	materialFormatAccept,
	unsupportedMaterialFormatMessage,
} from "./material-formats.js";

// ── 材料转换结局（per-source 三值）────────────────────────────────────────────
//
// 那一轮＋ ADR-0028 决策 1：`meta.sources[].converted` 从布尔升成三值枚举
// `'pending' | 'ok' | 'failed'`，且**只有一个真相源**——不另开 `error` 字段（两个真相源必然不一致：
// 「转成了但报错」这种事一旦有两个字段可写，就迟早出现一个说 ok 一个说 failed）。
//
// 这份归一住在**读侧**：老书（`converted` 还是布尔）照 `=== true ? 'ok' : 'pending'` 读，
// **只读归一、不回写**——回写等于凭代码改用户那份账，而老书的两种写法读出来本来就等价。
// 写入面（上传新建、转换落定）一律直接写三值字符串，于是 `project.json` 里新老两代并存是常态。
//
// ⚠️ **「正文偏少」不是第四个态**（`GLOSSARY.md`「机器检查契约原则」：字数闸门只判逐章兜底，不判**材料正文**的长短）。
// 某份「转成了、但正文很短」照旧是 `ok`；空产物（full.md 零内容）判失败是 04 的机器闸门，不是这里。

/** 材料转换结局的三个取值（canonical 集合；判定一律经 `convertedState`，别处不另写三元判据）。 */
export const CONVERTED_STATES = Object.freeze(["pending", "ok", "failed"]);

/**
 * 一份材料的转换结局 → 三值枚举。
 *
 * - 已是三个枚举值之一：原样返回；
 * - 老书布尔：`true → 'ok'`，其余（`false`／字段缺席）→ `'pending'`；
 * - 其余（不认识的值／写坏的数据）：一律 `'pending'`。
 *   ⚠️ 这个兜底方向是**故意的**：不认识的当 pending 意味着「还会被重新挑去转」，
 *   当 failed 则是「永远不动、静默消失」——后者正是这张票要治的病。
 *
 * @param {unknown} source `meta.sources[]` 的一格
 * @returns {"pending"|"ok"|"failed"}
 */
export function convertedState(source) {
	const value = source?.converted;
	if (CONVERTED_STATES.includes(value)) return value;
	return value === true ? "ok" : "pending";
}

// ── 范例章 ──────────────────────────────────────────────────────────────────

/** 范例章章号（1 基；旧账本/缺省 = 1）。meta 字段名 goldChapter 为历史遗留。 */
export function goldChapterNo(meta) {
	return Number.isSafeInteger(meta?.goldChapter) && meta.goldChapter >= 1
		? meta.goldChapter
		: 1;
}

// ── 交办阶段（ACT_STAGES）────────────────────────────────────────────────────

/**
 * 交办的 7 个阶段名 —— **本仓唯一一份手写处**（那一轮落，那一轮归属裁决）。
 *
 * 消费点**全部从它派生**，各自不许再抄一遍：`agent-tool.js` 的 `ACT_STAGES`／`ACT_STAGE_ENUM`
 * （模型看到的那句枚举）与 `workflow/engine.js` 的两张 7 键映射（段 key、推进次序）。
 * 判据：`test-agent-tool.mjs` 那道全 `src/**` 的扫描闸——第二份手写处当场红。
 *
 * ⚠️ **成员面与标签面是两个面，别合并**：
 *   · **成员面**＝本表（7 项，**含 `gate`**）。`gate` 在里面是刻意的，不是遗留：`stage-submit`
 *     有正式的 `gate` 分支，主笔要为它交出完整方案（那一轮 · 2026-10-05 裁决）；
 *   · **标签面**＝`workflow/engine/labels.js` 的 `STAGE_LABELS`（**6 键、无 `gate`**）与
 *     `stageLabel()` 对 `gate` 的**特判**（标签要带关卡号）——本表**不喂**标签面，`STAGE_LABELS`
 *     也不许补 `gate`（那会造出第二个 `gate` 标签来源，与那个特判打架）。
 *   · `PHASES`／`SEGMENT_PHASE`（皆上文）与 `CHAPTER_PROGRESS_STAGES`（章节流水线那 5 个）
 *     也是**别的面**，不在这里合并。
 *
 * ⚠️ 上面那条判据的**枚举面比现实窄**（窄处纪律）：它数的是「`src/**` 里
 * **数组字面量**形状的手写清单」，**对象键形状**（`{ explore: …, gate: …, … }`）够不着——
 * 谁把第二份清单改写成对象键，那道闸不响。engine 那两处今天正是对象键形状（本票改成派生）。
 * 反过来，**次序**同样是契约：它是 `stage-submit` 那句枚举文案里的次序（`ACT_STAGE_ENUM` 逐字）。
 */
export const ACT_STAGES = Object.freeze([
	"explore",
	// 站 3（`goal`）：产「应用目标」那一道交办。**加这一格的判据是事实，不是补全欲**——
	// `actions/gates.js:284`（点「🔁 让 AI 重写这几条」）与 `:471`（站 2 拍过板之后另跑一趟）
	// **两处都调 `handoffAndDrive(ctx, project, 'goal', …)`**：写 `pendingStage`、落实 `stage-start`
	// 事件、唤醒主笔。⇒ 它一直在做交办的全部动作，只是**不在交办的名单里**。
	// 不在名单的直接后果：`mechanism-facts` 按本表算 `handoff`，于是发给模型的技术档案里写着
	// 「`goal`: handoff=无」——**一句假话**，还被 `test-skill-mechanism-drift.mjs` 的缺口基线冻着。
	// ⚠️ 位置＝**第 2 位**：与真实站序一致（站 2 探查 → 站 3 应用目标 → 站 4 关卡①）。
	// 这条次序有活消费者：`workflow/engine.js` 的 `NEXT_STAGE_VALUES` 按下标与它并列。
	"goal",
	"gate",
	"outline",
	"gold",
	"chapters",
	"merge",
	"final",
]);

/**
 * 最后检查被驳回之后，重新交工时**逐条交代去向**的取值域。
 *
 * 与风格线那条 `styleCheck` 的 `adopted`／`conflict`／`superseded` **不是同一张表**，别合并：
 * 那一条答的是「你说的这条风格我怎么办」，这一条答的是「你说的这条意见我办了没有」——
 * `done`（办了）／`not-done`（没办，要一句原因）／`superseded`（不适用了）。
 *
 * ⚠️ 机器只断「**有没有逐条交代**」，⛔ **不断「交代得对不对」**——后者是维护者的手感题
 * （`docs/adr/0005` §「这条没改什么」第 2 条：没人做出的判断仍然是空的）。
 * 服务端（`src/workflow/final-redo.js`）与界面（`src/ui/view-rules.js`）都从这一份取值，
 * ⛔ 不许各抄一份枚举。
 */
export const FINAL_REDO_STATUSES = Object.freeze([
	"done",
	"not-done",
	"superseded",
]);

// ── 六阶段 ──────────────────────────────────────────────────────────────────

/**
 * 六阶段流水线（canonical 全称；进度条等窄处的短标签由各端显式派生，勿回写此处）。
 */
export const PHASES = Object.freeze([
	{ n: 1, label: "材料准备" },
	{ n: 2, label: "源探查" },
	{ n: 3, label: "教学设计" },
	{ n: 4, label: "范例章" },
	{ n: 5, label: "全章写作" },
	{ n: 6, label: "终检与交付" },
]);

/** 六阶段标签：按阶段号取 canonical 全称（未知返回空串）。 */
export function phaseLabel(n) {
	return PHASES.find((p) => p.n === n)?.label ?? "";
}

/**
 * 分段（`/textbook/process` 那批）kind → 阶段号：阶段片一格＝一个阶段＝若干分段/步；
 * 「材料准备」（阶段 1）没有分段，故本表没有 1（它就是一步）。
 * 后端 buildProcessMap（src/workflow.js）给每个分段打 phase 用它，前端把分段按阶段分组
 * 也用它——阶段片归属是双端共用的知识，两侧不许各写一份映射（单一事实源）。
 * 2026-09-21 起界面把分段读成「步」，但本表仍按机器词分段工作（见 GLOSSARY.md「阶段与步」）。
 */
export const SEGMENT_PHASE = Object.freeze({
	explore: 2,
	gate: 3,
	outline: 3,
	gold: 4,
	chapter: 5,
	review: 5,
	merge: 6,
	final: 6,
});

// ── 章节流水线进度 ──────────────────────────────────────────────────────────

/**
 * Machine-valid-stage single source（机器合法 stage 的单一事实源）。
 * ui/view-rules.js 与 ui/rules.js 的展示映射有意留在各自语义层，不在这里合并。
 */
export const CHAPTER_PROGRESS_STAGES = Object.freeze([
	"writing",
	"auditing",
	"audited",
	"finalizing",
	"done",
]);

const CHAPTER_PROGRESS_LABELS = Object.freeze({
	writing: "写",
	auditing: "审",
	audited: "审完待复核",
	finalizing: "复核",
	done: "交工",
});

export const CHAPTER_PROGRESS_REQUIREMENT =
	`按章上报 progress：chapter=N；stage=${CHAPTER_PROGRESS_STAGES
		.map((stage) => `${stage}（${CHAPTER_PROGRESS_LABELS[stage]}）`)
		.join("|")}`;

/**
 * `progress` 的 `chapter`／`stage` 形状判据（那一轮 · **债-11 的单一出处**）。
 *
 * 病（改之前）：两条路都把越界 `chapter`／枚举外 `stage` **静默丢**——AI 工具面把它展开成
 * `{}` **不转发**（`agent-tool.js` 的 `progress` 分支）、HTTP 面把它判成 `null`（`chapters.js`）。
 * 不拒收、不提示、不记账：AI 写错了自己看不见，账上也没有这一笔，界面上挂的仍是旧闻。
 *
 * 今天：**拒收并点名**——返回的这句话就是 AI 看到的那条错误（工具面在发请求之前就抛、
 * HTTP 面 `reject(400, …)`）。⛔ 不改事件类型、不新开通道（沿用既有的 B 类「调用方自己把请求
 * 写错」处置：裸 400，不落「交工被拒」那条账——见 `chapters.js` 那段分类注释）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**（照窄处纪律写在旁边）：
 *   ① `stage` 那一半只认 `CHAPTER_PROGRESS_STAGES` 这 5 个值，**不是**「stage-brief／stage-submit
 *      的那 7 个阶段名」（那是 `ACT_STAGES`，另一张表、另一个动作族）；拿阶段名当章流水线阶段
 *      （如 `stage=explore`）在这里是越界。
 *   ② `chapter` 那一半：形状（≥1 的整数）恒判；**上限只有调用方把「这本书共几章」传进来时才判**
 *      （工具面离线早退时读不到书，只能判形状）——传 0／省略＝不判上限。
 *   ③ 它**不**判「这一章现在到底走到哪一步了」（越报阶段＝进度线漂移）——机器没有这条判据，
 *      也不假装有：那条是 `chapterPipeline` 的消费面（界面）与 AI 自查的事。
 *   ④ 它**不**判 label／detail 的语义（那是下面 `progressLineShapeProblem` 那一层）。
 *
 * @param {unknown} chapter 原始 chapter（`'3'` 这类数字字符串照旧归一化后判——归一化口径不变）
 * @param {unknown} stage   原始 stage
 * @param {number} [chapterTotal] 这本书的章数（0／省略＝不知道，不判上限）
 * @returns {string|null} `null`＝合法；否则一句话＝拒收理由（逐字点名越界的值 ＋ 合法取值）
 */
export function progressFieldProblem(chapter, stage, chapterTotal = 0) {
	const stageGiven = stage !== undefined && stage !== null;
	const chapterGiven = chapter !== undefined && chapter !== null;
	if (stageGiven && !CHAPTER_PROGRESS_STAGES.includes(String(stage))) {
		return `progress 的 stage 不在本章流水线的取值里：「${String(stage)}」——只能是 ${CHAPTER_PROGRESS_STAGES.join("|")}（要报阶段就得连 chapter=N 一起报）`;
	}
	if (chapterGiven) {
		const n = Number(chapter);
		if (!Number.isSafeInteger(n) || n < 1) {
			return `progress 的 chapter 要是第几章（1 起的整数），实得「${String(chapter)}」`;
		}
		if (Number.isSafeInteger(chapterTotal) && chapterTotal > 0 && n > chapterTotal) {
			return `progress 报的第 ${n} 章超出了这本书的章数（这本书共 ${chapterTotal} 章）`;
		}
	}
	if (stageGiven && !chapterGiven) {
		// 只报 stage 不带 chapter：以前 stage 被**静默丢**（流水线那一格收不到任何东西），
		// 现在点名——它是同一条「一起来了才有意义」的形状（`CHAPTER_PROGRESS_REQUIREMENT`）。
		return "progress 带了 stage 却没带 chapter：两者要一起报才有意义（chapter=N；stage=…）";
	}
	return null;
}

/**
 * `progress` 那一行的**最薄形状判据**（那一轮 · 债-13）。
 *
 * 病：`label`／`detail` **原样入账、原样上屏**（`src/ui/event-cards.js` 的 `⏳ ${extra}`），
 * 而 2026-10-05 走查 BUG-4① 实撞过一次——屏上写着「你已点继续」，而那一屏**根本没有**
 * 「继续」按钮（git 历史里那一轮的收口记录 有记录）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**（这一条尤其要说清，它是「最薄」的代价）：
 *   ① 它按**词形**判，不按语义判：「这句话是不是真发生过」机器判不了（要读盘／读账本），
 *      所以「说话人换一种写法」就绕过去了——真值这一半仍归 AI 自查与用户。
 *   ② 「界面上没有的动作」那一半今天只覆盖**替用户记动作**（`你已…`／`用户已…`）这一种句式；
 *      界面按钮名**没有一份机器可读的清单**接进这里（今天不新增第二份清单，指涉词只取那几个
 *      走查实撞过、且 §11.5 已逐字禁止的写法）。
 *   ③ 「承诺还没发生的事」那一半同样只有几个**最常见**的承诺词形（下一步／接下来／将要／
 *      即将／我会／计划…），「我打算」「我先去」这类近义写法不在面内。
 *   ⇒ 命中即 400 拒收并点名；**没命中不等于这句话合规**（判据只挡它看得见的那几种形状）。
 *
 * @param {string} text `label` ＋ `detail` 拼起来的那一行（原样上屏的那一份）
 * @returns {string|null} `null`＝没命中已知坏形状；否则一句话＝拒收理由（点名命中的字）
 */
export const PROGRESS_LINE_SHAPE_RULES = Object.freeze([
	{
		id: "user-action",
		re: /(?:你|您|用户)\s*已\s*(?:点|按|选|确认|认可|通过|同意|批准|暂停|继续|操作)/u,
		why: "别替用户记动作（用户动作有自己的通道：拍板／认可／留言／暂停）",
	},
	{
		id: "promise",
		re: /下一步|接下来|将要|即将|我(?:会|将)|计划(?:要|去)/u,
		why: "只说已经发生过的事，不许承诺还没发生的事",
	},
]);

export function progressLineShapeProblem(text) {
	const s = typeof text === "string" ? text : "";
	for (const rule of PROGRESS_LINE_SHAPE_RULES) {
		const hit = rule.re.exec(s);
		if (hit !== null) return `progress 那一行只叙述已经发生的事实：${rule.why}（命中的字：「${hit[0]}」）`;
	}
	return null;
}

/**
 * §12.1「查不到那一档」的**唯一一句**硬约束。
 *
 * 病（2026-11-20 真机，判据 3-B，证据
 * `.scratch/host-contract-gate/evidence/2026-11-20-c2room/readings-3-4-6.md`）：暂停 → ▶ 继续 之后
 * `list_agents` 报错，主笔仍把用户可见的 progress 行写成「查过一遍，**没有**还在跑的小助手要收回」——
 * 把「查不到」折叠成「查过、没有」。规则正文落在 `resources/references/audit-and-testing.md` §12.1；
 * 这里只放**机器可读的那一份**：`test/test-tool-discipline.mjs` 用它判正文落点，并把真机原句作为
 * 反例喂进**同一段**判据。⛔ 别在测试里再手抄一遍这句话。
 */
export const UNKNOWN_SUBAGENT_COUNT_WORDING = "查不到就只能记「不知道」";

/**
 * 「数不出来却写成查过、没有」的词形（判据只许用在这一档：那一刻的数不可知时）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**（照窄处纪律写在旁边）：
 *   ① 它判的是**措辞形状**，判不了「这句话的事实对不对」——机器读不到那一轮 `list_agents` 的回包，
 *      所以调用方必须**先知道这一档是「查不到」**（今天只有措辞面判据这么调；生产发 `progress` 的
 *      路径没有接这一步，本票不改 `src/workflow/**` 的语义）。
 *   ② 只认「没有／0 个 ＋ 小助手类词」这几种断言式否定；「一个都没剩」「清净」「没人」这类近义写法
 *      不在面内（方向是宁可漏报）。
 *   ③ 「查过」那一档只认 `查过/查了/核过/核对过` 四个词形，且要求同一句里出现「没有」与小助手类词。
 */
export const UNKNOWN_SUBAGENT_COUNT_CLAIM_RULES = Object.freeze([
	{
		id: "claims-none",
		re: /(?:没有|没)\s*(?:任何)?\s*(?:还在跑|在跑|在写|驻留)?\s*的?\s*(?:小助手|子代理|子智能体)/u,
		why: "「查不到」不等于「没有」：查不了就说不知道几个，⛔ 不写「没有」",
	},
	{
		id: "claims-checked-none",
		re: /(?:查过|查了|核过|核对过)[^。；\n]{0,30}?(?:没有|没)[^。；\n]{0,16}?(?:小助手|子代理|子智能体)/u,
		why: "别把「查过一遍」与「没有」拼成一句：那一次查询没成功，不算查过是 0",
	},
	{
		id: "counts-zero",
		re: /(?:(?:0|零)\s*个\s*(?:小助手|子代理|子智能体)|(?:小助手|子代理|子智能体)[^。；\n]{0,16}?(?:0|零)\s*个)/u,
		why: "未知的个数不许写成「0 个」",
	},
]);

/**
 * @param {string} text 用户可见的那一行（`progress` 的 label＋detail）
 * @returns {string|null} `null`＝没命中已知坏形状；否则一句话＝判红理由（逐字带那句硬约束与命中的字）
 */
export function unknownSubagentCountWordingProblem(text) {
	const s = typeof text === "string" ? text : "";
	for (const rule of UNKNOWN_SUBAGENT_COUNT_CLAIM_RULES) {
		const hit = rule.re.exec(s);
		if (hit !== null) return `${UNKNOWN_SUBAGENT_COUNT_WORDING}：${rule.why}（命中的字：「${hit[0]}」）`;
	}
	return null;
}

// ── 探查教学重点/难点（teachingFocus）────────────────────────────────────────

/**
 * 单条 teachingFocus 条目 → 可读字符串（2026-09 修复 [object Object] 泄漏）。
 * 契约是 teachingFocus:[string]（见 engine.js 的 stage-brief）；但 schema 曾只写
 * `teachingFocus:[]`、未定元素形状，AI 因此偶发产出对象数组（{title/text/…} 等）。
 * 这里把常见对象形状摊平成一句话：优先取 title/text/label/content/name/item/重点/难点
 * 字段；difficulty 若存在且正文未包含则补 `（难点）`；字符串原样 trim；其余返回 ""（由调用方过滤）。
 */
export function teachingFocusText(item) {
	if (typeof item === "string") return item.trim();
	if (item === null || typeof item !== "object") return "";
	const text = [
		item.title,
		item.text,
		item.label,
		item.content,
		item.name,
		item.item,
		item.重点,
		item.难点,
	]
		.map((v) => (typeof v === "string" ? v.trim() : ""))
		.find((v) => v !== "");
	if (text === undefined) return "";
	const diff =
		typeof item.difficulty === "string" ? item.difficulty.trim() : "";
	return diff !== "" && !text.includes(diff) ? `${text}（${diff}）` : text;
}

/**
 * teachingFocus 归一化为纯字符串数组（契约形状）。
 * 非数组返回 []；空串丢弃。UI 渲染与机器验货（explore 交工）共用此函数，
 * 保证「落盘文件 / 摘要 / 页面」三处看到的都是同一份干净形状。
 */
export function normalizeTeachingFocus(items) {
	if (!Array.isArray(items)) return [];
	const out = [];
	for (const item of items) {
		const text = teachingFocusText(item);
		if (text !== "") out.push(text);
	}
	return out;
}

// ── 知识点难度（knowledgePoints[].difficulty）的取值域 ─────────────────────────
//
// 那一轮 · pipeline-wiring-gaps：难度此前是自由文本——出域值不被拦、不被归一化，界面上色靠
// `confirm-cards.js` 里一张散落前端的上色表 ＋ 一个兜底灰兜着，demo 夹具里的「低」就这样
// 无声降级成灰字。同文件里 teachingFocus 因「契约写了形状」而有归一化回写，知识点没有——
// 差别就在那份契约有形状、这份没有。这里把形状补上：**取值域与归一化只此一份**（登记单点），
// 交工验货（`actions/chapters.js` explore 分支）与前端上色表都从这里取，不许各写一份。
//
// ⚠️ **四档的裁定**：取值域 = 上色表那四格（基础/重点/难点/进阶），而不是精读契约
// 旧例的「基础|进阶|挑战」——上色表四档全有色，旧例的「挑战」没有界面承载；且「重点/难点」
// 正是主笔聚合 teachingFocus 时要的那两档，知识点初判与书级聚合同一副词才接得上。
// 旧例的「挑战」按别名收进「进阶」（旧契约写法不因改契约定成非法——归一化兜住它）。
//
// ⚠️ **id 的约定**（落档）：`knowledgePoints[].id` **非必填**。机器没有任何消费者
// 依赖它（points 比对按那次裁决走 title 口径；归一化点名优先用 id、没有就退 title、再退序号）；
// 精读契约里它保持示例字段而非必需项——要求一个没人用的必填键等于凭空添一道拒收。

/**
 * 知识点难度的取值域（**登记单点**）。顺序即档位序（基础→重点→难点→进阶）；
 * 前端上色表的键必须恰好是这四档（对账判据在 `test-knowledge-difficulty.mjs`）。
 */
export const KNOWLEDGE_POINT_DIFFICULTY = Object.freeze(["基础", "重点", "难点", "进阶"]);

/** 出域值的**固定别名表**（trim 后整词相等才命中）。
 *  ⚠️ **我的枚举面比现实窄在哪里**（窄处纪律）：只认得表上这几个写法；
 *  「较难」「偏易」这类变体不命中别名、也不在取值域 ⇒ 走「认不出→没收」那一格。
 *  机器不猜语义（把「较难」猜成「难点」是在替 AI 下判断）；语义真假归真机层（ADR-0005）。 */
const KNOWLEDGE_POINT_DIFFICULTY_ALIASES = Object.freeze({
	挑战: "进阶",
	低: "基础",
	简单: "基础",
	容易: "基础",
	高: "难点",
	困难: "难点",
});

/** 归一化记录里的**原值**展示：字符串带引号、其余 JSON 化、超 60 字截断。
 *  人读提示，不承载数据。难度归一化与章字段机器改写提示（`workflow/actions/chapters.js`）
 *  消费**同一实现**——各写一份「同一口径」正是总纲点名的自称病，引号/截断那几行只此一份。
 *  `missing` 是 undefined 的叫法，语境不同不替调用方统一：难度说「没写」，章字段说「没交」。 */
export function rawValueText(v, missing = "没写") {
	if (v === undefined) return missing;
	const text = typeof v === "string" ? `「${v}」` : (JSON.stringify(v) ?? String(v));
	return text.length > 60 ? `${text.slice(0, 60)}…` : text;
}

/**
 * 单个难度值 → 取值域内的值（或 "" ＝无难度）。
 *
 * 返回 `{ value, detail }`：`value` 是归一化后的值（取值域之一或 ""）；`detail` 是**人话改动
 * 记录**（null ＝ 没改东西，不记）。裁决顺序：在域原样 → trim（与 teachingFocus 同口径：
 * trim 不是改档，不记）→ 别名收编 → 认不出没收（`value` 落 ""，difficulty 键将被移除——
 * 「无难度」是合法形状，机器不替 AI 猜一个）。undefined/null/空串本来就是「无难度」，不算改动。
 *
 * @param {unknown} raw
 * @returns {{value: string, detail: string|null}}
 */
export function normalizeKnowledgePointDifficulty(raw) {
	if (raw === undefined || raw === null) return { value: "", detail: null };
	if (typeof raw !== "string") {
		return {
			value: "",
			detail: `难度 ${rawValueText(raw)} 不是文本、也不在取值域（${KNOWLEDGE_POINT_DIFFICULTY.join("/")}），机器没收这个难度（按无难度收）`,
		};
	}
	const text = raw.trim();
	if (text === "") return { value: "", detail: null };
	if (KNOWLEDGE_POINT_DIFFICULTY.includes(text)) return { value: text, detail: null };
	const alias = KNOWLEDGE_POINT_DIFFICULTY_ALIASES[text];
	if (alias !== undefined) {
		return {
			value: alias,
			detail: `难度 ${rawValueText(raw)} 不在取值域（${KNOWLEDGE_POINT_DIFFICULTY.join("/")}），机器按「${alias}」收下`,
		};
	}
	return {
		value: "",
		detail: `难度 ${rawValueText(raw)} 认不出（取值域：${KNOWLEDGE_POINT_DIFFICULTY.join("/")}），机器不猜语义、没收这个难度（按无难度收）`,
	};
}

/**
 * 一列知识点 → difficulty 归一化后的新数组 ＋ 改动记录。
 *
 * 只动 `difficulty` 一键：认不出/非文本时**移除**该键（落成合法的「无难度」），其余字段一字
 * 不动（机器只搬难度，不越权改写内容）；不是对象的条目原样通过。改动记录的**点名**优先
 * `id`、退 `title`、再退「第 N 条」（id 非必填——见上方的约定）。
 *
 * @param {unknown[]} rows
 * @returns {{points: unknown[], edits: Array<{point: string, field: "difficulty", detail: string}>}}
 */
export function normalizeKnowledgePointDifficulties(rows) {
	if (!Array.isArray(rows)) return { points: [], edits: [] };
	const points = [];
	const edits = [];
	for (let i = 0; i < rows.length; i += 1) {
		const row = rows[i];
		if (row === null || typeof row !== "object" || Array.isArray(row)) {
			points.push(row);
			continue;
		}
		if (!Object.hasOwn(row, "difficulty")) {
			points.push(row);
			continue;
		}
		const { value, detail } = normalizeKnowledgePointDifficulty(row.difficulty);
		const next = { ...row };
		if (value === "") delete next.difficulty;
		else next.difficulty = value;
		points.push(next);
		if (detail !== null) {
			const label = typeof row.id === "string" && row.id.trim() !== ""
				? row.id.trim()
				: typeof row.title === "string" && row.title.trim() !== ""
					? row.title.trim()
					: `第 ${i + 1} 条`;
			edits.push({ point: label, field: "difficulty", detail: `知识点「${label}」：${detail}` });
		}
	}
	return { points, edits };
}

// ── 知识点覆盖闸门的口径单点（那一轮 · pipeline-wiring-gaps）────────────────────
//
// 病（verification.md 第 8、11 条）：知识地图的 knowledgePoints 与章节骨架的 points 之间
// 没有任何机器约束——「每个知识点都要在骨架里找到归属」全靠 AI 自查或用户人眼，14 项质量门
// 无一项触碰这两个字段。
//
// ⚠️ **口径全部来自当时的裁决（2026-09-29 用户拍板，见当时的记录），不在这里另裁**：
//   · `points` 按 **title 单键**与知识地图比对，`knowledgePoints[].id` 不接进比对环
//     （id 在 src/ 里是只写字段，实测 54 条 id 口径 0 命中）；
//   · 匹配前**先规范化**：去尾部括注、trim、全半角——真书 54 条里唯一的失配就是尾部括注
//     （outline 写「马克思的双重发现」，词条标题「马克思的双重发现（历史问题）」），
//     且那处失配在同一源内部 ⇒ 复合键 `(source, title)` 对它无效，规范化才对症（裁决原文）。
//
// ⚠️ **我的枚举面比现实窄在哪里**（窄处纪律）：规范化只做裁决点名的三件事
// （尾部括注/trim/全半角）。中间空格差异、同义词、错别字、语序颠倒都不在枚举面内——它们
// 规范化后仍不相等，会走「失配」那一格。机器不猜语义，语义真假归真机层（ADR-0005）；
// 失配的后果由闸门另一侧的豁免出口（`other`）承接，不靠放宽口径。

/**
 * 知识点 title 的**比对键**：去尾部括注（可叠层，全角半角括号在 NFKC 后同形）→ trim。
 * 非字符串落空串（调用方把空串当「进不了比对环」处理，不冒充命中也不冒充失配）。
 *
 * @param {unknown} raw
 * @returns {string}
 */
export function normalizeKnowledgePointTitle(raw) {
	if (typeof raw !== "string") return "";
	// NFKC：全角字母数字/括号/空格折成半角；CJK 字符不变。裁决说的「全半角」就落在这里。
	let text = raw.normalize("NFKC").trim();
	// 尾部括注可叠层（「负载率（基础）(补充)」）——循环剥到剥不动为止。
	for (;;) {
		const stripped = text.replace(/\s*\([^()]*\)$/, "").trim();
		if (stripped === text) break;
		text = stripped;
	}
	return text;
}

/**
 * 知识点覆盖比对（**两头都查**，那一轮）：知识地图里每个知识点都要在骨架 `chapters[].points`
 * （title 口径）里找到归属；骨架 points 里出现知识地图没有的条目同样要点名。
 *
 * 只比 title 键：`knowledgePoints[].source` 与骨架 `chapters[].source` 不进比对环
 * （那次裁决——同名知识点跨源同名是合法的，单键口径下无需区分）。
 *
 * @param {unknown[]} knowledgePoints 知识地图的 `knowledgePoints`
 * @param {unknown[]} chapters 章节骨架（`{points: [...]}` 或等价形状）
 * @param {unknown[]|undefined} requiredTitles 给了就只把**这一批**（必教集）算进 `unclaimed`；
 *   不给＝旧行为（全量知识点都要认领）。`claims` 与 `foreign` 两面照旧对**全量**。
 * @returns {{claims: Array<{title: string, chapters: number[]}>, unclaimed: string[], foreign: Array<{chapter: number, title: string}>}}
 *   `claims`：每个知识点（title 原样）被哪几章认领（章号 1 基、升序；界面「必须覆盖 ↔ 已认领」对应关系吃它）；
 *   `unclaimed`：没被任何一章认领的**必教**知识点（title 原样，供拒交文案点名；不给第三参时＝全量）；
 *   `foreign`：骨架里知识地图没有的条目（原样 trim 后的写法 ＋ 章号）——`ADR-0067` 决策 6：
 *   备查点写进 points **不算外来**（它在全量地图里），也不要求被认领。
 */
export function outlinePointsCoverage(knowledgePoints, chapters, requiredTitles) {
	const kps = Array.isArray(knowledgePoints) ? knowledgePoints : [];
	const rows = Array.isArray(chapters) ? chapters : [];
	// 归一化键 → 首个原样 title（点名用原样写法，不拿归一化串糊人）。
	const byKey = new Map();
	for (const kp of kps) {
		const title = typeof kp?.title === "string" ? kp.title : "";
		const key = normalizeKnowledgePointTitle(title);
		if (key !== "" && !byKey.has(key)) byKey.set(key, title);
	}
	// 章节侧的归一化键**一次算好**：foreign 与 claims 两面消费同一份，同一个串不归一化两遍
	// （归一化含 NFKC 与剥括注循环，对每个知识点把全部章节重扫重算是白付的代价；两面共用一份
	// 也免去「同一章在两圈里算出不同键」的可能）。
	const chapterKeys = rows.map((chapter) => {
		const pts = Array.isArray(chapter?.points) ? chapter.points : [];
		const entries = [];
		for (const pt of pts) {
			if (typeof pt !== "string") continue; // 非字符串进不了比对环（outline 归一化早已强转过）
			const key = normalizeKnowledgePointTitle(pt);
			if (key === "") continue;
			entries.push({ key, raw: pt.trim() });
		}
		return entries;
	});
	const claimedKeys = new Set();
	const foreign = [];
	chapterKeys.forEach((entries, i) => {
		for (const { key, raw } of entries) {
			if (byKey.has(key)) claimedKeys.add(key);
			else foreign.push({ chapter: i + 1, title: raw });
		}
	});
	// `ADR-0067` 决策 6：给了第三参（必教集）⇒ `unclaimed` 只算这一批；`claims`／`foreign`
	// 仍对全量（备查点写进 points 是合法的，且它仍要能显示「被哪几章认领」）。
	const requiredKeys = Array.isArray(requiredTitles)
		? new Set(requiredTitles.map((title) => normalizeKnowledgePointTitle(title)).filter((key) => key !== ""))
		: null;
	const claims = [];
	const unclaimed = [];
	for (const [key, title] of byKey) {
		const claimedBy = [];
		chapterKeys.forEach((entries, i) => {
			if (entries.some((entry) => entry.key === key)) claimedBy.push(i + 1);
		});
		claims.push({ title, chapters: claimedBy });
		if (!claimedKeys.has(key) && (requiredKeys === null || requiredKeys.has(key))) unclaimed.push(title);
	}
	return { claims, unclaimed, foreign };
}

// ── 被剔除的知识点：那份**人的裁决产物**（那一轮 · spec §9 · ADR-0039 · commit a6f0c7f4）──
//
// 「在图上划掉一张」＝「这本书不需要这个主题」⇒ 那一条**离开覆盖闸门的判据面**。ADR-0039 决策 2 把
// 这件事钉死：闸门的规则／实现／豁免**一个字不改**，变的是**喂给它的集合**＝「知识点 − 被剔除的」。
// ⇒ 本段是那一份集合的**唯一出处**（纯函数：不读盘、不写盘、不读时钟）：
//   ① 那份人产物的**形状**（{@link exclusionProblems}）；
//   ② 哪些裁决**今天还算数**（{@link liveExclusionsOf}：键没了、或键在而 title 变了 ⇒ 陈旧）；
//   ③ 喂给闸门的那一份（{@link effectiveKnowledgePoints}）。
// 读盘那一半住 `workflow/knowledge-map-exclusions.js`（唯一读侧入口）；界面与交办读**同一对纯函数**
// ——spec §9 的「一处口径、三处读者」（①覆盖闸门 ②两张确认卡 ③`outline` 交办）就是靠这一句成立的。
//
// ⚠️ **为什么 `key` 与 `title` 两样都记**（spec §9 逐字）：合并件是机器重拼的产物（重做探查／老书补图
// 都会重拼），重拼之后卡的 `key` 可能没了、也可能键还在而 `name` 改了。只记 `key` 分不出「这一张换
// 了标题」；只记 `title` 认不出「卡没了」。⇒ 两样都记，**陈旧在读取侧现算、⛔ 不写回文件**：
// 「已失效 N 条」是一条非阻断读数（形状坏了才是硬闸），⛔ 不整份失效——一次重造把人几十次判断清零
// ＝劝人别判。

// ⚠️ 那两个常量住在文件顶部（`SWEEP_EXCLUDED` 在模块初始化时就要引用它，放这里会踩 TDZ）。

/** `reason` 的一档：**本书不覆盖这个主题**（归本 effort 的 `knowledge-graph-build`）。 */
export const EXCLUSION_REASON_NOT_NEEDED = "不需要";

/** `reason` 的另一档：**读者已经会了**（下沿，归 `reader-cognition-boundary`；本 effort 只留这一格）。 */
export const EXCLUSION_REASON_ALREADY_KNOWN = "已经会";

/**
 * `reason` 的闭式取值域——**两种语义共用这一份记录**（ADR-0039 决策 3 逐字）：
 * `不需要`（本书不覆盖这个主题，归本 effort）与 `已经会`（下沿，归邻居那族），差别只在这一格。
 * ⚠️ 邻居那族今天**还没有入口**（问卷那一半归 `reader-cognition-boundary`）⇒ 本 effort 只写
 * `不需要`；这一格留在这儿，是为了两族收口时**按 `reason` 分区**而不是长成两份产物（见当时的 `## Answer`)。
 */
export const EXCLUSION_REASONS = Object.freeze([EXCLUSION_REASON_NOT_NEEDED, EXCLUSION_REASON_ALREADY_KNOWN]);

/** 谁裁的：这份件上**只有人的裁决**（机器只是代笔落盘）⇒ `by` 今天只有一个值。 */
export const EXCLUSION_BY_USER = "user";

/**
 * **写作面**那一档的标记（spec §9 逐字）：被剔除的卡正好是留下卡的前置时，它**留在图上与链上**、
 * 只是带这一句「这本书不造它」。⛔ 不剪、不硬传播、不提前拦。
 *
 * ⚠️ **本票只落「那句话的出处 ＋ 读侧」**（{@link notInBookMarkOf}）：真正的接线归那一轮
 * （写作面两个既有槽），那时它读同一份件、用这一个常量。它与跨章审计那一句
 * （住 `workflow/cross-audit-ledger.js` 的 `UNCLAIMED_DROPPED_TEXT`：没被任何章认领的卡在
 * **人已划掉**时的那一版）是**同一份事实的两个读者面**，⛔ 不是两句话各说一半。
 * ⚠️ 这两句字面量在 `src/` 里**各只许有一处声明**（判据逐份数：写作面这一句只住本文件）。
 */
export const NOT_IN_BOOK_MARK = "本书不造（人已划掉）";

/**
 * 那份人产物的**形状判据**（那一轮的 §A：形状坏了＝**硬闸**）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**（窄处纪律）：它只看得见
 * `{ items: [{ key, title, reason, by, at }] }` 这**一层**——`key` 是否真在合并件的图上、
 * `title` 是否与今天那张卡同名，**不在**这里（那是 {@link liveExclusionsOf} 的活，且是软读数）。
 * 它**不读盘**：坏 JSON 由调用方（读侧）翻成一条 problem 再进来。
 *
 * @param {unknown} document
 * @returns {string[]} 逐条点名的问题（空数组＝形状成立）
 */
export function exclusionProblems(document) {
	if (!isPlainObject(document)) return ["那份人写的裁决件不是一个 JSON 对象"];
	if (!Array.isArray(document.items)) return ["那份人写的裁决件里没有 `items` 数组"];
	const problems = [];
	const seen = new Set();
	document.items.forEach((item, index) => {
		const at = `items[${index}]`;
		if (!isPlainObject(item)) {
			problems.push(`${at} 不是一条记录`);
			return;
		}
		if (!isNonEmptyText(item.key)) problems.push(`${at} 缺 \`key\`（或不是非空文本）`);
		if (!isNonEmptyText(item.title)) problems.push(`${at} 缺 \`title\`（或不是非空文本）`);
		if (!EXCLUSION_REASONS.includes(item.reason)) {
			problems.push(`${at} 的 \`reason\` 是 ${JSON.stringify(item.reason)}，不在「${EXCLUSION_REASONS.join("／")}」里`);
		}
		if (!isNonEmptyText(item.by)) problems.push(`${at} 缺 \`by\`（谁裁的）`);
		if (!Number.isSafeInteger(item.at) || item.at <= 0) problems.push(`${at} 缺 \`at\`（裁决时刻，毫秒时间戳）`);
		if (isNonEmptyText(item.key)) {
			if (seen.has(item.key)) problems.push(`${at} 的 \`key\` ${JSON.stringify(item.key)} 在这一份里出现了两次（同一张卡只该有一条裁决）`);
			seen.add(item.key);
		}
	});
	return problems;
}

/**
 * 那份件里的条目（形状坏了返回空数组——**坏形状要报就走 {@link exclusionProblems}**，
 * 这里不冒充「一条都没有」）。
 *
 * @param {unknown} document
 * @returns {object[]}
 */
export function exclusionItemsOf(document) {
	if (exclusionProblems(document).length > 0) return [];
	return document.items.map((item) => ({
		key: item.key,
		title: item.title,
		reason: item.reason,
		by: item.by,
		at: item.at,
	}));
}

/**
 * 从一份**文本**里解析那份人产物（界面侧用：那份件的原文随 `/textbook/events` 下发）。
 *
 * ⚠️ 「读不出」与「不在场」是两件事，这里分得开：空／非字符串 ⇒ `items: []` 且**没有问题**
 * （＝这本书上还没有裁决）；不是 JSON ⇒ 一条 problem（形状坏了＝硬闸，那一轮的 §A）。
 *
 * @param {unknown} text
 * @returns {{items: object[], problems: string[]}}
 */
export function parseExclusionsDocument(text) {
	if (typeof text !== "string" || text.trim() === "") return { items: [], problems: [] };
	let document = null;
	try {
		document = JSON.parse(text);
	} catch {
		return { items: [], problems: [`\`${KNOWLEDGE_MAP_EXCLUSIONS_REL}\` 不是 JSON`] };
	}
	return { items: exclusionItemsOf(document), problems: exclusionProblems(document) };
}

/**
 * 从一份解析好的件里取**被剔除的卡键**（**读侧前向兼容**：坏形状／键认不出 ⇒ 空集）。
 *
 * ⚠️ 这一支是给「只想知道哪些卡被人划掉了」的读者用的（跨章审计那一句人话）：它**不问陈旧**
 * ——陈旧那一档（键没了／title 变了）由 {@link liveExclusionsOf} 判，两个问题不许混成一个。
 *
 * @param {unknown} document
 * @returns {Set<string>}
 */
export function exclusionKeysOf(document) {
	const keys = new Set();
	for (const item of Array.isArray(document?.items) ? document.items : []) {
		if (isNonEmptyText(item?.key)) keys.add(item.key);
	}
	return keys;
}

/**
 * 把那份裁决按**今天这份合并件**分成两档：还算数的（`live`）与陈旧的（`stale`）。
 *
 * 还算数 ＝ 图上**真有这个键**的那张卡，且它的 `name` 与记下的 `title` 归一化后**相等**。
 * 键没了、或键在而 title 变了 ⇒ 陈旧（spec §9 逐字）⇒ **该条不生效**，但它**不整份失效**：
 * 其余条目照旧算数，`stale` 只是一条非阻断读数。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：它只看得见 `cards[].key` 与 `cards[].name` 两样——
 * 卡上别的字段（`anchor`／`locations`／`difficulty`）动了**不算陈旧**（那是同一张卡的修订，
 * 不是「换了一条知识点」）；`name` 缺／非文本的卡与它配不上，按陈旧处理（宁可报失效，不硬认）。
 *
 * @param {object[]} items 那份件里的条目
 * @param {object[]} cards 合并件的 `cards[]`
 * @returns {{live: object[], stale: object[]}} 两档都保持原顺序
 */
export function liveExclusionsOf(items, cards) {
	const rows = Array.isArray(items) ? items.filter(isPlainObject) : [];
	const byKey = new Map();
	for (const card of Array.isArray(cards) ? cards : []) {
		if (!isPlainObject(card) || !isNonEmptyText(card.key)) continue;
		if (!byKey.has(card.key)) byKey.set(card.key, card);
	}
	const live = [];
	const stale = [];
	for (const item of rows) {
		const card = byKey.get(item.key);
		const cardKey = card === undefined ? "" : normalizeKnowledgePointTitle(card.name);
		const titleKey = normalizeKnowledgePointTitle(item.title);
		if (card !== undefined && cardKey !== "" && cardKey === titleKey) live.push(item);
		else stale.push(item);
	}
	return { live, stale };
}

/**
 * **喂给覆盖闸门与 `outline` 交办的那一份集合**（ADR-0039 决策 1：判据面＝`knowledgePoints` 减掉
 * 那份人的裁决）。闸门自己一个字不改——`outlinePointsCoverage(这份, chapters)` 照旧只比 title 单键。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：剔除按 **title 归一化后的相等**走（与闸门同一把尺子），
 * ⇒ 同一个 title 的多条知识点会**一起**被剔掉——title 是闸门唯一的比对键，这里也只能按 title 剔
 * （想逐条剔就得先给闸门加第二个键，那正是 ADR-0039 说「先回来重画 Destination」的事）。
 * 归一化后为空串的 title 不进剔除环（它本来就进不了闸门的比对环）。
 *
 * @param {unknown[]} knowledgePoints 合并件的 `knowledgePoints`
 * @param {object[]} live {@link liveExclusionsOf} 里还算数的那一档
 * @returns {object[]} 留下的知识点（原样条目，顺序不变）
 */
export function effectiveKnowledgePoints(knowledgePoints, live) {
	const dropped = new Set();
	for (const item of Array.isArray(live) ? live : []) {
		const key = normalizeKnowledgePointTitle(item?.title);
		if (key !== "") dropped.add(key);
	}
	const rows = Array.isArray(knowledgePoints) ? knowledgePoints : [];
	if (dropped.size === 0) return rows.slice();
	return rows.filter((kp) => {
		const key = normalizeKnowledgePointTitle(typeof kp?.title === "string" ? kp.title : "");
		return key === "" || !dropped.has(key);
	});
}

/**
 * **逐点豁免**：这笔豁免到底**点名放弃**了哪几条点（维护者 2026-10-27
 * 「按推荐」：上限 20 保留，越界不许静默丢；豁免必须结构化到点）。
 *
 * 纯函数（不读盘、不读时钟）：喂进来一份「豁免记录的形状」，回一份**点名清单**——
 * 于是三个读者（服务端闸门、`outline` 交办、界面卡片）读的是同一份判据，⛔ 不各写一份 `filter`。
 *
 * ⚠️ **形状只认两种条目**：非空字符串（title）与 `{id?, title, chapter?}`（`title` 非空才算）。
 * ⚠️ **我的枚举面比现实窄在哪里**：比对键是 **title 归一化**（与 {@link outlinePointsCoverage}
 * 同一把尺子：去尾部括注/trim/全半角）——同一个 title 的多条点会**一起**被放行，`id` 只进记录
 * 不进比对环（想按 id 判就得先给覆盖闸门加第二个键，那是 ADR-0039 说的「先回来重画 Destination」）。
 * 它也不判「这个点该不该放弃」：那是人的意思，机器只读他点过的名。
 *
 * @param {unknown} waiver 一条豁免记录（`meta.waivers[]` 的元素）
 * @returns {{id?: string, title: string, chapter?: number}[]} 点名清单（原顺序、原样 title）
 */
export function waivedPointsOf(waiver) {
	if (!isPlainObject(waiver)) return [];
	const rows = Array.isArray(waiver.waivedPoints) ? waiver.waivedPoints : [];
	const out = [];
	for (const raw of rows) {
		const title = typeof raw === "string"
			? raw
			: (isPlainObject(raw) && typeof raw.title === "string" ? raw.title : "");
		const trimmed = title.trim();
		if (trimmed === "") continue;
		const point = { title: trimmed };
		if (isPlainObject(raw) && typeof raw.id === "string" && raw.id.trim() !== "") point.id = raw.id.trim();
		if (isPlainObject(raw) && Number.isSafeInteger(raw.chapter) && raw.chapter >= 1) point.chapter = raw.chapter;
		out.push(point);
	}
	return out;
}

/**
 * 这一条检查上、这一本书**适用**的豁免记录。
 *
 * 作用域口径与 `engine.js` 的 `waived()` 同源（那条是布尔闸，这条要读出**记录本身**）：
 * `item` 必须是 `other`、`userNote` 非空、`scope{book, check}` 逐字相等。
 *
 * ⚠️ **章不在这里判**：`scope.chapter` 的语义是「这条记录在哪一章的上限那一步减负」，
 * 而 `waivedPoints[]` 的每个条目自己也可能带章号——两者合成一个「这个点归哪一章」的答案，
 * 那件事只住 {@link waivedPointsFor} 一处。⛔ 别在这里再判一次章：两层章过滤里总有一层是死代码，
 * 而死的那层会让「删掉它也不红」看起来像判据——变异测试实测过这个形状。
 *
 * ⚠️ 它是「逐点豁免」在**读取面**的唯一匹配处：`waivedPointsFor` 从它出发，
 * ⛔ 不各写一份 `item/scope` 过滤（两份必然漂，而漂了没人看得见）。
 *
 * @param {object[]} waivers `meta.waivers[]`
 * @param {{book: string, check: string}} scope
 * @returns {object[]} 命中的记录（原顺序）
 */
export function waiversForCheck(waivers, scope) {
	const wantBook = typeof scope?.book === "string" ? scope.book : "";
	const wantCheck = typeof scope?.check === "string" ? scope.check : "";
	if (wantBook === "" || wantCheck === "") return [];
	return (Array.isArray(waivers) ? waivers : []).filter((waiver) => {
		if (!isPlainObject(waiver) || waiver.item !== "other") return false;
		if (typeof waiver.userNote !== "string" || waiver.userNote.trim() === "") return false;
		const s = waiver.scope;
		if (!isPlainObject(s)) return false;
		return s.book === wantBook && s.check === wantCheck;
	});
}

/**
 * 这一条检查上**算在这一章头上**的点名清单（服务端与界面共用）。
 *
 * 章归属的**唯一判法**（⛔ 别在调用点各写一遍——两处漂了，屏上印的数就与机器少收的数对不上）：
 *   · 点条目自己带 `chapter` ⇒ 用它（迁移真书时就是这么逐条记的）；
 *   · 否则落到**记录自己**的章号（`scope.chapter`，按章记录）；
 *   · 两处都没有章号（书级记录 ＋ 条目没写章号）⇒ 这一条**不归任何章**：只有**问哪几章带着它**时
 *     才算（`{ chapter, points }` 给了候选点，那就按 title 是否在场判定；见 {@link splitWaivedPoints}）。
 *     为什么这样：书级记录从来不知道「这个点属于哪一章」，替它猜一个章号就等于让屏与机器各说一套。
 *
 * @param {object[]} waivers `meta.waivers[]`
 * @param {{book: string, check: string, chapter?: number}} scope 见 {@link waiversForCheck}
 * @returns {{id?: string, title: string, chapter: number|null}[]}
 *   `chapter` 是**解析后**的归属（可能是 `null` ＝ 不知道，⛔ 不是「全书」）
 */
export function waivedPointsFor(waivers, scope) {
	const wantChapter = Number.isSafeInteger(scope?.chapter) ? scope.chapter : undefined;
	const out = [];
	for (const waiver of waiversForCheck(waivers, scope)) {
		const scopeChapter = Number.isSafeInteger(waiver?.scope?.chapter) ? waiver.scope.chapter : null;
		for (const point of waivedPointsOf(waiver)) {
			const chapter = Number.isSafeInteger(point.chapter) ? point.chapter : scopeChapter;
			// 问的是某一章 ⇒ 别的章的点**不算**（同一条书级记录在另一章点数上不许减负）。
			if (wantChapter !== undefined && chapter !== null && chapter !== wantChapter) continue;
			out.push({ ...point, chapter });
		}
	}
	return out;
}

/**
 * 把一组点按「**被点名放弃**的」与「没点名的」分开。
 *
 * 三处覆盖判据（`outline` 交工的未认领点、单章缺覆盖、单章写进已划掉的点）与单章上限那一步
 * 都走这一个函数——⛔ 不许在调用点各自 `filter` 一遍（那会长出第二份「怎么算被点名」）。
 *
 * @param {object[]} waivers `meta.waivers[]`
 * @param {{book: string, check: string, chapter?: number}} scope 见 {@link waiversForCheck}
 * @param {unknown[]} titles 待分类的点（原样写法）
 * @returns {{waived: string[], kept: string[]}} 两个数组都保留**原样写法、原顺序**
 */
export function splitWaivedPoints(waivers, scope, titles) {
	const keys = new Set();
	for (const point of waivedPointsFor(waivers, scope)) {
		const key = normalizeKnowledgePointTitle(point.title);
		if (key !== "") keys.add(key);
	}
	const waived = [];
	const kept = [];
	for (const raw of Array.isArray(titles) ? titles : []) {
		const title = String(raw ?? "").trim();
		if (title === "") continue;
		const key = normalizeKnowledgePointTitle(title);
		if (key !== "" && keys.has(key)) waived.push(title);
		else kept.push(title);
	}
	return { waived, kept };
}

/**
 * **本章该写哪些点**：章 `points` 与 `effective` 的交集（spec `exclusion-flow` 决策 1；F1 的「减」那一半）。
 *
 * 划卡**从不改 `meta.outline`**（史实不改），所以「本章覆盖判据该读哪一份」必须在**判据面**上现算：
 * 喂进来的是本章 `points` 与 {@link effectiveKnowledgePoints} 给出的 `effective`，留下归一化后仍在
 * `effective` 里的那些条目（原顺序、原样写法）。
 *
 * ⚠️ **这是「本章 points ∩ effective」在 `src/` 里的唯一实现**（spec 决策 1 的判据）：四处消费者
 * 不许各自 `points.filter(...)` 一遍——四份里任何一份漂了都不会红，正是本 effort 要治的病。
 * ⚠️ **我的枚举面比现实窄在哪里**：与 {@link effectiveKnowledgePoints} 同一把尺子，只看得见 **title**；
 * 同一个 title 的多条 points 会**一起**留下／一起走。归一化后为空串的条目**原样留下**（它本来就进不了
 * 闸门的比对环，不能在这里被冒充成「被划掉」）。它不判「讲透了没有」——留下的仍要过
 * `missingChapterPoints` 那道形状级判据，一个字不放宽。
 * ⚠️ **调用方的前置条件**：只有那份件里有 `live` 裁决时才调它。原因是老书／无知识地图的书
 * `effective` 可能是空数组——无条件求交会把覆盖闸整个关掉；调用点的那条守卫（`live.length === 0`
 * 时一个字节都不改）是「老书行为逐字相同」的保证。代价如实记：有 live 裁决时，points 里**地图外**
 * 的条目也会被这条交集吞掉（它本来就该在 `outline` 那一跳被点名，不属于本判据的射程）。
 *
 * @param {unknown[]} chapterPoints 本章 `outline.chapters[n-1].points`
 * @param {unknown[]} effective {@link effectiveKnowledgePoints} 给出的那一份
 * @returns {unknown[]} 留下条目的原样写法（顺序不变）
 */
export function effectiveChapterPoints(chapterPoints, effective) {
	const kept = new Set();
	for (const kp of Array.isArray(effective) ? effective : []) {
		const key = normalizeKnowledgePointTitle(typeof kp?.title === "string" ? kp.title : "");
		if (key !== "") kept.add(key);
	}
	const points = Array.isArray(chapterPoints) ? chapterPoints : [];
	return points.filter((entry) => {
		const raw = typeof entry === "string" ? entry : "";
		const key = normalizeKnowledgePointTitle(raw);
		return key === "" || kept.has(key);
	});
}

/**
 * **一段正文里出现了哪些「人已划掉」的 title**（F1 的「加」那一半与 F3 的成品判据共用这一把尺子）。
 *
 * 判据与 `missingChapterPoints`（`actions/chapters.js`）**同一把尺子**：正文原样含这一条，或
 * 正文与该条走**同一份规范化**（{@link normalizeKnowledgePointTitle}）之后含它。问的是**反问题**
 * ——「不该有的有没有」。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：只判 **title 在场**，而且扫的是**喂进来的整段文本**（章正文
 * 含 loader 区块与练习/答案；成品只喂**切出来的每一章那一段**——书名/前言/loader 段不在扫面）；
 * 单字 title 还会命中更长词里的子串（「甲」命中
 * 「甲骨文」「甲方案」）。正文里出现一个被划掉的 title 也完全可能是**正常行文引用**——机器分不出
 * 「引用 vs 讲解」，所以它只会报「这一串在不在」，⛔ 不证「这一段真的在讲它」。这就是两条消费者
 * **都必须可豁免**的原因（F1 走「其他 · 知识点覆盖齐全」按章点名；F3 走它自己那条检查名）。
 *
 * @param {unknown[]} titles 那份件里「今天还算数」的裁决（`live`）的 title
 * @param {unknown} text 要扫的正文（读不到就传空串）
 * @returns {string[]} 命中的 title（trim 后的原样写法，去重、保持传入顺序）
 */
export function excludedTitlesInText(titles, text) {
	const body = typeof text === "string" ? text : "";
	const bodyNorm = normalizeKnowledgePointTitle(body);
	const hits = [];
	const seen = new Set();
	for (const entry of Array.isArray(titles) ? titles : []) {
		const raw = typeof entry === "string" ? entry.trim() : "";
		if (raw === "" || seen.has(raw)) continue;
		if (!body.includes(raw)) {
			const key = normalizeKnowledgePointTitle(raw);
			if (key === "" || !bodyNorm.includes(key)) continue;
		}
		seen.add(raw);
		hits.push(raw);
	}
	return hits;
}

/**
 * 记一条裁决（**纯函数**：新数组，同 `key` 覆盖旧的——同一张卡只留最新那一条）。
 *
 * @param {object[]} items
 * @param {{key: string, title: string, reason: string, by: string, at: number}} entry
 * @returns {object[]}
 */
export function addExclusion(items, entry) {
	const rows = (Array.isArray(items) ? items : []).filter((item) => isPlainObject(item) && item.key !== entry?.key);
	return [...rows, { key: entry.key, title: entry.title, reason: entry.reason, by: entry.by, at: entry.at }];
}

/**
 * 放回来（「↩ 放回来（要讲）」）：把这一条从那份件里去掉（**纯函数**）。
 *
 * ⚠️ 全部放回来之后那份件**仍然在盘上、只是 `items: []`**（有意，见当时的 `## Answer`）：
 * 「删文件」是一次不可逆的删除，而「这一本书上人判过、现在没有一条不讲」本身就是一条事实。
 *
 * @param {object[]} items
 * @param {string} key
 * @returns {object[]}
 */
export function removeExclusion(items, key) {
	return (Array.isArray(items) ? items : []).filter((item) => isPlainObject(item) && item.key !== key);
}

/** 落盘形态（**唯一渲染器**：与人读的那份逐字一致）。 */
export function renderExclusions(items) {
	return `${JSON.stringify({ items: Array.isArray(items) ? items : [] }, null, 2)}\n`;
}

/**
 * **写作面**那一档的标记（当时的出口）：这张卡被人划掉了就返回 {@link NOT_IN_BOOK_MARK}，否则空串。
 *
 * ⚠️ 问的是「键在不在那份件里」（前向兼容口径），⛔ **不问陈旧**：陈旧那一档是读取侧的软读数
 * （重造探查之后），而写作面要的是「人划过它没有」这个史实。两张面各自如实报，谁都不替对方改口径。
 *
 * @param {string} key
 * @param {Iterable<string>|null} [excludedKeys]
 * @returns {string}
 */
export function notInBookMarkOf(key, excludedKeys = null) {
	if (excludedKeys === null || excludedKeys === undefined) return "";
	for (const one of excludedKeys) if (one === key) return NOT_IN_BOOK_MARK;
	return "";
}

// ── 上传上限（**两条是两件事**）────────────────────────────────────────────────
//
// 仓门 500MB 与 MinerU 200MB 是**两个不同的事实**，各有各的出处与后果，
// 合成一句就是在骗人——所以它们各有各的常量、各有各的人话，判据一次只说一句。
//
//   · `MAX_UPLOAD_BYTES`（500MB）：**本仓自己**的闸门。前端预检与后端 `readRawBody`
//     （`src/workflow.js` 的 413）共用同一常量，两侧不许各写一份（202-09 上传幂等/413 修复收拢）。
//   · `MINERU_MAX_BYTES`（200MB）：**第三方**的限制，官方限制项表 ＋ 错误码 `-60005`。
//     那一轮把它从 `src/mineru-lib.js` 搬到这里，原因与那一轮搬 `MINERU_KNOWN_EXTENSIONS` 同源：
//     **上传前那道预检长在浏览器里**（`src/ui/event-cards.js` 的 UploadArea），而 `mineru-lib.js`
//     只被 Node 侧 import、住那边前端就永远拿不到，只能自己抄一个 200 —— 那正是本票要治的病。

/**
 * 单份材料上传上限（用户拍板 500MB）。前端预检、后端 readRawBody 强制共用同一常量，
 * 两侧不许各写一份（2026-09 上传幂等/413 修复收拢）。
 */
export const MAX_UPLOAD_BYTES = 500 * 1024 * 1024;

/**
 * MinerU 云端单份文件大小上限（官方限制项表 ＋ `-60005`：>200MB 拒收）。
 *
 * ⚠️ 它与上面那道**不是一回事**：过了这道（≤500MB）照样可能在 MinerU 那一侧撞墙。
 * `src/mineru-lib.js` 原样再导出它（拆段那条链路的默认值取的就是这一份，全仓只有这一处字面量）。
 */
export const MINERU_MAX_BYTES = 200 * 1024 * 1024

/** 超限人话提示（前端预检与后端 413 同一文案，避免两处措辞漂移）。：原件不叫「PDF」。 */
export function uploadTooLargeMessage() {
	return `这份材料超过 500MB 上传上限，请拆成多份（每份 <500MB）后分别上传`;
}

/** MinerU 200MB 那道 · 非 PDF：自动切开对它不生效 ⇒ **一律**请用户自己拆，不许暗示会自动拆。 */
export function mineruTooLargeManualSplitMessage() {
	return `这份材料超过 MinerU 单份 200MB 的上限。请把它拆成几份（每份 <200MB）后分别上传，或先压缩再传。`;
}

/** MinerU 200MB 那道 · PDF 但**本机切不开**（没探到 Python + PyMuPDF）：如实说切不了，不许承诺。 */
export function mineruTooLargeNoAutoSplitMessage() {
	return `这份 PDF 超过 MinerU 单份 200MB 的上限，但本机没装切分用的 Python 与 PyMuPDF，切不开：请把它拆成几份（每份 <200MB）后分别上传，或先压缩再传。`;
}

/** MinerU 200MB 那道 · PDF 且**本机切得开**：只有这一档才许说「会先切开」。 */
export function mineruTooLargeAutoSplitMessage() {
	return `这份 PDF 超过 MinerU 单份 200MB 的上限：会先在本地把它切开成几段（每段 <200MB）再分别解析，不用你手动拆。`;
}

/** 预检判定的两个出口（界面上分别说，别合成一句；值本身即「撞的是哪一道」）。 */
export const UPLOAD_SIZE_LIMIT = Object.freeze({
	/** 500MB 那道：本仓仓门。 */
	DEPOT: "depot-500mb",
	/** 200MB 那道：MinerU 云端。 */
	MINERU: "mineru-200mb",
});

/**
 * 上传前按格式判体积（当时的第二道判据）——**纯函数**，前端预检直接调它。
 *
 * 一次判定只给**一句**文案，因为那是**一道**上限；两道的差别由 `limit` 字段带出去，
 * 调用方要两句时（把「为什么」也说清）自己拼，判据层不替它合并。
 *
 * ⚠️ **`blocked: false` 不等于「没话说」**：PDF 超 200MB 时 `message` 仍可能非空——
 * 那是一句**说明**（会自动切 / 本机切不开），不是拦路的话。把 `blocked` 与 `message` 分成两格，
 * 就是为了让「拦」与「说」这两件事不被一个布尔糊在一起。
 *
 * @param {object} input
 * @param {string} input.name 材料文件名（**只认后缀**，与上游类型判定同构）
 * @param {number} input.size 字节数
 * @param {boolean} [input.autoSplit] 本机**真探到**了切分能力（Python + PyMuPDF）才许传 true
 * @returns {{blocked: boolean, limit: string|null, message: string}}
 */
export function judgeMaterialUploadSize({ name, size, autoSplit = false } = {}) {
	if (!Number.isFinite(size) || size < 0) {
		// 读不出体积就不下判断（少说一句只是啰嗦，编一个数字就是在骗人）。
		return { blocked: false, limit: null, message: "" };
	}
	// 500MB 那道在前：它比 200MB 更早撞上，且撞上时那句「拆成多份」对两种格式都成立。
	if (size > MAX_UPLOAD_BYTES) {
		return { blocked: true, limit: UPLOAD_SIZE_LIMIT.DEPOT, message: uploadTooLargeMessage() };
	}
	// 直读格式与本地转换格式：**不上云** ⇒ MinerU 那道 200MB 对它们不适用。
	// 仓门已经在上面判过；这里只答「没有第二道上限要撞」，⛔ 不许拿 200MB 去拦一份 md／txt／epub
	// （「请先压缩」对本地处理的材料是句没有意义的建议）。
	if (isDirectTextMaterial(name) || isLocalConvertMaterial(name)) return { blocked: false, limit: null, message: "" };
	if (size <= MINERU_MAX_BYTES) return { blocked: false, limit: null, message: "" };
	// 200MB 那道：**按格式**分档（`MATERIAL_FORMATS` 的 `family` 派生，不自己判后缀）。
	// 非 PDF（`page_ranges` 官方只对 PDF 生效、本机物理切也只对 PDF 跑得起来）⇒ 拦下并请用户自己拆。
	if (!isAutoSplittableMaterial(name)) {
		return {
			blocked: true,
			limit: UPLOAD_SIZE_LIMIT.MINERU,
			message: mineruTooLargeManualSplitMessage(),
		};
	}
	// PDF 超 200MB：**不拦**（本地切得开就切得开），但只在**真探到**切分能力时才许说「会先切开」。
	return {
		blocked: false,
		limit: UPLOAD_SIZE_LIMIT.MINERU,
		message: autoSplit === true ? mineruTooLargeAutoSplitMessage() : mineruTooLargeNoAutoSplitMessage(),
	};
}

/**
 * 界面选文件那一刻，要不要为了**直读字节检查**（非 UTF-8／含 NUL）去读这份文件。
 *
 * 病：直读格式名字档就收（`judgeMaterialFileIntake` 的 `needsBytes:false`），若界面完全
 * 不读字节，非文本的 `.txt`／`.md` 会先进待传清单、上传才被 400 拒——用户选完文件以为没事。
 * 但 ADR-0062 决策 4 又写明「界面选择时不读整份」（几百 MB 的文本读进浏览器内存只为判编码
 * 不划算）。⇒ 只对**小文件**做这件事，大文件仍留给服务端字节档拒。
 *
 * ⚠️ 这是**读取代价策略**，不是第二道上传上限：所有体积上限只住 `judgeMaterialUploadSize`
 * （界面层不许再自己比一次 size，见 `test-upload-size-precheck.mjs`），所以这条谓词与它的
 * 阈值住领域规则这一侧、对外只出「读不读」一个答案。
 */
const DIRECT_TEXT_SELECTION_BYTE_CHECK_MAX = 1 << 20;

export function shouldReadDirectTextBytesAtSelection({ name, size } = {}) {
	if (!isDirectTextMaterial(name)) return false;
	// 真实 File 总有 size；没有 size 的夹具／环境仍放开读（读不到就 null，判据不判坏）。
	return !Number.isFinite(size) || (size >= 0 && size <= DIRECT_TEXT_SELECTION_BYTE_CHECK_MAX);
}

// ── 界面词（两侧共用部分）──────────────────────────────────────────────────
//
// 2026-09-20 拍板（grill Q24）：界面上的字只此一份，但**服务端也要产出人话文本**——
// 《过程记录.md》、交办唤醒消息（「【工作台派任务 · X】」）、提案正文的一级标题都是给人读的。
// 所以「两侧都必须知道」的那部分界面词落在这里；其余仍留 src/ui/view-rules.js（PHASE_UI /
// CHECK_UI / EVENT_UI——它们今天没有任何后端消费者），由它把这里的共用件再导出给组件取词。
// ⚠️ `STAGE_HUMAN` 曾经在「留 view-rules」那一组里，2026-11-15 搬了过来：`src/workflow/mechanism-facts.js`
// 那份**后端**机器事实投影要读它，
// 而它留在界面层就把整个 `src/ui/**` 与 `react` 一起拖进后端模块的 import 闭包——「只有界面要读它」
// 这个前提当时就已经不成立。搬的只是**定义**，界面取词路径不变（view-rules 再导出）。
// 分工与本文件头部原则一致：**词表共享，句子行文各端自己写**（logEntryText / announceText /
// cardText 各自的措辞与冗长仍是单侧展示）。
//
// ⚠️ 服务端**机器身份词**一律不动：账本 label、STAGE_LABELS、PHASE_LABELS、事件 type、
// 文件名、产物路径、正则锚点。界面词只在「说给人听 / 写给人读」的出口处替换。
// 依据：GLOSSARY.md「界面用词表」。

/** 三次设计关卡的**主题**（界面词；与 engine.js 的机器 label `GATE_LABELS` 同值但不同用途）。 */
export const GATE_TOPIC = Object.freeze({
	1: "学习目标与难点",
	2: "教学方法与板块",
	3: "全书架构与章节",
});

/**
 * 设计关卡 → 界面词「第 N 次拍板 · <主题>」（GLOSSARY.md：界面**不叫**「第 N 关」）。
 * 分段界面词、状态条、事件卡、账本播报、《过程记录.md》、提案正文标题共用这一份。
 */
export function gateHuman(n) {
	const topic = GATE_TOPIC[String(n)];
	return topic === undefined ? `第 ${n} 次拍板` : `第 ${n} 次拍板 · ${topic}`;
}

/**
 * 六阶段（按阶段号）→ 界面词。
 * 阶段片那 6 个窄格、「一起做到：X」、以及六阶段 canonical 全称的翻译共用这一份。
 * ⚠️ 两侧共用件，住这一层（GLOSSARY.md「界面上的字只此一份」）：展示派生模块**再导出**供 UI 取词。
 */
export const PHASE_UI_SOURCE = Object.freeze({
	1: "材料准备",
	2: "读材料挑重点",
	3: "拍板定方案",
	4: "最佳范例章",
	5: "写完整本",
	6: "最后检查",
});

/**
 * 机器阶段（stage 简称）→ 界面词。**零依赖、纯字面表**，与 `PHASE_UI_SOURCE`／`gateHuman`／
 * `stageLabelHuman` 同一个 concern、同一区。
 *
 * ⚠️ 2026-11-15 从 `src/ui/view-rules.js` **搬过来**：
 * `src/workflow/mechanism-facts.js`（后端机器事实投影）要读这张表，它住界面层就会把整个
 * `src/ui/**`（实测 17 个文件）＋ `react` 这个裸依赖拖进后端模块的 import 闭包。
 * **七个键与七个取值一个字都不许改**（那一轮那两格逐格比键集与人话性），
 * 这里只搬住处。展示派生（`stageHuman`，带兜底措辞与那段长注释）仍在 `src/ui/view-rules.js`。
 * 依据：GLOSSARY.md「界面用词表」（两侧共用部分住领域规则模块的「界面词」区、展示派生模块再导出）。
 */
export const STAGE_HUMAN = Object.freeze({
	explore: "读材料挑重点",
	// 站 3：这 3–5 条是**应用目标**（见 `GLOSSARY.md` 该词条）。
	// ⚠️ 措辞取**名词性**的一句，⛔ 不抄 `STAGE_LABELS.goal` 那个动作句（「学完能做到什么」）——
	// 状态卡那一行是「⏳ 我正在做：X」，旁边的对照是「最佳范例章」「写完整本」这类**东西的名字**。
	// 改前这一格**不存在** ⇒ `stageHuman('goal')` 原样返回机器词，屏上印出 `⏳ goal`。
	goal: "学完要做到的那几条",
	gate: "拍板定方案",
	outline: "章节安排",
	gold: "最佳范例章",
	chapters: "写完整本",
	merge: "合并成书",
	final: "最后检查",
});

/**
 * 分段键（`seg.key`）→ 界面词。
 * ⚠️ `seg.key`（`gate-1` / `explore` / `chapter-03`…）与 `seg.label`（服务端 label）都是**机器身份词**，
 * 账本里就这么存的、一个字不改；这里只负责在**出口处**译成人话——步清单/阶段页（UI）与
 * 《过程记录.md》的「定点修改」条目（服务端）共用这一份（2026-09-20 复审 a-4：
 * 原先引擎把 seg.key 直接印进人读流水账，UI 侧另有一份 `segmentHuman`）。
 * 译不出来原样显示：宁可露出机器词，也不猜错。
 */
export function segmentHuman(seg) {
	const key = typeof seg === "string" ? seg : (seg?.key ?? "");
	if (key === "explore") return PHASE_UI_SOURCE[2];
	if (key.startsWith("gate-")) return gateHuman(key.slice("gate-".length));
	if (key === "outline") return "章节安排";
	if (key === "gold") return PHASE_UI_SOURCE[4];
	if (key === "chapters-review") return "全章过目";
	if (key === "merge") return "合并成书";
	if (key === "final") return PHASE_UI_SOURCE[6];
	// 第 N 章 <标题>：标题来自已拍板的大纲，原样保留。
	if (key.startsWith("chapter-")) return (typeof seg === "object" && seg?.label) || key;
	if (typeof seg === "object" && seg?.label) return seg.label;
	return key;
}

/**
 * 交办阶段标签 → 界面词（`agent-start` / `agent-end` / `stage-start` 事件带的 `data.label`）。
 * ⚠️ 服务端 `STAGE_LABELS` / `stageLabel()` 是**机器身份词**（账本里就这么存的，不动它），
 * 由这一层翻译。未登记的原样显示——宁可露出机器词，也不猜错。
 */
const STAGE_LABEL_UI = Object.freeze({
	// 六阶段的 canonical 全称（domain-rules PHASES）也走这一张表：账本事件带的 data.label 就是
	// 它，出口（《过程记录.md》/对话播报）必须译成界面词，否则「同一件事说两种话」的病会复发。
	// ⚠️ 值不再手抄——直接取 PHASE_UI_SOURCE，两处逐字相同过的副本已合并（2026-09-20 复审 M5）。
	"材料准备": PHASE_UI_SOURCE[1],
	"源探查": PHASE_UI_SOURCE[2],
	"教学设计": PHASE_UI_SOURCE[3],
	"范例章": PHASE_UI_SOURCE[4],
	"全章写作": PHASE_UI_SOURCE[5],
	"终检与交付": PHASE_UI_SOURCE[6],
	// 交办阶段标签（engine STAGE_LABELS / stageLabel）的简写形态。
	"章节骨架": "章节安排",
	"整理章节骨架": "章节安排",
	"铺章": "写完整本",
	"合并成书": "合并成书",
	"最后检查": "最后检查",
	"最后检查（质量门）": "最后检查",
});

export function stageLabelHuman(label) {
	const raw = String(label ?? "");
	if (raw === "") return "";
	const direct = STAGE_LABEL_UI[raw];
	if (direct !== undefined) return direct;
	// 服务端有两种拼法，都是**机器身份词**、都不许出现在人眼前：
	//   stageLabel('gate', n) →「设计提案·第 N 关」（stage-start 事件）；runGate →「设计提案·关卡N」
	//   （agent-start 事件，修订版再带「·修订vM」后缀）。两种都译成界面词的「第 N 次拍板 · <主题>」。
	const gate = /^设计提案·(?:第\s*([0-9]+)\s*关|关卡\s*([0-9]+))(·.*)?$/.exec(raw);
	if (gate !== null) return `${gateHuman(gate[1] ?? gate[2])}${gate[3] ?? ""}`;
	// 「写第 3 章」已是人话；「自查第 3 章」的「自查」是机器视角（谁查谁？）→「检查」。
	if (raw.startsWith("写第")) return raw;
	if (raw.startsWith("自查第")) return raw.replace(/^自查/, "检查");
	// 章级交工的真实形态（chapters.js stage-submit chapters 拼：「第N章《标题》完成（小助手执笔
	// + 小助手审计 + 机器验货）」）——括号里的工序清单（谁执笔/谁检查/谁验货）是机器视角，人眼
	// 不需要，整段吞掉；译法取「第 N 章《标题》完成」，章标题原样保留（与 segmentHuman 保留
	// chapter- 前缀的口径同源，当时的裁决）。
	const chapterDone = /^第\s*([0-9]+)\s*章《(.+?)》完成/.exec(raw);
	if (chapterDone !== null) return `第 ${chapterDone[1]} 章《${chapterDone[2]}》完成`;
	// 「批量转换 N 本 PDF」（material-convert 事件带的那句）——**机器身份词，账本里就这么存，
	// 一个字不改**（那次裁决；同面先例见 `GLOSSARY.md`「界面用词表」章级完成行）。
	//
	// ⚠️ 它必须译，原因是受理闸门开过之后这句**不再是事实**：那一轮放开了 14 种材料格式，
	// 一本全是 .docx 的书照旧会记「批量转换 3 本 PDF」——**照原样渲染就是把格式说给了用户听**。
	// 「宁可露出机器词也不猜错」（本函数既定取向）在这里**不适用**：译文不是猜的，
	// 「N 份材料」对那 N 份**任何格式**的原件都成立。
	//
	// ⚠️ 追溯生效**不是代价，是纠正**：旧书那 N 份确实就是 N 份材料，所以同一条译法对旧书
	// 同样成立——「同一本书新旧两段用两套词」是**改 label** 才有的后果，补译法恰恰消掉它。
	// （`GLOSSARY.md`「量词『份』」词条里曾把这条记成待决代价，已由那一轮改写。）
	const bulkConvert = /^批量转换\s*([0-9]+)\s*本\s*PDF$/.exec(raw);
	if (bulkConvert !== null) return `批量转换 ${bulkConvert[1]} 份材料`;
	return raw;
}

// ── 拍板键文案（界面；从那一轮起有判据守着唯一性）──────────────────────────────
//
// 下面这批符号的**定义**从 5 张拍板卡（`src/ui/event-cards.js` /
// `confirm-cards.js` / `goal-cards.js` / `gold-table.js` / `chapters-map.js`）搬到这里。
// 卡里只留 `export { … } from "../domain-rules.js"` 再导出——卡自己的取词路径、
// 以及 7 个测试文件从卡里 import 的那 25 处**一个字不变**。
//
// **为什么新开子段、不并进上面「界面词（两侧共用部分）」那一区**：那一区的定义逐字是
// 「两侧都必须知道的那部分」，而这批里只有 8 个符号真被后端引用；把纯界面件并进去，
// 等于放宽那一区的判据。并排的子段保留两件事的区别。
//
// ⛔ **别把原文抄回卡片**：抄回来就是 `src/ui/**` 那个 7 文件环的成因——卡片与
// `src/ui/view-rules.js` 互引，环安全的唯一前提只写在注释里（那一轮才补上判据）。
// 本文件里这批字是**唯一真源**；卡片是再导出，不是第二份定义。

// ── 关卡卡那排键的**文案出口**（那一轮 · spec 实现决策 §5）─────────────
//
// 为什么提成 export：拍板契约 `view-rules.decisionOf(...)` 的 `options[].label` 与 `keysAt`
// **必须**就是卡上那颗键的字（票面逐字「`label` 不新造：引用各卡里已有的键文案」），
// 而「同一句话只许有一个出口」（`GLOSSARY.md`「界面用词表」）⇒ 字住这里、卡与契约都从这一个
// 绑定取。⛔ 别在 `view-rules.js` 再抄一份原文：那一份漂了，契约说键 A、卡上写键 B，
// 而四件齐判据正好拿这两个值对账（`test/test-component-cards.mjs` 的 `keysAt` 那条）。
export const GATE_PASS_LABEL = "通过，继续";
export const GATE_REJECT_LABEL = "驳回，提意见";
export const GATE_SKIP_LABEL = "先跳过这一关（未验）";
export const GATE_ROLLBACK_LABEL = "回退到最近一次存档";

/** 驳回表单里两个 mode 的**选项文案**（同一颗键的两条路，逐字照旧）——契约要拿它们拼后果句。 */
export const GATE_REJECT_MODE_WRONG_LABEL = "方案不对 —— AI 重做一版";
export const GATE_REJECT_MODE_CONFUSED_LABEL = "我看不懂 / 不是我要的 —— AI 换人话重讲、给例子";

/**
 * 驳回那一路的后果句（当时的 `options[].effect`）：**由上面两条既有 mode 文案逐字拼成**，
 * ⛔ 不新写一个字——票面只允许本票补六句（站 2／7／8／9／10／11 各一句），驳回不在这六句里。
 */
export const GATE_REJECT_EFFECT =
	`${GATE_REJECT_MODE_WRONG_LABEL}；${GATE_REJECT_MODE_CONFUSED_LABEL}。`;

/** 跳过那一路的后果句：**这就是卡片上那段说明**（逐字搬进常量，卡渲染它、契约也取它）。 */
export const GATE_SKIP_EFFECT =
	"不想在这儿等？可以先跳过这一关：流程照常往下走，但这一关的验货结论会记成「未知」——"
	+ "交付与最后检查的清单里逐条列着它，不会被算进「已通过」，你之后想补验随时回来补拍一次。";

/** 回退那一路的后果句：**这就是确认层那段说明**（逐字搬进常量，卡渲染它、契约也取它）。 */
export const GATE_ROLLBACK_EFFECT =
	"这一步之后新推进的部分会被重做；回退前会先存一版，之后还能再回退。";

/** 终检认可卡那排键的**文案出口**（`decisionOf("final")` 的 `label`／`keysAt` 取这两个）。 */
export const FINAL_APPROVE_LABEL = "认可，交付";
export const FINAL_REJECT_LABEL = "不满意，让 AI 改";

/**
 * 「✅ 认可，交付」那颗主键的**后果说明**（那一轮补的六句之一 · 站 11）。
 *
 * ⚠️ 与那一轮那两句同一族纪律：只说后果（点了会怎样），⛔ 不新造状态词、⛔ 不改键文案、
 * ⛔ 不新增可点区域。今天它**只进契约**（`decisionOf("final").options[].effect`），
 * 卡上不渲染——spec §5 的 `options` 是下一层渲染的输入，本票只把契约铺满。
 */
export const FINAL_APPROVE_EFFECT =
	"点了它就是认可交付；之后这本书不再改动，想改只能走定点修改。";

/**
 * 「✅ 认可，交付」那颗主键的**确认层**（commit 5b2dc3d2「不可逆的键」）。
 *
 * 第一下只出这一层、不发请求；第二下（{@link FINAL_APPROVE_CONFIRM_LABEL}）才走 `onApprove()`。
 * 退路是 {@link FINAL_APPROVE_CONFIRM_BACK_LABEL}：只收起确认层，什么都不发。
 *
 * ⚠️ 与上面 `FINAL_APPROVE_EFFECT` 的分工：那一句是**给契约的**（`decisionOf("final").options[].effect`），
 * 它一个字不删；这一句是它的**人话版**、只在确认层上屏。⛔ 不是第二份契约——两句话各答各的，
 * 别拿这一句去顶替契约那一句，也别把这一句塞回契约。
 */
export const FINAL_APPROVE_CONFIRM_HEADING = "认可，交付？";
export const FINAL_APPROVE_CONFIRM_EFFECT =
	"点了就交付。之后这本书不再改动，要改只能定点修改。";
export const FINAL_APPROVE_CONFIRM_LABEL = "确认交付";
export const FINAL_APPROVE_CONFIRM_BACK_LABEL = "再想想";

// 「拍板通过、继续往下走」那颗推进键的可见文案——**唯一出口**。
// 那一轮当初在焦点区底部加过一条吸底决策条，条上那颗同名按钮取的就是这里（两处不许各写一份）。
// ⚠️ 那条已整条删掉（2026-10-04，用户选 B）——**屏上同一颗键
// 渲染了两次**：卡内那颗（对的那次，和「🔁 让 AI 重做」「👀 看完整报告」并排）之外，卡片外面
// 还有一颗右对齐、孤零零挂在右下方的同名键，用户原话「满意的那行位置不对」。
// 现在**这颗键只有卡上这一个出口**；防它回来的判据在 `test-layout-anchors.mjs`（源码级）
// 与 `test-workbench-first-screen.mjs`（渲染级：逐字只出现一次）。
export const EXPLORE_CONFIRM_ACCEPT_LABEL = "满意，继续设计";

// ──：另两颗键的文案也提成出口（拍板契约的 `options[].label`／`keysAt`
// 取的就是这两个绑定）。⛔ 不在 `view-rules.js` 再抄一份原文——「同一句话只许有一个出口」。
// ⚠️「🔁 让 AI 重做」在**站 2 与站 7 两张卡上同一句话**（那一轮判定一 #7 已经把两处统一成这一句）
// ⇒ 只此一个常量、两处渲染都取它。
export const EXPLORE_CONFIRM_REWRITE_LABEL = "让 AI 重做";

export const OUTLINE_CONFIRM_ACCEPT_LABEL = "通过，开始写最佳范例章";

/**
 * 「✅ 满意，继续设计」那颗主键的**后果说明**（那一轮补的六句之一 · 站 2）。
 *
 * 与那一轮那两句同一族纪律：只说后果（点了会怎样、下一步去哪），⛔ 不新造状态词、
 * ⛔ 不改键文案本身、⛔ 不新增可点区域（纯文字）。今天它**只进契约**
 * （`decisionOf("explore").options[].effect`），卡上不渲染——spec §5 的 `options` 是下一层渲染的输入。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：本句只管这一颗键；「点了之后 AI 真去起草了那几条目标」
 * 本句**不声称**（真机层，ADR-0005）。演示书上这一跳同样把书推进一步，故不分叉。
 */
export const EXPLORE_PASS_EFFECT =
	"点了它这份报告就此定下：书往前走一步，AI 照着它起草那几条学习目标，写好还要你确认。";

/**
 * 「✅ 通过，开始写最佳范例章」那颗主键的**后果说明**（那一轮补的六句之一 · 站 7）。
 *
 * ⚠️ 句子里**不带章号**：这一句是常量，而「哪一章当最佳范例章」由卡上那个下拉现选
 * （`pick`，卡内本地态）——契约的签名里没有它，硬插一个号就会与用户此刻选的那一章说岔。
 * 号由卡片自己那句现值说得更具体，本句只说这一步的后果。
 */
export const OUTLINE_PASS_EFFECT =
	"点了它这份安排就此定下：书往前走一步，AI 先把最佳范例章写出来给你过目。";

/** 两颗键的逐字文案（票面逐字）。⚠️ 与站 2 那三颗键**不同名**：这是另一件事。 */
export const GOAL_CONFIRM_ACCEPT_LABEL = "就按这几条办";
export const GOAL_CONFIRM_REWRITE_LABEL = "让 AI 重写这几条";

/**
 * 「✅ 就按这几条办」那颗主键的**后果说明**（那一轮立的唯一出口）。
 *
 * ── 病（`.scratch/_archive/2026-11/ui-page-audit/inv-decisions.md` §1 站 3 那一行）──────────────────────
 * 同一张卡上「🔁 让 AI 重写这几条」写明了后果（`哪里不行？`那块表单自述 AI 会照这句重拟），
 * 而「✅ 就按这几条办」**零后果说明**。
 *
 * ── 为什么它住在**本模块**（而不是 `view-rules.js` 那张表）────────────────────────────
 * 那几轮从这里 import 去填 `decisionOf(...).options[].effect`（spec 实现决策 §5）。
 * ⛔ 不在 `view-rules.js` 另立第二份——「同一句话只许有一个出口」（`GLOSSARY.md`「界面用词表」）。
 *
 * ── ⚠️ 从那一轮起：这句**不上屏**了 ──────────────────────────────
 * 用户 2026-10-21 裁「通过后果句删」：后果并进卡头事实句（`goalConfirmFacts` 的
 * 「定下后 AI 接着起草下一版方案。」），卡上⛔ 不再单列一段。但这句**文本本身一字不改**——
 * `decisionOf("goals").options[].effect` 仍取它（契约那一格不动，只是改成不上屏）。
 * ⇒ 本导出的读者只剩**契约**；`GoalsConfirmCard` 不渲染它（⛔ 别再搬回卡上）。
 *
 * ⚠️ 这一步之后去哪，按盘上事实写：`onDecide(true, …)` ⇒ `explore-confirm` 的站 3 那一支
 * （`workflow/actions/gates.js` 的 `confirmStationGoals`）写回目标并 `advance(2, 3)` ⇒
 * 进**拍板定方案**那一阶段的第一份提案（「学习目标与难点」那一版），写好之后用户还要在那张卡上
 * 拍一次板——本句只说这一步的后果，⛔ 不替下一站许任何诺。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：本出口只管**这一张卡的这一颗键**；「点了之后 AI 真去干了那件事」
 * 本句**不声称**（真机层，ADR-0005）。它也不分出演示书那一支：这一跳在演示书上同样把书推进一步。
 */
export const GOAL_CONFIRM_PASS_EFFECT =
	"点了它这几条就此定下：书往前走一步，AI 接着起草「学习目标与难点」那一版方案，写好还要你拍板。";

/**
 * 上面那句的**取值出口**（那几轮从这儿取，⛔ 不手抄第二份原文）。
 * 今天它没有分支——留成函数是为了「同一格将来出现第二个取值」时**只有一个地方**可以分叉
 * （先例：`view-rules.gateDecidedNote(meta)` 那两个取值）。
 */
export function goalConfirmPassEffect() {
	return GOAL_CONFIRM_PASS_EFFECT;
}

/**
 * 「🔁 让 AI 重写这几条」那一路的后果句（当时的 `options[].effect`）：**就是卡上那块表单的标题**
 * （逐字搬进常量，卡渲染它、契约也取它）——它自述了后果（「AI 会照这句重拟」）。
 *
 * ⚠️ 它**不是**新写的一句：票面只允许本票补六句（站 2／7／8／9／10／11），重写这一路不在其中。
 */
export const GOAL_REWRITE_EFFECT = "哪里不行？（可留空，AI 会照这句重拟）";

/**
 * 定稿键的前置（那一轮逐条落点：从「先写回再定稿」换成「**站 9 已拍板**」）——**只给契约面**。
 *
 * 那一轮（spec §7.7#5）把卡上那句「站 9 还没拍板：先在下面点…」整句删了：
 * 写回键（现已改名「保存各章字数」）自身可用就是软提示，定稿键灰着不再另给一句。
 * ⇒ 这句只剩一个消费点：`view-rules.blockedOf` 的 `blocked.reason`（AI 工具面／下一层渲染的输入）。
 * ⛔ 别把它当成卡上可见文案（`test-component-cards` 反过来钉住它**不在**屏上）。
 */
export const GOLD_STATION9_NOT_DECIDED =
	"定稿的前置是「定字数」那一步已经拍板：先去那一屏点「保存各章字数」把各章字数定下来。";

// ──：谈判桌两站那四颗键的**文案出口**（拍板契约的 `options[].label`／
// `keysAt` 取这几个绑定）＋ 两站各一句后果说明。⛔ 不在 `view-rules.js` 再抄一份原文。
export const GOLD_DRAFT_ACCEPT_LABEL = "这一稿行，下一步定字数";
export const GOLD_DRAFT_REWRITE_LABEL = "不满意，重写这一章";
export const GOLD_SEAL_LABEL = "就按这章的风格写全书";
// 那一轮（spec §2.8 第 8 块）：站 9 的保存键改名——它写的是「各章字数」，
// 不是抽象地「写回章节安排」；`meta.targetWords` 兜底字段保留、界面不再编辑它。
export const GOLD_WRITE_TARGETS_LABEL = "保存各章字数";
// 同一块的提示（唯一出口：卡上那句与 `view-rules` 契约的 effect 都取它）。
export const GOLD_WRITE_TARGETS_HINT =
	"手动改动与 AI 建议都先预填；点「保存」才落盘。";

/**
 * 「✅ 这一稿行，下一步定字数」那颗主键的**后果说明**（那一轮补的六句之一 · 站 8）。
 *
 * ⚠️ 与卡上既有那句小字（「「这一稿行」只表态这一稿可以；字数还要在下一屏另拍一次。」）
 * **不是同一句**：那句讲的是**这一次表态的范围**（哪一半被定了），本句讲的是**点时会发生什么**。
 * 两句都在，各答一件事——⛔ 不要把两句合成一句（那会删掉卡上那句已经上屏的话）。
 */
export const GOLD_DRAFT_PASS_EFFECT =
	"点了它这一稿就此定下，当全书的最佳范例章；各章字数还要在下一屏另定一次。";

/**
 * 「✅ 就按这章的风格写全书」那颗主键的**后果说明**（那一轮补的六句之一 · 站 9）。
 *
 * ⚠️ 它说的是**这一步**的后果；「之后还能不能改」不在本句（那由定点修改与回退那两张卡各说各的）。
 */
export const GOLD_SEAL_EFFECT =
	"点了它这一章就此定稿，AI 照这一章的风格与体量写完整本。";

// ──：章节卡那两颗拍板键的**文案出口**（拍板契约的 `options[].label`／
// `keysAt` 取这两个绑定）＋ 主键那一句后果说明。⛔ 不在 `view-rules.js` 再抄一份原文。
//
// 主键面文 `✅ 都过了，交工` 退役、改成 `✅ 都过了，进入最后检查`——
// 这一屏之后还有最后检查，旧词让人把它读成最终交付。契约 `decisionOf("chapters").options[0].label`
// 与 `keysAt` 都 import 这一颗常量（⛔ 不另写一份字面量）。
export const CHAPTERS_APPROVE_LABEL = "都过了，进入最后检查";
export const CHAPTERS_REVIEW_LABEL = "写意见";

/**
 * 「✅ 都过了，进入最后检查」那颗主键的**后果说明**（那一轮补的六句之一 · 站 10）。
 *
 * ⚠️ 与卡头那句「点每章的「▸ 展开第 N 章正文」；有意见直接写…；都满意就合并成书、进入最后检查。」
 * （`view-rules.chaptersReviewLead`）**各答一半**：那句说**这一屏怎么用**，本句说**点了交工**
 * 会发生什么。⚠️ 那一轮只改了键面文与导语，本句（契约 `effect`）**内容不动**。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：本句只管这一颗键。交工之后「合并成书」那几步的细节
 * （少章会被拦、缺件对账）各有各的出口，不在本句。
 */
export const CHAPTERS_APPROVE_EFFECT =
	"点了它就是把这本书交出去合并成书；之后想改，回到最近一次存档或就地写一条意见。";

/**
 * 「✅ 都过了，进入最后检查」那颗主键**键上方那一行**（commit 5b2dc3d2「不可逆的键」）：
 * 这一下会锁住结果，所以后果写在键旁、可见，⛔ 不塞进悬停提示。
 *
 * ⚠️ 与 `CHAPTERS_APPROVE_EFFECT` 的分工：那句是**给契约的**（`decisionOf("chapters").options[0].effect`），
 * 这一句是它的人话版、只上屏。两句话各答各的，⛔ 不互相顶替。
 */
export const CHAPTERS_APPROVE_LOCK_NOTE =
	"之后不能原地撤回；要改只能回退或定点修改。";

/**
 * 关卡卡那颗主操作「✅ 通过，继续」的**后果说明**（唯一出口）。
 *
 * ── 病（`.scratch/_archive/2026-11/ui-page-audit/inv-decisions.md` §1 第 3 行、§B.9 第 9 条）──────────────
 * 同一排键里「❌ 驳回」两个 mode 各带一句后果（`REASONS` 那两块）、「⏭ 先跳过这一关」一整段、
 * 「⏪ 回退」一个确认层，而**用户唯一会点的那颗主键一个字解释都没有**——
 * 「用户唯一会点的键，是唯一没被解释的键」。
 *
 * ── 为什么它住在**本模块**（而不是 `view-rules.js` 那张表）────────────────────────────
 * 那几轮要从这里 import 去填 `decisionOf(...).options[].effect`（spec 实现决策 §5）。
 * 本卡与站 3 那张卡各管自己那两句，⛔ 不在 `view-rules.js` 另立第二份——
 * 「同一句话只许有一个出口」（`GLOSSARY.md`「界面用词表」）。
 *
 * ── 措辞的四条纪律（票面逐字）──────────────────────────────────────────────────────
 * ① 只说后果（点了会怎样、下一步去哪），⛔ 不新造状态词（三词上限：轮到你／我正在做／已完成）；
 * ② ⛔ 不改键文案本身（那句「✅ 通过，继续」一个字不动）；③ ⛔ 不新增可点区域（这是纯文字）；
 * ④ 落在**卡内既有说明区**（键那一排的上沿），⛔ 不新开面板。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：本出口只管**这一张卡的这一颗键**。同一颗键在别处的出现
 * （若有）不在本票射程；「点了之后 AI 真去干了那件事」本句**不声称**——那是真机层（ADR-0005）。
 * 这句也不留「正文块展开与否」「演示书与否」的分叉：通过之后到哪一步，演示书与真书逐字同一条路。
 */
export const GATE_PASS_EFFECT =
	"点了它这份方案就此定下：AI 接着往下干，不用你再点一次；之后想改，回退到最近一次存档。";

/**
 * 上面那句的**取值出口**（那几轮从这儿取，⛔ 不手抄第二份原文）。
 * 今天它没有分支——留成函数是为了「同一格将来出现第二个取值」时**只有一个地方**可以分叉
 * （先例：`view-rules.gateDecidedNote(meta)` 那两个取值）。
 */
export function gatePassEffect() {
	return GATE_PASS_EFFECT;
}

// ── 正式拍板卡入参的「测试/占位」词表（内容真实性）──────────
//
// 病因（2026-10-03 清单 A3）：第 3 次拍板卡的内容是「测试标题／测试摘要。／测试正文是否可提交
// （稍后重发完整版）」——**占位文本进了一个要用户拍板的正式界面**。已核事实：那不是仓内预置
// （全仓 grep 零命中），是 AI 当场写进 `stage-submit` 入参的自由文本；而当时机器唯一的闸门是
// 「三个字段非空」（`actions/chapters.js` 的 gate 分支），**那次三个字段都是非空的**。
// ⇒ 所以这条判据必须比「非空」多咬一口，且打回要**可行动**（点明命中哪个词、在哪个字段）。
//
// ⚠️ **判据的性质是「内容真实性」，不是界面用词**（`GLOSSARY.md`「界面用词表」判定线①-④）：
// 它**不进** `test-wording-invariants.mjs` 的界面禁词表——两条判定线不同，混成一条会让
// 「界面词收口」这条纪律背上一个它管不着的事实问题（票面 `:52-53`／`:80-81`）。
//
// ⚠️ **词表只此一份**（票面 `:22` 的红线）：出口（`actions/chapters.js` 的 gate 分支）与判据
// 都只许走下面这一个出口，测试也不许手抄第二份——手抄一份就是会漂的平行清单。
//
// ⚠️ **刻意不收裸「测试」两个字**：本仓的领域里「测试」是真词（教学测试、试教、
// `references/audit-and-testing.md` 就叫「审校与教学测试」），一次设计关卡的方案里出现
// 「随堂测试」「测试题」是正经内容。下面收的一律是**能指认它是在写占位件**的那个组合。
export const PLACEHOLDER_WORDING = Object.freeze([
  // 那次上屏的三种形态（「测试标题／测试摘要／测试正文」）＋ 同族的两种写法。
  "测试标题",
  "测试摘要",
  "测试正文",
  "测试内容",
  "测试文本",
  "测试用",
  // 票面点名的另一半：「占位」（覆盖「占位符」「占位文本」这类写法）。
  "占位",
  // 那次正文括号里的那句，本身就是「这份东西还没写完」的声明。
  "稍后重发",
  // 通用占位标记（写法不分大小写，判据里归一）。
  "TODO",
  "TBD",
  "Lorem ipsum",
]);

/**
 * 一次正式拍板卡交工的三个入参里命中的测试/占位词 —— **判据本体**（出口与判据共用这一段）。
 *
 * ⚠️ **词表是把双刃剑**：它只认得 `PLACEHOLDER_WORDING` 里那几串字，**认不出**换一种写法的占位件
 * （「待补」「示例文本」…今天不在表里）——所以它证明的是「命中表里那几个词会被拦并被点名」，
 * **不证明**「占位文本从此进不了正式拍板卡」（票面 `:57` 明写不证那一件）。要加词就改上面那一份表。
 *
 * @param {{title?: unknown, summary?: unknown, detail?: unknown}} fields
 *   `stage-submit(stage=gate)` 的三个入参原文（**未**做指针内联之前的那一份：判的是 AI 交上来的字）。
 * @returns {{field: string, word: string}[]} 逐条命中（空数组＝干净）。
 *   `field` 是给人读的字段名（标题／摘要／正文），打回文案据此点名；`word` 是命中的那一词。
 */
export function placeholderWordingHits(fields) {
  const problems = [];
  for (const [field, raw] of [
    ["标题", fields?.title],
    ["摘要", fields?.summary],
    ["正文", fields?.detail],
  ]) {
    const text = typeof raw === "string" ? raw : "";
    if (text === "") continue;
    // ASCII 词（TODO／TBD／Lorem ipsum）按大小写不敏感判——AI 写 `todo` 与 `TODO` 是同一件事；
    // 中文词没有大小写，原样判。
    const lower = text.toLowerCase();
    for (const word of PLACEHOLDER_WORDING) {
      const ascii = /^[\x00-\x7F]+$/.test(word);
      const hit = ascii ? lower.includes(word.toLowerCase()) : text.includes(word);
      if (hit) problems.push({ field, word });
    }
  }
  return problems;
}

// ── 产物：给人读的正文 vs 机器产物 ──────────────────────────────────────────
//
// 单一判据（ADR-0010 决策 2 与「有正文的产物」条；那几轮共用）：
//   'preview' 有正文的产物 —— 「打开一份文件看看」交 DSH 右栏预览；
//   'inline'  机器产物但有卡片内联人读形态 —— 工作区/knowledge-map.json 折成清单（不进右栏）；
//   'machine' 机器产物（project.json / timeline.jsonl / 源 PDF / 工作区/audit-NN.md…）—— 不给人读。
//
// ⚠️ **「过程记录」已从这一族挪走**（那一轮/ ADR-0015 决策 1）：它是从建书到
// 交付、写给人读的流水账，判为 'preview'。上面这行枚举是照 2026-08 的旧分类写的，别再把它并列回来。
//
// ⚠️ 判据是**显式清单**，不是扩展名、也不是「在项目目录里」：
// 扩展名判据会把 knowledge-map.json 之外的机器产物一并放进来（那一轮收窄的正是这件事）。
// ⚠️ `工作区/audit-NN.md` 看着像 Markdown，实际是机器审计 JSON（`{"passed":…,"issues":[…]}`，
// 见 actions/chapters.js 的 JSON.parse）——名字里的 `.md` 是历史遗留，**不是有正文的产物**。
// ADR-0010 决策 2 里「自查报告」指的是给人读的 AI 自查报告，不是这个文件；把原始 JSON 送进
// 右栏等于让家长读 JSON（与它自己否掉「knowledge-map.json 也进右栏」是同一条理由）。
// ⚠️ **`工作区/outline.md`（章节安排）也在这一族**：它是 JSON。
// 双端分工：前端「有正文的产物」开右栏（不经 /textbook/file）；后端该路由按同一判据放行，
// 所以两端读的是同一份清单，改这里即两端同时改。

/** 入口文件名（`说明.md`；ADR-0056 决策 4 第 2 对——只写不读，建档写一次）。 */
export const README_FILE_NAME = "说明.md";

/** 动态成品名的**保留名**（ADR-0056 决策 3：撞上章的固定名就分不清是哪一件）。 */
export const RESERVED_BOOK_NAMES = Object.freeze(["前言", "知识结构"]);
/**
 * 书名是不是**保留名**（ADR-0056 决策 3）：`前言`／`知识结构`／`第NN章`（至少两位）。
 *
 * ⚠️ **在改 `meta.name`、搬成品之前拒绝**（`book-create`／`book-rename` 共用这一个判据），
 * ⛔ 不自动加前后缀——加后缀会让「书名」与「文件名」从此不是同一个词。
 * ⚠️ 比较前只做 `trim`，不做 `sanitizeFolderName`：那样会把 `第 01 章` 折成保留名，
 * 而它落盘是 `第 01 章.md`，与章正文那一族不撞。
 *
 * @param {string} name 书名（用户输入的原文）
 * @returns {boolean}
 */
export function isReservedBookName(name) {
	const text = String(name ?? "").trim();
	// ⚠️ 保留名那条**内联**在这里（不立顶层正则常量）：`test-book-shape-closure.mjs` 的波及面表
	// 冻结在 ADR-0032 那 12 行上，新加一条顶层路径锚定正则会被它判红（那张表不改，见 ADR-0056 决策 11）。
	return RESERVED_BOOK_NAMES.includes(text) || /^第\d{2,}章$/.test(text);
}

/**
 * 书名 → 合法的文件／文件夹名（ADR-0056 决策 3 复用书夹目录那一条清洗）。
 *
 * 非法字符与控制字符→`-`、空白折叠、去首尾空白与结尾点、保留字兜底 `book`、截到 60 字符。
 * ⚠️ **纯函数**、无 fs 依赖：前端也要按同一个名字算成品落点（浏览器侧只许引 `domain-rules.js`）。
 * ⚠️ 超长书名会被截断 ⇒ 成品文件名 ≠ 完整书名，那是明码代价（ADR-0056 决策 3）。
 *
 * @param {string} name 书名或目录名
 * @returns {string}
 */
export function sanitizeFolderName(name) {
	let out = String(name ?? "")
		.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-")
		.replace(/\s+/g, " ")
		.trim()
		.replace(/[. ]+$/g, "");
	if (out === "" || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(out)) out = "book";
	if (out.length > 60) out = out.slice(0, 60).replace(/[. ]+$/g, "");
	return out;
}

// ── 新契约交付物的**识别面**（ADR-0056 决策 1／3 · 那一轮）──────────
//
// 病：产物「叫什么、开不开预览、算哪一族」全靠下面两组顶层正则；名字一改，漏一条就是那一族
// **静默**判成 `'machine'`／退回「文件」——界面上只是少一个名字，而 `npm test` 可能仍绿。
// 识别面（这张票）与写侧（当时的 `chapterRel` 等按签名落名）今天都已换代；这一节只登记**认**的那一侧。
//
// ⚠️ **老名一个都不删**：老书要能开（ADR-0056 决策 4），两代名字在判据里并存。新名字面量只出现在
// 「认」的那一侧，与 `LEGACY_FILE_RELS` 的新名列逐字同源（漂了 `test-book-shape.mjs` 那一格会红）。
// ⚠️ **`书稿/<书名>.md` 是动态名**：`path === productFamilyPath("成品")` 这类**相等比较**对新名恒假，
// 判「这一件是不是那一族」一律走 {@link isProductFamilyRel}（spec §6 B13：漏一处 ⇒ 成品认不出）。

// ⚠️ `DELIVERABLE_DIR_NAME` 定义在文件靠上的段名那一块（`BOOK_DIR_ROWS` 在模块初始化时就要用它）。
/** 前言的新名（`书稿/前言.md`）——固定名，三固定之一。 */
export const DELIVERABLE_PREFACE_REL = `${DELIVERABLE_DIR_NAME}/前言.md`;
/** 知识结构的新名（`书稿/知识结构.md`）——固定名，三固定之一。 */
export const DELIVERABLE_KNOWLEDGE_REL = `${DELIVERABLE_DIR_NAME}/知识结构.md`;
/** 过程记录的新名（`过程/记录.md`；ADR-0015 判它 `preview`）。 */
export const PROCESS_RECORD_REL = `${PROCESS_DIR_NAME}/记录.md`;
/** 过程记录的老名（`过程记录.md`）——兼容格，与上面那份同族（ADR-0056 决策 4 第 11 对）。 */
const LEGACY_PROCESS_RECORD_REL = "过程记录.md";

/** 章正文新名的识别锚点：`书稿/第NN章.md`，序号**至少两位**（与写侧 `padStart(2)` 同一契约）。 */
const DELIVERABLE_CHAPTER_RE = new RegExp(`^${DELIVERABLE_DIR_NAME}/第(\\d{2,})章\\.md$`);
/** 成品书新名的识别锚点：`书稿/<书名>.md`（动态名；四族里的另三件是保留名，由调用方先排掉）。 */
const DELIVERABLE_BOOK_RE = new RegExp(`^${DELIVERABLE_DIR_NAME}/([^/]+)\\.md$`);

/**
 * 新契约章正文的**章号**（不是新名章正文时返回 `null`）——序号至少两位。
 *
 * ⚠️ 与 `artifactKind` 的宽松侧**故意不同**：那里对老名是 `\d+`（一份旧书少补一个零的正文
 * 也该叫得出名字），这里的「至少两位」是**写侧契约**（ADR-0056 决策 3）；一位数的
 * `书稿/第1章.md` 因此不是章正文，而是合法的**成品书名**（`第1章` 不在保留区）。
 *
 * @param {string} rel 书夹相对路径
 * @returns {number|null}
 */
export function deliverableChapterNo(rel) {
	const match = DELIVERABLE_CHAPTER_RE.exec(normalizeBookRel(rel));
	return match === null ? null : Number(match[1]);
}

/** 这条路径是不是新契约的**成品书**（`书稿/<书名>.md`，且不是另三族的保留名）。 */
export function isDeliverableBookRel(rel) {
	const path = normalizeBookRel(rel);
	if (!DELIVERABLE_BOOK_RE.test(path)) return false;
	if (path === DELIVERABLE_PREFACE_REL || path === DELIVERABLE_KNOWLEDGE_REL) return false;
	return deliverableChapterNo(path) === null;
}

/**
 * 这条书夹相对路径**属不属于某产物族**——**新名 ∪ 老名**（族路径由 {@link productFamilyPath} 给）。
 *
 * 只有四族今天有「另一代名字」：成品（动态名 `书稿/<书名>.md`）、前言、知识结构（`书稿/` 两固定名）、
 * 章节安排（`工作区/outline.json`）。其余族两代同名，走「等于族路径」那一支即可。
 *
 * ⚠️ **那一轮换族路径时别把老名丢了**：这一支今天靠 `productFamilyPath` 认老名，
 * 族表一换，老名兼容格要搬进这里（`test-product-open-mode.mjs` 的兼容格会当场红着提醒）。
 *
 * @param {string} family 族名（逐字，见 `BOOK_PRODUCT_FAMILIES`）
 * @param {string} rel 书夹相对路径
 * @returns {boolean}
 */
export function isProductFamilyRel(family, rel) {
	const path = normalizeBookRel(rel);
	if (path === productFamilyPath(family)) return true;
	if (family === "成品") return isDeliverableBookRel(path);
	if (family === "前言") return path === DELIVERABLE_PREFACE_REL;
	if (family === "知识结构") return path === DELIVERABLE_KNOWLEDGE_REL;
	if (family === "章节安排") return path === OUTLINE_JSON_REL;
	return false;
}

/**
 * 两条书夹相对路径是不是**同一件产物的两代名字**（ADR-0056 决策 4「读逐文件」的判据侧）。
 *
 * 两条判法，都只用**形状**（⛔ 不读盘、不读内容）：
 * · 章正文：两代名字反解出**同一个章号**（老名 `\d+` 与两位新名都收）；
 * · 其余四族（成品／前言／知识结构／章节安排）：两代名字各自都落进**同一族**
 *   （{@link isProductFamilyRel} 那一支已经同时认两代）。
 *
 * ⚠️ 它是**界面与派单**那一侧的匹配器（「清单里那一份与规范名字是不是同一件」），不是写侧形状：
 * 写侧落哪个名字仍按签名（`chapterRel(n, contract)` 那一族），两边不互相顶替。
 * ⚠️ 别的族（报告／细目／分片……）**有意不进来**：那些族没有第二代名字，把「同类型」当「同一件」
 * 会把两份不同的报告判成一件。
 *
 * @param {string} left 书夹相对路径
 * @param {string} right 书夹相对路径
 * @returns {boolean}
 */
export function sameArtifactRel(left, right) {
	if (typeof left !== "string" || typeof right !== "string") return false;
	const a = normalizeBookRel(left);
	const b = normalizeBookRel(right);
	if (a === b) return true;
	const chapterNo = (rel) => {
		const match = NUMBERED_CHAPTER_FILE_RE.exec(rel);
		return match === null ? null : Number(match[1] ?? match[2]);
	};
	const leftChapter = chapterNo(a);
	const rightChapter = chapterNo(b);
	if (leftChapter !== null || rightChapter !== null) {
		return leftChapter !== null && leftChapter === rightChapter;
	}
	for (const family of ["成品", "前言", "知识结构", "章节安排"]) {
		if (isProductFamilyRel(family, a) || isProductFamilyRel(family, b)) {
			return isProductFamilyRel(family, a) && isProductFamilyRel(family, b);
		}
	}
	return false;
}

// ── 撞名（`collisions`）：声明层 ＋ 实际层（ADR-0056 决策 3 · 那一轮）─────
//
// 病：动态成品名（`书稿/<书名>.md`）与三件固定交付物同住 `书稿/`。书名若撞上 `前言`／`知识结构`／
// `第NN章`，两族的清单行会指向**同一个具体文件**；而旧对账只做「清单 vs 登记」——同一行被两族
// 同时覆盖时它既不报缺件也不报多件，于是**静默判绿**。create／rename 已在改 `meta.name` 之前拒绝
// 保留名，但存量快照、手改清单、迁移前的书仍可能带着这种形状 ⇒ 对账必须显式点名。
//
// 两层缺一不可，且**各出一条**（`layer` 字段不互相吞并——两层病因不同：清单写错 vs 盘上真撞，
// 合成一条会让判据分不清该修哪一边）：
//   · **声明层**：清单两族的路径可能落到同一具体文件——文件还不存在时就判（路径**相交**，
//     不是字符串相等：成品行是逐字快照、章节正文是序号族）；
//   · **实际层**：登记里的同一路径命中多族。
//
// ⚠️ 每个 collision 带 `{ path, families, roles, layer }`：`families` 按**清单族序**去重、
// `roles` 按首次出现去重。⛔ 不能只靠 role 点名——「成品」与「章节正文」都挂「成品书」。

/**
 * 目录族声明的后缀（`…/*`）。
 *
 * ⚠️ **故意拆成两段拼**：仓里有一条静态判据按行剔注释（`stripComments`），它把字符串里的
 * `/*` 当成块注释开头——写成一个字面量会把**后面整段代码**从那条判据的面里吞掉（死代码闸会
 * 假红/漏报）。形状没有变，只是不让文本扫描器看错。
 */
const DIR_FAMILY_SUFFIX = "/" + "*";

/**
 * 一条清单声明（或排除表路径）编译成形状：目录族／章节族／序号段／逐字。
 *
 * ⚠️ **章节族是唯一「宽度有契约」的序号族**（至少两位，ADR-0056 决策 3）：它必须走
 * {@link deliverableChapterNo} 同一条识别锚点，⛔ 不能落进通用 `{n}` 的 `\d+`——否则合法书名
 * `第1章` 会被误判成与章正文撞名（它不在保留区，台账上「第1章.md」是成品、不是章）。
 */
function compileDeclaredShape(declared) {
	const path = normalizeBookRel(declared);
	const dir = path.endsWith(DIR_FAMILY_SUFFIX);
	const plain = dir ? path.slice(0, -2) : path;
	return { path, dir, plain, chapter: plain === DELIVERABLE_CHAPTER_TEMPLATE_REL, segments: plain.split("/") };
}

/**
 * 一条声明形状能不能匹配一条**具体**的书夹相对路径。
 *
 * 与 {@link manifestPathMatches} 同一口径，只多一条「章节族至少两位」。
 */
function declaredShapeMatches(compiled, concrete) {
	const target = normalizeBookRel(concrete);
	if (compiled.chapter) return DELIVERABLE_CHAPTER_RE.test(target);
	if (compiled.dir) return target === compiled.plain || target.startsWith(`${compiled.plain}/`);
	if (!compiled.plain.includes(NUMBERED_SEGMENT)) return target === compiled.plain;
	const pattern = compiled.segments
		.map((segment) => segment.split(NUMBERED_SEGMENT).map((part) => escapeRegExpLiteral(part)).join("\\d+"))
		.join("/");
	return new RegExp(`^${pattern}$`).test(target);
}

/** 一条声明形状的**代表路径**（相交判定的取样点；章节族取 `01` 以守住两位契约）。 */
function representativeOfDeclared(compiled) {
	if (compiled.chapter) return `${DELIVERABLE_DIR_NAME}/第01章.md`;
	return compiled.plain.split(NUMBERED_SEGMENT).join("1");
}

/**
 * 两条声明路径**是否可能落到同一个具体文件**（相交判定，⛔ 不是字符串相等）。
 *
 * 三种形状各自判：目录族按前缀（含「目录本身」那一档，与 {@link manifestPathMatches} 同口径）；
 * 文件族按代表路径互相试配（章节族因此只认两位序号）；两条都是序号族时逐段比模板。
 *
 * @param {string} left 书夹相对声明（逐字／`{n}` 序号族／`.../*` 目录族）
 * @param {string} right 同上
 * @returns {boolean}
 */
function manifestDeclaredPathsIntersect(left, right) {
	if (typeof left !== "string" || typeof right !== "string") return false;
	const a = compileDeclaredShape(left);
	const b = compileDeclaredShape(right);
	if (a.dir && b.dir) {
		return a.plain === b.plain || a.plain.startsWith(`${b.plain}/`) || b.plain.startsWith(`${a.plain}/`);
	}
	if (a.dir) return declaredShapeMatches(a, representativeOfDeclared(b));
	if (b.dir) return declaredShapeMatches(b, representativeOfDeclared(a));
	if (a.chapter || b.chapter) {
		const chapter = a.chapter ? a : b;
		const other = a.chapter ? b : a;
		return declaredShapeMatches(chapter, representativeOfDeclared(other));
	}
	if (a.plain === b.plain) return true;
	const aNumbered = a.plain.includes(NUMBERED_SEGMENT);
	const bNumbered = b.plain.includes(NUMBERED_SEGMENT);
	if (!aNumbered && !bNumbered) return false;
	if (aNumbered && !bNumbered) return declaredShapeMatches(a, b.plain);
	if (!aNumbered && bNumbered) return declaredShapeMatches(b, a.plain);
	if (a.segments.length !== b.segments.length) return false;
	return a.segments.every((segment, index) => {
		const other = b.segments[index];
		const aNumber = segment.includes(NUMBERED_SEGMENT);
		const bNumber = other.includes(NUMBERED_SEGMENT);
		if (!aNumber && !bNumber) return segment === other;
		if (aNumber && bNumber) return segment === other;
		return declaredShapeMatches(compileDeclaredShape(aNumber ? segment : other), aNumber ? other : segment);
	});
}

/** 两条声明相交时的**代表路径**：越具体越好（文件形状优先于目录族，逐字优先于序号族）。 */
function declaredIntersectionPath(left, right) {
	const a = compileDeclaredShape(left);
	const b = compileDeclaredShape(right);
	if (a.dir && !b.dir) return b.path;
	if (b.dir && !a.dir) return a.path;
	if (a.dir && b.dir) return `${a.plain.length >= b.plain.length ? a.plain : b.plain}/*`;
	if (a.chapter && !b.chapter && !b.plain.includes(NUMBERED_SEGMENT)) return b.path;
	if (b.chapter && !a.chapter && !a.plain.includes(NUMBERED_SEGMENT)) return a.path;
	if (!a.plain.includes(NUMBERED_SEGMENT)) return a.path;
	if (!b.plain.includes(NUMBERED_SEGMENT)) return b.path;
	return a.path;
}

/** 一组清单行的 `families`／`roles`（按行序首次出现去重——「按清单族序」就是这一句）。 */
function collisionIdentityOf(rows) {
	const families = [];
	const roles = [];
	for (const row of rows) {
		if (typeof row?.family === "string" && row.family !== "" && !families.includes(row.family)) families.push(row.family);
		if (typeof row?.role === "string" && row.role !== "" && !roles.includes(row.role)) roles.push(row.role);
	}
	return { families, roles };
}

/**
 * 撞名的两层枚举（`reconcileManifestRows` 的第三个返回值）。
 *
 * ⚠️ **域**与差集同一份：`scope === 'reference'` 的规范行不进来（不在书夹里）；排除表收掉的
 * 实际路径也不进来（它们不是产物）。
 * ⚠️ **同一路径命中多族仍算被覆盖**：这里只产出 collision，⛔ 不改 `missing`／`extra`
 * （决策原文：「一个实际路径只要命中多族，就仍算被覆盖，不额外制造 missing」）。
 *
 * @param {object[]} manifestRows
 * @param {object[]} registryRows
 * @returns {object[]} `{path, families, roles, layer}`（声明层在前、实际层在后）
 */
export function manifestCollisionsFor(manifestRows, registryRows) {
	const targets = (Array.isArray(manifestRows) ? manifestRows : []).filter((row) => row?.scope !== "reference");
	const registry = (Array.isArray(registryRows) ? registryRows : []).filter((row) => !isSweepExcluded(row?.path));
	const collisions = [];
	const seen = new Map();
	const add = (entry) => {
		const key = `${entry.layer}\u0000${entry.path}\u0000${entry.families.join("\u0001")}`;
		const found = seen.get(key);
		if (found !== undefined) {
			for (const role of entry.roles) if (!found.roles.includes(role)) found.roles.push(role);
			return;
		}
		seen.set(key, entry);
		collisions.push(entry);
	};
	// ① 声明层：两族（family 不同）的声明路径相交就报——文件不存在也判。
	for (let i = 0; i < targets.length; i += 1) {
		for (let j = i + 1; j < targets.length; j += 1) {
			const left = targets[i];
			const right = targets[j];
			if (left?.family === right?.family) continue;
			if (typeof left?.path !== "string" || typeof right?.path !== "string") continue;
			if (!manifestDeclaredPathsIntersect(left.path, right.path)) continue;
			add({
				path: declaredIntersectionPath(left.path, right.path),
				...collisionIdentityOf([left, right]),
				layer: "declaration",
			});
		}
	}
	// ② 实际层：登记里的同一路径被多族命中。
	for (const found of registry) {
		if (typeof found?.path !== "string" || found.path === "") continue;
		const matched = targets.filter((row) => typeof row?.path === "string" && manifestPathMatches(row.path, found.path));
		const families = new Set(matched.map((row) => row?.family).filter((family) => typeof family === "string" && family !== ""));
		if (families.size < 2) continue;
		add({ path: found.path, ...collisionIdentityOf(matched), layer: "actual" });
	}
	return collisions;
}

/**
 * 撞名在预览／界面上的**入口名**：`families` 并列、多族时标「冲突」（ADR-0056 决策 3）。
 *
 * ⚠️ 它只拼**名字**，不判撞名、不阻断——判定在 {@link manifestCollisionsFor}，阻断在
 * {@link deliverableCollisionGate}；预览保持可打开。
 *
 * @param {{families?: string[]}} collision
 * @returns {string} 如 `成品／前言（冲突）`；单族（或空）不标冲突
 */
export function collisionDisplayName(collision) {
	const families = Array.isArray(collision?.families)
		? collision.families.filter((family) => typeof family === "string" && family !== "")
		: [];
	if (families.length === 0) return "";
	const joined = families.join("／");
	return families.length > 1 ? `${joined}（冲突）` : joined;
}

/**
 * 撞名**阻断**的阶段闭集（ADR-0056 决策 3 的红线位置）。
 *
 * `merge`（写入成品前）与 `final`（交付前）阻断；打开／阅读／预览／普通编辑不阻断。
 * ⚠️ 历史旧成品件并存属于**历史冲突**（`existingProductFile` 的 `conflict.type === 'history'`），
 * 只提示、不按多族撞名阻断——那是另一条读侧兜底，不进这张表。
 */
export const DELIVERABLE_COLLISION_BLOCKING_STAGES = Object.freeze(["merge", "final"]);

/**
 * 撞名阻断闸：给定阶段与撞名表，答「这一刻该不该拦」。
 *
 * ⚠️ 判据只证这一条**判定**，不承诺生产写动作自身会自动拒绝（ADR-0056 决策 5 末句）。
 *
 * @param {string} stage 阶段名（`merge`／`final`／`open`／`preview`／`edit` …）
 * @param {object[]} collisions {@link manifestCollisionsFor} 的返回
 * @returns {{blocked: boolean, collisions: object[]}}
 */
export function deliverableCollisionGate(stage, collisions) {
	const list = Array.isArray(collisions) ? collisions : [];
	return { blocked: DELIVERABLE_COLLISION_BLOCKING_STAGES.includes(String(stage)) && list.length > 0, collisions: list };
}

// ── 四层准入（ADR-0056 决策 1／5 · 那一轮）─────────────────────────────
//
// 封闭的是根与三个层门（材料／过程／书稿），开放的是 `工作区/`。判据只证**路径准入形状**：
// ⛔ 不证账本只增、存档不可变、登记可重算，也不承诺生产写动作自动拒绝。
//
// ⚠️ 这一层是**纯函数**：吃「扫盘条目」（`paths.scanBookTree` 给），不吃文件系统——浏览器侧也能
// 用同一份表判形状（ADR-0056 决策 8 的「分家」）。隐藏项／嵌套符号链接／不可读目录都是**条目属性**，
// 由扫盘那一侧如实标出（⛔ 扫盘不许把它们折成空）。

/** 四层准入的问题码闭集（判据逐条点名用；⛔ 不写成一句「不合法」）。 */
export const BOOK_ADMISSION_PROBLEM_CODES = Object.freeze([
	"extra", // 闭集里多出来的一件
	"missing-required", // 必需集缺一件
	"bare-file", // 工作区里的裸文件（清单与排除表都没有它）
	"bare-dir", // 工作区里的裸目录（没有清单／排除后代）
	"hidden", // 隐藏项一律红
	"symlink", // 嵌套符号链接：不跟随且红
	"unreadable", // 不可读目录：单列「不可读」，不当空跳过
	"flat", // 原件/ 必须平铺；书稿/ 不许子目录
	"subdir", // 书稿/ 下的子目录
	"converted-not-md", // 转换稿/ 只收 .md
	"not-deliverable", // 书稿/ 下不属于四族的文件
]);

/** 书夹层的名字（问题点名用；与树同序）。 */
export const BOOK_LAYER_NAMES = Object.freeze(["根", "材料", "过程", "工作区", "书稿"]);

/** 书夹根上只许这两件文件 ＋ 四个层目录（ADR-0056 决策 1）。 */
export const BOOK_ROOT_FILES = Object.freeze([NEW_CONTRACT_SIGNATURE, README_FILE_NAME]);
/** 书夹根上只许这四个层目录（「按需创建」：不要求它们都在）。 */
export const BOOK_LAYER_DIRS = Object.freeze([MATERIAL_DIR_NAME, PROCESS_DIR_NAME, WORK_DIR_NAME, DELIVERABLE_DIR_NAME]);
/** 必需集（建档完成时；`过程/登记.json` 是派生件，⛔ 不进这张表）。 */
export const BOOK_REQUIRED_RELS = Object.freeze([NEW_CONTRACT_SIGNATURE, README_FILE_NAME, `${WORK_DIR_NAME}/${MANIFEST_FILE_NAME}`]);
/** `材料/` 的直接子项闭集。 */
export const MATERIAL_ENTRY_DIRS = Object.freeze([ORIGINAL_DIR_NAME, CONVERTED_DIR_NAME]);
/** `过程/` 的直接子项闭集（`存档/` 内部开放）。 */
export const PROCESS_ENTRY_DIRS = Object.freeze([ARCHIVE_DIR_NAME]);
export const PROCESS_ENTRY_FILES = Object.freeze([LEDGER_FILE_NAME, PROCESS_LOG_FILE_NAME, REGISTRY_FILE_NAME]);

/** 章节族的清单声明模板（`书稿/第{n}章.md`）——宽度契约只在 {@link DELIVERABLE_CHAPTER_RE}。 */
const DELIVERABLE_CHAPTER_TEMPLATE_REL = `${DELIVERABLE_DIR_NAME}/第${NUMBERED_SEGMENT}章.md`;

/** 一条条目的层名（按首段判；根上的条目归「根」）。 */
function layerOfEntry(path) {
	const segment = String(path ?? "").split("/")[0];
	return BOOK_LAYER_NAMES.includes(segment) ? segment : "根";
}

/**
 * 四层准入：给一份书夹条目清单，逐条点名「哪一层哪一件凭什么红」。
 *
 * 条目形如 `{path, kind: 'file'|'dir'|'symlink'|'other', hidden, unreadable}`（书夹相对路径，
 * 由 `paths.scanBookTree` 产出）。返回 `{layer, path, problem}[]`，`problem` 取自
 * {@link BOOK_ADMISSION_PROBLEM_CODES}。
 *
 * ⚠️ **工作区是开放集**：每个文件＝清单一行 ∪ 排除一行；目录要有清单／排除后代，否则是裸目录。
 * 隐藏项／符号链接／不可读三档**先于**层规则判（它们在每一层都红，且不继续往下走）。
 * ⚠️ **原件下出现子目录只报那一层**（子树在扫盘时已跳过）：报十件不如报那一条要修的路。
 *
 * @param {object[]} entries 书夹条目（含隐藏、链接与不可读目录的显式标记）
 * @param {{manifestRows?: object[], exclusions?: object[]}} options 清单行（缺省空）与排除表
 * @returns {{layer: string, path: string, problem: string}[]}
 */
export function bookLayerAdmissionProblems(entries, { manifestRows = [], exclusions = SWEEP_EXCLUDED } = {}) {
	const list = Array.isArray(entries) ? entries.filter((entry) => entry !== null && typeof entry === "object") : [];
	const rows = (Array.isArray(manifestRows) ? manifestRows : []).filter((row) => row?.scope !== "reference");
	const excluded = Array.isArray(exclusions) ? exclusions : [];
	const problems = [];
	const push = (layer, path, problem) => problems.push({ layer, path: String(path ?? ""), problem });

	// 必需集：给新契约书夹判「建档完成时应当有的三件」。
	for (const rel of BOOK_REQUIRED_RELS) {
		if (!list.some((entry) => entry.path === rel && entry.kind === "file")) push("根", rel, "missing-required");
	}

	// 声明面：清单与排除表里出现过的目录前缀（`工作区/细目/*` 与 `工作区/report/x.md` 都算）。
	const declaredDirs = new Set();
	// ⚠️ **只有目录族声明**（`工作区/细目/*` 这类）才「覆盖」一个子目录。一个逐字文件声明
	// （`工作区/style-spec.md`）的父目录是 `工作区` 本身——拿它当白名单会让「工作区下任何子目录」
	// 都合法，裸目录那一半就永远咬不住（本判据第一版就是这个洞）。
	for (const decl of [...rows.map((row) => row?.path), ...excluded.map((entry) => entry?.path)]) {
		if (typeof decl !== "string" || decl === "") continue;
		const path = normalizeBookRel(decl);
		if (path.endsWith(DIR_FAMILY_SUFFIX)) declaredDirs.add(path.slice(0, -DIR_FAMILY_SUFFIX.length));
	}
	const dirCovered = (rel) => [...declaredDirs].some((declared) => rel === declared || rel.startsWith(`${declared}/`));
	const fileCovered = (rel) =>
		rows.some((row) => typeof row?.path === "string" && manifestPathMatches(row.path, rel)) || isSweepExcluded(rel);

	for (const entry of list) {
		const path = String(entry.path ?? "");
		if (path === "") continue;
		const layer = layerOfEntry(path);
		// 三档全局红：隐藏项、嵌套符号链接、不可读目录（不折成空、不继续往下猜）。
		if (entry.hidden === true) { push(layer, path, "hidden"); continue; }
		if (entry.kind === "symlink") { push(layer, path, "symlink"); continue; }
		if (entry.unreadable === true) { push(layer, path, "unreadable"); continue; }

		const segments = path.split("/");
		const depth = segments.length;
		// 四层目录自己（`材料`／`过程`／`工作区`／`书稿`）已在根准入里放行——它们按层名落到各自的
		// 分支，别在层内规则里再判一次（否则「工作区/」会被当成裸目录、「书稿/」会被当成子目录）。
		if (depth === 1 && entry.kind === "dir" && BOOK_LAYER_DIRS.includes(path)) continue;
		if (layer === "根") {
			if (depth === 1 && entry.kind === "file" && BOOK_ROOT_FILES.includes(path)) continue;
			if (depth === 1 && entry.kind === "dir" && BOOK_LAYER_DIRS.includes(path)) continue;
			push(layer, path, "extra");
			continue;
		}
		if (layer === "材料") {
			if (depth === 2) {
				if (entry.kind === "dir" && MATERIAL_ENTRY_DIRS.includes(segments[1])) continue;
				push(layer, path, "extra");
				continue;
			}
			if (segments[1] === ORIGINAL_DIR_NAME) {
				// 原件/ 平铺：只许「原件/<一份文件>」。子目录只报**那一层**（子树里的件不逐件报噪音）。
				if (depth === 3 && entry.kind === "file") continue;
				if (depth === 3 && entry.kind === "dir") { push(layer, path, "flat"); continue; }
				if (depth > 3) continue; // 父目录已红
				push(layer, path, "flat");
				continue;
			}
			if (segments[1] === CONVERTED_DIR_NAME) {
				if (entry.kind === "dir") continue; // 允许中间目录
				if (entry.kind === "file" && path.endsWith(".md")) continue;
				push(layer, path, "converted-not-md");
				continue;
			}
			// 未知目录的后代：父目录已红，这里不重复报。
			continue;
		}
		if (layer === "过程") {
			if (depth === 2) {
				if (entry.kind === "file" && PROCESS_ENTRY_FILES.includes(segments[1])) continue;
				if (entry.kind === "dir" && PROCESS_ENTRY_DIRS.includes(segments[1])) continue;
				push(layer, path, "extra");
				continue;
			}
			// 存档/ 内部开放；未知目录的后代同样不重复报。
			continue;
		}
		if (layer === "工作区") {
			if (entry.kind === "file") {
				if (!fileCovered(path)) push(layer, path, "bare-file");
				continue;
			}
			if (entry.kind === "dir") {
				if (!dirCovered(path)) push(layer, path, "bare-dir");
				continue;
			}
			push(layer, path, "extra");
			continue;
		}
		// 书稿：四族平铺、无子目录。
		if (depth === 1) continue;
		if (entry.kind === "dir") { push(layer, path, "subdir"); continue; }
		if (depth !== 2) continue; // 子目录已红，里面的件不逐件报
		const deliverable =
			path === DELIVERABLE_PREFACE_REL ||
			path === DELIVERABLE_KNOWLEDGE_REL ||
			deliverableChapterNo(path) !== null ||
			rows.some((row) => row?.family === "成品" && normalizeBookRel(row.path) === path);
		if (!deliverable) push(layer, path, "not-deliverable");
	}
	return problems;
}

/** 这条路径是不是**过程记录**（老 `过程记录.md` ∪ 新 `过程/记录.md`；ADR-0015 的全局人读产物）。 */
export function isProcessRecordRel(rel) {
	const path = normalizeBookRel(rel);
	return path === LEGACY_PROCESS_RECORD_REL || path === PROCESS_RECORD_REL;
}

/**
 * 工作区/ 下按序号命名的章节正文（老名）与新契约的 `书稿/第NN章.md` —— 读侧统一「至少两位」。
 *
 * ⚠️ **`\d{2,}` 不是顺手扩功能**（ADR-0056 决策 3）：写侧 `padStart(2)` 一直是「至少两位」，
 * 而读侧曾是「恰好两位」⇒ 100 章以上的书**今天就已经**打不开（ADR-0032 B3）。
 *
 * ⚠️ **形状必须是单行正则字面量**（`const NAME_RE = /^…/;`）：`test-book-shape-closure.mjs` 的
 * `anchoredRegexNames()` 只认这种形状，改成 `new RegExp(…)` 会让 B4 的全表闭包判成「表停在旧世界」。
 * 两个捕捉组给两代名字各留一个（新名章号由 {@link deliverableChapterNo} 取）。
 */
const NUMBERED_CHAPTER_FILE_RE = /^(?:工作区\/chapter-(\d{2,})\.md|书稿\/第(\d{2,})章\.md)$/;

/**
 * 章号 → 章节正文的**书夹相对路径**（两位序号是产物契约）。
 *
 * 收编前这个形状以模板串手抄了 20 余处（客户端两份逐字相同的本地 `chapterRel` ＋ 两处内联模板
 * ＋ 服务端各处）——契约没有单点，改章号位数/改路径格式要改一屏。这与上面那条识别正则同居：
 * **写侧**是这一对函数，**读侧**是 `NUMBERED_CHAPTER_FILE_RE` 与 `productOpenMode`。
 *
 * ⚠️ **一定要先分清自己要的是哪一种形状**：
 *   - 要**书夹相对路径**（前端拿它去读产物、账本 `data.path` 记它）→ `chapterRel`
 *   - 要**基名**（服务端 `workFile` / `writeWork` 收的是基名）→ `chapterName`
 *
 *   给一个产出基名的调用点塞 `chapterRel`，会一路拼成 `工作区/工作区/chapter-01.md`——真的把文件
 *   写坏或读坏。仓里产出基名的生产点有一半以上（引擎的 `chapterArtifacts` 源头、三个归档循环、
 *   数已有章数、读范例章实测……），所以这两个出口必须同时存在、且各自说清自己是什么。
 *
 * @param {number|string} n - 章号（1 起）。
 * @returns {string} 形如 `工作区/chapter-01.md`。
 */
export function chapterRel(n, contract = "new") {
	return contract === "legacy"
		? `${WORK_DIR_NAME}/${chapterName(n, "legacy")}`
		: `${DELIVERABLE_DIR_NAME}/第${String(n).padStart(2, "0")}章.md`;
}

/**
 * 与 {@link chapterRel} **同一份契约**的基名形（`chapter-NN.md`）。
 * 两者恒满足 `chapterRel(n) === "工作区/" + chapterName(n)`。
 *
 * ⚠️ 见 {@link chapterRel} 的注记：给要基名的调用点用这一个，给要相对路径的用那一个。
 * 产物路径是**机器身份词**（`GLOSSARY.md`「界面用词表」判定线：文件名、产物路径一个字不改）——
 * 改这一对＝改契约。
 *
 * @param {number|string} n - 章号（1 起）。
 * @returns {string} 形如 `chapter-01.md`。
 */
export function chapterName(n, contract = "new") {
	if (contract === "legacy") {
		// 老名的形状只在 `LEGACY_FILE_RELS` 那一行（`工作区/chapter-NN.md`）——这里换掉占位 `NN`，
		// ⛔ 不另写一份 `chapter-${…}` 模板（那是第二份旧名量法，改表时只改得动一半）。
		return LEGACY_NUMBERED_CHAPTER_REL.split("/").pop().replace("NN", String(n).padStart(2, "0"));
	}
	return `第${String(n).padStart(2, "0")}章.md`;
}

/** 前言的书夹相对路径（新 `书稿/前言.md`；老契约 `工作区/preface.md`）——按签名分叉。 */
export function prefaceRel(contract = "new") {
	return contract === "legacy" ? legacyRelOfNew(DELIVERABLE_PREFACE_REL) : DELIVERABLE_PREFACE_REL;
}

/** 知识结构的书夹相对路径（新 `书稿/知识结构.md`；老契约 `工作区/知识结构.md`）。 */
export function knowledgeRel(contract = "new") {
	return contract === "legacy" ? legacyRelOfNew(DELIVERABLE_KNOWLEDGE_REL) : DELIVERABLE_KNOWLEDGE_REL;
}

/** 章节安排的书夹相对路径（新 `工作区/outline.json`；老契约 `工作区/outline.md`）。 */
export function outlineRel(contract = "new") {
	return contract === "legacy" ? legacyRelOfNew(OUTLINE_JSON_REL) : OUTLINE_JSON_REL;
}

/**
 * 动态成品名的书夹相对路径（`书稿/<书名>.md`；ADR-0056 决策 3）。
 *
 * 名字**唯一来源**是 `书.json` 的 `name`，过 {@link sanitizeFolderName}；⛔ 不新增「冻结文件名」字段。
 * ⚠️ 老契约**不走这里**：老书的成品永远是 `工作区/book.md`，与书名无关（决策 4）。
 *
 * @param {string} name 书名
 * @returns {string} 形如 `书稿/我的书.md`
 */
export function deliverableBookRel(name) {
	return `${DELIVERABLE_DIR_NAME}/${sanitizeFolderName(name)}.md`;
}

/**
 * 章审计记录（`工作区/audit-NN.md`）的**书夹相对路径**——与 {@link chapterRel} 同一套两位序号契约。
 *
 * ⚠️ **为什么补这一对出口**：派单要按章把审计落盘点交给
 * 子代理（「你的审计记录（你自己落盘）：`工作区/audit-NN.md`」），而这条路径此前**没有出口**——
 * 盘上有五处各自手拼 `audit-${String(n).padStart(2, '0')}.md`（`engine.js` 的 `chapterArtifacts`、
 * `workflow.js` 的过程图谱、`chapters.js` 的验货、`ui/gold-table.js`、本模块的调用方）。
 * 五处各拼一份＝改序号位数要改五处，而这是**产物契约**（改名＝改契约）。
 *
 * ⚠️ **我这条例外没有全收**（复核 findings ⑥ 之后逐一核过，`grep -n 'audit-${' src/` 现在只剩
 * 本函数的定义处与上面那张清单行的模板形）：**识别**正则不是构造——`engine.js` 的
 * `/^audit-\d+\.(md|json)$/` 与 `workflow.js` 的 `/^audit-(\d+)\.md$/`、`/^工作区\/audit-(\d{2})\.md$/`
 * 那几条（`exec`／`test`，且比构造面宽：`.json` 也认，抄成一个构造反倒更窄）；`ui/*` 那几处
 * 只出现在注释里；`cross-audit.js` 的 `CROSS_AUDIT_REPORT_REL` 与 `engine.js` 的两条
 * `references/…` 资源 rel 属**别的族**（跨章审计 / 方法论规范行），本函数不管。
 *
 * @param {number|string} n 章号（1 起）
 * @returns {string} 形如 `工作区/audit-01.md`
 */
export function auditRel(n) {
	return `工作区/${auditName(n)}`;
}

/**
 * 与 {@link auditRel} **同一份契约**的基名形（`audit-NN.md`）——喂 `workFile` / `writeWork`
 * 那一族要基名（它们自己拼 `工作区/`），喂相对路径会拼成 `工作区/工作区/audit-01.md`。
 *
 * @param {number|string} n 章号（1 起）
 * @returns {string} 形如 `audit-01.md`
 */
export function auditName(n) {
	return `audit-${String(n).padStart(2, "0")}.md`;
}

// ── 章正文分片（机器成为章正文的唯一写者）────────────
//
// 病（2026-10-03 真机走查 A10）：主笔把一章**拆两半派**给两个执笔小助手，两个写者写**同一个**
// `工作区/chapter-08.md`——零互斥、零合并，谁后落盘谁说了算（后半段的助手报「已落盘、前半段未改动
// 一字」的时间早于前半段报「已落盘 455 行」）。盘上那次没丢字，兜住它的是**主 AI 事后自己读全章补齐**，
// 不是任何机制。裁决（2026-10-06）走的不是「加一把锁」（仓里没有可加的锁，加也锁不住
// 别人的写工具），而是**换协议**：子助手**只落分片**，章正文 `工作区/chapter-NN.md` **由机器拼**。
//
// 与 `chapterRel`／`chapterName` 同一套纪律：**两个出口（相对路径／基名）各自说清自己是什么**，
// 而拼绝对路径时基名接在 `paths.chapterShardDir()` 底下（它**不在工作区根**，同细目那一族）。

/** 章正文分片目录的**书夹相对**形状（`工作区/分片`）——相对路径出口与 `paths.chapterShardDir()` 同源的另一半。 */
export const CHAPTER_SHARD_DIR_REL = `${WORK_DIR_NAME}/${CHAPTER_SHARD_DIR_NAME}`;

/**
 * 章号 ＋ 分片号 → 该分片（`工作区/分片/chapter-NN-MM.md`）的**基名**（`chapter-NN-MM.md`）。
 *
 * ⚠️ 两个序号都是**两位补零的产物契约**（与正文那一族同款：`chapterRel(100)` 是「至少两位」）。
 * `MM` 从 `01` 起、**一路一个号**：主笔把一章拆成 N 路（含只派一路那一种）时，每一路拿自己的号写
 * 自己的分片，**谁也不碰别人的分片**；机器按 `MM` 升序拼成章正文。
 *
 * @param {number|string} n 章号（1 起）
 * @param {number|string} m 分片号（1 起）
 * @returns {string} 形如 `chapter-01-02.md`
 */
export function chapterShardName(n, m) {
	return `chapter-${String(n).padStart(2, "0")}-${String(m).padStart(2, "0")}.md`;
}

/**
 * 与 {@link chapterShardName} **同一份契约**的书夹相对路径形（`工作区/分片/chapter-NN-MM.md`）。
 * 两者恒满足 `chapterShardRel(n, m) === CHAPTER_SHARD_DIR_REL + "/" + chapterShardName(n, m)`。
 *
 * @param {number|string} n 章号（1 起）
 * @param {number|string} m 分片号（1 起）
 * @returns {string}
 */
export function chapterShardRel(n, m) {
	return `${CHAPTER_SHARD_DIR_REL}/${chapterShardName(n, m)}`;
}

/**
 * 分片基名 → `{n, m}`；**不是分片名时返回 `null`**。
 *
 * ⚠️ **判据的形状从 {@link chapterShardName} 现算**，不在这里手写第二份正则：
 * 「生产者按新名写、认领归档的判据还认旧名」是本仓已经栽过一次的形状（当时的探查重做归档正则），
 * 而改一次分片命名只该改一处。防空跑：`chapterShardName(n, m)` 哪天不再按那个形状拼，
 * 这里算出来的正则也跟着变（`test-artifact-path.mjs` 对这一点有反证）。
 *
 * ⚠️ **识别面比 {@link chapterShardName} 产出面宽一格**（有意，写在判据注释里）：两个序号位都是
 * `\d+`（一位以上）而不是「恰好两位」——写者少补一个零（`chapter-2-1.md`）照样被认出来、被拼进正文，
 * 而不是静默判成「一片分片都没有」。窄的那一侧（补零位数的契约）由
 * `test-artifact-path.mjs` 的**字面量**断言钉住，不靠这里。
 *
 * @param {string} name 分片基名（如 `chapter-01-02.md`）
 * @returns {{n: number, m: number}|null}
 */
export function parseChapterShardName(name) {
	const match = CHAPTER_SHARD_NAME_RE.exec(String(name ?? ""));
	if (match === null) return null;
	return { n: Number(match[1]), m: Number(match[2]) };
}

/** 由 {@link chapterShardName} 的**字面量样本**算出来的识别正则（形状只此一份）。 */
const CHAPTER_SHARD_NAME_RE = (() => {
	// 样本取 `chapter-00-00.md`：两个序号位各是一个「全 0」的两位组，逐个换成捕捕获组 `(\d+)` 即可。
	// 先把正则元字符全部转义（`.` 是这里唯一一个），再按序替换两个序号位。
	const escaped = escapeRegExpLiteral(chapterShardName(0, 0));
	const placeholders = escaped.split("00");
	// ⚠️ 形状变了（不再是「恰好两个独立的两位序号位」）时返回一个**永不匹配**的正则，而不是猜一种新形状：
	// 猜错的后果是「生产者按新名写、机器按旧名认」——那正是本函数要防的那种静默失配。永不匹配会让
	// 「一片分片都没有」当场响出来（机器拒收），比静默认错强。
	if (placeholders.length !== 3) return /$^/u;
	return new RegExp(`^${placeholders[0]}(\\d+)${placeholders[1]}(\\d+)${placeholders[2]}$`, "u");
})();

// ── 精读派发（那一轮落的形状 ＋ 那一轮收编落盘路径）──────────────────────────────
//
// 一个精读小助手只读**一份**材料，落下两件按材料分号的产物；主笔只合并这些分片。
// 与 `chapterRel`／`chapterName` 同一套纪律：**两个出口（相对路径／基名）各自说清自己是什么**。
//
// ⚠️ **那一轮改了落盘目录，所以两个出口的关系式也变了**（ticket 11 · ADR-0031 决策 1）：
// 细目从工作区根搬进了 `工作区/细目/`，于是恒等式由 `readingRel(n) === "工作区/" + readingName(n)`
// 变成 **`readingRel(n) === \`${WORK_DIR_NAME}/${DETAIL_DIR_NAME}/\` + readingName(n)`**——
// 段名由两个常量拼出来，别处不写第二份（`paths.detailDir()` 是绝对路径那一半的出口）。
// ⚠️ **给 `workFile`／`writeWork` 的是基名，而基名带目录就不再是基名了**：细目落在子目录里，
// 所以拼绝对路径一律走 `join(paths.detailDir(id), readingName(n))`，
// 喂 `workFile(project, readingName(n))` 会拼出 `工作区/精读-01.md`（工作区根，不是细目目录）——
// 那正是本段开头警告过的「给错出口真把文件写坏」。
/** 细目目录的**书夹相对**形状（`工作区/细目`）——相对路径出口与 `paths.detailDir()` 同源的另一半。 */
export const DETAIL_DIR_REL = `${WORK_DIR_NAME}/${DETAIL_DIR_NAME}`;
/** 报告目录的**书夹相对**形状（`工作区/报告`）。 */
export const REPORT_DIR_REL = `${WORK_DIR_NAME}/${REPORT_DIR_NAME}`;

/** 材料在「转换完成」清单里的序号（1 基，两位补零）→ 精读细目（`工作区/细目/精读-NN.md`）书夹相对路径。 */
export function readingRel(n) {
	return `${DETAIL_DIR_REL}/${readingName(n)}`;
}

/** 与 {@link readingRel} 同一份契约的基名形（`精读-NN.md`）——拼绝对路径时它接在 `paths.detailDir()` 底下。 */
export function readingName(n) {
	return `精读-${String(n).padStart(2, "0")}.md`;
}

/** 材料序号 → 知识地图分片（`工作区/knowledge-map-NN.json`）书夹相对路径。 */
export function knowledgeShardRel(n) {
	return `${WORK_DIR_NAME}/knowledge-map-${String(n).padStart(2, "0")}.json`;
}

/** 与 {@link knowledgeShardRel} 同一份契约的基名形（`knowledge-map-NN.json`）。 */
export function knowledgeShardName(n) {
	return `knowledge-map-${String(n).padStart(2, "0")}.json`;
}

/**
 * `meta.sources` 里**转换完成**那几份，**连同它们的序号**（1 基，按原顺序）——
 * 「几路精读」的**唯一算法**，序号与材料**成对产出**。
 *
 * ⚠️ 为什么序号与条目要**成对**而不是分开两个函数（那一轮尾账 · code-review S1）：
 * 分开就会退回「`n` 从这里数、`file/role/md` 从那里按 `sources[i]` **位置**对齐」——
 * 位置对齐只在两处过滤口径恰好相同时成立，而那正是注释自称「口径只此一份」却**实际有两处**
 * 的那种形状（`buildStageBrief` 的 explore 支曾私滤一遍 `convertedState(...) === 'ok'`）。
 * 成对产出之后，「第 n 路精读是哪一份材料」由**这一份**说了算，那个洞不复存在。
 *
 * 零份转换完成 ⇒ 空数组（新材料没转好时不许拿旧分片顶账）。
 *
 * @param {unknown} sources `meta.sources`
 * @returns {{n: number, source: object}[]} 如 `[{n: 1, source: {…}}, {n: 2, source: {…}}]`
 */
export function okMaterialShards(sources) {
	if (!Array.isArray(sources)) return [];
	const out = [];
	for (const source of sources) if (convertedState(source) === "ok") out.push({ n: out.length + 1, source });
	return out;
}

/**
 * 「几路精读」的序号们——**只此一份**口径的下半截。
 * 判定条件取自 {@link okMaterialShards}（本函数是它的薄包装，不另写一遍 `convertedState` 比较）。
 *
 * `buildStageBrief` 的 explore 支（`brief.parallelReads[].n`）与 `stage-submit(explore)` 的验货
 * **都从这里取**；而 `brief.materials` 那几条 `file/role/md` 取自**同一个** `okMaterialShards()`
 * 的配对条目——两处各数一遍的话，一处按 `converted === true` 过滤、另一处把 `'ok'` 漏掉，
 * 主笔交了 3 片而机器要 4 片——那种 400 谁都看不懂。
 *
 * @param {unknown} sources `meta.sources`
 * @returns {number[]} 如 `[1, 2, 3]`
 */
export function okMaterialNumbers(sources) {
	return okMaterialShards(sources).map((shard) => shard.n);
}

// ── 材料判定（探查段开头那一趟书级判定）────────────────────
//
// 病：`role` 是**上传那一刻**由文件名猜出来的三层产物（`guessRoleFromName` → AI 识别 → 用户手改），
// 而「哪一份在冲突时更权威」这种**跨材料**判断在上传那一刻无处可做。口径（那一轮收口记录里的
// `## Answer` §1／§2，见 git 历史）把 `role` 的唯一住处改成
// **判定产物** `工作区/材料判定.json`——它由探查段开头那一趟**书级材料判定**（派发档
// `material-survey`）产出，`num` 对齐 {@link okMaterialShards} 的序号（与分片／细目／档位同一份口径），
// `role ∈ {@link ROLES}`，`basis` 是人读的一行而**机器不验它**。
//
// 机器在这一趟里只做**两个纯机械动作**（本段就是那两件的唯一出处，别处不另写一份抽法）：
//   ① 每份转换稿的**开头 N 字符**（{@link MATERIAL_SURVEY_HEAD_CHARS}，与 `maxConcurrentSubagents`
//      同类的**登记常量**）；② `^#{1,6} ` 的**标题行清单**（{@link MATERIAL_SURVEY_HEADING_RE}）。
//   ⛔ 机器**不试图识别「目录」**——那是语义判断；抽不到标题行就**照实说**「这份没有可用的标题行」，
//   兜底＝开头片段 ＋ 路径（照实说是正常分支，不是异常）。
//
// ⚠️ **我的枚举面比现实窄在哪里**（{@link materialJudgmentProblems} 的注释里逐条写）：
// 这一段只出**常量与纯函数**，「盘上那份文件读不读得出来」那半归调用点（`exploreArtifactProblems`）。

/**
 * 抽片段旋钮之一：每份转换稿给判定小助手的**开头 N 字符**。
 *
 * ⚠️ 初值 800 是**推荐初值**（口径来自那一轮的 §1），不是量出来的最优值：判定小助手拿不准时
 * 自己按派单里给的路径再读该份的前 M 行——所以这个数只决定「第一眼看到多少」。
 * ⚠️ `MATERIAL_JUDGMENT_NAME`／`MATERIAL_JUDGMENT_REL` 两个常量住在本文件顶部（那张产物族表
 * 在模块初始化时就要拼它的路径，`const` 的 TDZ 不许它们留在这里）——判定口径本身仍在这一节。
 */
export const MATERIAL_SURVEY_HEAD_CHARS = 800;

/**
 * 抽片段旋钮之二：**标题行**的判据（`^#{1,6} `，行首一到六级标题 ＋ 一个空格）。
 *
 * ⚠️ 它只认这一种写法：真实转换稿里标题行的**保有率未核**（本机 `~/.dsh/textbook/projects`
 * 下 0 个 `full.md`，仓里夹具不是真实转换稿）⇒ 抽不到**不是**异常，是正常分支（照实说）。
 * 锚 `^`（行首）是要的：正文里出现的 `# 标签` 之类不该被当成标题。
 */
export const MATERIAL_SURVEY_HEADING_RE = /^#{1,6} /u;

/**
 * 机器给判定小助手抽的**读物**（纯函数：一份转换稿正文 → 开头片段 ＋ 标题行清单）。
 *
 * 派的单里还要给**路径**（那是调用点的事，见 `engine.materialSurveyInput`）——这个函数不碰盘。
 *
 * @param {unknown} text 转换稿正文
 * @param {number} [headChars] 开头取多少字符（默认 {@link MATERIAL_SURVEY_HEAD_CHARS}）
 * @returns {{head: string, headings: string[]}} `headings` 为空数组＝**这份没有可用的标题行**（照实说）
 */
export function materialSurveyReadings(text, headChars = MATERIAL_SURVEY_HEAD_CHARS) {
	const raw = String(text ?? "");
	const size = Number.isSafeInteger(headChars) && headChars >= 0 ? headChars : MATERIAL_SURVEY_HEAD_CHARS;
	const headings = [];
	for (const line of raw.split(/\r?\n/u)) {
		if (MATERIAL_SURVEY_HEADING_RE.test(line)) headings.push(line.replace(/\s+$/u, ""));
	}
	return { head: raw.slice(0, size), headings };
}

/** 判定产物里那一行行「材料」条目（拿不出这个数组时返回 null——判据据此点名「产物读不出」）。 */
function materialJudgmentRows(judgment) {
	if (judgment === null || typeof judgment !== "object" || Array.isArray(judgment)) return null;
	return Array.isArray(judgment.materials) ? judgment.materials : null;
}

/**
 * **那一条硬闸**（单点判据：交工／置态／放行三处共用，⛔ 不另开第二份「相似的量法」）。
 *
 * 断三件：判定产物**在场**（调用点读盘，拿不到就传 `null`）＋ **逐份覆盖** `converted === 'ok'`
 * 的源（`num` 对得上）＋ 每一条的 `role ∈ {@link ROLES}`（⛔ 不新造角色词）。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里（`AGENTS.md` 窄处纪律）
 *
 * ① **只验「每份 `ok` 源有一条、且 `role` 是合法枚举值」**——不验 `basis` 写没写、不验判定**对不对**
 *    （「这份到底是教材还是讲义」是真机层，ADR-0005）。写了合法 `role` 而判错，这道闸照样绿。
 * ② **零源书**（`okMaterialNumbers` 为空）**不要求**这份产物——凭空要一份不存在的东西就是
 *    「判据比现实严」（零源旧书没有材料，也就没有角色可判）。
 * ③ ~~**演示书**没有这条来源~~ ——⚠️ **这一条已作废**（那几轮）：演示支现在
 *    真产这份判定产物、也真产分片与细目，`exploreArtifactProblems` 里**一处 demo 分叉都没有了**
 *    ⇒ 这道闸对演示书**照跑、照过**。留这一行是让下一个人看到「这里曾经有一条演示豁免、它去哪了」，
 *    对应的两条登记（`material-judgment`／`explore-artifact-shards`）都已在 `src/demo-exemptions.js` 里 `closed`。
 * ④ 闸读的是**盘上那一份文件**（调用点读一次、原样传进来）——那一轮的 §1「允许在探查段内改写」
 *    意味着改过后按改后的算，那不是漏洞。
 * ⑤ **只验覆盖方向**：判定产物里多出来的号（如某份没转成的源也写了一条）**不点名**——
 *    它没有分片，并进合并件那条路按分片号取，多出来的号影响不到任何下游读数。
 *
 * @param {unknown} sources `meta.sources`
 * @param {unknown} judgment 盘上那份 `工作区/材料判定.json` 解析出来的对象；**读不出就传 `null`**
 * @returns {string[]} 逐条点名的问题（空数组＝站得住）
 */
export function materialJudgmentProblems(sources, judgment) {
	const wants = okMaterialNumbers(sources);
	// ② 零源书：没有材料就没有角色可判，凭空要一份不存在的产物就是判据比现实严。
	if (wants.length === 0) return [];
	const rows = materialJudgmentRows(judgment);
	if (rows === null) {
		return [
			`材料判定产物不在或读不出：${MATERIAL_JUDGMENT_REL} 要是 {"materials":[{"num":1,"role":"…","basis":"…"}]} 的严格 JSON 对象`
			+ `——本次有 ${wants.length} 份转换完成的源，角色由探查段开头那一趟书级材料判定（派发档 material-survey）产出。`,
		];
	}
	const byNum = new Map();
	for (const row of rows) {
		if (isPlainObject(row) && Number.isSafeInteger(row.num)) {
			byNum.set(row.num, row);
		}
	}
	const problems = [];
	for (const n of wants) {
		const row = byNum.get(n);
		if (row === undefined) {
			problems.push(`材料判定里没有第 ${n} 号源——${MATERIAL_JUDGMENT_REL} 要**逐份覆盖**转换完成的源（num 与分片／细目／档位同一份口径）`);
			continue;
		}
		if (!ROLES.includes(row.role)) {
			problems.push(`材料判定的第 ${n} 号源 role 是 ${JSON.stringify(row.role ?? null)}，不在 ROLES 五分类里（${ROLES.join("／")}）`);
		}
	}
	return problems;
}

/**
 * 判定产物 → `num → {role, basis?}` 的表（**机器并进合并件**用的那一份，与那条硬闸读的是同一份产物）。
 *
 * 只收「`num` 是安全整数**且** `role ∈ {@link ROLES}`」的行——非法值当场落空，
 * 于是 {@link expectedKnowledgeMap} 那一边**缺就是缺**：没有这一号就**不长出**这两个键
 * （⛔ 不注空串、⛔ 不回落「学生用书」）。
 *
 * ⚠️ **那一轮把这一格的值从 `role` 字符串扩成 `{role, basis?}`**：探查确认卡的
 * 材料行要显示「角色：〈分类〉＋依据」（那一轮的 §8 逐字「借已有的 `materials[]` 自然显示」），
 * 而 `basis` 与 `role` 住在**同一份判定产物**的同一行里 ⇒ 一起并进 `materials[]`，
 * ⛔ 不新开第二个输入、⛔ 不另读一遍盘（「同一份输入」是这一段自己的纪律）。
 * `basis` 缺席／不是非空字符串时**这一键不并**（机器不验它写没写，见 {@link materialJudgmentProblems} 窄处①）。
 *
 * ⚠️ 这里与 {@link materialJudgmentProblems} 是**两个方向**、不是两份量法：判据点名「缺了谁／哪条非法」，
 * 这张表只回答「能并进合并件的是哪些」。同一条非法行在两边都到不了合并件（判据会先拒交）。
 *
 * @param {unknown} judgment 盘上那份判定产物（读不出时传 `null`）
 * @returns {Map<number, {role: string, basis?: string}>} 序号 → 角色（＋有的话，那句人读依据）
 */
export function materialRoleTable(judgment) {
	const table = new Map();
	for (const row of materialJudgmentRows(judgment) ?? []) {
		if (row === null || typeof row !== "object" || Array.isArray(row)) continue;
		if (!Number.isSafeInteger(row.num)) continue;
		if (!ROLES.includes(row.role)) continue;
		const basis = typeof row.basis === "string" && row.basis.trim() !== "" ? row.basis.trim() : null;
		table.set(row.num, basis === null ? { role: row.role } : { role: row.role, basis });
	}
	return table;
}

// ── 探查交工必做项（那一轮 · pipeline-wiring-gaps）──────────────────────────────
//
// 病：探查交工只验「explore.md 非空 ＋ 两个数组非空」，方法论文档
// （`resources/references/source-material.md` §二第一层）点名的必做产物——源文件简码表、
// 真相校准、全书通用锚点——机器一个都不看；章节建议的章数当时写在交办里也从不被查
// （2026-10-27 起上下限都取消，见下面 `CHAPTER_COUNT_POLICY_TEXT`，那一句才是今天的判据面）。
//
// ⚠️ **这里的五个词是「任务说明 ↔ 机器验」共用的唯一一份词表**：
// `buildStageBrief` 的 explore 支把 `required` 里那几个词**逐字**写进交办（并要求小节名原样含这些词），
// `stage-submit(explore)` 的验货按**同一些词**在 explore.md 里找——两边各写一份词表就会漂，
// 漂了之后 AI 按交办写的、机器按自己的找，交工永远 400。改词只改这里。
//
// ⚠️ **我的枚举面比现实窄在哪里**（窄处纪律）：
// ① 机器按「explore.md 里逐字含这个词」判在场——它验的是**词**不是**义**：AI 写了同义的另一套词
//    （如「简码表」少了「源文件」前缀）会被误判缺席。收窄的补法恰好是本票的另一半：交办明说
//    「小节名逐字含这些词」，把枚举面从「AI 会怎么写」收成「交办让它怎么写」——语义对不对
//    （真翻了源没有、锚点是不是真的跨章共享）仍是真机层，机器不冒充。
// ② 档位判据枚举的触发条件只有「份数 ≥4」与「任一源角色为考纲」两条；方法论原文的「或有 syllabus
//    的认证类」在 dsh 形态只落到「考纲」这一个角色上（七分类的角色词对 dsh 不是取值来源，见
//    source-material.md §一）。师生合版的「教师用书独有内容粗比对」**有意不进**这份枚举——
//    票面点名的机器判据只有三项基线 ＋ 完整版两加项，粗比对留在方法学层（人看）。
export const EXPLORE_ITEM_CODE_TABLE = "源文件简码表";
export const EXPLORE_ITEM_TRUTH_CALIBRATION = "真相校准";
export const EXPLORE_ITEM_COMMON_ANCHORS = "全书通用锚点";
export const EXPLORE_ITEM_PER_SOURCE_STRUCTURE = "每源结构探查";
export const EXPLORE_ITEM_TRAP_FORECAST = "高频陷阱预判";

/**
 * 师生合版独有内容比对的小节名（source-material.md §三：比对结果写入源材料索引第一层的
 * 「教师用书独有内容」小节，供 Phase 3 设计板块语法时取用）。
 *
 * ⚠️ **有意不在** {@link exploreDepthTier} 的 `required` 里（当时的裁决：粗比对留在方法学层，
 * 机器不因缺它拒交）。⚠️ 从那一轮起探查确认卡**不再单列**这一节的折叠块
 * （spec §2.3 第 8 行：那一块删了）——内容仍在那份「读材料报告」的全文里，随报告一起读；
 * 界面侧因此**没有**第二个解析器（原先那个提取器随块退役）。词面仍留在这里，因为它是
 * AI 写报告那一侧的体例登记（source-material.md §三），不因界面换了读法而改名。
 */
export const EXPLORE_TEACHER_UNIQUE_SECTION = "教师用书独有内容";

/**
 * 全书章数政策（**唯一一份**；`ADR-0067` 在 2026-10-27 裁决之上加的窄层）。
 *
 * 2026-10-27 维护者裁决逐字：「章节：上限不再限制。」「章数允许只出一章，这是我做知识点图的目的之一。」
 * ⇒ 上下限都不判：交 1 章也算合格交付，不设「建议区间」。
 * `ADR-0067`（2026-12-12）**只加一条**：大纲的章数／卷结构**必须等于第 3 关拍板值**
 * （拍板 11 章、大纲摊成 28 章 ⇒ 400）。1 章仍可交、仍不设上下限——取代的是「只记读数、不拒收」，
 * 不是「章数自由」。
 *
 * 交办说明、工具说明与交工文案都引用这一句，⛔ 不各写一份旧区间；也⛔ 不新造「建议区间」的软读数
 * 去顶替硬闸（那就等于把闸换个名字留着）。
 */
export const CHAPTER_COUNT_POLICY_TEXT = "章数随拍板：1 章也可交付、不设上下限，但大纲章数必须等于架构拍板值";

/**
 * 站 6 拍板的**卷结构**（`values.volumes`）形状与无缝覆盖判据（空数组＝站得住）。
 *
 * 形状（`ADR-0067` 决策 3）：`[{name, from, to}]`，`from`／`to` 是 1 基章号、
 * 依次**无缝覆盖 1..N**（`from` 接上一卷的 `to + 1`，最后一卷的 `to === N`），卷名非空且不重。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：只认这一种 `{name,from,to}` 的平表；一卷拆成两个不相邻区间、
 * 卷里再套部（两级）、用中文数字写章号都不在枚举面内——它们会落在「from 必须接上一卷」或
 * 「to 必须是正整数」那一格。判的是**结构**，不是「这个卷名分得好不好」。
 *
 * @param {unknown} volumes 站 6 拍板的 `values.volumes`
 * @param {unknown} chapters 站 6 拍板的 `values.chapters`（正整数）
 * @returns {string[]} 逐条点名的问题（空数组＝站得住）
 */
export function volumeStructureProblems(volumes, chapters) {
	const problems = [];
	const total = Number(chapters);
	if (!Number.isSafeInteger(total) || total < 1) {
		return [`卷结构要按拍板章数算：chapters 必须是正整数（实为 ${JSON.stringify(chapters)}）`];
	}
	if (!Array.isArray(volumes) || volumes.length === 0) {
		return [`values.volumes 必须是非空数组（形如 [{name:"上卷", from:1, to:3}, …]，无缝覆盖 1..${total}；实为 ${volumes === null ? "null" : typeof volumes}）`];
	}
	const names = new Set();
	let expected = 1;
	volumes.forEach((volume, at) => {
		const where = `第 ${at + 1} 卷`;
		if (!isPlainObject(volume)) {
			problems.push(`${where} 不是对象（形如 {name, from, to}）`);
			return;
		}
		const name = typeof volume.name === "string" ? volume.name.trim() : "";
		if (name === "") problems.push(`${where} 缺 name（非空字符串，写给人看的分区名）`);
		else if (names.has(name)) problems.push(`${where} 的卷名「${name}」重复——一卷一个名字，别用重名把一段拆成两卷`);
		else names.add(name);
		const from = Number(volume.from);
		const to = Number(volume.to);
		if (!Number.isSafeInteger(from) || from < 1) problems.push(`${where} 的 from 必须是 1 基章号（正整数；实为 ${JSON.stringify(volume.from)}）`);
		if (!Number.isSafeInteger(to) || to < 1) problems.push(`${where} 的 to 必须是 1 基章号（正整数；实为 ${JSON.stringify(volume.to)}）`);
		if (Number.isSafeInteger(from) && from !== expected) {
			problems.push(`${where} 的 from 必须是 ${expected}（要从上一卷的 to＋1 接上，无缝覆盖 1..${total}；实为 ${from}）`);
		}
		if (Number.isSafeInteger(from) && Number.isSafeInteger(to) && to < from) {
			problems.push(`${where} 的 to 不能小于 from（实为 ${from}..${to}）`);
		}
		if (Number.isSafeInteger(to) && to > total) {
			problems.push(`${where} 的 to 是 ${to}，超过了拍板章数 ${total}`);
		}
		if (Number.isSafeInteger(to)) expected = Math.max(expected, to + 1);
	});
	if (expected !== total + 1) {
		problems.push(`卷结构没有无缝覆盖 1..${total}（最后一卷的 to 应是 ${total}，实为 ${expected - 1}）`);
	}
	return problems;
}

/**
 * 第 N 章落在哪一卷（卷结构没覆盖到／形状坏 ⇒ `null`，调用方按「对不上」报）。
 *
 * @param {unknown} volumes `values.volumes`
 * @param {number} chapterNo 1 基章号
 * @returns {string|null} 卷名（原样 trim）
 */
export function volumeNameOf(volumes, chapterNo) {
	const n = Number(chapterNo);
	if (!Number.isSafeInteger(n) || n < 1) return null;
	for (const volume of Array.isArray(volumes) ? volumes : []) {
		if (!isPlainObject(volume)) continue;
		const from = Number(volume.from);
		const to = Number(volume.to);
		if (!Number.isSafeInteger(from) || !Number.isSafeInteger(to)) continue;
		if (n >= from && n <= to) {
			const name = typeof volume.name === "string" ? volume.name.trim() : "";
			return name === "" ? null : name;
		}
	}
	return null;
}

/**
 * 考纲角色词（dsh 五分类，`ROLES` 里那一个）——它在**声明面**里在场即升「完整版」档
 * （source-material.md §二三档）。
 *
 * ⚠️ 从那一轮起它是**声明面**的判据词：升档看的是 {@link exploreDepthTier} 第二个
 * 输入里有没有它——那一份 role 集来自 `工作区/材料判定.json`（探查段开头那一趟书级材料判定），
 * ⛔ 不再是上传那一刻由文件名猜出来、存在 `meta.sources[].role` 上的那一层。
 */
export const SYLLABUS_ROLE = "考纲";

/**
 * 探查深度档与当次必做项——**任务说明与机器验共用的同一份算法**（当时的**两段式**）。
 *
 * 份数按 {@link okMaterialShards}（转换完成那几份）计，与分片/细目义务**同一份口径**：
 * 没转成的那几份不在探查面里，也不该把它们的必做项算到主笔头上。
 * 零份转换完成 ⇒ `required` 为空——**零源旧书**那一档，凭空要「源文件简码表」等于
 * 要一份不存在的东西（与同函数 explore 验货里「零片不要求 knowledgePoints」同一口径）。
 * ⚠️ **演示书不在这条零源路上**（那一轮③ 按盘上事实订正）：它的 `sources`
 * 是 1 份 `converted: 'ok'` 的占位源（`actions/patterns-ops.js` 的 `case 'demo-run'`），
 * 按本函数是「轻量档、三项必做」——旧措辞把两种前提混成一句，已改。
 *
 * ## 两个输入与**两段式**
 *
 *   第一输入 `sources`＝`meta.sources`（份数口径）；
 *   第二输入 `declaredRoles`＝**声明面**（`工作区/材料判定.json` 里那份 `role` 集，机器按 `num`
 *   收成表用的是 {@link materialRoleTable}）。档位怎么读它：
 *   · **写了第二个实参** ⇒ 只认它：`完整版` ＝ 份数 ≥4 **或** 声明里含 {@link SYLLABUS_ROLE}；
 *   · **不传第二输入** ⇒ 与此前**逐字同形**：退回源上那个历史字段 `meta.sources[].role`
 *     （兼容默认值，不是第二条量法）。⚠️ **生产三处调用点都不走这一路**：交办那一跳显式给 `[]`
 *     （那时判定产物还不存在 ⇒ 交办给的是**基线档**），置态／放行／交工三处由
 *     `engine.exploreArtifactProblems` 显式给**同一份**判定产物的 role 集
 *     ⇒ `meta.sources[].role` 在**生产判据面上零读取**（那八处读侧的改造归那一轮）。
 *   ⚠️ **允许不一致**：交办那一句「基线档」与交工那一刻实算的档**可以不一样**——不一致不是 bug，
 *   正是两段式的设计（交办那一刻判定还不存在；机器承诺的只是「交工时按你那份声明重算一遍再验」）。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里（`AGENTS.md` 窄处纪律）
 *
 *   ① **这是自证**：机器验的是「AI **自己声明的**角色推出来的档位」——**不是**「机器发现这真是考纲」。
 *      声明成考纲 ⇒ 按完整版验；声明错、整份不认，机器都照样按那份声明算（判定对不对是真机层，ADR-0005）。
 *   ② 升档只认 {@link SYLLABUS_ROLE} **这一个词**：方法论原文的「或有 syllabus 的认证类」在 dsh 形态
 *      只落到「考纲」这一个角色上（⛔ 不新造角色词，取值域就是 {@link ROLES}）。
 *   ③ 触发条件只有「份数 ≥4」与「声明里含考纲」两条：师生合版的「教师用书独有内容粗比对」**有意不进**
 *      这份枚举（当时的裁决，见 {@link EXPLORE_TEACHER_UNIQUE_SECTION} 的注释）。
 *   ④ 档位**改不了现实**：它只决定必做小节的**词**，机器只按小节名子串找在场
 *      （`engine.exploreArtifactProblems`）——小节里写没写真东西，本函数一个字都不看。
 *
 * @param {unknown} sources `meta.sources`
 * @param {readonly string[]} [declaredRoles] 声明面（材料判定给的 role 集）；**不传**＝沿用历史字段
 * @returns {{count: number, tier: "轻量"|"中量"|"完整版", required: string[]}}
 */
export function exploreDepthTier(sources, declaredRoles = []) {
	const shards = okMaterialShards(sources);
	const count = shards.length;
	const baseline = [
		EXPLORE_ITEM_CODE_TABLE,
		EXPLORE_ITEM_TRUTH_CALIBRATION,
		EXPLORE_ITEM_COMMON_ANCHORS,
	];
	if (count === 0) return { count, tier: "轻量", required: [] };
	// 声明面：调用点**写了第二个实参**就只认它（显式 `[]` ＝ 没有任何声明）；没写才走兼容默认值。
	const declared = arguments.length >= 2
		? (Array.isArray(declaredRoles) ? declaredRoles : [])
		: shards.map(({ source }) => source?.role);
	const isFull = count >= 4 || declared.includes(SYLLABUS_ROLE);
	if (!isFull) return { count, tier: count === 1 ? "轻量" : "中量", required: baseline };
	return {
		count,
		tier: "完整版",
		required: [...baseline, EXPLORE_ITEM_PER_SOURCE_STRUCTURE, EXPLORE_ITEM_TRAP_FORECAST],
	};
}

// ── 材料分量（standing）逐源表态的交工闸门（那一轮 · pipeline-wiring-gaps · ADR-0023）──
//
// 「这份材料在什么问题上说了算、在什么问题上不算数」由主笔 AI **逐源**写一句自然语言声明，
// 落各精读分片的 `materials[].standing`（结构化字段是**唯一出口**——gate/gold 两关读不到
// explore.md 散文；交办里散文那份「权威层级」要求已随本票退役，见 ADR-0023 决策 4）。
//
// 四条机器闸门（G1–G4），**判据与反例口径都在 standingGate 这一份里**，动作层（chapters.js
// 的 explore 分支）只接线：
// · G1 —— ≥2 份转换完成的源：每份材料都要有非空字符串 standing，缺了拒收。
// · G2 —— 单源豁免：只有一份转换完成的源时不要求 standing（最常见的单本教材，声明无信息量；
//   豁免写进了交办契约文本，不装作「每源必写」）。口径按**转换完成**的源数（与分片/细目/
//   探查档位同一份 `okMaterialShards`），不是登记的源数——没转成的那份没有分片、没有可挂
//   声明的 materials 条目。
// · G3 —— ≥2 份时 standing 去重后条数 == 源数，不满足**只记 hint 不拒交**：两份材料地位
//   确实可能相同，硬拦必假红。
// · G4 —— **声明为「真题」的源**（从那一轮起触发面＝合并件 `materials[].role`，
//   见下）：standing 必须非空、且显式写出有无配套答案与评分标准（去重那一半归 G3 的 hint）。
//   ⚠️ **机器只验「表态了没有」，不验「带没带」**：机器手上只有产物的形状，判定「带没带」是
//   判断不是判据——文件名启发式（「含答案的真题解析.pdf」假阳、答案在书末附录的假阴）双向都会错。
//   **这是能力上限**：这里验的是「答案/评分 字根出现在声明里」，语义真假归真机层（ADR-0005）与人工。
//
// ⚠️ **为什么按源配对而不按「km.materials 每项」盲扫**（判据声称的强度＝实现强度）：
// 盲扫在 materials 整个缺失（分片没写）时扫到零条、恒真——那正是「空转闸门」。按源配对后，
// 「缺整份条目」与「缺 standing」都咬得住。代价（窄处）：num 对不上号的多余条目不进射程
// ——那是分片内容问题，归抽查面，不是这道闸的活。

/** 真题角色词（dsh 五分类，`ROLES` 里那一个）——G4 的**触发词**（从那一轮起读的是
 * 合并件 `materials[].role`，不是 `meta.sources[].role`），与 `SYLLABUS_ROLE` 同一份登记面的另一个值。 */
export const REAL_EXAM_ROLE = "真题";

/**
 * G4 的表态字根：真题源的分量声明里必须出现其中之一，才算「显式表态了有无配套答案与评分标准」。
 * ⚠️ 只验**词在不在**（表态了没有），不验**事真不真**（带没带）——见上面 G4 那段能力上限。
 */
const ANSWER_STANCE_RE = /答案|评分/;

/**
 * 材料分量四条闸门（G1–G4）——**explore 交工验货的判据单点**。
 *
 * @param {unknown} sources `meta.sources`（配对与计数取自 {@link okMaterialShards}）
 * @param {unknown} materials 合并件/分片里的 `materials`（按 `materials[].num` 配到源）——
 *   ⚠️ 从那一轮起它**还是 G4 的触发面**（那一条的 `role` 由材料判定并进来）
 * @returns {{rejects: string[], hints: string[]}} rejects 非空 ⇒ 拒收（逐条可点名的 400 文案）；
 *   hints 是「放行但要告知」那一路（G3 去重不足）。
 */
export function standingGate(sources, materials) {
	const shards = okMaterialShards(sources);
	const count = shards.length;
	const rejects = [];
	const hints = [];
	if (count === 0) return { rejects, hints }; // 零源旧书没有材料（演示书有 1 份 converted:'ok' 的源，不走这一路）：与「零片不要求 knowledgePoints」同口径
	const mats = Array.isArray(materials) ? materials.filter((m) => isPlainObject(m)) : [];
	const numOf = (m) => {
		const x = Number(m?.num);
		return Number.isSafeInteger(x) ? x : null;
	};
	const materialOf = (n) => mats.find((m) => numOf(m) === n);
	const standingOf = (n) => {
		const m = materialOf(n);
		return typeof m?.standing === "string" ? m.standing.trim() : "";
	};
	// G1（含 G2 豁免）：≥2 份转换完成的源 ⇒ 逐源都要有一份非空 standing。
	// 单源不要求——单本教材的声明无信息量（豁免也写进了交办契约文本，见 explore outputs）。
	if (count >= 2) {
		const missing = shards
			.filter(({ n }) => standingOf(n) === "")
			.map(({ n, source }) => `第 ${n} 份材料（${source?.file ?? "?"}）`);
		if (missing.length > 0) {
			rejects.push(
				`${missing.join("、")}没有分量声明（standing）——多源书要逐源写一句「这份材料在什么问题上说了算、在什么问题上不算数」（落在各自分片 ${knowledgeShardRel("NN")} 的 materials[].standing）。`,
			);
		}
		// G3：去重后条数 == 源数只作 hint（两份材料地位确实可能相同，硬拦必假红）。
		// 有缺声明时拒收已经发生、hint 不再另发（chapters 只在无 rejects 时消费 hints）。
		if (missing.length === 0) {
			const distinct = new Set(shards.map(({ n }) => standingOf(n))).size;
			if (distinct !== count) {
				hints.push(
					`有材料写了同一句分量声明（去重后 ${distinct} 条 ≠ 源数 ${count}）——分量声明要逐源写「这份材料在什么问题上说了算」，两份一字不差的声明多半没逐源想过；两份材料地位确实可能相同，机器只提醒不拒收。`,
				);
			}
		}
	}
	// G4（真题源，单源也不豁免——豁免针对的是「单本教材声明无信息量」，真题的「有无答案」
	// 表态在哪都有信息量）：非空 ＋ 显式表态。去重那一半归 G3 的 hint，不在这里硬拦。
	// ── G4 的触发面：**合并件里那一句声明**─────────────────────────────
	// 那一轮已把材料判定判出来的 role 按 `num` 并进合并件 `materials[]`，于是 G4 与 G1／G3 读的是
	// **同一处盘上产物**——⛔ 不再读 `meta.sources[].role`（那一处从此不参与任何判据；那一轮改的是
	// 它的八处 UI 读侧，与本闸无关）。
	//
	// ⚠️ **我的枚举面比现实窄在哪里**（`AGENTS.md` 窄处纪律）：
	//   ① **这是自证**：真不真题由**合并件里那一句声明**说了算（声明来自 AI 自己写的那份材料判定）。
	//      `materials[]` 那一条没有 `role` 键／`role` 不是「真题」⇒ **这一份不进本闸的射程**：
	//      机器认不出「它其实是真题」，也不该装认得（判定对不对是真机层，ADR-0005）。
	//      ⇒ 本闸咬的是「**声明了是真题**却没表态有无配套答案」，不是「所有真题都表了态」。
	//   ② 只验**表态字根**在不在（`答案|评分`），不验「带没带」、不验答案在哪、够不够（见上一段）。
	//   ③ 配对按 `num`（与 G1／G3 同一份口径）：合并件里对不上号的条目**不进射程**——那是分片内容
	//      问题，归抽查面（同上面那段「为什么按源配对而不按 materials 每项盲扫」）。
	//   ④ 源上那个历史字段（`meta.sources[].role`）**一个字节都不看**：老书写着「真题」而判定没判成
	//      真题 ⇒ 不触发；判定判成真题而源上写着别的 ⇒ 照旧触发。
	for (const { n, source } of shards.filter(({ n }) => materialOf(n)?.role === REAL_EXAM_ROLE)) {
		const standing = standingOf(n);
		if (standing === "") {
			rejects.push(
				`第 ${n} 份材料（${source?.file ?? "?"}，角色「${REAL_EXAM_ROLE}」）没有分量声明（standing）——${REAL_EXAM_ROLE}源必须写，且要显式写明有无配套答案与评分标准（机器只验表态了没有；带没带以实际文件为准）。`,
			);
		} else if (!ANSWER_STANCE_RE.test(standing)) {
			rejects.push(
				`第 ${n} 份材料（${source?.file ?? "?"}，角色「${REAL_EXAM_ROLE}」）的分量声明没有显式表态「有无配套答案与评分标准」——写明有还是没有（如「自带答案与评分标准」或「无配套答案，仅题干」）。`,
			);
		}
	}
	return { rejects, hints };
}

// ── 终检五份分查（那一轮 · ADR-0030 决策 13 · ADR-0027）──────────────────────────
//
// 病是**只活在一次对话里**：终检那五份分报告在方法论文档里被逐字写死成「这一层不落盘」，
// 于是 5 份实测 0 份落盘、合计四万多字符的回灌没有任何实物可查。那一轮把它们接上落盘线。
//
// ⚠️ **报告人自落，不是协调员转写**（用户故事 26）：落盘者是**写那份报告的那个小助手**。
// 「产出 ≠ 改被审文件」——保住终检「只报告不改文件」那条铁律，
// 否则「自落」会被读成「顺手把书改了」，而那正是 §10.d 之外不许有的动作。
//
// 五路的**范围**取自 `resources/references/audit-and-testing.md` §10.a 的建议切法（按判据分、
// 不按章数分）；落盘点由这里**单一持有**（与 `paths.reportDir()` 同源），派发模板与
// 交办说明只**引**它，不各写一份文件名——`§九 回灌三件套`那张表里的「细目落盘点」列
// 与 §10.b 的正文都要跟着这一份走（`test-subagent-report-budget.mjs` 两边逐字对账）。

/**
 * 终检五路的范围与序号（**份数固定是五**——这不是配置项，是 ADR-0027 决策 1 的口径）。
 *
 * @type {ReadonlyArray<{n: number, scope: string}>}
 */
export const FINAL_AUDIT_SCOPES = Object.freeze([
	{ n: 1, scope: "成品完整与每章自查记录" },
	{ n: 2, scope: "AI 脚手架残留、练习与答案齐全" },
	{ n: 3, scope: "与已拍板设计一致" },
	{ n: 4, scope: "材料可追溯、引用矛盾" },
	{ n: 5, scope: "事实与跨章一致性" },
].map(Object.freeze));

// ⚠️ **文件名取机器词 `final`（分段键 `SEGMENT_PHASE.final`），不取「最后检查」也不取「终检」**
// （那一轮收尾 · 维护者裁决 2026-10-04）。
//
// 这三个词各有一半是对的，合起来才不打架：
// · `GLOSSARY.md`「界面用词表」判定线**④** 说 brief 任务说明是界面出口、要改；**⑤** 说
//   **文件名与产物路径是机器身份词、一个字不改**。所以「brief 里不许出现 `终检`」是真的，
//   「产物路径该用机器词」也是真的——**冲突只发生在「把路径逐字印进 brief」这一个动作上**。
// · 处置有三条，只有一条不违背判定线：**文件名保持机器词，且那个机器词不含界面避免词**。
//   `final` 是第六阶段的**分段机器键**（`SEGMENT_PHASE.final`），与 `audit-NN.md`／
//   `chapter-NN.md` 同一族命名法，ASCII、不含任何界面避免词 ⇒ 逐字印进 brief 也不判红。
// · 另两条为什么**不**选：①把文件名改成界面词「最后检查」＝**拿界面词写进机器身份词那一列**，
//   是把判定线⑤倒过来用；②保留 `终检-NN.md` ＋ 给 brief 开豁免＝让一道「brief 不含避免词」
//   的门从此有一个洞，而门的作用正是防界面词回流。
// · 界面上这一族叫什么**不归文件名管**：那是 `ui/view-rules.js` 的 `nameForRel`（界面取词）那一层的事。
//
// 已实测：把 `finalAuditReportName` 的字面量改回 `终检-NN.md`，`test-wording-invariants.mjs`
// 的「brief 任务说明（判定线④）不含避免词」当场判红（2026-10-04）。

/** 第 n 份分报告的**基名**（`final-NN.md`）——拼绝对路径时接在 `paths.reportDir()` 底下。 */
export function finalAuditReportName(n) {
	return `final-${String(n).padStart(2, "0")}.md`;
}

/** 第 n 份分报告的**书夹相对路径**（`工作区/报告/final-NN.md`）——brief 与 400 文案交出去的那一份。 */
export function finalAuditReportRel(n) {
	return `${REPORT_DIR_REL}/${finalAuditReportName(n)}`;
}

/** 五份分报告的**基名清单**（验货用；顺序＝派发顺序，缺失时逐份点名）。 */
export function finalAuditReportNames() {
	return FINAL_AUDIT_SCOPES.map((row) => finalAuditReportName(row.n));
}

/** 五份分报告的**书夹相对路径**清单（交办说明与拒收文案用）。 */
export function finalAuditReportRels() {
	return FINAL_AUDIT_SCOPES.map((row) => finalAuditReportRel(row.n));
}

// ── 产物行的**配对检查件**（ADR-0031 决策 4 补记）──────────
//
// **病（这节存在的理由）**：`engine.stepRowState` 曾用「把产物文件名就地改成检查件名」
// （`chapter-NN.md` → `audit-NN.md`）去找配对检查件。对 `工作区/book.md`、`explore.md`、
// `outline.md` 这些**不带章号前缀**的行，那次替换**原样返回**，于是 `auditPath === productPath`
// ⇒ `hasAudit` 恒等于「产物在」、`chapterAuditOlderThanChapter(x, x)` **自己跟自己比**恒真
// ⇒ **`stale` 档在这些工序结构性不可达**，而代码注释却写着「**没有**配对检查件 ⇒ 这一项不适用」。
// **注释与实现分家：实现是「拿自己当检查件」，不是「没有检查件」。**
//
// ⚠️ **它住在 `domain-rules` 而不是 `engine`**：与 `finalAuditReportRels()` 那几个出口同源，
// 而「这一行有没有配对检查件」是**两侧都要知道的事实**（注入面日后要按它判档）。
//
// ⚠️ **查过盘上事实才这么写**（不是按名字猜）：
// · **最佳范例章（gold）**：产物是范例章正文 `工作区/chapter-NN.md`，配对检查件是**同号**的
//   `工作区/audit-NN.md`（audit 族的同款契约，`goldAuditName()` 那个写入点即其定义点）。
// · **最后检查（final）**：产物是 `工作区/book.md`，配对检查件是**五份分报告**
//   （`工作区/报告/final-NN.md`）——它们**读的是这一份成品书、且晚于它落盘**，所以接得上。
// · **读材料挑重点（explore）／章节安排（outline）／合并成书（merge）**：**结构上没有配对检查件**
//   ⇒ `stale` 档对这三族**不适用**（注册表里也没有对应的「检查记录」族）。
//   ⚠️ **合并成书（merge）那一族要特别点名**：`工作区/audit-cross.md`（跨章审计）**确实存在**，
//   但它是**输入侧**的关卡——它在 `book.md` 由机器拼出来**之前**落盘（`stage-submit merge`
//   的验货硬门槛）。把它配成 `book.md` 的检查件，`book.md` 必然恒比它新 ⇒ `stale` 恒真
//   ⇒ `merge` 永远到不了 `ready`——**那正是这次要治的病的另一种写法**。所以这里刻意**不配**。
//
// **空数组不是「兜底蒙过去」**：调用方据它**结构上**表达「这一行没有配对检查件 ⇒ 这一项不适用」，
// 而不是靠一次自比较恒真蒙过去（判据 `test-tool-discipline.mjs` 的「配对检查件」那几格反证这一点）。
export const PAIRED_AUDIT_ROWS = Object.freeze([
	Object.freeze({
		stage: "gold",
		// 产物名带 `chapter-` 前缀，检查件名是同款前缀 `audit-`，**序号逐字不变**。
		productPrefix: `${WORK_DIR_NAME}/chapter-`,
		productSuffix: ".md",
		auditPrefix: `${WORK_DIR_NAME}/audit-`,
		auditSuffix: ".md",
		auditRels: null,
		why: "范例章正文与它的检查记录是同一对序号（audit 族的同款契约）",
	}),
	Object.freeze({
		stage: "final",
		productPrefix: null,
		productSuffix: null,
		auditPrefix: null,
		auditSuffix: null,
		productRel: `${WORK_DIR_NAME}/book.md`,
		auditRels: finalAuditReportRels(),
		why: "五份分报告读的就是这一份成品书、且晚于它落盘",
	}),
].map(Object.freeze));

/**
 * 这一行（某一步的某个产物行）的**配对检查件**——**空数组＝结构上就没有配对检查件**。
 *
 * @param {string} stage 分段机器键（`STEP_OUTPUT_ROWS` 那一列的键）
 * @param {string} productRel 产物行的**书夹相对**形状（规范形状）
 * @returns {string[]} 配对检查件的书夹相对形状；**没有配对检查件时是空数组**
 */
export function pairedAuditRels(stage, productRel) {
	for (const row of PAIRED_AUDIT_ROWS) {
		if (row.stage !== stage) continue;
		if (row.productRel !== undefined) return row.productRel === productRel ? [...row.auditRels] : [];
		const name = String(productRel ?? "");
		if (!name.startsWith(row.productPrefix) || !name.endsWith(row.productSuffix)) continue;
		const stem = name.slice(row.productPrefix.length, name.length - row.productSuffix.length);
		return [`${row.auditPrefix}${stem}${row.auditSuffix}`];
	}
	return [];
}

// ── 终检五份的**派生汇总件**（那一轮 · ADR-0030 决策 18–20）────────
//
// 机器在五份分报告齐了之后，按**固定形状**把它们逐条点名条目的**并集（去重）**拼成一份，
// 落在同一目录里；主笔读这一份、按条目改，不通读全书。
//
// ⚠️ **它是派生的，不是第六份报告**：五份各自的结论**一份都不合并、不替代**，
// 机器也**不出裁决**（不出「通过／不通过」）——裁决仍归主笔。所以这份件里逐字没有结论行，
// 它的正文只有「哪几路各点了哪些条目」。
// ⚠️ 措辞纪律与 {@link finalAuditReportName} 那条同源：`final` 是分段机器键、
// `summary` 是 ASCII 机器词，两个都不含界面避免词 ⇒ 路径逐字印进 brief 也不判红。
// 界面上这一族叫什么不归文件名管（那是 `ui/view-rules.js` 的 `nameForRel` 那一层）。
export const FINAL_AUDIT_SUMMARY_NAME = "final-summary.md";

/** 汇总件的**基名**（`final-summary.md`）——拼绝对路径时接在 `paths.reportDir()` 底下。 */
export function finalAuditSummaryName() {
	return FINAL_AUDIT_SUMMARY_NAME;
}

/** 汇总件的**书夹相对路径**（`工作区/报告/final-summary.md`）——brief／指针／判据都引它。 */
export function finalAuditSummaryRel() {
	return `${REPORT_DIR_REL}/${finalAuditSummaryName()}`;
}
/** 谈判桌归档的旧稿章节（`chapter-01.md.3f2k` 这种带时间戳后缀的名字，故不能按扩展名判）。 */
const ARCHIVED_CHAPTER_RE = /^工作区\/_旧版产物\/chapter-\d{2}\.md\.[0-9a-z]+$/;
/** 三次设计关卡的提案（设计关卡方案）。 */
const GATE_PROPOSAL_RE = /^工作区\/方案\/关卡[123]-v\d+\.md$/;
/** 材料转换出的 Markdown（MinerU 产物，给人读原料）。 */
const CONVERTED_SOURCE_RE = /^材料\/转换稿\/.+\.md$/;
/** 老形状的精读细目（`工作区/reading-NN.md`）——**只读兼容**。
 *  ⚠️ 此后**不再有生产点**写这一族（新落点是 `工作区/细目/`，走 {@link DETAIL_NOTE_RE}）；
 *  留着它只为 spec 决策 26「读侧兼容旧名优先」——极老的书若自发落过一份，预览通道仍认得它。
 *  ⚠️ 它**不在** {@link BOOK_PRODUCT_FAMILIES} 里（那份表只声明「应当有什么」，老形状已不是
 *  应当有的产物），所以它在盘上时会被对账判成「多件」——那是正确的：那是改名改漏的痕迹。 */
const READING_NOTE_RE = /^工作区\/reading-\d{2}\.md$/;
/** `工作区/细目/` 下的全文细目（那一轮接线后的家；阶段一只加不改）。 */
const DETAIL_NOTE_RE = /^工作区\/细目\/.+\.md$/;
/** `工作区/报告/` 下的审计与检查报告（那几轮接线后的家）。 */
const REPORT_NOTE_RE = /^工作区\/报告\/.+\.md$/;

/**
 * 「这份是机器产物，不提供文本读回」——**唯一措辞出处**。
 *
 * 两处消费：`/textbook/file` 判 `productOpenMode(rel) !== 'preview'` 时的 403 文案
 * （`src/workflow.js`）与产物正文 hook 的失败态（`src/ui/product-text.js`）。
 * ⛔ 不许在任一处再写第二份字面量——那会让「同一句」的自称与两份会各自漂的文案并存。
 */
export const MACHINE_PRODUCT_NO_TEXT_MESSAGE = "这份是机器产物，不提供文本读回";

/**
 * 这份产物该怎么给人看。
 *
 * ⚠️ **输入先过 {@link normalizeBookRel}**：老书扫出来的行带老名前缀（老名那一段的章节正文、
 * 老名那一段的拍板方案），不归一的话**每一份老书产物都判成 `'machine'`**——界面上「打开」全没了、
 * `/textbook/file` 逐条 403，而这份判据正是那两处的共同白名单。归一单向，新名原样穿过。
 *
 * @param {string} rel - 书文件夹相对路径（形如 `工作区/chapter-01.md`；老名形状也认）。
 * @returns {'preview'|'inline'|'machine'}
 */
export function productOpenMode(rel) {
	const path = normalizeBookRel(rel);
	if (path === productFamilyPath("知识地图")) return "inline";
	// ⚠️ `工作区/outline.md`（章节安排）**是同一族**：名字带 `.md`，
	// 内容是机器 JSON（`{"chapters":[…]}`，见 actions/chapters.js 的 JSON.stringify 落盘），
	// 与 `工作区/audit-NN.md` 同一个判据——不是「有正文的产物」。它比 audit 那一族多一件东西：
	// **有人读**，所以不判 `'machine'`（那会把人读出口整个砸掉），而判 `'inline'`——
	// 人读形态由**就地折叠清单**承担：确认卡（`OutlineConfirmCard`，拍板前就在屏上）
	// 与阶段页第 3 阶段的 `OutlineBlock`（`machine-product-folds.foldOutline`）两处，与知识地图同一条路。
	// 判据是**显式清单**，不是「后缀是 .md 就当正文」——那份清单才是这一族唯一的分界。
	// 新契约的同一个族叫 `工作区/outline.json`（只换扩展名）——
	// 判据/人读形态/名字一个字不改，走同一个族匹配器（老 `outline.md` 的兼容格由族路径那一支认）。
	if (isProductFamilyRel("章节安排", path)) return "inline";
	if (
		NUMBERED_CHAPTER_FILE_RE.test(path) ||
		ARCHIVED_CHAPTER_RE.test(path) ||
		GATE_PROPOSAL_RE.test(path) ||
		CONVERTED_SOURCE_RE.test(path) ||
		READING_NOTE_RE.test(path) || // 老形状的精读细目（**只读兼容**，新落点见下一行）
		DETAIL_NOTE_RE.test(path) || // 精读细目的家（那一轮接线）
		// 报告目录（那几轮）：⚠️ 这一族是**目录族**判据，
		// 所以五份分报告**与那份派生汇总件**（`final-summary.md`）一并落在 `'preview'`——
		// 当时的「新增产物必须回答预览准入」是这一行答的，不另开一条判据（另开一条就会
		// 出现「目录族已经认了、单独那行漏了」这种两条清单互相矛盾的状态）。
		REPORT_NOTE_RE.test(path) ||
		path === productFamilyPath("探查报告") || // 探查报告
		// ──：站 3 那份正文（`工作区/目标-vM.md`）───────────────
		// 病（真宿主 2026-10-26）：它既不在本清单也不在排除表里 ⇒ 落到 `'machine'` ⇒ `/textbook/file`
		// 403 ⇒ 站 3 那张卡读不到自己那一份，「0 条」＋主键恒灰（演示书与真书两条独立证据；
		// `.scratch/gallery-realign/map.md:102` 把那条债记在案）。它**不是**机器件：版式是
		// `1. ` 起首的编号行（`goal-doc-format.renderGoalDoc`），读者就是那一屏上逐条改／删／加的人。
		// ⚠️ 判据走**那一族的唯一出口** `isGoalDocRel`（`goal-doc-format.js` 的 `GOAL_DOC_RE` 就是
		// 写侧 `workflow/goal-doc.js` 读目录时用的同一个正则），⛔ 不在这里手抄第二份「目标-v\d+.md」
		// ——抄一份就多一处会与写侧漂的枚举。
		isGoalDocRel(path) || // 站 3「学完能做到什么」的正文（带版本号）
		path === productFamilyPath("写作规范") || // 写作规范（同为设计文档，步清单把它当产物列出）
		// 成品是**动态名**（新名 `书稿/<书名>.md`），相等比较认不出它
		// ⇒ 走族匹配器（spec §6 B13：漏一处 ⇒ 成品静默判成机器件）。
		isProductFamilyRel("成品", path) || // 成品（老 `工作区/book.md` ∪ 新 `书稿/<书名>.md`）
		isProductFamilyRel("知识结构", path) || // 章级切片（给 AI 老师备课先看的那一层；新旧两名同族）
		isProcessRecordRel(path) // 流水账（旧 `过程记录.md` ∪ 新 `过程/记录.md`；ADR-0015 决策 1：写给人读的全局产物）
	) {
		return "preview";
	}
	// 机器产物与源 PDF 不开预览（ADR-0010 决策 2/3）：project.json、timeline.jsonl、源 PDF、
	// 机器审计 JSON（工作区/audit-NN.md，名字带 .md 也一样）、工作区/progress.md、工作区/style-line.md。
	// ⚠️ 别把「过程记录」再并列回这里——它写给人读，ADR-0015 已把判据改回 `preview`。
	// ⚠️ 上面两处 `'inline'`（知识地图、章节安排）才是「机器产物但有人读形态」那一档：
	// 它们既不进右栏，也不落回 `'machine'`，人读形态是卡片内联折叠清单。
	return "machine";
}

/** 是否「打开一份文件看看」的产物（有正文 → 右栏预览）。 */
export function isPreviewProduct(rel) {
	return productOpenMode(rel) === "preview";
}

/** 产物路径归一化：反斜杠与 `./` 前缀不参与分类，**老名前缀也一并映成新名**（见 {@link normalizeBookRel}）。 */
function artifactPath(rel) {
	return normalizeBookRel(rel);
}

/**
 * 产物的人读类型词（按路径形状判，不按扩展名猜）。
 *
 * ⚠️ 章节序号在名字层是宽松的（`\d+`），这与 productOpenMode 的严格两位白名单不同：
 * 这里只负责给路径起一个类型词，不能因为旧书路径形状略有差异就退回「文件」。
 * 双端共用的纯规则，不带 Node/React 依赖。
 */
// 老 `工作区/chapter-NN.md` ∪ 新 `书稿/第NN章.md`。
// ⚠️ **老名那一支宽松、新名那一支严格**（`\d+` vs `\d{2,}`）：类型词只负责「叫得出哪一类」，
// 不是预览准入那条严格白名单（那一条在 `productOpenMode`／`NUMBERED_CHAPTER_FILE_RE`），
// 旧书里少补一个零的正文不该在界面上没名字；而新名没有那段历史——`书稿/第1章.md` **不是**章正文，
// 它是合法的成品书名（`第1章` 不在保留区，ADR-0056 决策 3），落「成书」。
const ARTIFACT_CHAPTER_NAME_RE = /^(?:工作区\/chapter-(\d+)\.md|书稿\/第(\d{2,})章\.md)$/;
const ARTIFACT_ARCHIVED_RE = /^工作区\/_旧版产物\//;
const ARTIFACT_GATE_PROPOSAL_RE = /^工作区\/方案\//;
const ARTIFACT_CONVERTED_SOURCE_RE = /^材料\/转换稿\//;
/** 用户上传的原件（老 `sources/<文件名>` ∪ 新 `材料/原件/<文件名>`，原样保留扩展名——它是
 *  **上传物**，不是一个待读的产物）。两代名字同一条：ADR-0056 决策 4 第 8 对。
 *  ⚠️ **形状必须是单行正则字面量**（同 {@link NUMBERED_CHAPTER_FILE_RE}）：闭包闸只认
 *  `const NAME_RE = /^…/;`，`new RegExp(…)` 会让 B4 判成「表停在旧世界」。 */
const ARTIFACT_ORIGINAL_RE = /^(?:sources|材料\/原件)\//;

/** 产物路径 → 人读类型词；认不出时返回「文件」。 */
export function artifactKind(rel) {
	const path = artifactPath(rel);
	if (ARTIFACT_CHAPTER_NAME_RE.test(path)) return "正文";
	if (ARTIFACT_ARCHIVED_RE.test(path)) return "旧稿";
	if (ARTIFACT_GATE_PROPOSAL_RE.test(path)) return "拍板方案";
	if (ARTIFACT_CONVERTED_SOURCE_RE.test(path)) return "材料转换稿";
	// 原件：类型词就是登记词「原件」，不退成「文件」——
	// 材料行那个「打开原件」入口的悬浮提示按名字取（`artifactName`），不许退化。
	if (ARTIFACT_ORIGINAL_RE.test(path)) return "原件";
	if (path === productFamilyPath("探查报告")) return "挑重点的结果";
	// 四族的**新名**与老名同档（名字层只按路径形状判，两代都认）。
	if (isProductFamilyRel("章节安排", path)) return "章节安排"; // 老 `工作区/outline.md` ∪ 新 `outline.json`
	if (path === DELIVERABLE_PREFACE_REL) return "前言"; // 前言（新名 `书稿/前言.md`；老名两代前就没有类型词）
	if (path === DELIVERABLE_KNOWLEDGE_REL) return "知识结构"; // 知识结构（新名 `书稿/知识结构.md`）
	if (path === productFamilyPath("写作规范")) return "写作规范";
	if (isProductFamilyRel("成品", path)) return "成书"; // 成品（老 `工作区/book.md` ∪ 新 `书稿/<书名>.md`）
	return "文件";
}

// ── 写作规范里**机器逐字软验的那五节**（从那一轮起单点持有）──────────────
//
// 真书 `stage-submit(gold)` 那一跳会逐字查这份规范里**五节的标题在场**（缺了拦下让 AI 补全）。
// 演示通道的范例章由机器**直接写盘**（`engine.js` 的 `runPhase4` 演示支）、**不经那个动作**，
// 于是那一轮让两侧**共用同一份判定**：本文件出表与判定，`actions/chapters.js`（真书交工那一跳）
// 与 `engine.js`（演示支写盘之后）各调一次。⚠️ 此前这份数组**只活在** `chapters.js` 里。
//
// ⚠️ 这五个词的**词形不是本文件的自由**：第四、第五项必须与契约正本
// `resources/references/subagent-prompts/gold-writing-agent-prompt.md` 里那两项的节标题**逐字一致**
// （历史上「列表 vs 清单」两词并存过，代价是范例章交工恒被拒）——对账面在
// `test-scaffold-declaration.mjs`：它从**契约源文**解析出词来比，⛔ 不硬编码第二份词表。
// ⚠️ **我的枚举面比现实窄在哪里**：契约一共十九项，**机器只逐字查这五节**，其余十四项一个字都不读
// （那句话在派发模板与 `chapters.js` 那段注释里都写着）——别把这份表读成「十九项都在这里」。
// ⚠️ 它查的是**节标题的子串在场**，**不查内容合不合理**（软验的已知失效路径，注释在 `chapters.js`）。
export const STYLE_SPEC_REQUIRED_SECTIONS = Object.freeze([
	"模式选型",
	"板块语法",
	"深度四维承诺",
	"脚手架标题列表",
	"多源同级声明",
]);

/**
 * 这本书的 `style-spec` 必含哪五节（`spec.md` §7.8／`ADR-0058` 决策 3）。
 *
 * 体式包的机器面声明了 `styleSections`（五个非空字符串）就用它；否则**回落今天五节**
 * （{@link STYLE_SPEC_REQUIRED_SECTIONS}）。接受两种读数：机器面本身，或整份体式读数
 * （`{machine: {styleSections}}`，`parseFormAsset()` 的返回形状）。
 *
 * ⚠️ 旧书按既有行为回落：它们选的体式没有 `styleSections` ⇒ 仍是今天五节。
 * ⚠️ 坏声明（不是五个非空字符串）也回落——⛔ 不拿一份不合法的分叉去卡作者。
 */
export function styleSpecRequiredSections(form) {
	const declared = Array.isArray(form?.styleSections)
		? form.styleSections
		: (Array.isArray(form?.machine?.styleSections) ? form.machine.styleSections : null);
	const valid = Array.isArray(declared)
		&& declared.length === 5
		&& declared.every((heading) => typeof heading === "string" && heading.trim() !== "");
	return valid ? Object.freeze([...declared]) : STYLE_SPEC_REQUIRED_SECTIONS;
}

/** 一份写作规范**缺哪几节标题**（按 {@link styleSpecRequiredSections} 的顺序点名；齐全时返回空数组）。 */
export function styleSpecMissingSections(specText, form = null) {
	const text = typeof specText === "string" ? specText : "";
	return styleSpecRequiredSections(form).filter((heading) => !text.includes(heading));
}

// ── 成品正文自指扫描（commit 2a0bff85，spec `D7`／`D8`）────────────
//
// 词表**只此一份**：{@link scanSelfReference} 是唯一出口——`runQualityChecks` 的
// 「正文没有自指」与 `test/test-delivery-checks-self-reference.mjs` 都调它，
// `resources/references/delivery-checklist.md` 只写一句指针。⛔ 别在测试、交付清单或引擎里
// 另抄一份词表：抄了就会各自漂（病因见 `docs/测试信任边界.md`「总纲」）。
//
// 为什么要这一条：真书《心理抚慰》分片里 `书里` 496 处、`本书` 18 处、`另一本书` 2 处，
// 本意是引源书（皮特·沃克等），写成自指后读者手里没有第二本书。根在「追不到源怎么办」的
// 示例句被逐字抄进写作规范 ⇒ `resources/references/` 那三处示例改点名作者/研究，交付检查补这一条。
//
// ⚠️ **匹配口径**：每处只记一次，按**最长匹配**（词表按长度降序排）——`这本书`／`另一本书` 里的
// `本书` 不再额外多算一处，否则同一句话被点名两次、计数虚高。同长度时按词表顺序。
//
// ⚠️ **不证明什么（窄处）**：
//   · 只认下面这几串**字面量**；同义改写（「该书」「前述著作」「原文里」）不在面内，
//     新变体回这里加（词表可扩展，但出处只有一个）。
//   · 不判语境：正文里合法的「本书」（讲「本书读者」这类元信息）、书名、代码/引文里的「书」
//     会被一起命中——这一本《心理抚慰》是测试书、裁决不修书，本函数不处理这类误伤。
//   · 只数命中，不做语义判断（「这句是不是在引源书」仍归人读）。
//
// @param {unknown} text 成品正文（引擎传的是剥掉 human 路线 loader 区之后的 `scanText`）
// @returns {{word: string, at: number, line: number}[]} 按位置升序；`at` 是 0 基字符偏移，
//   `line` 是 1 基行号。
const SELF_REFERENCE_WORDS = Object.freeze([
	"另一本书", // 4 字：把读者当成手里有第二本书
	"这本书", // 3 字
	"书和书", // 3 字
	"本书", // 2 字
	"书中",
	"书里",
]);

export function scanSelfReference(text) {
	const source = typeof text === "string" ? text : "";
	const hits = [];
	let line = 1;
	let at = 0;
	while (at < source.length) {
		let matched = "";
		for (const word of SELF_REFERENCE_WORDS) {
			if (source.startsWith(word, at)) {
				matched = word;
				break;
			}
		}
		if (matched === "") {
			if (source[at] === "\n") line += 1;
			at += 1;
			continue;
		}
		hits.push({ word: matched, at, line });
		for (let k = 0; k < matched.length; k += 1) {
			if (source[at + k] === "\n") line += 1;
		}
		at += matched.length;
	}
	return hits;
}

// ── 最后检查（质量门）清单后半那一段的**项名单点**──────────
//
// 这份名单是 `runQualityChecks` **后半那一段**（`engine.js` 里被 `meta?.demo !== true` 挡住的
// 那几处 `checks.push`）的**服务端 `name` 逐字**——不是人读短名：上屏前**逐项过 `checkHuman`**
// （`src/ui/view-rules.js` 的 `CHECK_UI`，那张表的键就是服务端 `name`）。它服务两个出口，
// **只此一份**：
//   ① `src/ui/view-rules.js` 的 `demoQualityChecksNote()`——演示书的终检认可卡
//      （`event-cards.js`）与阶段页第 6 阶段那块（`phase-page.js`）上那句
//      「真书上这里还会跑『…』这些项」；屏上是**界面词**（如「有工作记录可查」）；
//   ② `src/demo-exemptions.js` 的 `quality-checks-tail` 声明——它的机器可读元数据
//      `checkNames` **就是这个数组**（当时的豁免面），`what` 那句也从它拼出来。
//      那份声明面只给判据读、**不上屏**，所以它留服务端 `name` 是对的（判定线：机器检查
//      `name` 是机器身份词，一个字不改；翻译发生在界面出口）。
// 两处是同一个引用 ⇒ 不存在「声明面自己内部先漂一份」。
//
// ⚠️ **这份名单从哪几处现读、为什么不是手抄**（当时的
// `## code-review 双轴收口（2026-10-08）` 订正过一版）：逐条取自 `src/workflow/engine.js`
// 的 `runQualityChecks` 里**被 `meta?.demo !== true` 守卫挡住的那几处 `checks.push({ name })`**
// ——**今天 18 处**（顺序＝代码里的先后，逐条＝下面那个数组的元素；⛔ 不在这里手抄一遍名单）：
// 条款目由下面 `QUALITY_CHECKS_TAIL_NAMES` 现读（取样：
// `node --input-type=module -e "import('./src/domain-rules.js').then(m=>console.log(m.QUALITY_CHECKS_TAIL_NAMES.length))"`）。
// **逐字以那几处 `name` 为准**；那边增删一处，回来同步这一份
// （那一轮原版是**人读短名**、还把「章名全书唯一」与旧的标题重名检查合成一格，共 8 项——
// 收口时按服务端 `name` 改成 9 项，因为上屏要过 `checkHuman`，而那张表的键必须是服务端名；
// 那一轮补了交付清单那三道，于是 9 → 12；那一轮补了
// 「成品与各章正文一致」，于是 12 → 13；那一轮补了
// 「字数兜底读数」，于是 13 → 14；那一轮补了
// 「成品里没有已划掉的知识点」，于是 14 → 15；那几轮
// 各补了期一的一条 `fail` 项，于是 15 → 18）。
//
// ⚠️ **它是说明文字、不是判据**（那一轮要做的第 3 条）。这份名单比现实**窄**在哪，写清楚：
//   · 现实里那一段是**条件式**的——「正文无元指令残留（human-readable）」只有
//     `meta.route === 'human'`（人读路线）才 push——那一路线的正文可以含元指令块与章级
//     yaml frontmatter（`two-routes.md` 两路线对照表）；「成品与各章正文一致」只有
//     **机器合并过的书**（账本里有合并交工，那一轮）才 push——回退残留的
//     `book.md` 机器还没拼过它，那一刻无从判；「成品里没有已划掉的知识点」只有那份件里有
//     **今天还算数的裁决**（`readCoverageCollection().live` 非空，那一轮）才 push
//     ——没有那份件的老书不凭空多一行。**从那一轮起**「必含板块齐全（契约项）」
//     与「无禁用词（契约项）」**不再**按声明行出现/消失：基线由机器定，没有基线时也 push 一行
//     `state:'not-checked'`（既不折进「全过」、也不算「没过」）。名单把它们连同其余那几处一起列出，
//     意思是「真书上**会**跑这些项」，不是「每一项都必然跑」。
//   · 现实里 `runQualityChecks` 还会按 `style-spec` 的脚手架标题声明追加 0–2 项——那两项
//     **不在本名单里**（真实与演示**都会**跑它们，不属「演示少跑的那一段」）。
//   ⇒ 演示通道哪天多跑/少跑一项，**没有任何机器闸门会响**：这份名单与 08 的声明面都要人来
//     改一次（那一轮那条纪律：判据与被判物共用一份枚举时，改坏是恒绿的）。
//   ⇒ 名单里每个名字都必须能在 `CHECK_UI` 里查到（查不到时 `checkHuman` **原样返回机器名**，
//     那就是屏上一次静默泄漏）。收口时逐项核过：名单上的每一项都有条目，另修掉一条**过期键**。
/**
 * **体式基线坏掉**那一格的机器名（`ADR-0051` 决策 6 第三行；期二实施那一轮）。
 *
 * 它是**单列的一项 `fail`**（`fail` 不在 {@link NON_BLOCKING_CHECK_STATES} 里 ⇒ 拦交付），只在
 * 「这本书选了体式、而那一层此刻算不出来」时 push（文件被删／围栏解析不出）——⛔ 不常驻一行恒绿的
 * 「查过了」，**没选体式**的书也⛔ 不长这一行。
 * ⚠️ 体式的 `boards` **掉出身份表**那一档**不归这里**（收口 review 实核）：它由翻译点的
 * {@link BOARD_ID_FAIL_NAME} 逐条点名——两行里说同一件事会让收卷人点两次头。
 *
 * ⚠️ 它与「必含板块齐全」「板块编号查得到中文名」是三件事：这一格说「L1 这一层**读不出来**，
 * 基线比设计少了一层」；前两格说的是「书里少了块」与「编号查不到中文名」。作者自己把 `values.form`
 * 写错那一档**不升级成拦**（写点已经 400 拦过形状，`ADR-0051` 决策 6 末段）。
 *
 * ⚠️ 位置有意放在 {@link QUALITY_CHECKS_TAIL_NAMES} **之前**：那份数组按值引用它（`Object.freeze`
 * 的数组也在模块求值时就取值）——放到后面会 TDZ 报错（本仓实撞过一次）。
 */
export const FORM_BASELINE_FAIL_NAME = "体式基线可用（契约项）";

/**
 * 组合校验那一档的检查名（站 7 交工 400 之后，交付期再兜一次 `fail`）。
 *
 * 它点名「覆盖缺哪条／哪章超预算／哪张卡没理由」，**不**点名「选得对不对」（那是人读的面）。
 */
export const COMPOSITION_FAIL_NAME = "章节形态组合（契约项）";

/**
 * **章节形态基线读不出来**那一格的机器名（commit 09a0e215）。
 *
 * 它是**单列的一项 `fail`**（`fail` 不在 {@link NON_BLOCKING_CHECK_STATES} 里 ⇒ 拦交付）：
 * 板块基线自本票起只读渲染件 `工作区/章节形态.md` 的 `###` 块名；专件**不在**、或**在但读不出
 * 任何 `###` 块名**时 push 这一行。
 *
 * ⚠️ 有它在，`BOARD_CHECK_NAME` 那一格的「没口径」`not-checked` 软档已删除（⛔ 两行说同一件事）：
 * 专件不可读时不再 push「必含板块齐全（契约项）」——一格失败就够。
 */
export const CHAPTER_FORM_BASELINE_FAIL_NAME = "章节形态基线（契约项）";

/**
 * `runQualityChecks` 后半那一段的**服务端 `name`**（顺序＝代码里的先后）。
 *
 * ⚠️ 条数**别在本行抄**：以数组长度为准（取样：
 * `node --input-type=module -e "import('./src/domain-rules.js').then(m=>console.log(m.QUALITY_CHECKS_TAIL_NAMES.length))"`）。
 * 以前这里写死过「16 处」，而数组实际 20 项——那种手抄数一天就漂。
 */
export const QUALITY_CHECKS_TAIL_NAMES = Object.freeze([
	"风格线条条有着落",
	"进度账本齐全",
	"成品无乱码（U+FFFD）",
	"章节数符合大纲",
	// 成品＝各章正文的拼装件（只在机器合并过的书上 push，见 `engine.js` 那一处）。
	"成品与各章正文一致",
	// 成品里不出现「人已划掉」的知识点（只有那份件里有 live 裁决时才 push，
	// 与上面那一格同一段；可走「其他」豁免，见 `engine.js` 那一处）。
	"成品里没有已划掉的知识点",
	"必含板块齐全（契约项）",
	"无禁用词（契约项）",
	"拆脚手架八类残留",
	"正文无元指令残留（human-readable）",
	"章节引用可追溯（无引用矛盾）",
	"交叉引用指向真实存在的章",
	"章名全书唯一",
	// commit 8f063f5e：旧的「同一章内标题重名」已换成「同一章里同一组块连排 >2 次」——
	// 旧名不保留兼容（两道检查说同一件事）。
	"块组重复",
	// 字数兜底下限（低于不过；达到/超过一律通过，不设上限）。
	"字数兜底读数",
	// 那一轮（`ADR-0050` 决策 7）：契约 md 缺件那一档的 `fail` 项——
	// 它**拦交付**（`fail` 不在 `NON_BLOCKING_CHECK_STATES` 里），所以必须在尾段名单里有一行。
	"板块契约面（契约项）",
	// 那一轮（当时的决定 4 第 ④ 档）：翻译点查不到
	// 编号那一档的 `fail` 项——它同样**拦交付**（`fail`），所以也必须在尾段名单里有一行。
	// ⚠️ 它**只在那本书真有查不到的编号时 push**（⛔ 不常驻一行恒绿的「查过了」）。
	"板块编号查得到中文名（契约项）",
	// 那一轮（`ADR-0054` 决策 4）：声明写成不认的形状那一档 `fail` 项——
	// 它同样**拦交付**，所以也必须在尾段名单里有一行（⛔ 只在真扫出坏形状时 push）。
	"禁用词声明写法可读（契约项）",
	// 那一轮（`ADR-0051` 决策 6 第三行）：L1 体式基线算不出来那一档
	// `fail` 项——它同样**拦交付**，所以也必须在尾段名单里有一行。
	// ⚠️ 它**只在选了体式、而那一层此刻坏掉时** push（⛔ 不常驻；没选体式的书不长这一行）。
	FORM_BASELINE_FAIL_NAME,
	// 那一轮（`spec.md` D6）：站 7 交工 400 之后，交付期再兜一次的 `fail` 项——
	// 它同样**拦交付**，所以必须在尾段名单里有一行；⛔ 只在真有问题时 push（不常驻一行恒绿的「查过了」）。
	COMPOSITION_FAIL_NAME,
	// commit 09a0e215：板块基线改读渲染件之后，「专件不在／读不出块名」那一档的 `fail` 项——
	// 它同样**拦交付**（`fail`），所以也必须在尾段名单里有一行。
	// ⚠️ 它**只在专件不可读时** push（⛔ 不常驻）；专件不可读时「必含板块齐全（契约项）」不再 push。
	CHAPTER_FORM_BASELINE_FAIL_NAME,
	// 那一轮（commit 2a0bff85，spec D7）：成品正文不许把源书写成「这本书」——
	// 与 `domain-rules.scanSelfReference` 同一份词表（⛔ 不在这里抄第二份），0 处才 `ok:true`。
	"正文没有自指",
]);

// ── 章节形态（spec D5／D8／D13）────────────────────────
//
// 组合（`决策/07.json` 的 `values`）与它的渲染件（`工作区/章节形态.md`）是两件东西：
// 前者是站 7 交工的数据真相，后者是派生件（可重算）。这里只放**跨票共用的名字**，
// ⛔ 不接任何写点／读点／引擎分支——接线归那一轮（覆盖闸）与那一轮（派单注入与版本比对）。
//
// ⚠️ 两个检查名是**服务端 `name`**（上屏前过 `checkHuman`，与 `QUALITY_CHECKS_TAIL_NAMES`
// 里那些同族），⛔ 不是人读短名。从那一轮起 `COMPOSITION_FAIL_NAME` 已进尾段名单（它真被 push）；
// `CHAPTER_FORM_STALE_FAIL_NAME` 仍**没有**进——那一轮接线之后再加那一行，⛔ 不先加一行恒绿的。
//
// ⚠️ 路径常量必须定义在 `WORK_DIR_NAME` 之后（ESM 的 TDZ），所以它住在这一节而不是文件头。
// 它是「渲染件住在哪」的**唯一出处**：写侧写它、读侧读它并拿它算版本 hash。




/**
 * 章节形态渲染件的**书夹相对**路径（`工作区/章节形态.md`；那几轮都读这一条）。
 *
 * ⚠️ 定义在 `WORK_DIR_NAME` 之后（ESM 的 TDZ）。
 */
export const CHAPTER_FORM_REL = `${WORK_DIR_NAME}/${CHAPTER_FORM_FILE_NAME}`;

/**
 * 写作规范与组合版本对不上那一档的检查名（章交工时 hash 比对，不一致 400／`fail`）。
 *
 * ⚠️ 它和 {@link COMPOSITION_FAIL_NAME} 是**两件事**：前者说组合本身不成立（还没开始写），
 * 后者说「这一章照的那份规范过期了」（写作中途不打断，交工那一刻才点名）。
 */
export const CHAPTER_FORM_STALE_FAIL_NAME = "章节形态版本（契约项）";

/**
 * 交付清单里「每章一行形态覆盖 N/N」那一行的机器名（`spec.md` D17）。
 *
 * ⚠️ 它是**人读读数**，不拦交付（`ok:true`）：组合成不成立归 `COMPOSITION_FAIL_NAME`；
 * 这一行只回答「这一章组合里 N 块，机器渲染得出几块」。
 */
export const CHAPTER_FORM_COVERAGE_NAME = "章节形态覆盖";

/**
 * 「不算没过」的检查状态闭集（当时的 `not-checked` ＋ 当时的
 * `not-rechecked` ＋ 既有的 `skipped` ＋ 当时的 `not-applicable`）。
 * **判据只此一份**：交工放行、认可交付、界面三处都从这里取，⛔ 不许在各处再手写一串 `state !== …`。
 *
 * ⚠️ `not-applicable` 是**免验**（这本书不该跑，有声明与范围），⛔ 不是 `skipped`（这一轮没跑）、
 * 更⛔ 不是 `ok:true`（那会把「没验」说成「验过」）。交付面必须逐条打印「已声明免验：<项>（理由）」。
 */
export const NON_BLOCKING_CHECK_STATES = Object.freeze(["skipped", "not-checked", "not-rechecked", "not-applicable"]);

/** 这个 `state` 是否属于「不算没过」的那一档。 */
export function checkStateIsNonBlocking(state) {
	return NON_BLOCKING_CHECK_STATES.includes(state);
}

/**
 * 「到界收下明示残余」那一行（`checking-liveness/03`）：`ok:false`、`state:'residual-accepted'`。
 * 它不是通过、也不是跳过——只在人于到界态点「收下」时出现，交付账保留这一行说明残余；
 * 「不拦交付」由 {@link checkBlocksDelivery} 统一判，⛔ 不许在调用点手写 `state !== …`。
 */
export const RESIDUAL_ACCEPTED_CHECK_STATE = "residual-accepted";

/** 这一行检查是不是「到界收下明示的残余」（不算通过，但不拦交付）。 */
export function checkIsResidualAccepted(check) {
	return check?.state === RESIDUAL_ACCEPTED_CHECK_STATE;
}

/** 这条检查是否真的挡住交付：`ok` 不是 `true`，且 `state` 不在「不算没过」闭集里。 */
export function checkBlocksDelivery(check) {
	if (checkIsResidualAccepted(check)) return false;
	return check?.ok !== true && !checkStateIsNonBlocking(check?.state);
}

// ── `meta.skippedSteps` 的一条跳过到底属于哪一种（2026-12-14 维护者裁决）──────────────
//
// 每一行带 `by`：`'afk'` ＝ 用户开了「上传后自动跑完」、**机器代拍**跳过的；
// `'user'` ＝ 用户自己在拍板卡上按了跳过。**这两档的话必须分开说**（⛔ 别混成一句）：
//
//   · `afk`  ⇒ 「已声明免验」：按用户的自动跑设定，**这一站不需要人判**。交付面落
//              `not-applicable`（上面那个既有的非阻断档），⛔ 不是 `ok:true`（那会把「免验」说成
//              「验过」）。也⛔ 不再承诺「在拍板卡上把这一站补拍一次」——AFK 跳过的那一关
//              **不占焦点区**（`view-rules.gateWaitsForHuman` 把 `skipped` 排除在外），
//              那句承诺今天做不到；真要补验的写点另开票（「真要补验的写点」）。
//   · `user` ⇒ 「你选择跳过」：这一轮没判、之后还能补判（`state:'skipped'`），补验措辞照旧。
//   · 认不出的 `by` ⇒ 落回「已跳过（未验）」（`state:'skipped'`）——⛔ 不许静默变绿。
//
// ⚠️ **老数据不迁移、不改写历史账**：盘上那些 `by:'afk'` ＋ `verdict:'unknown'` ＋ `makeupAt` 的记录
// 一个字不动；读侧只按 `by` 重新定性（`skipStepKindOf`），旧 `verdict`／`makeupAt` 在新口径里不读。
export const SKIP_BY_AFK = "afk";
export const SKIP_BY_USER = "user";
export const SKIP_BY_UNKNOWN = "unknown";

/** 这一条跳过记录是谁记的：`afk` ／ `user` ／ 认不出的 `unknown`。 */
export function skipStepKindOf(skip) {
	if (skip?.by === SKIP_BY_AFK) return SKIP_BY_AFK;
	if (skip?.by === SKIP_BY_USER) return SKIP_BY_USER;
	return SKIP_BY_UNKNOWN;
}

/**
 * 「已声明免验」那一句（**唯一出处**：交付清单那一行、AFK 记账的 hint 都取它）。
 *
 * ⚠️ 它只说「按设定不需要人判」：⛔ 不说「验过」（那是 `ok:true`／「已通过」的意思），
 * 也⛔ 不说「日后补」（AFK 跳过的那一站今天没有可执行的补拍键）。
 */
export function declaredExemptSkipNote(label) {
	return `已声明免验：${label}（按你的「上传后自动跑完」设定，机器代拍、不需要人判）`;
}

/**
 * 一条 `meta.skippedSteps` ⇒ 交付清单里的那一行（`{name, ok, state, note}`）。**唯一出处**。
 *
 * 3 档（见上面那一段）：`afk` ⇒ `not-applicable` ＋「已声明免验」；`user` ⇒ `skipped` ＋
 * 「你选择跳过…补验落在…」；认不出 ⇒ `skipped` ＋「来源认不出」（⛔ 不许静默变绿）。
 * 三档的 `ok` 都是 `false`（⛔ 不写 `true`：没有一档验过）。
 *
 * @param {object} skip `meta.skippedSteps` 的一行
 * @returns {{name: string, ok: boolean, state: string, note: string}}
 */
export function skippedStepCheckRow(skip) {
	const label = String(skip?.label ?? skip?.step ?? "某一关");
	const kind = skipStepKindOf(skip);
	if (kind === SKIP_BY_AFK) {
		return { name: label, ok: false, state: "not-applicable", note: declaredExemptSkipNote(label) };
	}
	if (kind === SKIP_BY_USER) {
		return {
			name: `已跳过（未验）：${label}`,
			ok: false,
			state: "skipped",
			note: `这一关的验货结论＝未知（不是通过）：由你在拍板卡上跳过（${skip?.step ?? "?"}）；`
				+ `补验落在：${skip?.makeupAt ?? "交付前的最后检查认可那一刻"}。`,
		};
	}
	return {
		name: `已跳过（未验）：${label}`,
		ok: false,
		state: "skipped",
		note: `这一关的验货结论＝未知（不是通过）：这一条跳过记录的来源认不出`
			+ `（by=${JSON.stringify(skip?.by ?? null)}），不按「你选择跳过」算、也不按「已声明免验」算。`,
	};
}

/**
 * 「与已拍板的设计一致」那一行**被跳过时**的说明（唯一出处）。
 *
 * @param {{exempt?: string[], pending?: string[]}} parts 两档站名（人话，由调用方过 `gateHuman`）
 * @returns {string}
 */
export function designSkipNote({ exempt = [], pending = [] } = {}) {
	const clauses = [];
	if (pending.length > 0) clauses.push(`${pending.join("、")}被跳过（未验）：那一关的验货结论＝未知（不是通过）`);
	if (exempt.length > 0) clauses.push(`${exempt.join("、")}按你的「上传后自动跑完」设定由机器代拍（已声明免验、不需要人判）`);
	return `${clauses.join("；")}，清单里另有逐条一行`;
}

// ── 板块契约 md 的四张表（那一轮 · `ADR-0050` 决策 7）───────────
//
// 这是 `resources/references/board-contract.md` 的**纯判据那一半**。读出分两段（spec §3.2 D1）：
//   ① **薄壳**（`engine.js` 的 `readBoardContractText`）只负责读盘、取不到就给**空串**；
//   ② **纯判据**（本文件这一段）吃「四张表的解析结果」，判「缺哪张表／缺哪节／缺窄处那几件」。
// 分段的理由：反证要能喂进「文件在」与「文件缺」两格，而**不必改动盘上那份契约**；读盘留在
// 薄壳里，纯判据就成了一段可以被任意坏文本喂的纯函数（同 `crossAuditItemLabels` 那族）。
//
// ⛔ **这里⛔不证明契约 md 写的规则本身对**：它只证「四张表在、每张有表体、
// 第四张是两列且没编 R 号、窄处那三件写着」。规则内容对不对是人读与口径票的事。
// ⚠️ 章级追加板块那段形状**不在这一段的判项里**：它与 `ADR-0055` 决策 3 的逐字比对住
// `test/test-board-contract.mjs`（开发期那条链），⛔ 不让某一本书因为产品文档的一句散文而交不出去
// （`ADR-0055` 决策 3 中段）。
// ⚠️ **枚举面比现实窄**：只认 `## ` 二级标题、只认 `|` 表格、只认**逐字**的标题文字——
// 换个说法（「三层」写成「三档」）本判据看不见，也不会红。
/** 契约 md 相对 `resources/` 的路径（两侧都发的那一层，`ADR-0050` 决策 3）。 */
export const BOARD_CONTRACT_REL = "references/board-contract.md";

/**
 * 板块**身份表**相对 `resources/` 的路径（期一实施当时的生成物；那一轮决定 5）。
 *
 * ⚠️ 只在这里出现一次：生成器（`scripts/gen-board-identity.mjs`）写的是 `resources/` 下那一份，
 * 运行时读的是**同一个文件**——⛔ 别在两处各写一份字面量（`test/test-board-identity.mjs` 与
 * `test/test-shared-form-factor.mjs` 都指着这张表）。
 */
export const BOARD_IDENTITY_REL = "references/patterns/boards.json";

/**
 * 关卡提案正文的**文件名族**（`关卡<n>-v<m>.md`；那一轮决定 15 的读点）。
 *
 * ⚠️ 它是「这一关的提案在哪」的**唯一**形状出处：`actions/gates.js` 的 `gate-decide` 写
 * `proposal.file` 时拼的就是这一族，`engine.js` 的 `proposalBoards` 按「被裁决的那一版」回读时
 * 也拼这一族——两处各写一份正则，改一处漏一处就没有闸会响。
 * ⚠️ 三个调用点（写侧 `gates.js`、读侧 `engine.js`、teardown 那处 `proposalFilesOnDisk`）都还留着自己的
 * 拼法（本票只新增这一个出口、⛔ 不做跨票的收编）：本票的射程只到 `qualityContractBaseline` 一族。
 *
 * @param {string|number} gate 关卡号
 * @param {string|number} version 版次（1 起）
 * @returns {string} 提案文件名（不带目录）
 */
export function gateProposalFileName(gate, version) {
	return `关卡${String(gate).trim()}-v${String(Number(version))}.md`;
}

/**
 * 方案指针里**文件名那一层的形状**（解析器与卡面共用这一份；⛔ 别处再手写 `关卡[123]-v…`）。
 *
 * 认三类：
 *   · `关卡<关卡号>-v<版次>.md` —— 站卡推荐的那一份；版次可以是字面 `M`（老卡面/老 detail
 *     印的占位，只作**兼容兜底**：解析时按盘上该关**最新**版次换算，见 {@link proposalPointerRef}）；
 *   · `proposal-<名字>.md` —— 老书住在 `工作区/` 根的那一份；
 *   · 裸 `-v<版次>.md` —— 老卡面 `outputs` 只印了这一截（`工作区/方案/-v1.md` 或纯 `-v1.md`）。
 * 目录段可选（`工作区/方案/`、`工作区/`、或者不写，由本正则一起认）；裸名前面⛔ 不许紧贴
 * 字母/数字/汉字——否则 `工作区/目标-v1.md` 会被当成方案指针（见那个负向后顾）。
 */
export const PROPOSAL_FILE_REF_RE = new RegExp(
	`(?:(?:${escapeRegExpLiteral(PROPOSAL_DIR_REL)}|${escapeRegExpLiteral(WORK_DIR_NAME)})/)?`
	+ '(?:proposal-[\\w.-]+\\.md|关卡\\d+-v(?:\\d+|M)\\.md|(?<![\\w.\\u4e00-\\u9fff])-v\\d+\\.md)',
);

/** `关卡N-v<版次>.md` 的拆解（版次可以是数字，也可以是兼容占位 `M`）与裸 `-v<版次>.md` 的
 *  分类**只从上面的 `PROPOSAL_FILE_REF_RE` 读**——⛔ 不在这里另写一组 `/^…$/` 锚定正则：
 *  判据是「整个文件名被这条正则完整吃掉」（`index === 0` 且 `m[0] === name`），再按名字前缀
 *  （`关卡`／`proposal-`／`-v`）分流，版次从 `-v` 与 `.md` 之间取。
 *  ⚠️ `PROPOSAL_FILE_REF_RE` ⛔ 不许长捕获组：调用点依赖 `m[0]`
 *  （`decision-record.js` 的 `PROPOSAL_POINTER_RE` 用 `m[1]` 取被指文件名，`actions/chapters.js`
 *  的裸路径兜底用 `m[0]`）。窄处：这里判「整名」，而那条正则本身是不锚定的一般正则。 */

/**
 * 指针里捕获到的那一段（可能带目录）→ 书夹相对路径 ＋ 解析出的事实。
 *
 * 补全口径（spec §3 修法②，一处真相）：
 *   · `关卡N-v<n>.md` 不写目录 ⇒ 补 `PROPOSAL_DIR_REL`；写了 `工作区/…` 就照它
 *     （老书的 `proposal-*.md` 与个别手工件不住方案目录）。
 *   · 裸 `-v<n>.md` ⇒ 按**当前待办关卡**补成 `PROPOSAL_DIR_REL/关卡<gate>-v<n>.md`。
 *   · `proposal-*.md` 不写目录 ⇒ 补 `工作区/` 根（老书的落点）。
 * `version === null && latest === true` 表示 `vM`：**本函数不读盘**，由调用方按该关最新版次换算。
 *
 * @param {string} raw 正则捕获段（`工作区/方案/关卡1-vM.md`、`-v1.md`、`proposal-gate1.md` …）
 * @param {string|number} gate 当前待办关卡（只给裸名补全用）
 * @returns {{rel: string, gate: string, version: number|null, latest: boolean}}
 */
export function proposalPointerRef(raw, gate) {
	const path = String(raw ?? '').trim();
	const name = path.slice(path.lastIndexOf('/') + 1);
	// 「整名被 PROPOSAL_FILE_REF_RE 完整吃掉」＝锚定；⛔ 不另写 `^…$` 第二套形状。
	const whole = PROPOSAL_FILE_REF_RE.exec(name);
	if (whole === null || whole.index !== 0 || whole[0] !== name) {
		const rel = path.startsWith(`${WORK_DIR_NAME}/`) ? path : `${WORK_DIR_NAME}/${path}`;
		return { rel, gate: String(gate), version: null, latest: false };
	}
	if (name.startsWith('proposal-')) {
		const rel = path.startsWith(`${WORK_DIR_NAME}/`) ? path : `${WORK_DIR_NAME}/${path}`;
		return { rel, gate: String(gate), version: null, latest: false };
	}
	const at = name.lastIndexOf('-v');
	const versionText = name.slice(at + 2, -'.md'.length);
	const head = name.slice(0, at);
	if (head === '') {
		return {
			rel: `${PROPOSAL_DIR_REL}/${gateProposalFileName(gate, Number(versionText))}`,
			gate: String(gate),
			version: Number(versionText),
			latest: false,
		};
	}
	const latest = versionText === 'M';
	return {
		rel: path.includes('/') ? path : `${PROPOSAL_DIR_REL}/${name}`,
		gate: head.slice('关卡'.length),
		version: latest ? null : Number(versionText),
		latest,
	};
}

/** 四张表各自的节标题（逐字；`## ` 之后那串）。 */
export const BOARD_CONTRACT_TABLES = Object.freeze([
	"一、声明语法与归一化口径",
	"二、三层归属",
	"三、层内来源清单",
	"四、禁用词基线",
]);

/** 窄处那一节的节标题；里面至少要有这三件（`ADR-0054` 决策 3）。 */
export const BOARD_CONTRACT_NARROW_HEADING = "窄处";
export const BOARD_CONTRACT_NARROW_ITEMS = Object.freeze(["子串命中", "AI", "改词"]);


/**
 * 契约 md **第四张表**里的词条（禁用词基线的**唯一出处**；`ADR-0054` 决策 1／5，那一轮）。
 *
 * 纯函数：吃 {@link parseBoardContract} 的解析结果，⛔ 不读盘。表头与「两列／不编 `R` 号」那一半由
 * {@link boardContractProblems} 判；这里只取**第一列**的词条（⛔ 不取「为什么禁」那一列）。
 * 第四张表缺／空时返回空数组（缺件那一档由 `boardContractRows` 落 `fail` 拦交付，⛔ 不在这里判红）。
 *
 * @param {ReturnType<typeof parseBoardContract>} parsed
 * @returns {string[]} 词条（去重、保序；空串与规则号不取）
 */
export function boardContractBannedWords(parsed) {
	const sections = Array.isArray(parsed?.sections) ? parsed.sections : [];
	const section = sections.find((item) => item.heading === BOARD_CONTRACT_TABLES[3]) ?? null;
	const words = [];
	for (const table of Array.isArray(section?.tables) ? section.tables : []) {
		for (const row of Array.isArray(table?.rows) ? table.rows : []) {
			const word = String(row?.[0] ?? "").trim();
			if (word === "" || /^`?R\d+`?$/.test(word) || words.includes(word)) continue;
			words.push(word);
		}
	}
	return words;
}

/** 第四张表的表头（两列；⛔ 不编 `R` 号）。 */
export const BOARD_CONTRACT_BANNED_HEADER = Object.freeze(["词", "为什么禁"]);

/**
 * 第四张表**挂在词条 `AI` 上的那条注解**的机器面（`ADR-0054` 决策 3 第 2 件；期一实施那一轮）。
 *
 * 口径逐字（与契约 md 第四张表那一段同一份）：
 * - **裸 `AI`**（后面不跟那几个后缀）的命中归**人工确认**——只提示（`warn`）、不判红；
 * - 带「老师／教师／助手／助教」后缀的用法**合法**（不是命中）。
 *
 * ⚠️ 它是**词条注解**，⛔ 不是第四张表的第三列、也⛔ 不是表里新加的一行词条：`AI` 只有在
 * 本书的「禁用词：」声明里写了它，才会进词表（基线那一半不含它）。两侧**同形**：
 * dsh 侧这条命中归 `warn`，skill 侧 `check_banned_words` 的 `ai_hits` 同档（`ADR-0054` 决策 3）。
 */
export const BOARD_CONTRACT_AI_WORD = "AI";
export const BOARD_CONTRACT_AI_SUFFIXES = Object.freeze(["老师", "教师", "助手", "助教"]);

/**
 * 「禁用词：」声明**写错形状**那一格的机器名（`ADR-0054` 决策 4；期一实施那一轮）。
 *
 * 它是**单列的一项 `fail`**（`fail` 不在 {@link NON_BLOCKING_CHECK_STATES} 里 ⇒ 拦交付），
 * 只在真扫出「不认的形状」时 push（⛔ 不常驻一行恒绿的「查过了」；**没写 ≠ 写错**，那一档不 push）。
 * ⚠️ 它与「无禁用词（契约项）」是两件事：那一格说「正文里用了词表里的词」，这一格说
 * 「那一行声明写法不对，机器不知道该禁什么」。两处各说各的实话。
 */
export const BANNED_DECLARATION_FAIL_NAME = "禁用词声明写法可读（契约项）";

/**
 * 「禁用词：」声明**只认一种形状**的机器面（`ADR-0054` 决策 4；期一实施那一轮）。
 *
 * **认**：行首 `禁用词：`（允许 `#`／`- `／`**粗体** 前缀）＋ 规范分隔符（`、，,;；|`）。
 * **⛔ 不认**（一律**响亮失败**：dsh `fail` 拦交付／skill `exit 2`，⛔ 不落 `not-checked` 蒙过去）：
 * ① `括注`——标签后、冒号前夹一层全角括注（`禁用词（本书特有）：…`）；
 * ② `引号`——拿引号当分隔符（`禁用词："甲""乙"`）；
 * ③ `句中`——标签不在行首（`本书禁用词：…`／`中文书面语。本书禁用词：…`）；
 * ④ `斜杠`——拿斜杠当分隔符（`禁用词：甲／乙`）。
 *
 * ⚠️ **完全没写 `禁用词` 行 ≠ 写错**（`ADR-0054` 决策 4 末段，决策 2 与 4 之间唯一的接缝）：
 * 那是「没有额外声明」——只查基线、⛔ 不判红。本函数把这一档也如实分成 `none`。
 * ⚠️ 「提了一句 `禁用词`」不算声明尝试：只有**冒号后真有值**的那些行才进面——
 * 一份写作规范里 `**本书特有的禁用词（一律不出现）：**` 这种**标题**不该被判成「写错」。
 * ⚠️ 枚举面窄处：只认这四个形状；别的写法（值内括注、别的符号、别的语言）不在面内，
 * 也不在「不认」那一档里（它们照旧按 `parseStyleSpecList` 读成什么算什么）。
 *
 * @param {unknown} spec 写作规范全文（可以是空串）
 * @returns {{state: 'declared'|'none'|'malformed', problems: Array<{kind: string, line: number, text: string}>}}
 */
export function scanBannedDeclarations(spec) {
	const text = typeof spec === "string" ? spec : "";
	const lines = text.split(/\r?\n/);
	const problems = [];
	const NONE = new Set(["无", "没有", "不需要", "不适用"]);
	const QUOTES = /["“”'‘’]/;
	const SLASH = /[\/／]/;
	for (const [index, raw] of lines.entries()) {
		const line = String(raw);
		if (!line.includes("禁用词")) continue;
		// 行首壳：空白 → `#` 标题 → 列表项壳 → 加粗。剥完之后「标签是否在行首」才判得准。
		let bare = line
			.replace(/^[ \t]+/, "")
			.replace(/^#{1,6}[ \t]*/, "")
			.replace(/^[-*+][ \t]+/, "")
			.replace(/^\*\*/, "");
		const atLineStart = bare.startsWith("禁用词");
		let rest;
		if (atLineStart) {
			rest = bare.slice("禁用词".length);
		} else {
			// 不在行首：只有「标签 ＋ 冒号 ＋ 真有值」才算一次声明尝试（否则只是正文提了一句标签）。
			const occurrence = /禁用词\*{0,2}[ \t]*[：:][ \t]*(.+)$/.exec(line);
			if (occurrence === null) continue;
			rest = `：${occurrence[1]}`;
		}
		if (rest.startsWith("**")) rest = rest.slice(2);
		rest = rest.replace(/^[ \t]+/, "");
		let parenthetical = false;
		if (rest.startsWith("（") || rest.startsWith("(")) {
			const close = rest.search(/[）)]/);
			if (close === -1) continue;
			const tail = rest.slice(close + 1).replace(/^\*\*/, "").replace(/^[ \t]+/, "");
			if (!tail.startsWith("：") && !tail.startsWith(":")) continue;
			parenthetical = true;
			rest = tail;
		}
		if (!rest.startsWith("：") && !rest.startsWith(":")) continue;
		const value = rest.slice(1).trim();
		if (value === "" || NONE.has(value)) continue;
		const kinds = [];
		if (parenthetical) kinds.push("括注");
		if (!atLineStart) kinds.push("句中");
		if (QUOTES.test(value)) kinds.push("引号");
		if (SLASH.test(value)) kinds.push("斜杠");
		if (kinds.length === 0) continue;
		problems.push({ kind: kinds.join("＋"), line: index + 1, text: line.trim().slice(0, 60) });
	}
	if (problems.length > 0) return { state: "malformed", problems };
	return { state: "none", problems: [] };
}

/**
 * 一行里有没有**裸 `AI`**（⛔ 带那几个后缀的不算）。两侧同一形状：`AI` 后面不紧跟（可隔空白）
 * 那四个后缀之一即算裸。
 *
 * ⚠️ 与 Python 侧 `check_banned_words` 的 `re.compile(r"AI(?!\s*(?:老师|教师|助手|助教))")` **同一口径**
 * （跨语言面靠夹具对拍，⛔ 不共用一个函数，`ADR-0050` 决策 1／2）。
 *
 * @param {unknown} line 正文的一行
 * @returns {boolean}
 */
export function bareAiInLine(line) {
	const text = String(line ?? "");
	const suffix = BOARD_CONTRACT_AI_SUFFIXES.join("|");
	return new RegExp(`${BOARD_CONTRACT_AI_WORD}(?!\\s*(?:${suffix}))`).test(text);
}


/** 一张 md 表格的**表头格**（第一行 `|` 的格子）。 */
function tableCellsOf(line) {
	return String(line ?? "").trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

/** 那一行是不是表格的分隔行（`| --- | --- |`）。 */
function tableSeparator(cells) {
	return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

/**
 * 把契约 md 的正文解析成「节 ＋ 每节里的表」。纯函数；⛔ 不读盘，喂什么解什么。
 *
 * @param {string} text 契约 md 全文（可以是空串、可以是坏文本）
 * @returns {{readable: boolean, sections: Array<{heading: string, body: string, tables: Array<{header: string[], rows: string[][]}>}>, tableCount: number}}
 */
export function parseBoardContract(text) {
	const source = typeof text === "string" ? text : "";
	const sections = [];
	for (const line of source.split(/\r?\n/)) {
		if (line.startsWith("## ")) {
			sections.push({ heading: line.slice(3).trim(), body: [], tables: [] });
			continue;
		}
		if (sections.length > 0) sections[sections.length - 1].body.push(line);
	}
	let tableCount = 0;
	for (const section of sections) {
		let header = null;
		let table = null;
		for (const line of section.body) {
			if (!line.trim().startsWith("|")) {
				header = null;
				table = null;
				continue;
			}
			const cells = tableCellsOf(line);
			if (table === null) {
				if (header === null) {
					header = cells;
					continue;
				}
				if (tableSeparator(cells)) {
					table = { header, rows: [] };
					section.tables.push(table);
					tableCount += 1;
					header = null;
				} else {
					header = cells;
				}
				continue;
			}
			if (tableSeparator(cells)) continue;
			table.rows.push(cells);
		}
		section.body = section.body.join("\n");
	}
	return { readable: source.trim() !== "", sections, tableCount };
}

/**
 * 纯判据：四张表／节／窄处那几件缺了哪一件。返回问题串数组（空数组＝齐）。
 *
 * ⚠️ 章级追加板块那段形状**不在这里判**：它属于开发期的逐字比对，住 `test/test-board-contract.mjs`
 * （`ADR-0055` 决策 3 中段：交付面⛔ 不因产品文档的一句散文拦某一本书）。
 *
 * ⚠️ 反证把**坏文本**喂进 `parseBoardContract()` 再喂这里——⛔ 不另写一份相似量法。
 *
 * @param {ReturnType<typeof parseBoardContract>} parsed
 * @returns {string[]}
 */
export function boardContractProblems(parsed) {
	const problems = [];
	// 契约 md 里没填的占位句原样是「归 D ＋ 票号」；拆开拼是为了不让它被读成票号引用。
	const placeholder = "归 D 票 " + "02";
	const sections = Array.isArray(parsed?.sections) ? parsed.sections : [];
	const sectionOf = (heading) => sections.find((section) => section.heading === heading) ?? null;
	const tablesOf = (section) => (Array.isArray(section?.tables) ? section.tables : []);
	if (parsed?.readable !== true) {
		return ["读不到板块契约（resources/references/board-contract.md）：文件不在盘上、或读出来是空的——缺件即拦交付，⛔ 不静默当成「这一项没得查」"];
	}
	const total = Number.isInteger(parsed?.tableCount) ? parsed.tableCount : 0;
	if (total !== BOARD_CONTRACT_TABLES.length) {
		problems.push(`契约 md 现在有 ${total} 张表（该恰好 ${BOARD_CONTRACT_TABLES.length} 张：${BOARD_CONTRACT_TABLES.join("／")}）——多了少了都不是这份口径`);
	}
	for (const [index, heading] of BOARD_CONTRACT_TABLES.entries()) {
		const section = sectionOf(heading);
		if (section === null) {
			problems.push(`缺第 ${index + 1} 张表：契约 md 里没有「## ${heading}」这一节`);
			continue;
		}
		const tables = tablesOf(section);
		if (tables.length === 0) {
			problems.push(`第 ${index + 1} 张表（「${heading}」）只有节标题、没有表体`);
			continue;
		}
		if (tables.every((table) => table.rows.length === 0)) {
			problems.push(`第 ${index + 1} 张表（「${heading}」）只有表头、没有一行内容`);
		}
		if (typeof section.body === "string" && section.body.includes(placeholder)) {
			problems.push(`第 ${index + 1} 张表（「${heading}」）还是占位句（「${placeholder}」）——它该被填成内容，⛔ 不是把占位句留着`);
		}
	}
	const bannedSection = sectionOf(BOARD_CONTRACT_TABLES[3]);
	if (bannedSection !== null) {
		const header = tablesOf(bannedSection)[0]?.header ?? [];
		const wanted = BOARD_CONTRACT_BANNED_HEADER;
		if (header.length !== wanted.length || header.some((cell, index) => cell !== wanted[index])) {
			problems.push(`第四张表的表头是「${header.join("｜") || "空的"}」，该是两列「${wanted.join("｜")}」——⛔ 不编规则号，也⛔ 不加第三列`);
		}
		for (const table of tablesOf(bannedSection)) {
			for (const row of table.rows) {
				if (row.some((cell) => /^`?R\d+`?$/.test(cell))) {
					problems.push(`第四张表里出现了规则号（${row[0]}）——规则号只给第一张表，词表这一侧硬编号会造出恒绿规则`);
				}
			}
		}
	}
	const narrowSection = sectionOf(BOARD_CONTRACT_NARROW_HEADING);
	if (narrowSection === null) {
		problems.push(`缺「窄处」这一节：四张表各自够不到哪要写出来（ADR-0054 决策 3 至少三件）`);
	} else {
		const body = typeof narrowSection.body === "string" ? narrowSection.body : "";
		for (const item of BOARD_CONTRACT_NARROW_ITEMS) {
			if (!body.includes(item)) problems.push(`「窄处」这一节里缺「${item}」那一条`);
		}
	}
	return problems;
}

/**
 * 契约那一项检查的**机器名**（服务端身份词，界面词住 `src/ui/view-rules.js` 的 `CHECK_UI`）。
 * ⚠️ 它与尾段名单（{@link QUALITY_CHECKS_TAIL_NAMES}）里的条目必须逐字相同。
 */
export const BOARD_CONTRACT_CHECK_NAME = "板块契约面（契约项）";

/** 必含板块那一格的机器名（契约缺件时它落 `not-checked` 并指回上面那一项）。 */
export const BOARD_CHECK_NAME = "必含板块齐全（契约项）";

/**
 * 「必含板块齐全（契约项）」那一行今天**只报不拦**的说明后缀（2026-12-14 维护者裁决「丙」）。
 *
 * 为什么降级：这一格的**判据面**是渲染件 `工作区/章节形态.md` 里的**卡片名**，而一本书真正要求的
 * **章内标题**是另一份东西——44 张卡里近一半是**写法**（情境钩子开章＝章首引用块；每章三件事／
 * 叙事桥梁过渡段／下章钩子＝散文要求），压根不会出现同名标题；真块在正文里又常写成 `##` 层
 * （真书 `book-mxle087e` 的「章末教学区」「误区桩」都是 `##`），而判据只认 `###` 且要求同名。
 * 两处错叠加 ⇒ 任何一本按自己卡片写对的书都过不了（真机读数 `47/229`，分节修完仍 `38/111`）。
 *
 * ⇒ 止血口径：**读数照旧算、照旧点名、照旧上屏**（`ok` 仍是真读数，⛔ 不改成恒绿），
 * 但这一行落 `state:'not-checked'`（{@link NON_BLOCKING_CHECK_STATES} 里的既有软档，⛔ 不新造第五个
 * 状态词）⇒ **不拦交付**。判据面按「章骨架」重建，票面见
 * 「章骨架逐章清点与卡片退回写法指引」。
 *
 * ⚠️ 它**不影响**「章节形态基线（契约项）」那条 `fail`：那一格拦的是「专件读不出」，是另一件事，
 * 照旧拦交付（本后缀只挂在 {@link BOARD_CHECK_NAME} 那一行上）。
 */
export const BOARD_REPORT_ONLY_SUFFIX = "（这一条今天只报不拦：判据面读的是渲染件里的卡片名，声明面是这本书真正要求的章内标题——两者不是一回事，判据面正在按「章骨架」重建。上面的读数照旧算、照旧点名，⛔ 不当成通过。）";

/**
 * **编号查不到名字**那一格的机器名（期一实施那一轮；那一轮决定 4 第 ④ 档／决定 13）。
 *
 * 它是**单列的一项 `fail`**（`fail` 不在 {@link NON_BLOCKING_CHECK_STATES} 里 ⇒ 拦交付），
 * 只在这一格真的收集到查不到的 id 时 push（⛔ 不常驻一行恒绿的「查过了」）。
 *
 * ⚠️ 这一步是**翻译点**的失败档，不是「板块不全」那一格：两者说的是不同的实话——
 * 那一格说「书里少了这一块」，这一格说「这一串编号查不到对应的中文名，基线不知道该去找哪个块」。
 */
export const BOARD_ID_FAIL_NAME = "板块编号查得到中文名（契约项）";

/**
 * 缺件那一档的**组合**（`ADR-0050` 决策 7 末段）：契约缺 ⇒ ① dsh 侧**单列一项** `fail`（`fail` 不在
 * {@link NON_BLOCKING_CHECK_STATES} 里 ⇒ `checkBlocksDelivery` 拦交付）；② 必含板块那一格落
 * `not-checked`（⛔ **不是**把它直接判红），note 指回那一项。
 *
 * ⚠️ 为什么是组合而不是一格：`not-checked` **不阻断交付**（它正是要治的那个假绿），所以「契约缺了」
 * 这件事必须有一个真的 `fail` 项；而必含板块那一格在缺件时确实**没得查**，判红就是谎报「板块不全」。
 * 两者各说各的实话，合起来才是「交不出去 ＋ 这一格没查」。
 *
 * @param {ReturnType<typeof parseBoardContract>} parsed 契约 md 的解析结果（可以是坏文本解析出来的）
 * @returns {{problems: string[], contract: object, boardMissing: object|null}}
 */
export function boardContractRows(parsed) {
	const problems = boardContractProblems(parsed);
	if (problems.length === 0) {
		return {
			problems,
			contract: { name: BOARD_CONTRACT_CHECK_NAME, ok: true, note: "板块契约在：四张表、那一节窄处都读得到（规则内容对不对仍归人读；章级追加那段形状与 ADR 逐字比对归开发期的 test-board-contract.mjs）" },
			boardMissing: null,
		};
	}
	return {
		problems,
		contract: {
			name: BOARD_CONTRACT_CHECK_NAME,
			ok: false,
			state: "fail",
			// 点名到**每一件**缺的东西（只报第一件会让「改了这件还有别的」成为一次新失败）
			note: `契约缺件（${problems.length} 件）：${problems.join("；")}。缺件即拦交付——补好那份契约再交工，⛔ 不回落硬编码`,
		},
		boardMissing: {
			name: BOARD_CHECK_NAME,
			ok: false,
			state: "not-checked",
			note: `契约缺件，这一格没得查（缺哪件见上一条「${BOARD_CONTRACT_CHECK_NAME}」）：板块基线读不读得到都不算数，⛔ 不当成通过`,
		},
	};
}

// ── 账本 label 的章号─────────────────────────────────
//
// 「这笔账说的是第几章」这一格知识此前住在四个文件、六种写法里，其中 `engine.js` 的
// `deepStartSeq`（深改的账本截断点）用 `label.includes('第N章')` —— 对**章号**这种结构词是错量法。
// 它今天在真书上还没踩上（两本真书的章标题都不含章号），但两个方向都构得出反证：
//   第 2 章真起点 seq=20、第 1 章 label 含「第2章」 ⇒ includes 切到 10（切早了）
//   第 3 章无账、第 4 章 label 含「第3章」         ⇒ includes 切到 30（切晚了）
// ⇒ 收成下面这一处纯函数，三条**机器面**的读法（`submission.js`／`ui/rules.js`／`engine.js`）
// 都改调它。⛔ `ui/chapters-map.js` 的 `reviewProgressByChapter` **保持独立**：它吃的是
// **AI 手写的** progress 文本（`第 N 章：已按抽查意见修订`，**带空格**），与机器 label 不同形——
// 硬并要么放宽机器面（假绿入口），要么收窄 AI 面（认不出合规写法）。

/**
 * **机器 label** 里的章号（没有＝`null`）——取**第一处**，⛔ 不是「出现过」。
 *
 * ⚠️ 它只吃**机器写的** label（`第3章《…》完成`、`写第3章`，无空格）。
 * AI 手写的 progress 文本（`第 N 章：已按抽查意见修订`，**带空格**）是另一条路，
 * 见 `src/ui/chapters-map.js` 的 `reviewProgressByChapter`——硬并会把机器面放宽成假绿入口。
 *
 * @param {unknown} label 账本事件里的 `data.label`
 * @returns {number|null} 章号；取不到是 `null`
 */
export function machineLabelChapterNo(label) {
	const first = /第(\d+)章/.exec(String(label ?? ""));
	return first === null ? null : Number(first[1]);
}

// ── 账本事件类型 ────────────────────────────────────────────────────────────

/** 账本合法事件类型（appendEvent 落账校验；前端对照防拼错）。勿在运行期增删。 */
export const EVENT_TYPES = new Set([
	"textbook/phase-start",
	"textbook/phase-end",
	"textbook/agent-start",
	"textbook/agent-end",
	"textbook/gate-proposal",
	"textbook/gate-decision",
	"textbook/mineru-progress",
	"textbook/rollback",
	"textbook/source-added",
	"textbook/hint",
	"textbook/quality",
	"textbook/delivery",
	"textbook/error",
	"textbook/stage-start",
	"textbook/progress",
	"textbook/review",
	"textbook/ai-report",
	"textbook/style-note",
	"textbook/intervention",
	"textbook/intervention-done",
	"textbook/waiver",
	"textbook/waiver-revoke",
	"textbook/pause",
	"textbook/resume",
	"textbook/outline-decision",
	"textbook/gold-opinion",
	"textbook/gold-seal",
	"textbook/gold-chapter",
	"textbook/chapters-review",
	"textbook/final-approve",
	"textbook/deep-modify",
	"textbook/deep-undo",
	"textbook/pattern-added",
	"textbook/submit-rejected",
	"textbook/style-spec-change",
	// 客户端确认提问卡结算了、却从读面回读不到答案（`unread: true`）。
	// 这一笔只说「这一次选择**没进过程记录**」——不是一次作答（别把两档混成
	// 「（没有勾选）」那笔假话），也不再给「重新问用户」的补救指令（commit 57703ceb）。
	"textbook/question-unrecorded",
]);

/**
 * 账本事件的**发起者**闭集（commit 73d688e2，spec D3）：`user`／`agent`／`machine`。
 *
 * ⛔ 三个词就是全部——别在这里长同义词（`human`／`ai`／`system` 那种）。
 * 与 `EVENT_TYPES` 同住这一节：写侧（`engine.js` 的 `appendEvent`）与读侧
 * （`scripts/ledger-readings.mjs`）取的**都是这一份**，⛔ 不在别处另抄一份取值表
 * （commit 3f15ed1a · F2：读数脚本曾经为了这三个词 import 整个 engine）。
 */
export const EVENT_BY_VALUES = Object.freeze(['user', 'agent', 'machine']);

/**
 * 账本事件的「双端含义表」（key 集合必须 === EVENT_TYPES，测试以双向闭包钉死）。
 *
 * - label：短人话含义（前端账本列表的兜底文案与图标来源；过程记录/播报的句子行文不在此）。
 * - emoji：该事件的图标（沿用前端 cardIcon 的既有约定；gate-decision / outline-decision
 *   的「通过/驳回」变体由消费端按 data.approved 覆盖，此处只放基准 emoji）。
 * - announce: false = 该型事件机器在主对话不播报（沉默策略，见 GLOSSARY.md 工作台提示与
 *   验货频率收紧）：主 AI 现场已讲的过程性事件、用户自己刚做的动作、纯机器内部事件。
 *   缺省（未声明）即开口；hint / style-note / gold-opinion 三个「看 data 再决定」的类型不在此列，
 *   留在 announceText 内特判（`gold-opinion` 自从那一轮起也进了这一档：
 *   撤回开口、新增静默）。
 */
export const EVENT_META = Object.freeze({
	"textbook/phase-start": { label: "阶段开始", emoji: "▶️" },
	"textbook/phase-end": { label: "阶段完成", emoji: "🏁" },
	"textbook/agent-start": { label: "AI 开始", emoji: "🤖", announce: false },
	"textbook/agent-end": { label: "AI 完成", emoji: "🤖", announce: false },
	"textbook/gate-proposal": { label: "关卡提案", emoji: "📋" },
	"textbook/gate-decision": { label: "关卡拍板", emoji: "✅" },
	"textbook/mineru-progress": { label: "材料转换", emoji: "📄", announce: false },
	"textbook/rollback": { label: "回退快照", emoji: "⏪" },
	"textbook/source-added": { label: "上传材料", emoji: "📎", announce: false },
	"textbook/hint": { label: "提示", emoji: "💡" },
	"textbook/quality": { label: "质量门检查", emoji: "🛡️" },
	"textbook/delivery": { label: "交付完成", emoji: "🎉" },
	"textbook/error": { label: "出错", emoji: "⚠️" },
	"textbook/stage-start": { label: "交给 AI 动手", emoji: "🤖", announce: false },
	"textbook/progress": { label: "进度", emoji: "⏳", announce: false },
	"textbook/review": { label: "抽查意见", emoji: "👀", announce: false },
	// ⚠️ 那一轮（判定三 #10）**不动本行**：本表是 ADR-0009 决策 1 的**双端含义表**（机器身份词，
	// 与「源探查」「铺章」同族），ui-wording 那批已把「事件含义表一律不改」写成决定（spec 的
	// Implementation Decisions）。界面上说「AI 检查报告」由 `src/ui/view-rules.js` 的 `EVENT_UI`
	// 覆盖（UI 取词只走那里）；服务端写给人读的出口（`logEntryText` / `announceText` / hint）
	// 各自在出口处翻译——「机器身份词不动、界面词只在出口处替换」正是那条决定的形态。
	"textbook/ai-report": { label: "AI 自查报告", emoji: "🛡️", announce: false },
	"textbook/style-note": { label: "风格线", emoji: "🎨" },
	"textbook/intervention": { label: "留言", emoji: "📮" },
	"textbook/intervention-done": { label: "留言已处理", emoji: "📮", announce: false },
	"textbook/waiver": { label: "豁免放行", emoji: "🛟" },
	"textbook/waiver-revoke": { label: "豁免收回", emoji: "🛟" },
	"textbook/pause": { label: "暂停", emoji: "⏸" },
	"textbook/resume": { label: "继续", emoji: "▶" },
	"textbook/outline-decision": { label: "章节安排拍板", emoji: "📋" },
	"textbook/gold-opinion": { label: "金标准意见", emoji: "✍️" },
	"textbook/gold-seal": { label: "金标准定稿", emoji: "🏆" },
	"textbook/gold-chapter": { label: "金标准章", emoji: "👑", announce: false },
	"textbook/chapters-review": { label: "章节过目确认", emoji: "🔍", announce: false },
	"textbook/final-approve": { label: "终检认可", emoji: "✅", announce: false },
	"textbook/deep-modify": { label: "定点修改", emoji: "✏️", announce: false },
	"textbook/deep-undo": { label: "撤销定点修改", emoji: "↩️" },
	"textbook/pattern-added": { label: "自定义模式", emoji: "📇", announce: false },
	// 交工/提审被拒（那一轮(d)）：机器把拒收与原因入账——用户与下一个接手的人
	// 不必再翻对话轨迹才知道这道闸门响过。**要开口**（用户正是被「机器报错、AI 说没事」卡住的人）。
	"textbook/submit-rejected": { label: "交工被拒", emoji: "🚫" },
	// 写作规范在范例章定稿之后被改过（用户 2026-09-29 拍板选 ①）。
	// **机器替 AI 记这一笔**：原来只有终检交工那一刻的一次对账（改了又不声明就打回 400），
	// 于是「范例章定稿 88 分钟后规范被改、这 88 分钟里第 1–12 章全部照旧版落盘」这件事，
	// 账本里一个字都没有、界面上也看不出来——**机器有判据、界面看不出来、账本里也没有**。
	// 与 P31（「每章一个检查文件」被悄悄换成「每批一份」）同一个源簇，形状也同源：
	// **留痕而不禁止**——改规范本身是 AI 在样章执行中的正常收敛，直接拒收会变成死结。
	"textbook/style-spec-change": { label: "写作规范变更", emoji: "📝" },
	// 提问卡结算了、可这次的答案**没进过程记录**（`unread: true`）。
	// `announce: false`——协调员每轮都读工作记录，这一句是留给它读的事实，
	// 不在对话流里替它喊（与 `textbook/ai-report` 那类同口径）。
	// 客户端还会带 `readPath`（`A`／`C`／`none`）：账本要分得出读不到落在哪一路。
	"textbook/question-unrecorded": { label: "提问没记上", emoji: "📝", announce: false },
});
