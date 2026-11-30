/**
 * Private mode (HIP-0010).
 *
 * REAL, from audited @noble libraries:
 * - Sealed boxes: ephemeral x25519 ECDH, HKDF-SHA256, XChaCha20-Poly1305. Used for end-to-end
 *   member and agent messages and for job payloads (prompt sealed to the worker, output sealed
 *   to the requester).
 * - Encryption at rest with a per-member key derived from the member's x25519 secret.
 * - Length padding to fixed buckets, fixed-size batching with cover traffic, and a relay hook.
 * - The shielded note model: commitments, nullifiers, a commitment Merkle tree, a nullifier set.
 *
 * MOCK, behind a real interface:
 * - `ZkProver` / `ZkVerifier`. `TrustedMockProver` checks the witness in process and signs the
 *   public statement with an ed25519 key. That is a trusted attestation, not a zero-knowledge
 *   proof: whoever holds the prover key can forge proofs, and the prover sees the witness. A real
 *   circuit (Noir, Halo2 or Groth16) is planned in HIP-0010 section 7.
 */
import { xchacha20poly1305 } from '@noble/ciphers/chacha.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { randomBytes } from '@noble/hashes/utils.js';
import { bytesToHex, canonicalJson, digest, hexToBytes, merkleRoot, sha256Hex, utf8 } from './hash';

// ---------- settings ----------

export type PrivacyLevel = 'off' | 'encrypted' | 'shielded';

/** Per-Henge default with per-agent overrides. `shielded` implies `encrypted`. */
export interface PrivacySettings {
  henge: PrivacyLevel;
  agents: Record<string, PrivacyLevel>;
  /** Pad and batch traffic so size and timing leak less. */
  obfuscateTraffic: boolean;
}

export function levelFor(s: PrivacySettings, who: string): PrivacyLevel {
  return s.agents[who] ?? s.henge;
}

// ---------- sealed boxes ----------

export interface Envelope {
  v: 1;
  /** Ephemeral x25519 public key (hex). */
  epk: string;
  nonce: string;
  ct: string;
}

function boxKey(shared: Uint8Array, epk: string, rpk: string): Uint8Array {
  return hkdf(sha256, shared, utf8(`${epk}|${rpk}`), utf8('henge-seal-v1'), 32);
}

/** Encrypt `plaintext` so only the holder of `recipientPub`'s secret can read it. `aad` is bound but not hidden. */
export function seal(recipientPub: string, plaintext: Uint8Array, aad = ''): Envelope {
  const esk = x25519.utils.randomSecretKey();
  const epk = bytesToHex(x25519.getPublicKey(esk));
  const key = boxKey(x25519.getSharedSecret(esk, hexToBytes(recipientPub)), epk, recipientPub);
  const nonce = randomBytes(24);
  const ct = xchacha20poly1305(key, nonce, utf8(aad)).encrypt(plaintext);
  return { v: 1, epk, nonce: bytesToHex(nonce), ct: bytesToHex(ct) };
}

export function open(recipientSecret: Uint8Array, env: Envelope, aad = ''): Uint8Array {
  const rpk = bytesToHex(x25519.getPublicKey(recipientSecret));
  const key = boxKey(x25519.getSharedSecret(recipientSecret, hexToBytes(env.epk)), env.epk, rpk);
  return xchacha20poly1305(key, hexToBytes(env.nonce), utf8(aad)).decrypt(hexToBytes(env.ct));
}

export function sealText(recipientPub: string, text: string, aad = '', pad = false): Envelope {
  return seal(recipientPub, pad ? padToBucket(utf8(text)) : utf8(text), aad);
}

export function openText(recipientSecret: Uint8Array, env: Envelope, aad = '', padded = false): string {
  const b = open(recipientSecret, env, aad);
  return new TextDecoder().decode(padded ? unpad(b) : b);
}

// ---------- at rest ----------

export function atRestKey(boxSecretKey: Uint8Array): Uint8Array {
  return hkdf(sha256, boxSecretKey, undefined, utf8('henge-at-rest-v1'), 32);
}

export function encryptAtRest(key: Uint8Array, data: string, label: string): string {
  const nonce = randomBytes(24);
  const ct = xchacha20poly1305(key, nonce, utf8(label)).encrypt(utf8(data));
  return `${bytesToHex(nonce)}.${bytesToHex(ct)}`;
}

export function decryptAtRest(key: Uint8Array, blob: string, label: string): string {
  const [n, c] = blob.split('.');
  return new TextDecoder().decode(xchacha20poly1305(key, hexToBytes(n!), utf8(label)).decrypt(hexToBytes(c!)));
}

// ---------- traffic shaping ----------

export const PAD_BUCKETS = [256, 1024, 4096, 16384, 65536];

/** 4-byte length prefix, then zero padding up to the next bucket. */
export function padToBucket(b: Uint8Array): Uint8Array {
  const need = b.length + 4;
  const size = PAD_BUCKETS.find((x) => x >= need) ?? Math.ceil(need / 65536) * 65536;
  const out = new Uint8Array(size);
  new DataView(out.buffer).setUint32(0, b.length);
  out.set(b, 4);
  return out;
}

export function unpad(b: Uint8Array): Uint8Array {
  const n = new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(0);
  return b.slice(4, 4 + n);
}

/** Where sealed envelopes go. `DirectRelay` delivers in process. A mixnet hook (Nym, Tor) is planned. */
export interface RelayHook {
  readonly name: string;
  send(to: string, env: Envelope): void;
}

export class DirectRelay implements RelayHook {
  readonly name = 'direct';
  readonly inbox = new Map<string, Envelope[]>();
  send(to: string, env: Envelope): void {
    (this.inbox.get(to) ?? this.inbox.set(to, []).get(to)!).push(env);
  }
}

/**
 * Release traffic in fixed-size batches. Short batches are filled with cover envelopes sealed to
 * random keys, so an observer sees the same count and sizes each tick.
 */
export class Batcher {
  private q: Array<{ to: string; env: Envelope }> = [];
  sentReal = 0;
  sentCover = 0;
  constructor(
    readonly relay: RelayHook,
    readonly batchSize: number,
    readonly coverTargets: string[],
  ) {}
  enqueue(to: string, env: Envelope): void {
    this.q.push({ to, env });
  }
  flush(): number {
    const batch = this.q.splice(0, this.batchSize);
    for (const m of batch) this.relay.send(m.to, m.env);
    this.sentReal += batch.length;
    for (let i = batch.length; i < this.batchSize && this.coverTargets.length; i++) {
      const to = this.coverTargets[i % this.coverTargets.length]!;
      this.relay.send(to, seal(bytesToHex(x25519.getPublicKey(x25519.utils.randomSecretKey())), new Uint8Array(PAD_BUCKETS[0]!)));
      this.sentCover++;
    }
    return batch.length;
  }
}

// ---------- ZK interface ----------

export interface ZkProof {
  scheme: string;
  statement: string;
  proof: string;
}

export interface ZkProver {
  readonly scheme: string;
  /** Throws if the witness does not satisfy the relation. */
  prove(relation: Relation, statement: object, witness: object): ZkProof;
}

export interface ZkVerifier {
  verify(relation: Relation['name'], statement: object, proof: ZkProof): boolean;
}

export type Relation =
  | { name: 'shield'; check: (st: object, w: object) => boolean }
  | { name: 'transfer'; check: (st: object, w: object) => boolean }
  | { name: 'unshield'; check: (st: object, w: object) => boolean }
  | { name: 'spot_check'; check: (st: object, w: object) => boolean };

/** MOCK. Checks the witness, then signs the statement. Trusted, not zero-knowledge. See the file header. */
export class TrustedMockProver implements ZkProver, ZkVerifier {
  readonly scheme = 'mock-trusted-ed25519-v1';
  readonly pubkey: string;
  constructor(private readonly sk: Uint8Array) {
    this.pubkey = bytesToHex(ed25519.getPublicKey(sk));
  }
  static test(): TrustedMockProver {
    return new TrustedMockProver(sha256(utf8('henge-test-mock-prover')));
  }
  prove(relation: Relation, statement: object, witness: object): ZkProof {
    if (!relation.check(statement, witness)) throw new Error(`witness does not satisfy ${relation.name}`);
    const msg = canonicalJson({ relation: relation.name, statement });
    return { scheme: this.scheme, statement: digest(msg), proof: bytesToHex(ed25519.sign(utf8(msg), this.sk)) };
  }
  verify(relation: Relation['name'], statement: object, p: ZkProof): boolean {
    if (p.scheme !== this.scheme) return false;
    const msg = canonicalJson({ relation, statement });
    if (digest(msg) !== p.statement) return false;
    try {
      return ed25519.verify(hexToBytes(p.proof), utf8(msg), hexToBytes(this.pubkey));
    } catch {
      return false;
    }
  }
}

// ---------- shielded notes ----------

export interface ShieldedNote {
  value: number;
  /** Shielded owner address: H(spending key). */
  owner: string;
  rho: string;
  r: string;
}

export function shieldedAddress(spendingKey: string): string {
  return sha256Hex(`henge-addr|${spendingKey}`);
}

export function commitment(n: ShieldedNote): string {
  return `cm-${sha256Hex(`henge-cm|${n.value}|${n.owner}|${n.rho}|${n.r}`)}`;
}

export function nullifier(spendingKey: string, rho: string): string {
  return `nf-${sha256Hex(`henge-nf|${spendingKey}|${rho}`)}`;
}

export function newNote(value: number, owner: string): ShieldedNote {
  return { value, owner, rho: bytesToHex(randomBytes(32)), r: bytesToHex(randomBytes(32)) };
}

type ShieldSt = { amount: number; cm: string };
type TransferSt = { root: string; nullifiers: string[]; commitments: string[] };
type UnshieldSt = { root: string; nullifier: string; amount: number; to: string };
type Spend = { note: ShieldedNote; spendingKey: string };

export const RELATIONS = {
  shield: { name: 'shield', check: (st, w) => commitment((w as { note: ShieldedNote }).note) === (st as ShieldSt).cm && (w as { note: ShieldedNote }).note.value === (st as ShieldSt).amount },
  transfer: {
    name: 'transfer',
    check: (st, w) => {
      const s = st as TransferSt & { known: string[] };
      const { inputs, outputs } = w as { inputs: Spend[]; outputs: ShieldedNote[] };
      const known = new Set(s.known);
      const inOk = inputs.every((i, k) => known.has(commitment(i.note)) && shieldedAddress(i.spendingKey) === i.note.owner && nullifier(i.spendingKey, i.note.rho) === s.nullifiers[k]);
      const outOk = outputs.every((o, k) => commitment(o) === s.commitments[k] && o.value >= 0);
      const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
      return inOk && outOk && inputs.length === s.nullifiers.length && outputs.length === s.commitments.length && sum(inputs.map((i) => i.note.value)) === sum(outputs.map((o) => o.value));
    },
  },
  unshield: {
    name: 'unshield',
    check: (st, w) => {
      const s = st as UnshieldSt & { known: string[] };
      const i = w as Spend;
      return new Set(s.known).has(commitment(i.note)) && shieldedAddress(i.spendingKey) === i.note.owner && nullifier(i.spendingKey, i.note.rho) === s.nullifier && i.note.value === s.amount;
    },
  },
  spot_check: {
    name: 'spot_check',
    check: (st, w) => {
      const s = st as { jobId: string; outputCommitment: string };
      const x = w as { rerunOutput: string; salt: string };
      return outputCommitment(x.rerunOutput, x.salt) === s.outputCommitment;
    },
  },
} satisfies Record<string, Relation>;

/** In private mode a receipt commits to the output with a salt, so the hash can't be brute-forced from guesses. */
export function outputCommitment(output: string, salt: string): string {
  return digest({ output: output.trim(), salt });
}

export interface ShieldedState {
  commitments: string[];
  nullifiers: Record<string, true>;
  roots: Record<string, true>;
  shieldedIn: number;
  shieldedOut: number;
  txCount: number;
}

export function emptyShielded(): ShieldedState {
  return { commitments: [], nullifiers: {}, roots: { [merkleRoot([])]: true }, shieldedIn: 0, shieldedOut: 0, txCount: 0 };
}

export type ShieldedPayload =
  | ({ op: 'shield'; proof: ZkProof } & ShieldSt)
  | ({ op: 'transfer'; proof: ZkProof; known: string[] } & TransferSt)
  | ({ op: 'unshield'; proof: ZkProof; known: string[] } & UnshieldSt);

function statementOf(p: ShieldedPayload): object {
  const { op: _op, proof: _proof, ...st } = p;
  return st;
}

/**
 * Check and apply a shielded payload. Pure checks first; state changes only if all pass. The chain
 * and the standalone pool both use this, so they can't drift.
 */
export function applyShielded(s: ShieldedState, p: ShieldedPayload, verifier: ZkVerifier): void {
  const st = statementOf(p);
  if (p.op === 'shield') {
    if (!Number.isSafeInteger(p.amount) || p.amount <= 0) throw new Error('bad amount');
    if (!verifier.verify('shield', st, p.proof)) throw new Error('bad shield proof');
    s.commitments.push(p.cm);
    s.shieldedIn += p.amount;
  } else {
    if (!s.roots[p.root]) throw new Error('unknown root');
    if (p.known.length > s.commitments.length || p.known.some((c, i) => s.commitments[i] !== c)) throw new Error('stale commitment view');
    const nfs = p.op === 'transfer' ? p.nullifiers : [p.nullifier];
    if (nfs.some((n) => s.nullifiers[n])) throw new Error('note already spent');
    if (new Set(nfs).size !== nfs.length) throw new Error('duplicate nullifier');
    if (!verifier.verify(p.op, st, p.proof)) throw new Error(`bad ${p.op} proof`);
    for (const n of nfs) s.nullifiers[n] = true;
    if (p.op === 'transfer') s.commitments.push(...p.commitments);
    else s.shieldedOut += p.amount;
  }
  s.roots[merkleRoot(s.commitments)] = true;
  s.txCount++;
}

/** A standalone shielded pool (used by tests and by wallets to keep a local view). */
export class ShieldedPool {
  readonly state: ShieldedState = emptyShielded();
  constructor(readonly verifier: ZkVerifier) {}
  get commitments(): string[] {
    return this.state.commitments;
  }
  root(): string {
    return merkleRoot(this.state.commitments);
  }
  apply(p: ShieldedPayload): void {
    applyShielded(this.state, p, this.verifier);
  }
  /** Public aggregate: value in the pool. Individual balances stay hidden. */
  poolValue(): number {
    return this.state.shieldedIn - this.state.shieldedOut;
  }
}

/** A view of the pool a wallet builds statements against: the chain state or a standalone pool. */
export interface PoolView {
  commitments: string[];
}

/**
 * A member's shielded wallet: holds the spending key and notes, and builds payloads with proofs.
 * It does not apply them; submit the payload (as a chain tx or to a `ShieldedPool`), then call
 * `confirm` with the returned effect once it lands.
 */
export class ShieldedWallet {
  notes: ShieldedNote[] = [];
  private pending = new Map<string, { remove: ShieldedNote[]; add: ShieldedNote[] }>();
  readonly address: string;
  constructor(
    readonly spendingKey: string,
    readonly prover: ZkProver,
  ) {
    this.address = shieldedAddress(spendingKey);
  }

  balance(): number {
    return this.notes.reduce((a, n) => a + n.value, 0);
  }

  private stage(p: ShieldedPayload, remove: ShieldedNote[], add: ShieldedNote[]): ShieldedPayload {
    this.pending.set(p.proof.proof, { remove, add });
    return p;
  }

  /** Call after the payload was accepted. */
  confirm(p: ShieldedPayload): void {
    const e = this.pending.get(p.proof.proof);
    if (!e) return;
    this.notes = this.notes.filter((n) => !e.remove.includes(n)).concat(e.add);
    this.pending.delete(p.proof.proof);
  }

  shield(amount: number): ShieldedPayload {
    const note = newNote(amount, this.address);
    const st = { amount, cm: commitment(note) };
    return this.stage({ op: 'shield', ...st, proof: this.prover.prove(RELATIONS.shield, st, { note }) }, [], [note]);
  }

  /** Send `amount` to another shielded address; change comes back as a new note. The payee's note is returned to deliver sealed, off chain. */
  send(view: PoolView, to: string, amount: number): { payload: ShieldedPayload; outNote: ShieldedNote } {
    const inputs: Spend[] = [];
    let sum = 0;
    for (const n of [...this.notes].sort((a, b) => b.value - a.value)) {
      if (sum >= amount) break;
      inputs.push({ note: n, spendingKey: this.spendingKey });
      sum += n.value;
    }
    if (sum < amount) throw new Error('insufficient shielded balance');
    const outNote = newNote(amount, to);
    const change = newNote(sum - amount, this.address);
    const outputs = sum > amount ? [outNote, change] : [outNote];
    const known = [...view.commitments];
    const st = { root: merkleRoot(known), nullifiers: inputs.map((i) => nullifier(i.spendingKey, i.note.rho)), commitments: outputs.map(commitment), known };
    const proof = this.prover.prove(RELATIONS.transfer, st, { inputs, outputs });
    return { payload: this.stage({ op: 'transfer', ...st, proof }, inputs.map((i) => i.note), sum > amount ? [change] : []), outNote };
  }

  /** Accept a note someone sent. */
  accept(view: PoolView, note: ShieldedNote): void {
    if (note.owner !== this.address) throw new Error('not our note');
    if (!view.commitments.includes(commitment(note))) throw new Error('note not in pool');
    this.notes.push(note);
  }

  unshield(view: PoolView, amount: number, to: string): ShieldedPayload {
    const note = this.notes.find((n) => n.value === amount);
    if (!note) throw new Error('no note of that exact value; send to yourself first to split');
    const known = [...view.commitments];
    const st = { root: merkleRoot(known), nullifier: nullifier(this.spendingKey, note.rho), amount, to, known };
    const proof = this.prover.prove(RELATIONS.unshield, st, { note, spendingKey: this.spendingKey });
    return this.stage({ op: 'unshield', ...st, proof }, [note], []);
  }
}

/** A trusted-mock verifier from a public key only (what the chain holds). */
export function mockVerifier(pubkey: string): ZkVerifier {
  return {
    verify(relation, statement, p) {
      if (p.scheme !== 'mock-trusted-ed25519-v1') return false;
      const msg = canonicalJson({ relation, statement });
      if (digest(msg) !== p.statement) return false;
      try {
        return ed25519.verify(hexToBytes(p.proof), utf8(msg), hexToBytes(pubkey));
      } catch {
        return false;
      }
    },
  };
}

/**
 * ZK-attested spot check (mock prover). The worker seals `{ output, salt }` to the validator only.
 * The validator reruns, and if its output matches the commitment it proves that, so the chain
 * learns "passed" without learning the prompt or the output.
 */
export function proveSpotCheck(prover: ZkProver, jobId: string, outputCommitmentHash: string, rerunOutput: string, salt: string): ZkProof {
  return prover.prove(RELATIONS.spot_check, { jobId, outputCommitment: outputCommitmentHash }, { rerunOutput, salt });
}
