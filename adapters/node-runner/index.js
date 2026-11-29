'use strict'

const path = require('node:path')
const { createAdapter, loadLib } = require('../common/bridge.js')
const { parallel } = require('../common/host.js')

function build(overrides) {
  const lib = loadLib()
  const execute = (globals) => lib.run({
    config: { args: globals.args },
    agent: globals.agent,
    evidence: { text: () => (globals.args && globals.args.evidenceText) || null },
    parallel,
    log: globals.log,
    phase: globals.phase,
    budget: globals.budget,
  })
  return createAdapter({
    name: 'node-runner',
    level: 'Full',
    implementationVersion: 'node-runner-0.1.0',
    core: { ...lib, execute, ...(overrides || {}) },
    toolsFile: path.join(__dirname, 'agent', 'read-only-agent.md'),
  })
}

const adapter = build()

function createNodeRunner(agentRunner, options) {
  if (typeof agentRunner !== 'function') throw new TypeError('createNodeRunner needs an AgentRunner: async ({ phase, kind, label, prompt, language, readOnly, rules }) => answer or null')
  const base = options || {}
  return {
    run: (args, extra) => adapter.run(args, { ...base, ...(extra || {}), agent: agentRunner }),
  }
}

module.exports = { ...adapter, build, createNodeRunner }
