/**
 * 交付四数的**唯一函数**（spec 不变量 8「交付数字机器出」）。
 *
 * ## 它做什么／不做什么
 *
 * - **做**：从账本现算「几章通过／几条未处置／哪些章 blocked／哪些交付物在盘上」四件事，
 *   返回 `{chaptersPassed, issuesOpen, chaptersBlocked, deliverables}`。**同一个函数**喂三处读点：
 *   `/textbook/events` 的 `meta.delivery`（交付卡读它）、`workbench_status` 回包的 `delivery`、
 *   以及落 `textbook/ai-report` 那一笔事件的 `readings`（AI 只许引用，⛔ 不许自己写）。
 * - **不做**：不出裁决、不判 AI 撒谎、不修账。它只把账本上的事实数出来；报告正文仍是主笔的
 *   散文，交付面的红字只把「AI 自报的 N 章」与「机器账的 M 章」并排。
 *
 * ## 口径（逐条，票面「施工决定」那一节定的）
 *
 * · `chaptersPassed` ＝ **现算**的 `chapterAuditReading(...).blocks === false` 的章数（未 blocked）。
 *   原先读 `meta.auditRounds[n].passed` 那个**存下来的布尔**——正文再改过它也不会变，于是交付卡会
 *   继续报旧数。⛔ 不再读那一格。
 * · `issuesOpen` ＝ 各章**阻断级**未处置条数合计 ＋ 书级账（`audit-book`）的 open。章那一半取
 *   `chapterAuditReading(...).blockingOpen`（与章闸／队列／交付闸**同一份读数**，账本读不出时按
 *   至少 1 条保守交出）；提示级只进章节读数，⛔ 不进这个数。
 * · `chaptersBlocked` ＝ 章号 ＋ 该章 open 条数，**与 `chapterWriteQueue().blocked` 同集同序**。
 * · `deliverables` ＝ `工作区/产物清单.json` 里 `deliverable === true` 的行，逐行查盘上存在性，
 *   ⛔ 不另列一份清单（清单是「应当有什么」的单一来源）。
 *
 * ## 窄处（枚举面比现实窄在哪里）
 *
 * ① `deliverables[].exists` 是**行级**存在性：`{n}` 章族与 `目录/*` 族只答「这一族盘上至少有一件」，
 *    **不**答「每一章都在」。逐章齐不齐由 `chapterStatus[].done`（`chapterGateMiss` 那条口径）管，
 *    本函数不替它数第二遍。
 * ② 「交付数字」只认账本：老书没有 `meta.auditRounds`、也没有账本件 ⇒ 返回**零值 ＋ 空数组**
 *    （不是「这本书很干净」，是「这本书没有这份账」），⛔ 不炸、⛔ 不按文件名兜底猜。
 * ③ 不判 AI 报告里那个数字是不是「本意」（`28 章` 可能指全书章数）——那属人看，机器只并排两个数。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import { MANIFEST_FILE_NAME, WORK_DIR_NAME, manifestPathMatches, normalizeBookRel } from '../domain-rules.js'
import { projectDir } from './engine/paths.js'
import { readMeta } from './engine/store.js'
import {
  auditRoundsRowOf,
  chapterBlockedNow,
  readAuditBookLedger,
  unresolvedBookAuditIssues,
} from './chapter-audit-rounds.js'
import { chapterAuditReading } from './chapter-audit-reading.js'

/** 零值（老书／坏账／没有这本书）：每次现造，⛔ 不共享数组。 */
function emptyDeliveryReadings() {
  return { chaptersPassed: 0, issuesOpen: 0, chaptersBlocked: [], deliverables: [] }
}

/**
 * 一条清单声明在盘上有没有落到**至少一件**具体产物。
 *
 * 路径的形状（逐字／`{n}` 序号族／`目录/*` 目录族）一律问 `domain-rules` 的唯一匹配出口
 * `manifestPathMatches`，⛔ 不在这里另写一份「章文件名长什么样」的正则。
 *
 * @param {string} root 书夹根（绝对路径）
 * @param {unknown} declared 清单行的 `path`
 * @returns {boolean}
 */
function declaredArtifactPresent(root, declared) {
  const rel = normalizeBookRel(String(declared ?? ''))
  if (rel === '') return false
  if (rel.endsWith('/' + '*')) {
    const dir = join(root, rel.slice(0, -2))
    try {
      return readdirSync(dir).some((name) => !name.startsWith('.'))
    } catch {
      return false
    }
  }
  const slash = rel.lastIndexOf('/')
  const parentRel = slash === -1 ? '' : rel.slice(0, slash)
  let names = []
  try {
    names = readdirSync(parentRel === '' ? root : join(root, parentRel))
  } catch {
    return false
  }
  return names.some((name) => {
    if (name.startsWith('.')) return false
    return manifestPathMatches(rel, parentRel === '' ? name : `${parentRel}/${name}`)
  })
}

/**
 * 产物清单里 `deliverable === true` 的那几行 ＋ 盘上在不在。
 *
 * @param {string} root 书夹根
 * @returns {{role: string, path: string, exists: boolean}[]}
 */
function deliverableRows(root) {
  let manifest = null
  try {
    manifest = JSON.parse(readFileSync(join(root, WORK_DIR_NAME, MANIFEST_FILE_NAME), 'utf8'))
  } catch {
    return []
  }
  if (manifest === null || typeof manifest !== 'object' || !Array.isArray(manifest.rows)) return []
  const out = []
  for (const row of manifest.rows) {
    if (row === null || typeof row !== 'object' || row.deliverable !== true) continue
    const rel = typeof row.path === 'string' ? row.path : ''
    if (rel === '') continue
    out.push({
      role: typeof row.role === 'string' ? row.role : '',
      path: rel,
      exists: declaredArtifactPresent(root, rel),
    })
  }
  return out
}

/**
 * 交付四数：**从账本现算的唯一函数**（三处读点都从它取，⛔ 不各算一份）。
 *
 * @param {string} project 书号（书夹 id）
 * @returns {{chaptersPassed: number, issuesOpen: number,
 *            chaptersBlocked: {chapter: number, open: number}[],
 *            deliverables: {role: string, path: string, exists: boolean}[]}}
 */
export function deliveryReadings(project) {
  let meta = null
  let root = ''
  try {
    meta = readMeta(project)
    root = projectDir(project)
  } catch {
    // 没有这本书／书夹根不可用：四数一律零值（⛔ 不抛——它是渲染读数，不是闸门）。
    return emptyDeliveryReadings()
  }
  if (meta === null || typeof meta !== 'object') return emptyDeliveryReadings()

  const chapters = Array.isArray(meta.outline?.chapters) ? meta.outline.chapters.length : 0
  const readings = emptyDeliveryReadings()
  for (let n = 1; n <= chapters; n += 1) {
    const row = auditRoundsRowOf(meta, n)
    // 章那一半读**同一份读数**（与章闸／步清单／写队列／交付闸同一份）。
    // 账本读不出 ⇒ `blockingOpen` 按至少 1 条保守交出（⛔ 不折成 0：交付卡上的数会骗人）。
    const reading = chapterAuditReading(project, n, meta)
    const open = reading.blockingOpen
    readings.issuesOpen += open
    // blocked 的判据**不加第二份**：与 `chapterWriteQueue` 同一个 `chapterBlockedNow()`
    // （按「收敛循环」的额度判，⛔ 不直接读 `row.blocked`）。
    if (chapterBlockedNow(project, n, meta, row)) {
      readings.chaptersBlocked.push({ chapter: n, open })
      continue
    }
    // 「这一章通过了几章」＝ 审计那一层过没过，**现算**（⛔ 不读 `row.passed` 那个存下来的布尔）。
    if (reading.blocks === false) readings.chaptersPassed += 1
  }
  // 书级 lane（`工作区/audit-book/ledger.json`）：不入章账，但同样算「未处置」。
  readings.issuesOpen += unresolvedBookAuditIssues(readAuditBookLedger(project)).length
  readings.deliverables = deliverableRows(root)
  return readings
}
