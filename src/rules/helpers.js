// Shared helpers for the six gates.

export const RULES = [
  {
    id: 'spacing',
    title: '间距只走 4/8pt 栅格',
    short: 'Spacing lands on 0/4/8/12/16/24/32/48/64.',
    detail: 'padding、margin、gap、inset 只接受 4/8pt 栅格值（含 rem 等价），13px、26px、2.5 这类随手数字直接阻断。',
  },
  {
    id: 'gradient',
    title: '禁大面积渐变',
    short: 'No full-bleed gradients.',
    detail: 'body、根容器、100vh 区块、hero 上的渐变一律阻断；组件内小面积渐变记为警告，交付前需人工确认。',
  },
  {
    id: 'emoji',
    title: '图标不用 emoji',
    short: 'Functional UI uses line icons, not emoji.',
    detail: '按钮、导航、图标位、独立 emoji 文本节点与控件标签里的 emoji 阻断；聊天/文案语境放行。',
  },
  {
    id: 'fonts',
    title: '字体显式指定',
    short: 'Named font stacks, never Arial or generic defaults.',
    detail: '项目必须至少声明一套具名字体；Arial、Helvetica、system-ui、sans-serif 单独成栈均阻断。',
  },
  {
    id: 'copy',
    title: '文案给信息不给寒暄',
    short: 'Copy states facts, not greetings.',
    detail: '问候语、口号与感叹号/emoji 连发阻断；只有感叹号或只有问候记为警告。',
  },
  {
    id: 'colors',
    title: '颜色先 token 后动手',
    short: 'Six tokens before any component color.',
    detail: '要求 bg / surface / border / text / muted / accent 六个颜色 token；token 块之外的硬编码颜色阻断。',
  },
]

export const RULE_BY_ID = Object.fromEntries(RULES.map((rule) => [rule.id, rule]))

export const ALLOWED_PX = new Set([0, 4, 8, 12, 16, 24, 32, 48, 64])
export const ALLOWED_REM = new Set([0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4, 6, 8])
export const ALLOWED_UNITLESS = new Set([0])

export const SPACING_PROPERTY = /^(?:(?:margin|padding)(?:-(?:top|right|bottom|left|block|inline|block-start|block-end|inline-start|inline-end))?|gap|row-gap|column-gap|top|right|bottom|left|inset|inset-(?:block|inline|x|y|block-start|block-end|inline-start|inline-end)|scroll-margin|scroll-padding|scroll-margin-(?:top|right|bottom|left|block|inline)|scroll-padding-(?:top|right|bottom|left|block|inline)|border-spacing)$/i

export const COLOR_PROPERTY = /^(?:color|background|background-color|background-image|border|border-(?:top|right|bottom|left)|border-color|border-(?:top|right|bottom|left)-color|outline|outline-color|fill|stroke|box-shadow|text-shadow|caret-color|accent-color|text-decoration-color|column-rule-color)$/i

export const FONT_PROPERTY = /^font-family$/i

export const TOKEN_SELECTOR = /(?::root|^html$|^body$|\[data-theme|^\.theme$|^@theme$|^:host$|^\[data-color-mode)/i

export const GENERIC_FONTS = new Set([
  'serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui',
  'ui-sans-serif', 'ui-serif', 'ui-monospace', 'ui-rounded', 'emoji',
  'math', 'fangsong',
])

export const DISCOURAGED_FIRST_FONTS = new Set([
  'arial', 'helvetica', 'helvetica neue', 'times', 'times new roman',
  'segoe ui', 'segoe ui variable', '-apple-system', 'blinkmacsystemfont',
  'system-ui', 'sans-serif', 'roboto', 'tahoma', 'verdana', 'calibri',
])

export function isWhitespaceOnly(value) {
  return String(value || '').trim().length === 0
}

export function normalizeTokenName(name) {
  return String(name || '')
    .trim()
    .replace(/^--/, '')
    .toLowerCase()
    .replace(/-/g, '_')
}

export function tokenRole(name) {
  const normalized = normalizeTokenName(name)
  if (/(?:^|_)(bg|background)(?:_|$)/.test(normalized)) return 'bg'
  if (/(?:^|_)(surface|panel|card)(?:_|$)/.test(normalized)) return 'surface'
  if (/(?:^|_)(border)(?:_|$)/.test(normalized)) return 'border'
  if (/(?:^|_)(muted|subtle|dim|secondary)(?:_|$)/.test(normalized)) return 'muted'
  if (/(?:^|_)(accent|brand|primary|highlight)(?:_|$)/.test(normalized)) return 'accent'
  if (/(?:^|_)(text|fg|foreground)(?:_|$)/.test(normalized)) return 'text'
  return undefined
}

export function isTokenSelector(selector) {
  return TOKEN_SELECTOR.test(String(selector || '').trim())
}

export function isTokenFile(path) {
  return /(?:^|\/)(?:tokens?|theme|themes|design[-_]?system|colors?|palette)(?:[./_-]|$)/i.test(String(path || ''))
}

const HEX = /#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})(?![0-9a-f])/i
const RGB = /\b(?:rgb|rgba|hsl|hsla|oklch|oklab|lab|lch)\([^)]*\)/i
const NAMED = /\b(?:aliceblue|antiquewhite|aqua|aquamarine|azure|beige|bisque|black|blanchedalmond|blue|blueviolet|brown|burlywood|cadetblue|chartreuse|chocolate|coral|cornflowerblue|cornsilk|crimson|cyan|darkblue|darkcyan|darkgoldenrod|darkgray|darkgreen|darkkhaki|darkmagenta|darkolivegreen|darkorange|darkorchid|darkred|darksalmon|darkseagreen|darkslateblue|darkslategray|darkturquoise|darkviolet|deepskyblue|dimgray|dodgerblue|firebrick|floralwhite|forestgreen|fuchsia|gainsboro|ghostwhite|gold|goldenrod|gray|green|greenyellow|honeydew|hotpink|indianred|indigo|ivory|khaki|lavender|lavenderblush|lawngreen|lemonchiffon|lightblue|lightcoral|lightcyan|lightgoldenrodyellow|lightgray|lightgreen|lightpink|lightsalmon|lightseagreen|lightskyblue|lightslategray|lightsteelblue|lightyellow|lime|limegreen|linen|magenta|maroon|mediumaquamarine|mediumblue|mediumorchid|mediumpurple|mediumseagreen|mediumslateblue|mediumspringgreen|mediumturquoise|mediumvioletred|midnightblue|mintcream|mistyrose|moccasin|navajowhite|navy|oldlace|olive|olivedrab|orange|orangered|orchid|palegoldenrod|palegreen|paleturquoise|palevioletred|papayawhip|peachpuff|peru|pink|plum|powderblue|purple|rebeccapurple|red|rosybrown|royalblue|saddlebrown|salmon|sandybrown|seagreen|seashell|sienna|silver|skyblue|slateblue|slategray|snow|springgreen|steelblue|tan|teal|thistle|tomato|turquoise|violet|wheat|white|whitesmoke|yellow|yellowgreen)\b/i

const NEUTRAL_COLOR_WORDS = new Set(['transparent', 'currentcolor', 'inherit', 'initial', 'unset', 'revert', 'revert-layer', 'none'])

export function findColorLiterals(value) {
  const text = String(value || '')
  const matches = []
  const patterns = [HEX, RGB, NAMED]
  for (const pattern of patterns) {
    const regex = new RegExp(pattern.source, pattern.flags.includes('g') ? pattern.flags : pattern.flags + 'g')
    let match
    while ((match = regex.exec(text)) !== null) {
      const raw = match[0]
      if (NEUTRAL_COLOR_WORDS.has(raw.toLowerCase())) continue
      matches.push({ value: raw, index: match.index })
    }
  }
  return matches
}

export function containsColorLiteral(value) {
  return findColorLiterals(value).length > 0
}

export function isNeutralColorValue(value) {
  const lowered = String(value || '').trim().toLowerCase()
  if (lowered.length === 0) return false
  return NEUTRAL_COLOR_WORDS.has(lowered)
}

export function firstFontFamily(value) {
  const raw = String(value || '').trim()
  if (raw.length === 0) return ''
  const first = raw.split(',')[0].trim().replace(/^["']|["']$/g, '')
  return first.toLowerCase()
}

export function hasVarReference(value, tokenName) {
  const text = String(value || '')
  if (!text.includes('var(')) return false
  if (!tokenName) return true
  return text.includes('var(' + tokenName) || text.includes('var( ' + tokenName)
}

export function makeFinding(file, rule, offset, message, fix, severity, extra) {
  const details = extra || {}
  const line = file.lineOf(offset)
  const column = file.columnOf(offset)
  return {
    rule: rule,
    severity: severity || 'error',
    path: file.path,
    line: line + 1,
    column: column,
    offset: offset,
    snippet: file.excerptAt(offset, 180),
    message: message,
    fix: fix,
    value: details.value === undefined ? undefined : String(details.value).slice(0, 120),
    kind: details.kind,
    sample: details.sample,
  }
}

export function isSuppressedByDirective(file, finding) {
  const index = Math.max(0, finding.line - 1)
  const lines = [file.lineText(index), index > 0 ? file.lineText(index - 1) : '']
  for (const text of lines) {
    const match = /(?:deai-audit-disable(?:-next-line)?|deai-audit-ignore)\s*(?:[:=]\s*)?([A-Za-z0-9_,\s-]*)/i.exec(text)
    if (!match) continue
    const scope = match[1].trim().toLowerCase()
    if (scope.length === 0 || scope.includes('all') || scope.includes('*')) return true
    if (scope.split(/[,\s]+/).includes(finding.rule)) return true
  }
  return false
}

export function lineIndexOf(file, offset) {
  return file.lineOf(offset)
}

export { selectorCoversLargeArea, classStringCoversLargeArea } from '../parse/css.js'
