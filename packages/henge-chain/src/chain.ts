/**
 * The local chain state machine (HIP-0002). Pure and deterministic: the same blocks always give
 * the same state, so any member can replay the chain and check the sequencer's state roots.
 */
import { drawCommittee } from './committee';
import { unsigned, verifyBlsPop, verifyBody, vrfVerify } from './crypto';
import { checkFraudProofStatic, type FraudVerdict } from './fraud';
import { digest, merkleRoot } from './hash';
import { applyShielded, emptyShielded, mockVerifier } from './private';
import type { ChainEvent, ChainParams, ChainState, Digest, MemberState, Tx, TxResult } from './types';

export const TEST_UNIT = 1_000_000;

/** Example test-mode parameters. Every value is a test default, not a recommendation for real stake. */
export const TEST_PARAMS: Omit<ChainParams, 'hengeId'> = {
  mode: 'test',
  bondAsset: 'TEST',
  minBond: 100 * TEST_UNIT,
  operatorStakeCap: 1_000 * TEST_UNIT,
  unbondCooldownBlocks: 10,
  spotCheckBps: 2_500,
  reporterRewardBps: 5_000,
  slashFakedReceiptBps: 5_000,
  slashDoubleSignBps: 10_000,
  downtimeReputationPenalty: 10,
  epochBlocks: 10,
  phase: 1,
  committeeSize: 21,
  jobFee: 1 * TEST_UNIT,
  escapeAfterEpochs: 3,
};

export function initState(params: ChainParams): ChainState {
  return {
    params,
    height: 0,
    epoch: 0,
    members: {},
    jobs: {},
    committee: [],
    hipVotes: {},
    burned: 0,
    usedEvidence: {},
    creditedDeposits: {},
    epochSeed: digest({ genesis: params.hengeId }),
    shielded: emptyShielded(),
  };
}

/** What a member leaf commits to. The Solana program checks claims against these fields. */
export interface MemberLeaf {
  id: string;
  pubkey: string;
  bonded: number;
  unbonding: number;
  balance: number;
  withdrawable: number;
}

export function leafFields(m: MemberState): MemberLeaf {
  return { id: m.id, pubkey: m.pubkey, bonded: m.bonded, unbonding: m.unbonding.reduce((a, u) => a + u.amount, 0), balance: m.balance, withdrawable: m.withdrawable };
}

export function leafDigest(l: MemberLeaf): Digest {
  return digest({ leaf: 'henge-member-v1', ...l });
}

export function memberLeaf(m: MemberState): Digest {
  return leafDigest(leafFields(m));
}

export function memberIdsSorted(state: ChainState): string[] {
  return Object.keys(state.members).sort();
}

export function membersRoot(state: ChainState): Digest {
  return merkleRoot(memberIdsSorted(state).map((id) => memberLeaf(state.members[id]!)));
}

export function stateRoot(state: ChainState): Digest {
  const jobs = Object.keys(state.jobs)
    .sort()
    .map((k) => {
      const j = state.jobs[k]!;
      return digest({ id: k, worker: j.worker, status: j.status, out: j.receipt?.outputHash ?? null, att: j.attestations });
    });
  return digest({
    hengeId: state.params.hengeId,
    height: state.height,
    epoch: state.epoch,
    members: membersRoot(state),
    jobs: merkleRoot(jobs),
    committee: state.committee,
    hipVotes: state.hipVotes,
    burned: state.burned,
    shielded: { root: merkleRoot(state.shielded.commitments), nullifiers: Object.keys(state.shielded.nullifiers).sort(), in: state.shielded.shieldedIn, out: state.shielded.shieldedOut },
    reputation: memberIdsSorted(state).map((id) => [id, state.members[id]!.reputation]),
  });
}

/** Pick a worker for a job: bonded, active, not the requester, chosen by the job id and block seed. */
export function assignWorker(state: ChainState, jobId: string, requester: string, seed: string): string | null {
  const pool = memberIdsSorted(state).filter((id) => {
    const m = state.members[id]!;
    return m.active && m.bonded >= state.params.minBond && id !== requester;
  });
  if (!pool.length) return null;
  const h = digest({ jobId, seed });
  return pool[parseInt(h.slice(7, 15), 16) % pool.length]!;
}

export interface ApplyContext {
  /** Prev block hash, used as the worker-assignment seed. */
  seed: string;
  /** Verdicts for fraud proofs, from `verifyFraudProof`, keyed by tx index in the block. */
  verdicts?: Record<number, FraudVerdict>;
  index: number;
}

function fail(error: string): { result: TxResult; events: ChainEvent[] } {
  return { result: { ok: false, error }, events: [] };
}

function rep(m: MemberState, delta: number, reason: string, events: ChainEvent[]) {
  const next = Math.max(0, Math.min(1000, m.reputation + delta));
  if (next !== m.reputation) events.push({ type: 'reputation', member: m.id, delta: next - m.reputation, reason });
  m.reputation = next;
}

/** Apply one tx in place. Returns its result and events. A failed tx changes nothing. */
export function applyTx(state: ChainState, tx: Tx, ctx: ApplyContext): { result: TxResult; events: ChainEvent[] } {
  const p = state.params;
  const events: ChainEvent[] = [];
  let m = state.members[tx.from];

  if (tx.type === 'join') {
    if (m?.active) return fail('already a member');
    if (m && m.pubkey !== tx.pubkey) return fail('member id taken');
    if (!verifyBody(unsigned(tx), tx.sig, tx.pubkey)) return fail('bad signature');
    if (tx.nonce !== (m?.nonce ?? 0)) return fail('bad nonce');
    if (!verifyBlsPop(tx.blsPubkey, tx.blsPop)) return fail('bad BLS proof of possession');
    if (m) {
      m.active = true;
      m.nonce++;
      m.lastHeartbeat = state.height;
    } else {
      state.members[tx.from] = {
        id: tx.from,
        operator: tx.operator,
        pubkey: tx.pubkey,
        blsPubkey: tx.blsPubkey,
        agent: tx.agent ?? false,
        active: true,
        bonded: 0,
        unbonding: [],
        balance: 0,
        withdrawable: 0,
        vrf: {},
        reputation: 500,
        nonce: 1,
        lastHeartbeat: state.height,
        jobsDone: 0,
        rewards: 0,
        slashed: 0,
      };
    }
    events.push({ type: 'joined', member: tx.from });
    return { result: { ok: true }, events };
  }

  if (!m) return fail('unknown member');
  if (!verifyBody(unsigned(tx), tx.sig, m.pubkey)) return fail('bad signature');
  if (tx.nonce !== m.nonce) return fail(`bad nonce: want ${m.nonce}`);

  switch (tx.type) {
    case 'leave': {
      if (!m.active) return fail('not active');
      m.active = false;
      if (m.bonded > 0) {
        m.unbonding.push({ amount: m.bonded, unlockHeight: state.height + p.unbondCooldownBlocks });
        events.push({ type: 'unbond_requested', member: m.id, amount: m.bonded, unlockHeight: state.height + p.unbondCooldownBlocks });
        m.bonded = 0;
      }
      events.push({ type: 'left', member: m.id });
      break;
    }
    case 'bond': {
      if (!m.active) return fail('not active');
      if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) return fail('bad amount');
      if (tx.amount > m.balance) return fail('insufficient balance');
      m.balance -= tx.amount;
      m.bonded += tx.amount;
      events.push({ type: 'bonded', member: m.id, amount: tx.amount });
      break;
    }
    case 'unbond': {
      if (!Number.isSafeInteger(tx.amount) || tx.amount <= 0) return fail('bad amount');
      if (tx.amount > m.bonded) return fail('more than bonded');
      m.bonded -= tx.amount;
      const unlockHeight = state.height + p.unbondCooldownBlocks;
      m.unbonding.push({ amount: tx.amount, unlockHeight });
      events.push({ type: 'unbond_requested', member: m.id, amount: tx.amount, unlockHeight });
      break;
    }
    case 'withdraw': {
      const matured = m.unbonding.filter((u) => u.unlockHeight <= state.height);
      const amount = matured.reduce((a, u) => a + u.amount, 0) + m.balance;
      if (amount === 0) return fail('nothing to withdraw');
      m.unbonding = m.unbonding.filter((u) => u.unlockHeight > state.height);
      m.balance = 0;
      m.withdrawable += amount;
      events.push({ type: 'withdraw_ready', member: m.id, amount });
      break;
    }
    case 'heartbeat': {
      m.lastHeartbeat = state.height;
      rep(m, 1, 'heartbeat', events);
      break;
    }
    case 'vrf': {
      if (tx.epoch !== state.epoch + 1) return fail('vrf for wrong epoch');
      if (!vrfVerify(state.epochSeed, m.pubkey, tx.proof, tx.output)) return fail('bad vrf proof');
      m.vrf[tx.epoch] = tx.output;
      break;
    }
    case 'job': {
      if (state.jobs[tx.jobId]) return fail('duplicate job id');
      if (m.balance < p.jobFee) return fail('requester cannot pay the job fee');
      const worker = assignWorker(state, tx.jobId, m.id, ctx.seed);
      if (!worker) return fail('no bonded worker');
      m.balance -= p.jobFee;
      state.jobs[tx.jobId] = { job: tx, worker, assignedAt: state.height, attestations: [], status: 'assigned' };
      events.push({ type: 'job_assigned', jobId: tx.jobId, worker });
      break;
    }
    case 'receipt': {
      const r = tx.receipt;
      const j = state.jobs[r.jobId];
      if (!j) return fail('unknown job');
      if (j.status !== 'assigned') return fail('job already has a receipt');
      if (j.worker !== m.id || r.worker !== m.id) return fail('not the assigned worker');
      if (r.modelDigest !== j.job.modelDigest || r.promptHash !== j.job.promptHash || r.seed !== j.job.seed) return fail('receipt does not match job');
      j.receipt = r;
      j.status = 'done';
      m.jobsDone++;
      m.balance += p.jobFee;
      m.rewards += p.jobFee;
      events.push({ type: 'receipt', jobId: r.jobId, worker: m.id, outputHash: r.outputHash });
      events.push({ type: 'reward', member: m.id, amount: p.jobFee, reason: 'job' });
      break;
    }
    case 'attest': {
      const j = state.jobs[tx.jobId];
      if (!j?.receipt) return fail('job has no receipt');
      if (j.worker === m.id) return fail('worker cannot check its own job');
      if (!m.active || m.bonded < p.minBond) return fail('validator not bonded');
      if (j.attestations.some((a) => a.validator === m!.id)) return fail('already attested');
      const agrees = tx.rerunOutputHash === j.receipt.outputHash;
      if (agrees !== tx.agrees) return fail('attestation verdict does not match hashes');
      j.attestations.push({ validator: m.id, agrees });
      const w = state.members[j.worker]!;
      if (agrees) {
        if (j.status === 'done') j.status = 'verified';
        rep(w, 2, 'spot check passed', events);
        rep(m, 1, 'spot check run', events);
      } else if (j.status !== 'slashed') {
        j.status = 'disputed';
      }
      events.push({ type: 'spot_check', jobId: tx.jobId, validator: m.id, agrees });
      break;
    }
    case 'fraud_proof': {
      const stat = checkFraudProofStatic(state, tx.proof);
      if (!stat.ok) {
        return { result: { ok: false, error: stat.reason }, events: [] };
      }
      if (state.usedEvidence[stat.evidenceKey]) return fail('evidence already used');
      if (tx.proof.kind === 'faked_receipt') {
        const v = ctx.verdicts?.[ctx.index];
        if (!v) return fail('no rerun verdict from the verifier');
        if (!v.fraud) return fail(`rerun does not show fraud: ${v.reason}`);
      }
      const offender = state.members[stat.offender]!;
      if (offender.id === m.id) return fail('cannot report yourself');
      const bps = tx.proof.kind === 'faked_receipt' ? p.slashFakedReceiptBps : p.slashDoubleSignBps;
      // Slash bonded stake first, then stake still in cooldown. That is why the cooldown exists.
      let toSlash = Math.floor(((offender.bonded + offender.unbonding.reduce((a, u) => a + u.amount, 0)) * bps) / 10_000);
      const amount = toSlash;
      const fromBond = Math.min(offender.bonded, toSlash);
      offender.bonded -= fromBond;
      toSlash -= fromBond;
      for (const u of offender.unbonding) {
        const take = Math.min(u.amount, toSlash);
        u.amount -= take;
        toSlash -= take;
      }
      offender.unbonding = offender.unbonding.filter((u) => u.amount > 0);
      offender.slashed += amount;
      const reward = Math.floor((amount * p.reporterRewardBps) / 10_000);
      m.balance += reward;
      m.rewards += reward;
      state.burned += amount - reward;
      state.usedEvidence[stat.evidenceKey] = true;
      rep(offender, -200, `slashed: ${tx.proof.kind}`, events);
      if (tx.proof.kind === 'faked_receipt') state.jobs[tx.proof.receipt.jobId]!.status = 'slashed';
      events.push({ type: 'slashed', member: offender.id, amount, reason: tx.proof.kind, reporter: m.id, reporterReward: reward });
      break;
    }
    case 'shielded': {
      const pl = tx.payload;
      if (!p.zkVerifierKey) return fail('private mode is off for this Henge');
      if (pl.op === 'shield' && m.balance < pl.amount) return fail('insufficient balance to shield');
      if (pl.op === 'unshield' && !state.members[pl.to]) return fail('unknown unshield recipient');
      const next = structuredClone(state.shielded);
      try {
        applyShielded(next, pl, mockVerifier(p.zkVerifierKey));
      } catch (e) {
        return fail((e as Error).message);
      }
      state.shielded = next;
      if (pl.op === 'shield') m.balance -= pl.amount;
      if (pl.op === 'unshield') state.members[pl.to]!.balance += pl.amount;
      events.push({ type: 'shielded', op: pl.op, publicAmount: pl.op === 'transfer' ? null : pl.amount });
      break;
    }
    case 'hip_vote': {
      if (!m.active) return fail('not active');
      if (m.agent) return fail('bots never vote');
      if (!Number.isSafeInteger(tx.hip) || tx.hip < 1) return fail('bad HIP number');
      (state.hipVotes[String(tx.hip)] ??= {})[m.id] = tx.choice;
      events.push({ type: 'hip_vote', hip: tx.hip, member: m.id, choice: tx.choice });
      break;
    }
  }
  m = state.members[tx.from]!;
  m.nonce++;
  return { result: { ok: true }, events };
}

/** Credit a Solana deposit to a member's balance (the L1 to L2 bridge). Idempotent by `ref`. */
export function creditDeposit(state: ChainState, member: string, amount: number, ref: string): ChainEvent | null {
  const m = state.members[member];
  if (!m || state.creditedDeposits[ref]) return null;
  m.balance += amount;
  state.creditedDeposits[ref] = true;
  return { type: 'deposit', member, amount, ref };
}

/** Epoch edge: downtime reputation, committee rotation. Called by the block producer. */
export function epochEdge(state: ChainState, blockHash: Digest): ChainEvent[] {
  const events: ChainEvent[] = [];
  const p = state.params;
  for (const id of memberIdsSorted(state)) {
    const m = state.members[id]!;
    if (m.active && state.height - m.lastHeartbeat > p.epochBlocks) rep(m, -p.downtimeReputationPenalty, 'missed heartbeats', events);
  }
  state.epoch++;
  if (p.phase === 2) {
    state.committee = drawCommittee(state, state.epoch);
    events.push({ type: 'committee', epoch: state.epoch, members: state.committee });
  }
  state.epochSeed = digest({ epoch: state.epoch, blockHash });
  for (const m of Object.values(state.members)) for (const e of Object.keys(m.vrf)) if (Number(e) < state.epoch) delete m.vrf[Number(e)];
  events.push({ type: 'epoch', epoch: state.epoch, seed: state.epochSeed });
  return events;
}
