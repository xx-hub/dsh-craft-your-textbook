/**
 * 机器叫醒消息的**形状契约**（契约来源
 * git 历史里那一轮的收口记录 `## Answer` §3–§4）。
 *
 * 形状一句话：`【工作台】<一句发生了什么> → <一个指针>`。
 *
 * - 单行；≤ 120 code point（按 code point 量，不按 UTF-16 单元）；
 * - `→` 恰好一个；右侧（去首尾空白）只许三种指针：
 *   `workbench_status`／`workbench_act(action=<id>)`／书内相对路径 `工作区/…`；
 * - ⛔ 不内联正文、⛔ 不写 `1./2./3.` 步骤清单——步骤住在 `stage-brief` 的正文里，写两遍必然漂。
 *
 * ## 一个解释：交接块不在形状内（第 3 条）
 *
 * `resume` 清过暂停时，指针行之后会空一行接上 `pauseHandoverBlock`（ADR-0030 决策 4 的
 * 「暂停交接」一次性交付：那一刻还有几个小助手在跑 ＋ §十二 正文）。那一块是**动态知识块**，
 * 不是模板正文，`stage-brief` 里没有它。所以 `injectionShapeProblems()` 只量**第一个空行之前**
 * 的指针行；`\n\n` 之后的内容原样放行。这是本票对 07 的一处解释，⛔ 不改 ADR-0030。
 *
 * 本模块**纯函数、零 import**：三条叫醒路径（`engine.js` 的 `wakeMainAI`、`actions/convert.js`
 * 的 `resume`、`afk-stop.js` 的 `nudgeOnce`）只从这里取正文，⛔ 不再各自手抄一份模板。
 * AFK 停手那条叫醒（`afk-stop.js` 的 `pauseAfkOnUserVoice`）也走 `wakeMainAI`，它的指针行同样
 * 从这份数据取（{@link afkStopNoticeText}）。
 *
 * ## 9 个静默键的文案
 *
 * 同一份契约还管 9 个「按下去主会话一个字都收不到」的键：它们各补一句
 * `【工作台】<一句发生了什么> → <一个指针>`（正文逐字来自当时的「本票注入的 9 句」表）。
 * `【工作台】` 前缀是 07 §3 的模板前缀——它**没有**进 preset 人设（人设只点名「派任务」「催办」
 * 两个 token）；AI 会不会把它当工作台提示并照指针去查，属真机人眼边界（`ADR-0019`）。
 *
 * ## 文案住哪（从那一轮起）
 *
 * 17 条文案（9 条按键指针 ＋ 7 条叫醒模板 ＋ 1 个兜底阶段名）是**数据**，住在
 * `resources/references/notices.json`；本模块只留三件事：填槽、接交接块、量形状。
 * 改一句话不用动 `.js`。
 *
 * ⚠️ **不并进 `resources/references/fragments.json`**：那个登记表的行是**按路径索引的文档切片**
 * （`path`／`disclose`／`manages`），这里是**按动作 id 索引的一句话**，两种行、两个时钟
 * （按键成功那一刻，不是每次 brief 拼装）——ADR-0057 决策 1 明令不许「第二种行」。
 *
 * ⚠️ 走这条路的**边界**：`notices.json` 的键必须是清单里 `workbenchExposure === 'callable'` 的动作
 * （`test/test-contract-action-catalog.mjs` 守着）——否则那个键永远点不到，而 `keyNoticeText()`
 * 会静默返回 `null`，症状是「那颗键不再注入」而没有任何东西会红。
 */

import notices from '../../resources/references/notices.json' with { type: 'json' }

/** 把模板里的 `{名字}` 换成值（用 split/join：值里带 `$&` 也不会被当替换模式）。 */
function fill(template, slots) {
  let text = template
  for (const [name, value] of Object.entries(slots)) text = text.split(`{${name}}`).join(String(value))
  return text
}

/** 指针行长度上限（code point）。07 §3 定的数。 */
const MAX_CODE_POINTS = 120

/** 书名在提示里的长度上限（code point）：书名可能很长，塞进 120 的指针行会把指针挤掉。 */
const MAX_BOOK_CODE_POINTS = 12

/** 没有书名时的那一格（老书／入库前的调用）：⛔ 不编一个假书名，只说「这本书」。 */
const BOOK_FALLBACK = '这本书'

/**
 * 书名进提示前的**唯一**截断点（12 code point，按 code point 量、不按 UTF-16 单元）。
 *
 * 为什么是 12：指针行硬上限 120 code point（07 §3），而五条模板里最长的那条留给书名的余量
 * 只有十几格；名字再长就该由人与书单去认，不该把指针挤出行外。截断**不落省略号**：
 * 三个点也是 code point，会与「指针行恰好 ≤120」那条判据抢配额。
 *
 * @param {unknown} name 书名（可空）
 * @returns {string} 12 code point 以内的书名；空 → 「这本书」
 */
export function bookNameForNotice(name) {
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (trimmed === '') return BOOK_FALLBACK
  const points = [...trimmed]
  return points.length <= MAX_BOOK_CODE_POINTS ? trimmed : points.slice(0, MAX_BOOK_CODE_POINTS).join('')
}

/**
 * 正文**一律带书名**的兜底：模板已经把书名放在自然位置时原样放行；没放时补在
 * `【工作台…】` 前缀之后（没有前缀就放最前）。
 *
 * 它是 `engine.js` 的 `noticeMessage` 里那一道「所有 notice 都带书名」的实现，也供判据
 * 算期望（⛔ 测试里不手抄第二份插入规则）。
 *
 * @param {string} text 正文
 * @param {unknown} name 书名（空 ⇒ 不改）
 * @returns {string}
 */
export function withBookName(text, name) {
  if (typeof text !== 'string' || text === '') return text
  const trimmed = typeof name === 'string' ? name.trim() : ''
  if (trimmed === '') return text
  const book = bookNameForNotice(trimmed)
  if (text.includes(`《${book}》`)) return text
  // ① 指针行（`【工作台…】…`）：书名紧跟前缀，形状契约（前缀／箭头／指针）一个字不动。
  const prefix = /^【工作台[^】]*】/u.exec(text)
  if (prefix !== null) return `${prefix[0]}《${book}》${text.slice(prefix[0].length)}`
  // ② 带表情开头的广播句（`🚫 交工被拒：…`／`💡 …`／`▶ 已继续`）：行首那几个符号是**识别标记**，
  //    书名放到第一行末尾，⛔ 不把「🚫 交工被拒」拆开（界面与既有判据按行首认这一行）。
  const emojiLead = /^(?:\p{Extended_Pictographic}|\uFE0F)+/u.exec(text)
  if (emojiLead !== null) {
    const newline = text.indexOf('\n')
    const head = newline === -1 ? text : text.slice(0, newline)
    const tail = newline === -1 ? '' : text.slice(newline)
    return `${head}（《${book}》）${tail}`
  }
  // ③ 其余（普通一句话）：书名放最前。
  return `《${book}》${text}`
}

/** 指针行必须以 `【工作台…】` 开头（ADR-0057 决策 6 的第二条 Amendment）。
 *  ⚠️ 只量「开头与收尾」，⛔ 不锁词表：persona 认的是 `【工作台派任务 · ` 这个更窄的形状，
 *  锁死词表会逼着「改注入面」与「改 persona」永远同批改。 */
const PREFIX_PATTERN = /^【工作台[^】]*】/u

/** `→` 右侧的白名单（ADR-0057 决策 6 第二条 Amendment：三种指针，第三种是主力）。
 *  ⛔ 不含语料条目名：2026-11-27 加过一条、至今没有产出方，ADR-0060 决策 7 已删；
 *  留着会让人以为指针能指语料条目，而指针只指工作台动作与书内路径。 */
const POINTER_PATTERN = /^(workbench_status|workbench_act\(action=[a-z0-9-]+\)|工作区\/.+)$/u

/** 编号步骤行：`1. `／`2、` 这类。首行之外的正文里出现即违规。 */
const STEP_LINE_PATTERN = /^\s*\d+[.、]\s/u

/**
 * 量一条叫醒消息的**指针行**合不合形状契约。
 *
 * @param {string} text 整条消息正文（`resume` 的交接块由 `\n\n` 分隔，不参与量）
 * @returns {string[]} 问题描述数组；空数组 ⇒ 合规
 */
export function injectionShapeProblems(text) {
  if (typeof text !== 'string' || text.trim() === '') return ['正文为空']
  const problems = []
  // 契约只量指针行：第一个空行之后是动态块（resume 的暂停交接），原样放行。
  const separator = text.indexOf('\n\n')
  const shapePart = separator === -1 ? text : text.slice(0, separator)
  const lines = shapePart.split('\n')
  if (lines.length !== 1) problems.push(`指针行不止一行（${lines.length} 行）`)
  if (lines.some((line) => STEP_LINE_PATTERN.test(line))) problems.push('出现编号步骤行（1./2./3. 或 1、）')
  const pointerLine = lines[0] ?? ''
  // 前缀：形状契约的 `【工作台】<一句> → <指针>` 那一半（从那一轮起量）。
  // 少了它，AI 读到的就是一句普通的话，认不出这是工作台的机器指针。
  if (!PREFIX_PATTERN.test(pointerLine)) problems.push('指针行没有「【工作台…】」前缀')
  const length = [...pointerLine].length
  if (length > MAX_CODE_POINTS) {
    problems.push(`指针行超长（${length} code point，上限 ${MAX_CODE_POINTS}）`)
  }
  const arrowCount = [...pointerLine].filter((character) => character === '→').length
  if (arrowCount === 0) {
    problems.push('没有指针箭头「→」（应恰一个）')
  } else if (arrowCount > 1) {
    problems.push(`指针箭头「→」出现 ${arrowCount} 次（应恰一个）`)
  } else {
    const right = pointerLine.slice(pointerLine.indexOf('→') + 1).trim()
    if (!POINTER_PATTERN.test(right)) {
      problems.push(`箭头右侧不是白名单指针：${right === '' ? '（空）' : right}`)
    }
  }
  return problems
}

/**
 * 交办唤醒：轮到 AI 做这一站。
 *
 * @param {string} label 界面词阶段名（调用方已过 `stageLabelHuman`）
 * @param {unknown} [book] 书名（12 code point 截断；空 → 「这本书」）
 * @returns {string}
 */
export function taskNoticeText(label, book = null) {
  return fill(notices.wake.task, { label, book: bookNameForNotice(book) })
}

/**
 * 重启续跑：宿主崩溃／重启之后，启动恢复把这一站重新交给主 AI（2026-12-12 崩溃恢复那一轮）。
 *
 * 与 `taskNoticeText` 的唯一区别是**开头那四个字**：读对话流的人（和 AI 自己）要能一眼分出
 * 「这是重启后接上的」而不是「机器又新派了一站」。指针仍是 `stage-brief`（步骤住在那儿）。
 *
 * @param {string} label 界面词阶段名（调用方已过 `stageLabelHuman`）
 * @param {unknown} [book] 书名（12 code point 截断；空 → 「这本书」）
 * @returns {string}
 */
export function restartNoticeText(label, book = null) {
  return fill(notices.wake.restart, { label, book: bookNameForNotice(book) })
}

/**
 * 恢复唤醒：用户点了「让 AI 接着干」。
 *
 * @param {string} label 阶段名；空则用「当前环节」
 * @param {string|null} [handover] 暂停交接块；非空时在指针行后空一行**原样**追加
 * @param {unknown} [book] 书名（12 code point 截断）
 * @returns {string}
 */
export function resumeNoticeText(label, handover = null, book = null) {
  const pointerLine = fill(notices.wake.resume, {
    label: label || notices.wake.resumeFallbackLabel,
    book: bookNameForNotice(book),
  })
  if (handover === null || handover === undefined || handover === '') return pointerLine
  return `${pointerLine}\n\n${handover}`
}

/**
 * AFK 催办：自动跑看起来卡住了。
 *
 * @param {number} minutes 多久没动静（分钟）
 * @param {unknown} [book] 书名（12 code point 截断）
 * @returns {string}
 */
export function afkNudgeText(minutes, book = null) {
  return fill(notices.wake.afk, { minutes, book: bookNameForNotice(book) })
}

/**
 * AFK 主 AI 结束了本轮却没动手时的再叫醒。
 *
 * 与 `taskNoticeText` 的不同只在**把它叫回来的理由**：上一轮已经结束了，机器按上一条派单
 * 再叫一次（⛔ 不重新派单、⛔ 不改轮次上限）。指针仍是 `stage-brief`——步骤住在那儿。
 *
 * @param {unknown} [book] 书名（12 code point 截断）
 * @returns {string}
 */
export function noActionNoticeText(book = null) {
  return fill(notices.wake.noAction, { book: bookNameForNotice(book) })
}

/**
 * AFK **停手**：用户开口之后自动跑不再替他拍板，要主笔按 §十二 收回在跑的小助手
 * （`ADR-0049` 2026-12-11 Amendment 的停手语义）。
 *
 * 只给**指针行**；那一刻的在跑数与 §十二 正文由 `wakeMainAI` 的交接块追加在 `\n\n` 之后
 * （`engine.js` 的 `afkStopHandoverBlock`，形状同 `resumeNoticeText` 的暂停交接块）。
 *
 * @returns {string}
 */
export function afkStopNoticeText(book = null) {
  return fill(notices.wake.afkStop, { book: bookNameForNotice(book) })
}

/**
 * 建档之后补的那一句（2026-12-11 19:11 事故的兜底，2026-12-12 会话收口那一轮）。
 *
 * 事故里旧的删除播报**救不回来**：它正文里没有书名，落进会话之后无法追溯是哪本书。
 * 所以真正让人不再误读的一刀是**新书建档那一刻**就说清「此前那些『这本书』的提示都不是说它」。
 *
 * 不是动作键、也不在 wake 五条模板里 ⇒ 单句住在这一处（⛔ 不在 `books.js` 再手抄一份）。
 *
 * @param {unknown} book 书名
 * @returns {string}
 */
export function bookCreatedNoticeText(book) {
  return `【工作台】《${bookNameForNotice(book)}》已建档；此前那些「这本书」的提示都不是说它 → workbench_status`
}

/**
 * 「叫醒 AI」那颗键的字（**唯一出处**：账本 `data.cta.label` 与屏上按钮同取这一份）。
 *
 * commit bc7d29d8：3 次仍叫不醒时落的 hint 带 `data.cta={action:'resume', label}`，
 * 复用既有的 `resume` 动作——⛔ 不新造动作、⛔ 不绕过宿主自己开回合。
 */
export const WAKE_CTA_LABEL = '叫醒 AI'

/**
 * `wakeMainAI` 的 `reason` → **人话**（⛔ 不把内部键名直接印上屏／账本）。
 *
 * 词表随 `engine.js` 的 `WAKE_REASONS` 走；这里只管翻译。未登记的值给一句「原因没记下来」，
 * 不猜——宁可少说一句，也不把 `deliver-failed` 这种机器词丢给用户。
 */
const WAKE_REASON_HUMAN = Object.freeze({
  'no-meta': '这本书的登记读不出来',
  demo: '演示书没有可叫的主 AI',
  'no-session': '这本书还没绑定会话',
  'no-agent': '注册表里还没有这本书的会话',
  'deliver-failed': '叫醒消息没送达',
})

/**
 * 叫醒失败的原因（人话）。
 *
 * @param {string} reason `WAKE_REASONS` 的失败值
 * @returns {string}
 */
export function wakeFailureReasonText(reason) {
  return WAKE_REASON_HUMAN[reason] ?? '原因没记下来'
}

/**
 * 启动恢复第 N 次没叫醒时的账本文案（commit bc7d29d8）。
 *
 * 两件事都在一句话里：「哪一次、为什么」＋「现在还能做什么」。保留「请发一句话」这半句是
 * **兜底**，不是唯一出路——试满之后那颗键才是主出口（见 `wakeCtaHintText`）。
 *
 * @param {string} reason 失败原因（`WAKE_REASONS`）
 * @param {number} attempt 第几次（1 起）
 * @param {number} total 一共试几次
 * @returns {string}
 */
export function wakeFailureHintText(reason, attempt, total) {
  return `⚠️ 重启后没能把 AI 叫醒，请发一句话让它继续（第 ${attempt}/${total} 次：${wakeFailureReasonText(reason)}）`
}

/**
 * 试满仍失败 ⇒ 那颗键出场时的那条账本文案。
 *
 * @param {string} reason 最后一次失败原因
 * @param {number} total 一共试了几次
 * @returns {string}
 */
export function wakeCtaHintText(reason, total) {
  return `⚠️ 重启后没能把 AI 叫醒（试了 ${total} 次：${wakeFailureReasonText(reason)}）。点下面的「${WAKE_CTA_LABEL}」再试一次，也可以发一句话让它继续。`
}

/** 点那颗键之后叫醒成功的那条账（`data.woke === true`）。 */
export function wakeOkHintText() {
  return '✅ 已经把 AI 叫醒，接着往下做。'
}

/**
 * 宿主那一侧说「这个会话叫不动了」时的人话（2026-12-12 崩溃恢复那一轮）。
 *
 * 三个码来自 `engine.js` 的 `RESOLVE_CODES`（快照 `docs/reference/dsh-session-controller-contracts.md`），
 * 只有这三个进这张表：`gateway/internal` 是「宿主内部出错」，重试还有意义，不进终态。
 */
const WAKE_CODE_HUMAN = Object.freeze({
  'session/not-found': '宿主里找不到这本书的会话',
  'session/agent-busy': '这个会话归小助手路由占用，工作台推不动它',
  'session/writer-held': '会话被另一个进程占着，一直没放',
})

/**
 * 自动续跑**停下来**时的那条账（答案型码把重检预算花完之后；2026-12-14 `retro-1214-wake/04` 改口径）。
 *
 * 三条规矩（都是被真机证伪过一次换来的）：
 * ① **只说机器真做得到的出口**：工作台**这一版不会**把 `meta.session` 换到新会话（`grep 'state.session *=' src`
 *    今天 0 命中），所以⛔ 不再说「新开一个会话接着写」——那是指一条产品没有的路。
 * ② **如实说「需要人处理」，并写清是什么事**：会话在宿主里找不到（多半被归档/删了）、归小助手路由占着、
 *    或被另一个进程锁着——三种的处置人不同，文案分开写。
 * ③ **报次数**：宿主连问了几次、最后一次的码是什么，人要判断「值不值得再点一次」。
 *
 * @param {string} code 宿主码（`RESOLVE_CODES` 的取值）
 * @param {{attempts?: number}} [details] `attempts`＝重检预算（生产常量；缺省只说「连续多次」）
 * @returns {string}
 */
export function wakeTerminalHintText(code, details = {}) {
  const times = Number.isFinite(details.attempts) && details.attempts > 0 ? `连续 ${details.attempts} 次` : '连续多次'
  const why = code === 'session/not-found'
    ? `宿主${times}都说这本书的会话不存在（多半是被归档或删掉了）`
    : code === 'session/agent-busy'
      ? `这个会话${times}都归小助手路由占着，工作台推不动它`
      : code === 'session/writer-held'
        ? `会话${times}都被另一个进程占着、一直没放`
        : `这本书的会话${times}都叫不动`
  return `⚠️ 自动续跑停了，需要人处理：${why}。工作台这一版不会自动换会话，书停在这里；`
    + '把上面那件事处理掉（恢复会话／等小助手收工／关掉另一个进程）之后再点「叫醒 AI」。'
}

/**
 * 答案型码**第一次**报回来时的那条账（重检还没花完预算；2026-12-14 `retro-1214-wake/04`）。
 *
 * 与 {@link wakeTerminalHintText} 的区别：这一条说的是「**暂时**，我还会再问」——所以必须报
 * 下一次的时刻与第几次；⛔ 不许在这里写「停了」「需要人处理」，那会让一次瞬时答案变成一次判决。
 *
 * @param {string} code 宿主码
 * @param {{at?: Date|number, attempt?: number, limit?: number}} [details]
 * @returns {string}
 */
export function terminalRecheckHintText(code, details = {}) {
  const attempt = Number.isFinite(details.attempt) && details.attempt > 0 ? details.attempt : 1
  const limit = Number.isFinite(details.limit) && details.limit > 0 ? details.limit : null
  const at = details.at === undefined ? null : new Date(details.at)
  const when = at === null || Number.isNaN(at.getTime())
    ? '过一会儿'
    : `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  const what = code === 'session/agent-busy'
    ? '这本书的会话这一刻归小助手路由占着'
    : '这本书的会话这一刻在宿主里找不到'
  const budget = limit === null ? `第 ${attempt} 次问` : `第 ${attempt}/${limit} 次问`
  return `⚠️ ${what}（${budget}）——书还在跑、没坏，我会在 ${when} 再问一次；`
    + '问够了还是这样才算真的没了，那时我会再说一次。'
}

/**
 * 点那颗键之后**再失败**的账：再记一条，并把出口仍指向那颗键（⛔ 不无限自动重试）。
 *
 * @param {string} reason 这一次的失败原因
 * @returns {string}
 */
export function wakeStillFailedHintText(reason) {
  return `⚠️ 又叫了一次还是没叫醒（${wakeFailureReasonText(reason)}）。可以再点「${WAKE_CTA_LABEL}」试一次。`
}

/**
 * 「**这一刻还没问到这个宿主有没有叫醒能力**」那条账（2026-12-14 `retro-1214-wake/03` 改口径）。
 *
 * 上一版说的是「这个进程没有会话控制面……它不负责推进这本书」——被真机证伪了：同一个 pid
 * （936014）在三个多小时后照样叫得醒，而那句「没有」把一次**冷启动抢跑**说成了机器的属性，
 * 还指了一条当时点不到的路（自动跑开着时那颗键不出现）。这一版只承诺三件机器真做得到的事：
 *
 * ① 说清**这是暂时的**（还没问到，不是没有），并报第几次问；
 * ② 说清**下一次什么时候再问**（重检时刻，机器真的排了定时器）；
 * ③ 给一条**此刻就能用**的自助出口：直接在这本书里发一句话让它继续（不依赖界面上的键）。
 *
 * ⛔ 不写内部码（`no-resolver` 只进 `meta.recovery.lastCode` 与宿主日志）；
 * ⛔ 不写「第 N/M 次」那种退避链形状——这不是退避链的一跳，是**重检**（`attempts`／`nextAt` 在 meta 里）。
 *
 * @param {number} [pid] 说这句话的进程号（缺省取当前进程）
 * @param {{at?: Date|number, attempt?: number}} [details] `at`＝下一次重检时刻；`attempt`＝本程第几次问
 * @returns {string}
 */
export function hostCannotWakeHintText(pid = process.pid, details = {}) {
  const attempt = Number.isFinite(details.attempt) && details.attempt > 0 ? details.attempt : 1
  const at = details.at === undefined ? null : new Date(details.at)
  const when = at === null || Number.isNaN(at.getTime())
    ? '过一会儿'
    : `${String(at.getHours()).padStart(2, '0')}:${String(at.getMinutes()).padStart(2, '0')}`
  return `⚠️ 这个进程（pid ${pid}）还没拿到会话控制面——这是暂时的（还没问到，不是没有；第 ${attempt} 次问），书还在跑、没坏。`
    + `我会在 ${when} 再问一次，拿到就叫醒它；等不及可以直接在这本书里发一句话让它继续。`
}


/**
 * 路由行：这一站该派哪一件活、用哪条语料 skill、走哪个工作台动作
 * （ADR-0061 决策 2 · commit 7f19ea1e）。
 *
 * ⚠️ skill 名在 `→` **左边**（ADR-0060 决策 7：指针只指工作台动作与书内路径）；
 * 括号里带 `dispatchKind`（`agent-assign` 仍收它，ADR-0061 决策 4）；多单位只**报数**
 * （`{more}` 形如 `· 还要写 2 章 `），清单进站卡、⛔ 不塞回这一行。
 *
 * @param {object} input
 * @param {string} input.label 单元标签（`写第 2 章`／`铺章`／`终检第 5 路`…）
 * @param {string} input.skill 语料 skill 名（`corpusSkillName(shapeRel)` 现算）
 * @param {string} input.kind 派单档名（`DISPATCH_SPECS` 的键）
 * @param {string} [input.more] 多单位报数（空串＝单单位）
 * @param {unknown} [input.book] 书名（12 code point 截断）
 * @returns {string}
 */
export function routeNoticeText({ label, skill, kind, more = '', book = null }) {
  return fill(notices.wake.route, { label, skill, kind, more, book: bookNameForNotice(book) })
}

/**
 * 9 个静默键的文案表（从那一轮起数据在
 * `resources/references/notices.json` 的 `keys`，这里只是同一份数据的只读视图）：键＝canonical action id。
 *
 * 为什么补这 9 个、不补那 4 个，写在 git 历史里那一轮的收口记录（`## Answer` §1） 与 ADR-0057 决策 6：
 * 36 个可点键里**补 9 个、不补 4 个**。⛔ 不在这里拼字符串、不内联正文：一句一条、
 * 指针只许 07 §3 的白名单（`injectionShapeProblems` 会量）。
 */
export const KEY_NOTICE_TEXTS = Object.freeze({ ...notices.keys })

/**
 * `textbook/hint` 的 `data.machine` 取值：这一笔是「按键成功那一刻」的机器指针。
 *
 * ⚠️ 与 `chapter-assemble`／`human-action` 同住 `machine` 这一栏，但是**另一档**：指针行
 * 原样开口（⛔ 不加 `💡`——那是「提示」那一型的装饰，不是机器指针的前缀）。
 */
export const KEY_NOTICE_MARKER = 'key-notice'

/**
 * 按键成功那一刻要注入主会话的那一句。
 *
 * 未命中返回 `null`：4 个**不补**的键（`wizard-suggest`／`suggest-words`／`pattern-analyze`／
 * `settings`）与拼错的 id 都走它——「不补也是一条决定」，机器面要能查得到。
 *
 * `vars` 只认 `{book}` 一格（今天的 `book-delete`）；模板没有 `{book}` 时原样返回，所以九个键
 * 里另外八个的调用点一个字都不用改。无 `vars` ⇒ 书名回落到「这本书」（⛔ 不把 `{book}` 漏上屏）。
 *
 * @param {string} action canonical action id
 * @param {{book?: unknown}|null} [vars]
 * @returns {string|null}
 */
export function keyNoticeText(action, vars = null) {
  // ⚠️ 用 `Object.hasOwn`：`keyNoticeText('constructor')` 这类原型链上的名字也必须落 null
  // （直接 `KEY_NOTICE_TEXTS[action]` 会拿到函数本身，那会让调用点把一坨代码塞进会话）。
  if (!Object.hasOwn(KEY_NOTICE_TEXTS, action)) return null
  const template = KEY_NOTICE_TEXTS[action]
  if (!template.includes('{book}')) return template
  const book = vars !== null && typeof vars === 'object' ? vars.book : null
  return fill(template, { book: bookNameForNotice(book) })
}
