/**
 * 文海拾贝选材轴的**界面文案与站 2 选材控件**（ADR-0070 决策 2／8）。
 *
 * ## 文案的唯一出处
 *
 * 站 2 知识点图屏与站 1 AFK 预选共用这一份导出常量：组名、两档选项、选「文海拾贝」确认的标题／正文／
 * 两颗键、判簇中态那一行、结果态选中簇摘要与簇外标记、锁定后的只读行。⛔ 不在多个组件里
 * 各写一份字符串；⛔ `excerpt`／`full` 不当主文案；⛔ 屏上不出现「选材已锁定」。
 *
 * ## 边界（⛔ 不做什么）
 *
 * · 只渲染，不写盘：选材件由服务端机器落盘，选材开关的状态来自 `meta` 投影；
 * · ⛔ 不判「哪一簇才是精华」，只按 `工作区/选材.json` 的选中簇渲染图层；
 * · ⛔ 不提供逐点挑、不另弹第二个确认——确认只走站 2 既有确认卡。
 *
 * ## 我的枚举面比现实窄在哪里
 *
 *  · 选材档位只有 `full`／`excerpt` 两档（与 `FORM_SELECTION_VALUES` 同值；界面只按
 *    `meta.selection === 'excerpt'` 认，非法存量值按整本展示，与读侧 `selectionOf` 同口径）；
 *  · 图层只认 `meta.selectionRecord` 里**校验通过**的那一份（服务端投影已过滤）；成员匹配按
 *    归一化后的 `title`，与覆盖闸门同一把尺子（`normalizeKnowledgePointTitle`）。
 */
import { TOKENS } from "./tokens.js";
import { createElement, useEffect, useState } from 'react'
import { S } from './styles.js'

/** 机器取值（⛔ 不上主文案；只作内部比较与服务端载荷）。 */
export const SELECTION_AXIS_VALUES = Object.freeze({ full: 'full', excerpt: 'excerpt' })

/** 选材这一组的组名（站 2 与 AFK 预选共用）。 */
export const SELECTION_AXIS_GROUP_LABEL = '选材'
/** 两档选项的可见文案（站 2 的写法逐字）。 */
export const SELECTION_AXIS_FULL_LABEL = '整本'
export const SELECTION_AXIS_EXCERPT_LABEL = '文海拾贝（只造一章）'
/** AFK 预选那一项沿用短名，旁边一句人话。 */
export const SELECTION_AXIS_EXCERPT_SHORT_LABEL = '文海拾贝'
export const SELECTION_AXIS_EXCERPT_NOTE = 'AI 挑一簇，只造一章'

/** 选了文海拾贝之后、选项下面那一句人话（ADR-0070 决策 8 逐字）。 */
export const SELECTION_AXIS_EXCERPT_EXPLAINER = 'AI 会从这些知识点里挑出最值得讲的一簇，只造一章；其余知识点不写进书。'

/** 选「文海拾贝」时同屏确认那一次（ADR-0070 决策 8 逐字）。 */
export const SELECTION_AXIS_CONFIRM_TITLE = '只造精华？'
export const SELECTION_AXIS_CONFIRM_OK_LABEL = '确认，开始挑精华'
export const SELECTION_AXIS_CONFIRM_CANCEL_LABEL = '先不'

/**
 * 同屏确认正文；N＝当前知识点数。
 * @param {number} count 当前知识点数
 * @returns {string}
 */
export function selectionAxisConfirmBody(count) {
  return `AI 会从 ${count} 个知识点里挑出一簇最值得讲的，只造一章；簇外知识点不进书。挑完你还能在这一屏退回或改回整本。`
}

/** 判簇中态那一行（选材开关同时禁用）。 */
export const SELECTION_AXIS_PICKING_LABEL = '正在从知识点里挑精华…'

/** 结果态：簇外知识点在图上／清单上的标记（只渲染，⛔ 不写人的剔除件）。 */
export const SELECTION_AXIS_OUTSIDE_LABEL = '不造进书里'

/**
 * 结果态选中簇摘要那一行（分数另放次要位置，⛔ 不拿分数当主文案）。
 * @param {{name?: string, count?: number, reason?: string}} input
 * @returns {string}
 */
export function selectionAxisSelectedLine({ name = '', count = 0, reason = '' } = {}) {
  return `已选「${name}」（${count} 个知识点）：${reason}`
}

/** 站 2 确认后的只读行（该屏与下游状态共用同一串）。 */
export const SELECTION_AXIS_READONLY_LINE = '选材：文海拾贝（只造一章）'

/** 判簇失败时明说失败，并给出重试／切回整本两个出口（⛔ 不静默改回整本）。 */
export const SELECTION_AXIS_FAILURE_LABEL = '挑精华没成功：可以再试一次，或切回整本。'
export const SELECTION_AXIS_RETRY_LABEL = '再试一次'
export const SELECTION_AXIS_SWITCH_FULL_LABEL = '切回整本'

/** 站 2 的两项（选项清单只此一份；⛔ 测试或组件另抄一份）。 */
export const SELECTION_AXIS_OPTIONS = Object.freeze([
  Object.freeze({ id: SELECTION_AXIS_VALUES.full, label: SELECTION_AXIS_FULL_LABEL }),
  Object.freeze({ id: SELECTION_AXIS_VALUES.excerpt, label: SELECTION_AXIS_EXCERPT_LABEL }),
])

/**
 * 书的选材模式（缺键／非法存量值按整本读，与服务端 `selectionOf` 同一口径）。
 * @param {object|null|undefined} meta
 * @returns {'full'|'excerpt'}
 */
export function selectionAxisModeOf(meta) {
  return meta?.selection === SELECTION_AXIS_VALUES.excerpt
    ? SELECTION_AXIS_VALUES.excerpt
    : SELECTION_AXIS_VALUES.full
}

/** 站 2 确认后且选材为文海拾贝（只读行的显示条件）。 */
export function selectionAxisLockedExcerpt(meta) {
  return selectionAxisModeOf(meta) === SELECTION_AXIS_VALUES.excerpt && meta?.exploreConfirmed === true
}

/** 只读行那一串（不是锁定条件时回 `null`，⛔ 不印一句假话）。 */
export function selectionAxisStatusLine(meta) {
  return selectionAxisLockedExcerpt(meta) ? SELECTION_AXIS_READONLY_LINE : null
}

/**
 * 从选材记录里取出被选中的簇。
 * @param {unknown} record
 * @returns {object|null}
 */
export function selectionAxisSelectedCluster(record) {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return null
  if (!Array.isArray(record.clusters)) return null
  const cluster = record.clusters.find((row) => row !== null && typeof row === 'object' && row.id === record.selectedCluster)
  return cluster ?? null
}

/** 选材记录里被选中簇的成员 title 列表（原样；归一化由读者按同一把尺子做）。 */
export function selectionAxisSelectedMembers(record) {
  const cluster = selectionAxisSelectedCluster(record)
  return Array.isArray(cluster?.members)
    ? cluster.members.filter((title) => typeof title === 'string' && title.trim() !== '')
    : []
}

/**
 * 站 2 的选材组：两档单选 ＋ 同屏确认 ＋ 判簇中态／失败态 ＋ 结果态摘要 ＋ 锁定后只读行。
 *
 * ⚠️ 选中态与落盘是两回事：真正的选材模式写在 `meta.selection`、选材件由服务端机器落盘；
 * 本组件只把用户的选择经 `onSelectionChange(selection)` 递回壳（壳转成 `graph-opinion`）。
 *
 * @param {object} props
 * @param {object|null|undefined} props.meta 书状态投影（读 `selection`／`selectionRecord`／`exploreConfirmed`）
 * @param {number} props.knowledgePointCount 当前知识点数（确认文案里的 N）
 * @param {(selection: 'full'|'excerpt') => boolean|Promise<boolean>} [props.onSelectionChange]
 */
export function SelectionAxisPanel(props) {
  const { meta, knowledgePointCount = 0, onSelectionChange } = props
  const mode = selectionAxisModeOf(meta)
  const locked = meta?.exploreConfirmed === true
  const record = mode === SELECTION_AXIS_VALUES.excerpt && meta?.selectionRecord !== undefined
    ? meta.selectionRecord
    : null
  const selectedCluster = selectionAxisSelectedCluster(record)
  const [confirming, setConfirming] = useState(false)
  const [pending, setPending] = useState(false)
  const [localAwaiting, setLocalAwaiting] = useState(false)
  const [failure, setFailure] = useState(false)

  useEffect(() => {
    if (mode === SELECTION_AXIS_VALUES.excerpt) setLocalAwaiting(false)
  }, [mode])
  useEffect(() => {
    if (record !== null || locked) {
      setLocalAwaiting(false)
      setFailure(false)
    }
  }, [record, locked])

  const serverPicking = mode === SELECTION_AXIS_VALUES.excerpt && !locked && record === null && selectedCluster === null
  const picking = !failure && (serverPicking || pending || localAwaiting)

  const startPick = () => {
    if (locked) return
    setConfirming(false)
    setFailure(false)
    setPending(true)
    let answer = false
    try {
      answer = typeof onSelectionChange === 'function' ? onSelectionChange(SELECTION_AXIS_VALUES.excerpt) : false
    } catch {
      answer = false
    }
    Promise.resolve(answer)
      .then((ok) => {
        setPending(false)
        if (ok === true) setLocalAwaiting(true)
        else setFailure(true)
      })
      .catch(() => {
        setPending(false)
        setFailure(true)
      })
  }

  const switchToFull = () => {
    if (locked) return
    setConfirming(false)
    setFailure(false)
    setLocalAwaiting(false)
    setPending(false)
    if (typeof onSelectionChange !== 'function') {
      setFailure(true)
      return
    }
    let answer = false
    try {
      answer = onSelectionChange(SELECTION_AXIS_VALUES.full)
    } catch {
      answer = false
    }
    Promise.resolve(answer)
      .then((ok) => { if (ok !== true) setFailure(true) })
      .catch(() => setFailure(true))
  }

  const onPick = (id) => {
    if (locked || picking) return
    if (id === SELECTION_AXIS_VALUES.excerpt) {
      setFailure(false)
      setConfirming(true)
      return
    }
    setConfirming(false)
    if (mode === SELECTION_AXIS_VALUES.excerpt || failure) switchToFull()
    else setFailure(false)
  }

  // 锁定且整本：不给再改的入口，也不硬造一行主文案。
  if (locked && mode !== SELECTION_AXIS_VALUES.excerpt) return null

  const blocked = locked || pending || picking
  const summary = selectedCluster === null
    ? null
    : createElement(
        'div',
        {
          style: { margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[2]}px`, fontSize: TOKENS.type.meta },
          'data-selection-axis-selected': '1',
        },
        createElement(
          'span',
          { 'data-selection-axis-main': '1' },
          selectionAxisSelectedLine({
            name: typeof selectedCluster.name === 'string' ? selectedCluster.name : '',
            count: Array.isArray(selectedCluster.members) ? selectedCluster.members.length : 0,
            reason: typeof selectedCluster.reason === 'string' ? selectedCluster.reason : '',
          }),
        ),
        typeof selectedCluster.score === 'number' && Number.isFinite(selectedCluster.score)
          ? createElement(
              'span',
              {
                style: { marginLeft: TOKENS.space[6], fontSize: TOKENS.type.caption, opacity: TOKENS.opacity.subtle },
                'data-selection-axis-score': '1',
              },
              `分值 ${selectedCluster.score}`,
            )
          : null,
      )

  if (locked) {
    return createElement(
      'div',
      { style: { margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[8]}px` }, 'data-selection-axis': 'locked' },
      createElement(
        'div',
        {
          style: { fontSize: TOKENS.type.meta, fontWeight: TOKENS.weight.semibold },
          'data-selection-axis-readonly': '1',
        },
        SELECTION_AXIS_READONLY_LINE,
      ),
      summary,
    )
  }

  const excerptChecked = confirming || mode === SELECTION_AXIS_VALUES.excerpt || localAwaiting
  const radioRow = SELECTION_AXIS_OPTIONS.map((option) => {
    const checked = option.id === SELECTION_AXIS_VALUES.excerpt
      ? excerptChecked
      : !excerptChecked
    const disabled = blocked
    return createElement(
      'label',
      {
        key: option.id,
        style: {
          display: 'inline-flex', alignItems: 'center', gap: TOKENS.space[4], fontSize: TOKENS.type.meta,
          opacity: disabled ? TOKENS.opacity.subtle : TOKENS.opacity.full,
          cursor: disabled ? 'not-allowed' : 'pointer',
        },
      },
      createElement('input', {
        type: 'radio',
        name: 'textbook-selection-axis',
        value: option.id,
        checked,
        disabled,
        style: { margin: 0 },
        onChange: () => onPick(option.id),
        "data-wb": "check",
      }),
      ` ${option.label}`,
    )
  })

  return createElement(
    'div',
    {
      style: { margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[8]}px` },
      'data-selection-axis-group': '1',
    },
    createElement(
      'div',
      { style: { display: 'flex', flexWrap: 'wrap', alignItems: 'baseline', gap: `${TOKENS.space[6]}px ${TOKENS.space[12]}px` } },
      createElement(
        'span',
        { style: { fontSize: TOKENS.type.meta, fontWeight: TOKENS.weight.semibold, opacity: TOKENS.opacity.strong } },
        SELECTION_AXIS_GROUP_LABEL,
      ),
      ...radioRow,
    ),
    confirming || (mode === SELECTION_AXIS_VALUES.excerpt && selectedCluster === null)
      ? createElement(
          'div',
          { style: { margin: `${TOKENS.space[4]}px 0 0`, fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.strong }, 'data-selection-axis-explainer': '1' },
          SELECTION_AXIS_EXCERPT_EXPLAINER,
        )
      : null,
    confirming
      ? createElement(
          'div',
          {
            style: {
              ...S.subCard,
              margin: `${TOKENS.space[6]}px 0 0`,
              padding: `${TOKENS.space[8]}px ${TOKENS.space[10]}px`,
              fontSize: TOKENS.type.meta,
            },
            'data-selection-axis-confirm': '1',
          },
          createElement('div', { style: { fontWeight: TOKENS.weight.semibold } }, SELECTION_AXIS_CONFIRM_TITLE),
          createElement(
            'p',
            { style: { margin: `${TOKENS.space[4]}px 0 ${TOKENS.space[8]}px` } },
            selectionAxisConfirmBody(Number.isSafeInteger(knowledgePointCount) ? knowledgePointCount : 0),
          ),
          createElement(
            'div',
            { style: { display: 'flex', gap: TOKENS.space[8], flexWrap: 'wrap' } },
            createElement(
              'button',
              {
                type: 'button',
                'data-selection-axis-confirm-button': 'ok',
                disabled: false,
                style: S.ghostBtn(false),
                onClick: startPick,
                "data-wb": "btn-secondary",
              },
              SELECTION_AXIS_CONFIRM_OK_LABEL,
            ),
            createElement(
              'button',
              {
                type: 'button',
                'data-selection-axis-confirm-button': 'cancel',
                disabled: false,
                style: S.smallLink,
                onClick: () => setConfirming(false),
                "data-wb": "link",
              },
              SELECTION_AXIS_CONFIRM_CANCEL_LABEL,
            ),
          ),
        )
      : null,
    picking
      ? createElement(
          'div',
          { style: { margin: `${TOKENS.space[4]}px 0 0`, fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.strong }, 'data-selection-axis-picking': '1' },
          SELECTION_AXIS_PICKING_LABEL,
        )
      : null,
    failure
      ? createElement(
          'div',
          { style: { margin: `${TOKENS.space[4]}px 0 0`, fontSize: TOKENS.type.meta }, 'data-selection-axis-failure': '1' },
          createElement('div', { style: { color: 'var(--wb-color-error)' } }, SELECTION_AXIS_FAILURE_LABEL),
          createElement(
            'div',
            { style: { display: 'flex', gap: TOKENS.space[8], marginTop: TOKENS.space[4] } },
            createElement(
              'button',
              {
                type: 'button',
                'data-selection-axis-action': 'retry',
                disabled: false,
                style: S.smallLink,
                onClick: startPick,
                "data-wb": "link",
              },
              SELECTION_AXIS_RETRY_LABEL,
            ),
            createElement(
              'button',
              {
                type: 'button',
                'data-selection-axis-action': 'switch-full',
                disabled: false,
                style: S.smallLink,
                onClick: switchToFull,
                "data-wb": "link",
              },
              SELECTION_AXIS_SWITCH_FULL_LABEL,
            ),
          ),
        )
      : null,
    summary,
  )
}

/**
 * 下游状态里那一行只读选材（站 2 确认后的下游屏共用；没有时回 `null`）。
 * @param {{meta?: object|null}} props
 */
export function SelectionAxisStatusLine({ meta }) {
  const line = selectionAxisStatusLine(meta)
  if (line === null) return null
  return createElement(
    'div',
    {
      style: { fontSize: TOKENS.type.meta, opacity: TOKENS.opacity.muted, marginTop: TOKENS.space[2] },
      'data-selection-axis-status': '1',
    },
    line,
  )
}
