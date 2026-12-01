// Offset-preserving HTML scanner. It extracts the parts the gates need:
// <style> blocks, inline style attributes, text nodes (with ancestor context),
// and UI-copy attributes. It deliberately does not build a DOM.

import { parseInlineStyle } from './css.js'

const CONTROL_TAGS = new Set([
  'a', 'button', 'input', 'select', 'option', 'label', 'nav', 'menu',
  'summary', 'details', 'tab', 'dialog',
])

const COPY_ATTRIBUTES = new Set([
  'title', 'placeholder', 'aria-label', 'alt', 'value', 'aria-description',
])

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'wbr',
])

function findTagEnd(text, start) {
  let i = start + 1
  let quote = ''
  while (i < text.length) {
    const ch = text[i]
    if (quote) {
      if (ch === '\\') {
        i += 2
        continue
      }
      if (ch === quote) quote = ''
      i += 1
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      i += 1
      continue
    }
    if (ch === '>') return i
    i += 1
  }
  return text.length - 1
}

function parseAttributes(text, tagStart, tagEnd, tagName) {
  const attrs = {}
  const records = []
  let i = tagStart + 1 + tagName.length
  while (i < tagEnd) {
    while (i < tagEnd && /\s/.test(text[i])) i += 1
    if (i >= tagEnd || text[i] === '/' || text[i] === '>') break
    const nameStart = i
    while (i < tagEnd && !/[\s=/>]/.test(text[i])) i += 1
    const name = text.slice(nameStart, i)
    if (name.length === 0) {
      i += 1
      continue
    }
    while (i < tagEnd && /\s/.test(text[i])) i += 1
    let value = ''
    let valueStart = i
    let quote = ''
    if (text[i] === '=') {
      i += 1
      while (i < tagEnd && /\s/.test(text[i])) i += 1
      if (text[i] === '"' || text[i] === "'") {
        quote = text[i]
        i += 1
        valueStart = i
        const end = text.indexOf(quote, i)
        const stop = end < 0 || end > tagEnd ? tagEnd : end
        value = text.slice(i, stop)
        i = stop + 1
      } else {
        valueStart = i
        while (i < tagEnd && !/[\s>]/.test(text[i])) i += 1
        value = text.slice(valueStart, i)
      }
    }
    const lower = name.toLowerCase()
    attrs[lower] = value
    records.push({
      name: lower,
      rawName: name,
      value: value,
      start: tagStart + nameStart,
      valueStart: tagStart + valueStart,
      quote: quote,
    })
  }
  return { attrs: attrs, records: records }
}

export function parseHtml(text) {
  const styleBlocks = []
  const inlineStyles = []
  const textNodes = []
  const attributes = []
  const classStrings = []
  const elements = []
  const stack = []

  let i = 0
  while (i < text.length) {
    const lt = text.indexOf('<', i)
    if (lt < 0) break
    if (text.startsWith('<!--', lt)) {
      const end = text.indexOf('-->', lt + 4)
      i = end < 0 ? text.length : end + 3
      continue
    }
    if (text.startsWith('<![CDATA[', lt)) {
      const end = text.indexOf(']]>', lt + 9)
      i = end < 0 ? text.length : end + 3
      continue
    }
    if (text.startsWith('<!', lt) || text.startsWith('<?', lt)) {
      const end = findTagEnd(text, lt)
      i = end + 1
      continue
    }

    if (text.startsWith('</', lt)) {
      const end = findTagEnd(text, lt)
      const rawName = text.slice(lt + 2, end).trim().split(/\s/)[0].toLowerCase()
      let index = stack.length - 1
      while (index >= 0 && stack[index].tag !== rawName) index -= 1
      if (index >= 0) stack.length = index
      i = end + 1
      continue
    }

    if (!/[A-Za-z]/.test(text[lt + 1] || '')) {
      // A less-than sign in text, not a tag.
      const next = text.indexOf('<', lt + 1)
      if (next < 0) break
      i = next
      continue
    }

    const tagEnd = findTagEnd(text, lt)
    const rawTag = text.slice(lt + 1, tagEnd)
    const tagName = (rawTag.match(/^[A-Za-z][A-Za-z0-9:-]*/) || [''])[0].toLowerCase()
    if (tagName === '') break
    const parsed = parseAttributes(text, lt, tagEnd, tagName)
    const attrs = parsed.attrs
    const selfClosing = /\/\s*$/.test(rawTag)

    const element = {
      tag: tagName,
      attrs: attrs,
      start: lt,
      end: tagEnd + 1,
      ancestors: stack.slice(),
    }
    elements.push(element)

    if (tagName === 'style' && !selfClosing) {
      const close = text.toLowerCase().indexOf('</style', tagEnd + 1)
      const contentEnd = close < 0 ? text.length : close
      const contentStart = tagEnd + 1
      styleBlocks.push({
        text: text.slice(contentStart, contentEnd),
        start: contentStart,
        end: contentEnd,
        attrs: attrs,
        element: element,
      })
      i = close < 0 ? text.length : text.indexOf('>', close) + 1
      continue
    }

    if (tagName === 'script' && !selfClosing) {
      const close = text.toLowerCase().indexOf('</script', tagEnd + 1)
      i = close < 0 ? text.length : text.indexOf('>', close) + 1
      continue
    }

    for (const record of parsed.records) {
      if (record.name === 'style') {
        const parsedStyle = parseInlineStyle(record.value, record.valueStart)
        for (const rule of parsedStyle.rules) {
          inlineStyles.push({
            declarations: rule.declarations,
            start: record.valueStart,
            end: record.valueStart + record.value.length,
            element: element,
          })
        }
      }
      if (record.name === 'class') {
        classStrings.push({
          value: record.value,
          start: record.valueStart,
          end: record.valueStart + record.value.length,
          element: element,
          origin: 'html',
        })
      }
      if (COPY_ATTRIBUTES.has(record.name)) {
        attributes.push({
          name: record.name,
          value: record.value,
          start: record.valueStart,
          end: record.valueStart + record.value.length,
          element: element,
          ancestors: stack.slice(),
        })
      }
    }

    if (!selfClosing && !VOID_ELEMENTS.has(tagName)) {
      stack.push(element)
    }

    let textStart = tagEnd + 1
    let nextLt = text.indexOf('<', textStart)
    if (nextLt < 0) nextLt = text.length
    if (nextLt > textStart) {
      const value = text.slice(textStart, nextLt)
      if (value.trim().length > 0) {
        textNodes.push({
          text: value,
          start: textStart,
          end: nextLt,
          element: element,
          ancestors: stack.slice(),
        })
      }
    }
    i = nextLt
  }

  return {
    styleBlocks: styleBlocks,
    inlineStyles: inlineStyles,
    textNodes: textNodes,
    attributes: attributes,
    classStrings: classStrings,
    elements: elements,
  }
}

export function isControlContext(element) {
  if (element === undefined) return false
  const ancestors = element.ancestors || []
  const chain = ancestors.concat(element)
  if (chain.some((item) => CONTROL_TAGS.has(item.tag))) return true
  const classes = chain.map((item) => (item.attrs && item.attrs.class) || '').join(' ')
  return /\b(btn|button|icon|icons|nav|tab|menu|action|control|switch|toggle|chip|badge)\b/i.test(classes)
}

export function isChatContext(element) {
  if (element === undefined) return false
  const chain = (element.ancestors || []).concat(element)
  const classes = chain.map((item) => (item.attrs && item.attrs.class) || '').join(' ')
  return /\b(chat|message|msg|prose|comment|transcript|conversation)\b/i.test(classes)
}

export function isStandaloneEmoji(value) {
  const stripped = value.replace(/[\s\u200d\ufe0f]/g, '')
  if (stripped.length === 0) return false
  return /^\p{Extended_Pictographic}+$/u.test(stripped)
}
