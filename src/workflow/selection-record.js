/**
 * 选材记录（`工作区/选材.json`）的**只读侧**。
 *
 * 写侧只住 `engine.js` 的 `writeSelectionRecord()`（同目录暂存件 + 改名，原子落盘），
 * 放弃旧选材件走 `discardSelectionRecord()`（归档原语）。本模块不写盘、不删文件。
 *
 * ⚠️ 读不出来／不是 JSON 不当成「没有」：它是一条 problem（与「这份件不在场」是两件事）。
 * 缺件的那一句由 `selection-axis.selectionAxisProblems()` 按 `excerpt` 书是否必须这一份给出
 * （老书按整本读，缺件不触发任何判据）。
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { workDir } from './engine/paths.js'
import { SELECTION_RECORD_FILE_NAME, SELECTION_RECORD_REL } from './selection-axis.js'

/** 选材记录的绝对路径（`工作区/选材.json`）。 */
export function selectionRecordPath(projectId) {
  return join(workDir(projectId), SELECTION_RECORD_FILE_NAME)
}

/**
 * 读那份选材记录（只读；不在场也是一种如实的读数）。
 *
 * @param {string} projectId
 * @returns {{present: boolean, path: string, text: string|null, record: unknown, problems: string[]}}
 */
export function readSelectionRecord(projectId) {
  const path = selectionRecordPath(projectId)
  if (!existsSync(path)) {
    return { present: false, path, text: null, record: null, problems: [] }
  }
  let text = null
  try {
    text = readFileSync(path, 'utf8')
  } catch (error) {
    return {
      present: true, path, text: null, record: null,
      problems: [`读不出 \`${SELECTION_RECORD_REL}\`：${String(error instanceof Error ? error.message : error)}`],
    }
  }
  try {
    return { present: true, path, text, record: JSON.parse(text), problems: [] }
  } catch {
    return {
      present: true, path, text, record: null,
      problems: [`\`${SELECTION_RECORD_REL}\` 不是 JSON（这份件由机器落盘；改好它或重选一次）`],
    }
  }
}
