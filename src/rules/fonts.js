import {
  DISCOURAGED_FIRST_FONTS,
  FONT_PROPERTY,
  GENERIC_FONTS,
  firstFontFamily,
  makeFinding,
} from './helpers.js'

function tokenName(value) {
  const match = /var\(\s*(--[A-Za-z0-9_-]+)/.exec(String(value || ''))
  return match ? match[1] : undefined
}

function explicitFirstFamily(value) {
  const first = firstFontFamily(value)
  if (first.length === 0) return false
  if (GENERIC_FONTS.has(first)) return false
  if (DISCOURAGED_FIRST_FONTS.has(first)) return false
  return true
}

function verdict(value, fontTokens) {
  const raw = String(value || '').trim()
  if (raw.length === 0) return { ok: false, reason: 'empty font-family' }
  const referenced = tokenName(raw)
  if (referenced !== undefined) {
    const resolved = fontTokens && fontTokens[referenced]
    if (resolved !== undefined) {
      return explicitFirstFamily(resolved)
        ? { ok: true, token: referenced }
        : { ok: false, reason: 'token ' + referenced + ' resolves to ' + resolved }
    }
    return { ok: false, reason: 'token ' + referenced + ' is not defined' }
  }
  if (!explicitFirstFamily(raw)) {
    const first = firstFontFamily(raw)
    return { ok: false, reason: first.length > 0 ? first : 'no usable family' }
  }
  return { ok: true }
}

function addFinding(file, findings, offset, value, reason, kind, severity) {
  findings.push(makeFinding(
    file,
    'fonts',
    offset,
    '字体未显式指定：' + reason + '（' + String(value).slice(0, 80) + '）',
    '先选一套有性格的具名字体（Inter / Geist / 思源黑体 / 苹方），显式声明并按需加载；Arial 与 system-ui 不能单独成栈',
    severity || 'error',
    { value: value, kind: kind },
  ))
}

export function checkFonts(file, context) {
  const findings = []
  const fontTokens = (context.design && context.design.fontTokens) || {}

  for (const declaration of file.view.css.declarations) {
    if (!FONT_PROPERTY.test(declaration.property)) continue
    const result = verdict(declaration.value, fontTokens)
    if (result.ok) continue
    const severity = result.reason.startsWith('token ') && result.reason.includes('not defined') ? 'warning' : 'error'
    addFinding(file, findings, declaration.valueStart, declaration.value, result.reason, 'css', severity)
  }

  if (file.view.js) {
    for (const prop of file.view.js.styleProps) {
      if (!/^fontFamily$/i.test(prop.property) && !/^font$/i.test(prop.property)) continue
      const result = verdict(prop.value, fontTokens)
      if (result.ok) continue
      addFinding(file, findings, prop.start, prop.value, result.reason, 'inline', 'error')
    }
  }

  for (const classString of file.view.classStrings) {
    const regex = /[^\s]+/g
    let match
    while ((match = regex.exec(classString.value)) !== null) {
      const token = match[0]
      if (!/^font-/.test(token)) continue
      if (/^font-(?:thin|extralight|light|normal|medium|semibold|bold|extrabold|black)$/.test(token)) continue
      if (/^font-(?:sans|serif|mono)$/.test(token)) {
        addFinding(
          file,
          findings,
          classString.start + match.index,
          token,
          'Tailwind ' + token + ' 只给系统默认栈',
          'tailwind',
          'error',
        )
        continue
      }
      if (/^font-\[/.test(token)) {
        const inner = token.slice('font-['.length, -1).replace(/^['"]|['"]$/g, '')
        if (!explicitFirstFamily(inner)) {
          addFinding(file, findings, classString.start + match.index, token, 'font-[' + inner + '] 不是具名字体', 'tailwind', 'error')
        }
      }
    }
  }

  return findings
}

export function hasExplicitFontDeclaration(file, context) {
  const fontTokens = (context.design && context.design.fontTokens) || {}
  for (const declaration of file.view.css.declarations) {
    if (!FONT_PROPERTY.test(declaration.property)) continue
    if (verdict(declaration.value, fontTokens).ok) return true
  }
  if (file.view.js) {
    for (const prop of file.view.js.styleProps) {
      if (!/^fontFamily$/i.test(prop.property)) continue
      if (verdict(prop.value, fontTokens).ok) return true
    }
  }
  for (const classString of file.view.classStrings) {
    for (const token of classString.value.split(/\s+/)) {
      if (/^font-\[/.test(token)) {
        const inner = token.slice('font-['.length, -1).replace(/^['"]|['"]$/g, '')
        if (explicitFirstFamily(inner)) return true
      }
    }
  }
  return false
}
