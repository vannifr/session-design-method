'use strict'

const path = require('node:path')

const REQUIRED = ['name', 'level', 'implementationVersion', 'limits', 'supports', 'run']
const LEVELS = ['Core', 'Gates', 'Full']

function assertAdapter(a) {
  for (const k of REQUIRED) if (a[k] === undefined) throw new Error(`adapter.${k} is missing; export it as described in spec section 4`)
  if (!LEVELS.includes(a.level)) throw new Error(`adapter.level is '${a.level}'; use one of ${LEVELS.join(', ')}`)
  if (typeof a.run !== 'function') throw new Error('adapter.run must be a function (args, env) => Promise<result>')
  if (typeof a.supports !== 'function') throw new Error('adapter.supports must be a function (mustId) => boolean')
  return a
}

function load() {
  const spec = process.env.SDM_ADAPTER
  const file = spec ? path.resolve(spec) : path.join(__dirname, 'stub-adapter.js')
  return assertAdapter(require(file))
}

module.exports = { load, assertAdapter, LEVELS }
