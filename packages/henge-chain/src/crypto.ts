/**
 * Keys and signatures for the local chain. All real cryptography from the audited @noble libraries:
 * - ed25519 signs transactions and block headers.
 * - BLS12-381 (long signatures: keys in G1, signatures in G2) signs committee votes, which
 *   aggregate into one finality certificate (HIP-0006).
 * - The committee draw uses an ed25519 signature over the epoch seed as a verifiable random value.
 *   ed25519 signing is deterministic, so the output is unique per key and seed and anyone can check
 *   it with the public key. This is a VRF-style construction, not RFC 9381 ECVRF; swapping in ECVRF
 *   is tracked in HIP-0006 as planned.
 *
 * Test mode derives keys from a name so every test swarm run is reproducible. Never use
 * `testKeys` for real stake.
 */
import { bls12_381 } from '@noble/curves/bls12-381.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { bytesToHex, canonicalJson, hexToBytes, sha256Bytes, sha256Hex, utf8 } from './hash';

const bls = bls12_381.longSignatures;

export interface KeyPair {
  /** ed25519 secret key, 32 bytes. Never leaves the member's box. */
  secretKey: Uint8Array;
  pubkey: string;
  /** BLS secret key, 32 bytes. */
  blsSecretKey: Uint8Array;
  blsPubkey: string;
  /** x25519 key for Private mode encryption (HIP-0010). */
  boxSecretKey: Uint8Array;
  boxPubkey: string;
}

function blsSecretFrom(seed: Uint8Array): Uint8Array {
  // Reduce a 32-byte hash into a valid non-zero scalar.
  const order = bls12_381.fields.Fr.ORDER;
  let n = BigInt(`0x${bytesToHex(seed)}`) % order;
  if (n === 0n) n = 1n;
  return hexToBytes(n.toString(16).padStart(64, '0'));
}

/** Deterministic keys for test mode only. */
export function testKeys(name: string): KeyPair {
  const secretKey = sha256Bytes(`henge-test-ed25519|${name}`);
  const blsSecretKey = blsSecretFrom(sha256Bytes(`henge-test-bls|${name}`));
  const boxSecretKey = sha256Bytes(`henge-test-x25519|${name}`);
  return {
    secretKey,
    pubkey: bytesToHex(ed25519.getPublicKey(secretKey)),
    blsSecretKey,
    blsPubkey: bls.getPublicKey(blsSecretKey).toHex(),
    boxSecretKey,
    boxPubkey: bytesToHex(x25519.getPublicKey(boxSecretKey)),
  };
}

/** Fresh random keys. */
export function randomKeys(): KeyPair {
  const secretKey = ed25519.utils.randomSecretKey();
  const blsSecretKey = bls12_381.utils.randomSecretKey();
  const boxSecretKey = x25519.utils.randomSecretKey();
  return {
    secretKey,
    pubkey: bytesToHex(ed25519.getPublicKey(secretKey)),
    blsSecretKey,
    blsPubkey: bls.getPublicKey(blsSecretKey).toHex(),
    boxSecretKey,
    boxPubkey: bytesToHex(x25519.getPublicKey(boxSecretKey)),
  };
}

/** Sign the canonical JSON of `body` (which must not contain `sig`). */
export function signBody(body: object, secretKey: Uint8Array): string {
  return bytesToHex(ed25519.sign(utf8(canonicalJson(body)), secretKey));
}

export function verifyBody(body: object, sig: string, pubkey: string): boolean {
  try {
    return ed25519.verify(hexToBytes(sig), utf8(canonicalJson(body)), hexToBytes(pubkey));
  } catch {
    return false;
  }
}

/** Strip `sig` and return the rest, for signing and verifying. */
export function unsigned<T extends { sig: string }>(x: T): Omit<T, 'sig'> {
  const { sig: _sig, ...rest } = x;
  return rest;
}

// ---- BLS ----

const POP_DST = 'HENGE-BLS-POP-V1';
const VOTE_DST = 'HENGE-BLS-VOTE-V1';

/** Proof of possession: BLS signature over the member's own BLS public key. */
export function blsPop(k: KeyPair): string {
  return bls.sign(bls.hash(hexToBytes(k.blsPubkey), POP_DST), k.blsSecretKey).toHex();
}

export function verifyBlsPop(blsPubkey: string, pop: string): boolean {
  try {
    return bls.verify(hexToBytes(pop), bls.hash(hexToBytes(blsPubkey), POP_DST), hexToBytes(blsPubkey));
  } catch {
    return false;
  }
}

export function finalityMessage(blockHash: string, round: 1 | 2): Uint8Array {
  return utf8(`henge-final|${round}|${blockHash}`);
}

export function blsVote(blockHash: string, round: 1 | 2, blsSecretKey: Uint8Array): string {
  return bls.sign(bls.hash(finalityMessage(blockHash, round), VOTE_DST), blsSecretKey).toHex();
}

export function aggregateSigs(sigs: string[]): string {
  return bls.aggregateSignatures(sigs.map(hexToBytes)).toHex();
}

/** Verify an aggregated vote against the signers' BLS keys (each already PoP-checked at join). */
export function verifyAggregateVote(aggSig: string, blockHash: string, round: 1 | 2, blsPubkeys: string[]): boolean {
  if (blsPubkeys.length === 0) return false;
  try {
    const apk = bls.aggregatePublicKeys(blsPubkeys.map(hexToBytes));
    return bls.verify(hexToBytes(aggSig), bls.hash(finalityMessage(blockHash, round), VOTE_DST), apk);
  } catch {
    return false;
  }
}

// ---- VRF-style draw ----

export function vrfProve(epochSeed: string, secretKey: Uint8Array): { proof: string; output: string } {
  const proof = bytesToHex(ed25519.sign(utf8(`henge-vrf|${epochSeed}`), secretKey));
  return { proof, output: sha256Hex(proof) };
}

export function vrfVerify(epochSeed: string, pubkey: string, proof: string, output: string): boolean {
  try {
    return ed25519.verify(hexToBytes(proof), utf8(`henge-vrf|${epochSeed}`), hexToBytes(pubkey)) && sha256Hex(proof) === output;
  } catch {
    return false;
  }
}
