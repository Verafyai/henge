import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSpec } from './spec-build.mjs';

test('SPEC.md matches the HIPs and keeps the mockup links', () => {
  const built = buildSpec();
  const onDisk = readFileSync(new URL('../SPEC.md', import.meta.url), 'utf8');
  assert.equal(onDisk, built);
  assert.match(built, /docs\/mockups\/henge-v2\/05-add-a-glyph\.png/);
  assert.match(built, /HIP-00/);
  assert.match(built, /verafy\/assets/);
  assert.match(built, /verafy\/decentralized-vcs/);
  assert.match(built, /verafy\/swarm-chain/);
  assert.match(built, /## 29\. Henge Box/);
  assert.doesNotMatch(built, /\u2014/);
});
