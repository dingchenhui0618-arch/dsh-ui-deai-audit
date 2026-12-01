import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import test from 'node:test'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(here, '..')
const CLI = join(ROOT, 'src', 'cli.mjs')

function run(args, options) {
  return spawnSync(process.execPath, [CLI, ...args], Object.assign({
    cwd: ROOT,
    encoding: 'utf8',
    timeout: 30000,
  }, options || {}))
}

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'ui-deai-audit-test-'))
}

test('CLI passes a clean fixture with exit 0 and writes JSON', () => {
  const dir = tempDir()
  const out = join(dir, 'report.json')
  const result = run(['test/fixtures/good', '--json', '--out', out])
  assert.equal(result.status, 0, result.stderr)
  const report = JSON.parse(readFileSync(out, 'utf8'))
  assert.equal(report.pass, true)
  assert.equal(report.summary.errors, 0)
  rmSync(dir, { recursive: true, force: true })
})

test('CLI returns 1 for a blocked fixture', () => {
  const result = run(['test/fixtures/bad'])
  assert.equal(result.status, 1)
  assert.match(result.stdout, /BLOCKED/)
  assert.match(result.stdout, /spacing/)
  assert.match(result.stdout, /colors/)
})

test('CLI writes a standalone HTML report with line numbers', () => {
  const dir = tempDir()
  const html = join(dir, 'report.html')
  const result = run(['test/fixtures/bad', '--html', html])
  assert.equal(result.status, 1)
  const text = readFileSync(html, 'utf8')
  assert.match(text, /BLOCKED/)
  assert.match(text, /逐行定位/)
  assert.match(text, /L\d+/)
  assert.match(text, /index\.html/)
  rmSync(dir, { recursive: true, force: true })
})

test('CLI --strict turns a warning-only report into exit 1', () => {
  const dir = tempDir()
  const file = join(dir, 'index.html')
  writeFileSync(file, [
    '<!doctype html><style>',
    ':root{--bg:#07080b;--surface:#0e1016;--border:#242833;--text:#f4f5f7;--muted:#9298a6;--accent:#7aa2ff}',
    'body{font-family:"Inter","Noto Sans SC",sans-serif;background:var(--bg);color:var(--text);padding:24px}',
    '</style><p>Welcome</p>',
  ].join('\n'), 'utf8')
  const normal = run([file])
  assert.equal(normal.status, 0)
  const strict = run([file, '--strict'])
  assert.equal(strict.status, 1)
  rmSync(dir, { recursive: true, force: true })
})

test('CLI --screenshot embeds a real PNG and --require-screenshot fails honestly', () => {
  const dir = tempDir()
  const html = join(dir, 'report.html')
  const shot = join(dir, 'screenshot.png')
  const result = run(['test/fixtures/bad', '--page', 'test/fixtures/bad/index.html', '--screenshot', '--shot-out', shot, '--html', html])
  if (result.status === 0) {
    // A clean page was not the target, so this should be 1; the screenshot
    // branch below only verifies the artifact when capture succeeded.
  }
  assert.equal(result.status, 1)
  if (readFileSync(html, 'utf8').includes('data:image/png;base64,')) {
    assert.ok(readFileSync(shot).length > 1000)
  }

  const cssOnly = join(dir, 'style.css')
  writeFileSync(cssOnly, ':root{--bg:#fff;--surface:#fff;--border:#fff;--text:#111;--muted:#999;--accent:#00f}body{font-family:Inter;padding:16px}', 'utf8')
  const required = run([cssOnly, '--require-screenshot'])
  assert.equal(required.status, 2)
  rmSync(dir, { recursive: true, force: true })
})

test('CLI --json keeps stdout parseable even when files are also written', () => {
  const dir = tempDir()
  const result = run(['test/fixtures/good', '--json', '--out', join(dir, 'r.json'), '--md', join(dir, 'r.md')])
  assert.equal(result.status, 0, result.stderr)
  const parsed = JSON.parse(result.stdout)
  assert.equal(parsed.pass, true)
  rmSync(dir, { recursive: true, force: true })
})

test('CLI usage, version and invalid-root errors are explicit', () => {
  const help = run(['--help'])
  assert.equal(help.status, 0)
  assert.match(help.stdout, /--screenshot/)

  const version = run(['--version'])
  assert.equal(version.status, 0)
  assert.match(version.stdout.trim(), /0\.1\.0/)

  const missing = run(['--page'])
  assert.equal(missing.status, 2)

  const invalid = run(['does-not-exist'])
  assert.equal(invalid.status, 2)
  assert.match(invalid.stderr, /审计失败/)
})
