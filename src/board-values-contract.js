/**
 * 第 2 关结论件的 `values.boards` **形状契约 · 唯一出处**（期一实施那一轮；
 * 决定那一轮决定 5／16）。
 *
 * ## 它是什么
 *
 * 这一格是期一**唯一的写侧**：主笔在第 2 关交上来的板块清单，落进 `工作区/决策/05.json` 的
 * `values.boards`，再被 `decisionBoards` 读出来、翻成中文名进基线。三处必须认**同一套**
 * 形状——工具面（`src/agent-tool.js` 组请求体）、服务端写点（`actions/chapters.js` 的 `case 'gate'`）、
 * 读侧的历史坏值点名（`src/workflow/engine.js` 的 `runQualityChecks` 里那一段内联块，
 * 落地时**没有**抽成命名函数——取样：`grep -n "历史坏值" src/workflow/engine.js`）。所以它像
 * `src/explore-confirm-contract.js` 一样是**纯叶子**：常量 ＋ 纯函数、零 I/O、零 import。
 *
 * ## 这一格该长什么样（逐条）
 *
 * 1. **只写编号，⛔ 不抄中文名**（那一轮决定 5）：`string[]`，每项是一条 id
 *    （内置卡 `<组>/<slug>`，如 `assessment/worked-example`；书内自造 `book/<slug>`）。
 *    ⛔ 不带 `label`、⛔ 不写对象数组——中文名由机器在翻译点现查，抄第二份就是第三处会漂的地方。
 * 2. **不写就整格别带**（决定 2／11）：缺席是合法的（用户可以跳过第 2 关 ⇒ 走老路、不报错）。
 *    ⛔ **别填空数组占位**：`[]` 会被读成「这本书一块都不要」（票面 §8 陷阱 2）。
 * 3. **写坏了当场点名**（决定 4 第 ③ 档）：不是字符串数组／元素不是合法 id 形状 ⇒ 写点 400。
 * 4. **`values` 的其余键原样放过**（决定 16）：本模块**只管 `boards` 这一格**，`chapters`（第 3 关）
 *    之类邻居键一个字都不判；`values` 本身不是对象时本模块也**零判据**（那档由工具面自己按
 *    「这一站的结构化值得是对象」拦，服务端照旧「标量／数组当没带」）。
 *
 * ## 它不证明什么（`docs/测试信任边界.md` 总纲：强度必须等于实现）
 *
 * - ⛔ **不证明交上来的编号是 AI 真想要的那几块**：机器只判形状与「在不在身份表／书内那张卡里」
 *   （后者住 `qualityContractLayers` 的翻译点）。「选得对不对」只有人读（`spec §4.4` 的人工边界）。
 * - ⛔ **不证明 `book/<slug>` 那张卡真的存在**：这一层只判 slug 的可作文件名形状；
 *   查不到卡 ⇒ 翻译点点名（`boardIdsMissingCheck` 的 `fail`），⛔ 不是这一层的事。
 * - ⛔ **不证明内置 id 在身份表里**：`valuesBoardsProblems` 只看形状，合理性归身份表那一票。
 *
 * ## 我的枚举面比现实窄在哪里（`AGENTS.md` 判据纪律）
 *
 * ① 内置 id 形状只认**小写 kebab 两段**（`<组>/<slug>`，与 `scripts/gen-board-identity.mjs`
 *    的 `ID_RE` 同形）；大写、下划线、三段以上的写法会被判「不是合法 id 形状」——那是**收窄**，
 *    不是漏判（真卡的文件名今天全是小写 kebab，判据在 `test-board-identity.mjs` 那一侧）。
 * ② `book/<slug>` 的 slug 只否掉**文件系统非法字符**与 `sanitizeFolderName` 会改写的边界
 *    （`<>:"/\|?*` 与控制字符、首尾空白、`.`／`..`、超 60 字）——中文、空格、标点照旧放行，
 *    因为卡文件名就是用户的命名。⛔ 不证明「这张卡在盘上」。
 * ③ 长度**不设上限**：这一路写的是编号，内置 id 最短 22 字（撤掉 `decisionBoards` 的 `<= 20`
 *    正是本票的另一半，见那一轮决定 6）——本模块⛔ 不许偷偷加回一个长度档。
 */

/** 这一格在 `values` 里的键名（`values.boards`）。工具面、写点、读侧点名都用它。 */
export const BOARD_VALUES_CELL = 'boards';

/** 内置卡的 id 形状（`<组>/<slug>`，两段小写 kebab）——与身份表生成器同一条口径。 */
export const BOARD_ID_BUILTIN_RE = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*\/[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

/** 书内自造板块的命名空间前缀（`book/<slug>`；与内置卡永不撞名，那一轮决定 1）。 */
export const BOOK_ID_PREFIX = 'book/';

/** `sanitizeFolderName` 会改写（或直接拒绝）的字符集——卡文件名的形状底线（不是全部合法性）。 */
const BOOK_SLUG_ILLEGAL_RE = /[<>:"/\\|?*\u0000-\u001f]/;

/** 卡文件名去 `.md` 之后允许的最长长度（与 `engine/paths.js` 的 `sanitizeFolderName` 同档，60）。 */
const BOOK_SLUG_MAX = 60;

/**
 * 一条编号的**形状问题**（空数组＝这一项站得住）。
 *
 * @param {unknown} id 待判的编号（`<组>/<slug>` 或 `book/<slug>`）
 * @returns {string[]}
 */
export function boardIdProblems(id) {
	if (typeof id !== 'string' || id.trim() === '') {
		return [`得是非空字符串（⛔ 不写对象／数字／null）`];
	}
	if (id.trim() !== id) {
		return [`首尾带空白（收到 ${JSON.stringify(id)}）——编号逐字比对，空白会让它查不到`];
	}
	if (id.startsWith(BOOK_ID_PREFIX)) {
		const slug = id.slice(BOOK_ID_PREFIX.length);
		if (slug === '' || (slug === '.' || slug === '..')) {
			return [`book/<slug> 的 slug 不能为空、也不能是 . 或 ..`];
		}
		if (slug.length > BOOK_SLUG_MAX) {
			return [`book/<slug> 的 slug 超过 ${BOOK_SLUG_MAX} 字（卡文件名去 .md 之后的上限）`];
		}
		if (BOOK_SLUG_ILLEGAL_RE.test(slug)) {
			return [`book/<slug> 的 slug 里有文件系统非法字符（<>:"/\\|?* 或控制字符）——它就是卡文件名`];
		}
		if (/[. ]+$/.test(slug)) {
			return [`book/<slug> 的 slug 不许以点或空格结尾（卡文件名会被系统吃掉那一截）`];
		}
		return [];
	}
	if (!BOARD_ID_BUILTIN_RE.test(id)) {
		return [`要 <组>/<slug>（小写 kebab 两段，如 assessment/worked-example）或 book/<slug>`];
	}
	return [];
}

/**
 * `values.boards` 这一格的**形状闸**（服务端动作层用它 400 拒收；工具面用它当场抛）。
 *
 * 说的只是**这一格**：`values` 缺席／不是对象 ⇒ 空数组（不是这一格的事）；别的键原样放过。
 *
 * @param {unknown} values 请求体里的 `body.values`（第 2 关那一站的结构化值）
 * @returns {string[]} 问题串数组（空数组＝站得住）
 */
export function valuesBoardsProblems(values) {
	if (values === undefined || values === null) return [];
	if (typeof values !== 'object' || Array.isArray(values)) return [];
	if (!Object.hasOwn(values, BOARD_VALUES_CELL)) return [];
	const boards = values[BOARD_VALUES_CELL];
	if (!Array.isArray(boards)) {
		return [`values.${BOARD_VALUES_CELL} 得是字符串数组（每项是一条板块编号）——收到 ${boards === null ? 'null' : typeof boards}`];
	}
	if (boards.length === 0) {
		return [`values.${BOARD_VALUES_CELL} 是空数组——空数组会被读成「这本书一块都不要」；不想交这一格就整格别带（⛔ 不填空数组占位）`];
	}
	const problems = [];
	boards.forEach((item, index) => {
		for (const problem of boardIdProblems(item)) {
			problems.push(`values.${BOARD_VALUES_CELL} 第 ${index + 1} 项（${describeItem(item)}）${problem}`);
		}
	});
	return problems;
}

/** 报错文案里「那一项长什么样」的短描述（只用来点名，⛔ 不当判据）。 */
function describeItem(item) {
	if (typeof item === 'string') return `「${item}」`;
	if (item === null) return 'null';
	return JSON.stringify(item) ?? String(item);
}
