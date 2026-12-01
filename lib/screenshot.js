// Real screenshot capture through a locally installed Chromium browser.
//
// No Puppeteer / Playwright dependency: the browser's own headless
// `--screenshot` mode is enough, and it renders the same bytes a person would
// see. The module reports `skipped` or `failed` honestly instead of fabricating
// a thumbnail.

import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { basename, dirname, extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])

const WINDOWS_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
]

const UNIX_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
]

function tryWhere(command) {
  try {
    const result = spawnSync('cmd.exe', ['/c', 'where', command + '.exe'], {
      encoding: 'utf8',
      timeout: 5000,
      windowsHide: true,
    })
    if (result.status === 0 && result.stdout) {
      const first = result.stdout.split(/\r?\n/).map((line) => line.trim()).find(Boolean)
      if (first && existsSync(first)) return first
    }
  } catch (error) {
    // fall through
  }
  return undefined
}

function tryWhich(command) {
  try {
    const result = spawnSync('/usr/bin/which', [command], { encoding: 'utf8', timeout: 5000 })
    if (result.status === 0 && result.stdout) {
      const first = result.stdout.trim()
      if (first && existsSync(first)) return first
    }
  } catch (error) {
    // fall through
  }
  return undefined
}

export function findBrowser(explicit) {
  if (typeof explicit === 'string' && explicit.length > 0) {
    const abs = resolve(explicit)
    if (existsSync(abs)) return { path: abs, name: basename(abs, extname(abs)) }
    return undefined
  }
  const fromEnv = process.env.UI_DEAI_BROWSER
  if (typeof fromEnv === 'string' && fromEnv.length > 0 && existsSync(fromEnv)) {
    return { path: fromEnv, name: basename(fromEnv, extname(fromEnv)) }
  }

  const candidates = process.platform === 'win32' ? WINDOWS_CANDIDATES : UNIX_CANDIDATES
  for (const candidate of candidates) {
    if (existsSync(candidate)) return { path: candidate, name: basename(candidate, extname(candidate)) }
  }

  if (process.platform === 'win32') {
    const localAppData = process.env.LOCALAPPDATA
    if (localAppData) {
      const local = [
        join(localAppData, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        join(localAppData, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
      ]
      for (const candidate of local) {
        if (existsSync(candidate)) return { path: candidate, name: basename(candidate, extname(candidate)) }
      }
    }
    for (const command of ['chrome', 'msedge']) {
      const found = tryWhere(command)
      if (found) return { path: found, name: basename(found, extname(found)) }
    }
  } else {
    for (const command of ['google-chrome', 'chromium', 'microsoft-edge']) {
      const found = tryWhich(command)
      if (found) return { path: found, name: basename(found, extname(found)) }
    }
  }

  return undefined
}

export function detectDefaultPage(root, files, explicit) {
  if (typeof explicit === 'string' && explicit.length > 0) {
    return resolve(explicit)
  }
  if (!files || files.length === 0) return undefined
  const byPath = files.slice().sort((a, b) => a.path.localeCompare(b.path))
  const exactIndex = byPath.find((file) => /^index\.html?$/i.test(file.path))
  if (exactIndex) return exactIndex.abs
  const html = byPath.find((file) => /\.html?$/i.test(file.ext))
  return html ? html.abs : undefined
}

function isPng(path) {
  try {
    const buffer = readFileSync(path)
    return buffer.length > 1000 && PNG_SIGNATURE.equals(buffer.subarray(0, 8))
  } catch (error) {
    return false
  }
}

export function captureScreenshot(options) {
  const settings = options || {}
  const browser = findBrowser(settings.browser)
  if (browser === undefined) {
    return { status: 'skipped', reason: 'no Chrome/Chromium/Edge executable found (set UI_DEAI_BROWSER)' }
  }
  if (typeof settings.page !== 'string' || settings.page.length === 0) {
    return { status: 'skipped', reason: 'no HTML page to render (pass --page <file.html>)' }
  }
  if (typeof settings.out !== 'string' || settings.out.length === 0) {
    return { status: 'skipped', reason: 'no screenshot output path' }
  }

  const page = /^https?:/.test(settings.page) ? settings.page : pathToFileURL(resolve(settings.page)).href
  const out = resolve(settings.out)
  mkdirSync(dirname(out), { recursive: true })
  const userData = mkdtempSync(join(tmpdir(), 'ui-deai-audit-chrome-'))
  const width = settings.width || 1440
  const height = settings.height || 900
  const timeout = settings.timeoutMs || 25000
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--metrics-recording-only',
    '--user-data-dir=' + userData,
    '--window-size=' + width + ',' + height,
    '--screenshot=' + out,
    '--virtual-time-budget=' + (settings.virtualTimeBudget || 2500),
    page,
  ]

  let result
  try {
    result = spawnSync(browser.path, args, {
      encoding: 'utf8',
      timeout: timeout,
      windowsHide: true,
    })
  } catch (error) {
    rmSync(userData, { recursive: true, force: true })
    return { status: 'failed', reason: 'browser spawn failed: ' + String((error && error.message) || error), browser: browser.name }
  }
  rmSync(userData, { recursive: true, force: true })

  if (result.error) {
    return {
      status: 'failed',
      reason: 'browser failed: ' + String(result.error.message || result.error),
      browser: browser.name,
    }
  }
  if (result.status !== 0) {
    const tail = String(result.stderr || result.stdout || '').trim().slice(-500)
    return {
      status: 'failed',
      reason: 'browser exited ' + result.status + (tail ? ': ' + tail : ''),
      browser: browser.name,
    }
  }
  if (!existsSync(out) || !isPng(out)) {
    return {
      status: 'failed',
      reason: 'browser did not produce a valid PNG',
      browser: browser.name,
    }
  }

  let bytes = 0
  try {
    bytes = statSync(out).size
  } catch (error) {
    bytes = 0
  }

  return {
    status: 'captured',
    path: out,
    page: settings.page,
    url: page,
    width: width,
    height: height,
    browser: browser.name,
    bytes: bytes,
    capturedAt: new Date().toISOString(),
  }
}

export function attachScreenshot(report, screenshot) {
  if (screenshot && screenshot.status === 'captured') {
    report.screenshot = {
      status: 'captured',
      path: screenshot.path,
      page: screenshot.page,
      width: screenshot.width,
      height: screenshot.height,
      browser: screenshot.browser,
      bytes: screenshot.bytes,
      capturedAt: screenshot.capturedAt,
    }
  } else {
    report.screenshot = {
      status: screenshot ? screenshot.status : 'skipped',
      reason: screenshot ? screenshot.reason : 'not requested',
    }
  }
  return report
}

export function defaultScreenshotPath(dataDir) {
  return join(dataDir || homedir(), 'ui-deai-audit', 'screenshot.png')
}
