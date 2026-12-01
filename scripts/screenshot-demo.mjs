#!/usr/bin/env node
// Regenerate the demo report and its real screenshots.
//
// 1. audit examples/showcase
// 2. render the intentionally bad page to docs/showcase.png
// 3. render docs/report-demo.html with that PNG embedded
// 4. screenshot the report itself to docs/screenshot-1.png
//
// Fails if a browser cannot be found; never substitutes a fabricated thumbnail.

import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { auditDirectory } from '../src/audit.js'
import { renderReportHtml } from '../src/report-html.js'
import { attachScreenshot, captureScreenshot, findBrowser } from '../src/screenshot.js'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const docs = join(root, 'docs')
const showcase = join(root, 'examples', 'showcase')
const good = join(root, 'examples', 'good')

mkdirSync(docs, { recursive: true })

const browser = findBrowser()
if (browser === undefined) {
  console.error('No Chrome/Chromium/Edge found. Set UI_DEAI_BROWSER and rerun.')
  process.exit(1)
}

const report = auditDirectory(showcase)
const page = join(showcase, 'index.html')

const showcaseShot = captureScreenshot({
  page: page,
  out: join(docs, 'showcase.png'),
  width: 1440,
  height: 900,
  timeoutMs: 30000,
})
if (showcaseShot.status !== 'captured') {
  console.error('Showcase screenshot failed: ' + showcaseShot.reason)
  process.exit(1)
}
attachScreenshot(report, showcaseShot)

writeFileSync(join(docs, 'report-demo.json'), JSON.stringify(report, null, 2) + '\n', 'utf8')
writeFileSync(join(docs, 'report-demo.html'), renderReportHtml(report), 'utf8')

const reportShot = captureScreenshot({
  page: join(docs, 'report-demo.html'),
  out: join(docs, 'screenshot-1.png'),
  width: 1440,
  height: 2000,
  timeoutMs: 30000,
})
if (reportShot.status !== 'captured') {
  console.error('Report screenshot failed: ' + reportShot.reason)
  process.exit(1)
}

const goodReport = auditDirectory(good)
if (!goodReport.pass) {
  console.error('examples/good must pass the gate; got ' + goodReport.summary.errors + ' errors')
  process.exit(1)
}

console.log('audit  ' + showcase + ' · BLOCKED ' + report.summary.errors + ' / ' + report.summary.warnings)
console.log('show   docs/showcase.png · ' + showcaseShot.bytes + ' bytes')
console.log('html   docs/report-demo.html')
console.log('shot   docs/screenshot-1.png · ' + reportShot.bytes + ' bytes')
console.log('good   examples/good · PASS')
