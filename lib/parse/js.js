// Offset-preserving JavaScript/TSX scanner. It does not compile TSX; it finds
// the four shapes the gates can judge without a type checker:
//   - string literals and JSX text (copy / emoji / Tailwind classes)
//   - inline style objects (`style={{ padding: 13, color: '#fff' }}`)
//   - CSS-in-JS template literals (`styled.div\`...\``, `css\`...\``)
//   - comments (excluded from findings, but their offsets remain exact)

function skipLineComment(text, index) {
  const end = text.indexOf('\n', index + 2)
  return end < 0 ? text.length : end + 1
}

function skipBlockComment(text, index) {
  const end = text.indexOf('*/', index + 2)
  return end < 0 ? text.length : end + 2
}

function readString(text, index) {
  const quote = text[index]
  let i = index + 1
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2
      continue
    }
    if (text[i] === quote) {
      return { start: index, end: i + 1, value: text.slice(index + 1, i), quote: quote, dynamic: false }
    }
    if (text[i] === '\n' && quote !== '`') {
      return { start: index, end: i, value: text.slice(index + 1, i), quote: quote, dynamic: false }
    }
    i += 1
  }
  return { start: index, end: text.length, value: text.slice(index + 1), quote: quote, dynamic: false }
}

function readTemplate(text, index) {
  let i = index + 1
  let dynamic = false
  while (i < text.length) {
    if (text[i] === '\\') {
      i += 2
      continue
    }
    if (text[i] === '`') {
      return {
        start: index,
        end: i + 1,
        value: text.slice(index + 1, i),
        quote: '`',
        dynamic: dynamic,
      }
    }
    if (text[i] === '$' && text[i + 1] === '{') {
      dynamic = true
      let depth = 1
      i += 2
      while (i < text.length && depth > 0) {
        if (text[i] === '/' && text[i + 1] === '/') {
          i = skipLineComment(text, i)
          continue
        }
        if (text[i] === '/' && text[i + 1] === '*') {
          i = skipBlockComment(text, i)
          continue
        }
        if (text[i] === '"' || text[i] === "'") {
          i = readString(text, i).end
          continue
        }
        if (text[i] === '`') {
          i = readTemplate(text, i).end
          continue
        }
        if (text[i] === '{') depth += 1
        else if (text[i] === '}') depth -= 1
        i += 1
      }
      continue
    }
    i += 1
  }
  return { start: index, end: text.length, value: text.slice(index + 1), quote: '`', dynamic: dynamic }
}

function insideAny(offset, intervals) {
  for (const interval of intervals) {
    if (offset >= interval.start && offset < interval.end) return true
  }
  return false
}

function preceding(text, start, length) {
  const from = Math.max(0, start - (length || 180))
  return text.slice(from, start)
}

function classifyString(text, record) {
  const before = preceding(text, record.start, 220)
  const trimmed = before.replace(/[\s({[]+$/g, '')
  const isImport = /(?:^|\s)(?:import|export\s+.*\s+from|from|require)\s*(?:\(|\s)/.test(before) && /(?:import|from|require)/.test(trimmed)
  const isClass =
    /className\s*=\s*(?:\{\s*)?$/.test(trimmed) ||
    /(?:class|classes)\s*=\s*$/.test(trimmed) ||
    /(?:clsx|classNames|cn|cx)\s*\(\s*$/.test(trimmed)
  const uiMatch = /(title|placeholder|aria-label|ariaLabel|alt|label|description|emptyState|empty|tooltip|children|heading|subtitle|copy|text)\s*[:=]\s*$/.exec(trimmed)
  const isCssTemplate =
    /(?:styled(?:\.[A-Za-z0-9_$]+)?|css|createGlobalStyle|keyframes|injectGlobal)\s*$/.test(trimmed)
  return {
    isImport: isImport,
    isClass: isClass,
    isUi: uiMatch !== null,
    uiKind: uiMatch ? uiMatch[1] : undefined,
    isCssTemplate: isCssTemplate,
  }
}

function findStyleObjects(text, stringsAndComments) {
  const entries = []
  const regex = /\b(?:style|sx)\s*=\s*\{\{/g
  let match
  while ((match = regex.exec(text)) !== null) {
    if (insideAny(match.index, stringsAndComments)) continue
    const open = text.indexOf('{', match.index)
    const objectOpen = text.indexOf('{', open + 1)
    if (objectOpen < 0) continue
    let depth = 0
    let i = objectOpen
    let close = -1
    while (i < text.length) {
      const ch = text[i]
      if (ch === '"' || ch === "'" || ch === '`') {
        i = readString(text, i).end
        continue
      }
      if (ch === '{') depth += 1
      else if (ch === '}') {
        depth -= 1
        if (depth === 0) {
          close = i
          break
        }
      }
      i += 1
    }
    if (close < 0) continue
    const bodyStart = objectOpen + 1
    const body = text.slice(bodyStart, close)
    const entryRegex = /(['"]?)([A-Za-z][A-Za-z0-9-]*)\1\s*:\s*(?:'([^']*)'|"([^"]*)"|`([^`]*)`|(-?\d+(?:\.\d+)?))/g
    let entry
    while ((entry = entryRegex.exec(body)) !== null) {
      const value = entry[3] !== undefined ? entry[3]
        : entry[4] !== undefined ? entry[4]
          : entry[5] !== undefined ? entry[5]
            : entry[6]
      const valueIndex = entry.index + entry[0].lastIndexOf(String(value))
      entries.push({
        property: entry[2],
        value: value,
        start: bodyStart + valueIndex,
        end: bodyStart + valueIndex + String(value).length,
        raw: entry[0],
      })
    }
  }
  return entries
}

function findJsxText(text, excluded) {
  const nodes = []
  const regex = />([^<>{}]{1,400})</g
  let match
  while ((match = regex.exec(text)) !== null) {
    const contentStart = match.index + 1
    if (insideAny(contentStart, excluded)) continue
    const value = match[1]
    if (!/[\p{L}\p{N}\p{Extended_Pictographic}]/u.test(value)) continue
    const trimmed = value.trim()
    if (trimmed.length === 0) continue
    // Avoid obvious comparison/code fragments that happen to sit between > and <.
    if (/[=;`]|\b(?:return|const|let|var|=>)\b/.test(trimmed)) continue
    nodes.push({
      text: value,
      start: contentStart,
      end: contentStart + value.length,
      inferred: true,
    })
  }
  return nodes
}

export function parseJs(text) {
  const strings = []
  const comments = []
  const cssSnippets = []
  const excluded = []
  let i = 0

  while (i < text.length) {
    const ch = text[i]
    if (ch === '/' && text[i + 1] === '/') {
      const end = skipLineComment(text, i)
      comments.push({ start: i, end: end })
      excluded.push({ start: i, end: end })
      i = end
      continue
    }
    if (ch === '/' && text[i + 1] === '*') {
      const end = skipBlockComment(text, i)
      comments.push({ start: i, end: end })
      excluded.push({ start: i, end: end })
      i = end
      continue
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      const record = ch === '`' ? readTemplate(text, i) : readString(text, i)
      const classification = classifyString(text, record)
      const enriched = Object.assign({}, record, classification)
      strings.push(enriched)
      excluded.push({ start: record.start, end: record.end })
      if (classification.isCssTemplate && !record.dynamic) {
        cssSnippets.push({ text: record.value, start: record.start + 1, end: record.end - 1 })
      }
      i = record.end
      continue
    }
    i += 1
  }

  const styleProps = findStyleObjects(text, excluded)
  const jsxText = findJsxText(text, excluded)

  return {
    strings: strings,
    comments: comments,
    cssSnippets: cssSnippets,
    styleProps: styleProps,
    jsxText: jsxText,
  }
}

export function splitClassTokens(value) {
  if (typeof value !== 'string') return []
  return value
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length > 0 && token.includes('-'))
}
