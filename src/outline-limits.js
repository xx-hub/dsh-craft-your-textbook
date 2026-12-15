/**
 * 「每章教学点条数」的那个数，以及由它派生的**全书教学点预算**——**零依赖**模块。
 *
 * ## 它是什么，不是什么
 *
 * **是**两个数 + 三把尺子：`OUTLINE_POINTS_MAX = 20`（每章教学点预算）；
 * `BUDGET_FILE_NAME`／`BUDGET_REL`（`工作区/教学点预算.json` 的落点）；
 * `budgetVerdict()`（「N 章撑不撑得起 K 点」）；`budgetProblems()`（预算件的 schema 与三条不变量）；
 * `magnitudeReading()`（界面那一句量级读数）。
 * **不是**造书流程的规则、也不再是「上限」：`ADR-0067` 起它是**预算**——全书预算＝章数 × 20，
 * 架构拍定后由机器按这份预算裁点（必教／备查／裁点清单）。
 *
 * ## 为什么它住 `src/` 根级（⛔ 别搬回 `workflow/actions/payload-fields.js`）
 *
 * 界面（`src/ui/knowledge-graph-map.js` 的量级读数）与七处服务端写入口都要这一个数。
 * 它住在 `workflow/actions/` 里时，界面对它的 import 是「**知道服务端内部文件布局**」——
 * 那正是 `AGENTS.md` 的「Frontend layout」要挡的形状（那一轮改路）。
 * ⚠️ **它不进 `src/domain-rules.js`**（spec 决策 5）：那是「服务端载荷的字段上限」，不是造书流程的规则，
 * 而 `domain-rules.js` 已经 3400+ 行、170 个导出，体量本身是被盯着的。
 * ⚠️ **它保持零 import**（判据：`test-reader-gap.mjs` 的「两个新家零 import」那一格）：
 * 标题归一化只有 `domain-rules.normalizeKnowledgePointTitle` 一份，本模块**不抄第二份**，
 * 由调用方把那个函数作为第三个参数传进来（`budgetProblems(budget, {…}, normalizeTitle)`）。
 *
 * ## ⚠️ 本模块管的面（窄处，照实写）
 *
 * 面＝**这几个数的声明与三把纯函数尺子**。它管不到：
 * ① 别处（`test/**`／`dev/**`／文档散文）有没有手抄一个 `20`——那是「第二份真值」判据的活；
 * ② 各写入口**用不用**它（漏用一个不会让本模块红）；
 * ③ 预算裁得对不对（哪条该必教、哪条该备查、哪条该裁）——那是主笔的判断，本模块只验
 *    「三类并起来是不是全量、两两不交、必教条数有没有超预算」；
 * ④ 界面那一句读数的观感（它只保证措辞里有「预算」这一层，判据在
 *    `test-knowledge-graph-map.mjs`）。
 */

/**
 * 每章教学点预算（数值沿用原表达式里的 20，逐字没动）。
 *
 * ⚠️ **它是预算、不是上限**（`ADR-0067`）：全书预算＝`章数 × 它`；架构拍定后超预算 400。
 *
 * @type {number}
 */
export const OUTLINE_POINTS_MAX = 20

/** 教学点预算件的文件名（唯一出处；落盘走 `writeWork(project, BUDGET_FILE_NAME, …)`）。 */
export const BUDGET_FILE_NAME = '教学点预算.json'

/** 教学点预算件的书夹相对路径（读侧点名与判据用它，⛔ 别在调用点手拼）。 */
export const BUDGET_REL = `工作区/${BUDGET_FILE_NAME}`

/**
 * 量级读数：**留下的卡片数** ÷（章数 × 每章预算）。
 *
 * 分子是「知识点 − 被剔除的」；分母是 `ADR-0067` 的**预算**（不再是「上限」）。
 * 章数为 0（还没有章节建议）时只报分子与分母的写法，**不**给出比值。
 *
 * @param {{kept: number, chapters: number, perChapterMax?: number}} input
 *   `kept` ＝**留下的**卡片数（＝ `knowledgePoints` 减掉那份人的裁决里还算数的那些）
 * @returns {string}
 */
export function magnitudeReading({ kept, chapters, perChapterMax = OUTLINE_POINTS_MAX }) {
  const kp = Number.isSafeInteger(kept) && kept >= 0 ? kept : 0
  const nos = Number.isSafeInteger(chapters) && chapters > 0 ? chapters : 0
  if (nos === 0) return `留下 ${kp} 张，还没有章节建议，每章 ${perChapterMax} 条是预算`
  const ratio = Math.round((kp / (nos * perChapterMax)) * 100) / 100
  return `留下 ${kp} 张，${nos} 章 × 每章 ${perChapterMax} 条预算，比值 ${ratio.toFixed(2)}`
}

/**
 * 「N 章撑不撑得起 K 点」——预算那一跳的**唯一算术**（`ADR-0067` 决策 2）。
 *
 * 超预算时给出两条出路与各自的数：**至少几章**（`ceil(K / 每章预算)`）或**裁掉几点**
 * （`K − 章数 × 每章预算`）。文案里的「至少 N 章或裁 M 点」是机器口径，⛔ 不许在调用点另拼一句。
 *
 * @param {{kept: number, chapters: number, perChapterMax?: number}} input
 * @returns {{ok: boolean, budget: number, kept: number, overflow: number, neededChapters: number, perChapterMax: number, message: string}}
 */
export function budgetVerdict({ kept, chapters, perChapterMax = OUTLINE_POINTS_MAX }) {
  const k = Number.isSafeInteger(kept) && kept >= 0 ? kept : 0
  const n = Number.isSafeInteger(chapters) && chapters > 0 ? chapters : 0
  const budget = n * perChapterMax
  if (n === 0) {
    return { ok: false, budget: 0, kept: k, overflow: 0, neededChapters: 0, perChapterMax, message: '还没有拍板章数，算不出全书教学点预算' }
  }
  if (k <= budget) return { ok: true, budget, kept: k, overflow: 0, neededChapters: 0, perChapterMax, message: '' }
  const neededChapters = Math.ceil(k / perChapterMax)
  const overflow = k - budget
  return {
    ok: false,
    budget,
    kept: k,
    overflow,
    neededChapters,
    perChapterMax,
    message: `${k} 点撑不起 ${n} 章 × 每章 ${perChapterMax} 点＝${budget} 点的预算：至少 ${neededChapters} 章或裁 ${overflow} 点。`,
  }
}

/** 一类条目的必填字段（schema 的唯一一张表）。 */
const BUDGET_CLASSES = Object.freeze([
  { key: 'required', reason: 'why', label: '必教' },
  { key: 'reference', reason: 'why', label: '备查' },
  { key: 'cut', reason: 'reason', label: '裁' },
])

/**
 * 教学点预算件的 schema 与三条不变量（空数组＝站得住）。
 *
 * schema（`ADR-0067` 决策 5，逐字）：
 * `{version:1, chapters:11, perChapterMax:20, budget:220, required:[{title,id?,why}], reference:[{title,why}], cut:[{title,reason}]}`。
 *
 * 不变量：① `budget === chapters * perChapterMax`；② 三类**并集＝合并件归一化 title 全集**、
 * 两两不交；③ `required.length <= budget`（超了给「至少 N 章或裁 M 点」）。
 *
 * ⚠️ **归一化函数必须由调用方传**（第三个参数）：本模块零 import，⛔ 不在这里抄一份
 * `normalizeKnowledgePointTitle`。没传就返回一条问题（失败关闭，不静默按「逐字相等」量）。
 *
 * ⚠️ **我的枚举面比现实窄在哪里**：① 只认 `points` 里**有 title 字符串**的条目——图上没有 title
 * 的条目进不了比对环（与 `outlinePointsCoverage` 同一口径）；② 只判「标题集合」这一维，
 * 不判「这一条该不该必教」（那是主笔的判断）；③ `id` 只展示、不进比对环（老书 id 不迁移，
 * 引用一律按归一化 title）；④ 不判 `cut[].reason`／`why` 写得好不好，只判非空。
 *
 * @param {unknown} budget 预算件（`工作区/教学点预算.json` 解析后的对象）
 * @param {{chapters: number, points: unknown[]}} input `chapters`＝已拍板章数；`points`＝合并件的知识点
 * @param {{normalizeTitle?: (raw: unknown) => string, isPlainObject?: (value: unknown) => boolean}} dependencies
 *   两个**依赖**都由调用方注入：`normalizeTitle`＝`domain-rules` 那一份唯一归一化，
 *   `isPlainObject`＝零依赖叶子 `plain-object.js` 那一份唯一对象判据。本模块零 import（判据在
 *   `test-reader-gap.mjs`），⛔ 不在这里抄第二份归一化或第二份对象判据。
 * @returns {string[]} 逐条点名的问题（空数组＝站得住）
 */
export function budgetProblems(budget, { chapters, points } = {}, dependencies = {}) {
  const { normalizeTitle, isPlainObject } = dependencies ?? {}
  const problems = []
  if (typeof isPlainObject !== 'function') {
    return ['教学点预算的对象判据没有传进来（⛔ 本模块零 import，不抄第二份 isPlainObject；调用方传 plain-object.js 那一份）']
  }
  const c = Number(chapters)
  if (!Number.isSafeInteger(c) || c < 1) {
    return [`教学点预算要按拍板章数算：chapters 必须是正整数（实为 ${JSON.stringify(chapters)}）`]
  }
  if (!isPlainObject(budget)) {
    return [`教学点预算必须是对象（形如 {version:1, chapters, perChapterMax, budget, required[], reference[], cut[]}），实为 ${budget === null ? 'null' : typeof budget}`]
  }
  if (budget.version !== 1) problems.push(`教学点预算的 version 必须是 1（实为 ${JSON.stringify(budget.version)}）`)
  if (budget.chapters !== c) {
    problems.push(`教学点预算的 chapters 必须等于拍板章数 ${c}（实为 ${JSON.stringify(budget.chapters)}）——预算要按已批架构算`)
  }
  if (budget.perChapterMax !== OUTLINE_POINTS_MAX) {
    problems.push(`教学点预算的 perChapterMax 必须是 ${OUTLINE_POINTS_MAX}（全书统一口径，本票不按体式分档；实为 ${JSON.stringify(budget.perChapterMax)}）`)
  }
  if (budget.budget !== c * OUTLINE_POINTS_MAX) {
    problems.push(`教学点预算的 budget 必须等于 chapters × perChapterMax ＝ ${c * OUTLINE_POINTS_MAX}（实为 ${JSON.stringify(budget.budget)}）`)
  }

  // ── 三类条目：数组在、逐项有 title 与它那一句理由 ─────────────────────────────
  const titles = new Map() // 归一化 title → 它出现在哪一类（两两不交判据）
  const seenInClass = {}
  let schemaOk = true
  for (const { key, reason, label } of BUDGET_CLASSES) {
    const list = budget[key]
    if (!Array.isArray(list)) {
      problems.push(`教学点预算的 ${key}（${label}）必须是数组（实为 ${list === null ? 'null' : typeof list}）`)
      schemaOk = false
      continue
    }
    seenInClass[key] = new Set()
    list.forEach((row, at) => {
      const where = `${label}第 ${at + 1} 条`
      if (!isPlainObject(row)) {
        problems.push(`${where} 不是对象（形如 {title, ${reason}}）`)
        schemaOk = false
        return
      }
      const title = typeof row.title === 'string' ? row.title.trim() : ''
      if (title === '') {
        problems.push(`${where} 缺 title（非空字符串）`)
        schemaOk = false
        return
      }
      const why = typeof row[reason] === 'string' ? row[reason].trim() : ''
      if (why === '') problems.push(`${where}「${title}」缺 ${reason}（一句人话说明为什么${label === '裁' ? '裁掉' : '留在这类'}）`)
      if (typeof normalizeTitle !== 'function') return
      const norm = normalizeTitle(title)
      if (norm === '') return
      if (seenInClass[key].has(norm)) {
        problems.push(`${label}里「${title}」出现了两次——同一类里不许重复点名`)
        return
      }
      seenInClass[key].add(norm)
      if (titles.has(norm)) {
        problems.push(`「${title}」同时出现在 ${titles.get(norm)} 与 ${label} 两类里——必教／备查／裁三类必须两两不交`)
        return
      }
      titles.set(norm, label)
    })
  }

  // ── 并集＝合并件归一化 title 全集 ─────────────────────────────────────────────
  if (typeof normalizeTitle !== 'function') {
    problems.push('教学点预算的 title 归一化函数没有传进来（⛔ 本模块不抄第二份归一化；调用方传 domain-rules 的 normalizeKnowledgePointTitle）')
  } else if (!Array.isArray(points)) {
    problems.push('教学点预算要对着合并件的知识点算：points 必须是 knowledgePoints 数组')
  } else {
    const universe = new Set()
    for (const point of points) {
      const norm = normalizeTitle(point?.title)
      if (norm !== '') universe.add(norm)
    }
    const missing = [...universe].filter((norm) => !titles.has(norm))
    const extra = [...titles.keys()].filter((norm) => !universe.has(norm))
    if (missing.length > 0) {
      problems.push(`教学点预算漏了 ${missing.length} 条知识点（三类并起来必须等于合并件的全量 title 全集）：${missing.slice(0, 5).join('、')}${missing.length > 5 ? '……' : ''}`)
    }
    if (extra.length > 0) {
      problems.push(`教学点预算多出 ${extra.length} 条合并件里没有的知识点（三类并起来必须等于全量 title 全集）：${extra.slice(0, 5).join('、')}${extra.length > 5 ? '……' : ''}`)
    }
  }

  // ── 必教条数 ≤ 预算（超了给两条出路） ───────────────────────────────────────
  if (Array.isArray(budget.required)) {
    const verdict = budgetVerdict({ kept: budget.required.length, chapters: c })
    if (!verdict.ok) problems.push(verdict.message)
  }
  if (!schemaOk && problems.length === 0) problems.push('教学点预算的形状不成立')
  return problems
}
