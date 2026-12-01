import { strict as assert } from 'node:assert'
import { existsSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { apply } from '../src/host.js'

const here = dirname(fileURLToPath(import.meta.url))
const ROOT = resolve(here, '..')
const BAD = resolve(ROOT, 'test', 'fixtures', 'bad')

function setup(options) {
  const settings = options || {}
  const tools = []
  const routes = []
  const disposers = []
  const services = {
    workingDirectory: { get: () => settings.cwd || ROOT },
  }
  const ctx = {
    tools: {
      register(definition) {
        tools.push(definition)
        return function () {
          const index = tools.indexOf(definition)
          if (index >= 0) tools.splice(index, 1)
        }
      },
    },
    webServer: {
      register(route) {
        if (settings.registerThrows) throw new Error('webServer unavailable')
        routes.push(route)
        return function () {
          const index = routes.indexOf(route)
          if (index >= 0) routes.splice(index, 1)
        }
      },
    },
    get(name) { return services[name] },
    effect(fn) {
      const dispose = fn()
      const wrapped = typeof dispose === 'function' ? dispose : function () {}
      disposers.push(wrapped)
      return wrapped
    },
  }
  const dataDir = settings.dataDir || mkdtempSync(join(tmpdir(), 'ui-deai-audit-host-'))
  apply(ctx, { dataDir: dataDir, screenshot: false })
  return {
    dataDir: dataDir,
    tools: tools,
    routes: routes,
    dispose() {
      for (const dispose of disposers.splice(0)) dispose()
    },
  }
}

function fakeRes() {
  const result = { headers: {}, statusCode: 0, body: '' }
  result.setHeader = (name, value) => { result.headers[name.toLowerCase()] = value }
  result.end = (value) => { result.body = value === undefined ? '' : value }
  return result
}

function get(route, path, socket) {
  const res = fakeRes()
  return Promise.resolve(route.handler({ method: 'GET', url: path, socket: socket }, res)).then(() => res)
}

function post(route, path, body) {
  const res = fakeRes()
  const handlers = {}
  const req = {
    method: 'POST',
    url: path,
    on(event, listener) {
      handlers[event] = listener
      return req
    },
    destroy() {},
  }
  const pending = Promise.resolve(route.handler(req, res))
  setImmediate(() => {
    handlers.data(JSON.stringify(body))
    handlers.end()
  })
  return pending.then(() => res)
}

test('host registers the tool and the panel route', () => {
  const h = setup()
  assert.equal(h.tools.length, 1)
  assert.equal(h.tools[0].name, 'ui_deai_audit')
  assert.equal(h.routes.length, 1)
  assert.equal(h.routes[0].kind, 'prefix')
  assert.equal(h.routes[0].path, '/dsh-ui-deai-audit')
  h.dispose()
  assert.equal(h.tools.length, 0)
  assert.equal(h.routes.length, 0)
  rmSync(h.dataDir, { recursive: true, force: true })
})

test('tool execution audits a real fixture and writes artifacts', async () => {
  const h = setup()
  const tool = h.tools[0]
  const result = await tool.execute({ root: BAD, screenshot: false }, { agent: { id: 'a1' } })
  assert.equal(result.ok, true)
  assert.equal(result.pass, false)
  assert.equal(result.summary.errors > 0, true)
  assert.equal(result.rules.length, 6)
  assert.ok(result.findings.length > 0)
  assert.match(result.__text, /BLOCKED/)
  assert.ok(existsSync(result.artifacts.jsonPath))
  assert.ok(existsSync(result.artifacts.htmlPath))
  const state = await get(h.routes[0], '/dsh-ui-deai-audit/state')
  const payload = JSON.parse(state.body)
  assert.equal(payload.report.pass, false)
  assert.equal(payload.report.summary.errors, result.summary.errors)
  assert.equal(payload.artifacts.html, '/dsh-ui-deai-audit/report')
  h.dispose()
  rmSync(h.dataDir, { recursive: true, force: true })
})

test('POST /audit runs the same engine and returns the report', async () => {
  const h = setup()
  const res = await post(h.routes[0], '/dsh-ui-deai-audit/audit', { root: BAD, screenshot: false })
  assert.equal(res.statusCode, 200)
  const payload = JSON.parse(res.body)
  assert.equal(payload.ok, true)
  assert.equal(payload.report.pass, false)
  assert.ok(payload.report.findings.length > 0)
  h.dispose()
  rmSync(h.dataDir, { recursive: true, force: true })
})

test('the panel route serves state, report HTML and JSON', async () => {
  const h = setup()
  await h.tools[0].execute({ root: BAD, screenshot: false }, { agent: { id: 'a1' } })

  const state = await get(h.routes[0], '/dsh-ui-deai-audit/state')
  assert.equal(JSON.parse(state.body).report.pass, false)

  const html = await get(h.routes[0], '/dsh-ui-deai-audit/report')
  assert.match(String(html.body), /^<!doctype html>/)

  const json = await get(h.routes[0], '/dsh-ui-deai-audit/report.json')
  assert.equal(JSON.parse(json.body).pass, false)

  const missingShot = await get(h.routes[0], '/dsh-ui-deai-audit/asset/screenshot.png')
  assert.equal(missingShot.statusCode, 404)
  h.dispose()
  rmSync(h.dataDir, { recursive: true, force: true })
})

test('the panel route refuses non-loopback requesters', async () => {
  const h = setup()
  const res = await get(h.routes[0], '/dsh-ui-deai-audit/state', { remoteAddress: '10.0.0.9' })
  assert.equal(res.statusCode, 403)
  h.dispose()
  rmSync(h.dataDir, { recursive: true, force: true })
})

test('a webServer that refuses registration does not take the tool down', async () => {
  const h = setup({ registerThrows: true })
  assert.equal(h.routes.length, 0)
  assert.equal(h.tools.length, 1)
  const result = await h.tools[0].execute({ root: BAD, screenshot: false }, { agent: { id: 'a1' } })
  assert.equal(result.pass, false)
  h.dispose()
  assert.equal(h.tools.length, 0)
  rmSync(h.dataDir, { recursive: true, force: true })
})

test('tool refuses an empty root with an actionable error', async () => {
  const h = setup()
  await assert.rejects(
    () => h.tools[0].execute({}, { agent: { id: 'a1' } }),
    /缺少审计根目录/,
  )
  h.dispose()
  rmSync(h.dataDir, { recursive: true, force: true })
})
