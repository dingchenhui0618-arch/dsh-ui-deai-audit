import {
  COLOR_PROPERTY,
  findColorLiterals,
  isTokenFile,
  isTokenSelector,
  makeFinding,
} from './helpers.js'

const TAILWIND_COLOR = /^(?:bg|text|border|ring|fill|stroke|from|via|to|shadow|outline|decoration|caret|accent)-\[(.+)\]$/
const PALETTE = /^(?:bg|text|border|ring|fill|stroke|from|via|to|shadow|outline)-((?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black)(?:-\d{2,3})?)$/

function kebabCase(property) {
  return String(property || '').replace(/([A-Z])/g, '-$1').toLowerCase()
}

function maskDynamicColors(value) {
  return String(value || '')
    .replace(/url\([^)]*\)/g, (part) => ' '.repeat(part.length))
    .replace(/var\([^)]*\)/g, (part) => ' '.repeat(part.length))
    .replace(/env\([^)]*\)/g, (part) => ' '.repeat(part.length))
}

function literalsIn(value) {
  return findColorLiterals(maskDynamicColors(value))
}

function allowsLiteralSource(file) {
  return isTokenFile(file.path)
}

function add(file, findings, offset, literal, property, kind) {
  findings.push(makeFinding(
    file,
    'colors',
    offset,
    property + ' 使用硬编码颜色 ' + literal + '，绕过了颜色 token',
    '把颜色收进 :root 的 bg / surface / border / text / muted / accent 六个数，组件只写 var(--token)',
    'error',
    { value: literal, kind: kind },
  ))
}

export function checkColors(file, context) {
  const findings = []

  for (const declaration of file.view.css.declarations) {
    const property = declaration.property
    const isTokenDefinition = property.startsWith('--')
    if (isTokenDefinition) {
      if (isTokenSelector(declaration.selector)) continue
      const literals = literalsIn(declaration.value)
      for (const literal of literals) {
        findings.push(makeFinding(
          file,
          'colors',
          declaration.valueStart + literal.index,
          '自定义颜色写在组件作用域 ' + declaration.selector + '，仍然是硬编码',
          '把 ' + property + ' 移到 :root token 块；组件只引用变量',
          'error',
          { value: literal.value, kind: 'scoped-token' },
        ))
      }
      continue
    }
    if (!COLOR_PROPERTY.test(property)) continue
    if (allowsLiteralSource(file)) continue
    const literals = literalsIn(declaration.value)
    for (const literal of literals) {
      add(file, findings, declaration.valueStart + literal.index, literal.value, property, 'css')
    }
  }

  if (file.view.js) {
    for (const prop of file.view.js.styleProps) {
      const property = kebabCase(prop.property)
      if (!COLOR_PROPERTY.test(property)) continue
      if (allowsLiteralSource(file)) continue
      const literals = literalsIn(prop.value)
      for (const literal of literals) {
        add(file, findings, prop.start + literal.index, literal.value, property, 'inline')
      }
    }
  }

  for (const classString of file.view.classStrings) {
    const regex = /[^\s]+/g
    let match
    while ((match = regex.exec(classString.value)) !== null) {
      const token = match[0]
      const colorArbitrary = TAILWIND_COLOR.exec(token)
      if (colorArbitrary) {
        const literals = literalsIn(colorArbitrary[1])
        for (const literal of literals) {
          add(file, findings, classString.start + match.index, literal.value, token, 'tailwind-arbitrary')
        }
        continue
      }
      const palette = PALETTE.exec(token)
      if (palette) {
        findings.push(makeFinding(
          file,
          'colors',
          classString.start + match.index,
          '固定调色板类 ' + token + ' 没有映射到项目 token',
          '改用 bg-surface / text-muted 这类语义 token，或先把它登记进六个数',
          'warning',
          { value: token, kind: 'palette' },
        ))
      }
    }
  }

  return findings
}

export function checkRequiredTokens(file, context) {
  const design = context.design || {}
  const missing = design.missing || []
  if (missing.length === 0) return []
  const offset = 0
  return [makeFinding(
    file,
    'colors',
    offset,
    '颜色 token 缺 ' + missing.join(', ') + '；组件里无法只靠 var(--token) 完成配色',
    '在 :root 一次给齐 bg / surface / border / text / muted / accent 六个数，再写组件样式',
    'error',
    { value: missing.join(','), kind: 'missing-tokens' },
  )]
}
