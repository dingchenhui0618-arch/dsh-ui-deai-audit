import { isChatContext, isControlContext, isStandaloneEmoji } from '../parse/html.js'
import { makeFinding } from './helpers.js'

const FUNCTIONAL_COPY_ATTRIBUTES = new Set(['title', 'placeholder', 'aria-label', 'alt', 'value', 'aria-description'])
const FUNCTIONAL_KINDS = new Set(['title', 'placeholder', 'aria-label', 'ariaLabel', 'alt', 'label'])

export function findEmojis(text) {
  const results = []
  const regex = /\p{Extended_Pictographic}/gu
  let match
  while ((match = regex.exec(String(text || ''))) !== null) {
    results.push({ value: match[0], index: match.index })
  }
  return results
}

function insideJsxElement(text, offset, tags) {
  const source = String(text || '')
  for (const tag of tags) {
    const close = source.toLowerCase().lastIndexOf('</' + tag, offset)
    const open = source.toLowerCase().lastIndexOf('<' + tag, offset)
    if (open > close) {
      // The open tag must still be a tag, not a string fragment.
      if (/<[A-Za-z]/.test(source.slice(open, open + tag.length + 1))) return true
    }
  }
  return false
}

export function checkEmoji(file, context) {
  const findings = []
  const rule = 'emoji'
  const html = file.view.html

  if (html) {
    for (const node of html.textNodes) {
      const emojis = findEmojis(node.text)
      if (emojis.length === 0) continue
      if (isChatContext(node.element)) continue
      const control = isControlContext(node.element)
      const standalone = isStandaloneEmoji(node.text)
      for (const emoji of emojis) {
        findings.push(makeFinding(
          file,
          rule,
          node.start + emoji.index,
          control || standalone
            ? '功能 UI 使用 emoji 图标（' + emoji.value + '）；emoji 跨系统渲染不一致'
            : '文案里出现 emoji（' + emoji.value + '）；只允许聊天语气，不要用于功能图标',
          control || standalone
            ? '换成同一套线性 SVG 图标，描边 1.5–2px'
            : '保留文案信息，去掉 emoji；聊天内容不受此规则约束',
          control || standalone ? 'error' : 'warning',
          { value: emoji.value, kind: 'text' },
        ))
      }
    }

    for (const attribute of html.attributes) {
      const emojis = findEmojis(attribute.value)
      if (emojis.length === 0) continue
      const functional = FUNCTIONAL_COPY_ATTRIBUTES.has(attribute.name) || isControlContext(attribute.element)
      for (const emoji of emojis) {
        findings.push(makeFinding(
          file,
          rule,
          attribute.start + emoji.index,
          functional
            ? attribute.name + ' 用 emoji 表达功能语义（' + emoji.value + '），读屏与跨平台都不可靠'
            : attribute.name + ' 里出现 emoji（' + emoji.value + '）；确认它不是图标',
          functional ? '改成文字标签或线性 SVG 图标' : '确认该 emoji 只属于文案语气',
          functional ? 'error' : 'warning',
          { value: emoji.value, kind: 'attribute' },
        ))
      }
    }
  }

  const js = file.view.js
  if (js) {
    for (const string of js.strings) {
      if (string.dynamic || string.isImport || string.isClass) continue
      const emojis = findEmojis(string.value)
      if (emojis.length === 0) continue
      const standalone = isStandaloneEmoji(string.value)
      const functional = FUNCTIONAL_KINDS.has(string.uiKind)
      if (!standalone && !functional && !string.isUi) continue
      for (const emoji of emojis) {
        findings.push(makeFinding(
          file,
          rule,
          string.start + 1 + emoji.index,
          standalone || functional
            ? '功能 UI 字符串用 emoji 作为图标/标签（' + emoji.value + '）'
            : '文案字符串里出现 emoji（' + emoji.value + '）；只允许聊天语气',
          standalone || functional
            ? '改成文字标签或线性 SVG 图标'
            : '保留信息，去掉 emoji',
          standalone || functional ? 'error' : 'warning',
          { value: emoji.value, kind: 'string' },
        ))
      }
    }

    for (const node of js.jsxText) {
      const emojis = findEmojis(node.text)
      if (emojis.length === 0) continue
      const standalone = isStandaloneEmoji(node.text)
      const control = insideJsxElement(file.text, node.start, ['button', 'a', 'label', 'summary', 'nav'])
      for (const emoji of emojis) {
        findings.push(makeFinding(
          file,
          rule,
          node.start + emoji.index,
          standalone || control
            ? 'JSX 功能控件使用 emoji 图标（' + emoji.value + '）'
            : 'JSX 文案里出现 emoji（' + emoji.value + '）；只允许聊天语气',
          standalone || control ? '换成线性 SVG 图标' : '保留文案信息，去掉 emoji',
          standalone || control ? 'error' : 'warning',
          { value: emoji.value, kind: 'jsx' },
        ))
      }
    }
  }

  for (const declaration of file.view.css.declarations) {
    if (!/^content$/i.test(declaration.property)) continue
    const emojis = findEmojis(declaration.value)
    for (const emoji of emojis) {
      findings.push(makeFinding(
        file,
        rule,
        declaration.valueStart + emoji.index,
        'CSS content 用 emoji 充当图标（' + emoji.value + '）',
        '改用 SVG 图标，或把 emoji 留在聊天文案里',
        'error',
        { value: emoji.value, kind: 'css-content' },
      ))
    }
  }

  return findings
}
