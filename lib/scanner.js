// File discovery and offset -> line/column mapping.
//
// The gate is intentionally narrow: HTML, CSS and TSX/JSX are the artifacts a
// delivery review can decide from without running a compiler. Everything else
// is reported as skipped, not guessed at.

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, relative, resolve, sep } from 'node:path'

export const DEFAULT_EXTENSIONS = ['.html', '.htm', '.css', '.tsx', '.jsx', '.ts']

export const DEFAULT_IGNORE_DIRS = [
  'node_modules',
  '.git',
  '.hg',
  '.next',
  '.output',
  '.nuxt',
  '.svelte-kit',
  '.ui-deai-audit',
  'coverage',
  'dist',
  'build',
  'vendor',
  'third_party',
  'third-party',
  'test',
  'tests',
  '__tests__',
  'fixtures',
  'docs',
  'examples',
  'lib',
]

const VOID_ELEMENTS = new Set([
  'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta',
  'param', 'source', 'track', 'video', 'audio', 'canvas', 'svg', 'wbr',
])

function normalizePath(path) {
  return path.split(sep).join('/')
}

function makeLineStarts(text) {
  const starts = [0]
  for (let i = 0; i < text.length; i += 1) {
    if (text.charCodeAt(i) === 10) starts.push(i + 1)
  }
  return starts
}

export function createFileRecord(path, text, options) {
  const settings = options || {}
  const lineStarts = makeLineStarts(text)
  const record = {
    path: path,
    abs: settings.abs || path,
    ext: settings.ext || extname(path).toLowerCase(),
    text: text,
    size: settings.size === undefined ? text.length : settings.size,
    lineStarts: lineStarts,
    lineCount: lineStarts.length,
    skipped: settings.skipped || false,
  }

  record.lineOf = function lineOf(offset) {
    const at = Math.max(0, Math.min(text.length, offset))
    let low = 0
    let high = lineStarts.length - 1
    while (low < high) {
      const mid = Math.floor((low + high + 1) / 2)
      if (lineStarts[mid] <= at) low = mid
      else high = mid - 1
    }
    return low
  }

  record.columnOf = function columnOf(offset) {
    const line = record.lineOf(offset)
    return Math.max(1, offset - lineStarts[line] + 1)
  }

  record.lineText = function lineText(line) {
    if (line < 0 || line >= lineStarts.length) return ''
    const start = lineStarts[line]
    const end = line + 1 < lineStarts.length ? lineStarts[line + 1] : text.length
    return text.slice(start, end).replace(/\r?\n$/, '')
  }

  record.excerptAt = function excerptAt(offset, maxLength) {
    const limit = maxLength || 180
    const line = record.lineOf(offset)
    const raw = record.lineText(line).trim()
    if (raw.length <= limit) return raw
    const column = Math.max(1, offset - lineStarts[line] + 1)
    const start = Math.max(0, column - Math.floor(limit / 2))
    return (start > 0 ? '… ' : '') + raw.slice(start, start + limit) + (start + limit < raw.length ? ' …' : '')
  }

  return record
}

function canReadAsText(buffer) {
  if (buffer.length === 0) return false
  // NUL bytes are the cheapest reliable binary marker for source trees.
  for (let i = 0; i < Math.min(buffer.length, 4096); i += 1) {
    if (buffer[i] === 0) return false
  }
  return true
}

export function collectFiles(root, options) {
  const settings = options || {}
  const extensions = new Set(settings.extensions || DEFAULT_EXTENSIONS)
  const ignoreDirs = new Set(settings.ignoreDirs || DEFAULT_IGNORE_DIRS)
  const ignorePaths = settings.ignorePaths || []
  const maxFiles = settings.maxFiles || 400
  const maxBytes = settings.maxBytes || 512 * 1024
  const absoluteRoot = resolve(root)
  const files = []
  const skipped = []
  let truncated = false

  function ignoredByPath(rel) {
    const normalized = normalizePath(rel)
    return ignorePaths.some((pattern) => {
      if (typeof pattern === 'string') return normalized.includes(normalizePath(pattern))
      if (pattern instanceof RegExp) return pattern.test(normalized)
      return false
    })
  }

  function addFile(abs) {
    if (files.length >= maxFiles) {
      truncated = true
      return
    }
    const rel = normalizePath(relative(absoluteRoot, abs)) || normalizePath(abs)
    if (ignoredByPath(rel)) {
      skipped.push({ path: rel, reason: 'ignored' })
      return
    }
    let stat
    try {
      stat = statSync(abs)
    } catch (error) {
      skipped.push({ path: rel, reason: 'stat failed' })
      return
    }
    if (!stat.isFile()) return
    if (stat.size > maxBytes) {
      skipped.push({ path: rel, reason: 'larger than ' + maxBytes + ' bytes' })
      return
    }
    let buffer
    try {
      buffer = readFileSync(abs)
    } catch (error) {
      skipped.push({ path: rel, reason: 'unreadable' })
      return
    }
    if (!canReadAsText(buffer)) {
      skipped.push({ path: rel, reason: 'binary' })
      return
    }
    let text = buffer.toString('utf8')
    if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
    files.push(createFileRecord(rel, text, { abs: abs, ext: extname(abs).toLowerCase(), size: stat.size }))
  }

  function walk(dir, depth) {
    if (truncated) return
    let entries
    try {
      entries = readdirSync(dir, { withFileTypes: true })
    } catch (error) {
      return
    }
    entries.sort((a, b) => a.name.localeCompare(b.name))
    for (const entry of entries) {
      if (truncated) return
      if (entry.name.startsWith('.') && entry.name !== '.') {
        if (entry.isDirectory()) continue
      }
      if (entry.isDirectory()) {
        if (ignoreDirs.has(entry.name)) continue
        if (depth >= 12) continue
        walk(resolve(dir, entry.name), depth + 1)
        continue
      }
      if (!entry.isFile()) continue
      if (entry.name.endsWith('.min.css') || entry.name.endsWith('.min.js')) {
        skipped.push({ path: normalizePath(relative(absoluteRoot, resolve(dir, entry.name))), reason: 'minified' })
        continue
      }
      if (!extensions.has(extname(entry.name).toLowerCase())) continue
      addFile(resolve(dir, entry.name))
    }
  }

  let rootStat
  try {
    rootStat = statSync(absoluteRoot)
  } catch (error) {
    const failure = new Error('cannot read audit root: ' + absoluteRoot)
    failure.code = 'NO_ROOT'
    throw failure
  }

  if (rootStat.isFile()) {
    if (!extensions.has(extname(absoluteRoot).toLowerCase())) {
      const failure = new Error('unsupported file extension: ' + extname(absoluteRoot))
      failure.code = 'NO_FILES'
      throw failure
    }
    addFile(absoluteRoot)
  } else if (rootStat.isDirectory()) {
    walk(absoluteRoot, 0)
  } else {
    const failure = new Error('audit root is not a file or directory')
    failure.code = 'NO_ROOT'
    throw failure
  }

  files.sort((a, b) => a.path.localeCompare(b.path))

  if (files.length === 0) {
    const failure = new Error('no auditable HTML/CSS/TSX files under ' + absoluteRoot)
    failure.code = 'NO_FILES'
    throw failure
  }

  return { root: absoluteRoot, files: files, skipped: skipped, truncated: truncated }
}

export function auditSources(sources, options) {
  const settings = options || {}
  const files = []
  const skipped = []
  for (const source of sources) {
    const record = createFileRecord(source.path, source.text, {
      abs: source.abs || source.path,
      ext: source.ext || extname(source.path).toLowerCase(),
      size: source.text.length,
    })
    if (settings.includeOnly) {
      const include = Array.isArray(settings.includeOnly) ? settings.includeOnly : [settings.includeOnly]
      if (!include.some((part) => record.path.includes(part))) continue
    }
    files.push(record)
  }
  files.sort((a, b) => a.path.localeCompare(b.path))
  return { root: settings.root || '.', files: files, skipped: skipped, truncated: false }
}

export { VOID_ELEMENTS, normalizePath }
