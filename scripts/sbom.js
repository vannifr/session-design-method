'use strict'

const fs = require('node:fs')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const ROOT = path.join(__dirname, '..')

function generate(extraArgs) {
  const r = spawnSync('npm', ['sbom', '--sbom-format', 'cyclonedx', '--sbom-type', 'application', ...extraArgs], { cwd: ROOT, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) throw new Error(`npm sbom failed: ${r.stderr.trim()}`)
  return JSON.parse(r.stdout)
}

function validate(bom) {
  const problems = []
  if (bom.bomFormat !== 'CycloneDX') problems.push('bomFormat is not CycloneDX')
  if (typeof bom.specVersion !== 'string') problems.push('specVersion missing')
  if (!bom.metadata || !bom.metadata.component) problems.push('metadata.component missing')
  if (!Array.isArray(bom.components) || bom.components.length === 0) problems.push('no components')
  return problems
}

function main(argv) {
  const out = argv.find((a) => !a.startsWith('--')) || path.join(ROOT, 'reports', 'sbom.cdx.json')
  const bom = generate(argv.includes('--omit-dev') ? ['--omit', 'dev'] : [])
  const problems = validate(bom)
  if (problems.length > 0) {
    for (const p of problems) console.error(`sbom: ${p}`)
    return 1
  }
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, `${JSON.stringify(bom, null, 2)}\n`)
  console.log(`sbom: ${bom.components.length} components, CycloneDX ${bom.specVersion}, written to ${path.relative(ROOT, out)}`)
  return 0
}

if (require.main === module) process.exit(main(process.argv.slice(2)))

module.exports = { validate }
