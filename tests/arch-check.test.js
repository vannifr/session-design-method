'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const repo = path.resolve(__dirname, '..');
const script = path.join(repo, 'scripts', 'arch-check.js');

function run(root, extra = []) {
  return spawnSync(process.execPath, [script, ...extra], { env: { ...process.env, ARCH_ROOT: root }, encoding: 'utf8' });
}

function copyRepoSubset() {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'arch-'));
  fs.mkdirSync(path.join(tmp, 'scripts'));
  fs.copyFileSync(path.join(repo, 'scripts', 'arch-patterns.json'), path.join(tmp, 'scripts', 'arch-patterns.json'));
  fs.cpSync(path.join(repo, 'docs', 'adr'), path.join(tmp, 'docs', 'adr'), { recursive: true });
  return tmp;
}

test('arch-check passes on the repository', () => {
  assert.strictEqual(run(repo).status, 0);
});

test('arch-check fails when an ADR is missing', () => {
  const tmp = copyRepoSubset();
  fs.unlinkSync(path.join(tmp, 'docs', 'adr', '0005-mutation-testing.md'));
  const r = run(tmp);
  assert.strictEqual(r.status, 1);
  assert.match(r.stderr, /mutation-testing: ADR missing/);
  fs.rmSync(tmp, { recursive: true });
});

test('arch-check fails when an ADR lacks a required heading', () => {
  const tmp = copyRepoSubset();
  const f = path.join(tmp, 'docs', 'adr', '0001-hexagonal-ports-and-adapters.md');
  fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replace('## Consequences', '## Other'));
  assert.strictEqual(run(tmp).status, 1);
  fs.rmSync(tmp, { recursive: true });
});

test('arch-check fails on an unregistered ADR', () => {
  const tmp = copyRepoSubset();
  fs.writeFileSync(path.join(tmp, 'docs', 'adr', '0099-extra.md'), '# x\n');
  assert.strictEqual(run(tmp).status, 1);
  fs.rmSync(tmp, { recursive: true });
});

test('arch-check --require-tests fails while pattern tests are missing', () => {
  const tmp = copyRepoSubset();
  assert.strictEqual(run(tmp, ['--require-tests']).status, 1);
  fs.rmSync(tmp, { recursive: true });
});
