/**
 * 站 7（`outline`）交办里的「按图排序的起草建议」——**完整清单落工作区文件**，交办只带指针。
 *
 * 背景：真实 400 知识点书把 `knowledgeOrderFromCoverage()` 的
 * 400 条编号标题内联进 `task`（约 14 KB），加上其余交办段后撞 `BRIEF_INSTRUCTION_MAX_CHARS=8192`
 * 被拒发（`stage-brief outline` 500）。⇒ 一律（⛔ 不设规模阈值分叉）把完整清单落到
 * `工作区/outline-order.md`，交办只留**条数、排序口径与必读该文件的指针**。
 *
 * ## 边界
 *
 * · **做**：按当前图与 `outline` **现算**一次排序，把完整清单（`ok`）或不排序的原因（非 `ok`）
 *   **覆盖写**进 `工作区/outline-order.md`；渲染标题行只在这里一份（⛔ 交办与文件不各写一份）。
 * · **不做**：⛔ 不排序（排序本体住 `knowledge-order.js`）；⛔ 不改图／`outline`／meta；
 *   ⛔ 不判断主笔有没有读文件（真机层）；⛔ 不写别的阶段（只在站 7 派单那一跳调用）。
 *
 * ## 写点
 *
 * 与终检汇总件同一条口径：`buildStageBrief()` 是**纯读**（`test-brief-doc-closure.mjs` 钉着
 * 「读函数不写盘」），所以写盘发生在 `actions/chapters.js` 的 `case 'stage-brief'` 调用方——
 * 每次主 AI 领站 7 任务都重新现算并覆盖，盘上不会留着上一次的陈旧清单。
 *
 * @module workflow/outline-order-file
 */
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

import { workDir } from './engine/paths.js'
import { peekMeta } from './engine/store.js'
import { readCoverageCollection } from './knowledge-map-exclusions.js'
import { knowledgeOrderFromCoverage } from './knowledge-order.js'

/** 工作区里的文件名（基名）。 */
export const OUTLINE_ORDER_FILE_NAME = 'outline-order.md'

/** 交办指针里逐字写的书夹相对路径（规范形状；⛔ 调用点不手写第二份）。 */
export const OUTLINE_ORDER_REL = `工作区/${OUTLINE_ORDER_FILE_NAME}`

/**
 * 排序结果 → 编号标题行（唯一渲染点）。`name` 缺省退回 `key`（与旧内联清单同口径）。
 *
 * @param {{order?: string[]}} ordered `knowledgeOrderFromCoverage()` 的 `ok` 结果
 * @param {Iterable<[string, string]>} nameOf `card.key → card.name` 映射
 * @returns {string[]}
 */
export function outlineOrderTitleLines(ordered, nameOf) {
  const names = nameOf instanceof Map ? nameOf : new Map(nameOf)
  const order = Array.isArray(ordered?.order) ? ordered.order : []
  return order.map((key, index) => `${index + 1}. ${names.get(key) ?? key}`)
}

/** `readCoverageCollection()` → `card.key → card.name` 的唯一映射（缺失／空 name 退回 key）。 */
function outlineOrderNameMapOf(collection) {
  const cards = Array.isArray(collection?.cards) ? collection.cards : []
  return new Map(cards.map((card) => [card?.key, card?.name ?? card?.key]))
}

/**
 * 工作区文件正文（纯函数，确定性；同一份图与 outline 两次调用逐字相等）。
 *
 * @param {object|null} ordered `knowledgeOrderFromCoverage()` 的返回
 * @param {{cards?: unknown[]}} collection `readCoverageCollection()` 的返回
 * @returns {string}
 */
export function renderOutlineOrderFile(ordered, collection) {
  const head = '# 按图排序的起草建议\n\n'
  if (ordered.status === 'ok') {
    const lines = outlineOrderTitleLines(ordered, outlineOrderNameMapOf(collection))
    return `${head}按 \`prereq\` 边算出的先后，共 ${lines.length} 条（排序口径：只按 \`prereq\` 边做拓扑排序，`
      + '同层按 `card.key` 字典序；⛔ 不是章序、⛔ 不是段边界；纯标题，供起草时参考）。\n\n'
      + `${lines.join('\n')}\n`
  }
  let reason = '图不可排序'
  if (ordered.status === 'cycle') {
    reason = `图里有环（${ordered.cycleMembers.join('、')}），这一次不按图排序`
  } else if (ordered.status === 'empty') {
    reason = '卡表里没有带非空 `key` 的卡，这一次不按图排序'
  } else {
    const named = ordered.readings?.unknownEndpoints?.length > 0
      ? ordered.readings.unknownEndpoints.join('、')
      : '缺一端的边'
    reason = `图里有 ${ordered.readings?.unresolvedEdges ?? 0} 条 \`prereq\` 边的端点不在卡表里（${named}），这一次不按图排序`
  }
  return `${head}本次没有可读的有序清单：${reason}。\n`
}

/**
 * 现算并**覆盖写**站 7 的交办清单文件（站 7 派单那一跳显式调；⛔ 不在读函数里调）。
 *
 * 没有图（`knowledgeOrderFromCoverage()` 返回 `null`）⇒ 不写（交办里也整段不加）。
 *
 * @param {string} projectId
 * @returns {{status: string, count: number, path: string}|null}
 */
export function refreshOutlineOrderFile(projectId) {
  const meta = peekMeta(projectId)
  const collection = readCoverageCollection(projectId)
  const ordered = knowledgeOrderFromCoverage(collection, meta?.outline?.chapters ?? null)
  if (ordered === null) return null
  const dir = workDir(projectId)
  mkdirSync(dir, { recursive: true })
  const abs = join(dir, OUTLINE_ORDER_FILE_NAME)
  writeFileSync(abs, renderOutlineOrderFile(ordered, collection), 'utf8')
  return {
    status: ordered.status,
    count: ordered.status === 'ok' ? ordered.order.length : 0,
    path: OUTLINE_ORDER_REL,
  }
}
