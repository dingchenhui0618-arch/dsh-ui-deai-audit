import { isChatContext } from '../parse/html.js'
import { findEmojis } from './emoji.js'
import { makeFinding } from './helpers.js'

const GREETING_EN = /(?:^|[.!?]\s*)(?:hey|hello|hi|howdy|welcome|greetings)\b/i
const GREETING_ZH = /(?:^|[\s，。！？、])(?:你好|您好|嗨|哈喽|欢迎|亲|宝子|小伙伴)/
const MOTIVATIONAL = /加油|你可以的|你可以做到|让我们一起|一起出发|一起努力|开始你的|梦想|启程|let'?s|you can do it|believe in yourself|unleash|empower|journey begins|make it happen|you'?ve got this/i

function copyVerdict(value) {
  const text = String(value || '').trim()
  if (text.length === 0 || text.length > 220) return undefined
  if (/^(?:https?:|mailto:|\/|\.\/|@)/.test(text)) return undefined
  const emojiCount = findEmojis(text).length
  const exclamations = (text.match(/[!！]/g) || []).length
  const greeting = GREETING_EN.test(text) || GREETING_ZH.test(text)
  const motivational = MOTIVATIONAL.test(text)

  if (greeting && (exclamations > 0 || emojiCount > 0)) {
    return {
      severity: 'error',
      message: '问候语 + 感叹号/emoji 连发，没有给出可执行信息',
      fix: '改写成具体状态或数据，例如 "Morning run · 6.2 km / 32:14"；不要问候用户',
    }
  }
  if (motivational && (exclamations > 0 || emojiCount > 0)) {
    return {
      severity: 'error',
      message: '口号 + 感叹号/emoji 连发，属于自我鼓励而不是信息',
      fix: '删掉口号，写出完成状态、数字或下一步动作',
    }
  }
  if (greeting || motivational) {
    return {
      severity: 'warning',
      message: '文案是问候/口号，没有给出状态、数字或下一步',
      fix: '改成信息句：当前状态 + 具体数值 + 可执行动作',
    }
  }
  if (exclamations > 0 && text.length <= 48) {
    return {
      severity: 'warning',
      message: '短 UI 文案用感叹号代替信息',
      fix: '删掉感叹号，把结果或动作写清楚',
    }
  }
  return undefined
}

function add(file, findings, offset, value, verdict, kind) {
  findings.push(makeFinding(
    file,
    'copy',
    offset,
    verdict.message + '（"' + String(value).trim().slice(0, 60) + '"）',
    verdict.fix,
    verdict.severity,
    { value: value, kind: kind },
  ))
}

export function checkCopy(file, context) {
  const findings = []
  const html = file.view.html

  if (html) {
    for (const node of html.textNodes) {
      if (isChatContext(node.element)) continue
      const verdict = copyVerdict(node.text)
      if (!verdict) continue
      const leading = node.text.search(/\S/)
      add(file, findings, node.start + Math.max(0, leading), node.text, verdict, 'text')
    }
    for (const attribute of html.attributes) {
      const verdict = copyVerdict(attribute.value)
      if (!verdict) continue
      add(file, findings, attribute.start, attribute.value, verdict, 'attribute')
    }
  }

  if (file.view.js) {
    for (const string of file.view.js.strings) {
      if (string.dynamic || string.isImport || string.isClass) continue
      if (!string.isUi) continue
      const verdict = copyVerdict(string.value)
      if (!verdict) continue
      add(file, findings, string.start + 1, string.value, verdict, 'string')
    }
    for (const node of file.view.js.jsxText) {
      const verdict = copyVerdict(node.text)
      if (!verdict) continue
      const leading = node.text.search(/\S/)
      add(file, findings, node.start + Math.max(0, leading), node.text, verdict, 'jsx')
    }
  }

  return findings
}
