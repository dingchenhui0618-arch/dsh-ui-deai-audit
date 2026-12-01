import { strict as assert } from 'node:assert'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { auditDirectory, auditTextSources, RULES } from '../src/audit.js'
import { attachScreenshot } from '../src/screenshot.js'

const here = dirname(fileURLToPath(import.meta.url))
const FIXTURES = resolve(here, 'fixtures')

function auditFixture(name) {
  return auditDirectory(resolve(FIXTURES, name))
}

test('good fixture passes all six gates with all six colour tokens', () => {
  const report = auditFixture('good')
  assert.equal(report.pass, true)
  assert.equal(report.summary.errors, 0)
  assert.equal(report.summary.warnings, 0)
  assert.equal(report.summary.files, 1)
  assert.equal(report.summary.passedRules, 6)
  assert.ok(report.rules.every((rule) => rule.status === 'pass'))
  assert.deepEqual(report.design.missing, [])
  for (const role of ['bg', 'surface', 'border', 'text', 'muted', 'accent']) {
    assert.ok(report.design.colors[role], 'role ' + role + ' is present')
  }
})

test('bad fixture fails all six gates and keeps file:line evidence', () => {
  const report = auditFixture('bad')
  assert.equal(report.pass, false)
  assert.ok(report.summary.errors > 0)
  assert.equal(report.summary.failedRules, 6)
  assert.ok(report.rules.every((rule) => rule.status === 'fail'))
  assert.ok(report.findings.every((finding) => finding.line >= 1 && finding.column >= 1))
  assert.ok(report.findings.every((finding) => finding.snippet.length > 0))
  const color = report.findings.find((finding) => finding.rule === 'colors')
  assert.ok(color)
  assert.match(color.path, /index\.html$/)
  assert.equal(color.line > 0, true)
})

test('gate score and summary counts are consistent', () => {
  const report = auditFixture('bad')
  assert.equal(report.summary.findings, report.findings.length)
  assert.equal(report.summary.errors, report.findings.filter((finding) => finding.severity === 'error').length)
  assert.equal(report.summary.warnings, report.findings.filter((finding) => finding.severity === 'warning').length)
  assert.equal(report.score, Math.max(0, 100 - report.summary.errors * 10 - report.summary.warnings * 2))
  assert.equal(report.gate.pass, report.pass)
})

test('findings are sorted by path, line, column and rule', () => {
  const sources = [
    { path: 'z.css', text: 'body{padding:13px;color:#fff}' },
    { path: 'a.css', text: 'body{padding:13px;color:#fff}' },
  ]
  const report = auditTextSources(sources, { now: '2026-12-01T00:00:00.000Z' })
  const sorted = report.findings.slice().sort((a, b) => {
    if (a.path !== b.path) return a.path.localeCompare(b.path)
    if (a.line !== b.line) return a.line - b.line
    if (a.column !== b.column) return a.column - b.column
    return a.rule.localeCompare(b.rule)
  })
  assert.deepEqual(report.findings, sorted)
})

test('generatedAt is deterministic when now is supplied', () => {
  const report = auditTextSources([{ path: 'a.css', text: 'body{color:#fff}' }], { now: '2026-01-01T00:00:00.000Z' })
  assert.equal(report.generatedAt, '2026-01-01T00:00:00.000Z')
  assert.equal(report.schemaVersion, 1)
  assert.equal(report.tool.name, 'dsh-ui-deai-audit')
})

test('screenshot metadata is attached honestly when capture is skipped', () => {
  const report = auditFixture('good')
  attachScreenshot(report, { status: 'skipped', reason: 'no browser' })
  assert.equal(report.screenshot.status, 'skipped')
  assert.equal(report.screenshot.reason, 'no browser')
  assert.equal('path' in report.screenshot, false)
})

test('an empty source set is refused instead of producing a fake pass', () => {
  assert.throws(
    () => auditTextSources([], { now: '2026-01-01T00:00:00.000Z' }),
    /no auditable HTML\/CSS\/TSX files/,
  )
})

test('RULES metadata is the six agreed gates', () => {
  assert.deepEqual(RULES.map((rule) => rule.id), ['spacing', 'gradient', 'emoji', 'fonts', 'copy', 'colors'])
  assert.equal(RULES.length, 6)
})
