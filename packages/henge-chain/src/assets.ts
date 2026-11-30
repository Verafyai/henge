/**
 * Assets Glyph (SPEC section 10, HIP-0013). Test-mode store.
 *
 * REAL: content-defined chunks (BLAKE3), range reads, signed manifests, license and
 * provenance hashes, locks, review states, packs, takedown, git pointer files, pin by hash.
 * REAL: local S3-compatible seed (`S3Client` against `startLocalS3`, SigV4, no stored secrets).
 * MOCK: `MockS3Seed` for the in-browser preview. No socket.
 * REAL: license-graph derivation check on a fixed SPDX table. Full SPDX expressions are NOT DONE.
 * REAL: ecash payment for a pin when a Federation is passed in.
 * NOT DONE: libp2p bitswap, C2PA ingest.
 */
import { blake3 } from '@noble/hashes/blake3.js';
import { signBody, verifyBody } from './crypto';
import type { EcashWallet, Federation, Note } from './ecash';
import { bytesToHex, canonicalJson, hexToBytes, sha256Hex, utf8 } from './hash';
import { decryptAtRest, encryptAtRest } from './private';

export const ASSETS_GLYPH = 'verafy/assets';

/** Production window from the asset spec: 64 KiB to 4 MiB, 256 KiB average. */
export const CHUNK_PRODUCTION = { min: 64 * 1024, avg: 256 * 1024, max: 4 * 1024 * 1024 };
/** Small window so test fixtures actually split. Not the production default. */
export const CHUNK_TEST = { min: 16, avg: 64, max: 256 };

export interface ChunkWindow {
  min: number;
  avg: number;
  max: number;
}

export function blake3Hex(data: Uint8Array): string {
  return bytesToHex(blake3(data));
}

/** Content-defined cut. `avg` must be a power of two. */
export function contentDefinedChunks(data: Uint8Array, window: ChunkWindow = CHUNK_PRODUCTION): Uint8Array[] {
  if (data.length === 0) return [];
  if ((window.avg & (window.avg - 1)) !== 0) throw new Error('chunk average must be a power of two');
  const mask = window.avg - 1;
  const out: Uint8Array[] = [];
  let start = 0;
  let gear = 0;
  for (let i = 0; i < data.length; i++) {
    gear = Math.imul(gear, 0x01000193) ^ data[i]!;
    const len = i - start + 1;
    const atEnd = i === data.length - 1;
    const boundary = len >= window.max || (len >= window.min && (gear & mask) === 0);
    if (atEnd || boundary) {
      out.push(data.slice(start, i + 1));
      start = i + 1;
      gear = 0;
    }
  }
  return out;
}

export type ProvenanceKind = 'human' | 'generated' | 'mixed';
export type ReviewState = 'draft' | 'in_review' | 'approved' | 'rejected' | 'pulled';

export interface AssetProvenance {
  kind: ProvenanceKind;
  authors: string[];
  /** Hashes only. Never a raw prompt, seed or weight file. */
  modelIdHash: string | null;
  weightsHash: string | null;
  promptHash: string | null;
  seedHash: string | null;
}

export interface AssetManifest {
  schema: 'henge-asset-v1';
  asset: string;
  version: number;
  prev: string | null;
  mediaType: string;
  size: number;
  chunks: string[];
  root: string;
  license: { spdx: string; attribution: string };
  provenance: AssetProvenance;
  review: { state: ReviewState; by: string[]; reason?: string };
  sig?: string;
}

export interface AssetPointer {
  schema: 'henge-asset-pointer-v1';
  manifest: string;
  asset: string;
  bytes: number;
}

export interface AssetLock {
  holder: string;
  expiresAt: number;
  reason: string;
}

export interface SeedAdapter {
  readonly label: string;
  put(hash: string, bytes: Uint8Array): void;
  get(hash: string): Uint8Array | null;
}

/** In-memory stand-in for an S3-compatible bucket. No network. */
export class MockS3Seed implements SeedAdapter {
  readonly label = 'MOCK S3-compatible seed. Bytes stay in this process. No bucket is contacted.';
  private objects = new Map<string, Uint8Array>();
  put(hash: string, bytes: Uint8Array): void {
    this.objects.set(hash, bytes.slice());
  }
  get(hash: string): Uint8Array | null {
    const v = this.objects.get(hash);
    return v ? v.slice() : null;
  }
}

export interface PutOptions {
  /** When set, chunk bytes are encrypted at rest. The hash is still of the plaintext. */
  atRestKey?: Uint8Array;
  window?: ChunkWindow;
  license: { spdx: string; attribution: string };
  provenance: AssetProvenance;
  secretKey: Uint8Array;
  pubkey: string;
  now?: number;
}

function hashChunks(chunks: Uint8Array[]): string[] {
  return chunks.map((c) => `blake3-${blake3Hex(c)}`);
}

function rootOf(hashes: string[]): string {
  return `blake3-${blake3Hex(utf8(hashes.join('\n')))}`;
}

export class AssetNode {
  readonly id: string;
  private chunks = new Map<string, Uint8Array>();
  private encrypted = new Set<string>();
  private manifests = new Map<string, AssetManifest>();
  private byPath = new Map<string, string>();
  private locks = new Map<string, AssetLock>();
  private packs = new Map<string, string[]>();
  private pins = new Map<string, Set<string>>();
  private paidPins = new Set<string>();
  readonly pulled = new Set<string>();

  constructor(id: string) {
    this.id = id;
  }

  importFile(path: string, data: Uint8Array, opts: PutOptions): { manifest: AssetManifest; pointer: AssetPointer; manifestHash: string } {
    if ((opts.provenance.kind === 'generated' || opts.provenance.kind === 'mixed') && !opts.provenance.modelIdHash) {
      throw new Error('generated and mixed assets need a model id hash');
    }
    const parts = contentDefinedChunks(data, opts.window ?? CHUNK_TEST);
    const hashes = hashChunks(parts);
    for (let i = 0; i < parts.length; i++) {
      const hash = hashes[i]!;
      const body = parts[i]!;
      if (opts.atRestKey) {
        this.chunks.set(hash, utf8(encryptAtRest(opts.atRestKey, bytesToHex(body), `chunk|${hash}`)));
        this.encrypted.add(hash);
      } else {
        this.chunks.set(hash, body.slice());
        this.encrypted.delete(hash);
      }
    }
    const prev = this.byPath.get(path) ?? null;
    const version = prev ? (this.manifests.get(prev)?.version ?? 0) + 1 : 1;
    const provenance = { ...opts.provenance, authors: opts.provenance.authors.length ? opts.provenance.authors : [opts.pubkey] };
    const unsigned: AssetManifest = {
      schema: 'henge-asset-v1',
      asset: path,
      version,
      prev,
      mediaType: 'application/octet-stream',
      size: data.length,
      chunks: hashes,
      root: rootOf(hashes),
      license: opts.license,
      provenance,
      review: { state: 'draft', by: [] },
    };
    const sig = signBody(unsigned, opts.secretKey);
    const manifest = { ...unsigned, sig };
    if (!verifyBody(unsigned, sig, opts.pubkey)) throw new Error('manifest signature failed');
    const manifestHash = `blake3-${blake3Hex(utf8(canonicalJson(manifest)))}`;
    this.manifests.set(manifestHash, manifest);
    this.byPath.set(path, manifestHash);
    const pointer: AssetPointer = { schema: 'henge-asset-pointer-v1', manifest: manifestHash, asset: path, bytes: data.length };
    return { manifest, pointer, manifestHash };
  }

  readChunk(hash: string, atRestKey?: Uint8Array): Uint8Array | null {
    if (this.chunkPulled(hash)) return null;
    const stored = this.chunks.get(hash);
    if (!stored) return null;
    if (!this.encrypted.has(hash)) return stored.slice();
    if (!atRestKey) throw new Error('chunk is encrypted at rest');
    return hexToBytes(decryptAtRest(atRestKey, new TextDecoder().decode(stored), `chunk|${hash}`));
  }

  /** Stream a byte range of the plaintext asset. */
  readRange(manifestHash: string, offset: number, length: number, atRestKey?: Uint8Array): Uint8Array {
    const manifest = this.manifests.get(manifestHash);
    if (!manifest) throw new Error('unknown manifest');
    if (manifest.review.state === 'pulled') throw new Error('asset pulled');
    const parts = manifest.chunks.map((h) => {
      const c = this.readChunk(h, atRestKey);
      if (!c) throw new Error(`missing chunk ${h}`);
      return c;
    });
    const all = concat(parts);
    if (offset < 0 || length < 0 || offset > all.length) throw new Error('range out of bounds');
    return all.slice(offset, Math.min(all.length, offset + length));
  }

  verify(manifestHash: string, atRestKey?: Uint8Array): boolean {
    const manifest = this.manifests.get(manifestHash);
    if (!manifest?.sig) return false;
    const { sig, ...unsigned } = manifest;
    const chunks = manifest.chunks.map((h) => this.readChunk(h, atRestKey));
    if (chunks.some((c) => !c)) return false;
    const hashes = hashChunks(chunks as Uint8Array[]);
    return hashes.join() === manifest.chunks.join() && rootOf(hashes) === manifest.root && verifyBody(unsigned, sig, signerFromManifest(manifest));
  }

  pin(memberId: string, hash: string): void {
    if (!this.chunks.has(hash) && !this.paidPins.has(hash)) throw new Error('nothing to pin');
    const set = this.pins.get(hash) ?? new Set<string>();
    set.add(memberId);
    this.pins.set(hash, set);
  }

  /**
   * Pay a pin fee in ecash notes, then pin. The notes are redeemed (burned) by the federation.
   * A second spend of the same notes throws. Test tokens only.
   */
  pinPaid(memberId: string, hash: string, payer: EcashWallet, fed: Federation, amount: number): Note[] {
    if (!this.chunks.has(hash)) throw new Error('nothing to pin');
    const notes = payer.pay(amount);
    fed.redeem(notes);
    this.paidPins.add(hash);
    this.pin(memberId, hash);
    return notes;
  }

  pinnedBy(hash: string): string[] {
    return [...(this.pins.get(hash) ?? [])];
  }

  /** Copy one chunk to another node and check the hash. Peer transfer in one process. */
  replicateChunk(hash: string, peer: AssetNode, atRestKey?: Uint8Array): void {
    const plain = this.readChunk(hash, atRestKey);
    if (!plain) throw new Error('cannot replicate');
    if (`blake3-${blake3Hex(plain)}` !== hash) throw new Error('chunk hash mismatch');
    peer.chunks.set(hash, plain.slice());
    peer.encrypted.delete(hash);
  }

  seedTo(seed: SeedAdapter, hash: string, atRestKey?: Uint8Array): void {
    const plain = this.readChunk(hash, atRestKey);
    if (!plain) throw new Error('cannot seed');
    seed.put(hash, plain);
  }

  lock(path: string, holder: string, expiresAt: number, reason: string): AssetLock {
    const cur = this.locks.get(path);
    if (cur && cur.expiresAt > expiresAt && cur.holder !== holder) return cur;
    if (cur && cur.holder !== holder && cur.expiresAt === expiresAt && cur.holder < holder) return cur;
    const next = { holder, expiresAt, reason };
    this.locks.set(path, next);
    return next;
  }

  breakLock(path: string): void {
    this.locks.delete(path);
  }

  getLock(path: string): AssetLock | null {
    return this.locks.get(path) ?? null;
  }

  setReview(manifestHash: string, state: ReviewState, by: string, reason?: string): void {
    const m = this.manifests.get(manifestHash);
    if (!m) throw new Error('unknown manifest');
    if (state === 'approved' && !m.license.spdx) throw new Error('a manifest without a license cannot be approved');
    m.review = { state, by: [...m.review.by, by], reason };
    if (state === 'pulled') this.pulled.add(manifestHash);
  }

  publishPack(name: string, manifestHashes: string[]): void {
    for (const h of manifestHashes) {
      const m = this.manifests.get(h);
      if (!m) throw new Error('pack names an unknown manifest');
      if (!m.license.spdx) throw new Error('a draft without a license cannot enter a pack');
      if (m.review.state === 'pulled') throw new Error('pulled assets cannot enter a pack');
    }
    this.packs.set(name, [...manifestHashes]);
  }

  pack(name: string): string[] | null {
    return this.packs.get(name) ?? null;
  }

  pointerText(pointer: AssetPointer): string {
    return `${JSON.stringify(pointer, null, 2)}\n`;
  }

  manifest(hash: string): AssetManifest | null {
    return this.manifests.get(hash) ?? null;
  }

  storedCiphertext(hash: string): boolean {
    return this.encrypted.has(hash);
  }

  private chunkPulled(hash: string): boolean {
    for (const id of this.pulled) {
      const m = this.manifests.get(id);
      if (m?.chunks.includes(hash)) return true;
    }
    return false;
  }
}

function signerFromManifest(manifest: AssetManifest): string {
  const author = manifest.provenance.authors[0];
  if (!author) throw new Error('manifest has no author key');
  return author;
}

function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Fixture game texture: a repeating byte pattern, not a measured file. */
export function fixtureTexture(): Uint8Array {
  const out = new Uint8Array(420);
  for (let i = 0; i < out.length; i++) out[i] = (i * 17 + 3) & 0xff;
  return out;
}

/** Fixture generative image plus hashes of the prompt, model and seed. Raw secrets are not stored. */
export function fixtureGenerated(): { bytes: Uint8Array; provenance: AssetProvenance } {
  const prompt = 'fixture prompt for a red stone texture';
  const model = 'fixture-model';
  const seed = 'fixture-seed-9';
  const bytes = new Uint8Array(380);
  for (let i = 0; i < bytes.length; i++) bytes[i] = (i * 31 + 9) & 0xff;
  return {
    bytes,
    provenance: {
      kind: 'generated',
      authors: [],
      modelIdHash: `sha256-${sha256Hex(model)}`,
      weightsHash: null,
      promptHash: `sha256-${sha256Hex(prompt)}`,
      seedHash: `sha256-${sha256Hex(seed)}`,
    },
  };
}

export function assetStreamStatus(): { state: 'REAL'; s3: 'REAL'; s3Browser: 'MOCK'; p2p: 'NOT DONE'; c2pa: 'NOT DONE'; licenseGraph: 'REAL'; pinPayment: 'REAL'; storesBytes: true; note: string } {
  return {
    state: 'REAL',
    s3: 'REAL',
    s3Browser: 'MOCK',
    p2p: 'NOT DONE',
    c2pa: 'NOT DONE',
    licenseGraph: 'REAL',
    pinPayment: 'REAL',
    storesBytes: true,
    note: 'Local SigV4 S3 seed is tested in Node. The browser preview still uses MockS3Seed. libp2p and C2PA are NOT DONE. The license graph is a fixed SPDX table, not full SPDX expressions.',
  };
}
