/**
 * Test Swarm (HIP-0008): a local swarm of simulated members and agents on a test chain with test
 * tokens. No real funds, no network, no Solana RPC. Everything below runs the real chain code:
 * real signatures, real state roots, real fraud proofs and slashing, real BLS finality, real
 * ecash blind signatures and real Private mode encryption. The model is the deterministic mock
 * unless a local model is passed in. The ZK prover is the trusted mock (see private.ts).
 *
 * The same class runs in Node (`pnpm henge:testswarm`) and in the browser (the Test Swarm view).
 */
import { TEST_PARAMS, TEST_UNIT } from './chain';
import { MemberClient } from './client';
import { COMMITTEE_MAX, COMMITTEE_MIN } from './committee';
import { testKeys } from './crypto';
import { EcashWallet, Federation } from './ecash';
import { rerunForCheck } from './fraud';
import { sha256Hex } from './hash';
import { mockGenerate, mockModel, ModelRegistry, outputHash, PromptStore, type Model } from './model';
import { Batcher, DirectRelay, openText, sealText, ShieldedWallet, TrustedMockProver, type PrivacyLevel } from './private';
import { MockBondProgram } from './program';
import { Sequencer } from './sequencer';
import type { Block, ChainEvent, ChainParams, InferenceReceipt, Tx } from './types';

import { HENGE_HENGE } from './default-henge';

export const HENGE_HENGE_ID = HENGE_HENGE.id;

export interface TestSwarmOptions {
  /** Human members besides the host. Default 5. */
  members?: number;
  /** Bonded agent members. Default 2. */
  agents?: number;
  hengeId?: string;
  seed?: number;
  phase?: 1 | 2;
  privacy?: PrivacyLevel;
  ecash?: boolean;
  /** Jobs submitted per tick in auto mode. */
  jobsPerTick?: number;
  /** Optional local model. Falls back to the deterministic mock. */
  model?: Model;
  params?: Partial<ChainParams>;
}

export interface SimMember {
  id: string;
  client: MemberClient;
  agent: boolean;
  online: boolean;
  /** When true, this member's next receipts are faked. */
  cheater: boolean;
  ecash?: EcashWallet;
  shielded?: ShieldedWallet;
}

export interface TxView {
  type: Tx['type'];
  from: string;
  ok: boolean;
  error?: string;
  /** Short human label. Redacted when private. */
  label: string;
  lock: 'none' | 'encrypted' | 'shielded';
}

export interface BlockView {
  height: number;
  hash: string;
  prevHash: string;
  stateRoot: string;
  proposer: string;
  epoch: number;
  txs: TxView[];
  deposits: number;
  anchored?: string;
  cert?: { rounds: 1 | 2; signers: number; stakeBps: number };
  slashes: number;
  frauds: number;
  shielded: number;
  producedAt: number;
  buildMs: number;
}

export interface SwarmLogEntry {
  height: number;
  kind: 'bond' | 'slash' | 'fraud' | 'job' | 'check' | 'anchor' | 'committee' | 'ecash' | 'private' | 'member' | 'info' | 'hip';
  text: string;
}

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const T = TEST_UNIT;
const PROMPTS = ['upscale texture tile', 'draft quest dialogue', 'run balance sim', 'write unit test', 'summarize patch notes', 'review asset license', 'tag screenshots', 'translate item names'];

export class TestSwarm {
  readonly params: ChainParams;
  readonly program: MockBondProgram;
  readonly models = new ModelRegistry();
  readonly prompts = new PromptStore();
  readonly seq: Sequencer;
  readonly host: SimMember;
  readonly members = new Map<string, SimMember>();
  readonly model: Model;
  readonly prover = TrustedMockProver.test();
  readonly fed: Federation;
  readonly relay = new DirectRelay();
  readonly batcher: Batcher;
  readonly log: SwarmLogEntry[] = [];
  readonly views: BlockView[] = [];
  privacy: PrivacyLevel;
  ecashOn: boolean;
  auto = true;
  jobsPerTick: number;
  private rand: () => number;
  private counter = 0;
  private pendingCheats = new Set<string>();
  /** First bond waits until the member's Solana deposit is credited. */
  private pendingBonds = new Map<string, number>();
  private doubleSignNext = false;
  private lastBlockAt = 0;
  stats = { jobs: 0, receipts: 0, checks: 0, checksPassed: 0, slashes: 0, slashed: 0, frauds: 0, ecashPayments: 0, ecashVolume: 0, sealedBytes: 0, shieldedTxs: 0, finalizedBlocks: 0, lastFinalityRounds: 0 as 0 | 1 | 2 };

  constructor(opts: TestSwarmOptions = {}) {
    const hengeId = opts.hengeId ?? HENGE_HENGE_ID;
    this.rand = rng(opts.seed ?? 7);
    this.privacy = opts.privacy ?? 'off';
    this.ecashOn = opts.ecash ?? true;
    this.jobsPerTick = opts.jobsPerTick ?? 1;
    this.params = { ...TEST_PARAMS, hengeId, phase: opts.phase ?? 2, zkVerifierKey: this.prover.pubkey, ...opts.params };
    this.program = new MockBondProgram(hengeId, 'host', this.params.escapeAfterEpochs * this.params.epochBlocks);
    this.model = opts.model ?? mockModel();
    this.models.add(this.model);
    this.seq = new Sequencer({ params: this.params, id: 'host', keys: testKeys('test-swarm/host'), program: this.program, models: this.models, prompts: this.prompts });
    this.host = { id: 'host', client: new MemberClient('host', this.seq.opts.keys, 'host'), agent: false, online: true, cheater: false };
    this.fed = new Federation(5, 3, [1, 2, 4, 8, 16, 32, 64, 128, 256]);
    this.batcher = new Batcher(this.relay, 8, []);
    this.addRaw(this.host);
    for (let i = 1; i <= (opts.members ?? 5); i++) this.addMember(false);
    for (let i = 1; i <= (opts.agents ?? 2); i++) this.addMember(true);
  }

  private note(kind: SwarmLogEntry['kind'], text: string) {
    this.log.push({ height: this.seq.state.height, kind, text });
    if (this.log.length > 400) this.log.splice(0, this.log.length - 400);
  }

  private addRaw(m: SimMember) {
    this.members.set(m.id, m);
    this.seq.registerSigner(m.id, m.client.keys);
    this.program.faucet(m.id, 1_000 * T);
    this.program.deposit(m.id, m.id, 600 * T);
    void this.seq.submit(m.client.join());
    this.pendingBonds.set(m.id, this.params.minBond * 2);
    m.ecash = new EcashWallet(this.fed);
    m.shielded = new ShieldedWallet(`sk-${m.id}`, this.prover);
    this.batcher.coverTargets.push(m.id);
  }

  /** Add a member. Agents bond and validate like anyone else but can't vote. */
  addMember(agent = false): string {
    const n = [...this.members.values()].filter((m) => m.agent === agent && m.id !== 'host').length + 1;
    const id = agent ? `agent-${n}` : `member-${n}`;
    if (this.members.has(id)) return this.addMember(agent);
    const client = MemberClient.test(id, agent ? `op-agents` : `op-${id}`, agent);
    this.addRaw({ id, client, agent, online: true, cheater: false });
    this.note('member', `${id} joined${agent ? ' (agent)' : ''} and bonded ${(this.params.minBond * 2) / T} TEST`);
    return id;
  }

  /**
   * Right after a block the mempool is empty, so every client's nonce can be set from the chain.
   * A new member's first bond goes in once its Solana deposit has been credited.
   */
  private afterBlock() {
    for (const m of this.members.values()) {
      const s = this.seq.state.members[m.id];
      if (s) m.client.nonce = s.nonce;
    }
    for (const [id, amount] of this.pendingBonds) {
      const m = this.members.get(id);
      if (m && (this.seq.state.members[id]?.balance ?? 0) >= amount) {
        void this.seq.submit(m.client.bond(amount));
        this.pendingBonds.delete(id);
      }
    }
  }

  removeMember(id: string): void {
    const m = this.members.get(id);
    if (!m || id === 'host') return;
    void this.seq.submit(m.client.leave());
    m.online = false;
    this.note('member', `${id} left; bond enters the ${this.params.unbondCooldownBlocks}-block cooldown`);
  }

  setOnline(id: string, online: boolean): void {
    const m = this.members.get(id);
    if (m) m.online = online;
  }

  bond(id: string, amountTest: number): void {
    const m = this.members.get(id);
    if (!m) return;
    void this.seq.submit(m.client.bond(Math.round(amountTest * T)));
    this.note('bond', `${id} bonds ${amountTest} TEST`);
  }

  unbond(id: string, amountTest: number): void {
    const m = this.members.get(id);
    if (!m) return;
    void this.seq.submit(m.client.unbond(Math.round(amountTest * T)));
    this.note('bond', `${id} requests unbond of ${amountTest} TEST`);
  }

  /** Queue a withdraw of matured unbonding stake and the free TEST balance. */
  withdraw(id: string): void {
    const m = this.members.get(id);
    if (!m) return;
    void this.seq.submit(m.client.withdraw());
    this.note('bond', `${id} requests withdraw`);
  }

  /** Arm a cheat: this member fakes its next receipt. A validator will catch it. */
  cheat(id: string): void {
    const m = this.members.get(id);
    if (!m) return;
    m.cheater = true;
    this.pendingCheats.add(id);
    this.note('fraud', `cheat armed: ${id} will fake its next receipt`);
  }

  /** Arm a sequencer double-sign. A member reports it and the host's bond is slashed. */
  cheatDoubleSign(): void {
    this.doubleSignNext = true;
    this.note('fraud', 'cheat armed: the sequencer will sign two headers at one height');
  }

  setPrivacy(level: PrivacyLevel): void {
    this.privacy = level;
    this.note('private', `Private mode: ${level}`);
  }

  setPhase(phase: 1 | 2): void {
    this.params.phase = phase;
    this.seq.state.params.phase = phase;
    if (phase === 1) this.seq.state.committee = [];
    this.note('committee', phase === 2 ? 'Phase 2 on: committee rotation and BLS finality from the next epoch' : 'Phase 1: single sequencer');
  }

  vote(hip: number, choice: 'yes' | 'no' | 'abstain'): void {
    for (const m of this.members.values()) if (m.online) void this.seq.submit(m.client.vote(hip, choice));
    this.note('hip', `every online member votes ${choice} on HIP-${String(hip).padStart(4, '0')} (agents are refused)`);
  }

  /** Submit one job. Returns its id. */
  async submitJob(prompt?: string, from?: string): Promise<string | null> {
    const pool = [...this.members.values()].filter((m) => m.online && this.seq.state.members[m.id]?.active);
    const req = from ? this.members.get(from) : pool[Math.floor(this.rand() * pool.length)];
    if (!req) return null;
    const text = prompt ?? `${PROMPTS[Math.floor(this.rand() * PROMPTS.length)]} #${++this.counter}`;
    const promptHash = this.prompts.put(text);
    const jobId = `job-${this.counter}-${sha256Hex(text).slice(0, 6)}`;
    await this.seq.submit(req.client.job({ jobId, modelId: this.model.id, modelDigest: this.model.digest, promptHash, seed: this.counter, maxTokens: 16 }));
    this.stats.jobs++;
    return jobId;
  }

  private async work(b: Block) {
    for (const e of b.events) {
      if (e.type !== 'job_assigned') continue;
      const j = this.seq.state.jobs[e.jobId]!;
      const w = this.members.get(j.worker);
      if (!w || !w.online) continue;
      const prompt = this.prompts.get(j.job.promptHash)!;
      const requester = this.members.get(j.job.from)!;
      if (this.privacy !== 'off') {
        // Prompt sealed to the worker, output sealed back to the requester. Real encryption.
        const env = sealText(w.client.keys.boxPubkey, prompt, j.job.jobId, true);
        this.stats.sealedBytes += env.ct.length / 2;
        if (openText(w.client.keys.boxSecretKey, env, j.job.jobId, true) !== prompt) throw new Error('seal round trip failed');
        this.batcher.enqueue(w.id, env);
      }
      const honest = (await this.model.run(prompt, j.job.seed, j.job.maxTokens)).text;
      const out = w.cheater ? `fake output from ${w.id}` : honest;
      if (this.privacy !== 'off') {
        const env = sealText(requester.client.keys.boxPubkey, out, j.job.jobId, true);
        this.stats.sealedBytes += env.ct.length / 2;
        this.batcher.enqueue(requester.id, env);
      }
      const receipt: InferenceReceipt = { jobId: j.job.jobId, worker: w.id, modelDigest: j.job.modelDigest, promptHash: j.job.promptHash, seed: j.job.seed, outputHash: outputHash(out), tokens: j.job.maxTokens };
      await this.seq.submit(w.client.receipt(receipt));
      if (w.cheater) this.pendingCheats.add(`job:${j.job.jobId}`);
      if (this.ecashOn && requester.ecash && requester.id !== w.id) {
        try {
          if (requester.ecash.balance() < 3) requester.ecash.mint(64);
          w.ecash!.receive(requester.ecash.pay(3));
          this.stats.ecashPayments++;
          this.stats.ecashVolume += 3;
        } catch (err) {
          this.note('ecash', `ecash payment failed: ${(err as Error).message}`);
        }
      }
    }
  }

  private async validate(b: Block) {
    for (const e of b.events) {
      if (e.type !== 'receipt') continue;
      const j = this.seq.state.jobs[e.jobId]!;
      const forced = this.pendingCheats.has(`job:${e.jobId}`);
      if (!forced && this.rand() * 10_000 >= this.params.spotCheckBps) continue;
      const validators = [...this.members.values()].filter((m) => m.online && m.id !== j.worker && (this.seq.state.members[m.id]?.bonded ?? 0) >= this.params.minBond);
      const v = validators[Math.floor(this.rand() * validators.length)];
      if (!v) continue;
      const prompt = this.prompts.get(j.job.promptHash)!;
      let checker = v;
      let pass = await rerunForCheck(this.model, prompt, j.job.seed, j.job.maxTokens);
      if (pass.status === 'escalate') {
        const second = validators.find((m) => m.id !== v.id);
        this.note('check', `${v.id} reruns disagree on ${e.jobId}; escalating to a second validator`);
        if (!second) {
          this.note('check', `no second validator for ${e.jobId}; no slash`);
          continue;
        }
        pass = await rerunForCheck(this.model, prompt, j.job.seed, j.job.maxTokens);
        if (pass.status === 'escalate') {
          this.note('check', `${second.id} second validator is also noisy on ${e.jobId}; no slash`);
          continue;
        }
        checker = second;
      }
      const rerun = pass.outputHash;
      const agrees = rerun === j.receipt!.outputHash;
      await this.seq.submit(checker.client.attest(e.jobId, rerun, agrees));
      this.stats.checks++;
      if (agrees) this.stats.checksPassed++;
      this.note('check', `${checker.id}${checker.agent ? ' (agent)' : ''} reran ${e.jobId}: ${agrees ? 'match' : 'MISMATCH'}`);
      if (!agrees) {
        const { verdict } = await this.seq.submit(checker.client.fraud({ kind: 'faked_receipt', receipt: j.receipt!, rerunOutputHash: rerun }));
        this.stats.frauds++;
        this.note('fraud', `${checker.id} posts a fraud proof against ${j.worker}: verifier says ${verdict?.fraud ? 'fraud' : 'no fraud'}`);
        this.pendingCheats.delete(`job:${e.jobId}`);
        const w = this.members.get(j.worker);
        if (w) w.cheater = false;
      }
    }
  }

  private async vrfs() {
    const st = this.seq.state;
    if (this.params.phase !== 2) return;
    if (st.height % this.params.epochBlocks !== this.params.epochBlocks - 3) return;
    for (const m of this.members.values()) if (m.online && st.members[m.id]?.active) await this.seq.submit(m.client.vrf(st.epoch + 1, st.epochSeed));
  }

  private async shieldedTraffic() {
    if (this.privacy !== 'shielded' || this.rand() > 0.35) return;
    const online = [...this.members.values()].filter((m) => m.online && (this.seq.state.members[m.id]?.balance ?? 0) > 20 * T);
    const a = online[Math.floor(this.rand() * online.length)];
    if (!a?.shielded) return;
    const sw = a.shielded;
    if (sw.balance() < 5 * T) {
      const p = sw.shield(10 * T);
      await this.seq.submit(a.client.shielded(p));
      sw.confirm(p);
    } else {
      const to = online.find((m) => m !== a);
      if (!to?.shielded) return;
      const { payload, outNote } = sw.send(this.seq.state.shielded, to.shielded.address, 2 * T);
      await this.seq.submit(this.host.client.shielded(payload));
      sw.confirm(payload);
      to.shielded.notes.push(outNote);
    }
  }

  private viewOf(b: Block, buildMs: number): BlockView {
    const lockFor = (tx: Tx): TxView['lock'] => {
      if (tx.type === 'shielded') return 'shielded';
      if (this.privacy !== 'off' && (tx.type === 'job' || tx.type === 'receipt' || tx.type === 'attest')) return 'encrypted';
      return 'none';
    };
    const label = (tx: Tx): string => {
      switch (tx.type) {
        case 'join':
          return `join ${tx.agent ? 'agent' : 'member'}`;
        case 'bond':
        case 'unbond':
          return `${tx.type} ${tx.amount / T} TEST`;
        case 'job':
          return this.privacy === 'off' ? `job ${tx.jobId}` : 'job (sealed payload)';
        case 'receipt':
          return this.privacy === 'off' ? `receipt ${tx.receipt.jobId}` : 'receipt (hash only)';
        case 'attest':
          return `spot check ${tx.agrees ? 'pass' : 'FAIL'}`;
        case 'fraud_proof':
          return `fraud proof: ${tx.proof.kind}`;
        case 'shielded':
          return tx.payload.op === 'transfer' ? 'shielded transfer' : `${tx.payload.op} (amount public)`;
        case 'hip_vote':
          return `vote HIP-${String(tx.hip).padStart(4, '0')}`;
        default:
          return tx.type;
      }
    };
    const slashes = b.events.filter((e) => e.type === 'slashed').length;
    const fin = b.events.find((e): e is Extract<ChainEvent, { type: 'finalized' }> => e.type === 'finalized');
    const anch = b.events.find((e): e is Extract<ChainEvent, { type: 'anchored' }> => e.type === 'anchored');
    return {
      height: b.header.height,
      hash: b.hash,
      prevHash: b.header.prevHash,
      stateRoot: b.header.stateRoot,
      proposer: b.header.proposer,
      epoch: b.header.epoch,
      txs: b.txs.map((tx, i) => {
        const r = b.results[i]!;
        const lock = lockFor(tx);
        return { type: tx.type, from: lock === 'shielded' && tx.type === 'shielded' && tx.payload.op === 'transfer' ? 'shielded' : tx.from, ok: r.ok, ...(r.ok ? {} : { error: r.error }), label: label(tx), lock };
      }),
      deposits: b.deposits.length,
      ...(anch ? { anchored: anch.anchorRef } : {}),
      ...(fin ? { cert: { rounds: fin.rounds, signers: fin.signers, stakeBps: fin.stakeBps } } : {}),
      slashes,
      frauds: b.txs.filter((t) => t.type === 'fraud_proof').length,
      shielded: b.txs.filter((t) => t.type === 'shielded').length,
      producedAt: Date.now(),
      buildMs,
    };
  }

  /** One step: members work and validate, then the sequencer makes a block. */
  async tick(): Promise<BlockView> {
    const st = this.seq.state;
    for (const m of this.members.values()) {
      if (!m.online || !st.members[m.id]?.active) continue;
      if (this.rand() < 0.3) await this.seq.submit(m.client.heartbeat());
    }
    if (this.auto) for (let i = 0; i < this.jobsPerTick; i++) await this.submitJob();
    await this.vrfs();
    await this.shieldedTraffic();
    if (this.doubleSignNext && this.seq.head) {
      this.doubleSignNext = false;
      const signer = this.seq.head.header.proposer;
      const forged = this.seq.equivocate();
      const reporter = [...this.members.values()].find((m) => m.id !== signer && m.online)!;
      await this.seq.submit(reporter.client.fraud({ kind: 'double_sign', signer, a: this.seq.head.header, b: forged }));
      this.stats.frauds++;
      this.note('fraud', `${reporter.id} posts a double-sign proof against ${signer}`);
    }
    const voters = [...this.members.values()].map((m) => ({ id: m.id, blsSecretKey: m.client.keys.blsSecretKey, online: m.online }));
    const t0 = Date.now();
    const b = this.seq.produceBlock(voters);
    const buildMs = Date.now() - t0;
    if (this.privacy !== 'off') this.batcher.flush();
    this.afterBlock();
    for (const e of b.events) this.describe(e);
    await this.work(b);
    await this.validate(b);
    const v = this.viewOf(b, buildMs);
    this.views.push(v);
    if (this.views.length > 60) this.views.shift();
    this.lastBlockAt = Date.now();
    return v;
  }

  private describe(e: ChainEvent) {
    switch (e.type) {
      case 'slashed':
        this.stats.slashes++;
        this.stats.slashed += e.amount;
        this.note('slash', `${e.member} slashed ${e.amount / T} TEST for ${e.reason}; ${e.reporter} earns ${e.reporterReward / T} TEST`);
        break;
      case 'anchored':
        this.note('anchor', `epoch ${e.epoch} checkpoint posted to mock Solana at height ${e.height} (${e.anchorRef})`);
        break;
      case 'committee':
        this.note('committee', `epoch ${e.epoch} committee drawn by VRF: ${e.members.length} seats`);
        break;
      case 'finalized':
        this.stats.finalizedBlocks++;
        this.stats.lastFinalityRounds = e.rounds;
        break;
      case 'receipt':
        this.stats.receipts++;
        break;
      case 'shielded':
        this.stats.shieldedTxs++;
        break;
      case 'unbond_requested':
        this.note('bond', `${e.member} unbonding ${e.amount / T} TEST, unlocks at height ${e.unlockHeight}`);
        break;
      case 'withdraw_ready':
        this.note('bond', `${e.member} can withdraw ${e.amount / T} TEST`);
        break;
      default:
        break;
    }
  }

  /** Everything the UI needs, as plain JSON. */
  snapshot() {
    const st = this.seq.state;
    const anchors = this.program.list();
    const lastAnchor = anchors.at(-1);
    const bonded = Object.values(st.members).reduce((a, m) => a + m.bonded, 0);
    const times = this.views.slice(-10).map((v) => v.buildMs);
    return {
      mode: 'TEST' as const,
      hengeId: this.params.hengeId,
      phase: this.params.phase,
      privacy: this.privacy,
      ecash: this.ecashOn,
      model: { id: this.model.id, deterministic: this.model.deterministic },
      metrics: {
        height: st.height,
        epoch: st.epoch,
        pending: this.seq.pending(),
        anchorLag: lastAnchor ? st.height - lastAnchor.height : st.height,
        anchors: anchors.length,
        bondedTest: bonded / T,
        burnedTest: st.burned / T,
        members: Object.values(st.members).filter((m) => m.active).length,
        agents: Object.values(st.members).filter((m) => m.active && m.agent).length,
        committee: st.committee.length,
        committeeRange: [COMMITTEE_MIN, COMMITTEE_MAX],
        avgBlockBuildMs: times.length ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0,
        passRateBps: this.stats.checks ? Math.round((this.stats.checksPassed * 10_000) / this.stats.checks) : null,
        ...this.stats,
        slashedTest: this.stats.slashed / T,
        ecashReserve: this.fed.reserve,
        shieldedPoolTest: (st.shielded.shieldedIn - st.shielded.shieldedOut) / T,
        shieldedNotes: st.shielded.commitments.length,
        coverMessages: this.batcher.sentCover,
        escapeOpen: this.program.escapeOpen(),
      },
      members: [...this.members.values()].map((m) => {
        const s = st.members[m.id];
        return {
          id: m.id,
          agent: m.agent,
          online: m.online,
          active: s?.active ?? false,
          cheater: m.cheater,
          bondedTest: (s?.bonded ?? 0) / T,
          unbondingTest: (s?.unbonding.reduce((a, u) => a + u.amount, 0) ?? 0) / T,
          unlockHeight: s?.unbonding[0]?.unlockHeight ?? null,
          balanceTest: (s?.balance ?? 0) / T,
          withdrawableTest: (s?.withdrawable ?? 0) / T,
          reputation: s?.reputation ?? 0,
          rewardsTest: (s?.rewards ?? 0) / T,
          slashedTest: (s?.slashed ?? 0) / T,
          jobsDone: s?.jobsDone ?? 0,
          onCommittee: st.committee.includes(m.id),
          ecash: m.ecash?.balance() ?? 0,
        };
      }),
      blocks: this.views.slice(-30),
      log: this.log.slice(-80),
      hipVotes: st.hipVotes,
      lastBlockAt: this.lastBlockAt,
    };
  }
}

export type SwarmSnapshot = ReturnType<TestSwarm['snapshot']>;

/** Re-exported for the mock model's direct use in tests. */
export { mockGenerate };
