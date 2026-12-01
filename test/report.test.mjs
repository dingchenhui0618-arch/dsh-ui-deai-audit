import { strict as assert } from 'node:assert'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { auditDirectory } from '../src/audit.js'
import { renderReportHtml, renderReportMarkdown } from '../src/report-html.js'
import { attachScreenshot } from '../src/screenshot.js'

const here = dirname(fileURLToPath(import.meta.url))
const BAD = resolve(here, 'fixtures', 'bad')
const SHOT = resolve(here, '..', 'docs', 'showcase.png')

function blockedReport() {
  const report = auditDirectory(BAD)
  attachScreenshot(report, {
    status: 'captured',
    path: SHOT,
    page: 'test/fixtures/bad/index.html',
    width: 1440,
    height: 900,
    browser: 'chrome',
    bytes: 12345,
    capturedAt: '2026-12-01T00:00:00.000Z',
  })
  return report
}

test('HTML report embeds the screenshot and all six rule cards', () => {
  const html = renderReportHtml(blockedReport())
  assert.match(html, /data:image\/png;base64,/i)
  assert.match(html, /BLOCKED/)
  assert.match(html, /六条硬门槛/)
  assert.match(html, /逐行定位/)
  assert.match(html, /颜色 token/)
  assert.match(html, /--bg:/)
  assert.equal((html.match(/class="rule-card/g) || []).length, 6)
  const reportCss = html.slice(html.indexOf('<style>'), html.indexOf('</style>'))
  assert.ok(!/linear-gradient/i.test(reportCss), 'report artwork must not use large gradients')
})

test('HTML report escapes untrusted finding text', () => {
  const report = blockedReport()
  report.findings.unshift({
    rule: 'copy',
    severity: 'error',
    path: 'index.html',
    line: 1,
    column: 1,
    snippet: '<script>alert(1)</script>',
    message: '<script>alert(1)</script>',
    fix: '<img src=x onerror=alert(1)>',
    value: '" onmouseover="alert(1)',
  })
  const html = renderReportHtml(report)
  assert.ok(!html.includes('<script>alert(1)</script>'))
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'))
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'))
})

test('markdown report includes rule table and file:line findings', () => {
  const report = blockedReport()
  const markdown = renderReportMarkdown(report)
  assert.match(markdown, /# UI 去 AI 味审计 · BLOCKED/)
  assert.match(markdown, /spacing/)
  assert.match(markdown, /index\.html:\d+:\d+/)
})

test('HTML report uses host-independent design tokens and an explicit font stack', () => {
  const html = renderReportHtml(blockedReport())
  assert.match(html, /--font-sans:"Inter"/)
  assert.match(html, /font-family:var\(--font-sans\)/)
  assert.match(html, /--font-mono:"JetBrains Mono"/)
  assert.match(html, /--surface:#0d0e12/)
  assert.match(html, /color-mix\(in srgb,var\(--/i)
})
