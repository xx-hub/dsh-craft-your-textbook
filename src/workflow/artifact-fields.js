/**
 * 账本事件的产物字段映射。
 *
 * 读取侧的三层判据不在这里：本模块只把「这一笔事件自己产出的那一个文件」
 * 归一成 appendEvent 的 data 片段。路径与阶段页 / `/textbook/work` 共用书夹相对形状。
 */

// 章正文路径的构造只此一份：住在 `src/domain-rules.js`，
// 与识别侧（`NUMBERED_CHAPTER_FILE_RE` / `productOpenMode`）同居，两端不再各拼一份。
// ⚠️ 要**基名**（`chapter-NN.md`）的调用点取 `chapterName`，不是这个——给它们塞相对路径会拼出
// `工作区/工作区/chapter-01.md`，真的把文件写坏或读坏。
// `agent-assign` 派出去的那几路各落自己的产物（审计记录 / 精读细目 /
// 终检分报告），它们在**同一张**产物清单里——所以这一族 label 的映射也走那些单一出处，不手拼路径。
import { auditRel, chapterRel, deliverableBookRel, finalAuditReportRel, outlineRel, productFamilyPath, readingRel } from '../domain-rules.js'
// 成品的名字是**动态**的，只能由按签名算出来的那一份给
// （`paths.productRel`）。⛔ 不在这里读 `meta`、⛔ 不给「看起来对」的兜底路径。
import { contract, productRel } from './engine/paths.js'

/**
 * 跨章审计报告的落点（产物清单单一出处）。
 *
 * ⚠️ 原先这里是 `find(...) ?? '工作区/audit-cross.md'`——兜底那条路径是**手抄的第二份**，清单行一漂
 * 它就悄悄给出一份「看起来对」的路径（收口复核 findings）。现在走
 * `productFamilyPath`：找不到那一族直接抛（模块加载即响），没有兜底值。
 * 与 `cross-audit.js` 的 `CROSS_AUDIT_REPORT_REL` 是同值的两个出口，同值关系由判据钉住
 * （`test/test-ledger-artifact-fields.mjs`）。
 */
const CROSS_AUDIT_REL = productFamilyPath('跨章审计')

/**
 * 三条「一次一份」的产物族路径，全部取清单那一列。
 *
 * ⚠️ 原先是逐字照抄的 `工作区/explore.md`／`工作区/outline.md`／`工作区/book.md`——那正是
 * 「声明面自己抄自己的值」。改成 `productFamilyPath` 后，清单改名这条通道跟着走，不会留下
 * 一份「看起来对」的旧路径（找不到那一族时它在**模块加载**就抛，不静默兜底）。
 */
const EXPLORE_REL = productFamilyPath('探查报告')
// ⚠️ 成品那一族**不再直接取族表路径**：它是动态名（`书稿/<书名>.md`），族表那一格是**老契约**的
// `工作区/book.md`。取哪一套由 `productRelOfCall()` 按签名答（见上）。


/**
 * 这本书按**签名**落哪一套名字（ADR-0056 决策 4）。
 *
 * 不传 `projectId`（判据的纯值契约那一档）＝**新契约**：这是 `04` 之后写侧的正统形状。
 * 传了就看盘上的签名；`null`（两个身份文件都不在）沿今天的失败路径，按**老契约**保守落名。
 */
function contractOfCall(projectId) {
  if (projectId === null || projectId === undefined || projectId === '') return 'new'
  return contract(projectId) ?? 'legacy'
}

/**
 * 成品那一笔的 `data.path`（动态名按签名取）。
 *
 * ⚠️ 不传 `projectId`（纯值契约那一档）时给的是**新契约形状的占位名** `书稿/book.md`
 * （书名兜底 `book`，与 `sanitizeFolderName('')` 同源）——与 {@link artifactDataForChapter} 的无 id 默认
 * **同一代**。⛔ 不再让同一函数的两档默认混搭两代名字（一处给新形状、另一处给老族路径）。
 * 生产调用点一律传 `projectId`（`paths.productRel` 才答得出真书名）；这档只服务静态值契约与夹具。
 */
function productRelOfCall(projectId) {
  return projectId === null || projectId === undefined || projectId === ''
    ? deliverableBookRel('')
    : productRel(projectId)
}

/**
 * 章节安排那一笔的 `data.path`（ADR-0056 决策 3 C16）：新契约书实际写 `工作区/outline.json`，
 * 老书仍是 `工作区/outline.md`——值随**签名**给（`outlineRel` 是那一族的单一出口），
 * ⛔ 不再取族表里那条老契约路径（表 A 的 A1／A2 一直写着 `outline.json`，落账却记老名）。
 */
function outlineRelOfCall(projectId) {
  return outlineRel(contractOfCall(projectId))
}

/** 章正文路径（两位序号是产物契约；签名决定 `书稿/第NN章.md` 还是 `工作区/chapter-NN.md`）。 */
export function artifactDataForChapter(chapter, projectId = null) {
  const n = Number(chapter)
  if (!Number.isSafeInteger(n) || n < 1) return {}
  return { path: chapterRel(n, contractOfCall(projectId)), chapter: n }
}

/** 拍板提案路径；v1 与修订件 vM 同形。 */
export function artifactDataForGate(gate, version) {
  const g = String(gate ?? '').trim()
  const v = Number(version)
  if (!/^[1-9]\d*$/.test(g) || !Number.isSafeInteger(v) || v < 1) return {}
  return { path: `工作区/方案/关卡${g}-v${v}.md` }
}

/**
 * 真实通道的 stage-start 交办：记「将要产出」的那一份。
 * chapters 一次要写 N 章，没有单文件，故不记 path/chapter。
 */
export function artifactDataForStage(stage, gate, goldChapter = 1, projectId = null) {
  switch (String(stage ?? '')) {
    case 'explore':
      return { path: EXPLORE_REL }
    case 'gate':
      return artifactDataForGate(gate, 1)
    case 'outline':
      return { path: outlineRelOfCall(projectId) }
    // ⚠️ `goal`（站 3 的应用目标）**有意不在这里给 path**：那一族的文件名带**版本号**
    // （`工作区/目标-v1.md`、`-v2`…），而本函数**拿不到 `projectId`** ⇒ 写死任何一版都会指着
    // 上一版。版本号在**落账点**现算（`actions/chapters.js` 的 `case 'goal'` 用 `goalDocRel(version)`，
    // 与 `docs/协作模型.md` 表 A 的 A20 同一口径）。⇒ `{}` 在这里是**正确**的，不是漏登记。
    case 'goal':
      return {}
    case 'gold':
      return artifactDataForChapter(goldChapter, projectId)
    case 'merge':
    case 'final':
      // 成品是动态名：新契约书由 `paths.productRel(projectId)` 给，老书才是 `工作区/book.md`。
      return { path: productRelOfCall(projectId) }
    default:
      return {}
  }
}

/**
 * 演示通道的 agent-start/agent-end：按机器 label 分派到同一份产物字段。
 * 未登记的 label（包括材料转换与 audit JSON）返回空对象，不凭空造入口。
 */
export function artifactDataForLabel(label, goldChapter = 1, projectId = null) {
  const text = String(label ?? '')
  // ⚠️ 顺序是契约：`最后检查 第 N 路`（终检分查那一路的报告）必须排在
  // 下面那条 `startsWith('最后检查')` 之前——否则它会被映射到成品书上，产物入口指错地方。
  const finalRoute = /^最后检查\s*第\s*(\d+)\s*路/u.exec(text)
  if (finalRoute !== null) return { path: finalAuditReportRel(Number(finalRoute[1])) }
  if (text.startsWith('源探查')) return { path: EXPLORE_REL }
  if (text.includes('章节骨架') || text.includes('章节安排')) return { path: outlineRelOfCall(projectId) }
  if (text.includes('最佳范例章')) return artifactDataForChapter(goldChapter, projectId)
  if (text.startsWith('合并成书') || text.startsWith('最后检查')) return { path: productRelOfCall(projectId) }

  const write = /写第\s*(\d+)\s*章/.exec(text)
  if (write !== null) return artifactDataForChapter(Number(write[1]), projectId)

  // `agent-assign` 派出去的另外三路各自的产物。
  const audit = /^检查第\s*(\d+)\s*章/u.exec(text)
  if (audit !== null) {
    const n = Number(audit[1])
    return { path: auditRel(n), chapter: n }
  }
  const reading = /^精读资料\s*(\d+)/u.exec(text)
  if (reading !== null) return { path: readingRel(Number(reading[1])) }
  if (text.startsWith('跨章审计')) return { path: CROSS_AUDIT_REL }

  const gate = /设计提案·(?:第\s*(\d+)\s*关|关卡\s*(\d+))(?:·修订\s*v\s*(\d+))?/.exec(text)
  if (gate !== null) return artifactDataForGate(gate[1] ?? gate[2], gate[3] === undefined ? 1 : Number(gate[3]))

  return {}
}
