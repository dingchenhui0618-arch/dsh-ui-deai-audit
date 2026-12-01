import {
  ALLOWED_PX,
  ALLOWED_REM,
  SPACING_PROPERTY,
  makeFinding,
} from './helpers.js'

const TAILWIND_SPACING = /^(?:p|px|py|pt|pb|pl|pr|m|mx|my|mt|mb|ml|mr|gap|gap-x|gap-y|space-x|space-y|inset|inset-x|inset-y|top|right|bottom|left)-(.+)$/

function kebabCase(property) {
  return String(property || '').replace(/([A-Z])/g, '-$1').toLowerCase()
}

function nearestAllowed(px) {
  const target = Math.abs(px)
  let best = 0
  for (const allowed of ALLOWED_PX) {
    if (Math.abs(allowed - target) < Math.abs(best - target)) best = allowed
  }
  return px < 0 ? -best : best
}

function toPx(number, unit) {
  if (unit === 'rem') return number * 16
  if (unit === 'em') return number * 16
  return number
}

function parseLengthToken(raw, unit, index) {
  const number = Number(raw)
  if (!Number.isFinite(number)) return undefined
  if (unit === 'rem') {
    const allowed = ALLOWED_REM.has(Math.abs(number))
    return {
      raw: raw + unit,
      px: number * 16,
      unit,
      number,
      allowed,
      index,
      em: false,
    }
  }
  if (unit === 'em') {
    return {
      raw: raw + unit,
      px: number * 16,
      unit,
      number,
      allowed: false,
      index,
      em: true,
    }
  }
  const normalized = Math.abs(number)
  return {
    raw: raw + (unit || ''),
    px: number,
    unit: unit || 'px',
    number,
    allowed: ALLOWED_PX.has(normalized) || normalized === 0,
    index,
    em: false,
  }
}

function extractLengths(value) {
  const text = String(value || '')
  const results = []
  const regex = /(-?(?:\d+(?:\.\d+)?|\.\d+))(px|rem|em)?/gi
  let match
  while ((match = regex.exec(text)) !== null) {
    if (match[2] === undefined) {
      // Unitless numbers are only meaningful for 0 in CSS. A bare 13 in a CSS
      // value is most likely an invalid declaration; leave it to the browser.
      if (Number(match[1]) !== 0) continue
      if (/^0$/.test(match[1]) === false) continue
      results.push(parseLengthToken(match[1], '', match.index))
      continue
    }
    results.push(parseLengthToken(match[1], match[2].toLowerCase(), match.index))
  }
  return results.filter(Boolean)
}

function describeGrid(px, raw) {
  const allowed = Math.abs(Math.round(px))
  const all = Array.from(ALLOWED_PX).sort((a, b) => a - b).join('/')
  const shown = raw && /rem|em/i.test(raw) ? raw + ' (' + px + 'px)' : px + 'px'
  return {
    message: shown + ' 不在 4/8pt 栅格（允许 ' + all + 'px，0 与 rem 等价值）',
    fix: '改用 var(--space-…) 或最接近的 ' + nearestAllowed(px) + 'px',
  }
}

function classTokenMatches(value, start) {
  const matches = []
  const regex = /[^\s]+/g
  let match
  while ((match = regex.exec(value)) !== null) {
    matches.push({ token: match[0], offset: match.index, start: start })
  }
  return matches
}

export function parseTailwindSpacing(token) {
  let name = String(token || '')
  if (name.includes(':')) name = name.slice(name.lastIndexOf(':') + 1)
  name = name.replace(/^!/, '')
  const negative = name.startsWith('-')
  if (negative) name = name.slice(1)
  const match = TAILWIND_SPACING.exec(name)
  if (!match) return undefined
  const value = match[1]
  let px
  if (/^\d*\.?\d+$/.test(value)) {
    px = Number(value) * 4
  } else if (value === 'px') {
    px = 1
  } else if (/^\[[^\]]+\]$/.test(value)) {
    const inner = value.slice(1, -1)
    const length = extractLengths(inner)[0]
    if (!length) return undefined
    px = length.px
  } else {
    return undefined
  }
  if (!Number.isFinite(px)) return undefined
  if (negative) px = -px
  return {
    raw: token,
    px: px,
    allowed: ALLOWED_PX.has(Math.abs(Math.round(px))) && px === Math.round(px),
  }
}

function checkValue(file, rule, tick, findings) {
  for (const value of extractLengths(tick.value)) {
    if (value.allowed) continue
    const offset = tick.offset + value.index
    if (value.em) {
      findings.push(makeFinding(
        file,
        rule,
        offset,
        tick.property + ': ' + value.raw + ' 依赖字号，无法证明落在 4/8pt 栅格',
        '改用 px、rem 或 var(--space-…) token',
        'warning',
        { value: value.raw },
      ))
      continue
    }
    const copy = describeGrid(value.px, value.raw)
    findings.push(makeFinding(
      file,
      rule,
      offset,
      tick.property + ': ' + copy.message,
      copy.fix,
      'error',
      { value: value.raw },
    ))
  }
}

export function checkSpacing(file, context) {
  const findings = []
  const rule = 'spacing'

  for (const declaration of file.view.css.declarations) {
    const property = declaration.property
    const isSpacing = SPACING_PROPERTY.test(property)
    const isSpacingToken = property.startsWith('--') && /(?:space|spacing|gap|pad|margin|inset)/i.test(property)
    if (!isSpacing && !isSpacingToken) continue
    checkValue(file, rule, {
      property: property,
      value: declaration.value,
      offset: declaration.valueStart,
    }, findings)
  }

  if (file.view.js) {
    for (const prop of file.view.js.styleProps) {
      const property = kebabCase(prop.property)
      if (!SPACING_PROPERTY.test(property)) continue
      const value = String(prop.value)
      checkValue(file, rule, {
        property: property,
        value: /^-?\d+(?:\.\d+)?$/.test(value) ? value + 'px' : value,
        offset: prop.start,
      }, findings)
    }
  }

  for (const classString of file.view.classStrings) {
    for (const match of classTokenMatches(classString.value, classString.start)) {
      const parsed = parseTailwindSpacing(match.token)
      if (!parsed || parsed.allowed) continue
      const copy = describeGrid(parsed.px, parsed.raw)
      findings.push(makeFinding(
        file,
        rule,
        match.start + match.offset,
        'Tailwind 间距类 ' + parsed.raw + ' 折算 ' + parsed.px + 'px，' + copy.message,
        copy.fix,
        'error',
        { value: parsed.raw },
      ))
    }
  }

  return findings
}
