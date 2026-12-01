// Standalone HTML report. It is the artifact a reviewer opens after a CLI
// run, and the same shapes the in-Harness panel presents. Every dynamic
// string is escaped; the screenshot is embedded as a data URI so the report
// survives being copied out of the machine.

import { existsSync, readFileSync } from 'node:fs'
import { basename } from 'node:path'

const MAX_EMBED_BYTES = 8 * 1024 * 1024

function escapeHtml(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function escapeJson(value) {
  return String(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
}

function formatTime(iso) {
  if (!iso) return '—'
  try {
    const date = new Date(iso)
    const pad = (value) => String(value).padStart(2, '0')
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate()) +
      ' ' + pad(date.getHours()) + ':' + pad(date.getMinutes())
  } catch (error) {
    return String(iso)
  }
}

function formatBytes(bytes) {
  if (!bytes) return '—'
  if (bytes < 1024) return bytes + ' B'
  if (bytes < 1024 * 1024) return Math.round(bytes / 1024) + ' KB'
  return (Math.round(bytes / (1024 * 1024) * 10) / 10) + ' MB'
}

function plural(count, unit) {
  return count + ' ' + unit
}

function icon(name, size) {
  const dimension = size || 16
  const common = 'width="' + dimension + '" height="' + dimension + '" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"'
  if (name === 'check') {
    return '<svg ' + common + '><path d="M4 10.5l4 4 8-9"/></svg>'
  }
  if (name === 'cross') {
    return '<svg ' + common + '><path d="M5 5l10 10M15 5L5 15"/></svg>'
  }
  if (name === 'warn') {
    return '<svg ' + common + '><path d="M10 3l7 13H3L10 3z"/><path d="M10 8v4"/><path d="M10 15h.01"/></svg>'
  }
  if (name === 'camera') {
    return '<svg ' + common + '><path d="M3 7h3l2-2h4l2 2h3v9H3V7z"/><circle cx="10" cy="11" r="2.6"/></svg>'
  }
  if (name === 'file') {
    return '<svg ' + common + '><path d="M5 3h7l3 3v11H5V3z"/><path d="M12 3v3h3"/></svg>'
  }
  if (name === 'clock') {
    return '<svg ' + common + '><circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/></svg>'
  }
  return '<svg ' + common + '><circle cx="10" cy="10" r="7"/></svg>'
}

function pngDataUri(path) {
  if (typeof path !== 'string' || path.length === 0) return undefined
  if (!existsSync(path)) return undefined
  try {
    const buffer = readFileSync(path)
    if (buffer.length === 0 || buffer.length > MAX_EMBED_BYTES) return undefined
    return 'data:image/png;base64,' + buffer.toString('base64')
  } catch (error) {
    return undefined
  }
}

function fontFace(fontFile) {
  if (typeof fontFile !== 'string' || fontFile.length === 0 || !existsSync(fontFile)) return ''
  try {
    const buffer = readFileSync(fontFile)
    const encoded = buffer.toString('base64')
    return '@font-face{font-family:"Inter";font-style:normal;font-weight:100 900;font-display:swap;src:url(data:font/woff2;base64,' + encoded + ') format("woff2")}'
  } catch (error) {
    return ''
  }
}

function statusLabel(rule) {
  if (rule.status === 'fail') return { text: '阻断', cls: 'bad', icon: 'cross' }
  if (rule.status === 'warn') return { text: '有警告', cls: 'warn', icon: 'warn' }
  return { text: '通过', cls: 'ok', icon: 'check' }
}

function severityLabel(severity) {
  return severity === 'error' ? { text: '阻断', cls: 'bad' } : { text: '警告', cls: 'warn' }
}

function renderTokenStrip(report) {
  const colors = (report.design && report.design.colors) || {}
  const roles = [
    ['bg', 'bg'],
    ['surface', 'surface'],
    ['border', 'border'],
    ['text', 'text'],
    ['muted', 'muted'],
    ['accent', 'accent'],
  ]
  const cells = roles.map(([role, label]) => {
    const token = colors[role]
    if (!token) {
      return '<span class="token missing"><i class="swatch missing"></i><b>' + label + '</b><em>缺</em></span>'
    }
    return '<span class="token"><i class="swatch" style="background:' + escapeHtml(token.value) + '"></i><b>' +
      label + '</b><em>' + escapeHtml(token.name) + '</em></span>'
  }).join('')
  return '<div class="tokens"><span class="tokens-label">颜色 token</span>' + cells + '</div>'
}

function renderFindings(findings, maxFindings) {
  if (findings.length === 0) {
    return '<div class="empty">没有阻断项。仍需人工确认警告项与真实截图，不要把“检查通过”当作设计验收。</div>'
  }
  const limit = maxFindings || 240
  const shown = findings.slice(0, limit)
  const groups = new Map()
  for (const finding of shown) {
    if (!groups.has(finding.path)) groups.set(finding.path, [])
    groups.get(finding.path).push(finding)
  }
  const parts = []
  for (const [path, list] of groups) {
    const errors = list.filter((finding) => finding.severity === 'error').length
    const warnings = list.length - errors
    const rows = list.map((finding) => {
      const severity = severityLabel(finding.severity)
      return [
        '<article class="finding ' + severity.cls + '">',
        '  <div class="finding-line"><span class="ln">L' + finding.line + '</span><span class="col">:' + finding.column + '</span></div>',
        '  <div class="finding-body">',
        '    <div class="finding-top"><span class="rule-pill">' + escapeHtml(finding.rule) + '</span><span class="sev ' + severity.cls + '">' + severity.text + '</span></div>',
        '    <p class="finding-msg">' + escapeHtml(finding.message) + '</p>',
        finding.snippet ? '    <pre class="code"><code>' + escapeHtml(finding.snippet) + '</code></pre>' : '',
        finding.fix ? '    <p class="fix"><span>改法</span>' + escapeHtml(finding.fix) + '</p>' : '',
        '  </div>',
        '</article>',
      ].join('\n')
    }).join('\n')
    parts.push([
      '<div class="file-group">',
      '  <div class="file-head">' + icon('file', 16) + '<span class="file-path">' + escapeHtml(path) + '</span><span class="file-count">' + plural(errors, '阻断') + ' · ' + plural(warnings, '警告') + '</span></div>',
      rows,
      '</div>',
    ].join('\n'))
  }
  let hidden = ''
  if (findings.length > limit) {
    hidden = '<p class="hidden-note">还有 ' + (findings.length - limit) + ' 条未在此页展开，完整列表见 report.json。</p>'
  }
  return parts.join('\n') + hidden
}

function renderScreenshot(report) {
  const shot = report.screenshot
  if (!shot || shot.status !== 'captured') {
    const reason = shot && shot.reason ? shot.reason : '未请求截图'
    return [
      '<div class="shot-empty">',
      '  <div class="shot-empty-icon">' + icon('camera', 24) + '</div>',
      '  <p class="shot-empty-title">没有真实截图</p>',
      '  <p class="shot-empty-copy">' + escapeHtml(reason) + '</p>',
      '  <p class="shot-empty-copy">给 CLI 传 <code>--page path/to/index.html --screenshot</code>，把真实浏览器画面写进报告。</p>',
      '</div>',
    ].join('\n')
  }
  const dataUri = pngDataUri(shot.path)
  const image = dataUri
    ? '<img src="' + dataUri + '" alt="被审页面在真实浏览器里的渲染截图" loading="lazy">'
    : '<div class="shot-missing">截图文件存在但无法内嵌（超过 8 MB 或不可读）：' + escapeHtml(shot.path) + '</div>'
  return [
    '<figure class="shot">',
    '  <div class="shot-frame">' + image + '</div>',
    '  <figcaption>',
    '    <span class="shot-path">' + escapeHtml(shot.page || '') + '</span>',
    '    <span class="shot-meta">' + shot.width + '×' + shot.height + ' · ' + escapeHtml(shot.browser) + ' · ' + formatBytes(shot.bytes) + '</span>',
    '  </figcaption>',
    '</figure>',
  ].join('\n')
}

function renderRuleCards(report) {
  return report.rules.map((rule, index) => {
    const status = statusLabel(rule)
    const counts = rule.errors === 0 && rule.warnings === 0
      ? '0 条'
      : [rule.errors > 0 ? plural(rule.errors, '阻断') : '', rule.warnings > 0 ? plural(rule.warnings, '警告') : ''].filter(Boolean).join(' · ')
    return [
      '<article class="rule-card ' + status.cls + '">',
      '  <div class="rule-head"><span class="rule-index">' + String(index + 1).padStart(2, '0') + '</span><span class="rule-status ' + status.cls + '">' + icon(status.icon, 14) + status.text + '</span></div>',
      '  <h3>' + escapeHtml(rule.title) + '</h3>',
      '  <p>' + escapeHtml(rule.detail) + '</p>',
      '  <div class="rule-foot"><span class="rule-id">' + escapeHtml(rule.id) + '</span><span class="rule-count">' + counts + '</span></div>',
      '</article>',
    ].join('\n')
  }).join('\n')
}

export function renderReportHtml(report, options) {
  const settings = options || {}
  const summary = report.summary
  const generated = formatTime(report.generatedAt)
  const root = report.root
  const status = report.pass ? { cls: 'ok', text: 'PASS', label: '通过' } : { cls: 'bad', text: 'BLOCKED', label: '阻断' }
  const embedded = escapeJson(JSON.stringify(report))
  const maxFindings = settings.maxFindings || 240
  const styleFontFace = fontFace(settings.fontFile)

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="dark">
<title>UI 去 AI 味审计 · ${report.pass ? 'PASS' : 'BLOCKED'} · ${escapeHtml(basename(root))}</title>
<style>
${styleFontFace}
:root{
  --bg:#060607;
  --surface:#0d0e12;
  --border:#23252d;
  --text:#f2f3f5;
  --muted:#8b8e99;
  --accent:#5b8cff;
  --ok:#3dd68c;
  --warn:#e2a33b;
  --bad:#ff5c5c;
  --font-sans:"Inter","Geist","Noto Sans SC","PingFang SC","Segoe UI",sans-serif;
  --font-mono:"JetBrains Mono","SFMono-Regular","Cascadia Mono","Consolas",monospace;
}
*{box-sizing:border-box}
html{background:var(--bg)}
body{margin:0;background:var(--bg);color:var(--text);font-family:var(--font-sans);font-size:14px;line-height:1.6;-webkit-font-smoothing:antialiased}
.page{max-width:1180px;margin:0 auto;padding:32px 24px 48px}
a{color:var(--accent);text-decoration:none}
.top{display:flex;align-items:flex-end;justify-content:space-between;gap:24px;padding-bottom:24px;border-bottom:1px solid var(--border)}
.brand{display:flex;align-items:center;gap:16px;min-width:0}
.mark{width:48px;height:48px;flex:0 0 auto;border:1px solid var(--border);border-radius:12px;display:flex;align-items:center;justify-content:center;background:var(--surface)}
.mark svg{width:28px;height:28px;color:var(--accent)}
.kicker{margin:0 0 4px;font-family:var(--font-mono);font-size:11px;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
h1{margin:0;font-size:32px;line-height:1.15;font-weight:600;letter-spacing:-.02em}
.top-meta{text-align:right;font-family:var(--font-mono);font-size:12px;color:var(--muted);white-space:nowrap}
.top-meta b{display:block;color:var(--text);font-weight:500;margin-bottom:4px}
.gate{display:grid;grid-template-columns:1fr auto;gap:24px;align-items:end;margin-top:24px;padding:24px;background:var(--surface);border:1px solid var(--border);border-radius:16px}
.gate.bad{border-color:color-mix(in srgb,var(--bad) 48%,var(--border))}
.gate.ok{border-color:color-mix(in srgb,var(--ok) 42%,var(--border))}
.gate-status{display:inline-flex;align-items:center;gap:8px;font-family:var(--font-mono);font-size:12px;letter-spacing:.1em;color:var(--muted)}
.status-dot{width:8px;height:8px;border-radius:999px;background:var(--ok)}
.gate.bad .status-dot{background:var(--bad)}
.gate.ok .status-dot{background:var(--ok)}
.gate h2{margin:12px 0 8px;font-size:24px;line-height:1.25;font-weight:600;letter-spacing:-.01em}
.gate p{margin:0;color:var(--muted);max-width:640px}
.score{text-align:right;min-width:120px}
.score b{display:block;font-family:var(--font-mono);font-size:64px;line-height:1;font-weight:500;letter-spacing:-.04em;color:var(--text);font-variant-numeric:tabular-nums}
.score span{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.score small{display:block;margin-top:8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.summary{display:grid;grid-template-columns:repeat(4,1fr);gap:8px;margin-top:8px}
.cell{padding:16px;background:var(--surface);border:1px solid var(--border);border-radius:12px}
.cell b{display:block;font-family:var(--font-mono);font-size:28px;line-height:1.1;font-weight:500;font-variant-numeric:tabular-nums}
.cell span{display:block;margin-top:4px;font-size:12px;color:var(--muted)}
.cell.bad b{color:var(--bad)}
.cell.warn b{color:var(--warn)}
.tokens{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:8px;padding:12px 16px;border:1px solid var(--border);border-radius:12px;background:color-mix(in srgb,var(--surface) 72%,transparent)}
.tokens-label{font-family:var(--font-mono);font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);margin-right:8px}
.token{display:inline-flex;align-items:center;gap:8px;padding:4px 8px;border:1px solid var(--border);border-radius:8px;font-size:12px}
.token b{font-weight:500;color:var(--text)}
.token em{font-style:normal;font-family:var(--font-mono);font-size:10px;color:var(--muted)}
.token.missing{border-color:color-mix(in srgb,var(--bad) 40%,var(--border))}
.swatch{width:12px;height:12px;border-radius:4px;border:1px solid var(--border);background:var(--bg)}
.swatch.missing{background:color-mix(in srgb,var(--bad) 24%,transparent)}
.section{margin-top:32px}
.section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:16px}
.section-head h2{margin:0;font-size:20px;font-weight:600;letter-spacing:-.01em}
.section-head p{margin:0;font-family:var(--font-mono);font-size:11px;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}
.section-count{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.rules{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.rule-card{padding:16px;background:var(--surface);border:1px solid var(--border);border-radius:12px;display:flex;flex-direction:column;gap:8px;min-height:168px}
.rule-card.fail{border-color:color-mix(in srgb,var(--bad) 38%,var(--border))}
.rule-card.warn{border-color:color-mix(in srgb,var(--warn) 34%,var(--border))}
.rule-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.rule-index{font-family:var(--font-mono);font-size:12px;color:var(--muted)}
.rule-status{display:inline-flex;align-items:center;gap:4px;font-family:var(--font-mono);font-size:10px;letter-spacing:.06em;text-transform:uppercase}
.rule-status.ok{color:var(--ok)}
.rule-status.warn{color:var(--warn)}
.rule-status.bad{color:var(--bad)}
.rule-card h3{margin:0;font-size:15px;font-weight:600;line-height:1.35}
.rule-card p{margin:0;color:var(--muted);font-size:12px;line-height:1.55;flex:1}
.rule-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--border)}
.rule-id{font-family:var(--font-mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted)}
.rule-count{font-family:var(--font-mono);font-size:11px;color:var(--text)}
.shot{margin:0}
.shot-frame{border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface);min-height:240px}
.shot-frame img{display:block;width:100%;height:auto}
.shot figcaption{display:flex;align-items:center;justify-content:space-between;gap:16px;padding:8px 4px 0;font-size:12px;color:var(--muted)}
.shot-path{font-family:var(--font-mono);word-break:break-all}
.shot-meta{font-family:var(--font-mono);white-space:nowrap}
.shot-empty{border:1px dashed var(--border);border-radius:12px;padding:24px;background:var(--surface);display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.shot-empty-icon{width:40px;height:40px;border:1px solid var(--border);border-radius:10px;display:flex;align-items:center;justify-content:center;color:var(--muted)}
.shot-empty-title{margin:8px 0 0;font-size:16px;font-weight:600}
.shot-empty-copy{margin:0;color:var(--muted);font-size:13px}
.shot-empty-copy code{font-family:var(--font-mono);color:var(--text);background:var(--bg);padding:2px 6px;border:1px solid var(--border);border-radius:6px}
.shot-missing{padding:24px;color:var(--muted);font-size:13px}
.findings{display:flex;flex-direction:column;gap:16px}
.file-group{border:1px solid var(--border);border-radius:12px;overflow:hidden;background:var(--surface)}
.file-head{display:flex;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid var(--border);background:color-mix(in srgb,var(--surface) 60%,var(--bg))}
.file-head svg{color:var(--muted);flex:0 0 auto}
.file-path{font-family:var(--font-mono);font-size:12px;color:var(--text);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.file-count{margin-left:auto;font-family:var(--font-mono);font-size:11px;color:var(--muted);white-space:nowrap}
.finding{display:grid;grid-template-columns:88px 1fr;gap:0;border-bottom:1px solid var(--border)}
.finding:last-child{border-bottom:0}
.finding.bad{border-left:3px solid var(--bad)}
.finding.warn{border-left:3px solid var(--warn)}
.finding-line{display:flex;align-items:baseline;gap:2px;padding:16px 12px;font-family:var(--font-mono);font-size:12px;color:var(--muted);background:color-mix(in srgb,var(--bg) 42%,transparent)}
.finding-line .ln{color:var(--text);font-weight:500}
.finding-line .col{font-size:10px}
.finding-body{padding:16px;min-width:0}
.finding-top{display:flex;align-items:center;gap:8px;margin-bottom:8px}
.rule-pill{font-family:var(--font-mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);border:1px solid var(--border);border-radius:999px;padding:2px 8px}
.sev{font-family:var(--font-mono);font-size:10px;letter-spacing:.08em;text-transform:uppercase}
.sev.bad{color:var(--bad)}
.sev.warn{color:var(--warn)}
.finding-msg{margin:0 0 8px;font-size:14px;line-height:1.55}
.code{margin:0 0 8px;padding:8px 12px;background:var(--bg);border:1px solid var(--border);border-radius:8px;overflow:auto;font-family:var(--font-mono);font-size:12px;line-height:1.5;color:var(--text);white-space:pre-wrap;word-break:break-word}
.fix{margin:0;font-size:12px;color:var(--muted);line-height:1.55}
.fix span{display:inline-block;margin-right:8px;padding:1px 6px;border:1px solid var(--border);border-radius:4px;font-family:var(--font-mono);font-size:10px;color:var(--text);letter-spacing:.06em}
.empty{border:1px solid var(--border);border-radius:12px;padding:24px;background:var(--surface);color:var(--muted);font-size:13px;line-height:1.6}
.hidden-note{margin:12px 0 0;font-size:12px;color:var(--muted)}
.footer{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-top:40px;padding-top:16px;border-top:1px solid var(--border);font-family:var(--font-mono);font-size:11px;color:var(--muted)}
.footer b{color:var(--text);font-weight:500}
@media (max-width:900px){
  .gate{grid-template-columns:1fr;align-items:start}
  .score{text-align:left}
  .summary{grid-template-columns:repeat(2,1fr)}
  .rules{grid-template-columns:repeat(2,1fr)}
  .top{flex-direction:column;align-items:flex-start}
  .top-meta{text-align:left}
}
@media (max-width:640px){
  .page{padding:16px}
  .summary,.rules{grid-template-columns:1fr}
  .finding{grid-template-columns:64px 1fr}
  .shot figcaption,.footer{flex-direction:column;align-items:flex-start}
}
@media print{
  body{background:#fff;color:#111}
  .page{max-width:none;padding:0}
  .gate,.cell,.rule-card,.file-group,.shot-empty,.empty{break-inside:avoid}
}
</style>
</head>
<body>
<main class="page">
  <header class="top">
    <div class="brand">
      <span class="mark" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M3 5h14M3 9h9M3 13h11M3 17h6"/><path d="M13 16l2 2 3-4"/></svg></span>
      <div>
        <p class="kicker">DSH delivery gate · UI de-AI audit</p>
        <h1>UI 去 AI 味审计</h1>
      </div>
    </div>
    <div class="top-meta"><b>${generated}</b><span>${escapeHtml(report.tool.name)} ${escapeHtml(report.tool.version)}</span></div>
  </header>

  <section class="gate ${status.cls}">
    <div class="gate-main">
      <div class="gate-status"><i class="status-dot"></i>${status.text} · ${status.label}</div>
      <h2>${report.pass ? '六条规则没有阻断项' : summary.failedRules + ' 条规则存在阻断项'}</h2>
      <p>${report.pass
        ? '机械门槛已过；警告项和真实截图仍需人工确认，通过不等于设计验收完成。'
        : '先修复阻断项，再谈视觉验收。每条都带文件、行号、原始片段和改法。'}</p>
    </div>
    <div class="score"><b>${report.score}</b><span>/ 100</span><small>gate score</small></div>
  </section>

  <section class="summary" aria-label="审计统计">
    <div class="cell"><b>${summary.files}</b><span>审计文件</span></div>
    <div class="cell ${summary.errors > 0 ? 'bad' : ''}"><b>${summary.errors}</b><span>阻断项</span></div>
    <div class="cell ${summary.warnings > 0 ? 'warn' : ''}"><b>${summary.warnings}</b><span>警告项</span></div>
    <div class="cell"><b>${summary.passedRules}/${summary.rules}</b><span>规则无阻断</span></div>
  </section>

  ${renderTokenStrip(report)}

  <section class="section" aria-labelledby="rules-title">
    <div class="section-head">
      <div><p>Rule matrix</p><h2 id="rules-title">六条硬门槛</h2></div>
      <span class="section-count">${summary.errors} 阻断 · ${summary.warnings} 警告</span>
    </div>
    <div class="rules">
${renderRuleCards(report)}
    </div>
  </section>

  <section class="section" aria-labelledby="shot-title">
    <div class="section-head">
      <div><p>Real render · Chromium</p><h2 id="shot-title">真实截图</h2></div>
      <span class="section-count">${report.screenshot && report.screenshot.status === 'captured' ? 'captured' : 'not captured'}</span>
    </div>
${renderScreenshot(report)}
  </section>

  <section class="section" aria-labelledby="findings-title">
    <div class="section-head">
      <div><p>Findings · file:line</p><h2 id="findings-title">逐行定位</h2></div>
      <span class="section-count">${escapeHtml(root)}</span>
    </div>
    <div class="findings">
${renderFindings(report.findings, maxFindings)}
    </div>
  </section>

  <footer class="footer">
    <span><b>${escapeHtml(report.tool.name)}</b> · ${escapeHtml(report.tool.version)} · 本地运行，无凭据</span>
    <span>${escapeHtml(report.root)} · ${report.durationMs} ms</span>
  </footer>
</main>
<script type="application/json" id="report-data">${embedded}</script>
</body>
</html>`
}

export function renderReportMarkdown(report) {
  const lines = []
  lines.push('# UI 去 AI 味审计 · ' + (report.pass ? 'PASS' : 'BLOCKED'))
  lines.push('')
  lines.push('- 根目录：`' + report.root + '`')
  lines.push('- 文件：' + report.summary.files + ' · 阻断：' + report.summary.errors + ' · 警告：' + report.summary.warnings)
  lines.push('- 生成：' + report.generatedAt)
  lines.push('')
  lines.push('## 规则')
  lines.push('')
  lines.push('| 规则 | 状态 | 阻断 | 警告 |')
  lines.push('| --- | --- | --- | --- |')
  for (const rule of report.rules) {
    lines.push('| ' + rule.id + ' · ' + rule.title + ' | ' + rule.status + ' | ' + rule.errors + ' | ' + rule.warnings + ' |')
  }
  lines.push('')
  lines.push('## 发现')
  lines.push('')
  for (const finding of report.findings) {
    lines.push('- `' + finding.path + ':' + finding.line + ':' + finding.column + '` [' + finding.rule + '/' + finding.severity + '] ' + finding.message)
    if (finding.fix) lines.push('  - 改法：' + finding.fix)
  }
  return lines.join('\n') + '\n'
}
