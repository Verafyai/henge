/**
 * Types for the per-Henge local chain (HIP-0002). The chain records jobs, inference receipts,
 * stake, attestations, reputation and HIP votes. Prompts and outputs never go on chain: only
 * their hashes. Amounts are integers in base units of the bond asset (1 TEST = 1_000_000 units in
 * test mode; USDC uses 6 decimals, SOL uses 9).
 */

/** `sha256-<hex>` */
export type Digest = string;
/** A member id. Test mode: `tm-<n>`. Planned: an ed25519 public key in base58. */
export type MemberId = string;

export type BondAsset = 'TEST' | 'USDC' | 'SOL';

export interface ChainParams {
  /** The Henge this chain belongs to, `<publisher>/<slug>` from the .henge file. */
  hengeId: string;
  /** `test` uses test tokens, a mock anchor and test signatures. `live` is planned. */
  mode: 'test' | 'live';
  bondAsset: BondAsset;
  /** Smallest bond that lets a member take jobs and validate. */
  minBond: number;
  /** Most stake one operator may count toward committee selection (HIP-0006). */
  operatorStakeCap: number;
  /** Blocks a bond stays locked after an unbond request. */
  unbondCooldownBlocks: number;
  /** Fraction of jobs that get a spot-check rerun, in basis points (10_000 = every job). */
  spotCheckBps: number;
  /** Share of a slash paid to whoever proved the fraud, in basis points. The rest is burned. */
  reporterRewardBps: number;
  /** Slash for a faked receipt, in basis points of the member's bond. */
  slashFakedReceiptBps: number;
  /** Slash for double-signing, in basis points of the bond. */
  slashDoubleSignBps: number;
  /** Reputation lost per missed heartbeat. Downtime never slashes stake. */
  downtimeReputationPenalty: number;
  /** Blocks per epoch. Committee rotation and anchoring happen at epoch edges. */
  epochBlocks: number;
  /** 1: single sequencer (HIP-0002). 2: rotating committee with BLS finality (HIP-0006). */
  phase: 1 | 2;
  /** Committee size for phase 2, 21 to 31 (HIP-0006). A smaller pool seats everyone eligible. */
  committeeSize: number;
  /** Paid by the requester to the worker when the receipt lands. */
  jobFee: number;
  /** Epochs without an anchor before the Solana escape hatch opens (HIP-0004). */
  escapeAfterEpochs: number;
  /** Public key of the proof verifier for shielded txs (HIP-0010). Test mode: the trusted mock prover. */
  zkVerifierKey?: string;
}

interface TxBase {
  /** Sender. */
  from: MemberId;
  /** Per-sender counter, starts at 0. Stops replays. */
  nonce: number;
  /** ed25519 signature (hex) over the canonical tx without `sig`. */
  sig: string;
}

/**
 * Join carries the member's keys. `pubkey` is ed25519 (hex) and signs every tx. `blsPubkey` (G1,
 * hex) signs committee votes. `blsPop` is a BLS signature over `blsPubkey`, a proof of possession
 * that stops rogue-key attacks on aggregated votes.
 */
export interface JoinTx extends TxBase {
  type: 'join';
  operator: string;
  pubkey: string;
  blsPubkey: string;
  blsPop: string;
  /** Agent keys can run jobs and validate but never vote on HIPs (constitution). */
  agent?: boolean;
}
export interface LeaveTx extends TxBase { type: 'leave' }
export interface BondTx extends TxBase { type: 'bond'; amount: number }
export interface UnbondTx extends TxBase { type: 'unbond'; amount: number }
/** Move matured unbonding stake and free balance to `withdrawable`, claimable on Solana after the next anchor. */
export interface WithdrawTx extends TxBase { type: 'withdraw' }
/** A member's VRF output for the next epoch's committee draw (HIP-0006). */
export interface VrfTx extends TxBase { type: 'vrf'; epoch: number; proof: string; output: string }
export interface HeartbeatTx extends TxBase { type: 'heartbeat' }

/** A request for inference. `promptHash` only; the prompt itself is sent off chain to the worker. */
export interface JobTx extends TxBase {
  type: 'job';
  jobId: string;
  modelId: string;
  /** Model weights digest, so a rerun uses the exact same model. */
  modelDigest: Digest;
  promptHash: Digest;
  seed: number;
  maxTokens: number;
}

/** What a worker claims it produced. Hashes only. */
export interface InferenceReceipt {
  jobId: string;
  worker: MemberId;
  modelDigest: Digest;
  promptHash: Digest;
  seed: number;
  outputHash: Digest;
  tokens: number;
}

export interface ReceiptTx extends TxBase { type: 'receipt'; receipt: InferenceReceipt }

/** A spot-check verdict from a validator that reran the job. */
export interface AttestationTx extends TxBase {
  type: 'attest';
  jobId: string;
  /** Output hash the validator got on rerun. */
  rerunOutputHash: Digest;
  agrees: boolean;
}

export type FraudProof =
  | {
      kind: 'faked_receipt';
      receipt: InferenceReceipt;
      /** What an honest rerun with the same model, prompt hash and seed produces. */
      rerunOutputHash: Digest;
    }
  | {
      kind: 'double_sign';
      signer: MemberId;
      a: BlockHeader;
      b: BlockHeader;
    };

export interface FraudProofTx extends TxBase { type: 'fraud_proof'; proof: FraudProof }

/** A vote on a HIP (HIP-0001). Bots never vote: the client refuses to sign this for an agent key. */
export interface HipVoteTx extends TxBase { type: 'hip_vote'; hip: number; choice: 'yes' | 'no' | 'abstain' }

/**
 * A shielded pool operation (HIP-0010). `shield` moves `amount` from the sender's balance into a
 * note; `unshield` pays `amount` to `to`; `transfer` reveals only nullifiers and commitments.
 */
export interface ShieldedTx extends TxBase { type: 'shielded'; payload: import('./private').ShieldedPayload }

export type Tx =
  | JoinTx
  | LeaveTx
  | BondTx
  | UnbondTx
  | WithdrawTx
  | VrfTx
  | HeartbeatTx
  | JobTx
  | ReceiptTx
  | AttestationTx
  | FraudProofTx
  | HipVoteTx
  | ShieldedTx;

export type TxType = Tx['type'];

export interface BlockHeader {
  hengeId: string;
  height: number;
  epoch: number;
  prevHash: Digest;
  txRoot: Digest;
  /** Merkle root of the Solana deposits this block credits. */
  depositRoot: Digest;
  stateRoot: Digest;
  /** Logical time. The test chain uses the block height, so runs are reproducible. */
  time: number;
  proposer: MemberId;
  /** Proposer ed25519 signature (hex) over the canonical header without `sig`. */
  sig: string;
}

/**
 * Phase 2 finality (HIP-0006): committee members BLS-sign the block hash. One round when signers
 * hold at least 80% of committee stake (fast path), two rounds of at least 60% otherwise. The
 * aggregate signature verifies against the sum of the signers' BLS keys.
 */
export interface FinalityCert {
  height: number;
  blockHash: Digest;
  epoch: number;
  rounds: 1 | 2;
  signers: MemberId[];
  /** Aggregated BLS signature (G2, hex) over `finalityMessage(blockHash, round)` of the last round. */
  aggSig: string;
  /** For two-round finality: the first-round (notarize) signers and aggregate. */
  notarize?: { signers: MemberId[]; aggSig: string };
}

export interface Block {
  header: BlockHeader;
  hash: Digest;
  txs: Tx[];
  /** Solana deposits credited in this block, after its txs. */
  deposits: Array<{ member: MemberId; amount: number; ref: string }>;
  /** Fraud-proof rerun verdicts by tx index, so a replay is deterministic. Full verifiers rerun. */
  verdicts: Record<number, { fraud: boolean; reason: string; rerunOutputHash?: Digest }>;
  /** Outcome of each tx in order, so the UI and light clients can show rejections. */
  results: TxResult[];
  /** Events the state machine emitted while applying this block. */
  events: ChainEvent[];
  /** Committee finality certificate, once phase 2 is on and the committee has voted. */
  cert?: FinalityCert;
}

export type TxResult = { ok: true } | { ok: false; error: string };

export type ChainEvent =
  | { type: 'joined'; member: MemberId }
  | { type: 'left'; member: MemberId }
  | { type: 'bonded'; member: MemberId; amount: number }
  | { type: 'unbond_requested'; member: MemberId; amount: number; unlockHeight: number }
  | { type: 'withdrawn'; member: MemberId; amount: number }
  | { type: 'job_assigned'; jobId: string; worker: MemberId }
  | { type: 'receipt'; jobId: string; worker: MemberId; outputHash: Digest }
  | { type: 'spot_check'; jobId: string; validator: MemberId; agrees: boolean }
  | { type: 'slashed'; member: MemberId; amount: number; reason: FraudProof['kind']; reporter: MemberId; reporterReward: number }
  | { type: 'fraud_rejected'; reporter: MemberId; reason: string }
  | { type: 'reward'; member: MemberId; amount: number; reason: 'job' | 'spot_check' }
  | { type: 'reputation'; member: MemberId; delta: number; reason: string }
  | { type: 'committee'; epoch: number; members: MemberId[] }
  | { type: 'anchored'; epoch: number; height: number; stateRoot: Digest; anchorRef: string }
  | { type: 'finalized'; height: number; rounds: 1 | 2; signers: number; stakeBps: number }
  | { type: 'hip_vote'; hip: number; member: MemberId; choice: HipVoteTx['choice'] }
  | { type: 'deposit'; member: MemberId; amount: number; ref: string }
  | { type: 'withdraw_ready'; member: MemberId; amount: number }
  | { type: 'epoch'; epoch: number; seed: Digest }
  | { type: 'shielded'; op: 'shield' | 'transfer' | 'unshield'; publicAmount: number | null };

export interface MemberState {
  id: MemberId;
  operator: string;
  pubkey: string;
  blsPubkey: string;
  active: boolean;
  bonded: number;
  /** Stake waiting out the cooldown. */
  unbonding: Array<{ amount: number; unlockHeight: number }>;
  agent: boolean;
  /** Free balance (deposits bridged from Solana, job fees, rewards). */
  balance: number;
  /** Waiting to be claimed on Solana with a Merkle proof against an anchored members root. */
  withdrawable: number;
  /** VRF outputs by epoch. */
  vrf: Record<number, string>;
  /** 0 to 1000. Starts at 500. */
  reputation: number;
  nonce: number;
  lastHeartbeat: number;
  jobsDone: number;
  rewards: number;
  slashed: number;
}

export interface JobState {
  job: JobTx;
  worker: MemberId;
  assignedAt: number;
  receipt?: InferenceReceipt;
  attestations: Array<{ validator: MemberId; agrees: boolean }>;
  status: 'assigned' | 'done' | 'verified' | 'disputed' | 'slashed';
}

export interface ChainState {
  params: ChainParams;
  height: number;
  epoch: number;
  members: Record<MemberId, MemberState>;
  jobs: Record<string, JobState>;
  committee: MemberId[];
  hipVotes: Record<string, Record<MemberId, HipVoteTx['choice']>>;
  /** Total stake burned by slashing (the share not paid to reporters). */
  burned: number;
  /** Evidence already used, so one proof can't slash twice. */
  usedEvidence: Record<string, true>;
  /** Solana deposits already credited, by deposit ref. */
  creditedDeposits: Record<string, true>;
  /** Seed for the next committee draw: digest of the last epoch-edge block hash. */
  epochSeed: Digest;
  /** Shielded pool (HIP-0010). */
  shielded: import('./private').ShieldedState;
}

/** One anchored checkpoint: what the sequencer posts to Solana at each epoch edge (HIP-0002). */
export interface AnchorEntry {
  hengeId: string;
  epoch: number;
  height: number;
  blockHash: Digest;
  stateRoot: Digest;
  /** Merkle root over member leaves. The escape hatch proves a bond against it. */
  membersRoot: Digest;
  /** Digest of the batch: every block hash since the last anchor. */
  batchDigest: Digest;
  blockCount: number;
}

/**
 * Where checkpoints get anchored (HIP-0002). `MockSolanaAnchor` is the in-memory adapter used in
 * test mode. A Solana devnet adapter that posts a memo transaction is planned (HIP-0002 section 6).
 */
export interface Anchor {
  readonly name: string;
  post(entry: AnchorEntry): string;
  list(): Array<AnchorEntry & { ref: string }>;
}
