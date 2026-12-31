/**
 * 材料格式（受理白名单）—— **零依赖**模块（那次裁决的落地）。
 *
 * 它由 `src/domain-rules.js` 的同名那一档**整段**搬来（只先拆这一档、其余 23 段不动），
 * `src/domain-rules.js` 在原位置**原样再导出**这些名字（13 个 ＋ 后来补的 3 个）——7 个 `src/` 消费点与既有测试的
 * import 面一行不改，全仓只有 `src/domain-rules.js` 一处 import 本模块。
 *
 * ⚠️ 本模块**不许** import `node:` 内置 / react / 任何第三方，也不许 import `./domain-rules.js`
 * （那会成环）：它被 esbuild 直接打进前端 bundle，只住「两侧都必须知道」的纯事实与派生。
 */

// ── 材料格式（受理白名单）─────────────────────────────────────────────────────
//
// **一份受理面、三处派生**（照同级 `domain-rules.js` 里 `MAX_UPLOAD_BYTES` 的先例）。
// 同一份 `MATERIAL_FORMATS` 同时供给三处，一处都不许各写一份：
//   ① 浏览器 `<input accept>`（src/ui/event-cards.js 的 UploadArea）——只改后端不改它，
//      用户连文件都选不到；
//   ② 服务端上传闸门（src/workflow.js 的 handleUpload）；
//   ③ 400 文案（本文件的 `unsupportedMaterialFormatMessage`）——闸门放开后，一份 .docx
//      **上传成功**而屏上还写着「请选择材料文件（.pdf）」，就是**说假话**
//      （`GLOSSARY.md`「原件」词条把那句列进 _Avoid_）。
//
// ⚠️ 自从那一轮起，上列三处派生的常量是**受理面**
// （`ACCEPTED_MATERIAL_EXTENSIONS` ＝ 云端镜像表 ∪ 直读表 ∪ 本地转换表）：md／txt 不在云端那张表里，
// epub／html／htm／xhtml 也不在，却都必须出现在 accept 与 400 文案里。三张表各管各的事实，
// 见下面 `DIRECT_TEXT_FORMATS` 与 `LOCAL_CONVERT_FORMATS` 两段。
//
// ⚠️ **它是第三方事实的镜像，不是本仓拥有的语义**（`GLOSSARY.md`「材料格式」）：格式能力的
// 事实拥有者是 MinerU。`ROLES`（在同级 `domain-rules.js` 里）用封闭白名单是对的
// （那是本仓**拥有**的分类法）；这里也用白名单，是一次**有代价的裁决**——白名单的腐烂是静默的（上游加了格式，我们默默拒收）。
// 权衡、反证与结论记在 git 历史里那一轮的收口记录 的
// `## Comments`，**别只改名单不改那份记录**。
// 抗腐烂靠三件可验的事：逐条 `calibrated`（有没有成功记录，判据是入库的那一轮真机实测证据
// `.scratch/mineru-verify/probe-result.json`）、`MATERIAL_FORMATS` ⊆ `MINERU_KNOWN_EXTENSIONS`
// （剥后缀那份表）、以及「名单外一律 400 且文案从名单派生」这条闭包。

/**
 * MinerU 云端认识的扩展名（**上游权威口径**＝`docs/reference/mineru-api-contracts.md` §8）。
 * 来源逐条：限制项表（权威，14 种）＝ pdf/图片(png,jpg,jpeg,jp2,webp,gif,bmp)/doc,docx,ppt,pptx,xls,xlsx；
 * `url`/`name` 字段说明另加 `html`；错误码 -60002 那份是**陈旧**的（缺 5 种），不取。
 *
 * ⚠️ 这是「**已知**扩展名」（用来剥后缀，**超集**：含 `.html`），**不是受理白名单**——
 * 受理那一份是下面的 `MATERIAL_FORMATS`，两者必须闭合（前者 ⊇ 后者，测试双向钉住）。
 *
 * ⚠️ 那一轮把它从 `src/mineru-lib.js` 搬到共用领域规则这一侧（那一轮又把它
 * 随整档搬进本模块，`domain-rules.js` 原样再导出）：它**两侧都要知道**（前端要由它判 accept
 * 归属、服务端要由它判受理），而 `src/mineru-lib.js` 只被 Node 侧 import、本模块被 esbuild
 * 直接打进前端 bundle——住那边，前端就永远拿不到「同源」这件事，只能各写一份。
 * `src/mineru-lib.js` 经 `domain-rules.js` 原样再导出它（`stripKnownExtension` 剥的仍是这一份，
 * 全仓只有这一处字面量）。
 */
export const MINERU_KNOWN_EXTENSIONS = Object.freeze([
	"pdf", "png", "jpg", "jpeg", "jp2", "webp", "gif", "bmp",
	"doc", "docx", "ppt", "pptx", "xls", "xlsx", "html",
]);

/**
 * 受理白名单（`GLOSSARY.md`「材料格式」词条）。逐条三格：
 *
 * - `ext`：扩展名（小写、不带点）。**判据只认它**——MinerU 也只按后缀判类型，不看 MIME、
 *   不做内容嗅探（契约快照 §9），两侧与上游同构。
 * - `family`：给人看的形状词（PDF／图片／Word／幻灯片／表格），供界面派生那一行支持格式说明。
 * - `calibrated`：**本仓有没有成功记录**（不是「官方说支持」）。`true` 的三种在当时的真机
 *   实测里拿到过 `state: done` 与根目录 `full.md`（证据 `.scratch/mineru-verify/probe-result.json`，
 *   测试从那份 JSON **解析**出应有集合来钉这里，不手抄第二份）。
 *
 * ⚠️ **`.html` 不在云端镜像这张表里，是一次有记录的取舍**（那一轮 `## Comments`）：实测的 `-10002`
 * 证明 `model_version` 是**请求级** ⇒ html 不能与非 HTML 同批，而本仓的 `convertPdfBatch`
 * 只有一条 `model_version: 'vlm'` 的通道。它今天改由**本地转换表**（`LOCAL_CONVERT_FORMATS`）受理，
 * 所以云端镜像这一张仍然只有 14 条、一个字不动；上游要把它收进云端时，仍须给 `convertPdfBatch`
 * 补一条 `MinerU-HTML` 通道（两批各发一次申请）。
 */
export const MATERIAL_FORMATS = Object.freeze([
	{ ext: "pdf", family: "PDF", calibrated: true },
	{ ext: "png", family: "图片", calibrated: true },
	{ ext: "jpg", family: "图片", calibrated: false },
	{ ext: "jpeg", family: "图片", calibrated: false },
	{ ext: "jp2", family: "图片", calibrated: false },
	{ ext: "webp", family: "图片", calibrated: false },
	{ ext: "gif", family: "图片", calibrated: false },
	{ ext: "bmp", family: "图片", calibrated: false },
	{ ext: "doc", family: "Word", calibrated: false },
	{ ext: "docx", family: "Word", calibrated: true },
	{ ext: "ppt", family: "幻灯片", calibrated: false },
	{ ext: "pptx", family: "幻灯片", calibrated: false },
	{ ext: "xls", family: "表格", calibrated: false },
	{ ext: "xlsx", family: "表格", calibrated: false },
].map(Object.freeze));

/**
 * **已知却不受理**的那几项，**逐条登记理由**。
 *
 * ⚠️ 这一张表是白名单那张**腐烂时的告警**：白名单的腐烂方向是「上游加了格式，我们默默拒收」，
 * 而默默拒收是**最坏的一种腐烂**（用户只看到一句 400，不知道是上游加了还是我们没跟上）。
 * 所以判据是 `MINERU_KNOWN_EXTENSIONS − 受理名单 === 本表`（测试双向钉住）：
 * 上游 §8 多出一种而这里没登记理由 → 红 ⇒ 强制重做一次「收不收」的裁决，而不是让它悄悄过去。
 * 空理由＝没登记，而「没登记」会被读成「可以收」，所以每条必须写清。
 * （今天这张表为空：`.html` 进本地转换表后，上游已知格式全部已受理。）
 */
export const MATERIAL_FORMAT_EXCLUSIONS = Object.freeze([
].map(Object.freeze));

/** 受理白名单的扩展名（按 `MATERIAL_FORMATS` 的顺序；派生，别处不另写一份）。 */
export const MATERIAL_FORMAT_EXTENSIONS = Object.freeze(MATERIAL_FORMATS.map((f) => f.ext));

// ── 本地直读格式（不经 MinerU、由本仓自己收下的文本材料）──────
//
// 病：用户手上已经有一份 Markdown 或纯文本——外部分析工具转的、`mineru parse` 本地跑的、自己写的讲义——
// 而受理面只认云端那 14 种，于是屏上只能教人「转成 .docx 再传」（`MATERIAL_FORMAT_OFF_CHANNEL`
// 的 epub 出路就是这一句）。`GLOSSARY.md`「材料格式」的词条说明白过：那张表是 **MinerU 的镜像**，
// 不是「本仓愿意收什么」的全部。
//
// ⚠️ **它与 `MATERIAL_FORMATS` 是两张表，别合并**（ADR-0062 决策 2）：
//   · 那一张的每一条要 `calibrated`（本仓有没有 MinerU 成功记录）且 ⊆ `MINERU_KNOWN_EXTENSIONS`
//     （剥后缀与上游类型判定同构），md 两条都不满足——云端通道根本不认识 md
//     （契约 §8 逐字「md / txt / epub … 不在 v4」）；
//   · 这一张的每一条是「**本仓自己**解得动」的格式：不需要第三方、不需要额度、没有 200MB 那道。
//     「谁能转」与「谁能收」是两件事实，各自一张表、各自一条闭包。
//
// 每一份直读材料进书夹的形状与云端档**完全一样**：原件照存 `材料/原件/`，转换稿落
// `材料/转换稿/<NN>-<基名>/full.md`——只是那一步「转换」是**恒等映射**（同字节复制）。
// ⚠️ 形状必须一样：`sources[].md` 是**相对 `材料/转换稿/`** 的路径，下游十余处读点与四份
// 提示词模板逐字依赖它（ADR-0062 决策 1 的硬理由）。
//
// ⚠️ 本表**不参与**「原件给不给预览」的判据（那条读 `MATERIAL_FORMATS[].family`）：md 的原件
// 与转换稿同字节，两个入口只会让人以为有区别 ⇒ 只给转换稿那一颗「打开」。
//
// 每条两格：
// - `ext`：扩展名（小写、不带点），与受理名单同一套后缀判法（大小写不敏感、只认末段）。
// - `family`：给人看的形状词，供上传区那一行支持格式说明派生。
// `.txt` 与 md 同走这一档（ADR-0077 决策 8）：恒等复制、同字节检查，不另开转换路径。
export const DIRECT_TEXT_FORMATS = Object.freeze([
	Object.freeze({ ext: "md", family: "Markdown" }),
	Object.freeze({ ext: "markdown", family: "Markdown" }),
	Object.freeze({ ext: "txt", family: "纯文本（.txt）" }),
]);

/** 直读格式的扩展名（派生，别处不另写一份）。 */
export const DIRECT_TEXT_EXTENSIONS = Object.freeze(DIRECT_TEXT_FORMATS.map((f) => f.ext));

// ── 本地转换格式（不经 MinerU、由本仓自己解析成 Markdown 的输入）──────
//
// ADR-0077 决策 3：与云端镜像表、直读表**并列**的第三张表。它背的事实与另外两张都不同：
//   · 云端表背「MinerU 认不认」与 `calibrated`；
//   · 直读表背「恒等复制」；
//   · 本表背「本仓自己解得动」与**每一条自己的坏件探针事实**。
//
// 每条四格：
// - `ext`：扩展名（小写、不带点），与受理名单同一套后缀判法；
// - `family`：给人看的形状词，供上传区那一行支持格式说明派生；
// - `calibrated`：本仓有没有**真实文件**成功记录（存在量词，不要求全部样本成功）。合成夹具不算；
//   由 03 按入库证据（`.scratch/local-format-import/evidence/real-epub-calibration.json`）写入：
//   epub 有两份 `converted:"ok"` 的真书样本 ⇒ `true`；html／htm／xhtml 无真样本 ⇒ 仍 `false`；
// - `container`：**这一条自己的坏件探针事实**——`"zip"` ＝ 能读中央目录、受理时须看字节；
//   `"none"` ＝ 这类格式不是 zip 容器、名字档就收。⛔ 不许按「本地格式」这个类别猜。
//
// ⚠️ 本表**不参与**云端表的「已知 − 受理」闭包（那些后缀不在 `MINERU_KNOWN_EXTENSIONS` 里）；
// 它参与的是 `ACCEPTED_MATERIAL_EXTENSIONS` 那个三表并集。
export const LOCAL_CONVERT_FORMATS = Object.freeze([
	Object.freeze({ ext: "epub", family: "电子书（.epub）", calibrated: true, container: "zip" }),
	Object.freeze({ ext: "html", family: "HTML", calibrated: false, container: "none" }),
	Object.freeze({ ext: "htm", family: "HTML", calibrated: false, container: "none" }),
	Object.freeze({ ext: "xhtml", family: "HTML", calibrated: false, container: "none" }),
]);

/** 本地转换格式的扩展名（派生，别处不另写一份）。 */
export const LOCAL_CONVERT_EXTENSIONS = Object.freeze(LOCAL_CONVERT_FORMATS.map((f) => f.ext));

/**
 * **受理面**（三张表的并集）：浏览器 `<input accept>`、服务端闸门、400 文案三处都从这一份派生。
 * ⚠️ 别拿 `MATERIAL_FORMAT_EXTENSIONS` 当受理面——它只是云端通道那一半。
 */
export const ACCEPTED_MATERIAL_EXTENSIONS = Object.freeze([
	...MATERIAL_FORMAT_EXTENSIONS,
	...DIRECT_TEXT_EXTENSIONS,
	...LOCAL_CONVERT_EXTENSIONS,
]);

// ── 云端通道**不收**、但用户手上有这种东西的那几档───────────────
//
// 本产品走的通道是**云端 API**（`POST /api/v4/file-urls/batch` ＋ `extract/task`），
// 该通道的格式清单与上面的受理白名单一致、**不含 mobi／azw3**（`docs/reference/mineru-api-contracts.md`
// §8 逐字：「md / txt / epub / csv / rtf / odt / ofd / mhtml 不在 v4」）；工作台内置本地转换也只吃
// epub／html／htm／xhtml。⇒ 云端镜像表**一个字不改**（它是通道能力的镜像，不是我们能放开的），
// 对这两档改的是**拒收时说什么**：只列一句「请选择材料文件（支持的后缀：…）」等于让用户自己去猜，
// 而电子书是教材来源里常见的格式，猜不出来的人只会以为产品坏了。
// ⚠️ `.epub` 已进本地转换表（ADR-0077 决策 3），旧通道外句随之下线；这一表只留 mobi／azw3。
//
// ⚠️ **它与 `MATERIAL_FORMAT_EXCLUSIONS` 是两张表，别合并**：那一张是「上游 §8 认识、受理面
// 却不收」的**裁决登记**（`.html` 进本地转换表后今天为空），判据是 `已知 − 受理 === 那张表`
// （闭包钉着，动它会红）。这一张是「上游**这个通道**根本不认识、但用户会拿它来上传」的
// **出路登记**——mobi／azw3 不在 `MINERU_KNOWN_EXTENSIONS` 里，合并进去会把那条闭包弄坏，
// 也会把「要不要收」与「不收时怎么说」两件事糊成一件。
//
// ⚠️ **`guidance` 必须可执行**（票面原话：「不是只列白名单让人自己猜」）：点名工具 ＋ 点名动作，
// 用户照着做就能过。今天登记的两条（mobi／azw3）都指向 calibre 转成 `.epub`——epub 自身已经
// 进本地转换表，所以出路只有「转成 .epub 再上传」这一条，比之前那两条更短也更确定。
//
// 每条四格：
// - `ext`：扩展名（小写、不带点），与受理名单同一套后缀判法。
// - `why`：**为什么云端通道不收它**（一句话，给下一个读到这张表的人）。
// - `container`：**怎么验它是坏件**——`"zip"` ＝ 能读中央目录；`"none"` ＝ 本模块没有这种探针
//   （那就只报「通道外」，⛔ 不许靠猜）。这一格是**每条自己的事实**，不是这个类别的隐含假设。
// - `hint` / `guidance`：两处文案（常显短句／选到时的完整出路），见各自的注释。
export const MATERIAL_FORMAT_OFF_CHANNEL = Object.freeze([
	{
		ext: "mobi",
		why: "云端通道（file-urls/batch ＋ extract/task）的格式清单不含 mobi（契约快照 §8）；"
			+ "它也不是本仓内置本地转换吃的格式——工作台自己解不开它。",
		// 「坏件探针怎么查」是**这一格**的事：mobi／azw3 不是 zip 容器 ⇒ 不做中央目录探针。
		container: "none",
		// 上传区常显的那一行：只答「要不要转换、用什么工具」，**短**（它紧贴「支持格式」那行，
		// 一长就会把同一屏下面的键继续往下推）。具体目标格式与步骤在 `guidance` 里。
		hint: "mobi 需先用 calibre 转换后才能上传（选到它会给出完整做法）。",
		// 选到它时那条红字：**可执行**到能照着做（票面原话「不是只列白名单让人自己猜」）。
		guidance: "mobi 暂不支持直接上传。请用 calibre 把它转成 .epub 再上传："
			+ "在 calibre 里选这本书 →「转换书籍」→ 输出格式选 EPUB → 转换完成后上传得到的 .epub。",
	},
	{
		ext: "azw3",
		why: "云端通道（file-urls/batch ＋ extract/task）的格式清单不含 azw3（契约快照 §8）；"
			+ "它也不是本仓内置本地转换吃的格式——工作台自己解不开它。",
		container: "none",
		hint: "azw3 需先用 calibre 转换后才能上传（选到它会给出完整做法）。",
		guidance: "azw3 暂不支持直接上传。请用 calibre 把它转成 .epub 再上传："
			+ "在 calibre 里选这本书 →「转换书籍」→ 输出格式选 EPUB → 转换完成后上传得到的 .epub。",
	},
].map(Object.freeze));

const MATERIAL_FORMAT_OFF_CHANNEL_BY_EXT = new Map(MATERIAL_FORMAT_OFF_CHANNEL.map((f) => [f.ext, f]));

/** 这一份材料属于「云端通道不收、但有出路」的那一档吗（认不出／不在表里返回 `null`）。 */
function materialFormatOffChannelOf(name) {
	return MATERIAL_FORMAT_OFF_CHANNEL_BY_EXT.get(materialExtensionOf(name)) ?? null;
}

/**
 * 一份材料进受理闸门的**四档结局**（加直读非文本那一档，共五档）。
 *
 * `UNSUPPORTED` 与 `OFF_CHANNEL` 在机器眼里都是「这一次不收」，但**对用户是两件事**：
 * 前者是「你选了个我们压根不认识的杂后缀」（能选的后缀就在文案里），后者是「这个格式云端
 * 通道不收，但有一条能走的路」（换一条路就能成）。`CORRUPT` 再不一样：**文件本身坏了**，
 * 换格式也救不回来。三档的机器码互不相同（票面验收②：错误码要与「格式不支持」区分）。
 */
export const MATERIAL_INTAKE = Object.freeze({
	ACCEPTED: "accepted",
	UNSUPPORTED: "unsupported",
	OFF_CHANNEL: "off-channel",
	CORRUPT: "corrupt",
	// 直读格式（md）收下了，但**字节不是 UTF-8 文本**。
	// 它与 `CORRUPT` 分开：换一份编码正确的文本就能成，不必重新拿一份原件。
	NOT_TEXT: "not-text",
});

/** 机器码（HTTP 回包里的 `code`）：四档互不相同，客户端/日志据此分辨是哪一件事。 */
const MATERIAL_INTAKE_CODE = Object.freeze({
	UNSUPPORTED: "unsupported-material-format",
	OFF_CHANNEL: "material-channel-unavailable",
	CORRUPT: "material-file-corrupt",
	NOT_TEXT: "material-file-not-text",
});

/**
 * 「这份文件本身是坏的」那句（**不许**改口去讲换格式——它换格式也还是坏的）。
 * 票面逐字要求报「文件已损坏」，且与「格式不支持」分开。
 */
function corruptContainerMaterialMessage(ext) {
	return `这份文件已损坏（${ext} 的 zip 结构不完整：读不出可用的中央目录）。`
		+ `请重新获取一份能正常打开的副本再上传。`;
}

/** 直读格式的字节里有 NUL：它不是文本，别把它当文本收下（后缀从直读表派生，不手抄第二份）。 */
export function notTextBinaryMessage() {
	const list = DIRECT_TEXT_FORMATS.map((f) => `.${f.ext}`).join("/");
	return `这份文件里有二进制内容，不是文本文件。请确认选的是文本材料（${list}）再上传。`;
}

/**
 * 直读格式的字节读不成 UTF-8。
 * ⚠️ **不自动转码**：GBK/GB18030 的 md 转对了是运气、转错是乱码，而乱码要用户到阶段页才发现。
 * 让用户另存一次，代价小且可预期。
 */
export function notUtf8TextMessage() {
	return `这份文件不是 UTF-8 编码的文本（读出来是乱码）。请用编辑器另存为 UTF-8 编码再上传。`;
}

/**
 * 直读格式的字节**是不是 UTF-8 文本**——`null` ＝ 没问题；`"binary"`／`"encoding"` ＝ 坏在哪。
 *
 * ⚠️ 只在**拿得到字节**时判（服务端闸门）；界面选文件那一刻不读整份（一份 300MB 的 md 读进
 * 浏览器内存只为判编码，不划算）⇒ 名字那一档照收，字节那一档再拒。
 * ⚠️ 认不出字节形状（非 Uint8Array/ArrayBuffer）**不判坏**：少说一句只是啰嗦，多说一句就是承诺。
 */
function directTextBytesProblem(bytes) {
	const view = zipBytesOf(bytes);
	if (view === null) return null;
	if (view.includes(0)) return "binary";
	if (typeof TextDecoder !== "function") return null;
	try {
		new TextDecoder("utf-8", { fatal: true }).decode(view);
	} catch {
		return "encoding";
	}
	return null;
}

/* ── zip 结构探针（**只判「读不读得到中央目录」这一件事**）─────────────────────────────
 *
 * 为什么住在这里而不是引一个 zip 库：本模块**零依赖**（它被 esbuild 直接打进前端 bundle，
 * 见文件头），而判定要在**界面与服务端两侧**跑（票面：选到 epub 时界面就得把「坏件」与
 * 「格式不支持」分开报，不许等一趟网络往返）。`adm-zip` 只在 Node 侧、且它会**解压**——
 * 我们只需要读文件尾那 22 字节的目录索引。
 *
 * ⚠️ **它不证明「这份 epub 能读」**：只证明**尾部有中央目录且指得到它**（真实坏样本的形状
 * 是「头部有 PK\x03\x04、尾部连 EOCD 都没有」，1.34MB 的残缺下载）。中央目录里的条目坏、
 * OPF 缺、内容加密——这一层全看不见，那些由转换侧与用户自己发现。**少说一句只是啰嗦，
 * 多说一句就是承诺**：所以只有**明确读到矛盾**（尾部没有 EOCD／EOCD 指不到中央目录）才判坏件；
 * 读不懂（zip64 / 条目数字段溢出）**不判坏件**——见下面的提前返回。
 */
const ZIP_EOCD_SIGNATURE = Object.freeze([0x50, 0x4b, 0x05, 0x06]);
const ZIP_CENTRAL_SIGNATURE = Object.freeze([0x50, 0x4b, 0x01, 0x02]);
const ZIP_EOCD_MIN_BYTES = 22;
const ZIP_EOCD_MAX_COMMENT = 0xffff;

/** 把 Buffer / Uint8Array / ArrayBuffer / 其它视图统一成字节视图；认不出返回 `null`。 */
function zipBytesOf(bytes) {
	if (bytes === null || bytes === undefined) return null;
	if (bytes instanceof Uint8Array) return bytes;
	if (bytes instanceof ArrayBuffer) return new Uint8Array(bytes);
	if (ArrayBuffer.isView(bytes)) return new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	return null;
}

/** 小端 32 位读（EOCD 里的中央目录偏移/大小）。 */
function zipU32(view, at) {
	return (view[at] | (view[at + 1] << 8) | (view[at + 2] << 16) | (view[at + 3] << 24)) >>> 0;
}

/**
 * 这份字节**看起来坏掉了吗**（`true` ＝ 明确读到矛盾：没 EOCD／EOCD 指不到中央目录）。
 * 认不出（拿不到字节、zip64、条目数溢出字段）一律 **`false`**——**不拿读不懂当坏件**。
 *
 * ⚠️ 名字说的是「看起来坏」而不是「完好」：这个探针只有**证伪**能力，没有「这份 epub 可用」的
 * 断言（见上面那条边界）。取名成 `…Readable` 会把「没证到坏」说成「读得动」，那正是总纲里
 * 「自称 ≠ 实现」的一格。
 */
function zipStructureLooksBroken(bytes) {
	const view = zipBytesOf(bytes);
	if (view === null) return false; // 拿不到字节 ≠ 文件坏了
	if (view.length < ZIP_EOCD_MIN_BYTES) return true;
	// EOCD 在尾部、后面最多跟 64KB 注释：从「最后可能的位置」往回找，且注释长度必须刚好收尾
	// （只看魔数不看收尾，会把压缩数据里偶然出现的 `PK\x05\x06` 当成目录索引）。
	const earliest = Math.max(0, view.length - ZIP_EOCD_MIN_BYTES - ZIP_EOCD_MAX_COMMENT);
	let eocd = -1;
	for (let at = view.length - ZIP_EOCD_MIN_BYTES; at >= earliest; at -= 1) {
		if (view[at] !== ZIP_EOCD_SIGNATURE[0] || view[at + 1] !== ZIP_EOCD_SIGNATURE[1]
			|| view[at + 2] !== ZIP_EOCD_SIGNATURE[2] || view[at + 3] !== ZIP_EOCD_SIGNATURE[3]) continue;
		const commentLength = view[at + 20] | (view[at + 21] << 8);
		if (at + ZIP_EOCD_MIN_BYTES + commentLength === view.length) {
			eocd = at;
			break;
		}
	}
	if (eocd < 0) return true;
	const entries = view[eocd + 10] | (view[eocd + 11] << 8);
	const dirSize = zipU32(view, eocd + 12);
	const dirOffset = zipU32(view, eocd + 16);
	// zip64：字段溢出成哨兵值 ⇒ 这份探针读不懂它的布局，**不判坏件**。
	if (entries === 0xffff || dirSize === 0xffffffff || dirOffset === 0xffffffff) return false;
	if (entries === 0) return false; // 空压缩包：结构自洽（有没有用是另一件事）
	if (dirOffset >= eocd || dirOffset + dirSize > eocd) return true;
	// 中央目录的签名对不上 ⇒ 索引指向的不是目录（截断/嫁接的常见形状）。
	return !(view[dirOffset] === ZIP_CENTRAL_SIGNATURE[0] && view[dirOffset + 1] === ZIP_CENTRAL_SIGNATURE[1]
		&& view[dirOffset + 2] === ZIP_CENTRAL_SIGNATURE[2] && view[dirOffset + 3] === ZIP_CENTRAL_SIGNATURE[3]);
}

/**
 * 一份材料**能不能进云端通道**、不能的话对它说什么——两侧（界面选文件／服务端闸门）**同一份**判据。
 *
 * 拒绝也要分得清是哪一件事，因为三件事要用户做的动作完全不同：
 *   · `ACCEPTED`：照常走；
 *   · `UNSUPPORTED`：只说可选后缀（既有那一档，本票不动）；
 *   · `OFF_CHANNEL`：云端通道不收这个格式，**给一条能走通的路**；
 *   · `CORRUPT`：**文件本身坏了**，换格式也救不回来，得重新拿一份。
 *
 * ⚠️ **坏件探针只对表里声明了 `container: "zip"` 的那几条跑**：云端受理格式（docx/pptx 也是
 * zip 容器）不走这一层——把它们也拦在本地等于替 MinerU 先判一次「它读不读得动」，那是另一个
 * 决定。所以 `x.docx` 配一份烂字节**照旧返回 `ACCEPTED`**。本地转换表里的 epub 是 `"zip"`，
 * 名字档就说明它要字节，坏 zip 判 `CORRUPT`、好 zip 最终 `ACCEPTED`；html／htm／xhtml 是
 * `"none"`，名字档就收。
 *
 * ⚠️ `bytes` 可以不给：界面那次选文件在拿不到 `arrayBuffer` 时（老浏览器/夹具）只有名字，
 * epub 那一档按名字先收（`needsBytes:true`）——**不许凭空替一份没读到的文件宣布「已损坏」**。
 *
 * @param {object} input
 * @param {string|null|undefined} input.name 文件名（**只认末段后缀**，与 MinerU 的类型判定同构）
 * @param {Uint8Array|ArrayBuffer|Buffer|null} [input.bytes] 文件字节（缺省＝只按名字判）
 * @returns {{status: string, code: string|null, message: string, needsBytes: boolean}}
 *   `needsBytes: true` ＝「这一档**受理了，但要看到字节才定得下来**」（本地转换表里声明为 zip
 *   的条目，今天只有 epub；以及日后登记成 zip 的通道外条目）。调用方拿这个字段决定「要不要为了
 *   判定去读一份文件」，⛔ 不要再各自去猜「哪几个状态算要读」——加新档时那种猜法会**静默**把新档
 *   当成「名字就能判」。直读格式的 `needsBytes` 仍是 `false`：名字档就收，字节档只在服务端读到
 *   字节时再拒非文本（界面可选对小文件预检，但不要求读整份）。
 */
export function judgeMaterialFileIntake({ name, bytes = null } = {}) {
	// 本地转换格式：按表受理。非 zip 的（html/htm/xhtml）名字档就收；
	// zip 的（epub）名字档要走到字节档才分得出好 zip 与坏 zip（ADR-0077 决策 5）。
	const local = localConvertFormatOf(name);
	if (local !== null) {
		if (local.container === "zip") {
			if (bytes === null || bytes === undefined) {
				return { status: MATERIAL_INTAKE.ACCEPTED, code: null, message: "", needsBytes: true };
			}
			if (zipStructureLooksBroken(bytes)) {
				return {
					status: MATERIAL_INTAKE.CORRUPT,
					code: MATERIAL_INTAKE_CODE.CORRUPT,
					message: corruptContainerMaterialMessage(local.ext),
					needsBytes: false,
				};
			}
		}
		return { status: MATERIAL_INTAKE.ACCEPTED, code: null, message: "", needsBytes: false };
	}
	// 直读格式：名字那一档就收，**字节那一档才判它是不是文本**。
	// ⚠️ 与云端档相反的方向：这里「收下」不依赖第三方，所以不需要先读字节才敢说收；
	// 但读不成 UTF-8 时**必须**拒——放它进去就会在阶段页变成一句「转换稿乱码」，
	// 而那句给出的出路是「换一份扫描件别的内容」，对 md 根本不成立。
	if (isDirectTextMaterial(name)) {
		const problem = bytes === null || bytes === undefined ? null : directTextBytesProblem(bytes);
		if (problem === "binary" || problem === "encoding") {
			return {
				status: MATERIAL_INTAKE.NOT_TEXT,
				code: MATERIAL_INTAKE_CODE.NOT_TEXT,
				message: problem === "binary" ? notTextBinaryMessage() : notUtf8TextMessage(),
				needsBytes: false,
			};
		}
		return { status: MATERIAL_INTAKE.ACCEPTED, code: null, message: "", needsBytes: false };
	}
	if (isCloudMaterialFormat(name)) {
		return { status: MATERIAL_INTAKE.ACCEPTED, code: null, message: "", needsBytes: false };
	}
	const entry = materialFormatOffChannelOf(name);
	if (entry === null) {
		return {
			status: MATERIAL_INTAKE.UNSUPPORTED,
			code: MATERIAL_INTAKE_CODE.UNSUPPORTED,
			message: unsupportedMaterialFormatMessage(),
			needsBytes: false,
		};
	}
	// 坏件探针只对**表里声明了 zip 容器**的那几格跑：`container` 是每一条自己的事实，
	// 不是「通道外」这个类别的隐含假设（见 `MATERIAL_FORMAT_OFF_CHANNEL` 每一格的注释）。
	if (entry.container === "zip" && bytes !== null && bytes !== undefined && zipStructureLooksBroken(bytes)) {
		return {
			status: MATERIAL_INTAKE.CORRUPT,
			code: MATERIAL_INTAKE_CODE.CORRUPT,
			message: corruptContainerMaterialMessage(entry.ext),
			needsBytes: false,
		};
	}
	return {
		status: MATERIAL_INTAKE.OFF_CHANNEL,
		code: MATERIAL_INTAKE_CODE.OFF_CHANNEL,
		message: entry.guidance,
		// 只有 zip 容器才需要看字节分坏件；`container: "none"` 的（mobi／azw3）名字档就定得下来。
		needsBytes: entry.container === "zip" && (bytes === null || bytes === undefined),
	};
}


const MATERIAL_FORMAT_SET = new Set(MATERIAL_FORMAT_EXTENSIONS);
const DIRECT_TEXT_SET = new Set(DIRECT_TEXT_EXTENSIONS);
const LOCAL_CONVERT_SET = new Set(LOCAL_CONVERT_EXTENSIONS);

/** 末段扩展名（小写、不带点）；没有扩展名返回空串。**只认末段**：`讲义.v2.pdf` 判 pdf。 */
export function materialExtensionOf(name) {
	const match = /\.([A-Za-z0-9]+)$/.exec(String(name ?? "").trim());
	return match === null ? "" : match[1].toLowerCase();
}

/**
 * 这份材料在**云端通道**的受理白名单里吗（**只看后缀**，与 MinerU 的类型判定同构，契约快照 §9）。
 * 大小写不敏感（`讲义.PDF` 收）；无扩展名不收（上游实测：无扩展名文件判 -60002）。
 * ⚠️ 它不是「受不受理」的全部——直读格式不在这一张表里（见 {@link isDirectTextMaterial}）。
 */
function isCloudMaterialFormat(name) {
	return MATERIAL_FORMAT_SET.has(materialExtensionOf(name));
}

/** 这一份是**直读格式**吗（md/markdown/txt；本仓自己收下、不经 MinerU，恒等复制）。 */
export function isDirectTextMaterial(name) {
	return DIRECT_TEXT_SET.has(materialExtensionOf(name));
}

/** 这一份是**本地转换格式**吗（epub/html/htm/xhtml；本仓自己解析成 Markdown、不经 MinerU）。 */
export function isLocalConvertMaterial(name) {
	return LOCAL_CONVERT_SET.has(materialExtensionOf(name));
}

/**
 * 这份材料**受不受理**（云端镜像 ∪ 直读 ∪ 本地转换）——界面与服务端问「收不收」时读这一份。
 * ⚠️ `isCloudMaterialFormat` 连的仍是云端表那一张；判「能不能自动切开」读的也仍是
 * `MATERIAL_FORMATS`（只有云端档有那些事实）。
 */
export function isAcceptedMaterialFormat(name) {
	return isCloudMaterialFormat(name) || isDirectTextMaterial(name) || isLocalConvertMaterial(name);
}

const MATERIAL_FORMAT_BY_EXT = new Map(MATERIAL_FORMATS.map((f) => [f.ext, f]));
const LOCAL_CONVERT_FORMAT_BY_EXT = new Map(LOCAL_CONVERT_FORMATS.map((f) => [f.ext, f]));

/**
 * 这一份材料的格式条目（`MATERIAL_FORMATS` 里那一格；认不出／不在受理名单里返回 `null`）。
 *
 * ⚠️ **「按格式」一律从这里派生**：界面要判「这份材料是什么形状」
 * 时读 `family`，不许各处自己判一遍后缀——受理闸门判的是「收不收」，这里答的是「它是什么」，
 * 同一份 `MATERIAL_FORMATS` 供两问，别处再写一份 `.endsWith('.pdf')` 就是第二套名单。
 */
export function materialFormatOf(name) {
	return MATERIAL_FORMAT_BY_EXT.get(materialExtensionOf(name)) ?? null;
}

/** 本地转换格式那一格（`LOCAL_CONVERT_FORMATS`；认不出／不在表里返回 `null`）。 */
function localConvertFormatOf(name) {
	return LOCAL_CONVERT_FORMAT_BY_EXT.get(materialExtensionOf(name)) ?? null;
}

/** 原件在书夹里的目录（**机器身份词**：路径一个字不改，见 `workflow.js` 的 `sourcesDir`）。 */
const ORIGINAL_SOURCE_DIR = "sources";

/** 一份原件在书夹内的相对路径（`sources/<上传时的文件名>`；路径形状只有这一份）。 */
export function originalSourceRel(file) {
	return `${ORIGINAL_SOURCE_DIR}/${String(file ?? "")}`;
}

/**
 * **这份原件给不给预览入口**——`ADR-0011` 决策 2 的**按格式例外**，不是推翻它。
 *
 * `ADR-0011` 决策 2 不给原件预览入口的理由是「原件是**版式件**，翻开它等于回到纸质扫描件」。
 * 那条论证对版式件成立、对**一张板书照片**不成立（照片的原件就是最好的核对对象），而
 * 14 种云端受理格式里 9 种转换质量**未标定**（`MATERIAL_FORMATS[].calibrated`）——与其赌转换质量，
 * 不如把核对入口挪到原件。于是判据落在**格式族**上：`family === 'PDF'` 保持不给，其余给。
 * ADR-0077 决策 6 把判据面扩到 `LOCAL_CONVERT_FORMATS`（epub／html／htm／xhtml 也按 family 给），
 * 直读表（md／markdown／txt）仍**不在**判据面内：两份同字节，一个入口就够（ADR-0062 的后果）。
 *
 * - 判据读的是 `MATERIAL_FORMATS[].family` 与 `LOCAL_CONVERT_FORMATS[].family` 两张表
 *   （那一轮落的逐条标记），**不自己判一遍后缀**；
 * - **认不出的一律不给**（`false`）：白名单外的后缀没有族，也就没人能承诺「点开有东西看」；
 * - 与 `productOpenMode` **是两条判据、两个出口**：那条管产物（哪些有正文、开不开右栏），
 *   这条管材料行的原件入口。原件**不进** `productOpenMode` 的 `'preview'` 分支——那份清单
 *   同时是后端 `/textbook/file` 的白名单，原件进去等于顺带放行一条读原件字节的路由。
 *
 * ⚠️ **给入口 ≠ 承诺宿主能渲染**：那条预览通道是**宿主的**阅读器（`ADR-0010` 决策 1 的
 * `sidebarRight.openResource`），它在图片／PDF／PPTX 上的渲染能力属宿主事实，本仓没有随库
 * 的契约快照可查（见当时的 `## Comments`）。本函数只答「给不给入口」。
 */
export function originalPreviewOpenable(name) {
	const format = MATERIAL_FORMAT_BY_EXT.get(materialExtensionOf(name))
		?? LOCAL_CONVERT_FORMAT_BY_EXT.get(materialExtensionOf(name))
		?? null;
	return format !== null && format.family !== "PDF";
}

/**
 * 这份材料的**形状词**（`MATERIAL_FORMATS` 的 `family`：PDF／图片／Word／幻灯片／表格）。
 * 不在受理名单里（无扩展名／后缀不在名单）返回**空串**——读不出形状就不许替它编一个。
 *
 * ⚠️ **按格式**下判断的**唯一**入口。它由 `MATERIAL_FORMATS` 派生，
 * 所以别处（判「自动切开对不对它生效」那一族）**不许再自己判一遍后缀**——
 * 受理名单改了而判定还停在手抄的 `/\.pdf$/` 上，就是两侧分叉的那种病（当时的病根）。
 *
 * ⚠️ 复用上面那个 `MATERIAL_FORMAT_BY_EXT`（code-review P3）：它与正上方建好 Map 的
 * `materialFormatOf()` 认的是**同一件事**（「这份材料的格式条目是哪一格」），
 * 两份实现迟早分叉——而 `materialFormatOf` 认不出的（白名单外的后缀）这里必须同样返回空串。
 */
export function materialFormatFamily(name) {
	return materialFormatOf(name)?.family ?? "";
}

/**
 * 能被**本机自动切开**的那一族（由名单里 `ext === "pdf"` 那一行的 `family` 派生）。
 *
 * ⚠️ 派生而不是写死显示词 `「PDF」`：那是个**给人看的形状词**，改一次措辞（→「PDF 文件」）
 * 这道判据就静默失灵；族本身才是判据的支点（那一轮立这条名单就是为了这个）。
 * 名单里没有 pdf ⇒ 空串，而空串**不认任何族**（下面那道判据里显式挡掉），不许退化成「什么都算」。
 */
const AUTO_SPLIT_FAMILY = MATERIAL_FORMATS.find((f) => f.ext === "pdf")?.family ?? "";

/**
 * 这份材料**能不能被自动切开**（页数按 `page_ranges`、体积按本机 PyMuPDF 物理切）。
 *
 * 事实依据（契约快照 §6，`mineru/backend/analyze.py:148-149`）：`page_ranges` **官方只对 PDF 生效**，
 * 判的是**上传文件的后缀**；本机那条 PyMuPDF 物理切分链路也只对 PDF 跑得起来。
 * ⚠️ 这**不是**「非 PDF 没有页数」——200 页上限对所有格式都适用（`-60006` 无 PDF 限定）；
 * 切不动的是 `page_ranges` 这个参数与本地物理切分这两条链路。
 *
 * 认不出的（无扩展名／不在受理名单）一律 **false**：少说一句只是啰嗦，多说一句就是承诺。
 */
export function isAutoSplittableMaterial(name) {
	return AUTO_SPLIT_FAMILY !== "" && materialFormatFamily(name) === AUTO_SPLIT_FAMILY;
}

/**
 * `<input accept>` 的取值（浏览器文件选择器据此列出可选格式）。
 * ⚠️ 这是**受理面**（云端镜像 ∪ 直读 ∪ 本地转换），**不是** `MINERU_KNOWN_EXTENSIONS`——那份含
 * `.html`（它今天由本地转换表受理，所以也在受理面里，但受理面的出处仍是三张表不是这份已知表）。
 */
export function materialFormatAccept() {
	return ACCEPTED_MATERIAL_EXTENSIONS.map((ext) => `.${ext}`).join(",");
}

/** 直读格式的扩展名剥法（转换稿目录名要用；`stripKnownExtension` 只认云端那张已知表）。 */
export function stripDirectTextExtension(name) {
	const ext = materialExtensionOf(name);
	if (!DIRECT_TEXT_SET.has(ext)) return String(name ?? "");
	return String(name).slice(0, -(ext.length + 1));
}

/** 本地转换格式的扩展名剥法（转换稿目录名要用；`stripKnownExtension` 只认云端那张已知表）。 */
export function stripLocalConvertExtension(name) {
	const ext = materialExtensionOf(name);
	if (!LOCAL_CONVERT_SET.has(ext)) return String(name ?? "");
	return String(name).slice(0, -(ext.length + 1));
}

/**
 * 超出受理面时的人话（服务端 400 与界面预检共用这一句）。
 * 可选格式**逐个列在文案里**（取自受理面，不另抄一份）——判据照同级 `domain-rules.js` 里
 * `ROLES` 越界那句：调用方看得见该送什么，才叫可读。
 * ⚠️ **文案里不许出现「PDF」二字**（票面验收）：它是**扩展名事实**（`.pdf` 那种小写后缀），
 * 不是把上传入口说成「只收 PDF」——那样 `.docx` 上传成功时屏上就在说假话。
 */
export function unsupportedMaterialFormatMessage() {
	const list = ACCEPTED_MATERIAL_EXTENSIONS.map((ext) => `.${ext}`).join("、");
	return `请选择材料文件（支持的后缀：${list}）`;
}
