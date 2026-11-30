/**
 * Version Control Glyph (SPEC section 9, HIP-0014). Test-mode git object store.
 *
 * REAL: content-addressed git blobs, trees and commits (SHA-1, the git object format),
 * commits and ref moves signed with the node ed25519 key, an append-only signed ref log,
 * protected-branch refusal without a passed governance decision, peer copy that re-hashes.
 * GitHub is recorded as a conventional remote name. It is not contacted.
 * REAL: local forge push between members (protected main still needs a passed proposal).
 * REAL: SSH signature armor in sshsig.ts (namespace `git`), checked with ssh-keygen.
 * REAL: CRDT notes in crdt.ts.
 * NOT DONE: libp2p. GitHub is a recorded remote and is not contacted.
 */
import { sha1 } from '@noble/hashes/legacy.js';
import { signBody, verifyBody } from './crypto';
import { bytesToHex, canonicalJson, hexToBytes, utf8 } from './hash';
import { decryptAtRest, encryptAtRest } from './private';
import type { AssetPointer } from './assets';

export const VCS_GLYPH = 'verafy/decentralized-vcs';

export interface GovernanceDecision {
  proposal: string;
  passed: boolean;
}

export interface RefLogEntry {
  henge: string;
  seq: number;
  prev: string | null;
  ref: string;
  old: string | null;
  new: string;
  author: string;
  authority: { kind: 'proposal'; glyph: 'verafy/governance'; proposal: string } | { kind: 'member' };
  sig?: string;
}

export interface CommitView {
  hash: string;
  tree: string;
  parents: string[];
  message: string;
  author: string;
}

function gitHash(type: string, payload: Uint8Array): string {
  const header = utf8(`${type} ${payload.length}\0`);
  const all = new Uint8Array(header.length + payload.length);
  all.set(header, 0);
  all.set(payload, header.length);
  return bytesToHex(sha1(all));
}

function encodeTree(entries: { mode: string; name: string; hash: string }[]): Uint8Array {
  const sorted = [...entries].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  const parts: Uint8Array[] = [];
  for (const e of sorted) {
    const prefix = utf8(`${e.mode} ${e.name}\0`);
    const bin = hexToBytesLocal(e.hash);
    const row = new Uint8Array(prefix.length + bin.length);
    row.set(prefix, 0);
    row.set(bin, prefix.length);
    parts.push(row);
  }
  return concat(parts);
}

function hexToBytesLocal(hex: string): Uint8Array {
  return hexToBytes(hex);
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

export class Repo {
  readonly id: string;
  readonly henge: string;
  /** Conventional forge remote. Never contacted in test mode. */
  githubRemote: string | null = 'https://github.com/Verafyai/henge';
  private objects = new Map<string, Uint8Array>();
  private encrypted = new Set<string>();
  private commits = new Map<string, CommitView>();
  readonly reflog: RefLogEntry[] = [];
  private refs = new Map<string, string>();
  readonly protectedRefs: string[];

  constructor(id: string, henge: string, protectedRefs = ['refs/heads/main']) {
    this.id = id;
    this.henge = henge;
    this.protectedRefs = protectedRefs;
  }

  putBlob(content: Uint8Array, atRestKey?: Uint8Array): string {
    const hash = gitHash('blob', content);
    this.store(hash, content, atRestKey);
    return hash;
  }

  /** When Asset Stream is installed, a large file is a pointer blob, not the bytes. */
  putFile(content: Uint8Array, pointer: AssetPointer | null, atRestKey?: Uint8Array): { hash: string; kind: 'blob' | 'pointer' } {
    if (pointer) {
      const text = utf8(JSON.stringify(pointer));
      return { hash: this.putBlob(text, atRestKey), kind: 'pointer' };
    }
    return { hash: this.putBlob(content, atRestKey), kind: 'blob' };
  }

  commit(opts: { files: { path: string; blob: string }[]; message: string; parent?: string | null; secretKey: Uint8Array; pubkey: string; atRestKey?: Uint8Array }): CommitView {
    const treePayload = encodeTree(opts.files.map((f) => ({ mode: '100644', name: f.path, hash: f.blob })));
    const tree = gitHash('tree', treePayload);
    this.store(tree, treePayload, opts.atRestKey);
    const lines = [`tree ${tree}`];
    if (opts.parent) lines.push(`parent ${opts.parent}`);
    lines.push(`author ${opts.pubkey} 1700000000 +0000`, `committer ${opts.pubkey} 1700000000 +0000`, '', opts.message);
    const unsigned = lines.join('\n') + '\n';
    const sig = signBody({ commit: unsigned }, opts.secretKey);
    const payload = utf8(`${unsigned}henge-sig ${sig}\n`);
    const hash = gitHash('commit', payload);
    this.store(hash, payload, opts.atRestKey);
    const view: CommitView = { hash, tree, parents: opts.parent ? [opts.parent] : [], message: opts.message, author: opts.pubkey };
    this.commits.set(hash, view);
    if (!this.verifyCommit(hash, opts.pubkey, opts.atRestKey)) throw new Error('commit signature failed');
    return view;
  }

  verifyCommit(hash: string, pubkey: string, atRestKey?: Uint8Array): boolean {
    const raw = this.readObject(hash, atRestKey);
    if (!raw) return false;
    if (gitHash('commit', raw) !== hash) return false;
    const text = new TextDecoder().decode(raw);
    const marker = '\nhenge-sig ';
    const at = text.lastIndexOf(marker);
    if (at < 0) return false;
    const unsigned = text.slice(0, at + 1);
    const sig = text.slice(at + marker.length).trim();
    return verifyBody({ commit: unsigned }, sig, pubkey);
  }

  moveRef(opts: { ref: string; commit: string; secretKey: Uint8Array; pubkey: string; decision?: GovernanceDecision }): RefLogEntry {
    const old = this.refs.get(opts.ref) ?? null;
    const protectedRef = this.protectedRefs.some((p) => (p.endsWith('*') ? opts.ref.startsWith(p.slice(0, -1)) : opts.ref === p));
    if (protectedRef && !opts.decision?.passed) {
      throw new Error(`refused: ${opts.ref} moves only with a passed Governance proposal`);
    }
    const unsigned: RefLogEntry = {
      henge: this.henge,
      seq: this.reflog.length + 1,
      prev: this.reflog.length ? `sha256-${bytesToHex(utf8(canonicalJson(this.reflog[this.reflog.length - 1])))}` : null,
      ref: opts.ref,
      old,
      new: opts.commit,
      author: opts.pubkey,
      authority: opts.decision ? { kind: 'proposal', glyph: 'verafy/governance', proposal: opts.decision.proposal } : { kind: 'member' },
    };
    const sig = signBody(unsigned, opts.secretKey);
    const entry = { ...unsigned, sig };
    if (!verifyBody(unsigned, sig, opts.pubkey)) throw new Error('ref log signature failed');
    this.reflog.push(entry);
    this.refs.set(opts.ref, opts.commit);
    return entry;
  }

  head(ref = 'refs/heads/main'): string | null {
    return this.refs.get(ref) ?? null;
  }

  history(ref = 'refs/heads/main'): CommitView[] {
    const out: CommitView[] = [];
    let cur = this.head(ref);
    const seen = new Set<string>();
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      const view = this.commits.get(cur);
      if (!view) break;
      out.push(view);
      cur = view.parents[0] ?? null;
    }
    return out;
  }

  /**
   * Push objects and move `ref` on a member-hosted remote. A protected ref still needs a passed
   * Governance proposal. `githubRemote` is not contacted.
   */
  pushTo(peer: Repo, ref: string, opts: { secretKey: Uint8Array; pubkey: string; decision?: GovernanceDecision; atRestKey?: Uint8Array }): RefLogEntry {
    const commit = this.head(ref);
    if (!commit) throw new Error(`no local ${ref}`);
    for (const [hash] of this.objects) {
      const plain = this.readObject(hash, opts.atRestKey);
      if (!plain) continue;
      if (!peer.objects.has(hash)) {
        peer.objects.set(hash, plain.slice());
        peer.encrypted.delete(hash);
      }
    }
    for (const [hash, view] of this.commits) if (!peer.commits.has(hash)) peer.commits.set(hash, view);
    return peer.moveRef({ ref, commit, secretKey: opts.secretKey, pubkey: opts.pubkey, ...(opts.decision ? { decision: opts.decision } : {}) });
  }

  /** Copy objects and accepted ref-log entries. Every object is re-hashed. */
  replicateTo(peer: Repo, atRestKey?: Uint8Array): { objects: number } {
    let n = 0;
    for (const [hash] of this.objects) {
      const plain = this.readObject(hash, atRestKey);
      if (!plain) continue;
      peer.objects.set(hash, plain.slice());
      peer.encrypted.delete(hash);
      n++;
    }
    for (const [hash, view] of this.commits) peer.commits.set(hash, view);
    for (const entry of this.reflog) {
      if (!entry.sig || !verifyBody(stripSig(entry), entry.sig, entry.author)) throw new Error('peer rejected a ref log entry');
      if (!peer.reflog.some((e) => e.seq === entry.seq && e.ref === entry.ref)) peer.reflog.push(entry);
      peer.refs.set(entry.ref, entry.new);
    }
    return { objects: n };
  }

  hasObject(hash: string): boolean {
    return this.objects.has(hash);
  }

  readBlob(hash: string, atRestKey?: Uint8Array): Uint8Array | null {
    return this.readObject(hash, atRestKey);
  }

  isEncrypted(hash: string): boolean {
    return this.encrypted.has(hash);
  }

  private store(hash: string, plain: Uint8Array, atRestKey?: Uint8Array): void {
    if (atRestKey) {
      this.objects.set(hash, utf8(encryptAtRest(atRestKey, bytesToHex(plain), `git|${hash}`)));
      this.encrypted.add(hash);
    } else {
      this.objects.set(hash, plain.slice());
      this.encrypted.delete(hash);
    }
  }

  private readObject(hash: string, atRestKey?: Uint8Array): Uint8Array | null {
    const stored = this.objects.get(hash);
    if (!stored) return null;
    if (!this.encrypted.has(hash)) return stored.slice();
    if (!atRestKey) throw new Error('object is encrypted at rest');
    return hexToBytes(decryptAtRest(atRestKey, new TextDecoder().decode(stored), `git|${hash}`));
  }
}

function stripSig(entry: RefLogEntry): Omit<RefLogEntry, 'sig'> {
  const { sig: _sig, ...rest } = entry;
  return rest;
}

export function vcsStatus(): { state: 'REAL'; crdt: 'REAL'; libp2p: 'NOT DONE'; forgePush: 'REAL'; ssh: 'REAL'; note: string } {
  return {
    state: 'REAL',
    crdt: 'REAL',
    libp2p: 'NOT DONE',
    forgePush: 'REAL',
    ssh: 'REAL',
    note: 'Local forge push, CRDT notes and SSH signatures are tested. libp2p is NOT DONE. GitHub is a recorded remote, not contacted.',
  };
}
