// Host half of dsh-ui-deai-audit.
//
// Registers one agent tool (`ui_deai_audit`) and one panel route
// (`/dsh-ui-deai-audit`). The tool runs the same engine as the CLI, writes
// report.json / report.html under the plugin's data directory, and returns a
// compact result. All registrations are effects so an unload removes them.

import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { extname, join, resolve } from 'node:path'
import { runAudit } from './audit.js'
import { renderReportHtml } from './report-html.js'
import { collectFiles } from './scanner.js'
import { attachScreenshot, captureScreenshot, detectDefaultPage, findBrowser } from './screenshot.js'

export const name = 'dsh-ui-deai-audit'
export const inject = ['webServer', 'tools']

const MAX_HISTORY = 10
const MAX_FINDINGS_IN_TOOL = 40

function dshHome() {
  const fromEnv = process.env.DSH_HOME
  if (typeof fromEnv === 'string' && fromEnv.length > 0) return fromEnv
  return join(homedir(), '.dsh')
}

function sendJson(res, status, body) {
  const text = JSON.stringify(body)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(text)
}

function sendFile(res, path, contentType) {
  try {
    const buffer = readFileSync(path)
    res.statusCode = 200
    res.setHeader('content-type', contentType)
    res.setHeader('content-length', String(buffer.length))
    res.setHeader('cache-control', 'no-store')
    res.end(buffer)
  } catch (error) {
    sendJson(res, 404, { error: 'artifact not found' })
  }
}

function readBody(req) {
  return new Promise(function (resolvePromise) {
    let raw = ''
    req.on('data', function (chunk) {
      raw += chunk
      if (raw.length > 1024 * 1024) req.destroy()
    })
    req.on('end', function () {
      try {
        resolvePromise(raw.length > 0 ? JSON.parse(raw) : {})
      } catch (error) {
        resolvePromise({})
      }
    })
    req.on('error', function () {
      resolvePromise({})
    })
  })
}

function methodFromUrl(url) {
  const path = String(url || '').split('?')[0]
  const rest = path.replace(/^\/dsh-ui-deai-audit\/?/, '')
  return rest || 'state'
}

function isLoopbackRequest(req) {
  const address = req && req.socket && req.socket.remoteAddress
  if (typeof address !== 'string' || address.length === 0) return true
  return /^(?:127\.|::1$|::ffff:127\.)/.test(address)
}

function compactToolResult(report, artifacts) {
  return {
    ok: true,
    pass: report.pass,
    score: report.score,
    root: report.root,
    summary: report.summary,
    rules: report.rules.map((rule) => ({
      id: rule.id,
      status: rule.status,
      errors: rule.errors,
      warnings: rule.warnings,
    })),
    findings: report.findings.slice(0, MAX_FINDINGS_IN_TOOL).map((finding) => ({
      path: finding.path,
      line: finding.line,
      column: finding.column,
      rule: finding.rule,
      severity: finding.severity,
      message: finding.message,
      fix: finding.fix,
      snippet: finding.snippet,
    })),
    artifacts: artifacts,
    screenshot: report.screenshot,
  }
}

function renderToolText(report) {
  const lines = []
  lines.push('UI 去 AI 味审计：' + (report.pass ? 'PASS' : 'BLOCKED') + ' · score ' + report.score)
  lines.push('root: ' + report.root)
  lines.push('files: ' + report.summary.files + ' · errors: ' + report.summary.errors + ' · warnings: ' + report.summary.warnings)
  lines.push('')
  for (const rule of report.rules) {
    lines.push(rule.id + ': ' + rule.status + ' (' + rule.errors + ' 阻断 / ' + rule.warnings + ' 警告)')
  }
  if (report.findings.length > 0) {
    lines.push('')
    lines.push('阻断/警告（最多 ' + MAX_FINDINGS_IN_TOOL + ' 条）：')
    for (const finding of report.findings.slice(0, MAX_FINDINGS_IN_TOOL)) {
      lines.push('- ' + finding.path + ':' + finding.line + ':' + finding.column + ' [' + finding.severity + '/' + finding.rule + '] ' + finding.message)
      if (finding.fix) lines.push('  改法：' + finding.fix)
    }
    if (report.findings.length > MAX_FINDINGS_IN_TOOL) {
      lines.push('… 还有 ' + (report.findings.length - MAX_FINDINGS_IN_TOOL) + ' 条，见 report.json')
    }
  } else {
    lines.push('')
    lines.push('没有阻断项；警告项与截图仍需人工确认。')
  }
  if (report.screenshot && report.screenshot.status === 'captured') {
    lines.push('')
    lines.push('真实截图：' + report.screenshot.path + ' (' + report.screenshot.width + '×' + report.screenshot.height + ')')
  } else {
    lines.push('')
    lines.push('截图：' + (report.screenshot ? report.screenshot.status + ' · ' + (report.screenshot.reason || '') : '未请求'))
  }
  return lines.join('\n')
}

export function apply(ctx, config) {
  const settings = config && typeof config === 'object' ? config : {}
  const dataDir = typeof settings.dataDir === 'string'
    ? settings.dataDir
    : join(dshHome(), 'ui-deai-audit')
  const configuredRoot = typeof settings.defaultRoot === 'string' ? settings.defaultRoot : ''
  const shouldCapture = settings.screenshot !== false

  const state = {
    lastReport: null,
    lastRoot: configuredRoot,
    lastPage: '',
    lastError: '',
    lastRunAt: '',
    history: [],
    running: false,
  }

  function resolveRoot(input, exec) {
    const raw = typeof input === 'string' && input.trim().length > 0
      ? input.trim()
      : (state.lastRoot || configuredRoot)
    if (raw.length === 0) {
      const failure = new Error('缺少审计根目录；请给 ui_deai_audit 传 root，或在配置里设 defaultRoot')
      failure.code = 'NO_ROOT'
      throw failure
    }
    let base = process.cwd()
    const workingDirectory = ctx.get('workingDirectory')
    if (workingDirectory !== undefined && exec && exec.agent !== undefined) {
      try {
        const current = workingDirectory.get(exec.agent)
        if (typeof current === 'string' && current.length > 0) base = current
      } catch (error) {
        // fall back to process.cwd()
      }
    }
    return resolve(base, raw)
  }

  function auditAndWrite(root, options) {
    const settingsForRun = options || {}
    const collection = collectFiles(root, {
      maxFiles: Number(settings.maxFiles) || 400,
      ignorePaths: settingsForRun.ignorePaths || [],
    })
    const report = runAudit(collection, {
      maxFiles: Number(settings.maxFiles) || 400,
      ignorePaths: settingsForRun.ignorePaths || [],
    })

    const page = typeof settingsForRun.page === 'string' && settingsForRun.page.length > 0
      ? resolve(root, settingsForRun.page)
      : detectDefaultPage(root, collection.files)

    if (shouldCapture && settingsForRun.screenshot !== false) {
      if (page === undefined) {
        attachScreenshot(report, { status: 'skipped', reason: '没有找到 HTML 入口；用 page 指定' })
      } else {
        const shot = captureScreenshot({
          page: page,
          out: join(dataDir, 'screenshot.png'),
          browser: settingsForRun.browser || settings.browser,
          width: Number(settingsForRun.width) || 1440,
          height: Number(settingsForRun.height) || 900,
        })
        attachScreenshot(report, shot)
        state.lastPage = page
      }
    } else {
      attachScreenshot(report, { status: 'skipped', reason: '本次审计关闭了截图' })
    }

    mkdirSync(dataDir, { recursive: true })
    const jsonPath = join(dataDir, 'report.json')
    const htmlPath = join(dataDir, 'report.html')
    writeFileSync(jsonPath, JSON.stringify(report, null, 2) + '\n', 'utf8')
    writeFileSync(htmlPath, renderReportHtml(report), 'utf8')

    state.lastReport = report
    state.lastRoot = root
    state.lastRunAt = report.generatedAt
    state.lastError = ''
    state.history.unshift({
      at: report.generatedAt,
      root: report.root,
      pass: report.pass,
      score: report.score,
      files: report.summary.files,
      errors: report.summary.errors,
      warnings: report.summary.warnings,
      screenshot: report.screenshot ? report.screenshot.status : 'skipped',
    })
    if (state.history.length > MAX_HISTORY) state.history.length = MAX_HISTORY

    return {
      report: report,
      artifacts: {
        json: '/dsh-ui-deai-audit/report.json',
        html: '/dsh-ui-deai-audit/report',
        screenshot: report.screenshot && report.screenshot.status === 'captured'
          ? '/dsh-ui-deai-audit/asset/screenshot.png'
          : null,
        jsonPath: jsonPath,
        htmlPath: htmlPath,
        screenshotPath: report.screenshot && report.screenshot.status === 'captured' ? report.screenshot.path : null,
      },
    }
  }

  function publicState() {
    return {
      configured: { root: configuredRoot, dataDir: dataDir, screenshot: shouldCapture },
      report: state.lastReport,
      artifacts: state.lastReport === null ? null : {
        json: '/dsh-ui-deai-audit/report.json',
        html: '/dsh-ui-deai-audit/report',
        screenshot: state.lastReport.screenshot && state.lastReport.screenshot.status === 'captured'
          ? '/dsh-ui-deai-audit/asset/screenshot.png'
          : null,
      },
      history: state.history,
      running: state.running,
      lastError: state.lastError,
      lastRunAt: state.lastRunAt,
    }
  }

  const toolContext = {
    name: 'ui_deai_audit',
    description: '对真实 HTML/CSS/TSX 产物执行六条去 AI 味交付门槛（4/8pt 间距、禁大面积渐变、图标不用 emoji、字体显式指定、文案给信息、颜色先 token），返回带文件行号与真实浏览器截图的报告。交付前用它，不要靠肉眼。',
    parameters: {
      type: 'object',
      properties: {
        root: {
          type: 'string',
          description: '要审计的目录或文件，绝对或相对当前工作目录。',
        },
        page: {
          type: 'string',
          description: '真实截图用的 HTML 入口；省略时自动找 index.html。',
        },
        screenshot: {
          type: 'boolean',
          description: '是否调用本机浏览器截真实 PNG，默认 true。',
        },
      },
      required: ['root'],
      additionalProperties: false,
    },
    output: {
      schema: {
        type: 'object',
        properties: {
          ok: { type: 'boolean' },
          pass: { type: 'boolean' },
          score: { type: 'number' },
          root: { type: 'string' },
          summary: { type: 'object' },
          rules: { type: 'array' },
          findings: { type: 'array' },
          artifacts: { type: 'object' },
          screenshot: { type: 'object' },
        },
        required: ['ok', 'pass', 'score', 'root', 'summary', 'rules', 'findings'],
        additionalProperties: true,
      },
      render(args, value) {
        const text = value && value.__text ? value.__text : 'UI 去 AI 味审计完成'
        return [{ type: 'text', text: text }]
      },
    },
    async execute(args, exec) {
      const options = args && typeof args === 'object' ? args : {}
      const root = resolveRoot(options.root, exec)
      state.running = true
      try {
        const output = auditAndWrite(root, {
          page: options.page,
          screenshot: options.screenshot,
        })
        const compact = compactToolResult(output.report, output.artifacts)
        compact.__text = renderToolText(output.report)
        // A top-level text is what the model reads; keep the structured value
        // for renderers that inspect the tool result.
        return compact
      } catch (error) {
        state.lastError = String((error && error.message) || error)
        throw error
      } finally {
        state.running = false
      }
    },
    presentCall(args) {
      const root = args && typeof args === 'object' && typeof args.root === 'string' ? args.root : '(root)'
      return {
        card: 'generic',
        title: 'UI 去 AI 味审计 · ' + root,
        kind: 'other',
        rawInput: args,
        locations: [],
      }
    },
    isConcurrencySafe() {
      return false
    },
    timeoutMs: 120000,
  }

  ctx.effect(function () {
    return ctx.tools.register(toolContext)
  })

  // The panel is the disposable half: if the route cannot register, the tool
  // gate must keep working.
  ctx.effect(function () {
    let disposeRoute
    try {
      disposeRoute = ctx.webServer.register({
        kind: 'prefix',
        path: '/dsh-ui-deai-audit',
        handler: async function (req, res) {
          try {
            if (!isLoopbackRequest(req)) {
              sendJson(res, 403, { error: 'local access only' })
              return
            }
            const method = methodFromUrl(req.url)
            if (req.method === 'GET' || req.method === 'HEAD') {
              if (method === 'state') {
                sendJson(res, 200, publicState())
                return
              }
              if (method === 'report' || method === 'report.html') {
                if (state.lastReport === null) {
                  sendJson(res, 404, { error: 'no report yet' })
                  return
                }
                sendFile(res, join(dataDir, 'report.html'), 'text/html; charset=utf-8')
                return
              }
              if (method === 'report.json') {
                if (state.lastReport === null) {
                  sendJson(res, 404, { error: 'no report yet' })
                  return
                }
                sendFile(res, join(dataDir, 'report.json'), 'application/json; charset=utf-8')
                return
              }
              if (method === 'asset/screenshot.png') {
                if (state.lastReport === null || state.lastReport.screenshot === null ||
                  state.lastReport.screenshot.status !== 'captured') {
                  sendJson(res, 404, { error: 'no screenshot' })
                  return
                }
                sendFile(res, state.lastReport.screenshot.path, 'image/png')
                return
              }
              if (method === 'state') {
                sendJson(res, 200, publicState())
                return
              }
              sendJson(res, 404, { error: 'unknown method' })
              return
            }

            if (req.method !== 'POST') {
              sendJson(res, 405, { error: 'method not allowed' })
              return
            }
            const body = await readBody(req)
            if (method === 'audit') {
              const root = resolveRoot(body.root, undefined)
              state.running = true
              try {
                const output = auditAndWrite(root, {
                  page: typeof body.page === 'string' ? body.page : undefined,
                  screenshot: body.screenshot === undefined ? shouldCapture : Boolean(body.screenshot),
                })
                sendJson(res, 200, {
                  ok: true,
                  report: output.report,
                  artifacts: output.artifacts,
                  history: state.history,
                })
              } finally {
                state.running = false
              }
              return
            }
            if (method === 'clear') {
              state.history.length = 0
              state.lastError = ''
              sendJson(res, 200, { ok: true })
              return
            }
            sendJson(res, 404, { error: 'unknown method' })
          } catch (error) {
            state.lastError = String((error && error.message) || error)
            sendJson(res, 500, { error: state.lastError })
          }
        },
      })
    } catch (error) {
      disposeRoute = undefined
    }
    return function () {
      if (typeof disposeRoute === 'function') disposeRoute()
    }
  })
}

export function browserAvailability() {
  return findBrowser(undefined) !== undefined
}
