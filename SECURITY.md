# Security

## What this plugin does

`dsh-ui-deai-audit` reads source files under the directory you point it at, runs
a local static analysis, optionally launches a locally installed browser in
headless mode to screenshot an HTML page, and writes a JSON/HTML report plus a
PNG under `$DSH_HOME/ui-deai-audit/` (or a path you supply).

## Data and credentials

- No network requests are made by the audit engine.
- No API keys, tokens or credentials are read or required.
- The browser is launched with a temporary `--user-data-dir`; it is not the
  user's normal browser profile, and its cookies/history are not inspected.
- Reports contain source snippets and a screenshot of the audited page. Treat a
  report as potentially sensitive if the audited page contains customer data.
- The plugin does not write to the audited project unless you explicitly ask the
  CLI to write `--html`, `--out` or `--md` there.

## Trust boundary

This is a delivery-quality gate, not a security boundary. A malicious page or
source file can describe itself in ways the static scanner does not understand;
the gate reports what it can prove from syntax, and the screenshot shows what a
browser rendered. It does not sandbox, execute or trust the audited application.

## Reporting a vulnerability

Open a private security advisory on the GitHub repository, or contact the
maintainer through the repository's issue tracker without including secrets.
