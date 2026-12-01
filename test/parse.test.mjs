import { strict as assert } from 'node:assert'
import test from 'node:test'
import { parseCss, parseInlineStyle } from '../src/parse/css.js'
import { parseHtml } from '../src/parse/html.js'
import { parseJs } from '../src/parse/js.js'
import { createFileRecord } from '../src/scanner.js'

test('CSS parser keeps custom properties, selectors and offsets', () => {
  const css = ':root{\n  --bg:#07080b;\n  --surface:#0e1016;\n}\n.card{\n  padding:13px;\n  font-family:Arial,sans-serif;\n}'
  const parsed = parseCss(css, 0)
  assert.equal(parsed.customProperties.length, 2)
  assert.equal(parsed.customProperties[0].property, '--bg')
  assert.equal(parsed.customProperties[0].selector, ':root')
  assert.equal(parsed.customProperties[0].value, '#07080b')
  const card = parsed.rules.find((rule) => rule.selector === '.card')
  assert.ok(card)
  assert.equal(card.declarations.length, 2)
  assert.equal(card.declarations[0].property, 'padding')
  assert.equal(card.declarations[0].value, '13px')
  assert.equal(parsed.declarations.find((d) => d.property === 'padding').valueStart, css.indexOf('13px'))
})

test('CSS parser ignores comments and semicolons inside url()', () => {
  const css = '/* padding:13px */\n.hero{background:url(data:image/png;base64,abc);padding:8px}'
  const parsed = parseCss(css, 0)
  assert.equal(parsed.declarations.length, 2)
  assert.equal(parsed.declarations[0].property, 'background')
  assert.equal(parsed.declarations[1].property, 'padding')
  assert.equal(parsed.declarations[1].value, '8px')
})

test('inline style parsing maps absolute offsets', () => {
  const parsed = parseInlineStyle('padding:13px;color:#fff', 100)
  assert.equal(parsed.declarations.length, 2)
  assert.equal(parsed.declarations[0].start, 100)
  assert.equal(parsed.declarations[0].valueStart, 108)
  assert.equal(parsed.declarations[0].selector, '[inline]')
})

test('HTML scanner captures style blocks, text, attributes and classes', () => {
  const html = '<!doctype html><html><head><style>:root{--bg:#fff}</style></head><body><button title="🚀 Open">🚀 Launch</button><p>Hey Alex</p><div class="icon">🔥</div></body></html>'
  const parsed = parseHtml(html)
  assert.equal(parsed.styleBlocks.length, 1)
  assert.ok(parsed.styleBlocks[0].text.includes('--bg'))
  const buttonTitle = parsed.attributes.find((attribute) => attribute.name === 'title')
  assert.ok(buttonTitle)
  assert.equal(buttonTitle.value, '🚀 Open')
  const iconClass = parsed.classStrings.find((item) => item.value === 'icon')
  assert.ok(iconClass)
  const buttonText = parsed.textNodes.find((node) => node.text.includes('Launch'))
  assert.ok(buttonText)
  assert.equal(buttonText.element.tag, 'button')
  const iconText = parsed.textNodes.find((node) => node.text.trim() === '🔥')
  assert.ok(iconText)
  assert.equal(iconText.element.attrs.class, 'icon')
})

test('JS scanner extracts style props, class strings, JSX text and strings', () => {
  const tsx = [
    'const a = <div className="p-5 bg-[#fff] min-h-screen">',
    '  Launch',
    '</div>',
    'const styles = <span style={{ padding: 13, color: "#fff", fontFamily: "Arial" }} />',
    'const copy = <p children="Hey Alex 👋" />',
  ].join('\n')
  const parsed = parseJs(tsx)
  assert.ok(parsed.strings.some((string) => string.value === 'p-5 bg-[#fff] min-h-screen' && string.isClass))
  assert.ok(parsed.strings.some((string) => string.value === 'Hey Alex 👋' && string.isUi && string.uiKind === 'children'))
  assert.ok(parsed.styleProps.some((prop) => prop.property === 'padding' && String(prop.value) === '13'))
  assert.ok(parsed.styleProps.some((prop) => prop.property === 'fontFamily' && prop.value === 'Arial'))
  assert.equal(parsed.styleProps.find((prop) => prop.property === 'padding').start, tsx.indexOf('13'))
  assert.ok(parsed.jsxText.some((node) => node.text.trim() === 'Launch'))
})

test('file records map offsets to 1-based line and column', () => {
  const file = createFileRecord('a.css', 'a\nbb\nccc', {})
  assert.equal(file.lineOf(0), 0)
  assert.equal(file.lineOf(2), 1)
  assert.equal(file.lineOf(6), 2)
  assert.equal(file.columnOf(6), 2)
  assert.equal(file.excerptAt(6), 'ccc')
})
