/**
 * 文案目录的公开入口（界面层与后端共用同一份）。
 *
 * 数据与取文实现住 `src/copy/`；本文件只是根级薄门面，让 `src/ui/**` 能按仓规
 * 以 `../copy.js` 取文（不跨进 `src/` 的子目录、不引入任何服务端依赖）。
 * 服务端需要过程记录人话行映射时另从 `../copy/process-log.js` 取。
 */

export {
  COPY_ENTRIES,
  COPY_USES,
  copyEntry,
  copyText,
  hasCopy,
  copyKeys,
  copyEntriesByUse,
  copyEntriesByConcept,
  renderCopy,
  slotsOf,
} from './copy/index.js'
