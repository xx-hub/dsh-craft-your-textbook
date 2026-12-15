/**
 * 板块名的归一化与命中口径 · **零依赖叶子**（期一实施那一轮）。
 *
 * ## 为什么是一份
 *
 * 收归前「同一张卡在四种声明位置读出四个名字」是两侧分道的上游病根（`ADR-0050`「背景」：
 * 工作台判 `63/63` 绿、发布包判 `0/63` 红）。dsh 侧当时有**四份**口径：
 *
 * - `engine.js` 的 `parseStyleSpecList`：原样（不剥括注、不剥装饰、限 20 字）；
 * - `engine.js` 的 `parseDesignBoards`：剥括注 ＋ 限 20 字 ＋ 去重；
 * - `chapter-handbook.js` 的 `normalizedHeadingName`：去装饰／编号／冒号后截断，**不剥括注**；
 * - `engine.js` 判据那一格：裸子串（`!segment.includes(board)`，零归一化）。
 *
 * 现在四个读点都调本文件：`normalizeBoardName()` 判「这一串读成哪个名字」，
 * `boardNameHit()`／`boardPresentInText()` 判「那个名字在正文里算不算在场」。
 * `src/` 内不再有第二份「剥括注／去装饰／截断」的实现（截断**根本不在本文件**：
 * 本函数⛔不设长度上限，长度过滤留在各调用点自己的那一档，见下）。
 *
 * ## 归一化口径（一处，逐字）
 *
 * 1. 去 markdown 装饰：`**` 与反引号；2. 去行首标题号 `#{1,6}` 与列表项壳 `-`／`*`／`+`；
 * 3. 去行首中文序号（`一、`）与阿拉伯编号（`1.`／`3.1`）；4. **剥括注**（全角与半角，可叠）；
 * 5. 首个冒号之后全截（`章首情境：一个具体案例` ⇒ `章首情境`）；6. 去全部空白；
 * 7. **不设长度上限**——⛔ 本函数不截断、也不丢弃长名字。
 *
 * ⚠️ **调用点各留各的过滤**（当时的边界，别在本票撤掉）：`parseStyleSpecList` 与
 * `parseDesignBoards` 仍保留各自的 `<= 20` 长度档（它们读中文名，最长 13 字）；撤那两道是
 * 那一轮决定 6 明写「只撤 `decisionBoards` 那一路」之外的活。
 *
 * ## 命中口径（一处，逐字；与 `resources/references/board-contract.md` 第一张表 R1 那一格逐字一致）
 *
 * 一个板块名在正文里算「在场」，当且仅当某一行的名字归一化后等于它、或以它开头；任意位置子串不算。
 *
 * 为什么认**前缀**、⛔ 不认任意位置子串（那一轮决定 3 末段要求「一处明写」）：
 *
 * - 前缀是收归前**两处读点**的既有口径（`isDeclaredBoardName`：`name === board || name.startsWith(board)`），
 *   判据侧是唯一的例外（裸子串）——收归对齐多数派，只动那一处，不把三处一起改口径；
 * - 前缀**严格窄于**子串：正文散文里提一句板块名不算「那一块在」，正是「按章计数」这条判据
 *   要治的静默假绿（子串口径下，章里只要有人顺嘴提一句就判绿）；
 * - 盘上两本有读数的真书实测**读数不变**（`结构化分析技术入门` 63/63、`无声的战争·建库版` 60/60，
 *   前缀命中数与子串命中数逐格相同）⇒ 这是收窄误报、不动真书读数的一步。
 *
 * ## 我的枚举面比现实窄在哪里（`AGENTS.md` 判据纪律）
 *
 * ① **只认这七条**：括注之内不能有嵌套括号之外的奇怪写法（注释性括注、书名号都不在面内）；
 *   同义改写（「拆一道例题」之于「例题演练」）⛔ 抓不到——归一化不是语义匹配。
 * ② **冒号后全截是有损的**：`章首情境：待定` 与 `章首情境` 归一化后同名，本文件判不出区别。
 * ③ **前缀认名字、认不出处**：一行 `## 例题演练与误区` 归一化后**以** `例题演练` 开头，
 *   算命中（这是前缀口径的固有放宽，⛔ 不是子串那种「句中任意位置」的放宽）。
 * ④ **不认长度**：`normalizeBoardName` 对 21 字与 20 字一视同仁；哪一档被丢掉由调用点决定，
 *   本文件不证明「长名字一定进得来」。⚠️ 期一实施从那一轮起：`decisionBoards`（读编号那一路）
 *   **没有**长度档，`parseStyleSpecList`／`parseDesignBoards`（读中文名那两路）**仍有** `<= 20`
 *   ——三条路今天不是同一档，别把「本文件不截断」读成「处处都不截断」。
 * ⑤ **两侧语义不同源**：本文件只在 dsh 内成立；Python 侧（`skill-offline/scripts/check_book.py` 的
 *   `strip_markdown_item`，且正文判据是裸子串）⛔ 不共用这个函数——跨语言面是
 *   「契约 md 规则表 ＋ 两侧各自实现 ＋ 夹具对拍」（`ADR-0050` 决策 2），本文件⛔ 不证明两侧语义相同。
 */

/**
 * 把一串声明／标题／正文行归一化成**板块名**（口径见文件头，七条；⛔ 不截断）。
 *
 * @param {unknown} value 待归一化的名字（非字符串按 `String()` 转，`null`／`undefined` ⇒ 空串）
 * @returns {string} 归一化后的名字；归一化后为空 ⇒ 空串
 */
export function normalizeBoardName(value) {
  let name = String(value ?? '')
  name = name.replace(/\*\*/g, '').replace(/`/g, '')
  name = name.trim()
  name = name.replace(/^#{1,6}\s*/, '')
  name = name.replace(/^[-*+]\s*/, '')
  name = name.replace(/^[一二三四五六七八九十]+\s*[、.．]\s*/, '')
  // 阿拉伯编号的形态逐字照 `normalizedHeadingName`（那一轮决定 3 的「以它为底」）：
  // 编号与名字之间的点号是**可省的**（`3 个要点` 也要剥成 `个要点`），这一档有意不收紧。
  name = name.replace(/^\d+(?:\.\d+)*[、.．]?\s*/, '')
  // 剥括注：先剥、再截冒号——`章首情境（附：说明）` 这种括号里有冒号的形状，先截会把括号弄成半截。
  // 循环几轮是为了叠层括注（`（甲（乙））`）；上限六轮，超出的部分按字面留下（⛔ 不静默丢尾）。
  for (let round = 0; round < 6; round += 1) {
    const stripped = name.replace(/[（(][^（）()]*[）)]/g, '')
    if (stripped === name) break
    name = stripped
  }
  name = name.replace(/[：:][\s\S]*$/, '')
  name = name.replace(/\s+/g, '')
  return name
}

/**
 * 归一化后的**一个名字**是否命中**一个板块名**：等于、或以它开头（命中口径见文件头，一处）。
 *
 * @param {string} name 已归一化的名字（调用方先过 `normalizeBoardName`）
 * @param {string} boardName 已归一化的板块名
 * @returns {boolean}
 */
export function boardNameHit(name, boardName) {
  if (typeof name !== 'string' || typeof boardName !== 'string') return false
  if (name === '' || boardName === '') return false
  return name === boardName || name.startsWith(boardName)
}

/**
 * 板块名在**一段正文**里算不算在场：逐行归一化后走 `boardNameHit`（与 `boardNameHit` 同一口径）。
 *
 * ⚠️ 逐行而不是整段：命中口径是「某一行的名字归一化后等于或以它开头」，整段拼起来再前缀匹配
 * 会把「上一行的尾巴 ＋ 下一行的开头」拼成一个假命中。
 *
 * @param {unknown} text 正文（章文一段）
 * @param {unknown} boardName 板块名（可未归一化：这里会再过一次 `normalizeBoardName`）
 * @returns {boolean}
 */
export function boardPresentInText(text, boardName) {
  const target = normalizeBoardName(boardName)
  if (target === '') return false
  const lines = String(text ?? '').split('\n')
  for (const line of lines) {
    if (boardNameHit(normalizeBoardName(line), target)) return true
  }
  return false
}
