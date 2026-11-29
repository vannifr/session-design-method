'use strict';
const fs = require('node:fs');
const path = require('node:path');

const root = process.env.ARCH_ROOT ? path.resolve(process.env.ARCH_ROOT) : path.resolve(__dirname, '..');
const requireTests = process.argv.includes('--require-tests');
const headings = ['## Context', '## Decision', '## Alternatives considered', '## Consequences'];

function main() {
  const registryPath = path.join(root, 'scripts', 'arch-patterns.json');
  if (!fs.existsSync(registryPath)) {
    console.error('arch-check: registry missing: scripts/arch-patterns.json');
    return 1;
  }
  const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
  const problems = [];
  for (const entry of registry) {
    const adr = path.join(root, entry.adr);
    if (!fs.existsSync(adr)) {
      problems.push(`${entry.pattern}: ADR missing (${entry.adr})`);
    } else {
      const text = fs.readFileSync(adr, 'utf8');
      for (const h of headings) {
        if (!text.includes(h)) problems.push(`${entry.pattern}: ${entry.adr} lacks "${h}"`);
      }
    }
    if (requireTests && entry.test && !fs.existsSync(path.join(root, entry.test))) {
      problems.push(`${entry.pattern}: test missing (${entry.test})`);
    }
  }
  const registered = new Set(registry.map((e) => path.basename(e.adr)));
  const dir = path.join(root, 'docs', 'adr');
  if (fs.existsSync(dir)) {
    for (const f of fs.readdirSync(dir)) {
      if (/^\d{4}-.*\.md$/.test(f) && !registered.has(f)) problems.push(`unregistered ADR: docs/adr/${f}`);
    }
  }
  for (const p of problems) console.error(`arch-check: ${p}`);
  if (problems.length) return 1;
  console.log(`arch-check: ${registry.length} patterns covered`);
  return 0;
}

process.exit(main());
