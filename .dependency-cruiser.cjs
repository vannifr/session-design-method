module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'core-never-imports-adapters',
      severity: 'error',
      from: { path: '^src/(core|gates|routing|schemas|ports|phases|modes|flow)/' },
      to: { path: '^src/(adapters/|orchestrator\\.ts$)' },
    },
    {
      name: 'lower-layers-never-import-upper-layers',
      severity: 'error',
      from: { path: '^src/(core|gates|routing|schemas|ports)/' },
      to: { path: '^src/(phases|modes|flow)/' },
    },
    {
      name: 'phases-do-not-import-each-other',
      severity: 'error',
      from: { path: '^src/phases/([^/.]+)\\.ts$' },
      to: { path: '^src/phases/', pathNot: '^src/phases/$1\\.ts$' },
    },
    {
      name: 'phases-only-use-schemas-gates-routing-core-ports',
      severity: 'error',
      from: { path: '^src/phases/' },
      to: { path: '^src/', pathNot: '^src/(phases|schemas|gates|routing|core|ports)/' },
    },
    {
      name: 'modes-do-not-import-each-other',
      severity: 'error',
      from: { path: '^src/modes/([^/.]+)\\.ts$' },
      to: { path: '^src/modes/', pathNot: ['^src/modes/$1\\.ts$', '^src/modes/shared/'] },
    },
    {
      name: 'modes-never-import-flow',
      severity: 'error',
      from: { path: '^src/modes/' },
      to: { path: '^src/(flow/|orchestrator\\.ts$)' },
    },
    {
      name: 'flow-never-imports-orchestrator',
      severity: 'error',
      from: { path: '^src/flow/' },
      to: { path: '^src/orchestrator\\.ts$' },
    },
    {
      name: 'pure-modules-use-no-node-builtins',
      severity: 'error',
      from: { path: '^src/(core|gates|routing|schemas|phases|modes|flow)/' },
      to: { dependencyTypes: ['core'] },
    },
    {
      name: 'no-npm-runtime-dependencies',
      severity: 'error',
      from: { path: '^src/' },
      to: { dependencyTypes: ['npm', 'npm-dev', 'npm-optional', 'npm-peer', 'npm-bundled', 'npm-no-pkg', 'npm-unknown'] },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsConfig: { fileName: 'tsconfig.json' },
    tsPreCompilationDeps: true,
  },
}
