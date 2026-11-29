'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')

const ROOT = path.join(__dirname, '..', '..')
const OUTPUT = /\bconsole\s*\.|process\s*\.\s*(stdout|stderr)\b/

function sources(dir) {
  const found = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) found.push(...sources(full))
    else if (/\.(ts|js|cjs)$/.test(entry.name)) found.push(full)
  }
  return found
}

function logSites(dir) {
  return sources(dir).filter((file) => OUTPUT.test(fs.readFileSync(file, 'utf8')))
}

test('observability: the core and the adapters have no log channel besides the result', () => {
  assert.deepEqual(logSites(path.join(ROOT, 'src')), [])
  assert.deepEqual(logSites(path.join(ROOT, 'adapters')), [])
})

test('observability: a log call in a source file is detected', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-obs-'))
  fs.writeFileSync(path.join(dir, 'clean.ts'), 'export const a = 1\n')
  assert.deepEqual(logSites(dir), [])
  fs.writeFileSync(path.join(dir, 'leaky.ts'), 'export const a = (k: string) => console.log(k)\n')
  fs.writeFileSync(path.join(dir, 'raw.js'), 'process.stderr.write("x")\n')
  assert.deepEqual(logSites(dir).map((f) => path.basename(f)).sort(), ['leaky.ts', 'raw.js'])
})
