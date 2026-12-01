import {
  findColorLiterals,
  isNeutralColorValue,
  isTokenFile,
  isTokenSelector,
  normalizeTokenName,
  tokenRole,
} from './rules/helpers.js'

const REQUIRED_ROLES = ['bg', 'surface', 'border', 'text', 'muted', 'accent']

const COLOR_ISH = /(?:var\(|color-mix\(|gradient\(|color\()/i

function colorValue(value) {
  const text = String(value || '').trim()
  if (text.length === 0) return false
  if (findColorLiterals(text).length > 0) return true
  if (COLOR_ISH.test(text)) return true
  if (isNeutralColorValue(text)) return true
  return false
}

function collectJsTokens(file) {
  const definitions = []
  if (!file.view.js) return definitions
  const text = file.text
  if (!/(?:const|let|var)\s+(?:tokens?|theme|colors?|palette|design)\b/i.test(text)) return definitions
  const regex = /([A-Za-z][A-Za-z0-9_-]*)\s*:\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`)/g
  let match
  while ((match = regex.exec(text)) !== null) {
    const value = match[2] !== undefined ? match[2] : match[3] !== undefined ? match[3] : match[4]
    definitions.push({
      name: match[1],
      value: value,
      selector: '[js-token]',
      source: 'js',
      file: file.path,
      offset: match.index,
      color: colorValue(value),
      font: /font/i.test(match[1]),
    })
  }
  return definitions
}

export function collectDesign(files) {
  const definitions = []
  for (const file of files) {
    for (const declaration of file.view.css.declarations) {
      if (!declaration.property.startsWith('--')) continue
      if (!isTokenSelector(declaration.selector)) continue
      definitions.push({
        name: declaration.property,
        value: declaration.value,
        selector: declaration.selector,
        source: 'css',
        file: file.path,
        offset: declaration.start,
        color: colorValue(declaration.value),
        font: /font/i.test(declaration.property) || /font/i.test(declaration.value),
      })
    }
    if (isTokenFile(file.path)) {
      definitions.push(...collectJsTokens(file))
    }
  }

  const colors = {}
  for (const definition of definitions) {
    if (!definition.color) continue
    const role = tokenRole(definition.name)
    if (role === undefined || colors[role] !== undefined) continue
    colors[role] = {
      name: definition.name,
      value: definition.value,
      file: definition.file,
      offset: definition.offset,
      source: definition.source,
    }
  }

  const fontTokens = {}
  for (const definition of definitions) {
    if (!definition.font) continue
    const name = String(definition.name)
    const key = name.startsWith('--') ? name : '--' + normalizeTokenName(name)
    if (fontTokens[key] === undefined) fontTokens[key] = definition.value
  }

  const missing = REQUIRED_ROLES.filter((role) => colors[role] === undefined)
  const explicitFontToken = Object.values(fontTokens).some((value) => {
    const first = String(value).split(',')[0].trim().replace(/^["']|["']$/g, '').toLowerCase()
    if (first.length === 0) return false
    return !/^(?:serif|sans-serif|monospace|cursive|fantasy|system-ui|arial|helvetica|times|segoe ui|roboto|tahoma|verdana|calibri)$/.test(first)
  })

  return {
    definitions: definitions,
    colors: colors,
    missing: missing,
    requiredRoles: REQUIRED_ROLES,
    fontTokens: fontTokens,
    explicitFontToken: explicitFontToken,
  }
}
