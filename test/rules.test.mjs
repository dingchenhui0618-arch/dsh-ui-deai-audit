import { strict as assert } from 'node:assert'
import test from 'node:test'
import { auditTextSources } from '../src/audit.js'

const NOW = '2026-12-01T00:00:00.000Z'

function audit(text, path) {
  return auditTextSources([{ path: path, text: text }], { now: NOW })
}

function only(report, rule) {
  return report.findings.filter((finding) => finding.rule === rule)
}

const TOKENS = ':root{--bg:#07080b;--surface:#0e1016;--border:#242833;--text:#f4f5f7;--muted:#9298a6;--accent:#7aa2ff}'

const GOOD_CSS = TOKENS + 'body{font-family:"Inter","Noto Sans SC",sans-serif;background:var(--bg);color:var(--text);padding:16px}'

test('spacing: 13px and 26px are blocked, grid values pass', () => {
  const report = audit('body{\n  padding:13px 26px;\n  gap:7px;\n}', 'bad.css')
  const spacing = only(report, 'spacing')
  assert.equal(spacing.length, 3)
  assert.equal(spacing[0].line, 2)
  assert.equal(spacing[0].severity, 'error')
  assert.match(spacing[0].message, /13px/)
  assert.match(spacing[0].fix, /12px/)

  const good = audit('body{\n  padding:8px 16px;\n  gap:24px;\n}', 'good.css')
  assert.equal(only(good, 'spacing').length, 0)
})

test('spacing: rem equivalents and calc px terms are judged on the grid', () => {
  const report = audit('body{padding:1.5rem;margin:1.75rem;gap:calc(100% - 13px)}', 'bad.css')
  const spacing = only(report, 'spacing')
  assert.equal(spacing.length, 2)
  assert.match(spacing[0].message, /1.75rem/)
  assert.match(spacing[1].message, /13px/)
})

test('spacing: Tailwind scale and arbitrary values map to px', () => {
  const report = audit('const x = <div className="p-5 gap-2.5 md:p-4 p-[13px]" />', 'bad.tsx')
  const spacing = only(report, 'spacing')
  assert.equal(spacing.length, 3)
  assert.ok(spacing.some((finding) => finding.value === 'p-5'))
  assert.ok(spacing.some((finding) => finding.value === 'gap-2.5'))
  assert.ok(spacing.some((finding) => finding.value === 'p-[13px]'))
  assert.ok(!spacing.some((finding) => finding.value === 'md:p-4'))
})

test('spacing: CSS-in-JS numeric values are treated as px', () => {
  const report = audit('const s = <div style={{ padding: 13, marginTop: 14, gap: 8 }} />', 'bad.tsx')
  const spacing = only(report, 'spacing')
  assert.equal(spacing.length, 2)
  assert.ok(spacing.some((finding) => finding.message.includes('padding: 13px')))
  assert.ok(spacing.some((finding) => finding.message.includes('margin-top: 14px')))
})

test('gradient: full-bleed hero is an error, a small badge is a warning', () => {
  const report = audit('.hero{min-height:100vh;background:linear-gradient(135deg,#2e1065,#1d4ed8)}', 'page.css')
  const gradient = only(report, 'gradient')
  assert.equal(gradient.length, 1)
  assert.equal(gradient[0].severity, 'error')
  assert.match(gradient[0].message, /大面积渐变/)

  const small = audit('.badge{background:linear-gradient(90deg,#fff,#000)}', 'page.css')
  const warning = only(small, 'gradient')
  assert.equal(warning.length, 1)
  assert.equal(warning[0].severity, 'warning')
})

test('gradient: Tailwind gradient combined with min-h-screen is blocked', () => {
  const report = audit('const x = <div className="min-h-screen bg-gradient-to-r from-purple-500 to-blue-500" />', 'bad.tsx')
  const gradient = only(report, 'gradient')
  assert.equal(gradient.length, 1)
  assert.equal(gradient[0].severity, 'error')
})

test('emoji: controls and standalone icons are blocked, chat text is allowed', () => {
  const html = [
    '<button>🚀 Launch</button>',
    '<span class="icon">🔥</span>',
    '<p class="chat">Hey 👋</p>',
    '<p>今天 👋</p>',
  ].join('\n')
  const report = audit(html, 'page.html')
  const emoji = only(report, 'emoji')
  assert.equal(emoji.filter((finding) => finding.severity === 'error').length, 2)
  assert.equal(emoji.filter((finding) => finding.severity === 'warning').length, 1)
  assert.ok(emoji.some((finding) => finding.kind === 'text' && finding.severity === 'error'))
  assert.ok(emoji.some((finding) => finding.kind === 'text' && finding.severity === 'warning'))
})

test('emoji: control labels and CSS content are blocked', () => {
  const html = '<button aria-label="🚀 打开">打开</button>'
  const htmlReport = audit(html, 'page.html')
  assert.equal(only(htmlReport, 'emoji').filter((finding) => finding.severity === 'error').length, 1)

  const css = '.icon::before{content:"🚀"}'
  const cssReport = audit(css, 'page.css')
  assert.equal(only(cssReport, 'emoji').length, 1)
})

test('fonts: Arial is blocked and a named stack passes', () => {
  const bad = audit('body{font-family:Arial,sans-serif}', 'bad.css')
  const fonts = only(bad, 'fonts')
  assert.ok(fonts.some((finding) => finding.severity === 'error' && /arial/i.test(finding.message)))
  assert.ok(fonts.some((finding) => finding.kind === 'project'))

  const good = audit(GOOD_CSS, 'good.css')
  assert.equal(only(good, 'fonts').length, 0)
})

test('fonts: font token var() and Tailwind explicit family pass', () => {
  const css = ':root{--font-sans:"Inter","Noto Sans SC",sans-serif}body{font-family:var(--font-sans)}'
  const report = audit(css, 'tokens.css')
  assert.equal(only(report, 'fonts').length, 0)

  const tailwind = audit('const x = <div className="font-[\'Inter\']" />', 'good.tsx')
  assert.equal(only(tailwind, 'fonts').length, 0)

  const generic = audit('const x = <div className="font-sans" />', 'bad.tsx')
  assert.ok(only(generic, 'fonts').some((finding) => finding.severity === 'error'))
})

test('fonts: a project with no font declaration reports one project error', () => {
  const report = audit(TOKENS + 'body{background:var(--bg);color:var(--text)}', 'no-font.css')
  const fonts = only(report, 'fonts')
  assert.equal(fonts.length, 1)
  assert.equal(fonts[0].kind, 'project')
})

test('copy: greeting + emoji + exclamation is blocked, measured copy passes', () => {
  const bad = audit('<p>Hey Alex 👋 今天也要加油哦！</p>', 'bad.html')
  const copy = only(bad, 'copy')
  assert.equal(copy.length, 1)
  assert.equal(copy[0].severity, 'error')

  const good = audit('<p>Morning run · 6.2 km / 32:14</p>', 'good.html')
  assert.equal(only(good, 'copy').length, 0)
})

test('copy: a greeting alone is a warning, plain actions pass', () => {
  const greeting = audit('<p>Welcome</p>', 'bad.html')
  const copy = only(greeting, 'copy')
  assert.equal(copy.length, 1)
  assert.equal(copy[0].severity, 'warning')

  const action = audit('<button>Save changes</button>', 'good.html')
  assert.equal(only(action, 'copy').length, 0)
})

test('copy: JSX UI strings and exclamation-only copy are judged', () => {
  const bad = audit('const x = <div children="让我们一起出发！" />', 'bad.tsx')
  assert.ok(only(bad, 'copy').some((finding) => finding.severity === 'error'))

  const warning = audit('<p>Ready!</p>', 'bad.html')
  assert.ok(only(warning, 'copy').some((finding) => finding.severity === 'warning'))
})

test('colors: literals outside tokens are blocked, all six tokens pass', () => {
  const bad = audit('body{background:#000;color:#fff}', 'bad.css')
  const colors = only(bad, 'colors')
  assert.ok(colors.filter((finding) => finding.severity === 'error').length >= 2)
  assert.ok(colors.some((finding) => finding.kind === 'missing-tokens'))

  const good = audit(GOOD_CSS, 'good.css')
  assert.equal(only(good, 'colors').length, 0)
})

test('colors: component-scoped custom property is still hard-coded', () => {
  const report = audit(TOKENS + '.card{--local:#fff;color:var(--local)}', 'bad.css')
  const colors = only(report, 'colors')
  assert.ok(colors.some((finding) => finding.kind === 'scoped-token'))
})

test('colors: var() and color-mix with tokens pass, a literal inside color-mix fails', () => {
  const good = audit(TOKENS + 'body{background:color-mix(in srgb,var(--bg) 80%,var(--surface))}', 'good.css')
  assert.equal(only(good, 'colors').length, 0)

  const bad = audit(TOKENS + 'body{color:color-mix(in srgb,var(--text) 80%,#000)}', 'bad.css')
  assert.ok(only(bad, 'colors').some((finding) => finding.severity === 'error'))
})

test('colors: Tailwind arbitrary color is an error, palette class is a warning', () => {
  const report = audit('const x = <div className="bg-[#fff] text-blue-500" />', 'bad.tsx')
  const colors = only(report, 'colors')
  assert.ok(colors.some((finding) => finding.kind === 'tailwind-arbitrary' && finding.severity === 'error'))
  assert.ok(colors.some((finding) => finding.kind === 'palette' && finding.severity === 'warning'))
})

test('colors: a JS token file supplies the six roles', () => {
  const tsx = [
    'export const tokens = { bg: "#07080b", surface: "#0e1016", border: "#242833", text: "#f4f5f7", muted: "#9298a6", accent: "#7aa2ff" }',
    'const x = <div style={{ color: tokens.text }} />',
  ].join('\n')
  const report = audit(tsx, 'tokens.ts')
  assert.equal(only(report, 'colors').length, 0)
})

test('findings expose the exact 1-based line and column', () => {
  const report = audit('body{\n  color:#fff;\n}', 'bad.css')
  const finding = only(report, 'colors').find((item) => item.kind === 'css')
  assert.equal(finding.line, 2)
  assert.equal(finding.column, 9)
  assert.match(finding.snippet, /color:#fff/)
})

test('deai-audit-disable-next-line suppresses the named rule only', () => {
  const spacing = '/* deai-audit-disable-next-line spacing */\nbody{padding:13px}'
  const report = audit(spacing, 'page.css')
  assert.equal(only(report, 'spacing').length, 0)

  const emoji = '<!-- deai-audit-disable-next-line emoji -->\n<button>🚀 Launch</button>'
  const html = audit(emoji, 'page.html')
  assert.equal(only(html, 'emoji').length, 0)

  const wrongRule = '/* deai-audit-disable-next-line colors */\nbody{padding:13px}'
  const wrong = audit(wrongRule, 'page.css')
  assert.equal(only(wrong, 'spacing').length, 1)
})
