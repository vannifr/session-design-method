'use strict'

const test = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const fc = require('fast-check')
const { runWorkflowScript } = require('workflow-script-harness')
const { scenarios } = require('../../scripts/golden-scenarios')

const bundle = fs.readFileSync(path.join(__dirname, '..', '..', 'dist', 'session-design-method.js'), 'utf8')
const AGENT_CALL_CAP = 60
const MAX_REVISION_ROUNDS = 1

const finding = fc.record({
  rung: fc.integer({ min: 1, max: 5 }),
  category: fc.constantFrom('difficulty-miscalibrated', 'discovery-doesnt-fire', 'timing-overrun', 'cut', 'other'),
  note: fc.constant('note'),
  severity: fc.constantFrom('low', 'medium', 'high'),
})

const agentCalls = (result, label) => result.trace.entries.filter((e) => e.type === 'agent' && (!label || e.label.startsWith(label))).length

test('the revision loop ends within the agent-call cap for any dry-run findings', async () => {
  const base = scenarios()['route-p7']
  await fc.assert(
    fc.asyncProperty(fc.array(finding, { minLength: 1, maxLength: 6 }), async (findings) => {
      const args = { ...base.args, dryRunFindings: findings }
      const result = await runWorkflowScript(bundle, { args, agentResponses: base.agentResponses })
      assert.ok(['success', 'error'].includes(result.status), `status ${result.status}`)
      assert.ok(agentCalls(result) <= AGENT_CALL_CAP, `${agentCalls(result)} agent calls`)
      assert.ok(agentCalls(result, 'P7 load-bearing') <= 1 + MAX_REVISION_ROUNDS)
      assert.ok(agentCalls(result, 'P8 minute plan generation') <= 1 + MAX_REVISION_ROUNDS)
    }),
    { numRuns: 25 },
  )
})

test('findings that route nowhere trigger no revision round', async () => {
  const base = scenarios()['route-other']
  const result = await runWorkflowScript(bundle, { args: base.args, agentResponses: base.agentResponses })
  assert.strictEqual(result.status, 'success')
  assert.strictEqual(agentCalls(result, 'P7 load-bearing'), 1)
})
