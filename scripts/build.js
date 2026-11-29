'use strict'
const fs = require('node:fs')
const path = require('node:path')
const crypto = require('node:crypto')
const esbuild = require('esbuild')

const root = path.join(__dirname, '..')
const outFile = path.join(root, 'dist', 'session-design-method.js')

function metaLiteral() {
  const text = fs.readFileSync(path.join(root, 'src', 'meta.ts'), 'utf8')
  const start = text.indexOf('export const meta =')
  if (start < 0) throw new Error('src/meta.ts has no export const meta')
  return text.slice(start).trimEnd()
}

function bundle(entry, format, globalName) {
  const result = esbuild.buildSync({
    entryPoints: [path.join(root, entry)],
    bundle: true,
    write: false,
    format,
    globalName,
    target: 'es2022',
    platform: 'neutral',
    legalComments: 'none',
    charset: 'utf8',
    minify: false,
    logLevel: 'error',
  })
  return result.outputFiles[0].text
}

function build() {
  const body = bundle('src/adapters/workflow-tool.ts', 'iife', '__sdm')
  const script = `${metaLiteral()}\n\n${body}\nreturn await __sdm.main()\n`
  fs.mkdirSync(path.dirname(outFile), { recursive: true })
  fs.writeFileSync(outFile, script)
  const sha = crypto.createHash('sha256').update(script).digest('hex')
  fs.writeFileSync(path.join(root, 'dist', 'session-design-method.js.sha256'), `${sha}  session-design-method.js\n`)
  fs.writeFileSync(path.join(root, 'dist', 'lib.cjs'), bundle('src/index.ts', 'cjs'))
  return sha
}

if (require.main === module) process.stdout.write(`${build()}\n`)
module.exports = { build, bundle, metaLiteral }
