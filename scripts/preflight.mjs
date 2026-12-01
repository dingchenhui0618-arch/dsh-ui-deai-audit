#!/usr/bin/env node
// Pre-push gate, run before `gh repo create --push`.
//
// Three checks, none optional:
//   1. secret/token scan (content + forbidden credential files)
//   2. .gitignore audit (required exclusions + no tracked secrets)
//   3. unrelated/temporary file cleanup (no scratch artifacts)
//
// Exit 0 only when all three pass. `--json` prints a machine-readable result.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { extname, join, relative, resolve } from 'node:path'

const root = resolve(process.argv[2] || '.')
const skipDirs = new Set(['.git', 'node_modules', '.ui-deai-audit', 'coverage', 'dist', 'build'])
const MAX_SCAN_BYTES = 1024 * 1024
const MAX_REPO_FILE_BYTES = 6 * 1024 * 1024

const SECRET_PATTERNS = [
  { name: 'private-key', regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----/g },
  { name: 'openai-key', regex: /\bsk-[A-Za-z0-9]{24,}\b/g },
  { name: 'github-pat', regex: /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{36}\b/g },
  { name: 'github-fine-grained-pat', regex: /\bgithub_pat_[A-Za-z0-9_]{60,}\b/g },
  { name: 'slack-token', regex: /\bxox[baprs]-[A-Za-z0-9-]{20,}\b/g },
  { name: 'aws-access-key', regex: /\bAKIA[0-9A-Z]{16}\b/g },
  { name: 'google-api-key', regex: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { name: 'npm-token', regex: /\bnpm_[A-Za-z0-9]{30,}\b/g },
  { name: 'gitlab-pat', regex: /\bglpat-[A-Za-z0-9_-]{20,}\b/g },
  { name: 'bearer-token', regex: /\bBearer\s+[A-Za-z0-9._~+/=-]{24,}/g },
  { name: 'db-connection-with-password', regex: /\b(?:postgres|postgresql|mysql|mongodb|redis):\/\/[^\s:@/]+:[^\s@/]+@/g },
  { name: 'http-basic-auth-url', regex: /https?:\/\/[^\s:@/]+:[^\s@/]+@/g },
]

const REQUIRED_GITIGNORE = ['node_modules/', '.env', '.ui-deai-audit/', '*.log', '*.pem', '*.key']

const FORBIDDEN_FILES = [
  '.env',
  '.env.local',
  '.npmrc',
  '.credentials.yaml',
  'node_modules',
]

const TEMP_PATTERNS = [
  /^_wbreq/i,
  /\.tmp$/i,
  /\.bak$/i,
  /\.log$/i,
  /\.orig$/i,
  /\.rej$/i,
  /^\.DS_Store$/,
  /^Thumbs\.db$/,
  /^report\.json$/i,
  /^screenshot\.png$/i,
  /^tmp-/i,
]

function walk(dir, output) {
  let entries
  try {
    entries = readdirSync(dir, { withFileTypes: true })
  } catch (error) {
    return
  }
  for (const entry of entries) {
    if (entry.name.startsWith('.')) {
      if (entry.isDirectory()) continue
    }
    if (entry.isDirectory()) {
      if (skipDirs.has(entry.name)) continue
      walk(join(dir, entry.name), output)
      continue
    }
    if (entry.isFile()) output.push(join(dir, entry.name))
  }
}

function isBinary(buffer) {
  for (let i = 0; i < Math.min(buffer.length, 4096); i += 1) {
    if (buffer[i] === 0) return true
  }
  return false
}

function lineAt(text, index) {
  return text.slice(0, index).split('\n').length
}

function scanSecrets(files) {
  const hits = []
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/')
    if (FORBIDDEN_FILES.some((name) => rel === name || rel.startsWith(name + '/') || rel.endsWith('/' + name))) {
      hits.push({ check: 'secret', path: rel, line: 0, kind: 'forbidden-file', message: 'credential-bearing file must not be published' })
    }
    let stat
    try {
      stat = statSync(file)
    } catch (error) {
      continue
    }
    if (stat.size > MAX_SCAN_BYTES) continue
    let buffer
    try {
      buffer = readFileSync(file)
    } catch (error) {
      continue
    }
    if (isBinary(buffer)) continue
    const text = buffer.toString('utf8')
    for (const pattern of SECRET_PATTERNS) {
      const regex = new RegExp(pattern.regex.source, pattern.regex.flags)
      let match
      while ((match = regex.exec(text)) !== null) {
        hits.push({
          check: 'secret',
          path: rel,
          line: lineAt(text, match.index),
          kind: pattern.name,
          message: 'possible credential: ' + match[0].slice(0, 24) + '…',
        })
      }
    }
  }
  return hits
}

function checkGitignore() {
  const issues = []
  const path = join(root, '.gitignore')
  if (!existsSync(path)) {
    issues.push({ check: 'gitignore', path: '.gitignore', message: 'missing .gitignore' })
    return issues
  }
  const text = readFileSync(path, 'utf8')
  for (const required of REQUIRED_GITIGNORE) {
    if (!text.includes(required)) {
      issues.push({ check: 'gitignore', path: '.gitignore', message: 'missing required exclusion: ' + required })
    }
  }
  if (/\blib\//.test(text)) {
    issues.push({ check: 'gitignore', path: '.gitignore', message: 'lib/ is ignored but the prebuilt plugin must be committed' })
  }
  const files = []
  walk(root, files)
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/')
    if (FORBIDDEN_FILES.some((name) => rel === name || rel.startsWith(name + '/') || rel.endsWith('/' + name))) {
      issues.push({ check: 'gitignore', path: rel, message: 'forbidden file is present in the tree' })
    }
    let stat
    try {
      stat = statSync(file)
    } catch (error) {
      continue
    }
    if (stat.size > MAX_REPO_FILE_BYTES) {
      issues.push({ check: 'gitignore', path: rel, message: 'file larger than ' + MAX_REPO_FILE_BYTES + ' bytes' })
    }
  }
  return issues
}

function checkCleanup(files) {
  const hits = []
  for (const file of files) {
    const rel = relative(root, file).split('\\').join('/')
    const base = rel.split('/').pop()
    if (TEMP_PATTERNS.some((pattern) => pattern.test(base))) {
      hits.push({ check: 'cleanup', path: rel, message: 'temporary or generated artifact in repository root' })
    }
    if (rel.startsWith('docs/') && !/\.(?:png|html?|json|md)$/i.test(rel)) {
      hits.push({ check: 'cleanup', path: rel, message: 'unexpected file type under docs/' })
    }
    if (rel.startsWith('assets/') && !/\.(?:woff2|ttf|otf|md|txt)$/i.test(rel)) {
      hits.push({ check: 'cleanup', path: rel, message: 'unexpected file type under assets/' })
    }
  }
  return hits
}

const files = []
walk(root, files)
const secretHits = scanSecrets(files)
const gitignoreIssues = checkGitignore()
const cleanupHits = checkCleanup(files)

const result = {
  ok: secretHits.length === 0 && gitignoreIssues.length === 0 && cleanupHits.length === 0,
  root: root,
  scannedFiles: files.length,
  checks: {
    secrets: { ok: secretHits.length === 0, hits: secretHits },
    gitignore: { ok: gitignoreIssues.length === 0, hits: gitignoreIssues },
    cleanup: { ok: cleanupHits.length === 0, hits: cleanupHits },
  },
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(result, null, 2))
} else {
  console.log('Preflight · ' + (result.ok ? 'PASS' : 'BLOCKED') + ' · ' + files.length + ' files')
  for (const [name, check] of Object.entries(result.checks)) {
    console.log('  ' + name.padEnd(10) + (check.ok ? 'PASS' : 'FAIL (' + check.hits.length + ')'))
    for (const hit of check.hits) {
      console.log('    ' + hit.path + (hit.line ? ':' + hit.line : '') + '  ' + hit.message)
    }
  }
}

if (!result.ok) process.exitCode = 1
