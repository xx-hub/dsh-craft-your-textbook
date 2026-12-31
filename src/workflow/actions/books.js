/**
 * 动作族模块（架构评审候选 3，2026-09-01 拆分）：actBooks
 * 从 src/workflow.js 平移（架构评审候选 3，2026-09-01）。
 *
 * interface 已收窄成**一个请求对象**
 * （`{ ctx, action, sessionId, project, body }`）并返回 `{status, json}`——
 * `_req` 与 `res` 两个传输参数都已从 interface 上消失（`res` 由 `handleAction` 那一次
 * `sendJson` 写出，落盘边界随它）。
 *
 * ⚠️ **本文件不许删、不许合、不许改名**：动作族 id ≡ 本文件名这一点被
 * `test-contract-action-catalog.mjs` 从**源码文本**锚定（它正则抠 `workflow.js` 的
 * `HANDLER_OF_FAMILY` 字面量表并要求 handler 绑定名匹配 `act[A-Z]\w*`）；
 * 另有 `test-context-vocabulary.mjs` 把「探查」钉在 `gates.js`、
 * `test-gate-write-points.mjs` 点名读本目录下的族文件。
 * ⇒ 改完之后本文件会变得**近乎空壳**——**那是承重件不是忘了删**。
 * 共享工具来自 ../engine.js。
 */
import {
  assertSessionOwned,
  flushMeta,
  PHASE_LABELS,
  projectsRoot,
  readRegistry,
  writeRegistry,
  registerProject,
  sessionWorkspace,
  sanitizeFolderName,
  freeBookDir,
  readMeta,
  createMeta,
  updateMeta,
  appendEvent,
  // 删书之后那一句「停手」走**同一个**播报出口（⛔ 不新增播报机制）。
  announceToSession,
  // 2026-12-12 会话收口那一轮：删的是不是「当前书」由引擎那一处判定（⛔ 本文件不自己比 `updatedAt`）。
  currentProjectId,
  // 站 0／1「只提示人」那一句的**唯一出口**（标签簇）。
  STATION_VALUE_EDIT_HINT,
  listProjects,
  trashProject,
  runners,
  gateWaiters,
  disposeParent,
  // 重开 AFK 之后把书重新推起来（先问有没有在跑——`kick` 不幂等）。
  isRunning,
  kick,
  // 改名搬成品走 engine 那个**已登记的**跨设备移动原语
  // （同盘 rename、EXDEV 才降级成复制＋删原路径）——删除点只住在那一个函数里。
  moveAcrossDevices,
} from '../engine.js'
import { ownUnavailableProjects, selectableProjects } from '../../project-list-view.js'
import { familyOf, reject, accept } from '../action-runner.js'
// 身份／入口／交付物的落点全部按签名——本文件不自己拼路径。
import {
  bookPath,
  existingProductFile,
  productRel,
} from '../engine/paths.js'
import {
  NEW_CONTRACT_SIGNATURE,
  README_FILE_NAME,
  isReservedBookName,
} from '../../domain-rules.js'
// 按键成功那一刻要注入主会话的那一句（9 行住 `notice-text.js`，⛔ 不手抄）。
import { bookCreatedNoticeText, keyNoticeText } from '../notice-text.js'
import { refreshArtifactRegistry, writeArtifactManifest } from '../book-shape.js'
// 篇幅档位那一族（档位表 / `deriveLengthPlan` /
// `lengthStyleLine`）**整块删除**——建书不再问篇幅、书里不再有那个字段（盘上老书那格全空 ⇒ 无迁移）。
// 本动作层现在只认那**一个**剩下的旋钮：并发上限。
import {
  readMaxConcurrentSubagents,
  concurrencyLedgerLine,
  MAX_CONCURRENT_SUBAGENTS_CEILING,
} from '../../workbench-knobs.js'
// 章级审计的**每循环轮数预算**：取值校验与默认值都住那一份模块
// （⛔ 本文件不另写一份 1-20 的区间或默认 3）——它也是引擎与交付闸读同一枚 `auditRoundsMax` 的地方。
import {
  AUDIT_ROUND_LIMIT_CEILING,
  DEFAULT_AUDIT_ROUND_LIMIT,
  auditCycleReading,
  readAuditRoundLimit,
} from '../chapter-audit-rounds.js'
import { mkdirSync, writeFileSync } from 'node:fs'
import { basename, dirname, join } from 'node:path'
// AFK 那一格（`meta.afk`）的形状与**唯一写点**都住 `../afk.js`——
// 建档时取它的初值，`book-set-afk` 走它的 {@link setAfk}。⛔ 本文件不手拼第二份 `meta.afk`。
import { AFK_EVENT_SOURCE, afkCreateField, afkEventField, afkPresetProblems, afkPresetValuesOf, setAfk } from '../afk.js'
// 选材轴（ADR-0070 决策 3）：站 2 确认后选材已锁定，预选写点也不许改它。
import { selectionOf } from '../selection-axis.js'
// **再开时那一站的驳回计数清零**（`ADR-0049` 决策 6 末句）——那个清零只有一处实现。
import { AFK_STOP_SHAPE, afkReopenDrives, allSourcesFailed, onAfkReopened, stopAfk } from '../afk-stop.js'


/**
 * 书夹 `README.md` 的正文（判定线②：写进文件给人读的文本）。
 * 导出以便用词不变量断言直调**真实产出函数**，不在测试里复制模板字符串。
 */
export function bookReadmeText(name) {
  // 目录清单按 ADR-0056 决策 1 的新树写（B12）；文件本身与首行
  // 是那一轮改的（`README.md` → `说明.md`，`书稿/` 这一层同时补进清单）。
  return `# 这本书的文件夹\n\n这里存放「${name.trim()}」从材料到成品的所有内容：\n\n- **${README_FILE_NAME}** — 本说明文件\n- **过程/记录.md** — 从建书到交付的完整流水账（人读）\n- **材料/原件/** — 你上传的原件\n- **材料/转换稿/** — 从原件转出的转换稿\n- **工作区/方案/** — 每一次拍板的方案（含修订版）\n- **工作区/模式卡/** — 这本书自己的模式卡\n- **工作区/** — 机器写出来的中间件（读材料挑重点的报告、大纲、方案、报告）\n- **书稿/** — 交给读者的成品（成书、各章正文、前言、知识结构）\n- **过程/存档/** — 关键节点自动存的档（可回退到最近一次）\n- **过程/账本.jsonl / 书.json** — 机器用的账本与信息（别手改）\n`
}


/**
 * 会话名文案（判定线①：渲染到人眼的字符串）。`GLOSSARY.md`「会话名」：
 * 建档与每次改书名都把会话名钉成「造书 · 当前书名」；超长不自己截，
 * 交给宿主按它的 80 字节上限处理（与 dsh 对任何标题的规则一致）。
 * 导出以便用词不变量断言直调**真实产出函数**（同 bookReadmeText）。
 */
export function sessionTitleText(bookName) {
  return `造书 · ${String(bookName).trim()}`
}


/**
 * 把会话名钉成书名（ADR-0013）。`book-create` 与 `book-rename` 各调一次，
 * 让左侧会话列表那一行永远等于这本书当前的书名。
 *
 * `sessionTitle` 是宿主的**可选**服务（老 dsh / 精简部署可能没有），所以走
 * `ctx.get` 而**不**进插件行的 `inject`——进了 inject，整行工作台会等一个
 * 可能永远不来的服务，页签直接消失。改名失败一律吞掉：会话名是锦上添花，
 * 绝不能拖垮建档；诊断只进宿主日志，不给用户看，也不改写建档的返回。
 */
export function syncSessionTitle(ctx, sessionId, bookName) {
  try {
    const titles = typeof ctx?.get === 'function' ? ctx.get('sessionTitle') : undefined
    if (titles === undefined || titles === null || typeof titles.rename !== 'function') return undefined
    const session = ctx.get('sessions')?.get?.(sessionId)
    if (session === undefined || session === null) return undefined
    return titles.rename(session, sessionTitleText(bookName))
  } catch (error) {
    try {
      const reason = error instanceof Error ? error.message : String(error)
      ctx?.logger?.warn?.(`textbook: 会话名未跟着书名更新（不影响造书）: ${reason}`)
    } catch { /* 记日志也失败就算了，绝不再抛 */ }
    return undefined
  }
}




/**
 * 改「章级审计每循环轮数上限」那一条账的正文（走**既有**事件通道 `textbook/hint`，⛔ 不新开事件类型）。
 *
 * 与 `concurrencyLedgerLine` 同族：落的是「把它从几改成几」——「改了没生效／谁改的」从此账上查得出来。
 *
 * @param {number|null} before 改之前那一格（没配过 ⇒ `null`）
 * @param {number} after 改之后
 */
function auditRoundsLedgerLine(before, after) {
  const from = Number.isSafeInteger(before) ? `${before} 轮` : '默认值（未配置）'
  return `🎚 章级审计轮数上限已从 ${from} 改为 ${after} 轮：每一章的**每一次收敛循环**最多审 ${after} 轮`
    + '（一次循环通过就收口、下一轮从第 1 轮起算；同一循环里用满仍停在站 10 等人，⛔ 到上限不是通过）。'
}

/** 动作族 · 书目管理：'book-create' / 'book-rename' / 'book-set-goal' / 'book-set-knobs' / 'book-delete'。 */
export const actBooks = familyOf('books', async ({ ctx: ctx, action: action, sessionId: sessionId, project: project, body: body, humanEvent: humanEvent }) => {
  switch (action) {
    case 'book-create': {
      // 向导：新建书项目（一个会话只能有一本书）
      const { name, goal, route, science, demo } = body
      if (typeof name !== 'string' || name.trim() === '') {
        return reject(400, '请填写书名')
      }
      // **服务端也拦空目标**（ADR-0037 决策 5）。
      // 今天拦人的只有界面那条红字（`WizardCard.submit`），而这个接口对空目标**照收**
      // （原来那句 `goal: typeof goal === 'string' ? goal : ''`）——`book-set-goal`（`:243`）
      // 与 AI 自己建书那条路都要求非空，只有建书这条路漏着 ⇒ 承诺面 ＞ 实现面。
      // 措辞与 `book-set-goal` 那一条**同一句**（同一件事两处说法不同，就是下一次漂移的种子）。
      if (typeof goal !== 'string' || goal.trim() === '') {
        return reject(400, '请填写学习目标')
      }
      // 2026-11 书夹迁移那一轮（ADR-0056 决策 3）：成品的文件名＝书名，所以书名撞上章的固定名
      // （`前言`／`知识结构`／`第NN章`）就分不清是哪一件 ⇒ **在落任何东西之前**拒绝，⛔ 不自动加前后缀。
      if (isReservedBookName(name)) {
        return reject(400, `书名「${name.trim()}」是保留名（前言／知识结构／第NN章）：它会和交付物撞名，换一个书名`)
      }
      // **篇幅档位那一格整块删除**——建书不再问、书里不再有
      // 那个字段。盘上老书那格全空（**无迁移**）：读侧一个字都不读它，写侧从此没有写入点。
      // 章数上下限都不判（1 章也可交）；站 6 拍板的章数／卷结构是**硬对账**（`ADR-0067`，
      // 读侧在 `workflow/decisions.js`，大纲那一跳不一致 400）。
      const cap = readMaxConcurrentSubagents(body.maxConcurrentSubagents)
      if (cap !== null && cap.ok !== true) {
        return reject(400, `并发上限要是 1-${MAX_CONCURRENT_SUBAGENTS_CEILING} 之间的整数`)
      }
      // 「一会话一本书」把**本会话自己的失效桩**也算作已有一本：只数可用书会让旧书失效后
      // 再建一本，旧书的失效信号从此永久消失。归属切分复用 `project-list-view.js` 那一份口径。
      const held = listProjects(sessionId, { includeUnavailable: true })
      if (selectableProjects({ projects: held }).length > 0
        || ownUnavailableProjects({ projects: held }, sessionId).length > 0) {
        return reject(409, '这个会话已经有一本书了：先完成它、删除它，或者新建一个会话再开第二本')
      }
      const id = `book-${Date.now().toString(36)}`
      // 书夹位置：优先会话的工作区目录，文件夹名用书名；拿不到工作区就退回默认目录。
      const workspace = sessionWorkspace(ctx, sessionId) ?? projectsRoot()
      const folderName = sanitizeFolderName(name.trim()) || id
      const dir = freeBookDir(workspace, folderName)
      mkdirSync(dir, { recursive: true })
      registerProject(id, dir, sessionId)
      try {
        // 入口文件只写不读（ADR-0056 决策 4 第 2 对）：新书落 `说明.md`，老书那份 `README.md` 一个字节都不动。
        writeFileSync(join(dir, README_FILE_NAME), bookReadmeText(name))
      } catch { /* 入口文件失败不影响建书 */ }
      const afkField = afkCreateField(body)
      const meta = {
        id, name: name.trim(), goal: goal.trim(),
        // ⚠️ **2026-10 确认点重构那一轮：建书屏那条路不再写 `route`**——那一项已搬去
        // **站 4（第 1 关）**，值在**拍板那一刻**才由人定（`gates.js` 的 `gate-decide` 写进 `meta.route`）。
        // 建档时替用户先落一个默认档＝**替用户表态**（读侧一律经 `routeOf()` 落到默认出口，
        // 缺这一格不会让任何一条路读不出来；默认是人读，ADR-0066）。AI 自己建书那条路仍可**显式**给
        // （`agent-tool.js` 的 `create` 带 `route`），给了就照写——⛔ 不给就不编。
        ...(route === 'human' || route === 'blueprint' ? { route } : {}),
        science: science === true,
        demo: demo === true,
        // AFK 是按书的一档（ADR-0049 决策 1）。默认**不写这一格**（＝关）：
        // `afkCreateField` 只认 `{on:true}`，其余一律 `null` ⇒ ⛔ 不落 `{on:false}` 占位。
        // `since` 此刻还是 `null`：起点是「点上传那一刻」（`convert.js` 的 `convert-start` 写它）。
        ...(afkField === null ? {} : { afk: afkField }),
        session: sessionId,
        folder: basename(dir),
        sources: [], phase: 1, status: 'active',
        // ⚠️ **这里没有 `lengthPreset`**：篇幅档位那个字段不存在了，
        // 盘上老书那一格留着旧值也**没人读**（无迁移、无回落）。
        ...(cap !== null && cap.ok === true ? { maxConcurrentSubagents: cap.value } : {}),
        createdAt: Date.now(), updatedAt: Date.now(), eventCount: 0,
      }
      createMeta(meta)
      // **新契约的签名在这里落第一笔**——先把 `书.json` 立起来
      // （空白占位，`flushMeta` 随后把整份 meta 写进去），后续每一步（清单／登记／账本）才看得见
      // 「这是一本新契约书」。⛔ 顺序不能反：`createMeta` 撞见已存在的身份文件会判「书已存在」。
      try {
        writeFileSync(join(dir, NEW_CONTRACT_SIGNATURE), '{}\n')
        // 立刻把内存里那份 meta 落到同一个文件上：签名占位在盘上活不过一个同步块，
        // 即便后面有人读到它，读到的也是完整身份（⛔ 不给「读到 {} 的窗口」）。
        flushMeta()
      } catch { /* 身份文件写不进去由 createMeta 的 flush 失败路径兜底 */ }
      // 书夹形状的「应当有什么」那一份：**建档时探形状生成一次**，
      // 书内只读。失败不许拖垮建档——没有清单的老书照常用（读侧据此不拦人）。
      try {
        writeArtifactManifest(id, meta)
        refreshArtifactRegistry(id)
      } catch { /* 形状件是派生的，写不进去不等于建档失败 */ }
      appendEvent(id, 'textbook/phase-start', { phase: 1, label: PHASE_LABELS[1] })
      // ⚠️ 这里原先还落一条「篇幅档位」的 active 风格线——随三档删除一并退役（屏上不再有档位可换，
      // 也就不存在「换档位要作废上一条」那件事）。用户自己提的风格线走 `style-note`，不受影响。
      // 书名敲定 → 会话名钉成「造书 · 书名」（ADR-0013；失败不影响建档）。
      syncSessionTitle(ctx, sessionId, meta.name)
      // 2026-12-12 会话收口那一轮：建档之后补一句。事故里旧播报（「这本书已移入回收站…」）救不回来，
      // 这一句才是让人不再误读的那一刀：**此后**的提示都带书名，此前那些「这本书」不是指新书。
      // ⚠️ 放在会话名同步之后：那一刻会话已经叫「造书 · 书名」，这句话落进同一个会话不会认错门。
      announceToSession(ctx, sessionId, bookCreatedNoticeText(meta.name), { projectId: id, bookName: meta.name }, { repeat: false })
      return accept({ project: id, meta })
    }
    case 'book-rename': {
      // 对话/向导代改书名（文件夹名不变，只改界面显示的书名）。
      assertSessionOwned(project, sessionId)
      const { name } = body
      if (typeof name !== 'string' || name.trim() === '') {
        return reject(400, '请填写书名')
      }
      // ── 2026-11 书夹迁移那一轮（ADR-0056 决策 3）：成品文件名＝书名 ─────────────────
      // ① 保留名**在改 `meta.name`、搬成品之前**拒绝（⛔ 不自动加前后缀）。
      if (isReservedBookName(name)) {
        return reject(400, `书名「${name.trim()}」是保留名（前言／知识结构／第NN章）：它会和交付物撞名，换一个书名`)
      }
      // ② 先按**当前**签名把成品那一份找出来（缺当前件时沿改名记录往回找，见 `existingProductFile`）；
      //    同时记下**改名前的规范成品名**——成品还没写出来时它才是「旧名」的唯一来路
      //    （`productBefore.rel` 那时是 null，拿它当 `from` 会把名字历史记成 新→新、链就断了）。
      const productBefore = existingProductFile(project)
      const relBefore = productRel(project)
      // 状态改动走 updateMeta 的改法（当场新读）：旧名字在改法里取，比函数开头那份读更新。
      let oldName = ''
      const renameMeta = updateMeta(project, (state) => {
        oldName = state.name
        state.name = name.trim()
      })
      // ③ 成品**存在才搬**、搬走不复制；老契约的成品名与书名无关 ⇒ 落点相同，一个字节都不动。
      const productAfter = bookPath(project, renameMeta.name)
      if (productBefore.path !== null && productBefore.path !== productAfter) {
        mkdirSync(dirname(productAfter), { recursive: true })
        moveAcrossDevices(productBefore.path, productAfter)
      }
      // ④ 清单行**重生成**（成品那一行是按新书名投影的字面量快照）。
      try {
        writeArtifactManifest(project, renameMeta)
        refreshArtifactRegistry(project)
      } catch { /* 形状件是派生的；写不进去不等于改名失败 */ }
      // ⑤ 账本落一条**结构化**改名记录（旧／新书夹相对路径）：旧动态成品名的恢复只认它，
      //    ⛔ 不新造第二身份字段（`meta` 里没有「冻结文件名」这种东西）。
      const toRel = productRel(project, renameMeta.name)
      appendEvent(project, 'textbook/hint', {
        text: `书名已从「${oldName}」改为「${renameMeta.name}」`,
        rename: {
          from: relBefore,
          to: toRel,
          fromName: oldName,
          toName: renameMeta.name,
        },
      })
      // 会话名跟着书名走（ADR-0013 决策 2）；失败不影响改名本身。
      syncSessionTitle(ctx, sessionId, renameMeta.name)
      return accept({ project, name: renameMeta.name })
    }
    case 'book-set-goal': {
      // 对话/向导代改学习目标。
      assertSessionOwned(project, sessionId)
      const { goal } = body
      if (typeof goal !== 'string' || goal.trim() === '') {
        return reject(400, '请填写学习目标')
      }
      const goalMeta = updateMeta(project, (state) => { state.goal = goal.trim() })
      appendEvent(project, 'textbook/hint', { text: '学习目标已更新' })
      // ── 2026-10 确认点重构那一轮：**站 0 是「只提示人」那一档** ───────────────
      // 站 0 的值（`meta.name`／`goal`／`science`）是**现读**的，没有可作废的产物 ⇒ 这里
      // ⛔ 不归档、⛔ 不截账本、⛔ 不清 `meta`、⛔ 不把待办指回，只**多打一句**（spec §4.5 的两处例外之一）。
      // 措辞的**唯一出口**＝`engine.STATION_VALUE_EDIT_HINT`（⛔ 不在这里手抄第二份）。
      appendEvent(project, 'textbook/hint', { text: STATION_VALUE_EDIT_HINT })
      return accept({ project, goal: goalMeta.goal })
    }
    case 'book-set-knobs': {
      // 2026-10 走查修复那一轮②：**拍板之前还能改**那个旋钮（消掉「等 AI 出一版方案再驳回」
      // 那条绕圈子路）。⚠️ 此后只剩**一个**旋钮
      // （篇幅档位三档删除）⇒ 现在**要**给 `maxConcurrentSubagents`；给了别人认得的旧字段
      // （`length`）也一律拒——静默收下一个已删的字段，就是下一次「用户以为改了」。
      //
      // ── 把**章级审计每循环轮数上限** `auditRoundsMax` 也收进来 ──────
      // 病（真机 2026-12-14 审计员只读清单）：`grep -rn auditRoundsMax src/ui src/client-entry.js
      // src/agent-tool.js` **零命中**，`book-set-knobs` 只收 `maxConcurrentSubagents` ⇒ 一个循环
      // 真的用满 7 轮时，唯一出路是手改 `书.json`（连主笔 AI 都做不到，只能教用户去改文件）。
      // 现在：两个旋钮都收（至少给一个），取值校验复用 `readAuditRoundLimit`（1-20，默认 3 归它），
      // 落一条带 `before`／`value`／`by` 的账。⛔ 不改上限语义（`limit` 仍是**每循环**的预算，
      // 撞满照旧停在站 10）；⛔ 不给 AI 一条「用户没明确要求就自己调」的通道（工具面那格写着纪律）。
      assertSessionOwned(project, sessionId)
      if (body.length !== undefined) {
        return reject(400, '篇幅档位已删除：book-set-knobs 只剩 maxConcurrentSubagents／auditRoundsMax')
      }
      const cap = readMaxConcurrentSubagents(body.maxConcurrentSubagents)
      if (cap !== null && cap.ok !== true) {
        return reject(400, `并发上限要是 1-${MAX_CONCURRENT_SUBAGENTS_CEILING} 之间的整数`)
      }
      const auditLimit = readAuditRoundLimit(body.auditRoundsMax)
      if (auditLimit !== null && auditLimit.ok !== true) {
        return reject(400, `章级审计轮数上限要是 1-${AUDIT_ROUND_LIMIT_CEILING} 之间的整数`
          + `（每章**每次收敛循环**的预算；不配就是默认 ${DEFAULT_AUDIT_ROUND_LIMIT} 轮）`)
      }
      if (cap === null && auditLimit === null) {
        return reject(400, 'book-set-knobs 需要 maxConcurrentSubagents 或 auditRoundsMax（至少给一个）')
      }
      // 落账那一笔的 `by`：工作台通道带人工动作事件（人点的），AI 通道没有 ⇒ 如实分开记。
      const by = humanEvent !== null && humanEvent !== undefined ? 'user' : 'agent'
      let changed = false
      if (cap !== null) {
        const before = readMeta(project)?.maxConcurrentSubagents ?? null
        updateMeta(project, (state) => { state.maxConcurrentSubagents = cap.value })
        if (before !== cap.value) {
          // **改完必须落账**（裁决②）：走**既有**事件通道 `textbook/hint`，⛔ 不新开事件类型。
          // 落的是「用户把它拧成了几」——「拧了没生效」从此在账本上查得出来。
          appendEvent(project, 'textbook/hint', {
            text: concurrencyLedgerLine(cap.value),
            knob: 'maxConcurrentSubagents',
            value: cap.value,
            by: 'user',
          })
          changed = true
        }
      }
      if (auditLimit !== null) {
        const before = readMeta(project)?.auditRoundsMax ?? null
        updateMeta(project, (state) => { state.auditRoundsMax = auditLimit.value })
        if (before !== auditLimit.value) {
          appendEvent(project, 'textbook/hint', {
            text: auditRoundsLedgerLine(before, auditLimit.value),
            knob: 'auditRoundsMax',
            value: auditLimit.value,
            before,
            by,
          }, undefined, by)
          changed = true
        }
      }
      const meta = readMeta(project)
      // ── 调低之后要**立刻**按新额度重算，并把「谁因此停住」说清（⛔ 不许留旧 `blocked` 布尔挡人）──
      // 判据与队列/交付闸同一份（`auditCycleReading`）：本循环已用轮次 >= 新上限 ⇒ 立即停。
      const blockedNow = []
      const chapters = Array.isArray(meta?.outline?.chapters) ? meta.outline.chapters : []
      for (let n = 1; n <= chapters.length; n += 1) {
        try {
          const cycle = auditCycleReading(project, n, meta)
          if (cycle.blocked === true) {
            blockedNow.push({ chapter: n, cycleRoundsUsed: cycle.cycleRoundsUsed, limit: cycle.limit })
          }
        } catch { /* 上限刚校验过；读数坏了不拖垮这一次写 */ }
      }
      return accept({
        project,
        maxConcurrentSubagents: meta?.maxConcurrentSubagents ?? null,
        auditRoundsMax: meta?.auditRoundsMax ?? null,
        changed,
        ...(blockedNow.length === 0 ? {} : {
          blockedChapters: blockedNow,
          note: `调完之后这些章**立刻**按「本循环用满」停住：`
            + `${blockedNow.map((row) => `第 ${row.chapter} 章（本循环第 ${row.cycleRoundsUsed}/${row.limit} 轮）`).join('、')}`
            + '——⛔ 到上限不是通过；要它继续审，把上限调回去（或调更高），或人工处置这一章。',
        }),
      })
    }
    case 'book-set-afk': {
      // ── AFK 那一轮第 4 条：**关 AFK 的唯一出口**（也用它再开）──────────────────────────
      // 按书生效（ADR-0049 决策 1）：⛔ 不按站、不按全局模式。两颗键（开／关）是**同一个动作**
      // 的两个出口，与站 8 那两颗键同形（`gold-draft-approve`）。
      //
      // ⚠️ `agentCallable: false`（`contract-actions.js` 那一行）：开关是**用户表态**，
      // 主笔 AI 能自己开关就等于它能替用户决定「这本书要不要人看」——与 `skip-step` 同一条理由。
      //
      // ⛔ **不碰任何一站的结论件**：已经代拍过的不追溯（ADR 决策 1 末句）。
      // 所以这里只走 `setAfk`（它只改 `meta.afk` 一格），一笔账都不落进 `工作区/决策/`。
      const meta = assertSessionOwned(project, sessionId)
      if (typeof body.on !== 'boolean') {
        return reject(400, 'book-set-afk 需要 on（true＝开启自动跑，false＝停下）')
      }
      // ── 预选面那一轮：站 1 的**预选**（体裁／选材／路线）───────────────────────
      // 只在「开」的那一支收：`on:false` 再带预选＝两种表态混在一份请求里，响亮拒绝。
      const presetInput = body.preset === undefined || body.preset === null ? null : body.preset
      if (presetInput !== null && body.on !== true) {
        return reject(400, '预选只在开启「自行运行到交付」时提交；要改预选，先勾上再改')
      }
      let preset = null
      if (presetInput !== null) {
        const values = afkPresetValuesOf(presetInput)
        if (values === null) {
          return reject(400, '预选要有三组取值：体裁／选材／路线')
        }
        // 站 2 确认后选材已锁定（ADR-0070 决策 3）：预选写点也不许把选材改掉。
        if (meta.exploreConfirmed === true && values.selection !== selectionOf(meta)) {
          return reject(409, '站 2 已确认：选材模式已锁定，预选不能再改它；要改请回站 2 重来（⛔ 这里不改已锁的选材）')
        }
        // 一处口径：形状 ＋ 存在性 ＋ route×selection 的支持矩阵都在 `afkPresetProblems`。
        const problems = afkPresetProblems(values)
        if (problems.length > 0) {
          return reject(400, `这组预选不成立：${problems.join('；')}`)
        }
        // 预选要有一条**指得回**的人工动作事件（spec 决定 4）：工作台 adapter 在派发前落的那一笔。
        // 拿不到它 ⇒ 不猜 eventId（那样账上的「谁定的值」就断了），如实拒收、让用户重试。
        const eventId = humanEvent === null || humanEvent === undefined ? '' : String(humanEvent.eventId ?? '')
        const at = humanEvent === null || humanEvent === undefined ? '' : String(humanEvent.at ?? '')
        if (eventId === '' || at === '') {
          return reject(400, '这次预选没有带上「你在工作台里点的那一下」的证据：刷新页面再勾一次')
        }
        preset = { values, at, eventId }
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
      const afk = setAfk(project, { on: body.on, reason, preset })
      if (afk === null) {
        return reject(404, '项目不存在')
      }
      // AFK 那一轮决策 6 末句：**重开时驳回计数从零算**（不重开就不清，否则「两次」永远数不过去）。
      // ⚠️ 清的是 `meta.afkRetries` ＋ 催办时刻，⛔ 不碰任何结论件的 `version`（那一格是「第几次拍板」）。
      if (body.on === true) onAfkReopened(project)
      // 账上留一句人话（⛔ 不新开事件类型：ADR-0009「三件事都不许另开通道」）。
      // 措辞遵守 ADR 决策 14：屏上说人话，⛔ 不把内部缩写印出来。
      // 第 5 个位置参数：这个动作 `agentCallable: false`（只有人能按）⇒ 发起者是 `user`
      // （F7：不递就会落缺省 `machine`，人按的开关被记成机器）。
      // ⚠️ `afk-stop.js` 那两处是机器自己停的，仍落 `machine`，⛔ 别一起改。
      appendEvent(project, 'textbook/hint', {
        text: body.on
          ? '▶ 这本书恢复「上传后自动跑完」：之后的确认点由机器代拍。'
          : '⏸ 这本书的「上传后自动跑完」已停：之后的确认点恢复由你拍板，已经代拍过的不追溯。',
        // 开关状态进账本的结构化载荷：读数只读这一格，⛔ 不匹配文案。
        ...afkEventField(afk, AFK_EVENT_SOURCE.TOGGLE),
      }, undefined, 'user')
      // ── AFK 那一轮判据 3：**「开了也是当场停」** ────────────────────────────────────────
      // 材料一份都没转成时再打开自动跑，⛔ 不是「开着空转然后再被停一次」——当场停，并把那句话
      // 如实回给调用方（`openAgain` 带一声）。这样账上只多**一条**「又停了」的痕，而不是两条。
      if (body.on === true && allSourcesFailed(readMeta(project))) {
        // ── 这一档是**物理不可能**（一份可用材料都没有），保持「开了也当场停」──
        // 但停的文案要说清人到底能做什么：⛔ 不能说「再打开一次即可」（重开还是同一条拦住）。
        const stopped = stopAfk(project, {
          station: null,
          reason: '一份材料都没转成——没有可用的材料，自动跑不再往下走',
          shape: AFK_STOP_SHAPE.IDLE,
          nextStep: '要接着自动跑：再上传一份**能转成功**的材料（看它转成「已就绪」），然后重新打勾开启自动跑；'
            + '只重开、不加新材料会被同一条拦住',
        })
        return accept({ project, afk: stopped, reopened: false, stoppedAgain: true })
      }
      // 重开之后要把书**重新推起来**（停那一刻状态机已经收工；`kick` 不幂等，先问有没有在跑）。
      // ⚠️ 但「待配置」「已交付」那两格不问——重开会在下一轮被同一条守卫再停一次（判据 3）。
      if (body.on === true && afkReopenDrives(readMeta(project)) && isRunning(project) === false) {
        void kick(ctx, project)
      }
      return accept({ project, afk })
    }
    case 'book-delete': {
      // 取消/删除一本书：两步确认后移入回收站（数据不物理删除，可恢复）。
      // 删完直接播报「停手」，**不落账**（账本随书进回收站）。
      const { confirm } = body
      const meta = assertSessionOwned(project, sessionId)
      if (confirm !== true) {
        return reject(400, '需要 confirm: true 才执行删除')
      }
      // 书名要在 `trashProject` **之前**取：移走之后这本书已不在注册表里，`readMeta` 读不到。
      const bookName = typeof meta.name === 'string' && meta.name !== '' ? meta.name : null
      // 「当前书」也必须在删之前判（`currentProjectId` 读的就是这本书还在册的那张书单）。
      const wasCurrent = currentProjectId(sessionId) === project
      runners.delete(project)
      gateWaiters.delete(project)
      void disposeParent(project)
      const target = trashProject(project)
      // 从注册表移除：已删除的书不再出现在项目列表（文件夹仍在回收站，可恢复）。
      const registry = readRegistry()
      if (registry[project] !== undefined) {
        delete registry[project]
        writeRegistry(registry)
      }
      // 书已经移走了——这一刻 `appendEvent` 会 `readMeta` 抛 `unknown project`；
      // 账本随书进了回收站，也不该在「已删」上再记一笔。所以走**同一条**播报出口、不落账。
      // ⚠️ 位置在 `trashProject` 与注册表删行**都成功之后**：移失败就不发「已删除」这句假话。
      // ⚠️ 收件人是 `meta.session`（`assertSessionOwned` 刚核过）——⛔ 不是 `disposeParent` 遣散的
      // 那个内部父代理（它没有对话流）；书名单用删之前取的那一份（读完书已经不在注册表里了）。
      //
      // 2026-12-12 会话收口那一轮：删**当前书**才播报（正文带书名）；删**非当前书**一条都不发——
      // 一会话一 agent，「只投给 A」物理上不存在，发出去只会让主笔以为当前那本被删了。
      // 非当前书这一路只留 logger（账本随书进回收站，原样保留，不另记「已删」一笔）。
      if (wasCurrent) {
        announceToSession(
          ctx, sessionId,
          keyNoticeText('book-delete', { book: bookName }),
          { projectId: project, bookName },
          // 一次性事实：删完就该开口，⛔ 不被 60 秒去重吞掉（同一本书重删已经不可能成功）。
          { repeat: false },
        )
        ctx.logger.info(`textbook: 项目 ${project}（当前书）已移入回收站 ${target}`)
      } else {
        ctx.logger.info(`textbook: 项目 ${project}（不是当前书，不播报）已移入回收站 ${target}`)
      }
      return accept({ project, trash: target })
    }
  }
})
