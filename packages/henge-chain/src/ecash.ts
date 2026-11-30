/**
 * Optional ecash rail for private per-job micropayments (HIP-0005): a Fedimint-style federated
 * Chaumian mint, simulated in process with real cryptography.
 *
 * - Each denomination has a BLS12-381 mint key split t-of-n across guardians (Shamir shares).
 * - A wallet blinds a note before asking for signatures, so guardians never see the note they sign
 *   and can't link a payment to a payer.
 * - Any t guardians produce signature shares; the wallet combines them (Lagrange at zero) and
 *   unblinds. The result is an ordinary BLS signature under the mint public key.
 * - Spending is a reissue: the federation checks the signature, marks the note's nonce spent and
 *   blind-signs fresh notes for the payee. A second spend of the same note fails.
 *
 * Simplifications, marked planned in HIP-0005: keys come from a trusted dealer (no DKG), guardians
 * run in one process (no consensus between them), and the reserve is a counter, not Lightning or a
 * Solana stablecoin vault.
 */
import { bls12_381 } from '@noble/curves/bls12-381.js';
import { bytesToHex, hexToBytes, sha256Hex, utf8 } from './hash';

const bls = bls12_381.longSignatures;
const Fr = bls12_381.fields.Fr;
const G1 = bls12_381.G1.Point;
const G2 = bls12_381.G2.Point;
const DST = 'HENGE-ECASH-V1';

type G2P = InstanceType<typeof G2>;

function randScalar(): bigint {
  return BigInt(`0x${bytesToHex(bls12_381.utils.randomSecretKey())}`) % Fr.ORDER || 1n;
}

function noteMessage(denom: number, nonce: string): G2P {
  return bls.hash(utf8(`henge-ecash|${denom}|${nonce}`), DST) as unknown as G2P;
}

export interface Note {
  denom: number;
  nonce: string;
  /** Unblinded BLS signature (G2 hex) under the mint key for `denom`. */
  sig: string;
}

export interface BlindRequest {
  denom: number;
  /** Blinded message point (G2 hex). This is all the guardians see. */
  blinded: string;
}

interface Guardian {
  index: number;
  online: boolean;
  shares: Map<number, bigint>;
}

/** Lagrange coefficient at zero for `i` among `set`. */
function lagrange(i: number, set: number[]): bigint {
  let num = 1n;
  let den = 1n;
  for (const j of set) {
    if (j === i) continue;
    num = Fr.mul(num, Fr.neg(BigInt(j)));
    den = Fr.mul(den, Fr.sub(BigInt(i), BigInt(j)));
  }
  return Fr.mul(num, Fr.inv(den));
}

export class Federation {
  readonly guardians: Guardian[];
  readonly mintKeys = new Map<number, string>();
  private spent = new Set<string>();
  /** What guardians have seen at issuance: blinded points only. */
  readonly issuanceLog: string[] = [];
  reserve = 0;

  constructor(
    readonly n: number,
    readonly t: number,
    readonly denoms: number[],
  ) {
    if (t < 1 || t > n) throw new Error('bad threshold');
    this.guardians = Array.from({ length: n }, (_, k) => ({ index: k + 1, online: true, shares: new Map() }));
    for (const d of denoms) {
      // Trusted-dealer Shamir split of the mint key for this denomination.
      const coeffs = Array.from({ length: t }, randScalar);
      this.mintKeys.set(d, G1.BASE.multiply(coeffs[0]!).toHex());
      for (const g of this.guardians) {
        let y = 0n;
        let xp = 1n;
        for (const c of coeffs) {
          y = Fr.add(y, Fr.mul(c, xp));
          xp = Fr.mul(xp, BigInt(g.index));
        }
        g.shares.set(d, y);
      }
    }
  }

  setOnline(index: number, online: boolean): void {
    const g = this.guardians.find((x) => x.index === index);
    if (g) g.online = online;
  }

  /** t online guardians each sign every blinded request; shares are combined. */
  private blindSign(reqs: BlindRequest[]): string[] {
    const signers = this.guardians.filter((g) => g.online).slice(0, this.t);
    if (signers.length < this.t) throw new Error(`only ${signers.length} of ${this.t} guardians online`);
    const set = signers.map((g) => g.index);
    return reqs.map((r) => {
      if (!this.mintKeys.has(r.denom)) throw new Error(`unknown denomination ${r.denom}`);
      const M = G2.fromHex(r.blinded);
      this.issuanceLog.push(r.blinded);
      let acc = G2.ZERO;
      for (const g of signers) acc = acc.add(M.multiply(Fr.mul(g.shares.get(r.denom)!, lagrange(g.index, set))));
      return acc.toHex();
    });
  }

  verifyNote(n: Note): boolean {
    const pk = this.mintKeys.get(n.denom);
    if (!pk) return false;
    try {
      return bls.verify(hexToBytes(n.sig), noteMessage(n.denom, n.nonce), hexToBytes(pk));
    } catch {
      return false;
    }
  }

  isSpent(n: Note): boolean {
    return this.spent.has(`${n.denom}:${n.nonce}`);
  }

  /** Peg in: lock `amount` in the reserve and blind-sign notes worth exactly that. */
  issue(amount: number, reqs: BlindRequest[]): string[] {
    if (reqs.reduce((a, r) => a + r.denom, 0) !== amount) throw new Error('requests do not sum to the amount');
    this.reserve += amount;
    return this.blindSign(reqs);
  }

  /** Spend inputs and blind-sign outputs of equal value. Used for payments and for making change. */
  reissue(inputs: Note[], outputs: BlindRequest[]): string[] {
    const inSum = inputs.reduce((a, n) => a + n.denom, 0);
    if (inSum !== outputs.reduce((a, r) => a + r.denom, 0)) throw new Error('inputs and outputs differ in value');
    const keys = this.checkInputs(inputs);
    const sigs = this.blindSign(outputs);
    for (const k of keys) this.spent.add(k);
    return sigs;
  }

  private checkInputs(inputs: Note[]): string[] {
    const keys = inputs.map((n) => `${n.denom}:${n.nonce}`);
    if (new Set(keys).size !== keys.length) throw new Error('same note twice');
    for (const n of inputs) {
      if (!this.verifyNote(n)) throw new Error('bad note signature');
      if (this.isSpent(n)) throw new Error('note already spent');
    }
    return keys;
  }

  /** Peg out: burn notes, release that much from the reserve. */
  redeem(inputs: Note[]): number {
    for (const k of this.checkInputs(inputs)) this.spent.add(k);
    const sum = inputs.reduce((a, n) => a + n.denom, 0);
    this.reserve -= sum;
    return sum;
  }
}

/** Split an amount into the federation's denominations, largest first. */
export function splitAmount(amount: number, denoms: number[]): number[] {
  const out: number[] = [];
  let left = amount;
  for (const d of [...denoms].sort((a, b) => b - a)) {
    while (left >= d) {
      out.push(d);
      left -= d;
    }
  }
  if (left !== 0) throw new Error(`amount ${amount} not expressible in denominations`);
  return out;
}

export class EcashWallet {
  notes: Note[] = [];
  constructor(readonly fed: Federation) {}

  balance(): number {
    return this.notes.reduce((a, n) => a + n.denom, 0);
  }

  /** Make blinded requests; keep the secrets locally to unblind later. */
  private blind(denoms: number[]) {
    return denoms.map((denom) => {
      const nonce = sha256Hex(bls12_381.utils.randomSecretKey());
      const r = randScalar();
      const blinded = noteMessage(denom, nonce).multiply(r).toHex();
      return { req: { denom, blinded }, nonce, r };
    });
  }

  private unblind(parts: ReturnType<EcashWallet['blind']>, sigs: string[]): Note[] {
    return parts.map((p, i) => ({ denom: p.req.denom, nonce: p.nonce, sig: G2.fromHex(sigs[i]!).multiply(Fr.inv(p.r)).toHex() }));
  }

  /** Peg in from the local chain balance. */
  mint(amount: number): void {
    const parts = this.blind(splitAmount(amount, this.fed.denoms));
    this.notes.push(...this.unblind(parts, this.fed.issue(amount, parts.map((p) => p.req))));
  }

  /** Receive notes from a payer: reissue them so the payer can't spend them again. */
  receive(notes: Note[]): void {
    const parts = this.blind(splitAmount(notes.reduce((a, n) => a + n.denom, 0), this.fed.denoms));
    this.notes.push(...this.unblind(parts, this.fed.reissue(notes, parts.map((p) => p.req))));
  }

  /** Pick notes worth exactly `amount`, making change through the federation if needed. */
  pay(amount: number): Note[] {
    if (amount > this.balance()) throw new Error('insufficient ecash');
    const exact = this.pick(amount);
    if (exact) return exact;
    // Swap everything into a payment-sized set plus change.
    const all = this.notes;
    const want = [...splitAmount(amount, this.fed.denoms), ...splitAmount(this.balance() - amount, this.fed.denoms)];
    const parts = this.blind(want);
    this.notes = this.unblind(parts, this.fed.reissue(all, parts.map((p) => p.req)));
    return this.pick(amount)!;
  }

  private pick(amount: number): Note[] | null {
    const chosen: Note[] = [];
    let left = amount;
    for (const n of [...this.notes].sort((a, b) => b.denom - a.denom)) {
      if (n.denom <= left) {
        chosen.push(n);
        left -= n.denom;
      }
    }
    if (left !== 0) return null;
    this.notes = this.notes.filter((n) => !chosen.includes(n));
    return chosen;
  }
}

export function noteDigest(n: Note): string {
  return sha256Hex(hexToBytes(n.sig));
}
