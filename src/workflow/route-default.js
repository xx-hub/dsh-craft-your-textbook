/**
 * 路线默认出口 · **一处真相**（ADR-0066）
 *
 * `meta.route` 只有 `human`（人读）／`blueprint`（教学蓝本）两个取值。缺这一格时，
 * 读侧一律落到 `DEFAULT_ROUTE`——今天是人读。⛔ 别在调用点再写 `?? 'blueprint'` 那类字面默认：
 * 那正是本模块收掉的东西（判据是 `test/test-route-default-human.mjs` 扫 `src/**`）。
 *
 * ⚠️ **显式值永远赢**：盘上写着 `blueprint` 的书照旧读成蓝本；本模块不迁移、不回写，
 * 只回答「谁都没写的时候落到哪」。
 * ⚠️ **枚举面比现实窄**：只认 `'blueprint'` 这一个显式值；其余（缺格、非字符串、老书里
 * 从未当过正名的 `'human-readable'`）都按「没写」处理，落 `DEFAULT_ROUTE`——这里不做翻译。
 *
 * @module workflow/route-default
 */

/** 默认路线：没写 `meta.route` 时读到的值。翻它等于翻产品默认（ADR-0066 决策 1）。 */
export const DEFAULT_ROUTE = 'human'

/**
 * `meta`（或任何带 `route` 的对象）的路线；没写／写了个不认识的值时给默认。
 *
 * @param {{route?: unknown}|null|undefined} meta
 * @returns {'human'|'blueprint'}
 */
export function routeOf(meta) {
  return meta?.route === 'blueprint' ? 'blueprint' : DEFAULT_ROUTE
}
