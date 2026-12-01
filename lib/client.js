/* dsh-ui-deai-audit client bundle — generated from src/client.cjs */
window.__ModuleLoader__.load({
  id: "dsh-ui-deai-audit",
  factory: (require) => {
    var module = { exports: {} };
    var exports = module.exports;
// Client half of dsh-ui-deai-audit: the delivery-gate panel.
//
// CommonJS because the build wraps it in window.__ModuleLoader__.load() and
// the harness supplies React through require('react').

const React = require('react')
const h = React.createElement
const CSS = ".da-root{display:flex;flex-direction:column;gap:16px;padding:16px;height:100%;overflow:auto;color:inherit;font:inherit;font-size:13px;line-height:1.5}.da-head{display:flex;flex-direction:column;gap:12px}.da-title-row{display:flex;align-items:center;gap:12px;min-width:0}.da-mark{width:32px;height:32px;flex:0 0 auto;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;display:grid;place-items:center;color:var(--dsw-alias-brand-primary);background:var(--dsw-alias-bg-layer-1)}.da-title{font-size:15px;font-weight:600;letter-spacing:-.01em;line-height:1.3}.da-sub{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.45}.da-spacer{flex:1}.da-gate{display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.06em}.da-gate.da-ok{color:var(--dsw-alias-state-success-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 40%,var(--dsw-alias-border-l1))}.da-gate.da-bad{color:var(--dsw-alias-state-error-primary);border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 44%,var(--dsw-alias-border-l1))}.da-controls{display:flex;align-items:center;gap:8px}.da-input{flex:1;min-width:0;height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-base);color:inherit;font:inherit;font-size:12px;outline:none}.da-input::placeholder{color:var(--dsw-alias-label-secondary);opacity:.75}.da-input:focus{border-color:var(--dsw-alias-brand-primary)}.da-btn{display:inline-flex;align-items:center;gap:8px;height:32px;padding:0 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);color:inherit;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap}.da-btn:hover{background:var(--dsw-alias-bg-layer-2)}.da-btn:disabled{opacity:.45;cursor:default}.da-primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}.da-primary:hover{background:var(--dsw-alias-brand-primary);opacity:.92}.da-error{border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent);border-radius:8px;padding:8px 12px;font-size:12px;color:var(--dsw-alias-state-error-primary)}.da-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px}.da-stat{padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);min-width:0}.da-stat b{display:block;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:22px;line-height:1.15;font-weight:500;font-variant-numeric:tabular-nums;letter-spacing:-.02em}.da-stat span{display:block;margin-top:4px;font-size:11px;color:var(--dsw-alias-label-secondary)}.da-stat.da-bad b{color:var(--dsw-alias-state-error-primary)}.da-stat.da-warn b{color:var(--dsw-alias-state-warn-primary)}.da-banner{border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 42%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 7%,transparent);border-radius:8px;padding:8px 12px;font-size:12px;color:var(--dsw-alias-state-error-primary)}.da-rules{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.da-rule{display:flex;flex-direction:column;gap:8px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);min-width:0}.da-rule.da-bad{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary) 34%,var(--dsw-alias-border-l1))}.da-rule.da-warn{border-color:color-mix(in srgb,var(--dsw-alias-state-warn-primary) 30%,var(--dsw-alias-border-l1))}.da-rule-head{display:flex;align-items:center;justify-content:space-between;gap:8px}.da-rule-id{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.08em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}.da-rule-status{display:inline-flex;align-items:center;gap:4px;font-size:10px;letter-spacing:.04em}.da-rule-status.da-ok{color:var(--dsw-alias-state-success-primary)}.da-rule-status.da-warn{color:var(--dsw-alias-state-warn-primary)}.da-rule-status.da-bad{color:var(--dsw-alias-state-error-primary)}.da-rule-title{font-size:12px;font-weight:500;line-height:1.45}.da-rule-foot{font-size:11px;color:var(--dsw-alias-label-secondary)}.da-section{display:flex;flex-direction:column;gap:8px}.da-section-head{display:flex;align-items:flex-end;justify-content:space-between;gap:12px}.da-kicker{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.1em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}.da-section-title{font-size:14px;font-weight:600;line-height:1.4}.da-mono{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.da-shot{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;overflow:hidden;background:var(--dsw-alias-bg-layer-1)}.da-shot img{display:block;width:100%;height:auto}.da-shot-meta{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border-top:1px solid var(--dsw-alias-border-l1)}.da-shot-empty{display:flex;align-items:flex-start;gap:12px;padding:16px;border:1px dashed var(--dsw-alias-border-l2);border-radius:8px;background:var(--dsw-alias-bg-layer-1)}.da-shot-icon{width:32px;height:32px;flex:0 0 auto;display:grid;place-items:center;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;color:var(--dsw-alias-label-secondary)}.da-shot-title{font-size:13px;font-weight:600;margin-bottom:4px}.da-shot-copy{font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.5}.da-empty{padding:16px;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);font-size:12px;color:var(--dsw-alias-label-secondary);line-height:1.55}.da-findings{display:flex;flex-direction:column;gap:8px}.da-finding{display:grid;grid-template-columns:56px 1fr;border:1px solid var(--dsw-alias-border-l1);border-radius:8px;background:var(--dsw-alias-bg-layer-1);overflow:hidden}.da-finding.da-bad{border-left:3px solid var(--dsw-alias-state-error-primary)}.da-finding.da-warn{border-left:3px solid var(--dsw-alias-state-warn-primary)}.da-line{display:flex;align-items:baseline;gap:2px;padding:12px 8px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,var(--dsw-alias-bg-base) 38%,transparent)}.da-line span{font-size:9px}.da-finding-body{padding:12px;min-width:0}.da-finding-top{display:flex;align-items:center;gap:8px;margin-bottom:8px;flex-wrap:wrap}.da-rule-tag{padding:2px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.06em;text-transform:uppercase;color:var(--dsw-alias-label-secondary)}.da-sev{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;letter-spacing:.06em}.da-sev.da-bad{color:var(--dsw-alias-state-error-primary)}.da-sev.da-warn{color:var(--dsw-alias-state-warn-primary)}.da-value{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:10px;color:var(--dsw-alias-label-secondary);max-width:48%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.da-message{font-size:13px;line-height:1.5;margin-bottom:8px}.da-code{margin:0 0 8px;padding:8px 12px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;background:var(--dsw-alias-bg-base);color:inherit;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.5;white-space:pre-wrap;word-break:break-word;overflow:auto}.da-fix{font-size:12px;line-height:1.55;color:var(--dsw-alias-label-secondary)}.da-fix span{margin-right:8px;padding:1px 4px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:9px;letter-spacing:.06em;color:var(--dsw-alias-label-primary)}.da-more{font-size:11px;color:var(--dsw-alias-label-secondary);padding:0 4px}.da-history{display:flex;flex-direction:column;gap:4px}.da-history-row{display:grid;grid-template-columns:56px 64px 1fr auto;gap:8px;align-items:center;padding:4px 8px;border:1px solid var(--dsw-alias-border-l1);border-radius:4px;background:var(--dsw-alias-bg-layer-1);font-size:11px}.da-history-root{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--dsw-alias-label-secondary)}.da-footer{display:flex;align-items:center;justify-content:space-between;gap:8px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1);margin-top:4px}.da-footer .da-mono{font-size:10px}@media (max-width:720px){.da-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.da-rules{grid-template-columns:1fr}.da-controls{flex-wrap:wrap}.da-input{flex-basis:100%}.da-history-row{grid-template-columns:48px 56px 1fr}}"

const API = '/dsh-ui-deai-audit'
const POLL_MS = 4000
const MAX_ROWS = 80

let snap = { data: null, error: '', at: 0 }
const listeners = new Set()
let timer = null

function emit() {
  Array.from(listeners).forEach(function (listener) {
    try {
      listener(snap)
    } catch (error) {
      if (typeof console !== 'undefined' && console.warn) console.warn('[dsh-ui-deai-audit] listener failed', error)
    }
  })
}

function load() {
  fetch(API + '/state', { headers: { accept: 'application/json' } })
    .then(function (response) { return response.json() })
    .then(function (data) {
      snap = { data: data, error: '', at: Date.now() }
      emit()
    })
    .catch(function (error) {
      snap = { data: snap.data, error: String((error && error.message) || error), at: Date.now() }
      emit()
    })
}

function subscribe(listener) {
  listeners.add(listener)
  if (timer === null) {
    load()
    timer = setInterval(load, POLL_MS)
  }
  listener(snap)
  return function () {
    listeners.delete(listener)
    if (listeners.size === 0 && timer !== null) {
      clearInterval(timer)
      timer = null
    }
  }
}

function postAudit(root, screenshot) {
  return fetch(API + '/audit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ root: root, screenshot: screenshot !== false }),
  }).then(function (response) {
    return response.json().then(function (body) {
      if (!response.ok) throw new Error(body.error || ('HTTP ' + response.status))
      return body
    })
  })
}

function icon(name, size) {
  const dimension = size || 16
  const common = {
    width: dimension,
    height: dimension,
    viewBox: '0 0 20 20',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.5,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': 'true',
  }
  if (name === 'check') return h('svg', common, h('path', { d: 'M4 10.5l4 4 8-9' }))
  if (name === 'cross') return h('svg', common, h('path', { d: 'M5 5l10 10M15 5L5 15' }))
  if (name === 'warn') return h('svg', common, h('path', { d: 'M10 3l7 13H3L10 3zM10 8v4M10 15h.01' }))
  if (name === 'scan') {
    return h('svg', common,
      h('path', { d: 'M7 3H3v4M13 3h4v4M17 13v4h-4M3 13v4h4' }),
      h('path', { d: 'M6 10h8M10 6v8' }),
    )
  }
  if (name === 'open') return h('svg', common, h('path', { d: 'M11 4h5v5M16 4L9 11M8 5H4v11h11v-4' }))
  if (name === 'refresh') return h('svg', common, h('path', { d: 'M16 10a6 6 0 1 1-2-4.5M16 4v4h-4' }))
  if (name === 'camera') return h('svg', common, h('path', { d: 'M3 7h3l2-2h4l2 2h3v9H3V7z' }), h('circle', { cx: 10, cy: 11, r: 2.6 }))
  if (name === 'file') return h('svg', common, h('path', { d: 'M5 3h7l3 3v11H5V3zM12 3v3h3' }))
  return h('svg', common, h('circle', { cx: 10, cy: 10, r: 7 }))
}

function statusOf(rule) {
  if (rule.status === 'fail') return { label: '阻断', tone: 'bad', icon: 'cross' }
  if (rule.status === 'warn') return { label: '警告', tone: 'warn', icon: 'warn' }
  return { label: '通过', tone: 'ok', icon: 'check' }
}

function Stat(props) {
  return h('div', { className: 'da-stat' + (props.tone ? ' da-' + props.tone : '') },
    h('b', null, String(props.value)),
    h('span', null, props.label),
  )
}

function RuleCard(props) {
  const rule = props.rule
  const status = statusOf(rule)
  const counts = rule.errors === 0 && rule.warnings === 0
    ? '0 条'
    : [rule.errors > 0 ? rule.errors + ' 阻断' : '', rule.warnings > 0 ? rule.warnings + ' 警告' : ''].filter(Boolean).join(' · ')
  return h('div', { className: 'da-rule da-' + status.tone },
    h('div', { className: 'da-rule-head' },
      h('span', { className: 'da-rule-id' }, rule.id),
      h('span', { className: 'da-rule-status da-' + status.tone }, icon(status.icon, 13), status.label),
    ),
    h('div', { className: 'da-rule-title' }, rule.title),
    h('div', { className: 'da-rule-foot' }, counts),
  )
}

function Finding(props) {
  const finding = props.finding
  const tone = finding.severity === 'error' ? 'bad' : 'warn'
  return h('div', { className: 'da-finding da-' + tone },
    h('div', { className: 'da-line' }, 'L' + finding.line, h('span', null, ':' + finding.column)),
    h('div', { className: 'da-finding-body' },
      h('div', { className: 'da-finding-top' },
        h('span', { className: 'da-rule-tag' }, finding.rule),
        h('span', { className: 'da-sev da-' + tone }, tone === 'bad' ? '阻断' : '警告'),
        finding.value ? h('span', { className: 'da-value' }, finding.value) : null,
      ),
      h('div', { className: 'da-message' }, finding.message),
      finding.snippet ? h('pre', { className: 'da-code' }, finding.snippet) : null,
      finding.fix ? h('div', { className: 'da-fix' }, h('span', null, '改法'), finding.fix) : null,
    ),
  )
}

function Screenshot(props) {
  const report = props.report
  const shot = report.screenshot
  if (!shot || shot.status !== 'captured') {
    return h('div', { className: 'da-shot-empty' },
      h('span', { className: 'da-shot-icon' }, icon('camera', 20)),
      h('div', null,
        h('div', { className: 'da-shot-title' }, '没有真实截图'),
        h('div', { className: 'da-shot-copy' }, shot && shot.reason ? shot.reason : '未请求截图'),
        h('div', { className: 'da-shot-copy' }, '让模型调用 ui_deai_audit，或给项目加一个 index.html。'),
      ),
    )
  }
  return h('div', { className: 'da-shot' },
    h('img', {
      src: API + '/asset/screenshot.png?v=' + encodeURIComponent(shot.capturedAt || ''),
      alt: '被审页面的真实浏览器渲染截图',
      loading: 'lazy',
    }),
    h('div', { className: 'da-shot-meta' },
      h('span', { className: 'da-mono' }, shot.page || ''),
      h('span', { className: 'da-mono' }, shot.width + '×' + shot.height + ' · ' + shot.browser),
    ),
  )
}

function Panel() {
  const [state, setState] = React.useState(snap)
  const [root, setRoot] = React.useState('')
  const [busy, setBusy] = React.useState(false)
  const [actionError, setActionError] = React.useState('')

  React.useEffect(function () { return subscribe(setState) }, [])

  const data = state.data
  const report = data && data.report
  const history = (data && data.history) || []
  const configured = (data && data.configured) || {}

  React.useEffect(function () {
    if (root.length > 0) return
    const candidate = (report && report.root) || configured.root || ''
    if (candidate.length > 0) setRoot(candidate)
  }, [report, configured.root])

  function runAudit() {
    if (busy) return
    setBusy(true)
    setActionError('')
    postAudit(root, true)
      .then(function () { load() })
      .catch(function (error) {
        setActionError(String((error && error.message) || error))
      })
      .then(function () { setBusy(false) })
  }

  function openReport() {
    if (typeof window !== 'undefined') window.open(API + '/report', '_blank', 'noopener')
  }

  const summary = report ? report.summary : { files: 0, findings: 0, errors: 0, warnings: 0, rules: 6, passedRules: 0 }
  const gate = report ? report.pass : undefined
  const findings = report ? report.findings.slice(0, MAX_ROWS) : []
  const ruleList = report ? report.rules : []

  return h('div', { className: 'da-root' },
    h('div', { className: 'da-head' },
      h('div', { className: 'da-title-row' },
        h('span', { className: 'da-mark' }, icon('scan', 20)),
        h('div', null,
          h('div', { className: 'da-title' }, '交付门槛'),
          h('div', { className: 'da-sub' }, '六条硬规则 · 真实产物 · 文件行号'),
        ),
        h('span', { className: 'da-spacer' }),
        report ? h('span', { className: 'da-gate da-' + (gate ? 'ok' : 'bad') }, icon(gate ? 'check' : 'cross', 14), gate ? 'PASS' : 'BLOCKED') : null,
      ),
      h('div', { className: 'da-controls' },
        h('input', {
          className: 'da-input',
          value: root,
          placeholder: '项目或文件路径，例如 D:\\Projects\\my-site',
          spellCheck: false,
          onChange: function (event) { setRoot(event.target.value) },
          onKeyDown: function (event) { if (event.key === 'Enter') runAudit() },
        }),
        h('button', { className: 'da-btn da-primary', type: 'button', disabled: busy || root.trim().length === 0, onClick: runAudit },
          icon('scan', 14), busy ? '审计中' : '审计'),
        h('button', { className: 'da-btn', type: 'button', disabled: report === null || report === undefined, onClick: openReport }, icon('open', 14), '报告'),
        h('button', { className: 'da-btn', type: 'button', onClick: function () { load() } }, icon('refresh', 14), '刷新'),
      ),
    ),

    (state.error || actionError || (data && data.lastError)) ? h('div', { className: 'da-error' },
      state.error ? 'host 通信失败：' + state.error : (actionError || (data && data.lastError))) : null,

    report ? h('div', { className: 'da-stats' },
      h(Stat, { label: '文件', value: summary.files }),
      h(Stat, { label: '阻断', value: summary.errors, tone: summary.errors > 0 ? 'bad' : '' }),
      h(Stat, { label: '警告', value: summary.warnings, tone: summary.warnings > 0 ? 'warn' : '' }),
      h(Stat, { label: '规则', value: summary.passedRules + '/' + summary.rules }),
    ) : null,

    report && summary.errors > 0 ? h('div', { className: 'da-banner da-bad' }, report.gate && report.gate.reason ? report.gate.reason : '存在阻断项') : null,

    report ? h('div', { className: 'da-rules' }, ruleList.map(function (rule) {
      return h(RuleCard, { key: rule.id, rule: rule })
    })) : null,

    h('div', { className: 'da-section' },
      h('div', { className: 'da-section-head' },
        h('div', null,
          h('div', { className: 'da-kicker' }, 'Real render'),
          h('div', { className: 'da-section-title' }, '真实截图'),
        ),
        h('span', { className: 'da-mono' }, report && report.screenshot ? report.screenshot.status : 'not captured'),
      ),
      report ? h(Screenshot, { report: report }) : h('div', { className: 'da-empty' }, '尚无审计结果。输入路径后点“审计”，或让模型调用 ui_deai_audit。'),
    ),

    report ? h('div', { className: 'da-section' },
      h('div', { className: 'da-section-head' },
        h('div', null,
          h('div', { className: 'da-kicker' }, 'Findings · file:line'),
          h('div', { className: 'da-section-title' }, '逐行定位'),
        ),
        h('span', { className: 'da-mono' }, findings.length + ' / ' + report.findings.length + ' 条'),
      ),
      findings.length === 0
        ? h('div', { className: 'da-empty' }, '没有阻断项。警告项与真实截图仍需人工确认。')
        : h('div', { className: 'da-findings' }, findings.map(function (finding, index) {
          return h(Finding, { key: finding.path + ':' + finding.line + ':' + finding.column + ':' + index, finding: finding })
        })),
      report.findings.length > MAX_ROWS ? h('div', { className: 'da-more' }, '还有 ' + (report.findings.length - MAX_ROWS) + ' 条，完整列表见报告。') : null,
    ) : null,

    history.length > 0 ? h('div', { className: 'da-section' },
      h('div', { className: 'da-section-head' },
        h('div', null,
          h('div', { className: 'da-kicker' }, 'Recent runs'),
          h('div', { className: 'da-section-title' }, '最近运行'),
        ),
      ),
      h('div', { className: 'da-history' }, history.slice(0, 5).map(function (entry, index) {
        return h('div', { className: 'da-history-row', key: String(entry.at) + '-' + index },
          h('span', { className: 'da-mono' }, entry.at ? entry.at.slice(11, 19) : '—'),
          h('span', { className: entry.pass ? 'da-ok' : 'da-bad' }, entry.pass ? 'PASS' : 'BLOCKED'),
          h('span', { className: 'da-history-root' }, entry.root),
          h('span', { className: 'da-mono' }, entry.errors + ' 阻断 / ' + entry.warnings + ' 警告'),
        )
      })),
    ) : null,

    h('div', { className: 'da-footer' },
      h('span', { className: 'da-mono' }, 'dsh-ui-deai-audit 0.1.0'),
      h('span', { className: 'da-mono' }, '本地审计 · 不上传产物'),
    ),
  )
}

function apply(ctx) {
  ctx.effect(function () {
    return function () {
      if (timer !== null) {
        clearInterval(timer)
        timer = null
      }
      listeners.clear()
      snap = { data: null, error: '', at: 0 }
    }
  })

  ctx.effect(function () {
    const style = document.createElement('style')
    style.dataset.plugin = 'dsh-ui-deai-audit'
    style.textContent = CSS
    document.head.appendChild(style)
    return function () { style.remove() }
  })

  ctx.slots.inject('conversation.view', function () {
    let disposeView
    try {
      disposeView = ctx.slots.register(
        { name: 'conversation.view', id: 'deai-audit', order: 50, label: '交付门槛' },
        Panel,
      )
    } catch (error) {
      disposeView = undefined
      if (typeof console !== 'undefined' && console.warn) {
        console.warn('[dsh-ui-deai-audit] could not register the panel; the host tool still works', error)
      }
    }
    return typeof disposeView === 'function' ? disposeView : function () {}
  })
}

module.exports = {
  name: 'dsh-ui-deai-audit',
  inject: ['slots'],
  apply: apply,
}
    return module.exports;
  },
});
