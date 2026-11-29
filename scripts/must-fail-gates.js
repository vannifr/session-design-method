'use strict'
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const { spawnSync } = require('node:child_process')

const root = path.join(__dirname, '..')
const sh = (cmd, args, env) => spawnSync(cmd, args, { cwd: root, encoding: 'utf8', env: { ...process.env, ...env } })
const write = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true })
  fs.writeFileSync(path.join(root, rel), text)
}
const remove = (rel) => fs.rmSync(path.join(root, rel), { force: true })

function edit(rel, from, to) {
  const file = path.join(root, rel)
  const original = fs.readFileSync(file, 'utf8')
  const at = original.lastIndexOf(from)
  if (at < 0) throw new Error(`plant anchor missing in ${rel}`)
  fs.writeFileSync(file, original.slice(0, at) + to + original.slice(at + from.length))
  return () => fs.writeFileSync(file, original)
}

const gates = [
  {
    name: 'depcruise-phase-imports-phase',
    clean: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    plant: () => {
      const files = [
        ['src/phases/zz1.ts', "import { x } from './zz10'\nexport const y = x\n"],
        ['src/phases/zz10.ts', "export const x = 1\n"],
      ]
      for (const [rel, text] of files) write(rel, text)
      return () => { for (const [rel] of files) remove(rel) }
    },
    run: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    expect: /phases-do-not-import-each-other/,
  },
  {
    name: 'depcruise-phase-imports-mode',
    clean: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    plant: () => {
      const files = [
        ['src/phases/zz1.ts', "import { runRetro } from '../modes/retro'\nexport const y = runRetro\n"],
      ]
      for (const [rel, text] of files) write(rel, text)
      return () => { for (const [rel] of files) remove(rel) }
    },
    run: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    expect: /phases-only-use-schemas-gates-routing-core-ports/,
  },
  {
    name: 'depcruise-core-imports-flow',
    clean: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    plant: () => {
      const files = [
        ['src/core/zz1.ts', "import { runPipeline } from '../flow/pipeline'\nexport const y = runPipeline\n"],
      ]
      for (const [rel, text] of files) write(rel, text)
      return () => { for (const [rel] of files) remove(rel) }
    },
    run: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    expect: /lower-layers-never-import-upper-layers/,
  },
  {
    name: 'depcruise-flow-imports-orchestrator',
    clean: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    plant: () => {
      const files = [
        ['src/flow/zz1.ts', "import { run } from '../orchestrator'\nexport const y = run\n"],
      ]
      for (const [rel, text] of files) write(rel, text)
      return () => { for (const [rel] of files) remove(rel) }
    },
    run: () => sh('npx', ['depcruise', 'src', '--config', '.dependency-cruiser.cjs']),
    expect: /flow-never-imports-orchestrator/,
  },
  {
    name: 'tsc',
    clean: () => sh('npx', ['tsc', '-p', '.']),
    plant: () => { write('src/core/mustfail.ts', "export const n: number = 'text'\n"); return () => remove('src/core/mustfail.ts') },
    run: () => sh('npx', ['tsc', '-p', '.']),
  },
  {
    name: 'eslint',
    clean: () => sh('npx', ['eslint', '.']),
    plant: () => { write('src/core/mustfail.ts', "export function f() {\n  try {\n    JSON.parse('')\n  } catch {}\n}\n"); return () => remove('src/core/mustfail.ts') },
    run: () => sh('npx', ['eslint', '.']),
  },
  {
    name: 'knip',
    clean: () => sh('npx', ['knip']),
    plant: () => { write('src/core/mustfail.ts', 'export const unusedForever = 1\n'); return () => remove('src/core/mustfail.ts') },
    run: () => sh('npx', ['knip']),
  },
  {
    name: 'mutation-score',
    clean: () => sh('node', ['scripts/mutation-gate.js']),
    plant: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-mutation-'))
      const report = path.join(dir, 'mutation.json')
      const mutants = Array.from({ length: 10 }, (_, i) => ({ status: i < 2 ? 'Killed' : 'Survived' }))
      fs.writeFileSync(report, JSON.stringify({ files: { 'src/gates/x.ts': { mutants } } }))
      process.env.MUTATION_REPORT = report
      return () => { delete process.env.MUTATION_REPORT; fs.rmSync(dir, { recursive: true, force: true }) }
    },
    run: () => sh('node', ['scripts/mutation-gate.js']),
    cleanEnvOnly: true,
  },
  {
    name: 'property-tests',
    clean: () => sh('node', ['--test', 'tests/unit/properties.test.js']),
    plant: () => {
      const undo = edit('src/routing/routing.ts', "return 'none';", "return 'P99';")
      sh('node', ['scripts/build.js'])
      return () => { undo(); sh('node', ['scripts/build.js']) }
    },
    run: () => sh('node', ['--test', 'tests/unit/properties.test.js']),
  },
  {
    name: 'loop-terminates-property',
    clean: () => sh('node', ['--test', 'conformance/properties/loop-terminates.test.js']),
    plant: () => {
      const undo = edit('src/flow/revision.ts', 'revisionRound < MAX_REVISION_ROUNDS', 'revisionRound < MAX_REVISION_ROUNDS + 3')
      sh('node', ['scripts/build.js'])
      return () => { undo(); sh('node', ['scripts/build.js']) }
    },
    run: () => sh('node', ['--test', 'conformance/properties/loop-terminates.test.js']),
  },
  {
    name: 'arch-check',
    clean: () => sh('node', ['scripts/arch-check.js', '--require-tests']),
    plant: () => {
      const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sdm-arch-'))
      fs.mkdirSync(path.join(dir, 'scripts'))
      fs.copyFileSync(path.join(root, 'scripts', 'arch-patterns.json'), path.join(dir, 'scripts', 'arch-patterns.json'))
      process.env.ARCH_ROOT = dir
      return () => { delete process.env.ARCH_ROOT; fs.rmSync(dir, { recursive: true, force: true }) }
    },
    run: () => sh('node', ['scripts/arch-check.js', '--require-tests']),
  },
]

let failed = 0
for (const g of gates) {
  const baseline = g.clean()
  if (baseline.status !== 0) {
    console.error(`must-fail-gates: ${g.name}: baseline is not green, cannot prove anything\n${baseline.stdout}${baseline.stderr}`.slice(0, 1500))
    failed += 1
    continue
  }
  const undo = g.plant()
  let result
  try {
    result = g.run()
  } finally {
    undo()
  }
  const after = g.clean()
  const matched = !g.expect || g.expect.test(result.stdout + result.stderr)
  const ok = result.status !== 0 && matched && after.status === 0
  console.log(`must-fail-gates: ${g.name}: planted violation exit ${result.status}, restored exit ${after.status} ${ok ? 'OK' : 'FAIL'}`)
  if (!ok) failed += 1
}
process.exit(failed ? 1 : 0)
