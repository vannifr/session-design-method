'use strict'
const fs = require('node:fs')
const path = require('node:path')

const ROOT = path.join(__dirname, '..')
const DOC_ROOTS = ['docs', 'spec']
const TERMS = [
  [/\bwhite-?list(s|ed|ing)?\b/i, 'use allowlist'],
  [/\bblack-?list(s|ed|ing)?\b/i, 'use denylist'],
  [/\bmaster\s*\/\s*slave\b|\bslaves?\b/i, 'use primary and replica'],
  [/\bsanity[- ]check(s|ed|ing)?\b/i, 'use confidence check'],
  [/\bgrandfather(ed|ing)?\b/i, 'use legacy status'],
  [/\bguys\b/i, 'use everyone or team'],
  [/\bcrazy\b|\binsane\b/i, 'use a precise word'],
  [/\bdummy\b/i, 'use placeholder'],
]

function markdownFiles(root) {
  const found = []
  const walk = (dir, recurse) => {
    if (!fs.existsSync(dir)) return
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (recurse) walk(full, true)
      } else if (entry.name.endsWith('.md')) found.push(full)
    }
  }
  walk(root, false)
  for (const sub of DOC_ROOTS) walk(path.join(root, sub), true)
  return found.sort()
}

function checkFile(root, file) {
  const rel = path.relative(root, file)
  const errors = []
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  let fenced = false
  let previous = 0
  let h1 = 0
  lines.forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) {
      fenced = !fenced
      return
    }
    if (fenced) return
    const heading = /^(#{1,6})\s+\S/.exec(line)
    if (heading) {
      const level = heading[1].length
      if (level === 1) h1 += 1
      if (previous && level > previous + 1) errors.push(`${rel}:${i + 1}: heading level jumps from ${previous} to ${level}`)
      previous = level
    }
    const image = /!\[([^\]]*)\]\(/.exec(line)
    if (image && !image[1].trim()) errors.push(`${rel}:${i + 1}: image without alt text`)
    const prose = line.replace(/`[^`]*`/g, '')
    for (const [pattern, advice] of TERMS) {
      if (pattern.test(prose)) errors.push(`${rel}:${i + 1}: non-inclusive term, ${advice}`)
    }
  })
  if (h1 !== 1) errors.push(`${rel}: expected exactly one top-level heading, found ${h1}`)
  return errors
}

function checkInclusive(root) {
  return markdownFiles(root).flatMap((file) => checkFile(root, file))
}

function main() {
  const errors = checkInclusive(ROOT)
  for (const e of errors) process.stderr.write(`FAIL ${e}\n`)
  if (!errors.length) process.stdout.write('inclusive-check: ok\n')
  return errors.length ? 1 : 0
}

if (require.main === module) process.exit(main())
module.exports = { checkInclusive }
