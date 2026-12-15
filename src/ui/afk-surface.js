/**
 * AFK 的**界面那一半**（口径的权威出处＝`ADR-0049` 决策 7／10／12／14；落地 commit e5fb9bdb 与
 * `.scratch/afk/spec.md` 决定 1／6／7）。
 *
 * ## 它管三块屏上的东西 ＋ 一条自动暂停
 *
 * 1. **上传卡里那一档开关**（版式已定 B：材料声明勾选的正下方、上传键之前）；
 * 2. **运行中顶上那条常驻**（说清「全程自动 · 第 N 个确认点（共 11 个）· 正在做什么」＋ 一颗「暂停并接手」）；
 * 3. **每站卡上那一行留痕**（「这一步是自动跑的，机器检查过了」／「没人实质判过、记成未验」——
 *    两种⛔ 不许长得一样）。
 *
 * ⚠️ **第 4 件（写意见即自动暂停）分住两处**：**判定与落账**在 `src/workflow/afk-stop.js` 的
 * `pauseAfkOnUserVoice`（服务端才写得了 `meta.afk` 与账本），三条意见通路的接线在
 * `actions/collab-signals.js`／`actions/chapters.js` 的三个 case 里——本文件**只管屏上那一半**，
 * ⛔ 不在界面层写状态。
 *
 * ## ⛔ 屏上不出现「AFK」这个缩写（ADR 决策 14）
 *
 * 代码与账本用 `afk`；界面上说人话。本文件里所有**上屏的字符串**都不含那个缩写，
 * 而判据（`test/test-afk-surface.mjs`）用同一套避免词扫法 ＋ 一条额外的 `/AFK/` 断言钉住它。
 *
 * ## ⚠️ 我的枚举面比现实窄在哪里（`AGENTS.md` 当时的纪律）
 *
 * · 站号 → 屏上那一段话**只到「第 N 站 · 主题」这一层**：`afkStationLabel` 的主题名按
 *   `decision-record.js` 的站表派生，⛔ 不在这里另立一份站名表（那是第二处真相）。
 * · 「正在做什么」那一格**不猜**：它只印站名（服务端已经把「第几站」算出来了，
 *   `stationOf` 是唯一算法）。真书上「正在做什么」是 AI 交办件的阶段名，那一格归状态条，
 *   ⛔ 本文件不替它编一句。
 * · 停下来的红版：本文件只渲染「停在第几站 ＋ 为什么（人话）」；`offReason` 的原文
 *   ⛔ 不上屏（它是机器账，见对应处的投影口径）。
 */
import { createElement, useEffect, useState } from 'react'
// 禁用态的可视化只走这个出口（判据 `test-disabled-visual.mjs` 逐处断「style 里那第二个实参
// 与 `disabled:` 的值逐字同一个表达式」）。
import { S } from './styles.js'

/**
 * 上传卡里那**一句复选框标签**（2026-12-10 定稿；维护者逐字给的那句）。
 *
 * 旧的两个 radio（「每个要拍板的地方都问我」／「不用问我……」）与标题「上传之后，要你在场吗？」
 * 同批退役：勾上**本身就是**「让工作台自己跑到交付」的表态，⛔ 不再问第二遍。
 * （`ADR-0049` 决策 14：屏上⛔ 不出现那个三字母缩写；本文件里也⛔ 不出现「站」「闸」那类机器词。）
 */
export const AFK_SWITCH_LABEL = '当你完全明白这会发生什么时，可以勾选此处让工作台自行运行到交付'

/** 展开区三组的组名（屏上用**体裁**——`docs/context/模式与宿主.md` 的 `_Avoid_` 明写）。 */
export const AFK_PRESET_GROUP_LABELS = Object.freeze({ form: '体裁', selection: '选材', route: '路线' })

/** 「不选体式」那一档的字与它的一句意思（机器值＝整格不写 `values.form`）。 */
export const AFK_PRESET_NO_FORM_LABEL = '不选体式'
export const AFK_PRESET_NO_FORM_NOTE = '章内板块按写作规范自己写'

/** 选材两档：今天只有「整本」合法；「文海拾贝」灰着并注明「还没开放」（选材产品面还没打通）。 */
export const AFK_PRESET_SELECTION_OPTIONS = Object.freeze([
  { id: 'full', label: '整本' },
  { id: 'excerpt', label: '文海拾贝', disabled: true, badge: '还没开放' },
])

/** 路线两档（`meta.route` 的两个生产取值）。默认「人读」（`ADR-0066`）。 */
export const AFK_PRESET_ROUTE_OPTIONS = Object.freeze([
  { id: 'human', label: '人读' },
  { id: 'blueprint', label: '只让 AI 老师带着学' },
])

/** 路线机器值 → 屏上那几个字（站卡那行与展开区**同一份**，⛔ 不各写一遍）。 */
export const AFK_PRESET_ROUTE_LABELS = Object.freeze({ human: '人读', blueprint: '只让 AI 老师带着学' })

/** 体裁不支持「只让 AI 老师带着学」时，灰掉那颗单选并给这一句理由（spec 决定 2）。 */
export const AFK_PRESET_UNSUPPORTED_ROUTE_NOTE = '这套骨架只支持人读'

/** 展开区底部那句「没勾的轴谁来拍」（原型 A 版那一句，逐字）。 */
export const AFK_PRESET_AUTO_TIP = '没勾的轴由机器按材料代拍；勾了的按你选的跑，做不到会停下来说冲突。'

/** 展开区默认值：路线人读、选材整本、体裁不选（⛔ 不替用户挑一份骨架）。 */
export const AFK_PRESET_DEFAULT_ROUTE = 'human'
export const AFK_PRESET_DEFAULT_SELECTION = 'full'

/**
 * 开关那一档的三句**后果**（要兑现的三件事，照 ADR 决策 7／8 与 spec 的「已知代价」）：
 * 没转成的材料会被自动跳过、造完直接交付（撤不回）、中途写意见会自动停。
 */
export const AFK_SWITCH_CONSEQUENCES = Object.freeze([
  '材料里没转成的那几份会被自动跳过（原件还留在书的目录里）。',
  '书造完会直接交付——交付那一下撤不回来。',
  '中途你写下反对或要改方向的意见，这里就不再替你拍板、交回给你；只是批准或委托则照旧自动跑。',
])

/** 顶上那条常驻的**开头**（`全程自动 · 第 N 个确认点（共 11 个）` 那半句由 `afkRibbonText` 拼）。 */
export const AFK_RIBBON_LEAD = '全程自动'

/** 「暂停并接手」那颗键的字（＝关 AFK，⛔ 不是 `pause`——那是暂停主 AI 的另一件事）。 */
export const AFK_RIBBON_STOP_LABEL = '⏸ 暂停并接手'

/** 重开那颗键的字（停了之后才出现）。 */
export const AFK_RIBBON_RESUME_LABEL = '▶ 继续自动跑'

/**
 * 预选落实那一行：`🤖 这一步按你预选的落实：体裁＝学习讲义 · 路线＝人读`。
 *
 * 三个来源都是**服务端给的**：`preset.values`（站 1 勾的那三组）＋ `forms`（`meta.formsCatalog`
 * 下发的体式目录）。显示名只认目录里的 `label`（H1 的显示名），⛔ 这里不拼第二份体式名表；
 * 目录里查不到（老投影／夹具）时回落成「已选体裁」，⛔ 不把机器 slug 印上屏。
 *
 * @param {{values: {route?: string, form?: string, selection?: string}}|null|undefined} preset
 * @param {{id: string, label: string}[]|null} [forms] `meta.formsCatalog`
 * @returns {string}
 */
export function afkPresetLine(preset, forms = null) {
  const values = preset !== null && typeof preset === 'object' && typeof preset.values === 'object' ? preset.values : null
  if (values === null) return '🤖 这一步按你预选的落实。'
  const form = typeof values.form === 'string' && values.form !== '' ? values.form : null
  const matched = form === null ? null : (Array.isArray(forms) ? forms.find((one) => one?.id === form) : null)
  const formLabel = form === null ? AFK_PRESET_NO_FORM_LABEL : (typeof matched?.label === 'string' && matched.label !== '' ? matched.label : '已选体裁')
  const routeLabel = typeof values.route === 'string' ? AFK_PRESET_ROUTE_LABELS[values.route] : ''
  const parts = [`体裁＝${formLabel}`]
  if (typeof routeLabel === 'string' && routeLabel !== '') parts.push(`路线＝${routeLabel}`)
  return `🤖 这一步按你预选的落实：${parts.join(' · ')}`
}

/**
 * 每站卡上那一行——**三种落法必须长得不一样**（判据 4 的全部重点是这一条）。
 *
 * ⚠️ `skipReason` 是账本取值（`afk`／`afk-no-judge`／`afk-preset`），**判据与生产共用这一份映射**：
 * 机器检查过了的站说「机器检查过了」，记未验的站说「没人实质判过、记成未验」，
 * 按站 1 预选落实的站说「按你预选的落实」并点名体裁与路线。
 *
 * @param {{autoSkipped: boolean, skipReason: string, preset?: object}|null} record `stationDecisions[站号]` 那一格
 * @param {{id: string, label: string}[]|null} [forms] `meta.formsCatalog`（只有预选那一行用得上）
 * @returns {string|null} 该印的那一行；这一步不是自动跑的 ⇒ `null`（⛔ 不印一行「人拍的」）
 */
export function afkStationLine(record, forms = null) {
  if (record === null || typeof record !== 'object') return null
  if (record.autoSkipped !== true) return null
  const reason = typeof record.skipReason === 'string' ? record.skipReason : ''
  if (reason === 'afk') return '🤖 这一步是自动跑的：机器检查过了才往下走。'
  if (reason === 'afk-no-judge') return '🤖 这一步是自动跑的，但它没人实质判过——记成「未验」，交付清单里逐条列着。'
  if (reason === 'afk-preset') return afkPresetLine(record.preset, forms)
  return null
}

/**
 * 顶上那条的正文：`🤖 全程自动 · 第 N 个确认点（共 11 个）· 正在做「<确认点>」`。
 *
 * ⚠️ 站名从 `stationOf` 那一份派生（调用方传进来），⛔ 本文件不自己算站号、也不编主题名。
 *
 * @param {{station: number|null, stationName: string|null, stopped?: boolean}} input
 * @returns {string}
 */
export function afkRibbonText({ station = null, stationName = null, stopped = false } = {}) {
  if (stopped === true) {
    const where = Number.isSafeInteger(Number(station)) && Number(station) >= 1 ? `第 ${Number(station)} 个确认点` : '当前这一步'
    return `⏸ 不再替你拍板（${where}）`
  }
  const no = Number.isSafeInteger(Number(station)) && Number(station) >= 1 ? Number(station) : null
  const head = no === null ? `🤖 ${AFK_RIBBON_LEAD}` : `🤖 ${AFK_RIBBON_LEAD} · 第 ${no} 个确认点（共 11 个）`
  const name = typeof stationName === 'string' && stationName.trim() !== '' ? stationName.trim() : ''
  return name === '' ? head : `${head} · 正在做「${name}」`
}

/**
 * 停下来的红版那**一句人话**（为什么停）。⛔ 不用 `offReason` 的原文（那是机器账：
 * `afk-stop:<…>`），这里按**停的档位**给一句用户能照做的事。
 *
 * @param {string} reason 机器那一格（`offReason`）
 * @returns {string}
 */
export function afkStoppedSentence(reason) {
  const raw = typeof reason === 'string' ? reason : ''
  if (raw.includes('一份材料都没转成')) return '一份材料都没转成：把材料补齐（或删掉那份）之后，再打开自动跑。'
  if (raw.includes('次没过')) return '同一处连续两次没过：书停在那一步等你，你可以自己拍，也可以改完再打开自动跑。'
  if (raw.includes('交付那一刻')) return '交付前机器当场重算没通过：把没过的那几项修好，再回来认可。'
  if (raw.includes('没有进展')) return '这一步催过之后仍然没有进展：请在对话里让它继续，或自己在这一步拍板。'
  // 用户开口造成的停手（`user-voice:*`）：说的不是「停下来了」，而是**不再替你拍板**＋半成品在哪。
  if (raw.includes('user-voice')) {
    return '你开口之后这里不再替你拍板：之后的确认点交回给你；写了一半的分片留在书里的 工作区/分片/，要不要重做由你决定。'
  }
  return '这里已经不再替你拍板：之后的确认点交回给你；要接着自动跑，再打开一次即可。'
}

/**
 * 上传卡里那一档——**在不在由调用方判**（`afkSwitchVisible(meta)`），本块只管画。
 *
 * 🔴 `meta.afk` 缺省时**按关渲染**（复选框不勾、展开区不出）。
 * 新书建出来时盘上**没有 `afk` 格**（`book-create` 默认不写，`afkCreateField` 只认 `{on:true}`），
 * 所以这一块**不能**再拿「有没有那一格」当自己的可见条件——那会把唯一入口对新书整块关掉。
 *
 * 形状（2026-12-10 原型 A 版定稿）：一句复选框；勾上后在它**下面就地展开**三组
 * （体裁／选材／路线，每轴单选，⛔ 不弹窗、⛔ 不遮内容）；选中哪个体裁，下面跟一句
 * 「已选「X」：<它的意思>」；三句后果留在展开区下面，**没勾时不出现**。
 *
 * ⚠️ 预览与选中态是**本组件的局部态**；真正的落盘只走 `onToggle(next, preset)` 那一跳
 * （壳转成 `book-set-afk {on, preset}`）——⛔ 界面层不写 meta（spec 决定 3 第 6 条）。
 *
 * @param {object} props
 * @param {{on: boolean, preset?: object}|null} props.afk 服务端投影那一格（缺省 `null` ⇒ 关）
 * @param {{values: {route?: string, form?: string, selection?: string}}|null} [props.preset] 预选现状
 *   （`meta.afkPreset`；没预选过 ⇒ `null`）
 * @param {{id: string, label: string, lead: string, supports: {route: string[], selection: string[]}}[]} [props.forms]
 *   体式目录（`meta.formsCatalog`；⛔ 界面不自己拼支持矩阵）
 * @param {boolean} props.disabled 上传那颗键忙／灰着时，这一档也按不动
 * @param {(on: boolean, preset?: {route: string, selection: string, form?: string}) => void} props.onToggle
 *   选中态变化时的回调（由壳转成 `book-set-afk`）
 */
export function AfkSwitchBlock(props) {
  const { afk, preset = null, forms = null, onToggle } = props
  // ⚠️ 缺格／形状不对都落到**关**：`afk` 是「用户已经表过态」的记录，不是「要不要问」的开关本身。
  const on = afk !== null && typeof afk === 'object' && afk.on === true
  const presetValues = preset !== null && typeof preset === 'object' && preset.values !== null && typeof preset.values === 'object'
    ? preset.values
    : null
  // 局部态：勾选展开、三组选中值。初值来自服务端那一份；`meta` 刷新后跟着收（⛔ 不另存一份真相）。
  const [open, setOpen] = useState(on)
  const [form, setForm] = useState(typeof presetValues?.form === 'string' ? presetValues.form : '')
  const [selection, setSelection] = useState(typeof presetValues?.selection === 'string' ? presetValues.selection : AFK_PRESET_DEFAULT_SELECTION)
  const [route, setRoute] = useState(typeof presetValues?.route === 'string' ? presetValues.route : AFK_PRESET_DEFAULT_ROUTE)
  useEffect(() => {
    setOpen(on)
  }, [on])
  useEffect(() => {
    setForm(typeof presetValues?.form === 'string' ? presetValues.form : '')
    setSelection(typeof presetValues?.selection === 'string' ? presetValues.selection : AFK_PRESET_DEFAULT_SELECTION)
    setRoute(typeof presetValues?.route === 'string' ? presetValues.route : AFK_PRESET_DEFAULT_ROUTE)
  }, [presetValues?.form, presetValues?.selection, presetValues?.route])

  const blockedAll = props.disabled === true
  const catalog = Array.isArray(forms) ? forms : []
  /** 提交一跳：`on:false` 不带预选；`on:true` 把三组一并递给壳。 */
  const emit = (nextOn, next) => {
    if (typeof onToggle !== 'function') return
    if (nextOn !== true) { onToggle(false); return }
    onToggle(true, {
      route: next.route,
      selection: next.selection,
      ...(next.form === '' ? {} : { form: next.form }),
    })
  }
  const selectedForm = catalog.find((one) => one?.id === form) ?? null
  // 体裁这一份骨架支不支持`blueprint`：只读目录下发的 `supports`（⛔ 界面自己拼矩阵）。
  const supportsBlueprint = selectedForm === null
    || (Array.isArray(selectedForm.supports?.route) && selectedForm.supports.route.includes('blueprint'))
  const formDescription = form === ''
    ? AFK_PRESET_NO_FORM_NOTE
    : (typeof selectedForm?.lead === 'string' && selectedForm.lead !== '' ? selectedForm.lead : '')
  const formLabel = form === ''
    ? AFK_PRESET_NO_FORM_LABEL
    : (typeof selectedForm?.label === 'string' && selectedForm.label !== '' ? selectedForm.label : '已选体裁')

  const oneGroup = (key, label, options) => createElement(
    'div',
    { style: { display: 'flex', gap: 10, alignItems: 'baseline', padding: '5px 0' }, 'data-afk-preset-group': key },
    createElement('span', { style: { flex: '0 0 44px', fontSize: 12, fontWeight: 600, opacity: 0.85 } }, label),
    createElement(
      'span',
      { style: { display: 'flex', flexWrap: 'wrap', gap: '6px 14px' } },
      options.map((option) => createElement(
        'label',
        {
          key: option.id,
          style: {
            display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12,
            opacity: option.off === true ? 0.4 : 1,
            cursor: option.off === true ? 'not-allowed' : 'pointer',
          },
          title: option.title,
        },
        createElement('input', {
          type: 'radio',
          name: `textbook-afk-preset-${key}`,
          checked: option.value === true,
          disabled: blockedAll || option.off === true,
          title: option.title,
          style: S.disabled({ margin: 0 }, blockedAll || option.off === true),
          onChange: () => { if (option.off !== true) option.onPick() },
        }),
        ` ${option.label}`,
        option.badge === undefined
          ? null
          : createElement(
              'span',
              {
                style: {
                  fontSize: 10, borderRadius: 999, padding: '0 5px',
                  border: '1px solid var(--dsw-alias-state-warn-secondary)', color: 'var(--dsw-alias-state-warn-secondary)',
                },
              },
              option.badge,
            ),
      )),
    ),
  )

  return createElement(
    'div',
    { style: { margin: '10px 0 0' }, 'data-afk-switch': '1' },
    createElement(
      'label',
      { style: { display: 'flex', gap: 8, alignItems: 'flex-start', fontSize: 12, cursor: 'pointer' } },
      createElement('input', {
        type: 'checkbox',
        checked: open === true,
        disabled: props.disabled === true,
        style: S.disabled({ marginTop: 3 }, props.disabled === true),
        onChange: (event) => {
          const checked = event?.target?.checked === true
          setOpen(checked)
          emit(checked, { form, selection, route })
        },
      }),
      createElement('span', null, AFK_SWITCH_LABEL),
    ),
    // 勾上才就地展开（⛔ 不弹窗、⛔ 不遮内容）。
    open !== true
      ? null
      : createElement(
          'div',
          {
            style: { margin: '10px 0 0 20px', border: '1px solid var(--dsw-alias-border-l2)', borderRadius: 8, padding: '8px 12px' },
            'data-afk-preset-panel': '1',
          },
          oneGroup('form', AFK_PRESET_GROUP_LABELS.form, [
            ...catalog.map((one) => ({
              id: one.id,
              label: one.label,
              value: form === one.id,
              onPick: () => {
                // 体裁一换，路线跟着收：这套骨架不支持当前路线时落回人读（与服务端 400 同一份 supports）。
                const nextRoute = (Array.isArray(one.supports?.route) && !one.supports.route.includes(route)) ? 'human' : route
                setForm(one.id)
                setRoute(nextRoute)
                emit(true, { form: one.id, selection, route: nextRoute })
              },
            })),
            {
              id: 'none',
              label: AFK_PRESET_NO_FORM_LABEL,
              value: form === '',
              onPick: () => {
                setForm('')
                emit(true, { form: '', selection, route })
              },
            },
          ]),
          formDescription === ''
            ? null
            : createElement(
                'p',
                { style: { margin: '2px 0 0 54px', fontSize: 11, opacity: 0.7 }, 'data-afk-preset-form-note': '1' },
                `已选「${formLabel}」：${formDescription}`,
              ),
          oneGroup('selection', AFK_PRESET_GROUP_LABELS.selection, AFK_PRESET_SELECTION_OPTIONS.map((option) => ({
            id: option.id,
            label: option.label,
            badge: option.badge,
            off: option.disabled === true,
            title: option.disabled === true ? '今天还没开放' : undefined,
            value: selection === option.id,
            onPick: () => {
              setSelection(option.id)
              emit(true, { form, selection: option.id, route })
            },
          }))),
          oneGroup('route', AFK_PRESET_GROUP_LABELS.route, AFK_PRESET_ROUTE_OPTIONS.map((option) => {
            const blocked = option.id === 'blueprint' && !supportsBlueprint
            return {
              id: option.id,
              label: option.label,
              off: blocked,
              title: blocked ? AFK_PRESET_UNSUPPORTED_ROUTE_NOTE : undefined,
              value: route === option.id,
              onPick: () => {
                setRoute(option.id)
                emit(true, { form, selection, route: option.id })
              },
            }
          })),
          createElement(
            'p',
            { style: { margin: '6px 0 0', fontSize: 11, opacity: 0.6 } },
            AFK_PRESET_AUTO_TIP,
          ),
        ),
    // 勾上才兑现那三句后果（关着时它们不适用，印出来只是噪声）。
    open === true
      ? createElement(
          'p',
          {
            style: { margin: '6px 0 0 20px', fontSize: 11, opacity: 0.75, whiteSpace: 'pre-line' },
            'data-afk-consequences': '1',
          },
          AFK_SWITCH_CONSEQUENCES.map((line) => `⚠️ ${line}`).join('\n'),
        )
      : null,
  )
}

/**
 * 顶上那条**常驻**（⛔ 不是弹窗、⛔ 不遮挡内容：它占状态条上方那一段）。
 *
 * 三样东西（判据 3）：一句话说清「全程自动 · 第 N 个确认点（共 11 个）· 正在做…」、一颗「⏸ 暂停并接手」、
 * 停下时变成红的那一版。
 *
 * ⚠️ **只在 `meta.afk.on === true` 且书在跑时出现**：停下之后（`on === false`）那一条是**红的停版**
 * ——它同样要出现，因为「为什么停、现在该我做什么」正是那一版存在的理由。
 *
 * @param {object} props
 * @param {{on: boolean}} props.afk
 * @param {number|null} props.station
 * @param {string|null} props.stationName
 * @param {string} props.offReason
 * @param {boolean} props.running
 * @param {() => void} props.onStop 「暂停并接手」＝关 AFK（⛔ 不是 `pause`）
 * @param {() => void} props.onResume 「继续自动跑」＝再开 AFK
 */
export function AfkRibbon({ afk, station = null, stationName = null, offReason = '', running = true, onStop, onResume }) {
  if (!afkSurfaceVisible(afk)) return null
  const stopped = afk.on !== true
  if (stopped && typeof onResume !== 'function') {
    // 停了但界面没给「继续」那颗键 ⇒ 只印那一句红版（仍然要说清为什么停）。
    return createElement(
      'div',
      {
        role: 'status',
        'data-textbook-afk-ribbon': stopped ? 'stopped' : 'running',
        style: {
          margin: '0 0 8px', padding: '8px 12px', borderRadius: 8, fontSize: 13,
          background: 'var(--dsw-alias-file-diff-deleted-bg)', border: '1px solid var(--dsw-alias-state-error-primary)',
        },
      },
      `${afkRibbonText({ station, stopped: true })}：${afkStoppedSentence(offReason)}`,
    )
  }
  if (!stopped && running !== true) return null
  return createElement(
    'div',
    {
      role: 'status',
      'data-textbook-afk-ribbon': stopped ? 'stopped' : 'running',
      style: {
        display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
        margin: '0 0 8px', padding: '8px 12px', borderRadius: 8, fontSize: 13,
        background: stopped ? 'var(--dsw-alias-file-diff-deleted-bg)' : 'var(--dsw-alias-state-business-tertiary)',
        border: `1px solid ${stopped ? 'var(--dsw-alias-state-error-primary)' : 'var(--dsw-alias-state-business-primary)'}`,
      },
    },
    createElement(
      'span',
      null,
      stopped
        ? `${afkRibbonText({ station, stopped: true })}：${afkStoppedSentence(offReason)}`
        : afkRibbonText({ station, stationName }),
    ),
    createElement(
      'button',
      {
        type: 'button',
        // 两颗键是**同一个动作**的两个出口（`book-set-afk` on:false / on:true），与站 8 那两颗键同形。
        onClick: stopped ? onResume : onStop,
        'data-textbook-afk-action': stopped ? 'resume' : 'stop',
        style: S.disabled({ cursor: 'pointer', fontSize: 12 }, false),
      },
      stopped ? AFK_RIBBON_RESUME_LABEL : AFK_RIBBON_STOP_LABEL,
    ),
  )
}

/**
 * 这一行「是不是自动跑的那一步」——**举手判定**（判据 1 的另一半）：
 * 屏上有没有自动跑的痕迹，取决于服务端投影里**有没有那一格**，⛔ 不取决于本文件里有没有常量。
 *
 * ⚠️ 单独抽出来是因为判据要断「缺格 ⇒ 零痕迹」：顶上那条常驻按它判空（`AfkRibbon` 的第一行），
 * ⛔ 不各写一遍 `typeof afk.on === 'boolean'`。
 * ⚠️ **此后它不是上传卡那一块的可见条件**：那一块改成 `afkSwitchVisible(meta)`
 * （材料阶段就在，`afk` 缺省按关）——两处条件不是同一个，⛔ 不要合并。
 *
 * @param {object|null|undefined} afk 服务端投影那一格
 * @returns {boolean}
 */
export function afkSurfaceVisible(afk) {
  return afk !== null && typeof afk === 'object' && typeof afk.on === 'boolean'
}

/**
 * 上传卡里那一档**在不在**。
 *
 * 判据只有一条：**书还在材料阶段**（`meta.phase === 1`，站 1 那一屏；材料就是这一屏的内容）。
 * 「还没开跑」是这句话的另一面——书一离开材料阶段，上传卡本身就不上屏了，这一块也随它走。
 * ⚠️ 它**不读** `meta.afk`：开关缺省必须按「关」渲染（否则新书永远打不开全程自动）；
 * ⛔ 也**不**拿它去判站卡那一行／顶上那条常驻——那两处仍是 `afkSurfaceVisible(meta.afk)`，
 * 非自动跑的书在那两处零痕迹。
 *
 * @param {object|null|undefined} meta 书状态投影
 * @returns {boolean}
 */
export function afkSwitchVisible(meta) {
  return meta !== null && typeof meta === 'object' && meta.phase === 1
}

/**
 * **某一站那一行**（读服务端投影里的 `meta.stationDecisions[站号]`）。
 *
 * 服务端在 `metaView.stationDecisions` 里下发的就是这件事（把它从站 8／9 扩到站 1–11）；
 * 这里只是把「取哪一格」与「翻成人话」收成一处，⛔ 七张卡各写一遍 `meta?.stationDecisions?.[n]`。
 *
 * @param {object|null|undefined} meta 书状态投影
 * @param {number} station
 * @returns {string|null}
 */
export function afkLineOf(meta, station) {
  const record = meta?.stationDecisions?.[String(station)]
  return afkStationLine(record ?? null, meta?.formsCatalog ?? null)
}
