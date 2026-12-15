/**
 * 语料 frontmatter 的唯一解析处（ADR-0060 决策 2）。
 *
 * 语料 md 的顶部可以带一段 `---` 围栏，给技能条目提供 `name`／`description`／两个调用开关。
 * **正文仍是围栏之后的部分**：机器读语料时必须先过这里，⛔ 不许各自写一份正则。
 *
 * 只认 `key: value` 单行（值可带成对引号）与 `true`／`false`——头部由本仓手写，
 * ⛔ 不引 YAML 依赖。
 */

const FRONTMATTER_RE = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/**
 * @param {string} text 整份文件
 * @returns {{meta: Record<string, string|boolean>, body: string}}
 */
export function splitFrontmatter(text) {
  const m = FRONTMATTER_RE.exec(text)
  if (m === null) return { meta: {}, body: text }
  /** @type {Record<string, string|boolean>} */
  const meta = {}
  for (const line of m[1].split(/\r?\n/)) {
    const at = line.indexOf(':')
    if (at < 0) continue
    const key = line.slice(0, at).trim()
    if (key === '') continue
    let value = line.slice(at + 1).trim()
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1)
    }
    if (value === 'true') meta[key] = true
    else if (value === 'false') meta[key] = false
    else meta[key] = value
  }
  return { meta, body: text.slice(m[0].length) }
}

/** 去掉最顶部 frontmatter，只留正文。 */
export function stripFrontmatter(text) {
  return splitFrontmatter(text).body
}
