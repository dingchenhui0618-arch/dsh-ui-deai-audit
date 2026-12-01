// A small CSS scanner that keeps byte offsets.
//
// It is not a full CSS parser: it understands comments, strings, nesting and
// at-rules well enough to locate declarations and their selectors, which is
// what the six gates need. Offsets are absolute on the original file so a
// finding can always print an exact line and column.

function skipComment(text, index) {
  const end = text.indexOf('*/', index + 2)
  return end < 0 ? text.length : end + 2
}

function skipString(text, index) {
  const quote = text[index]
  let i = index + 1
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2
      continue
    }
    if (text[i] === quote) return i + 1
    if (text[i] === '\n') return i
    i += 1
  }
  return text.length
}

function findTopLevelColon(text, start, end) {
  let i = start
  let paren = 0
  let bracket = 0
  while (i < end) {
    const ch = text[i]
    if (ch === '/' && text[i + 1] === '*') {
      i = skipComment(text, i)
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipString(text, i)
      continue
    }
    if (ch === '(') paren += 1
    else if (ch === ')') paren = Math.max(0, paren - 1)
    else if (ch === '[') bracket += 1
    else if (ch === ']') bracket = Math.max(0, bracket - 1)
    else if (ch === ':' && paren === 0 && bracket === 0) return i
    i += 1
  }
  return -1
}

function parseDeclaration(text, start, end, base, context) {
  const colon = findTopLevelColon(text, start, end)
  if (colon < 0) return null
  const rawProperty = text.slice(start, colon).trim()
  if (!/^(?:--[A-Za-z0-9_-]+|-?[A-Za-z_][A-Za-z0-9_-]*)$/.test(rawProperty)) return null
  const property = rawProperty.toLowerCase()
  let valueStart = colon + 1
  while (valueStart < end && /\s/.test(text[valueStart])) valueStart += 1
  let valueEnd = end
  while (valueEnd > valueStart && /\s/.test(text[valueEnd - 1])) valueEnd -= 1
  const value = text.slice(valueStart, valueEnd)
  return {
    selector: context.selector,
    atRule: context.atRule,
    inline: context.inline === true,
    property: property,
    rawProperty: rawProperty,
    value: value,
    start: base + start,
    valueStart: base + valueStart,
    valueEnd: base + valueEnd,
    end: base + end,
    rule: undefined,
  }
}

function finalizeContext(context, text, base) {
  if (context.decls.length === 0) return
  const rule = {
    selector: context.selector,
    prelude: context.prelude,
    atRule: context.atRule,
    inline: context.inline === true,
    start: base + context.start,
    end: base + context.end,
    text: text.slice(context.start, context.end),
    declarations: context.decls,
  }
  for (const declaration of context.decls) declaration.rule = rule
  context.rule = rule
}

export function parseCss(cssText, base) {
  const offsetBase = base || 0
  const text = cssText
  const declarations = []
  const rules = []
  const customProperties = []
  const stack = []
  let i = 0
  let topStart = 0

  function top() {
    return stack.length > 0 ? stack[stack.length - 1] : undefined
  }

  while (i < text.length) {
    const ch = text[i]
    if (ch === '/' && text[i + 1] === '*') {
      i = skipComment(text, i)
      continue
    }
    if (ch === '"' || ch === "'") {
      i = skipString(text, i)
      continue
    }
    if (ch === '(' || ch === '[') {
      // Skip a balanced group so `;` inside url(...) or [data-x=";"] does not
      // terminate a declaration.
      const open = ch
      const close = ch === '(' ? ')' : ']'
      let depth = 1
      i += 1
      while (i < text.length && depth > 0) {
        const inner = text[i]
        if (inner === '/' && text[i + 1] === '*') {
          i = skipComment(text, i)
          continue
        }
        if (inner === '"' || inner === "'") {
          i = skipString(text, i)
          continue
        }
        if (inner === open) depth += 1
        else if (inner === close) depth -= 1
        i += 1
      }
      continue
    }
    if (ch === '{') {
      const current = top()
      const start = current ? current.declStart : topStart
      const prelude = text.slice(start, i).trim()
      const context = {
        prelude: prelude,
        selector: prelude,
        atRule: prelude.startsWith('@'),
        inline: false,
        start: start,
        end: i,
        declStart: i + 1,
        decls: [],
        parent: current,
      }
      stack.push(context)
      if (current) current.declStart = i + 1
      i += 1
      continue
    }
    if (ch === ';') {
      const current = top()
      if (current) {
        if (current.declStart < i) {
          const declaration = parseDeclaration(text, current.declStart, i, offsetBase, current)
          if (declaration) {
            current.decls.push(declaration)
            declarations.push(declaration)
            if (declaration.property.startsWith('--')) customProperties.push(declaration)
          }
        }
        current.declStart = i + 1
      } else {
        topStart = i + 1
      }
      i += 1
      continue
    }
    if (ch === '}') {
      const current = top()
      if (current) {
        if (current.declStart < i) {
          const declaration = parseDeclaration(
            text,
            current.declStart,
            i,
            offsetBase,
            current,
          )
          if (declaration) {
            current.decls.push(declaration)
            declarations.push(declaration)
            if (declaration.property.startsWith('--')) customProperties.push(declaration)
          }
        }
        current.end = i + 1
        finalizeContext(current, text, offsetBase)
        if (current.rule) rules.push(current.rule)
        stack.pop()
        const parent = top()
        if (parent) parent.declStart = i + 1
        else topStart = i + 1
      } else {
        topStart = i + 1
      }
      i += 1
      continue
    }
    i += 1
  }

  while (stack.length > 0) {
    const current = stack.pop()
    if (current.declStart < text.length) {
      const declaration = parseDeclaration(text, current.declStart, text.length, offsetBase, current)
      if (declaration) {
        current.decls.push(declaration)
        declarations.push(declaration)
        if (declaration.property.startsWith('--')) customProperties.push(declaration)
      }
    }
    current.end = text.length
    finalizeContext(current, text, offsetBase)
    if (current.rule) rules.push(current.rule)
  }

  return { declarations: declarations, rules: rules, customProperties: customProperties }
}

// `style="padding: 13px"` on an HTML/JSX element is a declaration list, not a
// full stylesheet. Parse it with the same property/value logic.
export function parseInlineStyle(value, base) {
  const offsetBase = base || 0
  const declarations = []
  let start = 0
  let i = 0
  while (i <= value.length) {
    const ch = i === value.length ? ';' : value[i]
    if (ch === ';') {
      if (start < i) {
        const declaration = parseDeclaration(
          value,
          start,
          i,
          offsetBase,
          { selector: '[inline]', atRule: false, inline: true },
        )
        if (declaration) declarations.push(declaration)
      }
      start = i + 1
    }
    i += 1
  }
  const rule = {
    selector: '[inline]',
    prelude: '[inline]',
    atRule: false,
    inline: true,
    start: offsetBase,
    end: offsetBase + value.length,
    text: value,
    declarations: declarations,
  }
  for (const declaration of declarations) declaration.rule = rule
  return { declarations: declarations, rules: declarations.length > 0 ? [rule] : [], customProperties: declarations.filter((d) => d.property.startsWith('--')) }
}

export function selectorCoversLargeArea(selector, ruleText) {
  const normalized = String(selector || '').toLowerCase()
  const rootish = /(^|,)\s*(html|body|:root|#root|#app|#__next|#__layout|\.app|\.page|\.hero|\.shell)(\s|$|:|\.|\[)/.test(normalized)
  if (rootish) return true
  const text = String(ruleText || '').toLowerCase()
  const viewportHeight = /(?:min-height|max-height|height)\s*:\s*(?:100|9\d)vh/.test(text)
  const fullInset = /inset\s*:\s*0/.test(text) && /position\s*:\s*(fixed|absolute)/.test(text)
  const screenClass = /\bmin-h-screen\b|\bh-screen\b|\bmin-h-\[100vh\]/.test(text)
  return viewportHeight || fullInset || screenClass
}

export function classStringCoversLargeArea(classString) {
  return /\b(?:min-h-screen|h-screen|min-h-\[100(?:vh|dvh)\]|h-\[100(?:vh|dvh)\])\b/.test(String(classString || ''))
}
