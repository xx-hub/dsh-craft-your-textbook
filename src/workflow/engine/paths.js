/**
 * 造书工作台 · 书夹位置注册表（engine 内部子模块 2/4，那一轮）
 *
 * 本簇是**位置**：DSH home、项目根目录、注册表（旧书不动、仍记在默认目录；回收站里的书也记录新位置）、
 * 每本书的账本／状态／过程记录三个固定路径，以及给书名找空位。
 *
 * 依赖图位置：**叶子之上的第一层**——import `./labels.js` 的 `PROJECT_ID_RE` 与
 * `src/domain-rules.js` 的**书夹形状段名常量**（后者是纯模块、无 Node 依赖，方向仍是向上）。
 * ⚠️ `registeredDir` **刻意不导出**（ADR-0016 那一族的防回潮判据按名字钉它不在 engine 导出面上，
 *   见 `test-ledger-seq-integrity.mjs`）：它只是 `projectDir` 的内部一步。
 *
 * ⚠️ 这里**不许**顺手加新的宿主读取：`sessionWorkspace` 读 `ctx.get('sessions')` /
 *   `ctx.get('workspaceRegistry')` 两条既有通道是宿主契约闸门已经认下的；再加一条就是
 *   「用谁不声明谁」（AGENTS.md 宿主契约第一条），闸门会报未登记动态读取。
 */
import { homedir } from 'node:os'
import { join, resolve, dirname } from 'node:path'
import { mkdirSync, readFileSync, existsSync, writeFileSync, renameSync, statSync, readdirSync, lstatSync, realpathSync } from 'node:fs'

import { PROJECT_ID_RE } from './labels.js'
import { isPlainObject } from '../../plain-object.js'
import { isWithin } from '../../path-guard.js'
import {
  WORK_DIR_NAME,
  PROPOSAL_DIR_NAME,
  PROCESS_DIR_NAME,
  ARCHIVE_DIR_NAME,
  MATERIAL_DIR_NAME,
  CONVERTED_DIR_NAME,
  MANIFEST_FILE_NAME,
  REGISTRY_FILE_NAME,
  DETAIL_DIR_NAME,
  REPORT_DIR_NAME,
  CHAPTER_SHARD_DIR_NAME,
  chapterName,
  chapterRel,
  prefaceRel,
  knowledgeRel,
  outlineRel,
  deliverableBookRel,
  deliverableChapterNo,
  isDeliverableBookRel,
  sanitizeFolderName,
  README_FILE_NAME,
  LEGACY_README_FILE_NAME,
  DELIVERABLE_DIR_NAME,
  DELIVERABLE_PREFACE_REL,
  DELIVERABLE_KNOWLEDGE_REL,
  LEGACY_PRODUCT_REL,
  auditName,
  LEGACY_WORK_DIR_NAME,
  LEGACY_PROPOSAL_DIR_NAME,
  LEGACY_ARCHIVE_DIR_NAME,
  LEGACY_CONVERTED_DIR_NAME,
  LEGACY_DIR_RELS,
  LEGACY_FILE_RELS,
  LEGACY_CONTRACT_SIGNATURE,
  NEW_CONTRACT_SIGNATURE,
  BOOK_CONTRACT_CONFLICTS,
  ORIGINAL_DIR_NAME,
  PATTERNS_DIR_NAME,
  LEDGER_FILE_NAME,
  PROCESS_LOG_FILE_NAME,
  LEGACY_SOURCES_DIR_NAME,
  LEGACY_PATTERNS_DIR_REL,
  LEGACY_TIMELINE_FILE_NAME,
  LEGACY_PROCESS_LOG_FILE_NAME,
  posixBookRel,
} from '../../domain-rules.js'


export function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (fromEnv !== undefined && fromEnv.trim() !== '') return fromEnv
  return join(homedir(), '.dsh')
}


export function projectsRoot() {
  const root = join(dshHome(), 'textbook', 'projects')
  mkdirSync(root, { recursive: true })
  return root
}


// ── 书夹位置注册表 ───────────────────────────────────────────────────────────
// 新书默认建在"会话的工作区目录"里、文件夹名用书名；注册表记录每个项目
// 当前的实际目录（旧书不动，仍记在默认目录；回收站里的书也记录新位置）。

export function registryPath() { return join(dshHome(), 'textbook', 'registry.json') }


/** registry 读失败只有一种对外契约；底层原因原样挂在 cause 上。 */
function registryUnreadable(path, cause) {
  const reason = cause instanceof Error ? cause.message : String(cause)
  const error = new Error(`registry 无法读取：${path}：${reason}`, { cause })
  error.code = 'REGISTRY_UNREADABLE'
  error.registryPath = path
  return error
}


export function readRegistry() {
  const path = registryPath()
  let raw
  try {
    raw = JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    if (error?.code === 'ENOENT') return {}
    throw registryUnreadable(path, error)
  }
  if (!isPlainObject(raw)) {
    throw registryUnreadable(path, new TypeError('registry 顶层必须是 plain object'))
  }
  return raw
}


// 暂存件与目标同目录；后缀带 pid，避免不同进程互相覆盖。失败残留有意不删。
const REGISTRY_TEMP_SUFFIX = `.${process.pid}.tmp`


export function writeRegistry(registry, writeFile = writeFileSync) {
  const path = registryPath()
  mkdirSync(dirname(path), { recursive: true })
  const temporary = path + REGISTRY_TEMP_SUFFIX
  writeFile(temporary, JSON.stringify(registry, null, 2) + '\n', 'utf8')
  renameSync(temporary, path)
}


/**
 * 登记一本书的位置。
 *
 * `sessionId` 是**书夹读不出时仍能判断归属**的那一份备份：书夹还在时归属只认书夹内
 * `meta.session`；书夹目录不在／身份件坏了以后，`meta.session` 读不到，`listProjects`
 * 只能靠这一格决定「这条不可用信号该给哪个会话」。不传时保留旧值（人搬书、旧调用）。
 */
export function registerProject(projectId, dir, sessionId = null) {
  const registry = readRegistry()
  const previous = registry[projectId]
  const session = typeof sessionId === 'string' && sessionId !== ''
    ? sessionId
    : (typeof previous?.session === 'string' && previous.session !== '' ? previous.session : null)
  registry[projectId] = session === null ? { dir } : { dir, session }
  writeRegistry(registry)
}


/** 已登记项目的实际目录（没有登记返回 null）。
 *
 * ⚠️ **registry 是唯一索引**（ADR-0056 决策 6）：本函数只查注册表，**没有**「按约定目录猜」的回落——
 *   回落那一行是「两条索引」的第二条（那一轮删掉；取样见
 *   git 历史里那一轮的收口记录 的 §1）。 */
function registeredDir(projectId, registry = readRegistry()) {
  const entry = registry[projectId]
  if (entry !== undefined && typeof entry.dir === 'string' && entry.dir !== '') return entry.dir
  return null
}


/** 会话的工作区目录（会话头里的 cwd；拿不到返回 null）。 */
export function sessionWorkspace(ctx, sessionId) {
  try {
    const session = ctx.get('sessions')?.get?.(sessionId)
    const cwd = session?.header?.cwd
    if (typeof cwd === 'string' && cwd.trim() !== '' && existsSync(cwd) && statSync(cwd).isDirectory()) {
      return cwd
    }
  } catch { /* 走下一通道 */ }
  try {
    const registrySvc = ctx.get('workspaceRegistry')
    const list = typeof registrySvc?.list === 'function' ? registrySvc.list() : []
    for (const ws of list) {
      const members = ws?.sessionIds
      if (!Array.isArray(members)) continue
      const hit = members.find((m) => (m?.id ?? m) === sessionId)
      if (hit !== undefined && typeof hit?.cwd === 'string' && existsSync(hit.cwd) && statSync(hit.cwd).isDirectory()) {
        return hit.cwd
      }
    }
  } catch { /* 保持 null */ }
  return null
}


/**
 * 书名 → 合法文件／文件夹名：**定义住在 `domain-rules.js`**（浏览器也要按同一个名字算落点），
 * 本模块只把它再导出给服务端那批调用点（`engine.js` 的再导出面不变）。
 */
export { sanitizeFolderName };


/** 在工作区里找一个没被占用的书夹名（重名自动加 -2、-3…）。 */
export function freeBookDir(workspace, baseName) {
  let candidate = baseName
  let n = 2
  while (existsSync(join(workspace, candidate))) {
    candidate = `${baseName}-${n}`
    n += 1
  }
  return join(workspace, candidate)
}


// ── 书夹根解析（ADR-0056 决策 6／7 · 那一轮）────────────────────
//
// **每一次需要这本书的动作都重新解析，不缓存根类型、不缓存 canonical 根**（决策 7「检查时机」）。
// 顺序固定为：registry 三态 → 根 `lstat` 的类型 → 链接先 `realpath` → 目标契约 → canonical 唯一性
// （决策 7「解析顺序」）。前一步的状态不许被后一步的兜底吞掉：
//
// · 没有条目 ⇒ `missing`（「书夹不在」同族：`no-entry`）。⛔ 不再回落 `projectsRoot()/<id>`。
// · 目录不在 ⇒ `missing`（`not-found`）。
// · 根是普通文件／其他非目录 ⇒ `unavailable`（`not-directory`）。
// · 根是符号链接／junction ⇒ `realpath`；失败（断链／循环）、目标不是目录 ⇒ `unavailable`。
// · 目标是新契约签名（`NEW_CONTRACT_SIGNATURE`）⇒ **根链接拒绝**（`new-contract-root-link`）；只有老签名
//   （`LEGACY_CONTRACT_SIGNATURE`）⇒ 老契约，按老链接兼容（读写都落 canonical 目标）。
// · 无签名 ⇒ `unavailable`（`no-signature`）。
// · 两个 id 解析到同一 canonical 根 ⇒ 涉及条目**全部** `unavailable`（`duplicate-canonical`）。
//
// ⚠️ **`missing` 与 `unavailable` 是两档，不许合并**：前者是「书不在了」（人搬走了／删了），
//   后者是「书夹不可用」（人配坏了）。两档都**不是**「这个会话没有书」。
// ⚠️ **检查与使用之间的竞态**（决策 7 末行）：本层只保证「解析那一刻」的事实，不加锁、不声称
//   race-proof。

/** 根解析的三档（`missing` 与 `unavailable` 分开：书不在了 ≠ 书夹不可用）。 */
export const BOOK_ROOT_STATES = Object.freeze({
  ok: 'ok',
  missing: 'missing',
  unavailable: 'unavailable',
})

/** 每一档**为什么**（观测值闭集；界面/判据按它点名，⛔ 不按错误文案猜）。 */
export const BOOK_ROOT_REASONS = Object.freeze({
  noEntry: 'no-entry',
  notFound: 'not-found',
  notDirectory: 'not-directory',
  brokenLink: 'broken-link',
  linkLoop: 'link-loop',
  unreadable: 'unreadable',
  newContractRootLink: 'new-contract-root-link',
  noSignature: 'no-signature',
  duplicateCanonical: 'duplicate-canonical',
})

/**
 * 一个 registry `dir` 的**结构解析**：`lstat` 判类型 → 链接先 `realpath`。
 *
 * @param {string} dir registry 里那条 `dir`
 * @returns {{root: string|null, linked: boolean, reason: string|null}}
 *   `root === null` 时 `reason` 点名是哪一档；成功时 `root` 是 canonical 根。
 */
function canonicalRootOf(dir) {
  let entry
  try {
    entry = lstatSync(dir)
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return { root: null, linked: false, reason: BOOK_ROOT_REASONS.notFound }
    return { root: null, linked: false, reason: BOOK_ROOT_REASONS.unreadable }
  }
  const linked = entry.isSymbolicLink()
  if (linked) {
    let root
    try {
      root = realpathSync(dir)
    } catch (error) {
      const reason = error?.code === 'ELOOP'
        ? BOOK_ROOT_REASONS.linkLoop
        : error?.code === 'ENOENT' ? BOOK_ROOT_REASONS.brokenLink : BOOK_ROOT_REASONS.unreadable
      return { root: null, linked: true, reason }
    }
    let target
    try {
      target = statSync(root)
    } catch {
      return { root: null, linked: true, reason: BOOK_ROOT_REASONS.brokenLink }
    }
    if (!target.isDirectory()) return { root: null, linked: true, reason: BOOK_ROOT_REASONS.notDirectory }
    return { root, linked: true, reason: null }
  }
  if (!entry.isDirectory()) return { root: null, linked: false, reason: BOOK_ROOT_REASONS.notDirectory }
  let root
  try {
    root = realpathSync(dir)
  } catch (error) {
    return { root: null, linked: false, reason: error?.code === 'ELOOP' ? BOOK_ROOT_REASONS.linkLoop : BOOK_ROOT_REASONS.unreadable }
  }
  return { root, linked: false, reason: null }
}

/** 另几个 registry id 是否解析到同一个 canonical 根（`duplicate-canonical` 的唯一判法）。 */
function duplicateCanonicalIds(projectId, root, registry = readRegistry()) {
  const others = []
  for (const [otherId, entry] of Object.entries(registry)) {
    if (otherId === projectId || !PROJECT_ID_RE.test(otherId)) continue
    if (typeof entry?.dir !== 'string' || entry.dir === '') continue
    let otherRoot
    try {
      otherRoot = realpathSync(entry.dir)
    } catch {
      continue
    }
    if (otherRoot === root) others.push(otherId)
  }
  return others
}

/** `missing` / `unavailable` 的统一错误：`code` 与 `reason` 分开（前者给分支，后者给人看原因）。 */
function bookRootError(projectId, status) {
  const label = status.state === BOOK_ROOT_STATES.missing ? '书夹不在' : '书夹不可用'
  const error = new Error(`${label}：${projectId}（${status.reason}）`)
  error.code = status.state === BOOK_ROOT_STATES.missing ? 'BOOK_ENTRY_MISSING' : 'BOOK_ROOT_UNAVAILABLE'
  error.reason = status.reason
  error.projectId = projectId
  if (Array.isArray(status.duplicates) && status.duplicates.length > 0) error.duplicates = status.duplicates
  return error
}

/**
 * **结构解析**（不判签名）：这本书的根现在是什么状态。
 *
 * ⚠️ **没有签名不算这一层的失败**：`book-create` 在写完身份文件之前就要拿书夹路径，
 *   所以「无签名」只有在 {@link resolveBookRoot}（需要一本**已经存在**的书）那一层才判。
 *   把签名检查塞进这里，建档当天的第一次 `metaPath()` 就会当场炸。
 *
 * @param {string} projectId
 * @returns {{state: string, reason: string|null, root: string|null, dir: string|null, linked: boolean}}
 */
export function bookRootStatus(projectId) {
  if (!PROJECT_ID_RE.test(projectId)) throw new Error(`invalid project id: ${JSON.stringify(projectId)}`)
  const registry = readRegistry()
  const dir = registeredDir(projectId, registry)
  if (dir === null) {
    return { state: BOOK_ROOT_STATES.missing, reason: BOOK_ROOT_REASONS.noEntry, root: null, dir: null, linked: false }
  }
  const resolved = canonicalRootOf(dir)
  if (resolved.root === null) {
    const state = resolved.reason === BOOK_ROOT_REASONS.notFound ? BOOK_ROOT_STATES.missing : BOOK_ROOT_STATES.unavailable
    return { state, reason: resolved.reason, root: null, dir, linked: resolved.linked }
  }
  return { state: BOOK_ROOT_STATES.ok, reason: null, root: resolved.root, dir, linked: resolved.linked }
}

/**
 * **要一本已经存在的书**的完整解析：结构 ＋ 根身份签名 ＋ canonical 唯一性（决策 7 的解析顺序）。
 *
 * `unavailable` 时 `root` **仍给出已解析到的真实目录**，但那是**诊断用**的——⛔ 调用方不得拿它读写。
 *
 * @param {string} projectId
 * @returns {{state: string, reason: string|null, root: string|null, dir: string|null,
 *   linked: boolean, contract: 'new'|'legacy'|null, signature: string|null, duplicates: string[]}}
 */
export function resolveBookRoot(projectId) {
  const status = bookRootStatus(projectId)
  if (status.state !== BOOK_ROOT_STATES.ok) {
    return { ...status, contract: null, signature: null, duplicates: [] }
  }
  const value = contractOf(status.root)
  if (value === null) {
    return { ...status, state: BOOK_ROOT_STATES.unavailable, reason: BOOK_ROOT_REASONS.noSignature, contract: null, signature: null, duplicates: [] }
  }
  const signature = value === 'new' ? NEW_CONTRACT_SIGNATURE : LEGACY_CONTRACT_SIGNATURE
  if (value === 'new' && status.linked) {
    return { ...status, state: BOOK_ROOT_STATES.unavailable, reason: BOOK_ROOT_REASONS.newContractRootLink, contract: value, signature, duplicates: [] }
  }
  const duplicates = duplicateCanonicalIds(projectId, status.root)
  if (duplicates.length > 0) {
    return { ...status, state: BOOK_ROOT_STATES.unavailable, reason: BOOK_ROOT_REASONS.duplicateCanonical, contract: value, signature, duplicates }
  }
  return { ...status, contract: value, signature, duplicates: [] }
}

/**
 * 这本书的**书夹根**（绝对路径）——所有路径构造点的第一步。
 *
 * · **registry 是唯一索引**：没有条目 ⇒ 抛 `BOOK_ENTRY_MISSING`（⛔ 不再回落 `projectsRoot()/<id>`）。
 * · 坏根 ⇒ 抛 `BOOK_ROOT_UNAVAILABLE`（`reason` 与 `duplicates` 挂在错误上）。
 * · 老契约根链接 ⇒ 返回 **canonical 目标**：读写都落链接目标，书内子链接越界判定也以它为界。
 * · 每次调用都重新解析（不缓存）。
 *
 * ⚠️ 本函数**不做完整签名判定**（建档当天还没有身份文件）——「要一本已经存在的书」的那一层请用
 *   {@link resolveBookRoot}。但它**必须**拒绝「新契约 ＋ 根是符号链接」（ADR-0056 决策 7：
 *   「即书夹不可用，不跟随」）：所有绝对路径构造点都经它，少了这一道，路由闸拒掉的根链接
 *   仍会被内部读写跟着走。
 *
 * @param {string} projectId
 * @returns {string} canonical 书夹根
 */
export function projectDir(projectId) {
  const status = bookRootStatus(projectId)
  if (status.state === BOOK_ROOT_STATES.ok) {
    const duplicates = duplicateCanonicalIds(projectId, status.root)
    if (duplicates.length === 0) {
      // 链接 ＋ `书.json` ⇒ 不可用（双签名按老兼容：`contractOf` 判老，与决策 4「按老并报冲突」一致）。
      if (status.linked && contractOf(status.root) === 'new') {
        throw bookRootError(projectId, {
          ...status,
          state: BOOK_ROOT_STATES.unavailable,
          reason: BOOK_ROOT_REASONS.newContractRootLink,
        })
      }
      return status.root
    }
    throw bookRootError(projectId, {
      ...status,
      state: BOOK_ROOT_STATES.unavailable,
      reason: BOOK_ROOT_REASONS.duplicateCanonical,
      duplicates,
    })
  }
  throw bookRootError(projectId, status)
}


// ── 三个根级固定文件：账本／身份／过程记录（写侧按签名落名，ADR-0056 决策 4）──────────
//
// 账本与过程记录从这一票起按根身份签名分叉——新契约书落
// `过程/账本.jsonl`／`过程/记录.md`，老契约书永远落老契约那两件文件名（值见 `domain-rules` 的
// `LEGACY_TIMELINE_FILE_NAME`／`LEGACY_PROCESS_LOG_FILE_NAME`）；签名判不出来（`null`）时
// **沿今天的路径**（老名），因为它今天只可能是「还没建档完」的状态。
// ⚠️ 身份件（`metaPath`）与入口件（`readmePath`）也已按签名分叉；`contractOf` 判不出来
// （`null`）时落**老名**，因为那只可能是「还没建档完」的状态。
export function timelinePath(projectId) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new'
    ? join(bookRoot, PROCESS_DIR_NAME, LEDGER_FILE_NAME)
    : join(bookRoot, LEGACY_TIMELINE_FILE_NAME)
}

export function metaPath(projectId) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new'
    ? join(bookRoot, NEW_CONTRACT_SIGNATURE)
    : join(bookRoot, LEGACY_CONTRACT_SIGNATURE)
}

/** 书夹入口文件（新 `说明.md`；老契约是它的老名那一件）——ADR-0056 决策 4 第 2 对（只写不读）。 */
export function readmePath(projectId) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new'
    ? join(bookRoot, README_FILE_NAME)
    : join(bookRoot, LEGACY_README_FILE_NAME)
}

export function processLogPath(projectId) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new'
    ? join(bookRoot, PROCESS_DIR_NAME, PROCESS_LOG_FILE_NAME)
    : join(bookRoot, LEGACY_PROCESS_LOG_FILE_NAME)
}

// ── 契约签名与老书冲突报告（ADR-0056 决策 4 · 那一轮）──────────
//
// **读逐文件、写按签名**：本段做**读**的那一半 ＋ 报告；写侧的构造点（身份／入口／交付物四族／
// 账本两件）已由那几轮按 {@link contract} 分叉（`metaPath`／`chapterPath`／`outlinePath` 那一族）。
// 签名只判一次、之后所有构造点都带着它——本段是那条判据的唯一出处。
//
// ⚠️ **旧名字面量只从 `domain-rules.LEGACY_FILE_RELS` 取**：本段不手写第二份（判据
// `test-legacy-book-read.mjs` 的「旧名表」一节逐条盯）。

/** 某个书夹相对路径在盘上在不在（只读；不建任何东西）。 */
function bookPathExists(bookRoot, rel) {
  return existsSync(join(bookRoot, ...rel.split('/').filter(Boolean)))
}

/** 某个书夹相对目录的直接子项名（目录不在或读不出返回空数组；只读）。 */
function bookDirEntryNames(bookRoot, rel) {
  try {
    return readdirSync(join(bookRoot, ...rel.split('/').filter(Boolean)))
  } catch {
    return []
  }
}

/**
 * 这份书夹按**根身份签名**是哪套契约（ADR-0056 决策 4 的四分支）。
 *
 * · 根上有 {@link LEGACY_CONTRACT_SIGNATURE} ⇒ `'legacy'`（两个都在也按老，冲突由报告点名）；
 * · 否则根上有 {@link NEW_CONTRACT_SIGNATURE} ⇒ `'new'`；
 * · 都没有 ⇒ `null`，读侧沿今天的失败路径（只有 `book-create` 新建才落新名，那一轮）。
 *
 * ⚠️ **只读**：不建目录、不碰清单；「不因清单缺席而返回 null」是 {@link bookContractReport} 那一边。
 *
 * @param {string} projectId
 * @returns {'new'|'legacy'|null}
 */
export function contract(projectId) {
  return contractOf(projectDir(projectId))
}

/** {@link contract} 的实际判定（吃**已解析**的书夹根：报告一次解析、多次判定，不再反复读 registry）。 */
function contractOf(bookRoot) {
  if (bookPathExists(bookRoot, LEGACY_CONTRACT_SIGNATURE)) return 'legacy'
  if (bookPathExists(bookRoot, NEW_CONTRACT_SIGNATURE)) return 'new'
  return null
}

/**
 * 老契约书里出现的新契约产物（ADR-0056 决策 4 冲突第二类）——逐件点名。
 *
 * ⚠️ `书稿/` 是**封闭集**，所以对它做一次枚举、逐件报；那一层在老实约里连空目录都不该有。
 * ⚠️ 只认表里登记过的新名，不按「盘上像不像」猜——猜出来的冲突会随每次改名漂。
 */
function legacyBookNewArtifactConflicts(bookRoot) {
  const type = BOOK_CONTRACT_CONFLICTS.legacyBookNewArtifact
  const conflicts = []
  for (const pair of LEGACY_FILE_RELS) {
    if (pair.legacy === LEGACY_CONTRACT_SIGNATURE) continue
    if (pair.level === 'dir') {
      if (bookPathExists(bookRoot, pair.current)) conflicts.push({ type, path: pair.current })
      continue
    }
    if (pair.current.startsWith('书稿/')) continue // 下面一次枚举，避免同一件报两次
    if (bookPathExists(bookRoot, pair.current)) conflicts.push({ type, path: pair.current })
  }
  if (bookPathExists(bookRoot, '书稿/')) {
    const names = bookDirEntryNames(bookRoot, '书稿/')
    if (names.length === 0) conflicts.push({ type, path: '书稿/' })
    for (const name of names) conflicts.push({ type, path: `书稿/${name}` })
  }
  return conflicts
}

/**
 * 新契约书里出现的老契约产物（ADR-0056 决策 4 冲突第三类）——逐件点名。
 *
 * ⚠️ 章正文那一族是**形状族**（表里 `numbered: true` 那一行），所以枚举 `工作区/` 的直接子项逐件报；
 * 其余老名逐个精确探。⛔ 不把 `工作区/` 整个判红：那是新契约书的正常工作区。
 */
function newBookLegacyArtifactConflicts(bookRoot) {
  const type = BOOK_CONTRACT_CONFLICTS.newBookLegacyArtifact
  const conflicts = []
  for (const pair of LEGACY_FILE_RELS) {
    if (pair.legacy === LEGACY_CONTRACT_SIGNATURE) continue
    if (pair.level === 'dir') {
      if (bookPathExists(bookRoot, pair.legacy)) conflicts.push({ type, path: pair.legacy })
      continue
    }
    if (pair.numbered) {
      for (const name of bookDirEntryNames(bookRoot, `${WORK_DIR_NAME}/`)) {
        if (/^chapter-\d+\.md$/.test(name)) conflicts.push({ type, path: `${WORK_DIR_NAME}/${name}` })
      }
      continue
    }
    if (bookPathExists(bookRoot, pair.legacy)) conflicts.push({ type, path: pair.legacy })
  }
  return conflicts
}

/**
 * 同一段新旧两份目录都在（ADR-0056 决策 4 冲突第四类）——逐段点名两侧形状。
 *
 * 取值域＝`LEGACY_DIR_RELS` 那四条老段名 ＋ `LEGACY_FILE_RELS` 里 `level: 'dir'` 的两条新配对。
 */
function dirCoexistenceConflicts(bookRoot) {
  const pairs = [
    ...LEGACY_DIR_RELS.map((pair) => ({ legacy: pair.legacy, current: pair.current })),
    ...LEGACY_FILE_RELS.filter((pair) => pair.level === 'dir'),
  ]
  const conflicts = []
  for (const pair of pairs) {
    if (bookPathExists(bookRoot, pair.legacy) && bookPathExists(bookRoot, pair.current)) {
      conflicts.push({ type: BOOK_CONTRACT_CONFLICTS.dirCoexistence, path: pair.current, legacyPath: pair.legacy })
    }
  }
  return conflicts
}

/**
 * 契约报告：`{ contract, signature, conflicts[] }`（ADR-0056 决策 4）。
 *
 * 冲突是**四类闭集**（`domain-rules.BOOK_CONTRACT_CONFLICT_TYPES`），每条点名到具体一件：
 * · `double-signature` → `{ path: 老签名, otherPath: 新签名 }`；
 * · `legacy-book-new-artifact`／`new-book-legacy-artifact` → `{ path: 书夹相对路径 }`；
 * · `dir-coexistence` → `{ path: 新名目录, legacyPath: 老名目录 }`。
 *
 * ⚠️ **不因清单缺席返回 `null`**：报告答的是「这份书夹是哪套契约、有没有冲突」，与
 * `工作区/产物清单.json` 在不在无关（老书恰恰没有那份清单）。
 * ⚠️ **只读**：不建目录、不写任何文件——冲突不阻断（仍可打开、仍按签名写）。
 *
 * @param {string} projectId
 * @returns {{contract: 'new'|'legacy'|null, signature: string|null, conflicts: object[]}}
 */
export function bookContractReport(projectId) {
  // 书夹根只解析一次：`projectDir` 会读 registry，逐条探针各解析一次就是几十次同步读。
  const bookRoot = projectDir(projectId)
  const value = contractOf(bookRoot)
  if (value === null) return { contract: null, signature: null, conflicts: [] }
  const conflicts = []
  if (bookPathExists(bookRoot, LEGACY_CONTRACT_SIGNATURE) && bookPathExists(bookRoot, NEW_CONTRACT_SIGNATURE)) {
    conflicts.push({ type: BOOK_CONTRACT_CONFLICTS.doubleSignature, path: LEGACY_CONTRACT_SIGNATURE, otherPath: NEW_CONTRACT_SIGNATURE })
  }
  conflicts.push(...(value === 'new'
    ? newBookLegacyArtifactConflicts(bookRoot)
    : legacyBookNewArtifactConflicts(bookRoot)))
  conflicts.push(...dirCoexistenceConflicts(bookRoot))
  return {
    contract: value,
    signature: value === 'new' ? NEW_CONTRACT_SIGNATURE : LEGACY_CONTRACT_SIGNATURE,
    conflicts,
  }
}

// ── 交付物四族与身份／入口的**绝对落点**（ADR-0056 决策 3／4 · 那一轮）──
//
// **写侧按签名**：新契约书落 `书稿/`；老契约书永远落 `工作区/`（老书**永不**出现 `书稿/`，
// 也永不自动升级——ADR-0056 决策 4）。这一段的解析函数全部**零副作用**；唯一可建目录的是
// {@link ensureDeliverableDir}。当时的实测事故是「读一次就把空目录建出来、
// 把老目录遮住」，所以读口与写口在这里结构上分开。

/** 交付物目录（`书稿/`）的**读口**：新契约返回它，老契约返回工作区；**零副作用**。 */
export function deliverableDir(projectId) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new' ? join(bookRoot, DELIVERABLE_DIR_NAME) : workDir(projectId)
}

/** 交付物目录的**写口**（可建目录）。 */
export function ensureDeliverableDir(projectId) {
  const dir = deliverableDir(projectId)
  mkdirSync(dir, { recursive: true })
  return dir
}

/** 书夹相对路径 → 绝对路径（本段内部用；`resolve` 吃得下 `/` 分隔的相对形状）。 */
function relToPath(bookRoot, rel) {
  return resolve(bookRoot, ...rel.split('/').filter(Boolean))
}

/** 一个静态交付物：新契约取 `rel`，老契约取工作区根下的 `legacyName`。 */
function deliverablePathOf(projectId, rel, legacyName) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new'
    ? relToPath(bookRoot, rel)
    : resolve(workDir(projectId), legacyName)
}

/** 书.json 里的书名（动态成品名的唯一来源；读不到就空串，由 `sanitizeFolderName` 兜成 `book`）。 */
function bookNameOf(projectId) {
  try {
    const raw = JSON.parse(readFileSync(join(projectDir(projectId), NEW_CONTRACT_SIGNATURE), 'utf8'))
    return typeof raw?.name === 'string' ? raw.name : ''
  } catch {
    return ''
  }
}

/** 章正文的绝对落点（新 `书稿/第NN章.md`；老契约按签名落老段名那一份）。 */
export function chapterPath(projectId, n) {
  return deliverablePathOf(projectId, chapterRel(n), chapterName(n, 'legacy'))
}

/** 前言的绝对落点（新 `书稿/前言.md`；老契约按签名落老段名那一份）。 */
export function prefacePath(projectId) {
  return deliverablePathOf(projectId, prefaceRel(), prefaceRel('legacy').split('/').pop())
}

/** 知识结构的绝对落点（新 `书稿/知识结构.md`；老契约按签名落老段名那一份）。 */
export function knowledgePath(projectId) {
  return deliverablePathOf(projectId, knowledgeRel(), knowledgeRel('legacy').split('/').pop())
}

/**
 * 成品的绝对落点（新 `书稿/<书名>.md`；老契约按签名落老段名那一份）。
 *
 * ⚠️ 新契约的书名取自 `书.json` 的 `name` 并过 `sanitizeFolderName`——⛔ 不加「冻结文件名」字段。
 * ⚠️ 它答的是「**该写/该读**哪个名字」，不答「历史旧名还有没有」；后者是
 * {@link existingProductFile} 那件事（改名恢复顺序）。
 */
export function bookPath(projectId, bookName = null) {
  const bookRoot = projectDir(projectId)
  if (contractOf(bookRoot) === 'new') {
    // ⚠️ `bookName` 是**改名那一刻**的唯一可靠来源：`updateMeta` 只改内存缓存，盘上的 `书.json`
    // 要到 HTTP 回包边界（`flushMeta`）才更新，这时候读盘会读回**旧书名**。
    return relToPath(bookRoot, deliverableBookRel(bookName ?? bookNameOf(projectId)))
  }
  return resolve(workDir(projectId), LEGACY_PRODUCT_REL.split('/').pop())
}

/** 章节安排的绝对落点（新 `工作区/outline.json`；老契约按签名落老扩展名那一份）。 */
export function outlinePath(projectId) {
  const contractValue = contractOf(projectDir(projectId))
  const rel = outlineRel(contractValue === 'new' ? 'new' : 'legacy')
  return resolve(workDir(projectId), rel.split('/').pop())
}

/**
 * 章节安排**两代落点**（书夹相对路径）：新契约 `工作区/outline.json`、老契约由
 * `outlineRel('legacy')` 给名字的那一份。
 *
 * ⚠️ 这两条是**同一件产物的两代落点**，不是两份东西：新契约书在站 9 写回时，产品自己还会把它
 * 重写成老名那一份（双写归 ADR-0056 那一族）⇒ 新书的盘上**两份可能都在**。读侧认哪一份由
 * {@link outlineRelOnDisk} 按盘面定，⛔ 不按扩展名猜「哪一份才是对的」。
 *
 * @returns {string[]} 顺序固定：新名在前、老名在后
 */
export function outlineRelCandidates() {
  return [outlineRel('new'), outlineRel('legacy')]
}

/**
 * 章节安排在盘上**真实存在**的那一份（书夹相对路径）：新名在盘 ⇒ 新名；否则退回老名（老书照旧）。
 *
 * 这是「认契约、不认扩展名」那一半的**唯一判点**（范例章审计矩阵按它对账，见
 * `actions/chapters.js` 的 `goldAuditFiles`）：同一件产物有两个路径时，判据跟盘走，而不是跟
 * 本书签名走——签名是用户看不见的，盘上那一份才是审计员真读到的那一份。
 *
 * ⚠️ **只读**：不建目录、不碰清单；两份都不在时返回老名（让下游那道「必读文件还没写出来」
 * 的红照样红，⛔ 不在这一层兜一个「看起来对」的空路径）。
 *
 * @param {string} projectId
 * @returns {string} 形如 `工作区/outline.json`，或老契约那一份的名字
 */
export function outlineRelOnDisk(projectId) {
  const bookRoot = projectDir(projectId)
  return bookPathExists(bookRoot, outlineRel('new')) ? outlineRel('new') : outlineRel('legacy')
}

/**
 * 交付物**写口**（可建父目录）：`chapter` 要带章号，其余四个是固定落点。
 *
 * ⚠️ 写侧唯一入口是这一个：它把「按签名挑落点」与「建目录」收在一处，调用点不再各拼
 * `writeFileSync(workFile(...))`——那正是「新契约书把章写进工作区」的形状。
 *
 * @param {string} projectId
 * @param {'chapter'|'preface'|'knowledge'|'book'|'outline'} kind
 * @param {string} content
 * @param {number|null} chapter `kind === 'chapter'` 时的章号
 * @returns {string} 写进去的绝对路径
 */
export function writeDeliverableFile(projectId, kind, content, chapter = null) {
  const target = kind === 'chapter'
    ? chapterPath(projectId, chapter)
    : kind === 'preface'
      ? prefacePath(projectId)
      : kind === 'knowledge'
        ? knowledgePath(projectId)
        : kind === 'book'
          ? bookPath(projectId)
          : kind === 'outline'
            ? outlinePath(projectId)
            : null
  if (target === null) throw new Error(`未知的交付物种类：${String(kind)}`)
  mkdirSync(dirname(target), { recursive: true })
  writeFileSync(target, content, 'utf8')
  return target
}

/** 成品的**书夹相对路径**（账本 `data.path` 与界面取词用；新契约是动态名）。 */
export function productRel(projectId, bookName = null) {
  const bookRoot = projectDir(projectId)
  return contractOf(bookRoot) === 'new'
    ? deliverableBookRel(bookName ?? bookNameOf(projectId))
    : LEGACY_PRODUCT_REL
}

/** 账本里的**结构化改名记录**（新到旧按账本顺序；坏行跳过——账本不是解析层要修的东西）。 */
function bookRenameRecords(projectId) {
  let text
  try {
    text = readFileSync(timelinePath(projectId), 'utf8')
  } catch {
    return []
  }
  const records = []
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue
    try {
      const rename = JSON.parse(line)?.data?.rename
      if (typeof rename?.from === 'string' && typeof rename?.to === 'string') records.push(rename)
    } catch { /* 跳过坏行 */ }
  }
  return records
}

/**
 * 旧动态成品名的**恢复顺序**（ADR-0056 决策 3）：
 * 当前名 → 沿结构化改名记录由新到旧第一个存在 → 当前件与旧件并存取**最近**一份并报历史冲突 →
 * 无记录只留老成品那一份固定兜底 → 猜不到报缺件（`path: null`）。
 *
 * ⛔ **不扫 `书稿/` 按内容猜、不从 `过程/登记.json` 反推身份、不把历史路径写回 `meta`**：
 * 账本是唯一的改名历史，猜出来的「正主」会在下一次改名时把两份都搬走。
 *
 * @param {string} projectId
 * @returns {{path: string|null, rel: string|null, conflict: null|{type: 'history', candidates: string[]}}}
 */
export function existingProductFile(projectId) {
  const bookRoot = projectDir(projectId)
  const currentRel = productRel(projectId)
  const records = bookRenameRecords(projectId)
  const chain = [currentRel]
  const seen = new Set(chain)
  let cursor = currentRel
  for (;;) {
    let next = null
    for (let i = records.length - 1; i >= 0; i -= 1) {
      const record = records[i]
      if (record.to === cursor && record.from !== cursor) { next = record.from; break }
    }
    if (next === null || seen.has(next)) break
    seen.add(next)
    chain.push(next)
    cursor = next
  }
  const candidates = chain
    .map((rel) => ({ rel, path: relToPath(bookRoot, rel) }))
    .filter((candidate) => existsSync(candidate.path))
  const current = candidates.find((candidate) => candidate.rel === currentRel)
  if (current !== undefined && candidates.length > 1) {
    // 并存：选**最近**一份（mtime），并把并存的几份逐条点名——静默取其一就是「少了半本书」的另一种写法。
    const sorted = [...candidates].sort((a, b) => statSync(b.path).mtimeMs - statSync(a.path).mtimeMs)
    return {
      path: sorted[0].path,
      rel: sorted[0].rel,
      conflict: { type: 'history', candidates: candidates.map((candidate) => candidate.path).sort() },
    }
  }
  if (candidates.length > 0) return { path: candidates[0].path, rel: candidates[0].rel, conflict: null }
  if (records.length === 0) {
    // 没有结构化记录 ⇒ 只认老书那一份固定兜底；⛔ 不按内容猜。
    const fallback = relToPath(bookRoot, LEGACY_PRODUCT_REL)
    if (existsSync(fallback)) return { path: fallback, rel: LEGACY_PRODUCT_REL, conflict: null }
  }
  return { path: null, rel: null, conflict: null }
}

// ── 书夹形状（那一轮落 · 那一轮改名 · ADR-0031 决策 1–3）────────
//
// **为什么这一段单开而不是散进调用点**：书夹形状是**契约**，不是「某处顺手拼的字符串」。
// 段名住在 `domain-rules.js` 的**八个段名常量**里（`工作区`／`方案`／`过程`／`存档`／`材料`／
// `转换稿`／`细目`／`报告`，**另有 2 个文件名常量** `产物清单.json`／`登记.json`；前后端两侧都要知道），
// 本段只把它们**解析成绝对路径**。每一个路径都只有一个构造点，落到代码一律经这里。
//
// ✅ **改名已落**：书夹的四个段名已统一成 `工作区/`、`工作区/方案/`、
// `过程/存档/`、`材料/转换稿/`。
//
// ⚠️ **老书读侧兜底**（context-budget 那一轮当时的有意取舍**已被维护者推翻**，见下面那几段注释；
// 该票落地记录第 3 节写的就是被推翻的那一版改写）：
// **写侧永远用新名；读侧新名优先、老名兜底。** 判法**只此一份**（{@link existingBookDir}）：
// **新名目录存在 ⇒ 用它；不存在而老名目录存在 ⇒ 用老名那个（只读）；都没有 ⇒ 建新名。**
//
// **本文件里参与老名兜底判法的解析函数一共 4 个**（`test-book-dir-rename.mjs` 逐个点名它们
// 都在这个文件里）：
// · **走老名兜底判法的 4 个**——`workDir`（`工作区/`）、`proposalDir`（`工作区/方案/`）、
//   `archiveDir`（`过程/存档/`）、`convertedDir`（`材料/转换稿/`）；
// · **结构上不参与的 5 个**——`processDir`／`materialDir`／`detailDir`／`reportDir`／
//   `chapterShardDir`（`过程/`、`材料/` 是那几轮 **新建**的那几层，没有老名对应段；
//   `工作区/分片/` 是新建的，同样没有老名。把它们算进「都按同一条判法」
//   只会让那句话变成空话）。
// 另有**第 9 个形状** {@link bookRelOnDisk}（书夹相对形状 → 盘上落点）：它跑在四条配对上，
// **同一个判法**。
// 逐字清单见 ADR-0031 的「改名补记」与那一轮落地记录；老名字面量只此一份，在 `domain-rules.js`
// 的 `LEGACY_*_NAME` 那一块（**本文件不手写第二份**，`test-book-dir-rename.mjs` 逐条点名）。
//
// ⚠️ **兜底只读，不搬**（spec 范围外明写「不做一次性搬迁」）：解析到老名时**一个字节都不许动**
// 老目录，也不许顺手把新名那几层建出来——维护者的实测证据就是这一条：
// `workDir('book-…')` 在一本只有老工作区那一段的老书上**当场把空的新目录建了出来**，
// 于是老书在工作台里变成「一本书都没有产物」，而旧目录被空的新目录**遮住**。
// 「先查老名、查不到才建新名」这个次序就是治它的那一刀。
//
// ⚠️ 账本两件（`timelinePath`／`processLogPath`）与身份件（`metaPath`）**不在本段**：
// 它们在本文件靠上的「三个根级固定文件」那一节，账本与过程记录按签名分叉在那一轮、
// 身份件与其入口件在那一轮；三件都已是按签名的构造点。

/**
 * 老名兜底的**唯一判法**（那一轮收敛 · 那一轮扩成逐文件那一层）：
 * 新名那份在就用它，老名那份在就用老名那个（**只读**），都没有就返回 `null` 由调用方去建新名。
 *
 * ⚠️ **它不建任何目录、不碰任何文件**——这是上面那条实测病的治处。建目录这件事单独由调用方在
 * 「两个都不在」的分支里做，所以「查老名」这个次序**结构上**不可能先造出一个空的新目录。
 *
 * ⚠️ **新名优先**：两套都在时返回新名那个（老名那份不认领），并由
 * {@link legacyDirConflicts}／{@link bookContractReport} 把这件事**显式报出来**——静默取其一
 * 就是「老书里少了半本书」的另一种写法，而没人会知道少的是哪一半。
 *
 * ⚠️ **它只答「该用哪一份」，不答「怎么建」**：所以**调用方自己拿到的判法必须逐字一样**
 * （不许有人把它改写成 `existsSync(legacy) && !existsSync(current)` 那种反向形式再抄一遍——
 * 那是同一个意思的**第二份**，`test-legacy-book-read.mjs` 的「单一判法」那几格专门盯这件事）。
 *
 * @param {string} current 新名那一份的绝对路径
 * @param {string|null} legacy 老名那一份的绝对路径（无老名对应时传 `null`）
 * @returns {string|null} 该用哪一份；两个都不在时 `null`
 */
export function existingBookPath(current, legacy) {
  if (existsSync(current)) return current
  if (legacy !== null && existsSync(legacy)) return legacy
  return null
}

/**
 * 目录特例：与 {@link existingBookPath} **同一个判法**，只是名字把「这里只问目录」写在签名上。
 *
 * ⚠️ 四条段名兜底（`workDir`／`proposalDir`／`archiveDir`／`convertedDir`）与 `bookRelOnDisk`
 * 都经它；⛔ 不许在这里再写一遍 `existsSync(current) || existsSync(legacy)` 的分支。
 *
 * @param {string} current 新名那一份的绝对路径
 * @param {string|null} legacy 老名那一份的绝对路径
 * @returns {string|null} 该用哪一份；两个都不在时 `null`
 */
function existingBookDir(current, legacy) {
  return existingBookPath(current, legacy)
}

/**
 * 工作区目录——**书夹相对形状的唯一持有者**。
 *
 * 收编前它是 engine.js 里一个私有的 `workDir`，而书夹形状的知识散在十几处手写的旧名路径字面量。
 * 现在它住在 `paths.js`（本簇就是「位置」）并由 engine 再导出：**老调用点一行未改**，
 * 而新形状（清单／登记／细目／报告／方案）与它同源，改目录名时只有一处要动。
 *
 * ⚠️ **老书兜底**：只有老名那一份在时返回它（**不建新名那一份**）；两套都在时返回新名并被点名。
 *
 * @param {string} projectId
 * @returns {string} 绝对路径
 */
export function workDir(projectId) {
  const bookRoot = projectDir(projectId)
  const current = join(bookRoot, WORK_DIR_NAME)
  const hit = existingBookDir(current, join(bookRoot, LEGACY_WORK_DIR_NAME))
  if (hit !== null) return hit
  mkdirSync(current, { recursive: true })
  return current
}

/**
 * 工作区里的一个文件（`工作区/<name>`）——**绝对落点的唯一守卫点**（那一轮从
 * `engine.js` 搬来；`workFile` 的 55 个调用点一行未改，engine 仍再导出它）。
 *
 * ⚠️ `name` 是**基名**，不是书夹相对路径：`workFile(p, chapterName(1))` 落到工作区根下那一份
 * （给成 `chapterRel` 那种书夹相对形状会拼成 `工作区/工作区/…`）。
 * ⚠️ 越界守卫只此一处（`docs/测试信任边界.md`；`src/path-guard.js` 的落点表第 4 行）。
 *
 * @param {string} projectId
 * @param {string} name 工作区下的基名
 * @returns {string} 绝对路径
 */
export function workFile(projectId, name) {
  const dir = workDir(projectId)
  const target = resolve(dir, name)
  if (!isWithin(dir, target)) {
    throw new Error(`非法文件路径: ${name}`)
  }
  return target
}

/**
 * 某章的两份产物路径（正文＋同号检查件）——**章级那条路唯一的路径解析**（从 `engine.js` 搬来，
 * engine 仍再导出；6 个调用点一行未改）。
 *
 * ⚠️ `file`／`audit` 是**基名**（喂给 `workFile`），不是书夹相对路径：给成 `chapterRel` 会读成
 * `工作区/工作区/<基名>`（当时的实撞）。
 * ⚠️ 审计族的基名出口在 `domain-rules.auditName`，本函数不手拼第二份。
 *
 * @param {string} projectId
 * @param {number} n 1 起的章号
 * @returns {{file: string, audit: string, chapterPath: string, auditPath: string}}
 */
export function chapterArtifacts(projectId, n) {
  // 正文按**签名**落（新契约 `书稿/第NN章.md`），审计件仍在工作区根。
  const contractValue = contractOf(projectDir(projectId)) === 'new' ? 'new' : 'legacy'
  const file = chapterName(n, contractValue)
  const audit = auditName(n)
  return { file, audit, chapterPath: chapterPath(projectId, n), auditPath: workFile(projectId, audit) }
}

/**
 * 方案目录（`工作区/方案/`）：每一次拍板的方案（含修订版）。那一轮从书夹根下平级的一层搬进工作区。
 *
 * ⚠️ 老名那一份在**书夹根下**（不是老工作区底下），所以兜底判的是**另一个绝对路径**——
 * `join(projectDir(id), <老名>)`，不是 `join(workDir(id), …)`。
 *
 * ⚠️ **「新名那一份」的落点必须经 {@link workDir} 算**：老书上它返回**老名那一份**
 * （且不建任何目录），直接 `join(projectDir(id), WORK_DIR_NAME, PROPOSAL_DIR_NAME)` 会算错落点。
 */
export function proposalDir(projectId) {
  const currentBase = workDir(projectId)
  const legacy = join(projectDir(projectId), LEGACY_PROPOSAL_DIR_NAME)
  const hit = existingBookDir(join(currentBase, PROPOSAL_DIR_NAME), legacy)
  if (hit !== null) return hit
  return ensureDirUnder(currentBase, PROPOSAL_DIR_NAME)
}

/** 过程目录（`过程/`）：那一轮新建（登记），那一轮把关键节点存档搬进来。**没有老名对应段**。 */
export function processDir(projectId) {
  const dir = join(projectDir(projectId), PROCESS_DIR_NAME)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * 存档目录（`过程/存档/`）：回退快照与定点修改存档。那一轮从书夹根下平级的一层搬进 `过程/`。
 *
 * ⚠️ 老书兜底时**先查老名再谈建 `过程/`**：顺序反了就会在一本老书上凭空长出空的
 * `过程/` 与 `过程/存档/`，而定点修改的存档随后会被写进那个空目录——真书上的存档**读不回来**。
 * 所以 {@link processDir}（它**会**建目录）**只出现在「两个都不在」那一支**，
 * `existingBookDir` 那一行绝不许提前把它调起来。
 */
export function archiveDir(projectId) {
  const bookRoot = projectDir(projectId)
  const legacy = join(bookRoot, LEGACY_ARCHIVE_DIR_NAME)
  const hit = existingBookDir(join(bookRoot, PROCESS_DIR_NAME, ARCHIVE_DIR_NAME), legacy)
  if (hit !== null) return hit
  return ensureDirUnder(processDir(projectId), ARCHIVE_DIR_NAME)
}

/**
 * 深改存档的固定子层名（`过程/存档/deep/`，放 `{id}.json` 那份深改存档）。
 *
 * 住这里而不是 `domain-rules`：它不是浏览器要认的产物形状，只是存档目录下的**一层私用子目录**；
 * 收编它是因为原先写档（深改）与读档（撤销）各手写了一遍 `'deep'`。
 */
const DEEP_ARCHIVE_DIR_NAME = 'deep'

/** 深改存档目录的**写口**（`过程/存档/deep/`；可建目录）。 */
export function deepArchiveDir(projectId) {
  return ensureDirUnder(archiveDir(projectId), DEEP_ARCHIVE_DIR_NAME)
}

/**
 * 深改存档文件的**读口**（`过程/存档/deep/<id>.json`；**零副作用**：不建目录）。
 *
 * 与 {@link deepArchiveDir} 用同一个子层名；存档目录那一层沿用 {@link archiveDir} 的
 * 新名优先／老名兜底判法（老书的存档在书夹根下的老段名那一份，值见 `domain-rules` 的
 * `LEGACY_ARCHIVE_DIR_NAME`，当时的老名）。
 */
export function deepArchiveFile(projectId, id) {
  const bookRoot = projectDir(projectId)
  const base = existingBookPath(
    join(bookRoot, PROCESS_DIR_NAME, ARCHIVE_DIR_NAME),
    join(bookRoot, LEGACY_ARCHIVE_DIR_NAME),
  ) ?? join(bookRoot, PROCESS_DIR_NAME, ARCHIVE_DIR_NAME)
  return join(base, DEEP_ARCHIVE_DIR_NAME, `${String(id)}.json`)
}

/** 材料目录（`材料/`）：那一轮**新建**（转换稿搬进来才有它）。 */
export function materialDir(projectId) {
  const dir = join(projectDir(projectId), MATERIAL_DIR_NAME)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * 原件目录（`材料/原件/`）：用户上传的原件，机器一个字不改（ADR-0056 决策 1／4 第 8 对）。
 *
 * ⚠️ **按签名落名**：新契约书落 `材料/原件/`，老契约书永远落书夹根下的老段名
 * （值见 `domain-rules` 的 `LEGACY_SOURCES_DIR_NAME`）——老书**永不**出现 `材料/原件/`（ADR-0056 决策 4）。
 * ⚠️ 它是**可建目录的写口**（上传、删件、转换与「转换稿缺失」判定都要落点），与模式卡那一族
 * 的「读口零副作用」分开；今天它建目录的时机与改名之前逐字相同。
 */
export function sourcesDir(projectId) {
  const bookRoot = projectDir(projectId)
  const dir = contractOf(bookRoot) === 'new'
    ? join(bookRoot, MATERIAL_DIR_NAME, ORIGINAL_DIR_NAME)
    : join(bookRoot, LEGACY_SOURCES_DIR_NAME)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * 本书自产模式卡目录的**写口**（新契约 `工作区/模式卡/`；老契约 `domain-rules` 的老段名常量）。
 *
 * ⚠️ 写口可以建目录（贴一张卡进来、写索引），读口必须走 {@link customPatternsReadDir}——
 * 那一格挂在 `/textbook/events` 的 2 秒轮询与交付翻译上，读一次就建目录等于每本书每 2 秒写一次盘。
 */
export function customPatternsDir(projectId) {
  const dir = customPatternsReadDir(projectId)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * 本书自产模式卡目录的**读口**（**零副作用**：不建任何目录、不写任何文件）。
 *
 * 新契约书：`工作区/模式卡/`（`工作区/` 自身沿用 `workDir` 的新名优先／老名兜底判法，但不建）；
 * 老契约书：`domain-rules` 的 `LEGACY_PATTERNS_DIR_REL`（老名，永续老契约）。
 * ⚠️ 与 {@link customPatternsDir} **同一处段名知识**：换段名只改这两行，⛔ 别在调用点各拼一份。
 */
export function customPatternsReadDir(projectId) {
  const bookRoot = projectDir(projectId)
  if (contractOf(bookRoot) === 'new') {
    const workBase = existingBookPath(
      join(bookRoot, WORK_DIR_NAME),
      join(bookRoot, LEGACY_WORK_DIR_NAME),
    ) ?? join(bookRoot, WORK_DIR_NAME)
    return join(workBase, PATTERNS_DIR_NAME)
  }
  return join(bookRoot, ...LEGACY_PATTERNS_DIR_REL.split('/'))
}

/**
 * 转换稿目录（`材料/转换稿/`）：由原件转出的 Markdown。那一轮从书夹根下平级的一层搬进 `材料/`。
 *
 * ⚠️ 同 {@link archiveDir}：{@link materialDir} 会建目录，只许在「两个都不在」那一支里调。
 */
export function convertedDir(projectId) {
  const bookRoot = projectDir(projectId)
  const legacy = join(bookRoot, LEGACY_CONVERTED_DIR_NAME)
  const hit = existingBookDir(join(bookRoot, MATERIAL_DIR_NAME, CONVERTED_DIR_NAME), legacy)
  if (hit !== null) return hit
  return ensureDirUnder(materialDir(projectId), CONVERTED_DIR_NAME)
}

/** `工作区/产物清单.json`：本书**应当有什么**（建档时探形状生成、书内只读）。 */
export function artifactManifestPath(projectId) {
  return resolve(workDir(projectId), MANIFEST_FILE_NAME)
}

/** `过程/登记.json`：本书**实际有什么**（机器每次扫盘写回）。 */
export function artifactRegistryPath(projectId) {
  return resolve(processDir(projectId), REGISTRY_FILE_NAME)
}

/**
 * **书夹扫描**：整棵书夹的条目清单（书夹相对路径，直接子项起），供四层准入判形状。
 *
 * 条目形如 `{path, kind: 'file'|'dir'|'symlink'|'other', hidden, unreadable?}`；三件事实**如实标出**：
 * · `hidden`：名字以 `.` 起（判断在**每一层**都成立，不按工区过滤掉——「隐藏项一律红」）；
 * · `kind: 'symlink'`：**不跟随**（读到这一条就停，子树不进面）；
 * · `unreadable: true`：目录读不出（`EACCES` 等）——**单列**，⛔ 不折成空目录。
 *
 * ⚠️ 这一个是**只读**的（不建目录、不写文件），与 `workDir()` 那族建目录的写口分开
 * （ADR-0056 决策 8「写口与零副作用读口分开」）。
 * ⚠️ 隐藏目录**不进子树**（报一次就够；进去报一长串只会淹掉真正那一条要修的）。
 * ⚠️ 符号链接**不跟随**是这条扫描的硬边界：链外目标不是书夹里的产物，跟进去等于把边界交给盘上随手一条链接。
 *
 * @param {string} projectId
 * @returns {object[]} 条目（父目录先于子项，深度优先、名字不排序——判据自己排序后逐条点名）
 */
export function scanBookTree(projectId) {
	const root = projectDir(projectId);
	const entries = [];
	const walk = (dirAbs, prefix, dirents) => {
		for (const dirent of dirents) {
			const name = dirent.name;
			const rel = prefix === "" ? name : `${prefix}/${name}`;
			const hidden = name.startsWith(".");
			if (dirent.isSymbolicLink()) {
				entries.push({ path: rel, kind: "symlink", hidden });
				continue;
			}
			if (dirent.isDirectory()) {
				const entry = { path: rel, kind: "dir", hidden };
				entries.push(entry);
				if (hidden) continue;
				let children;
				try {
					children = readdirSync(join(dirAbs, name), { withFileTypes: true });
				} catch {
					entry.unreadable = true;
					continue;
				}
				walk(join(dirAbs, name), rel, children);
				continue;
			}
			if (dirent.isFile()) {
				entries.push({ path: rel, kind: "file", hidden });
				continue;
			}
			entries.push({ path: rel, kind: "other", hidden });
		}
	};
	let top;
	try {
		top = readdirSync(root, { withFileTypes: true });
	} catch {
		return [{ path: ".", kind: "dir", hidden: false, unreadable: true }];
	}
	walk(root, "", top);
	return entries;
}

/** `工作区/细目/`：小助手产的全文细目（那一轮接线落盘）。 */
export function detailDir(projectId) {
  return ensureDirUnder(workDir(projectId), DETAIL_DIR_NAME)
}

/** `工作区/报告/`：审计与检查报告（那几轮接线落盘）。 */
export function reportDir(projectId) {
  return ensureDirUnder(workDir(projectId), REPORT_DIR_NAME)
}

/**
 * `工作区/分片/`：章正文的**分片**（子助手只落分片、章正文由机器拼）。
 *
 * ⚠️ **本函数是纯解析，不建目录**（与上面两个不同）：那一层目录里**机器一个字节都不写**——
 * 分片由写作小助手用自己的文件工具落盘，机器只**读**它、然后把拼装件写到工作区根。
 * 读一件事实不许有副作用：本仓已经栽过一次「读的动作把空目录建出来、把老目录遮住」
 * （当时的实测），所以这里连 `ensureDirUnder` 都不走。
 *
 * ⚠️ 它**没有老名对应段**（结构上不参与老书兜底判法），与 `detailDir`／`reportDir` 同一档。
 */
export function chapterShardDir(projectId) {
  return join(workDir(projectId), CHAPTER_SHARD_DIR_NAME)
}

/** 在 `base` 下建并返回一个子目录（形状解析一律走它，不许在别处手写 `join(workDir(...), …)`）。 */
function ensureDirUnder(base, name) {
  const dir = join(base, name)
  mkdirSync(dir, { recursive: true })
  return dir
}

/**
 * 这个书夹里**两套名同时存在**的段——逐条点名，不静默。
 *
 * ⚠️ **为什么必须报出来**：解析层按「新名优先」取其一（{@link existingBookDir}）。
 * 老书接着往下造书时，新产品落进新名那一份，于是两套并存——**这不是兼容层失灵，是「老名读、
 * 新名写」这一层的正常结局**（spec 范围外不做一次性搬迁）。但它必须被说出来：
 * 界面上老的那一份会被新名**遮住**，而用户看到的是「我明明有产物，怎么少了一半」。
 * 不报＝兼容层把「少东西」这件事藏起来了，那比不兼容更坏。
 *
 * ⚠️ 这里只**看目录在不在**，不去碰任何文件，也不建任何目录——报一件事实不许有副作用。
 *
 * ⚠️ **三个键各有各的意思，不许混**（原先 `segment` 与 `current` 同值不同义，是一处神秘命名）：
 * `segmentName` 是**裸段名**（如 `方案`），`currentRel`／`legacyRel` 是**书夹相对形状**
 * （如 `工作区/方案`、`提案`）。取值域闭式，逐条都由 {@link LEGACY_DIR_RELS} 那一族推出来。
 *
 * @param {string} projectId
 * @returns {{segmentName: string, legacyRel: string, currentRel: string}[]} 逐段点名（空数组＝没有并存）
 */
export function legacyDirConflicts(projectId) {
  const bookRoot = projectDir(projectId)
  const probes = [
    { segmentName: WORK_DIR_NAME, legacyRel: LEGACY_WORK_DIR_NAME, currentRel: WORK_DIR_NAME },
    { segmentName: PROPOSAL_DIR_NAME, legacyRel: LEGACY_PROPOSAL_DIR_NAME, currentRel: `${WORK_DIR_NAME}/${PROPOSAL_DIR_NAME}` },
    { segmentName: ARCHIVE_DIR_NAME, legacyRel: LEGACY_ARCHIVE_DIR_NAME, currentRel: `${PROCESS_DIR_NAME}/${ARCHIVE_DIR_NAME}` },
    { segmentName: CONVERTED_DIR_NAME, legacyRel: LEGACY_CONVERTED_DIR_NAME, currentRel: `${MATERIAL_DIR_NAME}/${CONVERTED_DIR_NAME}` },
  ]
  return probes
    .filter(({ legacyRel, currentRel }) => existsSync(join(bookRoot, legacyRel)) && existsSync(join(bookRoot, currentRel)))
    .map(({ segmentName, legacyRel, currentRel }) => ({ segmentName, legacyRel, currentRel }))
}

/**
 * 书夹相对路径（**规范形状**）→ 盘上真实落点；新名那份不在、老名那份在时返回老名那一份。
 *
 * ⚠️ **它不是 {@link normalizeBookRel} 的反向**——归一是单向的分类键转换，纯函数、不碰盘；
 * 这一段是「分类键 → 盘上落点」的第二步，**方向恰好相反，因为它答的是「文件在哪」而不是
 * 「它是什么」**。两条混在一起就会有人拿它去归一，于是新名路径被映成老名。
 * 老名字面量只取 `domain-rules` 的 `LEGACY_DIR_RELS` 那一份配对表，本函数**不另抄**；
 * **斜杠归一那一半也取 `domain-rules.posixBookRel`**（原先在这里手抄了一遍「反斜杠折成 `/`」
 * 加「去 `./` 前缀」两步——归一的**单一出处**在 `domain-rules`，抄第二份就是第二份量法）。
 * 兜底判法**与那四个段解析函数共用 {@link existingBookDir}**：四条配对逐条过它，
 * 命中即返回（`current` 那份在不在由它自己先判，不必在本函数里重写一遍）。
 *
 * **谁用**：读通道（`/textbook/file`）与交办说明里那些指针（`brief.references` 逐字写的是
 * **规范形状**，而老书盘上是老名那一份）——不落这一步，界面上每一条「打开」在老书上都 404。
 *
 * @param {string} projectId
 * @param {string} rel 书夹相对路径（规范形状）
 * @returns {string} 绝对路径（新名那份；不在时退回老名那份）
 */
export function bookRelOnDisk(projectId, rel) {
  const bookRoot = projectDir(projectId)
  const normalized = posixBookRel(rel)
  const current = resolve(bookRoot, normalized)
  for (const pair of LEGACY_DIR_RELS) {
    if (!normalized.startsWith(pair.current)) continue
    const hit = existingBookDir(current, resolve(bookRoot, `${pair.legacy}${normalized.slice(pair.current.length)}`))
    if (hit !== null) return hit
  }
  // **文件级**那一族的读侧兜底（ADR-0056 决策 4「读逐文件」）——
  // 新形状在盘上不在、而这本书的旧名那一份在时，读的人要拿到**真的那一份**，不是 404。
  for (const legacyRel of legacyRelCandidatesOf(projectId, normalized)) {
    let mapped = legacyRel
    for (const pair of LEGACY_DIR_RELS) {
      if (mapped.startsWith(pair.current)) { mapped = `${pair.legacy}${mapped.slice(pair.current.length)}`; break }
    }
    // ⚠️ **两代段名各试一次**：老书的「工作区」可能是此前的老段名，也可能是今天的中文段名
    // （老契约 ≠ 此前）——只试映射后的那一个会把后者判成 404。
    const hit = existingBookPath(current, resolve(bookRoot, ...mapped.split('/')))
      ?? existingBookPath(current, resolve(bookRoot, ...legacyRel.split('/')))
    if (hit !== null) return hit
  }
  return current
}

/**
 * 一条**新契约形状**的书夹相对路径在**老契约**上的对应旧名（不是新形状时返回空数组）。
 *
 * 动态成品那一条走 {@link existingProductFile}（恢复顺序），其余四条查
 * `LEGACY_FILE_RELS` / {@link chapterRel} 的按签名那一支——不另抄旧名。
 */
function legacyRelCandidatesOf(projectId, normalized) {
  const chapterNo = deliverableChapterNo(normalized)
  if (chapterNo !== null) return [chapterRel(chapterNo, 'legacy')]
  if (normalized === DELIVERABLE_PREFACE_REL) return [prefaceRel('legacy')]
  if (normalized === DELIVERABLE_KNOWLEDGE_REL) return [knowledgeRel('legacy')]
  if (isDeliverableBookRel(normalized)) {
    const known = existingProductFile(projectId).rel
    return known === null || known === normalized ? [] : [known]
  }
  return []
}

/**
 * **写口的安全落点**：`target` 必须落在 canonical 书夹根之内（含「沿途链接不许把它带出去」）。
 *
 * 两道（与 `src/path-guard.js` 文件头的落点协议同一条）：
 * ① 词法：`resolve` 归一之后必须 `isWithin(root, target)`；
 * ② 实物：**最深已存在祖先**的 `realpath` 也必须 `isWithin(root, …)`——写尚不存在的件时
 *    `realpathSync(target)` 会抛，而「书夹里有一枚指向外面的目录链接」正是这个洞的形状。
 *
 * ⚠️ **`/textbook/file` 的 realpath 通过不是写口安全的证据**：读通道只证明「那一次读的落点」，
 *   写口另有自己的入口（`/textbook/upload`）与自己的名字面。两张门各判各的。
 *
 * @param {string} projectId
 * @param {string} target 绝对落点
 * @returns {string} 归一后的落点（仍在 canonical 根内）
 */
export function assertBookWritePath(projectId, target) {
  const root = projectDir(projectId)
  const resolved = resolve(target)
  const refuse = (why) => {
    const error = new Error(`非法写入路径：${why}（${resolved}）`)
    error.code = 'BOOK_WRITE_ESCAPE'
    return error
  }
  if (!isWithin(root, resolved)) throw refuse('越出书夹')
  let probe = resolved
  while (!existsSync(probe)) {
    const parent = dirname(probe)
    if (parent === probe) break
    probe = parent
  }
  let real
  try {
    real = realpathSync(probe)
  } catch {
    real = null
  }
  if (real === null || !isWithin(root, real)) throw refuse('目标经链接越出书夹')
  return resolved
}
