/**
 * 提示词包（`resources/references/{forms,routes,styles,sizes,stages}/<slug>.md`）与体式资产的
 * **加载期契约 · 唯一出处**（`ADR-0058` 决策 1–4，承 `ADR-0051` 决策 1／2／7）。
 *
 * ## 它是什么
 *
 * 一份包＝H1 ＋ 一句 ＋ `## 机器面`（json 围栏）＋ `## 铁律`（3–7 条）＋可选 `## 例子`。机器面
 * **只有一处出处**——包里 `## 机器面` 那一节的 ```json 围栏块。本模块把那份文件读成一条结构化
 * 答案，并在**加载期**拒收坏包；`ADR-0058` 决策 6 的「坏包不让进选择」落在这里，跨行 lint
 * （id 撞名／同站 must>2／未知站名）由 {@link packLintProblems} 另给，⛔ 不在本模块里顶替写点 400。
 *
 * **体式是 `genre` 轴的一种包**：{@link parseFormAsset} 先走包面的全部校验，再补两条只有体式才
 * 成立的（`axis` 必须是 `genre`、围栏里⛔ 不许有 `label`）。`guide` 字段仍是 `## 铁律` 整节正文
 * ——旧 `{{体式写法指引}}` 槽在 02 之前照它拼。
 *
 * 它是**零 import 的纯叶子**（与 `src/board-values-contract.js` 同档）：常量 ＋ 纯函数、零 I/O、
 * 零 `import`。消费者（第 2 关写点的形状闸、基线 L1 的读点、交付期的环境面检查、生成器与判据）
 * 读同一份，⛔ 不各写一遍「围栏怎么切」「机器面键闭集怎么判」。
 *
 * ## 包面（`spec.md` §3.1／§3.2）
 *
 * 1. **正文只留三节**：`## 机器面`／`## 铁律`／可选 `## 例子`；§3.2 的键闭集之外⛔ 不加
 *    `label`／`kind`／`type`（显示名唯一出处是 H1）。
 * 2. **正文（除 `## 机器面` 整节）≤40 行／≤2,000 字符**；铁律 3–7 条、单条 ≤800 字符；
 *    例子 ≤5 行（`ADR-0058` 决策 1）。
 * 3. **机器面必填** `id`／`axis`／`value`／`stages`／`agents`／`priority`／`version`；可选
 *    `requires`／`waives`／`boards`／`supports`／`checks`／`checkScope`／`styleSections`。
 * 4. **文件名 slug == 围栏里的 `id`**（slug＝文件名去 `.md`，由调用方给；⛔ 本模块不读盘）。
 * 5. **`genre` 必须带 `boards`／`supports`**（`formSelectionProblems` 要读它们）；**非 genre 不许**
 *    带 `boards`／`supports`／`checks`／`checkScope`／`styleSections`（只 genre 轴用）。
 * 6. **`checkScope` 两桶并集逐字等于 `checks`、不许重叠**（判决书按单元只判该单元的那几键）。
 * 7. **`boards` 非空、无重复、每个 id 都在身份表里**；正文里出现的 `id（中文名）` 注解与身份表
 *    逐字一致（`ADR-0051` 决策 3 末段）——中文名只能当注解。
 * 8. **`supports` 只认 `route`／`selection` 两维**，两维都非空、都落在闭集里
 *    （`route` 只有 `blueprint`／`human`，`selection` 有 `full`／`excerpt`，`ADR-0070` 决策 6）。
 *
 * ## 它不证明什么（`docs/测试信任边界.md` 总纲：强度必须等于实现）
 *
 * - ⛔ **不证明这份包适不适合这门课**：条数与预算是形状判据；铁律写得够不够、`boards` 选得对
 *   不对，只有人读（`ADR-0058`「不证明面」）。
 * - ⛔ **不证明 `supports` 覆盖了某本真书的 `route × 选材`**：那是**写点**那一档的事
 *   （`ADR-0051` 决策 6 第二行），本模块只判「这两维自己合不合法学」。
 * - ⛔ **不证明文件名与盘上目录对得上**：slug 由调用方给（本模块零 I/O），「这一份是不是真住在
 *   五族目录下」那一跳归读它的那一处。
 * - ⛔ **不证明铁律写得好**：只判 3–7 条、单条 ≤800 字符（`ADR-0058` 决策 1／6 第 8 条）。
 *
 * ## 我的枚举面比现实窄在哪里（`AGENTS.md` 判据纪律）
 *
 * ① **注解只认全角括注一种写法**：`id（中文名）`。半角 `id(中文名)`、缺注解、把中文名写在句子
 *    别处（「疑难点这一块」）都**不在面内**——那是「出现的中文名必须逐字」的下限，不是「每个
 *    id 都必须带注解」。所以**漏注解不判**，只有「写了但写错」才拒收。
 * ② **id 的**形状**不在这里判**：体式的 `boards` id 只问「在不在身份表里」，形状与长度归身份表
 *    那一份（`src/board-values-contract.js` 的 `BOARD_ID_BUILTIN_RE`）。⛔ 不在本文件里抄第二份
 *    正则（同一个形状两份实现＝改一处不红，先例见 `scripts/gen-board-identity.mjs` 的 `ID_RE`）。
 *    代价照实：`book/<slug>` 这类书内自造 id 也不在身份表里 ⇒ 一律拒收。
 * ③ **围栏只认 `## 机器面` 这一节的第一个 ```json 块**：节外再放一个 `json` 围栏看不见；
 *    同一节里放第二个也不看（第二个的存在不判红——`JSON.parse` 只吃第一个）。
 * ④ **正文行数含标题与空行**（只去末尾空行）；铁律条数按 `- ` 起头的行数，节里的散文段落
 *    只算进字符预算、不算成第 8 条。
 * ⑤ **站名闭集不在单份包里判**：`stages` 只判「是字符串数组」；`DISPATCH_SPECS` 那两个闭集
 *    由 {@link packLintProblems} 的 `stations` 传进来（⛔ 本文件不手抄第二份清单）。
 * */

/** 机器面所在的那一节（⛔ 不换成别的标题：`ADR-0051` 决策 2 的形态是单份 md ＋ 这一节）。 */
export const FORM_MACHINE_HEADING = '## 机器面';

/**
 * 铁律那一节（包的「必须照做」那半；`ADR-0058` 决策 1）。
 *
 * ⚠️ `FORM_GUIDE_HEADING` 是旧名（派单去重判据按节名认切片），`ADR-0058` 决策 1 把「写法指引」
 * 换成「铁律」之后它的值就是本节；⛔ 保留两个常量名是为了不把 01 的改动越界到 02 的派单面。
 */
export const FORM_LAW_HEADING = '## 铁律';

/** 旧名（见上一条）；值已随 `ADR-0058` 决策 1 换成 `## 铁律`。 */
export const FORM_GUIDE_HEADING = FORM_LAW_HEADING;

/** 例子那一节（可选；≤5 行）。 */
export const FORM_EXAMPLE_HEADING = '## 例子';

/** 包的五根轴（`ADR-0058` 决策 2）。 */
export const PACK_AXES = Object.freeze(['genre', 'route', 'style', 'size', 'stage']);

/** 包里「子 AI 角色」的闭集（`ADR-0058` 决策 3；⛔ 不是材料角色 `ROLES`）。 */
export const PACK_AGENTS = Object.freeze(['writer', 'auditor', 'planner', 'checker', 'explorer']);

/** 每站预算档（`ADR-0058` 决策 5）。 */
export const PACK_PRIORITIES = Object.freeze(['must', 'should']);

/** 机器面必填键（`spec.md` §3.2；键闭集照此逐字判）。 */
export const PACK_REQUIRED_KEYS = Object.freeze(['id', 'axis', 'value', 'stages', 'agents', 'priority', 'version']);

/** 机器面可选键（`spec.md` §3.2）。 */
export const PACK_OPTIONAL_KEYS = Object.freeze([
  'requires', 'waives', 'boards', 'supports', 'checks', 'checkScope', 'styleSections',
]);

/** 机器面键闭集（必填 ∪ 可选）。 */
export const PACK_ROW_KEYS = Object.freeze([...PACK_REQUIRED_KEYS, ...PACK_OPTIONAL_KEYS]);

/**
 * `waives` 白名单——**可声明免验**的检查项（`spec.md` §7.6／`ADR-0059` 决策 6，逐字）。
 *
 * 项名是**交付面检查项自己的服务端名字**（不是人读短名）：只有这些名字会命中
 * `runQualityChecks` 的 `check.name`，⛔ 不属于「通用闸门替检查函数设免验」。
 */
export const PACK_WAIVABLE_CHECKS = Object.freeze([
  '章节引用可追溯（无引用矛盾）',
  '交叉引用指向真实存在的章',
  '字数兜底读数',
  '跨材料对齐',
  '读者问卷',
]);

/**
 * `waives` **硬项**——⛔ 不许进任何包的 `waives`（`spec.md` §7.6 逐字）。
 *
 * 词形是**硬项的短名**（乱码／章节数／…），与白名单的长名有意不同形：它们是「任何体裁都
 * 必须真跑」的那一档，声明免验就是攻击这道闸。
 */
export const PACK_WAIVE_HARD_CHECKS = Object.freeze([
  '乱码',
  '章节数',
  '拼装一致',
  '章名唯一',
  '板块在场',
  '进度账本',
  '风格线条条有着落',
  '拆脚手架',
  '正文无元指令',
]);

/** 五族包目录（相对 `resources/references/`；`spec.md` §3.1）。 */
export const PACK_FAMILIES = Object.freeze(['forms', 'routes', 'styles', 'sizes', 'stages']);

/**
 * 目录族 → 该族包**必须**声明的 `axis`（`spec.md` §3.1／ADR-0058 决策 2）。
 *
 * 评审修补：此前没有任何一处把「包放在哪个目录」与「机器面写哪根轴」对起来——把一份
 * `axis: "route"` 的包放进 `stages/` 照样生成登记行，选择器只会按轴名去选，谁都不知道
 * 目录与取值已经分家。这张表是那个对应的唯一出处（生成器 `collectPackRows()` 与
 * `packLintProblems()` 共用）。
 */
export const PACK_FAMILY_AXIS = Object.freeze({
	forms: 'genre',
	routes: 'route',
	styles: 'style',
	sizes: 'size',
	stages: 'stage',
});

/** 正文预算（除 `## 机器面` 整节；`ADR-0058` 决策 1）。 */
export const PACK_BODY_MAX_LINES = 40;

/** 正文预算（字符数；同上）。 */
export const PACK_BODY_MAX_CHARS = 2000;

/** 铁律条数下限／上限（同上）。 */
export const PACK_LAW_MIN_COUNT = 3;
export const PACK_LAW_MAX_COUNT = 7;

/** 单条铁律字符上限（同上）。 */
export const PACK_LAW_MAX_CHARS = 800;

/** 一份包内联进派单的字符上限（`spec.md` §5.1「每份 ≤800」；按整节 `## 铁律` 算）。 */
export const PACK_INLINE_MAX_CHARS = 800;

/** `## 例子` 的行数上限（同上）。 */
export const PACK_EXAMPLE_MAX_LINES = 5;

/** slug 的形状（`id` 与 `value`；`spec.md` §3.2）。 */
const PACK_SLUG_RE = /^[a-z][a-z0-9-]*$/;

/**
 * 五族包目录下的包文件路径？索引页 `README.md` **不是包**（与 `isFormAssetSlug` 同一条口径）。
 *
 * @param {unknown} path `resources/references/...` 形态
 * @returns {boolean}
 */
export function isPackPath(path) {
  const match = /^resources\/references\/(forms|routes|styles|sizes|stages)\/([^/]+)\.md$/.exec(String(path ?? ''));
  return match !== null && !match[2].includes('*') && !/^readme$/i.test(match[2]);
}


/** 围栏的语言标记（逐字 `json`；`JSON.parse` 是这台机器唯一的读法）。 */
export const FORM_FENCE_LANG = 'json';

/**
 * **没选体式的书**在派单件里那一格填什么（`ADR-0051` 决策 10；期二实施那一轮）。
 *
 * 一句固定的兜底话，⛔ 不是空串、⛔ 不是 `null`——派单模板里那一格必须有值
 * （`fillSlots()` 对填不出来的槽位会抛 `DispatchShapeError`，留空等于让整条派单走不下去）。
 *
 * ⚠️ **唯一出处就是这里**：`dispatch-assembly.js` 的 `dispatchValues()` 拿它填值，判据也按它逐字比
 * ——那种句子各写一份，改一处漏两处，而两句不同的话机器发现不了。
 * ⚠️ 它与「选了体式、但那份文件读不出」**不是一回事**：那一档要**响亮失败**（`DispatchShapeError`），
 * ⛔ 不静默退化成这句话——否则作者会以为自己的书没选体式，而其实是他选的那份文件没了。
 */
export const FORM_GUIDE_FALLBACK_TEXT = '本书未选体式：章内板块按写作规范「章内板块语法」一节写';

/**
 * 索引页的 slug（`resources/references/forms/README.md`）：它**不是一份体式**，是这一族的入口
 * （`ADR-0051` 决策 1：一份 `README.md` 索引 ＋ 每体式一份 `<slug>.md`）。
 *
 * ⚠️ 它必须被显式排除，不能靠「解析失败就跳过」——那会把一份**真写坏的体式**也一起放过。
 * 读 `forms/` 的那一处先过 {@link isFormAssetSlug}，再决定要不要校验。
 */
export const FORM_INDEX_SLUG = 'README';

/**
 * 这个文件名 slug 是不是**一份体式**（而不是索引页）。
 *
 * @param {unknown} slug 文件名去 `.md`（盘上大小写原样；本族约定一律小写）
 * @returns {boolean} `false` ⇒ 这不是体式，⛔ 别拿它去校验；`true` ⇒ 按体式校验
 */
export function isFormAssetSlug(slug) {
	return typeof slug === 'string' && slug.trim() !== '' && slug.trim() !== FORM_INDEX_SLUG;
}

/** 支持矩阵第一维的闭集（`ADR-0051` 决策 4；生产写点只产出这两个值）。 */
export const FORM_ROUTE_VALUES = Object.freeze(['blueprint', 'human']);

/**
 * 支持矩阵第二维的闭集（`ADR-0070` 决策 6，部分取代 `ADR-0051` 决策 5）：
 * `full`（整本）与 `excerpt`（精选，文海拾贝只造一章）。
 */
export const FORM_SELECTION_VALUES = Object.freeze(['full', 'excerpt']);

/** 围栏里不许出现的格（显示名的唯一出处是 H1，`ADR-0051` 决策 7）。 */
export const FORM_FORBIDDEN_CELLS = Object.freeze(['label']);

/**
 * 体式库相对 `resources/` 的目录（`ADR-0051` 决策 1：一份 `README.md` 索引 ＋ 每体式一份 `<slug>.md`）。
 *
 * ⚠️ 它是「体式文件住哪」的**唯一出处**：基线 L1 的读点（`engine.js`）、写点的存在性判定
 * （`actions/chapters.js`）与交付期的环境面那一档都拼它，⛔ 不各写一份 `references/forms/` 字面量。
 * 末尾带斜杠（拼 slug 用）。
 */
export const FORM_DIR_REL = 'references/forms/';

/**
 * 这一格在 `values` 里的键名（`values.form`；`ADR-0051` 决策 8，期二实施那一轮）。
 *
 * ⚠️ 它与 `src/board-values-contract.js` 的 `values.boards` 是**两件事**：`boards` 是「选中的板块」，
 * `form` 是「选中的体式」，两者互不顶替（写点那句 400 文案逐字如此说）。
 */
export const FORM_VALUES_CELL = 'form';

/**
 * 四轴里由第 2 关**新加**的书侧取值键（`values.style`／`values.size`；那一轮，
 * `spec.md` §3.3、`ADR-0058` 决策 2）。
 *
 * ⚠️ 与 `FORM_VALUES_CELL`（`form`）分开：`values.form` 的写点校验有它自己的存在性与支持矩阵
 * （`formSelectionProblems`），本票⛔ 不改宽／不改窄；这两格只判 slug 形状与「在不在包登记表的可选值里」。
 */
export const PACK_VALUES_CELLS = Object.freeze(['style', 'size']);

/** 选材那一维取值的中文说法（只用来把 400 文案写成一句人话；`ADR-0051` 决策 5 的闭集在这里换名）。 */
const SELECTION_LABELS = Object.freeze({ full: '整本', excerpt: '精选' });

/** 正文里那条注解的形状：`<组>/<slug>（中文名）`（全角括注；见窄处 ①）。 */
const ANNOTATION_RE = /([a-z][a-z0-9-]*\/[a-z][a-z0-9-]*)（([^）\n]*)）/g;

/**
 * 切出一节正文：从**逐字等于** `heading` 的那一行起，到下一个同级（`## `）标题之前（不含）。
 *
 * @param {string} text 整份体式文件
 * @param {string} heading 二级标题那一行（含 `## `，逐字比）
 * @returns {string} 节内正文（去首尾空白）；没有这一节 ⇒ 空串
 */
function sectionBodyOf(text, heading) {
	const lines = String(text ?? '').split(/\r?\n/);
	const start = lines.findIndex((line) => line.trim() === heading);
	if (start < 0) return '';
	const body = [];
	for (const line of lines.slice(start + 1)) {
		if (/^##\s/.test(line)) break;
		body.push(line);
	}
	return body.join('\n').trim();
}

/**
 * 从一节正文里切出**第一个** ```json 围栏块的内容。
 *
 * @param {string} section 节内正文
 * @returns {{found: boolean, body: string}}
 */
function fencedJsonOf(section) {
	const lines = String(section ?? '').split(/\r?\n/);
	const open = lines.findIndex((line) => line.trim() === `\`\`\`${FORM_FENCE_LANG}`);
	if (open < 0) return { found: false, body: '' };
	const rest = lines.slice(open + 1);
	const close = rest.findIndex((line) => line.trim() === '```');
	if (close < 0) return { found: false, body: '' };
	return { found: true, body: rest.slice(0, close).join('\n') };
}

/** 一串值是不是「非空数组且每项都是非空字符串」。 */
function isNonEmptyStringArray(value) {
	return Array.isArray(value) && value.length > 0
		&& value.every((item) => typeof item === 'string' && item.trim() !== '');
}

/** 字符串数组里有没有重复项（按逐字相等）。 */
function hasDuplicates(values) {
	return new Set(values).size !== values.length;
}

/**
 * 正文行数与字符数（**除 `## 机器面` 整节**；`ADR-0058` 决策 1）。
 *
 * 行数含节标题与空行，只去掉末尾空行；字符数按码点算（与试点 `manifest.mjs` 的口径一致）。
 *
 * @param {string} source 整份包
 * @returns {{text: string, lines: number, chars: number}}
 */
function bodyMetricsOf(source) {
	const lines = String(source ?? '').split(/\r?\n/);
	const body = [];
	let insideMachine = false;
	for (const line of lines) {
		if (line.trim() === FORM_MACHINE_HEADING) {
			insideMachine = true;
			continue;
		}
		if (insideMachine) {
			if (/^##\s/.test(line)) insideMachine = false;
			else continue;
		}
		body.push(line);
	}
	while (body.length > 0 && body[body.length - 1].trim() === '') body.pop();
	const text = body.join('\n');
	return { text, lines: body.length, chars: [...text].length };
}

/** H1 的标题文本；没有 H1 ⇒ `null`。 */
function titleOf(source) {
	const match = /^#\s+(.+)$/m.exec(String(source ?? ''));
	return match === null ? null : match[1].trim();
}

/**
 * H1 下面那一句（到下一个 `##` 为止的整块，空白归并成一行）。
 * 生成器把它原样放进包行的 `manages.what`（`spec.md` §3.4，⛔ 不改写）。
 */
function leadOf(source) {
	const lines = String(source ?? '').split(/\r?\n/);
	const start = lines.findIndex((line) => /^#\s+/.test(line));
	if (start < 0) return '';
	const body = [];
	for (const line of lines.slice(start + 1)) {
		if (/^##\s/.test(line)) break;
		body.push(line);
	}
	return body.join(' ').replace(/\s+/g, ' ').trim();
}

/** 铁律的每一条（`## 铁律` 里以 `- ` 起头的行，去掉列表符与首尾空白）。 */
function lawItemsOf(law) {
	return String(law ?? '').split(/\r?\n/)
		.map((line) => /^\s*-\s+(.+)$/.exec(line))
		.filter((match) => match !== null)
		.map((match) => match[1].trim())
		.filter((item) => item !== '');
}

/**
 * 机器面（`## 机器面` 的 JSON 对象）按 `spec.md` §3.2 的键闭集校验——**单份包**能判的那几条。
 *
 * ⚠️ 站名不在这一层判（它要 `DISPATCH_SPECS` 的闭集，见 {@link packLintProblems} 的 `stations`）；
 * `id` 与文件名的一致性归 {@link parsePackAsset}（它才知道 slug）。
 *
 * @param {unknown} machine 机器面对象
 * @returns {string[]} 问题串数组（空数组＝这一格站得住）
 */
export function packMachineProblems(machine) {
	if (machine === null || typeof machine !== 'object' || Array.isArray(machine)) {
		return ['机器面不是对象（得是 §3.2 那一格键闭集）'];
	}
	const problems = [];
	for (const key of Object.keys(machine)) {
		if (!PACK_ROW_KEYS.includes(key)) {
			problems.push(`机器面有未声明的键「${key}」——键闭集只有 ${PACK_ROW_KEYS.join('／')}（⛔ 不加 label／kind／type）`);
		}
	}
	for (const key of PACK_REQUIRED_KEYS) {
		if (!Object.hasOwn(machine, key)) problems.push(`机器面缺必填键 \`${key}\`（§3.2）`);
	}

	if (Object.hasOwn(machine, 'id')) {
		if (typeof machine.id !== 'string' || !PACK_SLUG_RE.test(machine.id)) {
			problems.push('`id` 得是小写 slug（小写字母起头，只含小写字母／数字／连字符）');
		}
	}
	if (Object.hasOwn(machine, 'axis') && !PACK_AXES.includes(machine.axis)) {
		problems.push(`\`axis\` 的 ${JSON.stringify(machine.axis)} 不在闭集内（只有 ${PACK_AXES.join('／')}）`);
	}
	if (Object.hasOwn(machine, 'value') && (typeof machine.value !== 'string' || !PACK_SLUG_RE.test(machine.value))) {
		problems.push('`value` 得是小写 slug（与书侧同名：genre→values.form、route→meta.route、style→values.style、size→values.size、stage→gold）');
	}
	if (Object.hasOwn(machine, 'stages')) {
		if (!Array.isArray(machine.stages) || machine.stages.some((item) => typeof item !== 'string' || item.trim() === '')) {
			problems.push('`stages` 得是字符串数组（每项一个站名；空数组＝不选中任何站，lint 只点名）');
		} else if (hasDuplicates(machine.stages)) {
			problems.push('`stages` 里有重复站名（按集合读）');
		}
	}
	if (Object.hasOwn(machine, 'agents')) {
		if (!Array.isArray(machine.agents) || machine.agents.length === 0) {
			problems.push(`\`agents\` 得是非空字符串数组（闭集：${PACK_AGENTS.join('／')}）`);
		} else {
			const bad = machine.agents.filter((agent) => !PACK_AGENTS.includes(agent));
			if (bad.length > 0) problems.push(`\`agents\` 里有越界值：${bad.join('、')}（闭集只有 ${PACK_AGENTS.join('／')}）`);
			if (hasDuplicates(machine.agents)) problems.push('`agents` 里有重复值');
		}
	}
	if (Object.hasOwn(machine, 'priority') && !PACK_PRIORITIES.includes(machine.priority)) {
		problems.push(`\`priority\` 得是 ${PACK_PRIORITIES.join('／')}（收到 ${JSON.stringify(machine.priority)}）`);
	}
	if (Object.hasOwn(machine, 'version') && (typeof machine.version !== 'string' || machine.version.trim() === '')) {
		problems.push('`version` 得是非空字符串（人读，不参与选择）');
	}
	if (Object.hasOwn(machine, 'requires')) {
		if (!Array.isArray(machine.requires) || machine.requires.some((item) => typeof item !== 'string' || !PACK_SLUG_RE.test(item))) {
			problems.push('`requires` 得是包 id（小写 slug）数组');
		} else if (hasDuplicates(machine.requires)) {
			problems.push('`requires` 里有重复的包 id');
		}
	}
	if (Object.hasOwn(machine, 'waives')) {
		if (!Array.isArray(machine.waives) || machine.waives.some((item) => typeof item !== 'string' || item.trim() === '')) {
			problems.push('`waives` 得是非空字符串数组（只许白名单里的免验项）');
		} else {
			// 命中硬项＝红；白名单外＝红；同一条重复＝红（`spec.md` §7.6）。
			for (const item of machine.waives) {
				if (PACK_WAIVE_HARD_CHECKS.includes(item)) {
					problems.push(`\`waives\` 攻击硬验项「${item}」——这一类检查任何体裁都必须真跑（白名单外的硬项⛔ 不进 waives）`);
				} else if (!PACK_WAIVABLE_CHECKS.includes(item)) {
					problems.push(`\`waives\` 里的「${item}」不在白名单里（可声明免验的只有：${PACK_WAIVABLE_CHECKS.join('、')}）`);
				}
			}
			const seen = new Set();
			for (const item of machine.waives) {
				if (seen.has(item)) problems.push(`\`waives\` 里「${item}」重复（同一条只许一次）`);
				else seen.add(item);
			}
		}
	}

	const genreOnly = ['boards', 'supports', 'checks', 'checkScope', 'styleSections'];
	const isGenre = machine.axis === 'genre';
	if (isGenre) {
		for (const key of ['boards', 'supports']) {
			if (!Object.hasOwn(machine, key)) problems.push(`genre 包缺 \`${key}\`（\`formSelectionProblems\` 要读它）`);
		}
	} else if (PACK_AXES.includes(machine.axis)) {
		for (const key of genreOnly) {
			if (Object.hasOwn(machine, key)) problems.push(`非 genre 包不许带 \`${key}\`（只 genre 轴用）`);
		}
	}

	if (Object.hasOwn(machine, 'boards')) {
		const boards = machine.boards;
		if (!isNonEmptyStringArray(boards)) {
			problems.push('`boards` 得是非空的字符串数组（每项一条板块 id）——空表会被读成「这份体式一块都不要」');
		} else if (hasDuplicates(boards)) {
			problems.push('`boards` 里有重复板块 id（平表按集合读）');
		}
	}

	if (Object.hasOwn(machine, 'supports')) {
		const supports = machine.supports;
		if (supports === null || typeof supports !== 'object' || Array.isArray(supports)) {
			problems.push('`supports` 得是对象：{ route: […], selection: […] }（两维都必填）');
		} else {
			const dims = { route: FORM_ROUTE_VALUES, selection: FORM_SELECTION_VALUES };
			for (const [dim, allowed] of Object.entries(dims)) {
				const value = supports[dim];
				if (!isNonEmptyStringArray(value)) {
					problems.push(`\`supports.${dim}\` 得是非空字符串数组（今天合法取值只有 ${allowed.join('／')}）`);
					continue;
				}
				for (const item of value) {
					if (!allowed.includes(item)) {
						problems.push(`\`supports.${dim}\` 里的 ${JSON.stringify(item)} 不在闭集内（只有 ${allowed.join('／')}）`);
					}
				}
			}
			for (const dim of Object.keys(supports)) {
				if (!Object.hasOwn(dims, dim)) {
					problems.push(`\`supports\` 里出现了第三维 ${JSON.stringify(dim)}——支持矩阵只有 route × selection 两维（ADR-0051 决策 4）`);
				}
			}
		}
	}

	if (Object.hasOwn(machine, 'checks')) {
		const checks = machine.checks;
		if (!isNonEmptyStringArray(checks)) {
			problems.push('`checks` 得是非空的判据 key 数组');
		} else if (hasDuplicates(checks)) {
			problems.push('`checks` 里有重复的判据 key');
		}
	}
	if (Object.hasOwn(machine, 'checkScope')) {
		const scope = machine.checkScope;
		const bucketOk = (value) => Array.isArray(value)
			&& value.every((key) => typeof key === 'string' && key.trim() !== '');
		// `Array.isArray(scope) === false`（⛔ 不写三段式的 `!Array.isArray`）：`src/form-asset.js` 是
		// **零 import 的纯叶子**，取不到 `src/plain-object.js` 的 `isPlainObject`；`test-book-shape.mjs`
		// 的单点闸按三段式文本认行内抄件，这里用等价否定式避开第二份「同形声明」。
		const shapeOk = scope !== null && typeof scope === 'object' && Array.isArray(scope) === false
			&& bucketOk(scope.chapter) && bucketOk(scope.book);
		if (!shapeOk) {
			problems.push('`checkScope` 得是 { chapter: […], book: […] }（两桶都是判据 key 数组，可以是空桶）');
		} else {
			for (const unit of ['chapter', 'book']) {
				if (hasDuplicates(scope[unit])) problems.push(`\`checkScope.${unit}\` 里有重复的判据 key`);
			}
			const overlap = scope.chapter.filter((key) => scope.book.includes(key));
			if (overlap.length > 0) problems.push(`\`checkScope\` 两桶重叠：${overlap.join('、')}——一个判据 key 只许归一个单元`);
			if (Array.isArray(machine.checks)) {
				const union = [...scope.chapter, ...scope.book];
				const wanted = [...new Set(machine.checks)];
				const unionSet = [...new Set(union)];
				const same = wanted.length === unionSet.length && wanted.every((key) => unionSet.includes(key));
				if (!same) {
					problems.push(`\`checkScope\` 两桶并集与 \`checks\` 不逐字相等（checks：${wanted.join('、') || '（空）'}；并集：${unionSet.join('、') || '（空）'}）`);
				}
			}
		}
	}
	if (Object.hasOwn(machine, 'checks') && !Object.hasOwn(machine, 'checkScope')) {
		problems.push('有 `checks` 就必须有 `checkScope`（判决书按单元只判该单元的那几键）');
	}
	if (Object.hasOwn(machine, 'checkScope') && !Object.hasOwn(machine, 'checks')) {
		problems.push('有 `checkScope` 就必须有 `checks`（两格是同一份判据面的两半）');
	}

	if (Object.hasOwn(machine, 'styleSections')) {
		const sections = machine.styleSections;
		if (!isNonEmptyStringArray(sections) || sections.length !== 5) {
			problems.push('`styleSections` 得是 5 个非空字符串（这本书 `style-spec` 必含的五个节标题）');
		}
	}
	return problems;
}

/**
 * 把一份包文件读成结构化答案（纯函数、零 I/O；`spec.md` §3.1／§3.2）。
 *
 * 它判**单份文本**能判的全部：文件形态四节、正文预算、铁律条数与单条长度、机器面键闭集。
 * `id` 撞名／同站 must>2／未知站名是**跨行**的事，归 {@link packLintProblems}；围栏里
 * `boards` 在不在身份表、正文注解逐不逐字归 {@link formAssetProblems}（那要调用方递身份表）。
 *
 * @param {unknown} text 包文件全文
 * @param {{slug?: string}} [options] `slug`＝文件名去 `.md`（不给就跳过「文件名与 id 一致」）
 * @returns {{text: string, slug: string|null, title: string|null, lead: string, machine: object|null,
 *   law: string, lawItems: string[], example: string, bodyText: string, bodyLines: number, bodyChars: number,
 *   problems: string[]}}
 */
export function parsePackAsset(text, options = {}) {
	const source = String(text ?? '');
	const rawSlug = options?.slug;
	const slug = typeof rawSlug === 'string' && rawSlug.trim() !== '' ? rawSlug.trim() : null;
	const problems = [];

	const title = titleOf(source);
	if (title === null) problems.push('缺 H1 显示名（显示名的唯一出处是文件第一行 `# <显示名>`）');
	const lead = leadOf(source);
	if (lead === '') problems.push('H1 下面缺「这一句」——包行的 `manages.what` 取它，⛔ 不能空');

	const headings = [...source.matchAll(/^##\s+(.+)$/gm)].map((match) => `## ${match[1].trim()}`);
	for (const heading of headings) {
		if (![FORM_MACHINE_HEADING, FORM_LAW_HEADING, FORM_EXAMPLE_HEADING].includes(heading)) {
			problems.push(`包正文只许三节（\`${FORM_MACHINE_HEADING}\`／\`${FORM_LAW_HEADING}\`／\`${FORM_EXAMPLE_HEADING}\`），多了「${heading}」`);
		}
	}

	const machineSection = sectionBodyOf(source, FORM_MACHINE_HEADING);
	if (machineSection === '') {
		problems.push(`缺 ${FORM_MACHINE_HEADING} 这一节（包的机器面只有这一处出处，⛔ 不另立 forms.json）`);
	}
	const fence = fencedJsonOf(machineSection);
	if (!fence.found) {
		problems.push(`${FORM_MACHINE_HEADING} 里没有 \`\`\`${FORM_FENCE_LANG} 围栏块（或是围栏没闭合）——解析不出就等于这份包不存在`);
	}
	let machine = null;
	if (fence.found) {
		try {
			const parsed = JSON.parse(fence.body);
			if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
				problems.push('机器面的 JSON 不是对象（得是 §3.2 那一格键闭集）');
			} else {
				machine = parsed;
			}
		} catch (error) {
			problems.push(`机器面的 JSON 解析不出来：${error instanceof Error ? error.message : String(error)}`);
		}
	}

	const law = sectionBodyOf(source, FORM_LAW_HEADING);
	const lawItems = lawItemsOf(law);
	if (law === '') {
		problems.push(`缺 ${FORM_LAW_HEADING} 这一节（或是空的）——必须照做的那一半只有这一节`);
	} else if (lawItems.length < PACK_LAW_MIN_COUNT || lawItems.length > PACK_LAW_MAX_COUNT) {
		problems.push(`铁律要 ${PACK_LAW_MIN_COUNT}–${PACK_LAW_MAX_COUNT} 条（现得 ${lawItems.length} 条）`);
	}
	for (const item of lawItems) {
		if ([...item].length > PACK_LAW_MAX_CHARS) {
			problems.push(`单条铁律超过 ${PACK_LAW_MAX_CHARS} 字符（现得 ${[...item].length} 字符）：${item.slice(0, 24)}…`);
		}
	}
	if (law !== '' && [...law].length > PACK_INLINE_MAX_CHARS) {
		problems.push(`\`${FORM_LAW_HEADING}\` 整节 ${[...law].length} 字符 > ${PACK_INLINE_MAX_CHARS}（派单只内联整节；超了就拆不出更短的内联面）`);
	}

	const example = sectionBodyOf(source, FORM_EXAMPLE_HEADING);
	if (example !== '') {
		const exampleLines = example.split(/\r?\n/).filter((line) => line.trim() !== '');
		if (exampleLines.length > PACK_EXAMPLE_MAX_LINES) {
			problems.push(`\`${FORM_EXAMPLE_HEADING}\` 超过 ${PACK_EXAMPLE_MAX_LINES} 行（现得 ${exampleLines.length} 行）`);
		}
	}

	const body = bodyMetricsOf(source);
	if (body.lines > PACK_BODY_MAX_LINES) {
		problems.push(`正文（除 ${FORM_MACHINE_HEADING} 整节）${body.lines} 行 > ${PACK_BODY_MAX_LINES} 行`);
	}
	if (body.chars > PACK_BODY_MAX_CHARS) {
		problems.push(`正文（除 ${FORM_MACHINE_HEADING} 整节）${body.chars} 字符 > ${PACK_BODY_MAX_CHARS.toLocaleString('en-US')} 字符`);
	}

	if (machine !== null) {
		if (slug !== null && (typeof machine.id !== 'string' || machine.id !== slug)) {
			problems.push(`机器面的 id 是 ${JSON.stringify(machine.id)}，文件名 slug 是 ${JSON.stringify(slug)}——两者必须逐字一致`);
		}
		problems.push(...packMachineProblems(machine));
	}

	return {
		text: source,
		slug,
		title,
		lead,
		machine,
		law,
		lawItems,
		example,
		bodyText: body.text,
		bodyLines: body.lines,
		bodyChars: body.chars,
		problems,
	};
}

/**
 * **跨行** lint（`ADR-0058` 决策 6 的 4／6／7 与决策 5 的未知站名）。
 *
 * @param {Array<{path?: string, machine?: object, pack?: object}>} entries 包行或机器面
 * @param {{stations?: string[]}} [options] `stations`＝合法站名闭集（由调用方从 `DISPATCH_SPECS` 派生）；
 *   不给就不判「未知站名」（⛔ 不手抄第二份清单）
 * @returns {string[]} 问题串数组（空数组＝跨行面站得住）
 */
export function packLintProblems(entries, options = {}) {
	const problems = [];
	const list = []
	for (const entry of Array.isArray(entries) ? entries : []) {
		const machine = entry?.machine ?? entry?.pack ?? entry
		if (machine === null || typeof machine !== 'object' || Array.isArray(machine)) continue
		list.push({ path: typeof entry?.path === 'string' ? entry.path : null, machine })
	}

	// 评审修补 · 包面族／轴／值交叉 lint（目录族 ↔ axis；genre 的 value===id；stage 的 value==='gold'）。
	for (const entry of list) {
		if (entry.path === null) continue;
		const familyMatch = /^resources\/references\/([^/]+)\/[^/]+\.md$/u.exec(entry.path);
		const family = familyMatch === null ? null : familyMatch[1];
		if (family !== null && Object.hasOwn(PACK_FAMILY_AXIS, family)) {
			const expected = PACK_FAMILY_AXIS[family];
			if (entry.machine.axis !== expected) {
				problems.push(`${entry.path}：目录族「${family}」的包必须写 axis: "${expected}"`
					+ `（收到 ${JSON.stringify(entry.machine.axis)}）——目录与轴名分家，选择器只会按轴名选`);
			}
		}
		if (entry.machine.axis === 'genre' && typeof entry.machine.id === 'string'
			&& entry.machine.value !== entry.machine.id) {
			problems.push(`${entry.path}：genre 包的 value 必须等于 id（书侧 values.form 按 id 选）`
				+ `——value=${JSON.stringify(entry.machine.value)}、id=${JSON.stringify(entry.machine.id)}`);
		}
		if (entry.machine.axis === 'stage' && entry.machine.value !== 'gold') {
			problems.push(`${entry.path}：stage 包的 value 必须是 "gold"（收到 ${JSON.stringify(entry.machine.value)}）——`
				+ '阶段轴今天只对 gold 站生效，value 是选择条件不是显示名');
		}
	}

	const byId = new Map();
	const machineById = new Map();
	for (const entry of list) {
		const id = entry.machine.id;
		if (typeof id !== 'string' || id === '') continue;
		if (!byId.has(id)) byId.set(id, []);
		byId.get(id).push(entry.path ?? id);
		if (!machineById.has(id)) machineById.set(id, entry.machine);
	}
	for (const [id, at] of byId) {
		if (at.length > 1) problems.push(`包 id 撞名：「${id}」出现在 ${at.join('、')}——全书唯一`);
	}

	// `requires` 闭包必须是一张无环图（`ADR-0058` 决策 5／6；选择期同一条规则在 `selectPacks()` 里也判）。
	// ⚠️ 只沿「指向已知包」的边走：未知 id 由选择期点名，这里不重复。
	const state = new Map();
	const stack = [];
	const visit = (id) => {
		const at = state.get(id);
		if (at === 2) return;
		if (at === 1) {
			const from = stack.indexOf(id);
			problems.push(`requires 成环：${[...stack.slice(from), id].join(' → ')}——包依赖必须是一张无环图`);
			return;
		}
		state.set(id, 1);
		stack.push(id);
		const machine = machineById.get(id);
		for (const required of Array.isArray(machine?.requires) ? machine.requires : []) {
			if (machineById.has(required)) visit(required);
		}
		stack.pop();
		state.set(id, 2);
	};
	for (const id of machineById.keys()) visit(id);

	// `supports.route` 与 `requires` 交叉核（`spec.md` §3.2）：requires 里出现路线包时，
	// 这份包的 `supports.route` 必须含那条路线——两处都在同一份机器面里写，不能互相矛盾。
	for (const entry of list) {
		const supports = entry.machine.supports;
		if (supports === null || typeof supports !== 'object' || Array.isArray(supports)) continue;
		const declared = Array.isArray(supports.route) ? supports.route : [];
		for (const required of Array.isArray(entry.machine.requires) ? entry.machine.requires : []) {
			const dependency = machineById.get(required);
			if (dependency?.axis !== 'route') continue;
			if (typeof dependency.value === 'string' && !declared.includes(dependency.value)) {
				problems.push(`「${entry.machine.id}」的 requires 指向路线包「${required}」（route=${dependency.value}），`
					+ `但它的 supports.route 是 ${declared.length === 0 ? '（空）' : declared.join('／')}——`
					+ `requires 里有的路线，supports.route 必须含它`);
			}
		}
	}

	// 每站 must ≤2：按**轴**数（一本书一个轴只有一个值，同轴的多份 must 不可能同时被选中）。
	const stations = new Set();
	for (const entry of list) {
		for (const station of Array.isArray(entry.machine.stages) ? entry.machine.stages : []) stations.add(station);
	}
	for (const station of [...stations].sort()) {
		const axes = new Set();
		for (const entry of list) {
			const stages = Array.isArray(entry.machine.stages) ? entry.machine.stages : [];
			if (entry.machine.priority === 'must' && stages.includes(station)) axes.add(entry.machine.axis);
		}
		if (axes.size > 2) {
			problems.push(`站 ${station} 的 must 包横跨 ${axes.size} 根轴（${[...axes].join('、')}）——每站 must ≤2`);
		}
	}

	if (Array.isArray(options?.stations)) {
		const allowed = new Set(options.stations);
		for (const entry of list) {
			for (const station of Array.isArray(entry.machine.stages) ? entry.machine.stages : []) {
				if (!allowed.has(station)) {
					problems.push(`${entry.path ?? entry.machine.id} 的 stages 里有未知站名「${station}」——站名只能是 DISPATCH_SPECS 的 kind 或 ACT_STAGES 的阶段名`);
				}
			}
		}
	}
	return problems;
}

/**
 * 把一份体式文件**读成结构化答案**（纯函数、零 I/O）。
 *
 * 体式是 `genre` 轴的一种包（`ADR-0058` 决策 1／3）：本函数先走 {@link parsePackAsset} 的包面校验，
 * 再补两条只有体式才成立的（`axis` 必须是 `genre`、围栏里⛔ 不许有 `label`）。
 * 返回的 `guide` 是 `## 铁律` 整节正文——旧 `{{体式写法指引}}` 槽在 02 之前仍按这一格拼。
 *
 * 依赖身份表的那两条（`boards` 在不在表里、注解逐不逐字）归 {@link formAssetProblems}——
 * 那一份把两边并起来给，调用方只需要看一份清单。
 *
 * @param {unknown} text 体式文件的全文
 * @param {{slug?: string}} [options] `slug`＝文件名去 `.md`（调用方给；不给就跳过「文件名与 id 一致」那条）
 * @returns {{text: string, slug: string|null, machine: object|null, guide: string, problems: string[]}}
 */
export function parseFormAsset(text, options = {}) {
	const parsed = parsePackAsset(text, options);
	const problems = [...parsed.problems];
	const machine = parsed.machine;
	if (machine !== null) {
		if (machine.axis !== 'genre') {
			problems.push(`体式必须是 genre 轴包（收到 axis=${JSON.stringify(machine.axis)}）——体式库不是第二根轴`);
		}
		// 显示名的唯一出处是 H1（ADR-0051 决策 7）：围栏里多一格 label 就是第二份会漂的名字。
		for (const cell of FORM_FORBIDDEN_CELLS) {
			if (Object.hasOwn(machine, cell)) {
				problems.push(`机器面里不许有 \`${cell}\` 键——体式的显示名唯一出处是它自己的 H1（ADR-0051 决策 7）`);
			}
		}
	}
	return {
		text: parsed.text,
		slug: parsed.slug,
		machine,
		guide: parsed.law,
		problems,
	};
}

/**
 * 一份包文件的 `## 铁律` 整节正文（纯函数）。
 *
 * 派单与交办的读点只拿这一节进 prompt——⛔ 不把整份包当铁律，也⛔ 不在每个读点各切一遍。
 *
 * @param {unknown} text 包文件全文
 * @returns {string} 节内正文（去首尾空白）；没有这一节 ⇒ 空串
 */
export function packLawSectionOf(text) {
	return sectionBodyOf(text, FORM_LAW_HEADING);
}

/**
 * `values.style`／`values.size` 这一格的**形状闸**（`spec.md` §3.3）。
 *
 * 三判：① 是字符串、非空、无首尾空白；② 形状是小写 slug（与包的 `value` 同形）；
 * ③ 调用方给了 `allowed` 时，**逐字在可选值里**（可选值由调用方从包登记表现算，⛔ 本模块不读盘、
 * ⛔ 不手写一份清单）。缺席＝不选，不是错（老书没有这两格照旧）。
 *
 * ⚠️ 只判这两格：`values.form` 归 {@link formSelectionProblems}，`values.boards` 归
 * `board-values-contract.js`——⛔ 不在这里顶替它们，也不把它们的既有松紧动一下。
 *
 * @param {unknown} values 请求体里的 `body.values`
 * @param {{allowed?: {style?: string[], size?: string[]}}} [options]
 *   `allowed` 是「这一轴能选哪些 slug」的现算清单（来自登记表）；不给就只判形状（工具面那条路看不到盘）
 * @returns {string[]} 问题串数组（空数组＝这两格站得住）
 */
export function packValueProblems(values, options = {}) {
	if (values === undefined || values === null) return [];
	if (typeof values !== 'object' || Array.isArray(values)) return [];
	const problems = [];
	for (const cell of PACK_VALUES_CELLS) {
		if (!Object.hasOwn(values, cell)) continue;
		const raw = values[cell];
		const label = `values.${cell}`;
		if (typeof raw !== 'string') {
			problems.push(`${label} 得是 slug 字符串（如 "${cell === 'style' ? 'terse-prose' : 'terse'}"）——收到 ${raw === null ? 'null' : (Array.isArray(raw) ? '数组' : typeof raw)}`);
			continue;
		}
		if (raw.trim() === '') {
			problems.push(`${label} 是空串——不选就整格别带（⛔ 不填空串占位）`);
			continue;
		}
		if (raw.trim() !== raw) {
			problems.push(`${label} 首尾带空白（收到 ${JSON.stringify(raw)}）——slug 逐字比对，空白会让它查不到`);
			continue;
		}
		if (!PACK_SLUG_RE.test(raw)) {
			problems.push(`${label} 得是小写 slug（小写字母起头，只含小写字母／数字／连字符；收到 ${JSON.stringify(raw)}）`);
			continue;
		}
		const allowed = options?.allowed?.[cell];
		if (Array.isArray(allowed) && !allowed.includes(raw)) {
			const choices = allowed.length === 0 ? '（一份都没有）' : [...allowed].sort().join('、');
			problems.push(`${label} 指的「${raw}」不在可选值里（能选的只有：${choices}）`);
		}
	}
	return problems;
}

/**
 * 第 2 关写点上 `values.form` 那一格的**形状闸**（`ADR-0051` 决策 6 第二行；期二实施那一轮）。
 *
 * 三判，缺一条这条路就废：
 * ① **是字符串、非空、无首尾空白**；② **对应得到 `forms/<slug>.md`**（`texts` 里真有这一份，
 * 且**索引页不算体式**）；③ **`supports` 覆盖这本书的 `route × 选材`**（组合不覆盖就点名组合，
 * 「体式 X 不支持 blueprint × 整本」）。
 *
 * 它只判**这一格**：`values` 缺席／不是对象／没有 `form` 键 ⇒ 空数组（不是这一格的事；
 * 别的键原样放过，与 `valuesBoardsProblems` 同一条纪律）。⚠️ 这一格**可选**：不写就整格别带。
 *
 * ⚠️ 纯函数：体式全文由调用方读进来传（`texts`＝`slug → 文件全文`），⛔ 本模块不碰盘。
 *
 * ## 它不证明什么
 *
 * - ⛔ **不证明推荐的体式对**：机器只判「这份文件在、它声明的支持矩阵覆盖这本书」，⛔ 不判「为什么选它」
 *   （推荐只活在提案正文，`ADR-0051` 决策 9）。
 * - ⛔ **不证明这份体式写得好**：三件齐、能解析是上限（那是加载期那一档）。
 *
 * ## 枚举面比现实窄在哪里
 *
 * ① `texts` 只认调用方递进来的那几份：盘上目录读不出时它是空的 ⇒ 任何 slug 都会被判「找不到」——
 *    那是**如实失败**（找不到就选不了），不是误判。
 * ② `route` 不在闭集里（书还没拍过第 1 关）时**不判这一维**：那时「支持不支持」没有可比的前提，
 *    硬判会把每一本体式都判成不支持。`selection` 同理（不在 `FORM_SELECTION_VALUES` 闭集里时不判）。
 * ③ `supports` 的**其余检查**（两维都在闭集里、非空）归加载期 {@link parseFormAsset}；这里只问
 *    「覆盖不覆盖这一本书」。
 * ④ 身份表面那两条（`boards` 在不在身份表、正文注解逐不逐字）**只有调用方递了 `identityRows` 才判**
 *    （服务端写点递、工具面不递）：⛔ 不递时那两条**不在这份清单里**，别把它读成「已经判过」——
 *    递了才有，这与 `formAssetProblems` 的「空身份表当场点名」是同一条纪律。
 *
 * @param {unknown} values 请求体里的 `body.values`
 * @param {{route?: unknown, selection?: unknown, texts?: Map<string,string>|Record<string,string>,
 *   identityRows?: {id: string, label: string}[]}} [options]
 *   `identityRows`＝身份表的原样平表（调用方读进来传）。给了它，`boards` 掉出身份表、正文注解与身份表不逐字
 *   这两条**加载期**校验（`ADR-0051` 决策 6 第一行 ＋ 决策 7 末三条）才真的在这一处生效；
 *   ⛔ 不给就不假装判过（见下面窄处 ④）。
 * @returns {string[]} 问题串数组（空数组＝这一格站得住）
 */
export function formSelectionProblems(values, options = {}) {
	const shape = formCellProblems(values);
	if (shape.length > 0) return shape;
	// 这一格**缺席**（只有 `boards` 之类）⇒ 不是这一格的事：⛔ 不拿 `undefined` 去查盘。
	if (values === null || typeof values !== 'object' || Array.isArray(values)) return [];
	if (!Object.hasOwn(values, FORM_VALUES_CELL)) return [];
	const raw = values[FORM_VALUES_CELL];
	const texts = options?.texts;
	const getText = (key) => {
		if (texts instanceof Map) return texts.get(key);
		if (texts !== null && typeof texts === 'object') return texts[key];
		return undefined;
	};
	const known = texts instanceof Map ? [...texts.keys()] : Object.keys(texts ?? {});
	const text = getText(raw);
	if (typeof text !== 'string') {
		const choices = known.filter((slug) => isFormAssetSlug(slug)).sort();
		return [`values.${FORM_VALUES_CELL} 指的体式 ${JSON.stringify(raw)} 在 resources/${FORM_DIR_REL} 下找不到（能选的只有：${choices.length === 0 ? '（一份都没有）' : choices.join('、')}）`];
	}
	if (!isFormAssetSlug(raw)) return [`values.${FORM_VALUES_CELL} 填的是索引页 ${JSON.stringify(raw)}——索引不是一份体式，填某一份的 slug（如 exam-paper）`];
	const parsed = parseFormAsset(text, { slug: raw });
	// 加载期那六条的**全部**（文本面 ＋ 身份表面）：调用方递了身份表就走 `formAssetProblems`——
	// `board` 掉出身份表／正文注解不逐字这两条只有它判得了（`ADR-0051` 决策 6 第一行 ＋ 决策 7）。
	const loadProblems = Array.isArray(options?.identityRows)
		? formAssetProblems(parsed, options.identityRows)
		: parsed.problems;
	if (loadProblems.length > 0) {
		return [`体式 ${raw} 自己有问题（${loadProblems.length} 处）：${loadProblems.join('；')}——先把它修好，否则选它也进不了基线`];
	}
	const supports = parsed.machine?.supports ?? {};
	const route = options?.route;
	const selection = options?.selection;
	const problems = [];
	// 只在「这一维有确定的取值」时才判（见窄处 ②）。
	if (FORM_ROUTE_VALUES.includes(route) && !(Array.isArray(supports.route) && supports.route.includes(route))) {
		problems.push(`体式 ${raw} 不支持 ${route} × ${selectionLabel(selection)}：它声明的是 route ${listOf(supports.route)} × selection ${listOf(supports.selection)}`);
	}
	if (FORM_SELECTION_VALUES.includes(selection) && !(Array.isArray(supports.selection) && supports.selection.includes(selection))) {
		problems.push(`体式 ${raw} 不支持 ${route} × ${selectionLabel(selection)}：它声明的是 route ${listOf(supports.route)} × selection ${listOf(supports.selection)}`);
	}
	return problems;
}

/**
 * `values.form` 这一格的**形状**那一半（纯形状：⛔ 不读盘、⛔ 不判存在性）。
 *
 * 工具面用它当场抛（那里能看到的值只有请求体本身，读不到 `resources/`）；服务端写点用
 * {@link formSelectionProblems}（形状 ＋ 存在性 ＋ 支持矩阵），**形状那一半共用这一份**。
 *
 * @param {unknown} values `body.values`
 * @returns {string[]} 问题串数组（空数组＝形状站得住）
 */
export function formCellProblems(values) {
	if (values === undefined || values === null) return [];
	if (typeof values !== 'object' || Array.isArray(values)) return [];
	if (!Object.hasOwn(values, FORM_VALUES_CELL)) return [];
	const raw = values[FORM_VALUES_CELL];
	if (typeof raw !== 'string') {
		return [`values.${FORM_VALUES_CELL} 得是字符串（写体式文件名去 .md，如 exam-paper）——收到 ${raw === null ? 'null' : (Array.isArray(raw) ? '数组' : typeof raw)}`];
	}
	if (raw.trim() === '') {
		return [`values.${FORM_VALUES_CELL} 是空串——不选体式就整格别带（⛔ 不填空串占位）`];
	}
	if (raw.trim() !== raw) {
		return [`values.${FORM_VALUES_CELL} 首尾带空白（收到 ${JSON.stringify(raw)}）——slug 逐字比对，空白会让它查不到`];
	}
	if (raw === FORM_INDEX_SLUG) {
		return [`values.${FORM_VALUES_CELL} 填的是索引页 ${JSON.stringify(raw)}——索引不是一份体式，填某一份的 slug（如 exam-paper）`];
	}
	return [];
}

/**
 * 体式目录的**机器面投影**：把 `forms/` 下读到的全文表折成界面能直接渲染的形状
 * （站 1 的预选面要知道每份体式的显示名与它支持哪条路线）。
 *
 * 每条 `{id, label, lead, supports:{route, selection}}`：
 *   · `id` ＝ 文件名去 `.md`（slug，与 `values.form` 同一个值）；
 *   · `label` ＝ H1 的显示名（`ADR-0051` 决策 7：**唯一出处是 H1**）。这里只去掉 H1 末尾的全角括注
 *     （`学习讲义（Study Guide）` → `学习讲义`，屏上不出现英文别名）；⛔ 不另造一份显示名；
 *   · `lead` ＝ H1 下面那一句（`管理.what` 同一个读法，{@link leadOf}）——「已选「X」：<一句它的意思>」
 *     直接用它，⛔ 不在界面层另写一句会漂的说明；
 *   · `supports` 原样取机器面那两维（界面据此灰掉不兼容的路线，⛔ 不自己拼矩阵）。
 *
 * 坏包（`parseFormAsset` 的加载期问题非空）**不进目录**——`ADR-0058` 决策 6「坏包不让进选择」；
 * 它们该在写点 400 里被点名，⛔ 不在屏上摆成一个能点的选项。
 *
 * ## 枚举面比现实窄在哪里
 *
 * ① 只认调用方递进来的这份表（本模块⛔ 不读盘）：目录读不出时这里空表 ⇒ 界面只摆「不选体式」，
 *    那是**如实失败**（读不到就不摆选项），不是「今天没有体裁」。
 * ② 显示名只去掉**一个**末尾全角括注：H1 若用别的写法（半角括号、括注在中间），英文别名会留在屏上。
 * ③ 只按 `parseFormAsset` 的加载期问题过滤；身份表那两条（`boards` 在不在表里、注解逐不逐字）不在这里判
 *    ——那是写点 400 那一档（本函数拿不到身份表）。
 *
 * @param {Map<string, string>|Record<string, string>} texts slug（文件名去 `.md`）→ 文件全文
 * @returns {{id: string, label: string, lead: string, supports: {route: string[], selection: string[]}}[]}
 *   按 id 升序；空表／一份都读不出 ⇒ `[]`
 */
export function formCatalogOf(texts) {
	const get = (key) => (texts instanceof Map ? texts.get(key) : (texts !== null && typeof texts === 'object' ? texts[key] : undefined));
	const slugs = texts instanceof Map ? [...texts.keys()] : Object.keys(texts ?? {});
	const rows = [];
	for (const slug of slugs.sort()) {
		if (!isFormAssetSlug(slug)) continue;
		const text = get(slug);
		if (typeof text !== 'string') continue;
		const parsed = parseFormAsset(text, { slug });
		if (parsed.problems.length > 0) continue;
		const title = titleOf(text);
		if (title === null) continue;
		const supports = parsed.machine?.supports ?? {};
		rows.push({
			id: slug,
			label: displayLabelOf(title),
			lead: leadOf(text),
			supports: {
				route: Array.isArray(supports.route) ? [...supports.route] : [],
				selection: Array.isArray(supports.selection) ? [...supports.selection] : [],
			},
		});
	}
	return rows;
}

/** H1 显示名 → 屏上那一段中文名（只去掉一个末尾全角括注；去掉后为空则原样）。 */
function displayLabelOf(title) {
	const stripped = String(title ?? '').replace(/（[^（）]*）\s*$/u, '').trim();
	return stripped === '' ? String(title ?? '').trim() : stripped;
}

/** `supports` 某一维的读法（只用来写文案；⛔ 不当判据）。 */
function listOf(value) {
	return Array.isArray(value) && value.length > 0 ? value.join('／') : '（没声明）';
}

/** 选材取值 → 中文说法（认不出就原样写）。 */
function selectionLabel(value) {
	return SELECTION_LABELS[value] ?? String(value ?? '整本');
}

/**
 * 加载期的**全部**问题（文本面 ＋ 身份表面）——调用方只看这一份清单。
 *
 * @param {ReturnType<typeof parseFormAsset>} parsed {@link parseFormAsset} 的返回值
 * @param {{id: string, label: string}[]} identityRows 身份表（盘上 `references/patterns/boards.json` 的形状：
 *   `[{ id, label }]` 平表，调用方读进来传，⛔ 本模块不读盘）
 * @returns {string[]} 问题串数组（空数组＝这份体式可以收）
 */
export function formAssetProblems(parsed, identityRows) {
	const problems = [...(parsed?.problems ?? [])];
	const byId = new Map();
	for (const row of Array.isArray(identityRows) ? identityRows : []) {
		if (typeof row?.id === 'string') byId.set(row.id, row);
	}
	if (byId.size === 0) {
		problems.push('身份表是空的（⛔ 不拿空表当「都合法」：那会让下面两条恒绿）');
		return problems;
	}
	const boards = Array.isArray(parsed?.machine?.boards) ? parsed.machine.boards : [];
	for (const id of boards) {
		if (typeof id !== 'string' || id === '') continue;
		if (!byId.has(id)) {
			problems.push(`\`boards\` 里的 ${id} 不在身份表里（身份表是唯一的 id→中文名对照面；体式⛔ 不指书内自造的 id）`);
		}
	}
	// 注解：只判「写了的那几处」，漏注解不在面内（见文件头窄处 ①）。
	for (const match of String(parsed?.text ?? '').matchAll(ANNOTATION_RE)) {
		const [, id, label] = match;
		const row = byId.get(id);
		if (row === undefined) continue; // 不是身份表里的 id：那一条由 `boards` 那两格管，不在这里重复点名
		if (row.label !== label) {
			problems.push(`正文里 ${id} 的中文名注解写成「${label}」，身份表是「${row.label}」——注解必须逐字一致`);
		}
	}
	return problems;
}
