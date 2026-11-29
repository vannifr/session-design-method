'use strict'
const fs = require('node:fs')
const path = require('node:path')
const { runWorkflowScript } = require('workflow-script-harness')
const { scenarios } = require('./golden-scenarios')

async function capture(scriptPath) {
  const text = fs.readFileSync(scriptPath, 'utf8')
  const out = {}
  for (const [name, sc] of Object.entries(scenarios())) {
    const r = await runWorkflowScript(text, { args: sc.args, agentResponses: sc.agentResponses })
    out[name] = { status: r.status, value: r.value, error: r.error === undefined ? null : r.error, logs: r.logs === undefined ? null : r.logs }
  }
  return out
}

async function main() {
  const [scriptPath, outDir] = process.argv.slice(2)
  const result = await capture(scriptPath)
  fs.mkdirSync(outDir, { recursive: true })
  for (const [name, v] of Object.entries(result)) fs.writeFileSync(path.join(outDir, `${name}.json`), `${JSON.stringify(v, null, 2)}\n`)
  console.log(`golden-capture: ${Object.keys(result).length} scenarios`)
}

if (require.main === module) main()
module.exports = { capture }
