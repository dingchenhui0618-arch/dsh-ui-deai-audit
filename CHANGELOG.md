# Changelog

## 0.1.0 — 2026-12-01

Initial public release.

- Six mechanical delivery gates: 4/8pt spacing, no large gradients, no emoji
  icons, explicit fonts, informative copy, token-first colours.
- Offset-preserving scanners for CSS, HTML and TSX/TSX-inline styles, CSS-in-JS
  objects, JSX text and Tailwind utility classes.
- `report.json`, standalone `report.html` and Markdown summaries.
- Real browser screenshots through the local Chrome/Chromium/Edge headless
  screenshot mode, embedded into the report; honest `skipped`/`failed` status
  when no browser or page is available.
- CLI `ui-deai-audit`, DSH tool `ui_deai_audit`, and a `conversation.view` panel.
- Zero runtime dependencies; `lib/` is built from `src/` by `scripts/build.mjs`.
- 56 Node tests covering the scanners, all six rules, suppression directives,
  CLI exit codes, report escaping, host route/tool lifecycle, local-only access,
  and real PNG capture.
