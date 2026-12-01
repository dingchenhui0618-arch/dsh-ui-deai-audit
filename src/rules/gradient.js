import {
  classStringCoversLargeArea,
  makeFinding,
  selectorCoversLargeArea,
} from './helpers.js'

const GRADIENT = /(?:linear|radial|conic)-gradient\s*\(/i
const GRADIENT_PROPERTY = /^(?:background|background-image|background-color|mask|mask-image|-webkit-mask-image|border-image|border-image-source)$/i

function isLargeInlineStyle(value, text, offset) {
  if (/(?:100|9\d)vh/i.test(String(value))) return true
  const nearby = String(text || '').slice(Math.max(0, offset - 320), offset + 320)
  return /(?:minHeight|height)\s*:\s*['"]?(?:100|9\d)vh/i.test(nearby)
}

export function checkGradient(file, context) {
  const findings = []
  const rule = 'gradient'

  for (const declaration of file.view.css.declarations) {
    const isGradientProperty = GRADIENT_PROPERTY.test(declaration.property)
    const isGradientToken = declaration.property.startsWith('--') && /(?:bg|background|gradient|hero|cover)/i.test(declaration.property)
    if (!isGradientProperty && !isGradientToken) continue
    if (!GRADIENT.test(declaration.value)) continue
    const selector = declaration.inline ? '[inline]' : declaration.selector
    const large = declaration.inline
      ? isLargeInlineStyle(declaration.value, file.text, declaration.start)
      : selectorCoversLargeArea(selector, declaration.rule && declaration.rule.text)
    findings.push(makeFinding(
      file,
      rule,
      declaration.valueStart,
      large
        ? '大面积渐变：' + selector + ' 覆盖根级或整屏区域，背景应压成近黑/近白纯色'
        : '组件内渐变：面积无法静态证明 ≤10%，交付前需人工确认只用于局部光晕',
      large
        ? '移除渐变；彩色只留在局部光晕、描边、数据强调或图标上'
        : '缩小渐变容器，或改成纯色 + 局部 accent；不要让它铺满页面',
      large ? 'error' : 'warning',
      { value: declaration.value, kind: 'css' },
    ))
  }

  if (file.view.js) {
    for (const prop of file.view.js.styleProps) {
      const property = String(prop.property).replace(/([A-Z])/g, '-$1').toLowerCase()
      if (!GRADIENT_PROPERTY.test(property)) continue
      if (!GRADIENT.test(String(prop.value))) continue
      const large = isLargeInlineStyle(prop.value, file.text, prop.start)
      findings.push(makeFinding(
        file,
        rule,
        prop.start,
        large
          ? '内联样式在整屏容器上使用渐变，属于大面积渐变'
          : '内联样式里出现渐变；请确认容器面积，交付门槛只禁止大面积渐变',
        large ? '移除渐变，改用纯色 token' : '缩小容器或改用纯色 token',
        large ? 'error' : 'warning',
        { value: prop.value, kind: 'inline' },
      ))
    }
  }

  for (const classString of file.view.classStrings) {
    const large = classStringCoversLargeArea(classString.value)
    const regex = /[^\s]+/g
    let match
    while ((match = regex.exec(classString.value)) !== null) {
      const token = match[0]
      const isGradientClass =
        /^bg-gradient-/.test(token) ||
        (/^bg-\[/.test(token) && /gradient/i.test(token))
      if (!isGradientClass) continue
      findings.push(makeFinding(
        file,
        rule,
        classString.start + match.index,
        large
          ? 'Tailwind 渐变类与整屏高度/根容器组合，属于大面积渐变'
          : 'Tailwind 渐变类出现在组件 class 中；确认面积不超过 10%',
        large ? '移除 bg-gradient-*；背景用纯色 token' : '改用纯色 token，或把渐变缩到局部元素',
        large ? 'error' : 'warning',
        { value: token, kind: 'tailwind' },
      ))
    }
  }

  return findings
}
