'use strict'

const SUPPORTED = new Set([
  '$schema', '$id', '$defs', '$ref', 'title', 'description', 'type', 'properties', 'required',
  'additionalProperties', 'items', 'enum', 'const', 'minItems', 'maxItems', 'minLength',
  'minimum', 'maximum', 'pattern', 'oneOf', 'anyOf', 'uniqueItems', 'default', 'examples',
])

function typeOf(v) {
  if (v === null) return 'null'
  if (Array.isArray(v)) return 'array'
  if (Number.isInteger(v)) return 'integer'
  return typeof v
}

function typeMatches(want, v) {
  const got = typeOf(v)
  if (want === 'number') return got === 'number' || got === 'integer'
  return want === got
}

let registry = {}

function resolve(root, ref) {
  if (registry[ref]) return registry[ref]
  if (!ref.startsWith('#/')) throw new Error(`unresolvable $ref ${ref}: register the schema first`)
  return ref.slice(2).split('/').reduce((n, k) => {
    if (n === undefined) throw new Error(`unresolvable $ref ${ref}`)
    return n[k]
  }, root)
}

function check(root, schema, value, path, errors) {
  for (const k of Object.keys(schema)) {
    if (!SUPPORTED.has(k)) throw new Error(`schema-lite: unsupported keyword '${k}' at ${path || '/'}`)
  }
  if (schema.$ref) {
    const target = resolve(root, schema.$ref)
    return check(registry[schema.$ref] ? target : root, target, value, path, errors)
  }
  if (schema.type !== undefined) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type]
    if (!types.some((t) => typeMatches(t, value))) {
      errors.push(`${path || '/'}: expected ${types.join('|')}, got ${typeOf(value)}`)
      return
    }
  }
  if (schema.const !== undefined && JSON.stringify(schema.const) !== JSON.stringify(value)) errors.push(`${path || '/'}: must equal ${JSON.stringify(schema.const)}`)
  if (schema.enum && !schema.enum.some((e) => JSON.stringify(e) === JSON.stringify(value))) errors.push(`${path || '/'}: must be one of ${JSON.stringify(schema.enum)}`)
  if (typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${path || '/'}: shorter than ${schema.minLength}`)
    if (schema.pattern && !new RegExp(schema.pattern).test(value)) errors.push(`${path || '/'}: does not match ${schema.pattern}`)
  }
  if (typeof value === 'number') {
    if (schema.minimum !== undefined && value < schema.minimum) errors.push(`${path || '/'}: below ${schema.minimum}`)
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${path || '/'}: above ${schema.maximum}`)
  }
  if (Array.isArray(value)) {
    if (schema.minItems !== undefined && value.length < schema.minItems) errors.push(`${path || '/'}: fewer than ${schema.minItems} items`)
    if (schema.maxItems !== undefined && value.length > schema.maxItems) errors.push(`${path || '/'}: more than ${schema.maxItems} items`)
    if (schema.uniqueItems && new Set(value.map((v) => JSON.stringify(v))).size !== value.length) errors.push(`${path || '/'}: items not unique`)
    if (schema.items) value.forEach((v, i) => check(root, schema.items, v, `${path}/${i}`, errors))
  }
  if (typeOf(value) === 'object') {
    for (const r of schema.required || []) if (!(r in value)) errors.push(`${path || '/'}: missing required '${r}'`)
    const props = schema.properties || {}
    for (const [k, v] of Object.entries(value)) {
      if (props[k]) check(root, props[k], v, `${path}/${k}`, errors)
      else if (schema.additionalProperties === false) errors.push(`${path}/${k}: unexpected property`)
      else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') check(root, schema.additionalProperties, v, `${path}/${k}`, errors)
    }
  }
  if (schema.oneOf) {
    const ok = schema.oneOf.filter((s) => { const e = []; check(root, s, value, path, e); return e.length === 0 })
    if (ok.length !== 1) errors.push(`${path || '/'}: must match exactly one alternative, matched ${ok.length}`)
  }
  if (schema.anyOf) {
    const ok = schema.anyOf.some((s) => { const e = []; check(root, s, value, path, e); return e.length === 0 })
    if (!ok) errors.push(`${path || '/'}: must match at least one alternative`)
  }
}

function validate(schema, value, schemas = {}) {
  registry = schemas
  const errors = []
  check(schema, schema, value, '', errors)
  return { valid: errors.length === 0, errors }
}

function loadSchemas(dir) {
  const fs = require('node:fs')
  const path = require('node:path')
  const out = {}
  for (const f of fs.readdirSync(dir).filter((n) => n.endsWith('.schema.json'))) out[f] = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))
  return out
}

module.exports = { validate, loadSchemas, SUPPORTED }
