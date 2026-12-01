#!/usr/bin/env node
// Zero-dependency CLI. Exit codes: 0 pass, 1 gate failed, 2 usage/IO error.

import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { runAudit } from './audit.js'
import { collectFiles } from './scanner.js'
import { renderReportHtml, renderReportMarkdown } from './report-html.js'
import { attachScreenshot, captureScreenshot, detectDefaultPage } from './screenshot.js'

const HELP = `UI 去 AI 味审计 · dsh-ui-deai-audit

用法:
  ui-deai-audit <目录|文件> [选项]

选项:
  --page <file.html>      指定被审页面入口；用于真实截图
  --screenshot            调用本机 Chrome/Chromium/Edge 截真实 PNG
  --shot-out <path>       截图输出路径（默认与 --html 同目录 screenshot.png）
  --html <path>           写出独立 HTML 报告（含内嵌截图）
  --out <path>            写出 report.json
  --md <path>             写出 Markdown 摘要
  --browser <exe>         指定浏览器可执行文件
  --width <px>            截图宽度，默认 1440
  --height <px>           截图高度，默认 900
  --strict                有警告也返回 1
  --require-screenshot    截图未捕获时返回 2
  --json                  把完整 JSON 打到 stdout
  --quiet                 只输出退出码相关摘要
  --ignore <path>         忽略路径片段，可重复
  --help                  显示本帮助

示例:
  ui-deai-audit src --page public/index.html --screenshot --html report.html --out report.json
`

function parseArgs(argv) {
  const args = {
    root: undefined,
    page: undefined,
    screenshot: false,
    shotOut: undefined,
    html: undefined,
    out: undefined,
    md: undefined,
    browser: undefined,
    width: 1440,
    height: 900,
    strict: false,
    requireScreenshot: false,
    json: false,
    quiet: false,
    ignorePaths: [],
  }
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i]
    if (arg === '--help' || arg === '-h') {
      args.help = true
      continue
    }
    if (arg === '--version' || arg === '-v') {
      args.version = true
      continue
    }
    if (arg === '--json') {
      args.json = true
      continue
    }
    if (arg === '--quiet') {
      args.quiet = true
      continue
    }
    if (arg === '--strict') {
      args.strict = true
      continue
    }
    if (arg === '--screenshot') {
      args.screenshot = true
      continue
    }
    if (arg === '--require-screenshot') {
      args.requireScreenshot = true
      args.screenshot = true
      continue
    }
    if (arg.startsWith('--') && arg.includes('=')) {
      const index = arg.indexOf('=')
      const key = arg.slice(2, index)
      const value = arg.slice(index + 1)
      if (key === 'page') args.page = value
      else if (key === 'shot-out') args.shotOut = value
      else if (key === 'html') args.html = value
      else if (key === 'out') args.out = value
      else if (key === 'md') args.md = value
      else if (key === 'browser') args.browser = value
      else if (key === 'width') args.width = Number(value)
      else if (key === 'height') args.height = Number(value)
      else if (key === 'ignore') args.ignorePaths.push(value)
      else {
        const failure = new Error('unknown option: --' + key)
        failure.code = 'USAGE'
        throw failure
      }
      continue
    }
    if (arg === '--page' || arg === '--shot-out' || arg === '--html' || arg === '--out' ||
      arg === '--md' || arg === '--browser' || arg === '--width' || arg === '--height' || arg === '--ignore') {
      const value = argv[i + 1]
      if (value === undefined) {
        const failure = new Error('missing value for ' + arg)
        failure.code = 'USAGE'
        throw failure
      }
      i += 1
      if (arg === '--page') args.page = value
      else if (arg === '--shot-out') args.shotOut = value
      else if (arg === '--html') args.html = value
      else if (arg === '--out') args.out = value
      else if (arg === '--md') args.md = value
      else if (arg === '--browser') args.browser = value
      else if (arg === '--width') args.width = Number(value)
      else if (arg === '--height') args.height = Number(value)
      else if (arg === '--ignore') args.ignorePaths.push(value)
      continue
    }
    if (arg.startsWith('-')) {
      const failure = new Error('unknown option: ' + arg)
      failure.code = 'USAGE'
      throw failure
    }
    if (args.root === undefined) args.root = arg
    else {
      const failure = new Error('only one audit root is accepted; got ' + args.root + ' and ' + arg)
      failure.code = 'USAGE'
      throw failure
    }
  }
  return args
}

function printText(report, args) {
  const out = []
  out.push('UI 去 AI 味审计 · ' + (report.pass ? 'PASS' : 'BLOCKED') + ' · score ' + report.score)
  out.push('root  ' + report.root)
  out.push('files ' + report.summary.files + ' · errors ' + report.summary.errors + ' · warnings ' + report.summary.warnings + ' · rules ' + report.summary.passedRules + '/' + report.summary.rules)
  if (report.screenshot && report.screenshot.status === 'captured') {
    out.push('shot  ' + report.screenshot.path + ' (' + report.screenshot.width + '×' + report.screenshot.height + ', ' + report.screenshot.browser + ')')
  } else if (report.screenshot) {
    out.push('shot  ' + report.screenshot.status + ' · ' + (report.screenshot.reason || ''))
  }
  out.push('')
  out.push('规则')
  for (const rule of report.rules) {
    out.push('  ' + rule.id.padEnd(9) + rule.status.padEnd(6) + ' 阻断 ' + rule.errors + ' · 警告 ' + rule.warnings + '  ' + rule.title)
  }
  if (report.findings.length > 0) {
    out.push('')
    out.push('发现（最多显示 40 条）')
    for (const finding of report.findings.slice(0, 40)) {
      out.push('  ' + finding.path + ':' + finding.line + ':' + finding.column + '  [' + finding.severity + '/' + finding.rule + '] ' + finding.message)
      if (!args.quiet && finding.fix) out.push('      改法：' + finding.fix)
    }
    if (report.findings.length > 40) out.push('  … 还有 ' + (report.findings.length - 40) + ' 条')
  }
  if (report.screenshot && report.screenshot.status !== 'captured' && report.screenshot.reason) {
    out.push('')
    out.push('截图未捕获：' + report.screenshot.reason)
  }
  return out.join('\n')
}

async function main() {
  let args
  try {
    args = parseArgs(process.argv.slice(2))
  } catch (error) {
    console.error(String(error.message || error))
    console.error('')
    console.error(HELP)
    process.exitCode = 2
    return
  }

  if (args.help) {
    console.log(HELP)
    return
  }
  if (args.version) {
    const { TOOL_VERSION } = await import('./audit.js')
    console.log(TOOL_VERSION)
    return
  }
  if (args.root === undefined) {
    console.error('缺少审计根目录。\n\n' + HELP)
    process.exitCode = 2
    return
  }

  const root = resolve(args.root)
  let report
  let collection
  try {
    collection = collectFiles(root, { ignorePaths: args.ignorePaths })
    report = runAudit(collection, { ignorePaths: args.ignorePaths })
  } catch (error) {
    console.error('审计失败：' + String((error && error.message) || error))
    process.exitCode = 2
    return
  }

  const page = detectDefaultPage(root, collection.files, args.page)
  if (args.screenshot) {
    const target = resolve(args.shotOut || (args.html
      ? join(dirname(resolve(args.html)), 'screenshot.png')
      : join(tmpdir(), 'ui-deai-audit-' + Date.now() + '.png')))
    const screenshot = captureScreenshot({
      page: page || args.page,
      out: target,
      browser: args.browser,
      width: args.width,
      height: args.height,
    })
    attachScreenshot(report, screenshot)
  } else {
    report.screenshot = { status: 'skipped', reason: 'pass --screenshot with --page to capture a real browser render' }
  }

  if (args.requireScreenshot && report.screenshot.status !== 'captured') {
    console.error('要求真实截图，但未捕获：' + (report.screenshot.reason || report.screenshot.status))
    process.exitCode = 2
    return
  }

  if (args.html) {
    const htmlPath = resolve(args.html)
    mkdirSync(dirname(htmlPath), { recursive: true })
    writeFileSync(htmlPath, renderReportHtml(report), 'utf8')
  }
  if (args.out) {
    const outPath = resolve(args.out)
    mkdirSync(dirname(outPath), { recursive: true })
    writeFileSync(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
  }
  if (args.md) {
    const mdPath = resolve(args.md)
    mkdirSync(dirname(mdPath), { recursive: true })
    writeFileSync(mdPath, renderReportMarkdown(report), 'utf8')
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 2))
  } else if (!args.quiet) {
    console.log(printText(report, args))
  }

  if (!args.json) {
    if (args.out) console.log('\nJSON  ' + resolve(args.out))
    if (args.html) console.log('HTML  ' + resolve(args.html))
    if (args.md) console.log('MD    ' + resolve(args.md))
  }

  const warningsFail = args.strict && report.summary.warnings > 0
  process.exitCode = report.pass && !warningsFail ? 0 : 1
  if (warningsFail && report.pass) console.error('\n--strict：警告被当作失败。')
}

main().catch((error) => {
  console.error('未处理异常：' + String((error && error.stack) || error))
  process.exitCode = 2
})
