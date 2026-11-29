'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { createAdapter, loadLib } = require('../common/bridge.js')
const { runScript } = require('./sandbox.js')

const BUNDLE = path.join(__dirname, '..', '..', 'dist', 'session-design-method.js')

function build(overrides) {
  const lib = loadLib()
  const core = { ...lib, execute: (globals) => runScript(fs.readFileSync(BUNDLE, 'utf8'), globals), ...(overrides || {}) }
  return createAdapter({
    name: 'workflow-tool',
    level: 'Full',
    implementationVersion: 'workflow-tool-0.1.0',
    core,
    toolsFile: path.join(__dirname, 'agent', 'session-designer-readonly.md'),
  })
}

module.exports = { ...build(), build }
