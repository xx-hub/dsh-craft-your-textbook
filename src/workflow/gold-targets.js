/**
 * 站 9「逐章目标字数写回」的**判据与写回原语**（那一轮从 `actions/gold.js` 抽出来的叶子模块）。
 *
 * ## 为什么单独一件（而不是留在 `actions/gold.js` 里）
 *
 * AFK 的代拍（`src/workflow/afk-takeover.js`）要在**没有人点那颗键**的情况下把拐点 9 走完：
 * 「按 `ADR-0026` 的公式标定其余各章 → 写回 `meta.outline.chapters[].targetWords` 与
 * `工作区/outline.md` → 落 `决策/09.json`」。其中**前两步**必须与
 * `gold-target-words-set` **逐字同一份实现**（两张表对同一件事各写一遍＝本仓反复治的病），
 * 而动作层不能从 `actions/gold.js` 取（那是「族实现」，agent 侧不该顺着族往里掏）。
 *
 * ⇒ 把「这一格能不能改」「写回怎么做」收在这件里：`actions/gold.js` 与 `afk-takeover.js`
 * **都从这儿取**，谁也没有第二份。抽出来之后 `gold.js` 的行为**一个字没变**（判据仍由
 * `test-flow-transitions-chapters.mjs`／`test-collab-backend.mjs` 那两处钉着）。
 *
 * ## 口径（逐字照搬，⛔ 不在这里改主意）
 *
 * - **能改的条件**（{@link canEditTargetWords}）：书还在 `awaiting-gold`（铺章前）、范例章还没盖印。
 * - **每章 500–50000 汉字**；**最佳范例章的原定目标不能改**（实测只作标定依据）——
 *   唯一的例外是**单章书**：那一章就是范例章、又没有「其余各章」可标定，禁改的理由（它是标尺）
 *   整个不存在，照禁就等于这一站在单章书上没有出口（commit d8d11a56，真机实测 400）。
 * - 写回之后 `工作区/outline.md` 必须**当场**重写（它是下游读的那一份）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：本件只判「形状与数域」，**不判**这些数是不是标定出来的
 * 好数——那是站 9 的机器公式（{@link afkCalibratedTargets}）与人的判断各自的事。
 */
import { readFileSync, writeFileSync } from 'node:fs'
import { goldChapterNo, countHanzi, outlineRel } from '../domain-rules.js'
import { chapterPath, contract, outlinePath } from './engine/paths.js'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

/** 每章目标字数的下界（照 `gold-target-words-set` 那一支的 500）。 */
export const TARGET_WORDS_MIN = 500
/** 每章目标字数的上界（同上，50000）。 */
export const TARGET_WORDS_MAX = 50000

/**
 * 逐章目标**此刻能不能改**（`meta.phase === 4` ∧ `awaiting-gold` ∧ 范例章还没盖印）。
 *
 * @param {object|null|undefined} meta
 * @returns {boolean}
 */
export function canEditTargetWords(meta) {
  return meta?.phase === 4 && meta?.status === 'awaiting-gold' && meta?.goldSealed == null
}

/**
 * **写回原语**：校验 → 改 `meta.outline.chapters[].targetWords` → 当场重写 `工作区/outline.md`。
 *
 * ⚠️ 调用方负责「这一格此刻能不能改」（{@link canEditTargetWords}）与「写完之后要落什么账」；
 * 本函数只管**校验与落盘**，并在失败时回一句**原样上屏**的报错（⛔ 不抛）。
 *
 * @param {object} input
 * @param {string} input.project 书夹 id
 * @param {object} input.meta 已读的账本
 * @param {Array<{n: number, targetWords: number}>} input.targets 逐章目标（**原样**，未归一）
 * @param {(projectId: string, mutator: (state: object) => void) => object} input.updateMeta
 *   状态写入口（动作层从 engine 取、AFK 侧同样从 engine 取——⛔ 不在这里 import facade）
 * @returns {{ok: true, updates: Array<{n: number, targetWords: number}>} | {ok: false, status: number, error: string}}
 */
export function applyTargetWords({ project, meta, targets, updateMeta }) {
  const chapters = meta?.outline?.chapters
  if (!Array.isArray(chapters) || chapters.length === 0) {
    return { ok: false, status: 400, error: '当前还没有章节安排，不能写回逐章目标' }
  }
  if (!Array.isArray(targets) || targets.length === 0) {
    return { ok: false, status: 400, error: '请至少提供一章的逐章目标' }
  }
  const normalized = new Map()
  for (const update of targets) {
    const n = Number(update?.n)
    const targetWords = Number(update?.targetWords)
    if (!Number.isSafeInteger(n) || n < 1 || n > chapters.length) {
      return { ok: false, status: 400, error: '逐章目标的章号不合法' }
    }
    if (!Number.isFinite(targetWords) || targetWords < TARGET_WORDS_MIN || targetWords > TARGET_WORDS_MAX) {
      return { ok: false, status: 400, error: `每章目标请填 ${TARGET_WORDS_MIN}-${TARGET_WORDS_MAX} 汉字` }
    }
    if (n === goldChapterNo(meta) && chapters.length > 1) {
      return { ok: false, status: 400, error: '最佳范例章的原定目标不能改；实测只作标定依据' }
    }
    if (normalized.has(n)) {
      return { ok: false, status: 400, error: `第 ${n} 章目标重复了，请只保留一项` }
    }
    normalized.set(n, Math.round(targetWords))
  }
  const updated = updateMeta(project, (state) => {
    for (const [n, targetWords] of normalized) state.outline.chapters[n - 1].targetWords = targetWords
  })
  // 大纲按签名落（新契约 `工作区/outline.json`），写前建父目录。
  const outline = outlinePath(project)
  mkdirSync(dirname(outline), { recursive: true })
  writeFileSync(
    outline,
    JSON.stringify({ ...updated.outline, chapters: updated.outline.chapters }, null, 2),
    'utf8',
  )
  return { ok: true, updates: [...normalized].map(([n, targetWords]) => ({ n, targetWords })) }
}

/**
 * **站 9 的机器标定**（`ADR-0026` 决策 2 那一套口径；`ADR-0049` 决策 5 让 AFK 沿用它）。
 *
 * 口径一句话：**按范例章实测 ÷ 范例章原定目标的那个比例，标定其余各章**。
 *
 * ⚠️ **不 import `src/ui/gold-table.js` 的 `calibratedLine`**（服务端不许 import `src/ui/**`，
 * 判据在 `dev/ui-source-gates.mjs` 的 `backendToUiImportProblems`）。这里是**同一个算法**的
 * 服务端实现，不是第二份口径：界面那一份算的是**合计**（`restOriginal * measured / goldOriginal`），
 * 这一份算的是**逐章**（`chapter.targetWords * measured / goldOriginal`）——两者在「同一比例」
 * 上同源，逐章与合计的差异是四舍五入，不改变比例本身。
 *
 * ⚠️ **三处刻意的取舍（当时的 `## Answer` 里逐条写着）**：
 *   · 范例章**原定目标一个字节不改**（它是标定的基准，改了就是把标尺挪走）；
 *   · 算出来越界（<500／>50000）的章**夹到边界**并在 reasons 里点名——⛔ 不是静默截断；
 *   · 范例章正文读不出／原定目标缺失 ⇒ 回 `null`（**不许**编一个默认比例——「不许静默回落默认值」
 *     那一条先例）。
 *
 * @param {object} input
 * @param {string} input.project
 * @param {object} input.meta
 * @returns {{targets: Array<{n: number, targetWords: number}>, measuredHanzi: number, goldOriginal: number,
 *   ratio: number, clamped: number[], reasons: string[]} | null}
 */
export function afkCalibratedTargets({ project, meta }) {
  const chapters = meta?.outline?.chapters
  if (!Array.isArray(chapters) || chapters.length === 0) return null
  const gn = goldChapterNo(meta)
  const goldOriginal = Number(chapters[gn - 1]?.targetWords)
  if (!Number.isFinite(goldOriginal) || goldOriginal <= 0) return null
  let goldText = ''
  try {
    // ⚠️ 书夹相对路径要**带 `工作区/` 前缀**：`chapterName(n)` 只回基名（`chapter-01.md`），
    // `bookRelOnDisk` 收的是书夹相对路径（同 `decision-record.js` 那一族）。少这一层就会静默读空
    // ⇒ 标定回 `null`，而看起来像「这本书没有范例章」（实撞过一次）。
    // 章正文按签名落（新契约在 `书稿/`），绝对落点只有一处解析。
    goldText = readFileSync(chapterPath(project, gn), 'utf8')
  } catch {
    return null
  }
  const measuredHanzi = countHanzi(goldText)
  if (!Number.isFinite(measuredHanzi) || measuredHanzi <= 0) return null
  const ratio = measuredHanzi / goldOriginal
  const clamped = []
  const targets = chapters.map((chapter, index) => {
    const n = index + 1
    if (n === gn) return { n, targetWords: Math.round(goldOriginal) }
    const base = Number(chapter?.targetWords)
    const raw = Number.isFinite(base) && base > 0 ? base * ratio : null
    if (raw === null) return { n, targetWords: null }
    let value = Math.round(raw)
    if (value < TARGET_WORDS_MIN) { value = TARGET_WORDS_MIN; clamped.push(n) }
    else if (value > TARGET_WORDS_MAX) { value = TARGET_WORDS_MAX; clamped.push(n) }
    return { n, targetWords: value }
  })
  // 一章都算不出来（全都没有原定目标）⇒ 这一站没法按公式走，回 null（⛔ 不编）。
  if (targets.some((row) => row.targetWords === null && row.n !== gn)) return null
  const reasons = [
    `按范例章实测 ${measuredHanzi} 汉字 ÷ 原定 ${Math.round(goldOriginal)} ⇒ 比例 ${ratio.toFixed(4)}，标定其余 ${targets.length - 1} 章`,
  ]
  if (clamped.length > 0) reasons.push(`其中第 ${clamped.join('、')} 章算出来越界，已夹到 ${TARGET_WORDS_MIN}-${TARGET_WORDS_MAX} 之间`)
  return { targets, measuredHanzi, goldOriginal: Math.round(goldOriginal), ratio, clamped, reasons }
}

/**
 * 站 9 结论件里 `proposal.file` 该指的那一份。
 *
 * ⚠️ 站 9 有**两个写点**（人拍的 `gold-target-words-set` 与 AFK 的代拍），两处指回的必须是
 * 同一个文件；派生的出口只有这一处，⛔ 不各自 `outlineRel(...)` 一遍。
 *
 * ⚠️ 路径按**这本书的签名**取（`outlineRel` 是那一族的单一出口）：新书 `工作区/outline.json`、
 * 老书 `工作区/outline.md`。⛔ 不再取 `productFamilyPath('章节安排')`——那是**族表老名**（识别面），
 * 而下游 `stationPointer` 拿这一格去 `existsSync`、**不做别名兜底**。`contract()` 为 `null` 时
 * 按老契约保守落名（与 `outlinePath`／`outlineArtifactProblems` 的读法同一条）。
 *
 * @param {string} projectId 书夹 id
 * @returns {string} 形如 `工作区/outline.json`
 */
export function stationNineProposalFile(projectId) {
  return outlineRel(contract(projectId) ?? 'legacy')
}
