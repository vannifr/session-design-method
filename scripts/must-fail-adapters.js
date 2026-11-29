'use strict'

const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')
const expectations = JSON.parse(fs.readFileSync(path.join(__dirname, 'noop-core-expect.json'), 'utf8'))
const mustIds = new Set()
for (const m of fs.readFileSync(path.join(ROOT, 'spec', 'SPEC.md'), 'utf8').matchAll(/^- \*\*(SDM-\d{3})\*\* \[(?:Core|Gates|Full)\]/gm)) mustIds.add(m[1])

const noopCore = path.join(__dirname, 'noop-core.js')
const variants = [
  ['a no-op core', expectations.noopCore.mustFail, [], () => `a.build(require(${JSON.stringify(noopCore)}))`],
  ['a no-op execute step', expectations.noopExecute.mustFail, Object.keys(expectations.noopExecute.specLibOnly), () => 'a.build({ execute: async () => ({}) })'],
]
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-noop-'))
let bad = 0
try {
  const listed = [...expectations.noopExecute.mustFail, ...Object.keys(expectations.noopExecute.specLibOnly)]
  const missing = [...mustIds].filter((id) => !listed.includes(id))
  const dup = listed.filter((id, i) => listed.indexOf(id) !== i)
  const unknown = [...listed, ...expectations.noopCore.mustFail].filter((id) => !mustIds.has(id))
  const coreMissing = [...mustIds].filter((id) => !expectations.noopCore.mustFail.includes(id))
  for (const [label, list] of [['not classified', missing], ['classified twice', dup], ['unknown id', unknown], ['absent from the no-op core list', coreMissing]]) {
    if (list.length) {
      bad++
      console.log(`must-fail-adapters: ${label}: ${list.join(', ')}`)
    }
  }
  for (const dir of ['workflow-tool', 'node-runner']) {
    for (const [vname, expectFail, expectPass, body] of variants) {
      const file = path.join(tmp, `${dir}-${vname.replace(/ /g, '-')}.js`)
      fs.writeFileSync(file, `const a = require(${JSON.stringify(path.join(ROOT, 'adapters', dir))})\nmodule.exports = ${body()}\n`)
      const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', path.join(ROOT, 'conformance') + path.sep], { encoding: 'utf8', env: { ...process.env, SDM_ADAPTER: file }, maxBuffer: 64 * 1024 * 1024 })
      const failed = new Set()
      const seen = new Set()
      for (const line of r.stdout.split('\n')) {
        const m = line.match(/^(not ok|ok) \d+ - \[(SDM-\d{3})\]/)
        if (m) {
          seen.add(m[2])
          if (m[1] === 'not ok') failed.add(m[2])
        }
      }
      const stillPass = expectFail.filter((id) => !failed.has(id))
      const nowFail = expectPass.filter((id) => failed.has(id))
      console.log(`must-fail-adapters: ${dir} with ${vname}: ${failed.size} of ${seen.size} MUSTs fail`)
      if (stillPass.length) {
        bad++
        console.log(`must-fail-adapters: ${dir} with ${vname}: MUSTs that need that behaviour but still pass: ${stillPass.join(', ')}`)
      }
      if (nowFail.length) bad++
      if (nowFail.length) console.log(`must-fail-adapters: ${dir} with ${vname}: listed as passing but fail (list is stale): ${nowFail.join(', ')}`)
    }
  }
} finally {
  fs.rmSync(tmp, { recursive: true, force: true })
}
console.log(bad ? 'must-fail-adapters: NOT proven' : 'must-fail-adapters: proven')
process.exit(bad ? 1 : 0)
