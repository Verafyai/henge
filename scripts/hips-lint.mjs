#!/usr/bin/env node
// HIP lint (HIP-0001 section 6). Runs in CI: `pnpm hips:lint`.
// Checks every hips/hip-NNNN-*.md for front matter, status, sections, code paths and the index.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const dir = join(root, 'hips');
const STATUSES = ['Draft', 'Review', 'Last Call', 'Final', 'Living', 'Withdrawn'];
const TYPES = ['Process', 'Standards', 'Informational'];
const IMPL = ['real', 'partial', 'mock', 'spec-only', 'none', 'n/a'];
const SECTIONS = ['## Summary', '## Motivation', '## Specification', '## Implementation status', '## Open questions'];
const errors = [];
const err = (f, m) => errors.push(`${f}: ${m}`);

export function parseFrontMatter(text) {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(text);
  if (!m) return null;
  const out = {};
  for (const line of m[1].split('\n')) {
    const kv = /^([a-z_]+):\s*(.*)$/.exec(line);
    if (!kv) continue;
    let v = kv[2].trim();
    if (v.startsWith('[') && v.endsWith(']')) v = v.slice(1, -1).split(',').map((s) => s.trim().replace(/^"(.*)"$/, '$1')).filter(Boolean);
    out[kv[1]] = v;
  }
  return out;
}

const files = readdirSync(dir).filter((f) => /^hip-\d{4}-[a-z0-9-]+\.md$/.test(f)).sort();
if (!files.length) err('hips/', 'no HIP files');
const index = readFileSync(join(dir, 'README.md'), 'utf8');
const seen = new Set();
for (const f of files) {
  const text = readFileSync(join(dir, f), 'utf8');
  const fm = parseFrontMatter(text);
  if (!fm) {
    err(f, 'missing front matter');
    continue;
  }
  for (const k of ['hip', 'title', 'status', 'type', 'created', 'authors', 'implementation']) if (!fm[k]) err(f, `missing ${k}`);
  const num = Number(fm.hip);
  if (f.slice(4, 8) !== String(num).padStart(4, '0')) err(f, `file number does not match hip: ${fm.hip}`);
  if (seen.has(num)) err(f, `duplicate HIP number ${num}`);
  seen.add(num);
  if (!STATUSES.includes(fm.status)) err(f, `status "${fm.status}" not one of ${STATUSES.join(', ')}`);
  if (!TYPES.includes(fm.type)) err(f, `type "${fm.type}" not one of ${TYPES.join(', ')}`);
  if (!IMPL.includes(fm.implementation)) err(f, `implementation "${fm.implementation}" not one of ${IMPL.join(', ')}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fm.created)) err(f, 'created must be YYYY-MM-DD');
  if (fm.status === 'Living' && num !== 0) err(f, 'Living is only for HIP-00');
  if (fm.status === 'Final' && fm.type === 'Standards' && fm.implementation !== 'real' && fm.implementation !== 'n/a') err(f, 'a Final Standards HIP needs a real implementation');
  for (const s of SECTIONS) if (!text.includes(`\n${s}`)) err(f, `missing section "${s}"`);
  if (text.includes('\u2014')) err(f, 'contains an em dash');
  for (const p of [].concat(fm.code ?? [])) if (!existsSync(join(root, p))) err(f, `code path does not exist: ${p}`);
  for (const r of [].concat(fm.requires ?? [])) if (!files.some((x) => x.startsWith(`hip-${String(r).padStart(4, '0')}`))) err(f, `requires unknown HIP ${r}`);
  const row = index.split('\n').find((l) => l.startsWith('|') && l.includes(`](${f})`));
  if (!row) err('hips/README.md', `no index row for ${f}`);
  else if (!row.includes(`| ${fm.status} |`)) err('hips/README.md', `index status for ${f} does not say ${fm.status}`);
}
if (index.includes('\u2014')) err('hips/README.md', 'contains an em dash');

if (errors.length) {
  console.error(`HIP lint: ${errors.length} problem(s)\n${errors.map((e) => `  ${e}`).join('\n')}`);
  process.exit(1);
}
console.log(`HIP lint: ${files.length} HIPs OK`);
