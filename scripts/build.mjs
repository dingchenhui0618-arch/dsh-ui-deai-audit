#!/usr/bin/env node
// Dependency-free build: copy the host modules, inline the client CSS, wrap the
// CommonJS client for window.__ModuleLoader__, then compile and import the
// results so a broken build fails here instead of in the browser.

import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { wrapClient } from './wrap-client.mjs'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'lib')
const pkg = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'))

function normalize(text) {
  return String(text).replace(/\r\n/g, '\n').replace(/\r/g, '\n')
}

async function copyNormalized(from, to) {
  const text = normalize(await readFile(from, 'utf8'))
  await writeFile(to, text, 'utf8')
}

await rm(out, { recursive: true, force: true })
await mkdir(join(out, 'parse'), { recursive: true })
await mkdir(join(out, 'rules'), { recursive: true })

const modules = ['audit.js', 'design.js', 'scanner.js', 'screenshot.js', 'report-html.js']
for (const module of modules) {
  await copyNormalized(join(root, 'src', module), join(out, module))
}
for (const module of ['css.js', 'html.js', 'js.js']) {
  await copyNormalized(join(root, 'src', 'parse', module), join(out, 'parse', module))
}
for (const module of ['colors.js', 'copy.js', 'emoji.js', 'fonts.js', 'gradient.js', 'helpers.js', 'spacing.js']) {
  await copyNormalized(join(root, 'src', 'rules', module), join(out, 'rules', module))
}
await copyNormalized(join(root, 'src', 'host.js'), join(out, 'index.js'))
await copyNormalized(join(root, 'src', 'cli.mjs'), join(out, 'cli.js'))
await copyNormalized(join(root, 'src', 'client-css.cjs'), join(out, 'client-css.cjs'))

const cssModule = await import(pathToFileURL(join(root, 'src', 'client-css.cjs')).href)
const css = cssModule.default
if (typeof css !== 'string' || css.length === 0) {
  throw new Error('src/client-css.cjs did not export a non-empty CSS string')
}

const clientSource = normalize(await readFile(join(root, 'src', 'client.cjs'), 'utf8'))
const CSS_REQUIRE = /require\((['"])\.\/client-css\.cjs\1\)/
if (!CSS_REQUIRE.test(clientSource)) {
  throw new Error('src/client.cjs no longer requires ./client-css.cjs — update scripts/build.mjs')
}
const bundle = wrapClient(clientSource.replace(CSS_REQUIRE, JSON.stringify(css)), pkg.name)
await writeFile(join(out, 'client.js'), normalize(bundle), 'utf8')

new Function(bundle)
const host = await import(pathToFileURL(join(out, 'index.js')).href)
if (host.name !== pkg.name || typeof host.apply !== 'function') {
  throw new Error('invalid host plugin export: expected name "' + pkg.name + '" and an apply() function')
}

console.log('Built ' + pkg.name + ' ' + pkg.version + ': lib/index.js, lib/cli.js, lib/client.js')
