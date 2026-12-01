import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { captureScreenshot, detectDefaultPage, findBrowser } from '../src/screenshot.js'

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

test('detectDefaultPage prefers root index.html', () => {
  const dir = tmpdir()
  const index = join(dir, 'index.html')
  const about = join(dir, 'about.html')
  const custom = join(dir, 'custom.html')
  const files = [
    { path: 'about.html', ext: '.html', abs: about },
    { path: 'index.html', ext: '.html', abs: index },
  ]
  assert.equal(detectDefaultPage(dir, files), index)
  assert.equal(detectDefaultPage(dir, files, custom), custom)
  assert.equal(detectDefaultPage(dir, []), undefined)
})

test('captureScreenshot writes a real PNG when a browser is available', (t) => {
  if (findBrowser() === undefined) {
    t.skip('no Chrome/Chromium/Edge in this environment')
    return
  }
  const dir = mkdtempSync(join(tmpdir(), 'ui-deai-audit-shot-'))
  const page = join(dir, 'page.html')
  const out = join(dir, 'shot.png')
  writeFileSync(page, '<!doctype html><html><body style="margin:0;background:#060607;color:#f2f3f5;font-family:Inter,sans-serif"><h1 style="padding:32px;font-size:48px">UI audit</h1></body></html>', 'utf8')
  const result = captureScreenshot({ page: page, out: out, width: 640, height: 360, timeoutMs: 25000 })
  assert.equal(result.status, 'captured', result.reason)
  const buffer = readFileSync(out)
  assert.ok(buffer.length > 1000)
  assert.deepEqual(buffer.subarray(0, 8), PNG)
  rmSync(dir, { recursive: true, force: true })
})

test('captureScreenshot reports skipped when no page is supplied', () => {
  const result = captureScreenshot({ out: 'x.png' })
  assert.equal(result.status, 'skipped')
  assert.match(result.reason, /page/)
})
