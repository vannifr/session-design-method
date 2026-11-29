'use strict'

const fs = require('node:fs')
const path = require('node:path')

const REPO = path.join(__dirname, '..', '..')
const ROOT = process.env.SDM_ROOT ? path.resolve(process.env.SDM_ROOT) : REPO

const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const exists = (rel) => fs.existsSync(path.join(ROOT, rel))

function walk(dir, filter, out = []) {
  if (!fs.existsSync(dir)) return out
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue
    const p = path.join(dir, e.name)
    if (e.isDirectory()) walk(p, filter, out)
    else if (filter(p)) out.push(p)
  }
  return out
}

function section(markdown, heading) {
  const lines = markdown.split('\n')
  const start = lines.findIndex((l) => /^#{1,6} /.test(l) && l.toLowerCase().includes(heading.toLowerCase()))
  if (start < 0) return null
  const level = lines[start].match(/^#+/)[0].length
  const out = []
  for (const l of lines.slice(start + 1)) {
    const m = l.match(/^(#+) /)
    if (m && m[1].length <= level) break
    out.push(l)
  }
  return out.join('\n').trim()
}

const FORBIDDEN = [
  [/(?:require\s*\(|from\s+|import\s*\(?)\s*['"](?:node:)?(?:fs|fs\/promises|net|tls|http|https|http2|dgram|dns|dns\/promises|child_process|worker_threads|cluster|vm|inspector|module)['"]/, 'imports a file system, network or process module'],
  [/\brequire\s*\(\s*[^'"\s)]/, 'calls require with a non-literal argument'],
  [/\bimport\s*\(\s*[^'"\s)]/, 'calls import() with a non-literal argument'],
  [/\bprocess\.(?:binding|dlopen)\b/, 'uses process.binding or process.dlopen'],
  [/\bfetch\s*\(/, 'calls fetch'],
  [/\b(?:XMLHttpRequest|WebSocket|EventSource)\b/, 'uses a network API'],
  [/\beval\s*\(|\bnew\s+Function\s*\(/, 'evaluates code at run time'],
]

function scanSource(dir) {
  const files = walk(dir, (p) => /\.(?:js|mjs|cjs|ts|mts|cts)$/.test(p))
  const violations = []
  for (const f of files) {
    const lines = fs.readFileSync(f, 'utf8').split('\n')
    lines.forEach((line, i) => {
      for (const [rx, why] of FORBIDDEN) if (rx.test(line)) violations.push(`${path.relative(dir, f)}:${i + 1} ${why}`)
    })
  }
  return { files, violations }
}

const READ_ONLY_TOOLS = new Set(['Read', 'Grep', 'Glob'])

function agentToolProblems(file) {
  const text = fs.readFileSync(file, 'utf8')
  const fm = text.match(/^---\n([\s\S]*?)\n---/)
  if (!fm) return [`${file}: no frontmatter; declare name and tools`]
  const tools = fm[1].match(/^tools:\s*(.*)$/m)
  if (!tools) return [`${file}: no tools line; an agent without it inherits every tool`]
  const list = tools[1].split(',').map((s) => s.trim()).filter(Boolean)
  if (!list.length) return [`${file}: empty tools list`]
  return list.filter((t) => !READ_ONLY_TOOLS.has(t)).map((t) => `${file}: grants tool ${t}; only Read, Grep and Glob are allowed`)
}

module.exports = { ROOT, REPO, read, exists, walk, section, scanSource, agentToolProblems, FORBIDDEN }
