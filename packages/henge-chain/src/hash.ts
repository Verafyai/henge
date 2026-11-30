/**
 * SHA-256 (audited @noble/hashes) and canonical JSON. Pure JS, so the same code runs in Node, the
 * Electron renderer and the browser. Canonical form: keys sorted, no whitespace (close to RFC 8785 for the
 * value types this package uses: strings, safe integers, booleans, null, arrays, objects).
 */

import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes } from '@noble/hashes/utils.js';

export { bytesToHex, hexToBytes };

export function utf8(s: string): Uint8Array {
  return new TextEncoder().encode(s);
}

/** SHA-256 of a string (UTF-8) or bytes, as lowercase hex. */
export function sha256Hex(input: string | Uint8Array): string {
  return bytesToHex(sha256(typeof input === 'string' ? utf8(input) : input));
}

/** SHA-256 as bytes. */
export function sha256Bytes(input: string | Uint8Array): Uint8Array {
  return sha256(typeof input === 'string' ? utf8(input) : input);
}

/** Canonical JSON: sorted keys, no whitespace, `undefined` fields dropped. */
export function canonicalJson(v: unknown): string {
  if (v === null || typeof v !== 'object') {
    if (typeof v === 'number' && !Number.isSafeInteger(v)) throw new Error(`canonicalJson: only safe integers allowed, got ${v}`);
    return JSON.stringify(v);
  }
  if (Array.isArray(v)) return `[${v.map(canonicalJson).join(',')}]`;
  const o = v as Record<string, unknown>;
  const keys = Object.keys(o).filter((k) => o[k] !== undefined).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJson(o[k])}`).join(',')}}`;
}

/** `sha256-<hex>` of the canonical JSON of a value. */
export function digest(v: unknown): string {
  return `sha256-${sha256Hex(canonicalJson(v))}`;
}

function pair(a: string, b: string): string {
  return `sha256-${sha256Hex(`${a}|${b}`)}`;
}

/** Merkle root over leaf digests (pairwise sha256, odd leaf carried up). Empty list hashes to the digest of `[]`. */
export function merkleRoot(leaves: string[]): string {
  if (leaves.length === 0) return digest([]);
  let level = leaves;
  while (level.length > 1) {
    const next: string[] = [];
    for (let i = 0; i < level.length; i += 2) next.push(i + 1 < level.length ? pair(level[i]!, level[i + 1]!) : level[i]!);
    level = next;
  }
  return level[0]!;
}

export type MerkleStep = { side: 'L' | 'R'; hash: string };

/** Inclusion proof for `leaves[index]`. */
export function merkleProof(leaves: string[], index: number): MerkleStep[] {
  if (index < 0 || index >= leaves.length) throw new Error('merkleProof: index out of range');
  const steps: MerkleStep[] = [];
  let level = leaves;
  let i = index;
  while (level.length > 1) {
    const sib = i % 2 === 0 ? i + 1 : i - 1;
    if (sib < level.length) steps.push({ side: i % 2 === 0 ? 'R' : 'L', hash: level[sib]! });
    const next: string[] = [];
    for (let j = 0; j < level.length; j += 2) next.push(j + 1 < level.length ? pair(level[j]!, level[j + 1]!) : level[j]!);
    level = next;
    i = Math.floor(i / 2);
  }
  return steps;
}

export function verifyMerkleProof(leaf: string, proof: MerkleStep[], root: string): boolean {
  let h = leaf;
  for (const s of proof) h = s.side === 'R' ? pair(h, s.hash) : pair(s.hash, h);
  return h === root;
}
