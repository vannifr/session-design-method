'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const fs = require('node:fs')
const { ROOT, read, exists, walk, section } = require('./lib.js')

const files = (dirs, rx) => dirs.flatMap((d) => walk(path.join(ROOT, d), (p) => rx.test(p)))

test('[SEC-SECURITY-MD] SECURITY.md names private reporting and numeric response times', () => {
  assert.ok(exists('SECURITY.md'), 'SECURITY.md is missing')
  const text = read('SECURITY.md')
  assert.match(text, /private vulnerability reporting/i, 'name the private reporting channel')
  assert.match(text, /report a vulnerability/i, 'say where the reporter clicks')
  assert.match(text, /do not open a public issue/i, 'forbid public disclosure')
  const times = section(text, 'Response times')
  assert.ok(times, 'add a "Response times" section')
  assert.match(times, /acknowledg\w+ within \d+ (?:working |business )?days/i, 'state an acknowledgement time in days')
  assert.match(times, /within \d+ days/i, 'state an assessment or fix time in days')
})

const REQUIRED_NOTICE = [
  [/Van Exem/, 'Van Exem'],
  [/Hesius/, 'Hesius'],
  [/XP Days Benelux/, 'XP Days Benelux'],
  [/2007/, '2007'],
  [/dimensional planning/i, 'dimensional planning'],
  [/Apache-2\.0/, 'Apache-2.0 for code'],
  [/CC BY 4\.0/, 'CC BY 4.0 for specification and documentation'],
  [/Author: vannifr\./, 'author line vannifr'],
]
const URL_ALLOWED = new Set(['github.com', 'www.npmjs.com'])

test('[SEC-NOTICE] NOTICE.md carries the attribution, the licences and every external source', () => {
  assert.ok(exists('NOTICE.md'), 'NOTICE.md is missing')
  const text = read('NOTICE.md')
  for (const [rx, label] of REQUIRED_NOTICE) assert.match(text, rx, `NOTICE.md must mention ${label}`)
  assert.ok(section(text, 'Third-party content'), 'add a "Third-party content" section, listing items or stating none')
  const own = section(text, 'Own work')
  assert.ok(own && /own work/i.test(own), 'add an "Own work" section')
  const hosts = new Set((text.match(/https?:\/\/[^\s)`"'>]+/g) || []).map((u) => new URL(u).host))
  const scanned = [...files(['spec', 'skill', 'golden', 'conformance/fixtures', 'examples'], /\.(?:md|json|js|ts|txt)$/)]
  if (exists('README.md')) scanned.push(path.join(ROOT, 'README.md'))
  const missing = []
  for (const f of scanned) {
    const body = fs.readFileSync(f, 'utf8')
    for (const u of body.match(/https?:\/\/[^\s)`"'>\],]+/g) || []) {
      let host
      try {
        host = new URL(u).host
      } catch {
        continue
      }
      if (!hosts.has(host) && !URL_ALLOWED.has(host)) missing.push(`${path.relative(ROOT, f)} cites ${host}`)
    }
  }
  assert.deepEqual(missing, [], 'list the origin and licence of each external source in NOTICE.md')
  const mentions = []
  for (const f of scanned) {
    const body = fs.readFileSync(f, 'utf8')
    if (/Van Exem|Hesius|XP Days|dimensional planning/i.test(body) && !/Van Exem/.test(text)) mentions.push(path.relative(ROOT, f))
  }
  assert.deepEqual(mentions, [])
})

const PRIVACY_SECTIONS = ['Data sent to the model provider', 'What must not go in', 'GDPR', 'No personal data in examples or logs']
const PRIVACY_TERMS = [/personal data/i, /client data/i, /GDPR/, /model provider/i, /logs/i]
const EMAIL = /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g
const PHONE = /(?<![\d.])(?:\+\d[\d ()-]{8,}\d|\(?0\d{1,3}\)?[ /-]\d{2,3}[ .-]?\d{2}[ .-]?\d{2,3})(?![\d])/g
const SAFE_DOMAINS = /^(?:example\.(?:com|org|net|invalid)|[a-z0-9-]+\.invalid|users\.noreply\.github\.com)$/

test('[SEC-PRIVACY-DOC] docs/privacy.md covers provider data flow, exclusions, GDPR and logs', () => {
  assert.ok(exists('docs/privacy.md'), 'docs/privacy.md is missing')
  const text = read('docs/privacy.md')
  for (const h of PRIVACY_SECTIONS) {
    const body = section(text, h)
    assert.ok(body && body.length > 40, `add a substantive section "${h}"`)
  }
  for (const rx of PRIVACY_TERMS) assert.match(text, rx, `privacy.md must mention ${rx}`)
})

test('[SEC-PRIVACY-EXAMPLES] examples, fixtures and golden files hold no email address or telephone number', () => {
  const targets = files(['examples', 'golden', 'conformance/fixtures', 'conformance/security/fixtures', 'docs'], /\.(?:md|json|txt|js|ts)$/)
  const hits = []
  for (const f of targets) {
    const body = fs.readFileSync(f, 'utf8')
    for (const m of body.matchAll(EMAIL)) if (!SAFE_DOMAINS.test(m[1])) hits.push(`${path.relative(ROOT, f)} has an email address`)
    for (const m of body.matchAll(PHONE)) hits.push(`${path.relative(ROOT, f)} has a telephone number`)
  }
  assert.deepEqual(hits, [])
})
