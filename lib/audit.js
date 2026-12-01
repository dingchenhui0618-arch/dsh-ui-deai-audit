// Audit engine: prepare each file once, run the six gates, add the two
// project-level checks (font presence and six-token coverage), and produce a
// stable JSON report that CLI, host and the HTML renderer all share.

import { collectDesign } from './design.js'
import { parseCss } from './parse/css.js'
import { parseHtml } from './parse/html.js'
import { parseJs } from './parse/js.js'
import { auditSources, collectFiles } from './scanner.js'
import { checkColors, checkRequiredTokens } from './rules/colors.js'
import { checkCopy } from './rules/copy.js'
import { checkEmoji } from './rules/emoji.js'
import { checkFonts, hasExplicitFontDeclaration } from './rules/fonts.js'
import { checkGradient } from './rules/gradient.js'
import {
  RULES,
  isSuppressedByDirective,
  makeFinding,
} from './rules/helpers.js'
import { checkSpacing } from './rules/spacing.js'

export const TOOL_VERSION = '0.1.0'

const CHECKERS = {
  spacing: checkSpacing,
  gradient: checkGradient,
  emoji: checkEmoji,
  fonts: checkFonts,
  copy: checkCopy,
  colors: checkColors,
}

function emptyCssView() {
  return { declarations: [], rules: [], customProperties: [] }
}

function mergeCss(view, parsed, origin) {
  for (const declaration of parsed.declarations) {
    declaration.origin = origin
    view.css.declarations.push(declaration)
    if (declaration.property.startsWith('--')) view.css.customProperties.push(declaration)
  }
  for (const rule of parsed.rules) {
    rule.origin = origin
    view.css.rules.push(rule)
  }
}

export function prepareFile(file) {
  const view = {
    css: emptyCssView(),
    html: null,
    js: null,
    classStrings: [],
  }

  if (file.ext === '.css') {
    mergeCss(view, parseCss(file.text, 0), 'css')
  } else if (file.ext === '.html' || file.ext === '.htm') {
    const html = parseHtml(file.text)
    view.html = html
    for (const block of html.styleBlocks) {
      mergeCss(view, parseCss(block.text, block.start), 'html-style')
    }
    for (const inline of html.inlineStyles) {
      for (const declaration of inline.declarations) {
        declaration.origin = 'html-inline'
        view.css.declarations.push(declaration)
        if (declaration.property.startsWith('--')) view.css.customProperties.push(declaration)
      }
    }
    for (const classString of html.classStrings) {
      view.classStrings.push({ value: classString.value, start: classString.start, origin: 'html' })
    }
  } else if (file.ext === '.tsx' || file.ext === '.jsx' || file.ext === '.ts') {
    const js = parseJs(file.text)
    view.js = js
    for (const snippet of js.cssSnippets) {
      mergeCss(view, parseCss(snippet.text, snippet.start), 'js-css')
    }
    for (const string of js.strings) {
      if (!string.isClass) continue
      view.classStrings.push({ value: string.value, start: string.start + 1, origin: 'jsx' })
    }
  }

  file.view = view
  return view
}

function dedupe(findings) {
  const seen = new Set()
  const output = []
  for (const finding of findings) {
    const key = [
      finding.rule,
      finding.path,
      finding.line,
      finding.column,
      finding.message,
    ].join('|')
    if (seen.has(key)) continue
    seen.add(key)
    output.push(finding)
  }
  return output
}

function ruleSummary(findings) {
  return RULES.map((meta) => {
    const list = findings.filter((finding) => finding.rule === meta.id)
    const errors = list.filter((finding) => finding.severity === 'error').length
    const warnings = list.filter((finding) => finding.severity === 'warning').length
    const status = errors > 0 ? 'fail' : warnings > 0 ? 'warn' : 'pass'
    return {
      id: meta.id,
      title: meta.title,
      short: meta.short,
      detail: meta.detail,
      status: status,
      errors: errors,
      warnings: warnings,
    }
  })
}

function projectFindings(files, design) {
  const findings = []
  const first = files[0]

  const hasFont = design.explicitFontToken || files.some((file) => hasExplicitFontDeclaration(file, { design: design }))
  if (!hasFont) {
    findings.push(makeFinding(
      first,
      'fonts',
      0,
      '整个审计范围内没有一套显式具名字体；页面会落到 Arial / 系统默认',
      '在 :root 或全局 CSS 声明 --font-sans: "Inter", "Noto Sans SC", sans-serif，并按需加载',
      'error',
      { value: 'no-explicit-font', kind: 'project' },
    ))
  }

  if (design.missing.length > 0) {
    findings.push(...checkRequiredTokens(first, { design: design }))
  }

  return findings
}

export function runAudit(collection, options) {
  const settings = options || {}
  const started = Date.now()
  const files = collection.files
  if (files.length === 0) {
    const failure = new Error('no auditable HTML/CSS/TSX files under ' + collection.root)
    failure.code = 'NO_FILES'
    throw failure
  }
  const prepared = files.map((file) => {
    prepareFile(file)
    return file
  })
  const design = collectDesign(prepared)
  const findings = []

  for (const file of prepared) {
    for (const meta of RULES) {
      const checker = CHECKERS[meta.id]
      if (checker === undefined) continue
      let produced = []
      try {
        produced = checker(file, { design: design, options: settings }) || []
      } catch (error) {
        findings.push(makeFinding(
          file,
          meta.id,
          0,
          '检查器异常：' + String((error && error.message) || error),
          '这是审计器缺陷；请保留该文件并提 issue',
          'warning',
          { kind: 'checker-error' },
        ))
        continue
      }
      for (const finding of produced) {
        if (!isSuppressedByDirective(file, finding)) findings.push(finding)
      }
    }
  }

  for (const finding of projectFindings(prepared, design)) {
    const target = prepared.find((file) => file.path === finding.path) || prepared[0]
    if (!isSuppressedByDirective(target, finding)) findings.push(finding)
  }

  const unique = dedupe(findings).sort((a, b) => {
    if (a.path !== b.path) return a.path.localeCompare(b.path)
    if (a.line !== b.line) return a.line - b.line
    if (a.column !== b.column) return a.column - b.column
    return a.rule.localeCompare(b.rule)
  })

  const errors = unique.filter((finding) => finding.severity === 'error').length
  const warnings = unique.filter((finding) => finding.severity === 'warning').length
  const ruleStats = ruleSummary(unique)
  const failedRules = ruleStats.filter((rule) => rule.status === 'fail').length
  const pass = errors === 0
  const score = Math.max(0, 100 - errors * 10 - warnings * 2)
  const generatedAt = settings.now || new Date().toISOString()
  const fileStats = prepared.map((file) => {
    const own = unique.filter((finding) => finding.path === file.path)
    return {
      path: file.path,
      ext: file.ext,
      lines: file.lineCount,
      errors: own.filter((finding) => finding.severity === 'error').length,
      warnings: own.filter((finding) => finding.severity === 'warning').length,
    }
  })

  return {
    schemaVersion: 1,
    tool: { name: 'dsh-ui-deai-audit', version: TOOL_VERSION },
    root: collection.root,
    generatedAt: generatedAt,
    durationMs: Date.now() - started,
    pass: pass,
    score: score,
    gate: {
      pass: pass,
      reason: pass
        ? '所有阻断项为 0'
        : failedRules + ' 条规则存在阻断项，交付前必须修复',
    },
    summary: {
      files: prepared.length,
      findings: unique.length,
      errors: errors,
      warnings: warnings,
      rules: ruleStats.length,
      failedRules: failedRules,
      passedRules: ruleStats.length - failedRules,
    },
    rules: ruleStats,
    findings: unique,
    files: fileStats,
    design: {
      requiredRoles: design.requiredRoles,
      colors: design.colors,
      missing: design.missing,
      fontTokens: design.fontTokens,
      explicitFontToken: design.explicitFontToken,
      definitions: design.definitions.map((definition) => ({
        name: definition.name,
        value: definition.value,
        selector: definition.selector,
        source: definition.source,
        file: definition.file,
      })),
    },
    skipped: collection.skipped || [],
    truncated: collection.truncated === true,
    screenshot: null,
  }
}

export function auditDirectory(root, options) {
  const settings = options || {}
  const collection = collectFiles(root, settings)
  return runAudit(collection, settings)
}

export function auditTextSources(sources, options) {
  const settings = options || {}
  const collection = auditSources(sources, settings)
  return runAudit(collection, settings)
}

export { RULES }
