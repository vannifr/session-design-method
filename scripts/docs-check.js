'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const SKIP_DIRS = new Set(['node_modules', 'dist', 'stryker-tmp', 'reports', '.git', 'export'])
const README_SECTIONS = ['Problem', 'Who it is for', 'What it is not', 'Compared with alternatives', 'Installation', 'Demo run', 'Status', 'Licences', 'Limits']
const ROADMAP_SECTIONS = ['Non-goals', 'Phases', 'Path to a second implementation']
const DIATAXIS = ['tutorials', 'how-to', 'reference', 'explanation']

function markdownFiles(dir, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!SKIP_DIRS.has(entry.name)) markdownFiles(path.join(dir, entry.name), out)
    } else if (entry.name.endsWith('.md')) out.push(path.join(dir, entry.name))
  }
  return out
}

function slug(heading) {
  return heading.toLowerCase().replace(/[`*_]/g, '').replace(/[^\p{L}\p{N} -]/gu, '').trim().replace(/ /g, '-')
}

function stripFences(text) {
  return text.replace(/^```[^\n]*\n[\s\S]*?^```/gm, '')
}

function anchors(file) {
  const found = new Set()
  for (const m of stripFences(fs.readFileSync(file, 'utf8')).matchAll(/^#{1,6}\s+(.+)$/gm)) found.add(slug(m[1]))
  return found
}

function checkLinks(root) {
  const errors = []
  for (const file of markdownFiles(root, [])) {
    const text = stripFences(fs.readFileSync(file, 'utf8')).replace(/`[^`\n]*`/g, '')
    for (const m of text.matchAll(/\[[^\]]*\]\(([^)\s]+)\)/g)) {
      const target = m[1]
      if (/^[a-z][a-z0-9+.-]*:/i.test(target)) continue
      const [rel, hash] = target.split('#')
      const dest = rel === '' ? file : path.resolve(path.dirname(file), rel)
      if (!fs.existsSync(dest)) {
        errors.push(`${path.relative(root, file)}: broken link ${target}`)
      } else if (hash && dest.endsWith('.md') && !anchors(dest).has(hash)) {
        errors.push(`${path.relative(root, file)}: missing anchor ${target}`)
      }
    }
  }
  return errors
}

function headings(file) {
  return new Set([...stripFences(fs.readFileSync(file, 'utf8')).matchAll(/^#{2,3}\s+(.+)$/gm)].map((m) => m[1].trim()))
}

function checkSections(root) {
  const errors = []
  const need = (rel, list) => {
    const file = path.join(root, rel)
    if (!fs.existsSync(file)) return errors.push(`${rel}: missing`)
    const have = headings(file)
    for (const h of list) if (!have.has(h)) errors.push(`${rel}: missing section "${h}"`)
  }
  need('README.md', README_SECTIONS)
  need('ROADMAP.md', ROADMAP_SECTIONS)
  for (const d of DIATAXIS) {
    const dir = path.join(root, 'docs', d)
    if (!fs.existsSync(dir) || !fs.readdirSync(dir).some((f) => f.endsWith('.md'))) errors.push(`docs/${d}: no page`)
  }
  if (!fs.existsSync(path.join(root, 'docs', 'adr', 'README.md'))) errors.push('docs/adr/README.md: missing')
  return errors
}

function quickstart(root, file) {
  const text = fs.readFileSync(path.join(root, file), 'utf8')
  const commands = []
  const expected = []
  for (const m of text.matchAll(/^```(sh quickstart|text expected)\n([\s\S]*?)^```/gm)) {
    const lines = m[2].split('\n').filter((l) => l.trim() !== '')
    if (m[1] === 'sh quickstart') commands.push(...lines)
    else expected.push(...lines)
  }
  if (!commands.length) return { errors: [`${file}: no "sh quickstart" block`], output: '' }
  const errors = []
  let output = ''
  for (const command of commands) {
    const r = spawnSync('sh', ['-c', command], { cwd: root, encoding: 'utf8' })
    output += `${r.stdout}${r.stderr}`
    if (r.status !== 0) errors.push(`${file}: command failed (exit ${r.status}): ${command}`)
  }
  for (const line of expected) if (!output.includes(line)) errors.push(`${file}: expected output line not found: ${line}`)
  return { errors, output }
}

function main(argv) {
  const mode = argv[0]
  let errors = []
  if (mode === 'links') errors = checkLinks(ROOT)
  else if (mode === 'sections') errors = checkSections(ROOT)
  else if (mode === 'quickstart') errors = quickstart(ROOT, 'docs/tutorials/quickstart.md').errors
  else {
    process.stderr.write('usage: docs-check.js links|sections|quickstart\n')
    return 2
  }
  for (const e of errors) process.stderr.write(`FAIL ${e}\n`)
  if (!errors.length) process.stdout.write(`docs-check ${mode}: ok\n`)
  return errors.length ? 1 : 0
}

if (require.main === module) process.exit(main(process.argv.slice(2)))
module.exports = { checkLinks, checkSections, quickstart, slug }
