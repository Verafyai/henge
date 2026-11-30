/**
 * Feldman verifiable secret sharing for the ecash mint (HIP-0005).
 *
 * Each party picks its own polynomial and publishes commitments. Shares are checked against
 * those commitments. The mint public key is the sum of the constant-term commitments.
 * Nobody stores the joint secret. This is not a trusted dealer.
 *
 * Parties here exchange messages inside one test process. There is no host-to-host consensus.
 */
import { bls12_381 } from '@noble/curves/bls12-381.js';
import { bytesToHex } from './hash';

const Fr = bls12_381.fields.Fr;
const G1 = bls12_381.G1.Point;

function randScalar(): bigint {
  return BigInt(`0x${bytesToHex(bls12_381.utils.randomSecretKey())}`) % Fr.ORDER || 1n;
}

function evalPoly(coeffs: bigint[], x: number): bigint {
  let y = 0n;
  let xp = 1n;
  const X = BigInt(x);
  for (const c of coeffs) {
    y = Fr.add(y, Fr.mul(c, xp));
    xp = Fr.mul(xp, X);
  }
  return y;
}

/** Lagrange coefficient at zero for index `i` among `set`. Same formula the mint uses to combine shares. */
export function lagrangeAtZero(i: number, set: number[]): bigint {
  let num = 1n;
  let den = 1n;
  for (const j of set) {
    if (j === i) continue;
    num = Fr.mul(num, Fr.neg(BigInt(j)));
    den = Fr.mul(den, Fr.sub(BigInt(i), BigInt(j)));
  }
  return Fr.mul(num, Fr.inv(den));
}

/** True when `share` for party `index` matches the sender's Feldman commitments. */
export function verifyFeldmanShare(index: number, share: bigint, commitments: string[]): boolean {
  let expect = G1.ZERO;
  let xp = 1n;
  const X = BigInt(index);
  for (const hex of commitments) {
    expect = expect.add(G1.fromHex(hex).multiply(xp));
    xp = Fr.mul(xp, X);
  }
  return expect.toHex() === G1.BASE.multiply(share).toHex();
}

export interface DkgResult {
  /** Joint mint public key (G1 hex). The joint secret scalar is not returned. */
  publicKey: string;
  /** Shamir share per party index (1..n). */
  shares: Map<number, bigint>;
}

/**
 * n-of-n parties, threshold t. Each party deals a degree t-1 polynomial, checks the shares it
 * receives, and keeps only the sum. Polynomials are dropped before this returns.
 */
export function feldmanDkg(n: number, t: number): DkgResult {
  if (t < 1 || t > n) throw new Error('bad threshold');
  const dealt = Array.from({ length: n }, (_, i) => {
    const coeffs = Array.from({ length: t }, randScalar);
    return { index: i + 1, coeffs, commitments: coeffs.map((c) => G1.BASE.multiply(c).toHex()) };
  });
  const shares = new Map<number, bigint>();
  for (const receiver of dealt) {
    let sum = 0n;
    for (const sender of dealt) {
      const share = evalPoly(sender.coeffs, receiver.index);
      if (!verifyFeldmanShare(receiver.index, share, sender.commitments)) throw new Error(`party ${receiver.index} rejected a share from ${sender.index}`);
      sum = Fr.add(sum, share);
    }
    shares.set(receiver.index, sum);
  }
  let pk = G1.ZERO;
  for (const p of dealt) pk = pk.add(G1.fromHex(p.commitments[0]!));
  return { publicKey: pk.toHex(), shares };
}

/**
 * Rebuild the public key from a full set of shares. This assembles the secret in the caller.
 * The mint does not call it. Tests use it to prove the shares match the published key.
 */
/** Assembles the joint secret. The mint does not call this. */
export function jointSecretFromShares(shares: { index: number; share: bigint }[]): bigint {
  const set = shares.map((s) => s.index);
  let secret = 0n;
  for (const s of shares) secret = Fr.add(secret, Fr.mul(s.share, lagrangeAtZero(s.index, set)));
  return secret;
}

export function publicKeyFromShares(shares: { index: number; share: bigint }[]): string {
  return G1.BASE.multiply(jointSecretFromShares(shares)).toHex();
}
