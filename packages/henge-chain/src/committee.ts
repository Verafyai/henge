/**
 * Phase 2 committee (HIP-0006): a VRF draw of 21 to 31 members from the bonded pool each epoch,
 * stake-weighted with a per-operator cap, and BLS-aggregated finality in one or two rounds
 * (Alpenglow Votor-style: 80% of committee stake finalizes in one round; otherwise 60% notarize
 * and 60% finalize).
 */
import { aggregateSigs, blsVote, verifyAggregateVote } from './crypto';
import { sha256Hex } from './hash';
import type { ChainState, Digest, FinalityCert, MemberId, MemberState } from './types';

export const COMMITTEE_MIN = 21;
export const COMMITTEE_MAX = 31;
export const FAST_FINAL_BPS = 8000;
export const SLOW_FINAL_BPS = 6000;

export function eligible(m: MemberState, minBond: number): boolean {
  return m.active && m.bonded >= minBond;
}

/** Stake each member counts with, after the operator cap. */
export function cappedWeights(members: MemberState[], cap: number): Map<MemberId, number> {
  const byOp = new Map<string, number>();
  for (const m of members) byOp.set(m.operator, (byOp.get(m.operator) ?? 0) + m.bonded);
  const out = new Map<MemberId, number>();
  for (const m of members) {
    const opTotal = byOp.get(m.operator)!;
    out.set(m.id, opTotal > cap ? Math.floor((m.bonded * cap) / opTotal) : m.bonded);
  }
  return out;
}

/**
 * Weighted draw without replacement (Efraimidis-Spirakis): each member's key is u^(1/w) with u from
 * its VRF output. Highest keys win. Deterministic for a given seed and set of VRF outputs.
 */
export function drawCommittee(state: ChainState, epoch: number): MemberId[] {
  const pool = Object.values(state.members).filter((m) => eligible(m, state.params.minBond) && m.vrf[epoch]);
  const weights = cappedWeights(pool, state.params.operatorStakeCap);
  const size = Math.min(clampSize(state.params.committeeSize), pool.length);
  const scored = pool
    .map((m) => {
      const u = (parseInt(m.vrf[epoch]!.slice(0, 13), 16) + 1) / (2 ** 52 + 1);
      const w = Math.max(1, weights.get(m.id)!);
      return { id: m.id, key: Math.log(u) / w };
    })
    .sort((a, b) => b.key - a.key || (a.id < b.id ? -1 : 1));
  return scored.slice(0, size).map((s) => s.id);
}

export function clampSize(n: number): number {
  return Math.max(COMMITTEE_MIN, Math.min(COMMITTEE_MAX, n));
}

/**
 * Block proposer for this height. The seat is `H(epochSeed | leader | height) mod |committee|`.
 * The committee and seed are the ones in force at the start of the block, before an epoch edge.
 * An empty committee means phase 1: the single sequencer still proposes. View change, when the
 * scheduled leader is offline, is not built: the scheduled seat signs.
 */
export function scheduledLeader(committee: readonly MemberId[], epochSeed: string, height: number): MemberId | null {
  if (committee.length === 0) return null;
  const n = Number.parseInt(sha256Hex(`${epochSeed}|leader|${height}`).slice(0, 8), 16);
  return committee[n % committee.length] ?? null;
}

function stakeBps(state: ChainState, committee: MemberId[], signers: MemberId[]): number {
  const w = cappedWeights(committee.map((id) => state.members[id]!).filter(Boolean), state.params.operatorStakeCap);
  const total = [...w.values()].reduce((a, b) => a + b, 0);
  if (total === 0) return 0;
  const signed = [...new Set(signers)].filter((id) => w.has(id)).reduce((a, id) => a + w.get(id)!, 0);
  return Math.floor((signed * 10_000) / total);
}

export interface Voter {
  id: MemberId;
  blsSecretKey: Uint8Array;
  /** False models an offline or withholding member. */
  online: boolean;
}

/** Collect committee votes and build a certificate. Returns null if the committee can't reach 60%. */
export function finalize(state: ChainState, blockHash: Digest, height: number, voters: Voter[]): FinalityCert | null {
  const committee = state.committee;
  const seat = new Set(committee);
  const online = voters.filter((v) => v.online && seat.has(v.id));
  const signers = online.map((v) => v.id);
  const bps = stakeBps(state, committee, signers);
  if (bps >= FAST_FINAL_BPS) {
    return { height, blockHash, epoch: state.epoch, rounds: 1, signers, aggSig: aggregateSigs(online.map((v) => blsVote(blockHash, 1, v.blsSecretKey))) };
  }
  if (bps >= SLOW_FINAL_BPS) {
    const notarize = { signers, aggSig: aggregateSigs(online.map((v) => blsVote(blockHash, 1, v.blsSecretKey))) };
    return { height, blockHash, epoch: state.epoch, rounds: 2, signers, aggSig: aggregateSigs(online.map((v) => blsVote(blockHash, 2, v.blsSecretKey))), notarize };
  }
  return null;
}

/** Check a certificate: signers sit on the committee, hold enough stake, and the BLS aggregate verifies. */
export function verifyCert(state: ChainState, cert: FinalityCert, committee: MemberId[] = state.committee): { ok: boolean; reason?: string; stakeBps: number } {
  const seat = new Set(committee);
  if (cert.signers.some((s) => !seat.has(s))) return { ok: false, reason: 'signer not on committee', stakeBps: 0 };
  if (new Set(cert.signers).size !== cert.signers.length) return { ok: false, reason: 'duplicate signer', stakeBps: 0 };
  const bps = stakeBps(state, committee, cert.signers);
  const need = cert.rounds === 1 ? FAST_FINAL_BPS : SLOW_FINAL_BPS;
  if (bps < need) return { ok: false, reason: `signers hold ${bps} bps, need ${need}`, stakeBps: bps };
  const keys = (ids: MemberId[]) => ids.map((id) => state.members[id]!.blsPubkey);
  if (!verifyAggregateVote(cert.aggSig, cert.blockHash, cert.rounds, keys(cert.signers))) return { ok: false, reason: 'bad aggregate signature', stakeBps: bps };
  if (cert.rounds === 2) {
    if (!cert.notarize) return { ok: false, reason: 'missing notarize round', stakeBps: bps };
    if (stakeBps(state, committee, cert.notarize.signers) < SLOW_FINAL_BPS) return { ok: false, reason: 'notarize round under 60%', stakeBps: bps };
    if (!verifyAggregateVote(cert.notarize.aggSig, cert.blockHash, 1, keys(cert.notarize.signers))) return { ok: false, reason: 'bad notarize signature', stakeBps: bps };
  }
  return { ok: true, stakeBps: bps };
}
