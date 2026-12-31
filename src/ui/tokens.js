/**
 * 造书工作台 · 设计 token 唯一真源（spec §3.1／§3.2；brand-canvas-theme/01 起）
 *
 * ## 两样导出
 *
 * - `TOKENS`：JS 侧单一真源。内联样式直接取这里的值——数字尺度值交给 React 按 px 处理，
 *   颜色一律是字符串 `var(--wb-color-*)`（工作台自有品牌变量，不再消费宿主颜色 alias）。
 * - `tokensCss()`：从同一份 `TOKENS` 与品牌色板生成 `--wb-*` 变量块：
 *   亮色 `.wb-root{…}` 给尺度＋亮色色值＋根画布表面规则，暗色
 *   `body[data-ds-dark-theme] .wb-root{…}` 只给暗色色值覆盖与暗色 `color-scheme`；
 *   **不再发任何宿主 alias 覆盖**，宿主 alias 保持宿主值。原生控件的 `option`／占位符／
 *   勾选规则也只挂在 `.wb-root` 子树里（brand-canvas-theme/02 D5）。
 * - `FONTS`：破卷品牌字体角色（展示／正文／代码；代码仍走宿主 `code` 角色变量）。
 *
 * ## 颜色政策（brand-canvas-theme/01；ADR-0073 2026-12-25 Amendment）
 *
 * 颜色槽只接工作台自有的 `var(--wb-color-*)`；值来自下面 `brand-theme:begin/end` 夹住的
 * 品牌色板：品牌基色 hex **锁定不动**，派生角色经 OKLCH 复核（状态锁色相：朱红 40°、绿 150°、
 * 琥珀 62°、红 29°、紫 293°；中性派生锁墨色相族 H≈138），落盘为静态 sRGB 值并带 L/C/H 注释。
 * 状态 soft 是状态 ink 的 12% 半透明叠加（叠在哪层就染哪层），`onAccentSoft` 留作 accent 族
 * 叠加色（同样取 12% 半透明，不算状态），保证强调实心上的小字对比度。
 *
 * ⚠️ 字面色值（hex／`rgb(`／`rgba(`）只许出现在 `brand-theme:begin/end` 夹住的品牌块里；
 * `test/test-no-raw-colors.mjs` 剥掉这一块后仍逐字扫本文件其余部分，块外一个都不能留。
 *
 * ## 变量命名
 *
 * 变量名＝token 路径的 kebab-case：`type.body` → `--wb-type-body`，`space[8]` →
 * `--wb-space-8`，`opacity.disabled` → `--wb-opacity-disabled`，`color.text.onAccent` →
 * `--wb-color-text-on-accent`。`leading`／`weight`／`opacity` 的值是无单位数；
 * `type`／`space`／`radius` 的值带 `px`（`radius.pill` 是 `999px`）。
 */

/** camelCase 段 → kebab-case（`onAccent` → `on-accent`；数字键原样保留）。 */
function kebabSegment(segment) {
  return String(segment).replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/**
 * 颜色语义槽（brand-canvas-theme/01 收口为 26 槽）：值一律是工作台自有 `var(--wb-color-*)`，
 * 由品牌色板生成；表面三层 `canvas/card/chrome`＋占位 `skeleton`，边框两档 `hairline/control`，
 * 状态每类只留 ink＋soft，`onAccentSoft` 归 accent 族。
 */
const COLOR = Object.freeze({
  text: Object.freeze({
    primary: "var(--wb-color-text-primary)",
    secondary: "var(--wb-color-text-secondary)",
    muted: "var(--wb-color-text-muted)",
    onAccent: "var(--wb-color-text-on-accent)",
  }),
  surface: Object.freeze({
    canvas: "var(--wb-color-surface-canvas)",
    card: "var(--wb-color-surface-card)",
    chrome: "var(--wb-color-surface-chrome)",
    skeleton: "var(--wb-color-surface-skeleton)",
  }),
  border: Object.freeze({
    hairline: "var(--wb-color-border-hairline)",
    control: "var(--wb-color-border-control)",
  }),
  accent: "var(--wb-color-accent)",
  accentSoft: "var(--wb-color-accent-soft)",
  success: "var(--wb-color-success)",
  successSoft: "var(--wb-color-success-soft)",
  warn: "var(--wb-color-warn)",
  warnSoft: "var(--wb-color-warn-soft)",
  error: "var(--wb-color-error)",
  errorSoft: "var(--wb-color-error-soft)",
  // accent 族叠加色（不算状态）：强调色实心底上的半透明前景／描边。
  onAccentSoft: "var(--wb-color-on-accent-soft)",
  idle: "var(--wb-color-idle)",
  done: "var(--wb-color-done)",
  hover: "var(--wb-color-hover)",
  active: "var(--wb-color-active)",
  selected: "var(--wb-color-selected)",
  focusRing: "var(--wb-color-focus-ring)",
  scrim: "var(--wb-color-scrim)",
});

/* brand-theme:begin */
/**
 * 破卷品牌基色板（取值来源：官网实测，2026-12-23；见 ADR-0073／ADR-0075）。
 *
 * 亮色：纸底／卡面／chrome／墨／次／弱／更弱／朱红；暗色：底／次底／卡／边；
 * 语义：强调实心底上的前景白＋成功绿／警告琥珀／错误红／完成紫。
 * **这些 hex 锁定不动**（brand-canvas-theme/01 D7）；派生角色在下方 `BRAND_COLORS` 里用
 * OKLCH 复核后落成静态 sRGB 值。文件内不导出（不为测试撑大生产 interface）。
 */
const BRAND_PALETTE = Object.freeze({
  light: Object.freeze({
    paper: "#f7f1e1",
    card: "#f2e9d2",
    chrome: "#e8d8c2",
    ink: "#1e2a1a",
    secondary: "#4a554a",
    weak: "#8b9088",
    weaker: "#b8b4a0",
    vermilion: "#c34b1a",
  }),
  dark: Object.freeze({
    base: "#282c34",
    sunken: "#2f333d",
    raised: "#363b46",
    border: "#3a3f4a",
  }),
  semantic: Object.freeze({
    onAccent: "#ffffff",
    success: "#22c55e",
    warn: "#dd8629",
    error: "#ec1313",
    done: "#7c3aed",
  }),
});

const brandLight = BRAND_PALETTE.light;
const brandDark = BRAND_PALETTE.dark;
const brandSemantic = BRAND_PALETTE.semantic;

/**
 * 品牌色值表（工作台自有颜色唯一落盘处；键＝`--wb-color-<键>`）。
 *
 * 亮暗各 26 槽：基色直接取 `BRAND_PALETTE` 的锁定值；派生角色为静态 sRGB（hex／rgba），
 * 每行带 OKLCH 读数注释（L／C／H）。锁色相：状态 ink 朱红 H40°／绿 H150°／琥珀 H62°／
 * 红 H29°／紫 H293°、dark `selected` 取强调朱红族 H40°；中性派生（`text-muted`／
 * `border-control`／`idle`）锁墨的色相族 H≈138；状态 soft 为对应 ink 的 12% 半透明叠加。
 */
const BRAND_COLORS = Object.freeze({
  light: Object.freeze({
    "text-primary": brandLight.ink, // 基色墨｜OKLCH L26.9 C0.033 H138.0
    "text-secondary": brandLight.secondary, // 基色次｜OKLCH L43.6 C0.023 H145.2
    "text-muted": "#575d55", // 中性派生锁 H138｜OKLCH L47.0 C0.015 H137.8；纸/卡/chrome 6.00/5.60/4.85
    "text-on-accent": brandSemantic.onAccent, // 语义白｜OKLCH L100.0 C0 H—
    "surface-canvas": brandLight.paper, // 基色纸底｜OKLCH L95.9 C0.022 H89.8
    "surface-card": brandLight.card, // 基色卡面｜OKLCH L93.5 C0.032 H89.1
    "surface-chrome": brandLight.chrome, // 基色 chrome｜OKLCH L88.9 C0.034 H76.0
    "surface-skeleton": "rgba(184, 180, 160, 0.45)", // 基色更弱 #b8b4a0 ×45%｜OKLCH L76.8 C0.028 H97.7（alpha 0.45）
    "border-hairline": "rgba(30, 42, 26, 0.12)", // 基色墨 #1e2a1a ×12%｜OKLCH L26.9 C0.033 H138.0（alpha 0.12）
    "border-control": "#6a7168", // 中性派生锁 H138｜OKLCH L54.0 C0.016 H138.7；纸/卡/chrome 4.46/4.16/3.60
    "accent": "#9a401d", // 锁 H40°｜OKLCH L48.7 C0.130 H40.2；纸/卡/chrome 5.96/5.56/4.81
    "accent-soft": "rgba(154, 64, 29, 0.12)", // accent #9a401d ×12%｜OKLCH L48.7 C0.130 H40.2（alpha 0.12）
    "success": "#226837", // 锁 H150°｜OKLCH L46.1 C0.105 H150.0；纸/卡/chrome 6.00/5.59/4.84
    "success-soft": "rgba(34, 104, 55, 0.12)", // success #226837 ×12%｜OKLCH L46.1 C0.105 H150.0（alpha 0.12）
    "warn": "#825121", // 锁 H62°｜OKLCH L48.1 C0.091 H61.9；纸/卡/chrome 5.92/5.51/4.78
    "warn-soft": "rgba(130, 81, 33, 0.12)", // warn #825121 ×12%｜OKLCH L48.1 C0.091 H61.9（alpha 0.12）
    "error": "#b1221a", // 锁 H29°｜OKLCH L49.4 C0.180 H28.9；纸/卡/chrome 5.98/5.58/4.83
    "error-soft": "rgba(177, 34, 26, 0.12)", // error #b1221a ×12%｜OKLCH L49.4 C0.180 H28.9（alpha 0.12）
    "on-accent-soft": "rgba(255, 255, 255, 0.12)", // onAccent #ffffff ×12%（accent 族叠加色）｜OKLCH L100.0 C0 H—
    "idle": "#575d55", // 中性派生锁 H138｜OKLCH L47.0 C0.015 H137.8；纸/卡/chrome 6.00/5.60/4.85
    "done": "#6d3acc", // 锁 H293°｜OKLCH L49.8 C0.211 H293.2；纸/卡/chrome 5.96/5.55/4.81
    "hover": "rgba(30, 42, 26, 0.06)", // 基色墨 ×6%｜OKLCH L26.9 C0.033 H138.0（alpha 0.06）
    "active": "rgba(30, 42, 26, 0.10)", // 基色墨 ×10%｜OKLCH L26.9 C0.033 H138.0（alpha 0.10）
    "selected": brandLight.chrome, // 基色 chrome（亮色选中底）｜OKLCH L88.9 C0.034 H76.0
    "focus-ring": "#9a401d", // = accent｜OKLCH L48.7 C0.130 H40.2
    "scrim": "rgba(30, 42, 26, 0.12)", // 基色墨 ×12%｜OKLCH L26.9 C0.033 H138.0（alpha 0.12）
  }),
  dark: Object.freeze({
    "text-primary": brandLight.paper, // 基色纸底｜OKLCH L95.9 C0.022 H89.8
    "text-secondary": brandLight.chrome, // 基色 chrome｜OKLCH L88.9 C0.034 H76.0
    "text-muted": brandLight.weaker, // 基色更弱｜OKLCH L76.8 C0.028 H97.7
    "text-on-accent": brandLight.ink, // 基色墨｜OKLCH L26.9 C0.033 H138.0
    "surface-canvas": brandDark.base, // 基色暗底｜OKLCH L29.3 C0.016 H264.3
    "surface-card": brandDark.raised, // 基色暗卡｜OKLCH L35.2 C0.020 H266.0
    "surface-chrome": brandDark.sunken, // 基色暗次底｜OKLCH L32.1 C0.019 H268.1
    "surface-skeleton": "rgba(184, 180, 160, 0.18)", // 基色更弱 #b8b4a0 ×18%｜OKLCH L76.8 C0.028 H97.7（alpha 0.18）
    "border-hairline": "rgba(247, 241, 225, 0.12)", // 暗色前景纸底 #f7f1e1 ×12%｜OKLCH L95.9 C0.022 H89.8（alpha 0.12）
    "border-control": "#afb5ad", // 中性派生锁 H138｜OKLCH L76.6 C0.013 H137.8；底/卡/次底 6.69/5.36/6.04
    "accent": "#da9982", // 锁 H40°｜OKLCH L74.1 C0.085 H40.3；底/卡/次底 5.91/4.74/5.33
    "accent-soft": "rgba(218, 153, 130, 0.12)", // accent #da9982 ×12%｜OKLCH L74.1 C0.085 H40.3（alpha 0.12）
    "success": "#4ebf6e", // 锁 H150°｜OKLCH L72.0 C0.156 H150.0；底/卡/次底 6.00/4.81/5.42
    "success-soft": "rgba(78, 191, 110, 0.12)", // success #4ebf6e ×12%｜OKLCH L72.0 C0.156 H150.0（alpha 0.12）
    "warn": "#e29a57", // 锁 H62°｜OKLCH L74.4 C0.120 H62.1；底/卡/次底 6.00/4.81/5.41
    "warn-soft": "rgba(226, 154, 87, 0.12)", // warn #e29a57 ×12%｜OKLCH L74.4 C0.120 H62.1（alpha 0.12）
    "error": "#e89487", // 锁 H29°｜OKLCH L74.9 C0.104 H29.3；底/卡/次底 6.01/4.82/5.43
    "error-soft": "rgba(232, 148, 135, 0.12)", // error #e89487 ×12%｜OKLCH L74.9 C0.104 H29.3（alpha 0.12）
    "on-accent-soft": "rgba(30, 42, 26, 0.12)", // onAccent #1e2a1a ×12%（accent 族叠加色）｜OKLCH L26.9 C0.033 H138.0
    "idle": "#a5aba3", // 中性派生锁 H138｜OKLCH L73.4 C0.013 H137.8；底/卡/次底 5.97/4.79/5.39
    "done": "#ad9fe5", // 锁 H293°｜OKLCH L74.0 C0.101 H293.0；底/卡/次底 5.91/4.74/5.34
    "hover": "rgba(247, 241, 225, 0.08)", // 基色纸底 ×8%｜OKLCH L95.9 C0.022 H89.8（alpha 0.08）
    "active": "rgba(247, 241, 225, 0.14)", // 基色纸底 ×14%｜OKLCH L95.9 C0.022 H89.8（alpha 0.14）
    "selected": "#40322d", // 锁强调朱红族 H40°｜OKLCH L33.1 C0.022 H40.6
    "focus-ring": "#da9982", // = accent｜OKLCH L74.1 C0.085 H40.3
    "scrim": "rgba(30, 42, 26, 0.45)", // 基色墨 ×45%｜OKLCH L26.9 C0.033 H138.0（alpha 0.45）
  }),
});

/** 破卷品牌字体角色（spec §3.3／D15）：展示本地衬线、正文继承宿主无衬线、代码走宿主 code 角色变量。 */
export const FONTS = Object.freeze({
  display: 'Georgia, "Songti SC", "Noto Serif CJK SC", serif',
  body: "inherit",
  code: "var(--dsw-font-markdown-code-font-family)",
});
/* brand-theme:end */

export const TOKENS = Object.freeze({
  type: Object.freeze({ caption: 11, meta: 12, body: 13, title: 16 }),
  leading: Object.freeze({ tight: 1.25, normal: 1.5, reading: 1.65 }),
  weight: Object.freeze({ regular: 400, semibold: 600, bold: 700 }),
  space: Object.freeze({ 2: 2, 4: 4, 6: 6, 8: 8, 10: 10, 12: 12, 16: 16, 20: 20, 24: 24 }),
  radius: Object.freeze({ 4: 4, 8: 8, 10: 10, 16: 16, pill: 999 }),
  opacity: Object.freeze({ full: 1, strong: 0.85, muted: 0.7, subtle: 0.55, disabled: 0.45, faint: 0.25, ghost: 0.1 }),
  color: COLOR,
});

/** 把 token 叶子路径展开成 `[[pathSegments, value], …]`（只看前定的分组，不含 `color` 单独处理）。 */
function scaleEntries() {
  const out = [];
  for (const [group, values] of Object.entries(TOKENS)) {
    if (group === "color") continue;
    for (const [key, value] of Object.entries(values)) {
      out.push([[group, key], value]);
    }
  }
  return out;
}

function variableName(path) {
  return `--wb-${path.map(kebabSegment).join("-")}`;
}

function cssValue(group, value) {
  if (group === "type" || group === "space" || group === "radius") return `${value}px`;
  return String(value);
}

function declarations(entries) {
  return entries
    .map(([path, value]) => {
      const group = path[0];
      const raw = group === "color" ? value : cssValue(group, value);
      return `${variableName(path)}:${raw};`;
    })
    .join("\n");
}

/** 品牌色变量声明（键＝`--wb-color-<键>`；亮／暗各一份，值全是静态 sRGB）。 */
function brandColorDeclarations(mode) {
  return Object.entries(BRAND_COLORS[mode])
    .map(([key, value]) => `--wb-color-${key}:${value};`)
    .join("\n");
}

/**
 * 根画布表面（brand-canvas-theme/02 D1／D2／D4）：整列暖纸底、1px `border.control` 外框、
 * 尺度圆角 16px、用 `scrim` 派生值的很轻投影（无渐变／过渡带）。`color-scheme` 亮暗对齐，
 * 让原生下拉、滚动条与勾选跟着品牌主题走。圆角与投影尺寸只引尺度变量，不写裸值。
 */
const ROOT_SURFACE_DECLARATIONS = Object.freeze([
  "background:var(--wb-color-surface-canvas);",
  "border:1px solid var(--wb-color-border-control);",
  "border-radius:var(--wb-radius-16);",
  "box-shadow:0 var(--wb-space-2) var(--wb-space-6) var(--wb-color-scrim);",
  "color-scheme:light;",
]);

/**
 * 原生控件归品牌画布（brand-canvas-theme/02 D5）：下拉展开项显式品牌底／字色，
 * 占位符统一用 `text.muted`，所有原生 checkbox／radio 用强调色 `accent-color`；
 * 规则只挂 `.wb-root` 子树，选择器不做宿主全局覆盖。
 */
const NATIVE_CONTROL_RULES = Object.freeze([
  ".wb-root option{background:var(--wb-color-surface-card);color:var(--wb-color-text-primary);}",
  ".wb-root input::placeholder,.wb-root textarea::placeholder{color:var(--wb-color-text-muted);opacity:var(--wb-opacity-full);}",
  '.wb-root input[type="checkbox"],.wb-root input[type="radio"]{accent-color:var(--wb-color-accent);}',
]);

/**
 * 生成一次样式表文本：`.wb-root{…}`（尺度＋亮色色值＋根画布表面）＋
 * `body[data-ds-dark-theme] .wb-root{…}`（只发暗色色值覆盖＋暗色 `color-scheme`）＋
 * 原生控件规则＋交互态规则。纯函数、逐次相同；**不输出任何宿主 alias**。
 */
export function tokensCss() {
  return [
    ".wb-root{",
    declarations(scaleEntries()),
    brandColorDeclarations("light"),
    ...ROOT_SURFACE_DECLARATIONS,
    "}",
    "body[data-ds-dark-theme] .wb-root{",
    brandColorDeclarations("dark"),
    "color-scheme:dark;",
    "}",
    ...NATIVE_CONTROL_RULES,
    ...INTERACTION_STATE_RULES,
  ].join("\n");
}

/**
 * 状态矩阵的 8 类（spec §3.4／ADR-0074）。
 * 每一颗可交互件挂 `data-wb="<类>"`，状态规则只在样式表这一层用 data 属性选择器表达。
 */
const INTERACTION_CLASSES = Object.freeze([
  "btn-primary",
  "btn-secondary",
  "link",
  "seg",
  "input",
  "check",
  "card",
  "icon",
]);

/**
 * 状态矩阵规则（只住样式表一层；声明一律引用 `--wb-*` 变量）。
 *
 * - `:hover`／`:active` 用内嵌 `box-shadow` 叠一层变量色调，不覆盖内联底色；两者都加
 *   `:not([disabled]):not([aria-disabled="true"])`，禁用元素不吃 hover／active
 *   （ADR-0074 Amendment 2026-12-24）；
 * - `:focus-visible` 用 `outline` ＋ `outline-offset`，不占布局（spec §3.4）；两条声明都带
 *   `!important`：阶段片 `seg` 有内联 `outline`（「正在看的那一步」），不带 `!important` 时
 *   内联样式会吞掉键盘焦点环（ADR-0074 Amendment）。配色只用语义槽 `color.text.primary`。
 * - 禁用规则只此一处表达，同时覆盖原生 `[disabled]` 与 `[aria-disabled="true"]`；
 *   inline 样式里写死的 `cursor:"pointer"` 必须被盖住，故用 `!important`；
 * - 选中／勾选／非法态分别由 `[data-selected]`／原生 `:checked`／`[aria-invalid="true"]` 承担
 *   （组件属性接线见 ADR-0074 Amendment：`seg`／`card` 挂 `data-selected`，`input`／`textarea`
 *   挂 `aria-invalid`，`check` 全是原生 checkbox／radio）。
 */
const DISABLED_EXCLUSION = ':not([disabled]):not([aria-disabled="true"])'

const INTERACTION_STATE_RULES = Object.freeze([
  ...INTERACTION_CLASSES.flatMap((cls) => [
    `.wb-root [data-wb="${cls}"]${DISABLED_EXCLUSION}:hover{box-shadow:inset 0 0 0 999px var(--wb-color-hover)!important;}`,
    `.wb-root [data-wb="${cls}"]${DISABLED_EXCLUSION}:active{box-shadow:inset 0 0 0 999px var(--wb-color-active)!important;}`,
    `.wb-root [data-wb="${cls}"]:focus-visible{outline:2px solid var(--wb-color-focus-ring)!important;outline-offset:2px!important;}`,
  ]),
  '.wb-root [data-wb="seg"][data-selected]{background:var(--wb-color-accent-soft);border-color:var(--wb-color-accent);color:var(--wb-color-text-primary);}',
  '.wb-root [data-wb="card"][data-selected]{border-color:var(--wb-color-accent);background:var(--wb-color-accent-soft);}',
  '.wb-root [data-wb="check"]:checked{accent-color:var(--wb-color-accent);}',
  '.wb-root [data-wb="input"][aria-invalid="true"]{border-color:var(--wb-color-error);}',
  '.wb-root [data-wb][disabled],.wb-root [data-wb][aria-disabled="true"]{opacity:var(--wb-opacity-disabled)!important;cursor:not-allowed!important;}',
]);
