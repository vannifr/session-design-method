'use strict'

const vm = require('node:vm')
const { parallel, pipeline, stripMeta } = require('../common/host.js')

function prepare(scriptText) {
  return `(async () => { ${stripMeta(scriptText)}\n })()`
}

async function runScript(scriptText, globals) {
  const ctx = vm.createContext({ ...globals, parallel, pipeline })
  return vm.runInContext(prepare(scriptText), ctx, { filename: 'session-design-method.js' })
}

module.exports = { runScript, prepare }
