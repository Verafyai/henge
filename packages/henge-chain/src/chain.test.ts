import { describe, expect, it } from 'vitest';
import { MemberClient } from './client';
import { TEST_PARAMS, TEST_UNIT } from './chain';
import { verifyCert } from './committee';
import { testKeys } from './crypto';
import { mockGenerate, mockModel, ModelRegistry, outputHash, PromptStore } from './model';
import { MockBondProgram } from './program';
import { replay, Sequencer } from './sequencer';
import type { ChainParams, InferenceReceipt } from './types';

const T = TEST_UNIT;

function setup(over: Partial<ChainParams> = {}, n = 4) {
  const params: ChainParams = { ...TEST_PARAMS, hengeId: 'test/henge', ...over };
  const program = new MockBondProgram(params.hengeId, 'host', 5 * params.epochBlocks);
  const model = mockModel();
  const models = new ModelRegistry().add(model);
  const prompts = new PromptStore();
  const seq = new Sequencer({ params, id: 'host', keys: testKeys('host'), program, models, prompts });
  const host = new MemberClient('host', seq.opts.keys);
  const members = Array.from({ length: n }, (_, i) => MemberClient.test(`m${i}`));
  for (const c of [host, ...members]) seq.registerSigner(c.id, c.keys);
  return { params, program, model, models, prompts, seq, host, members };
}

async function bootstrap(s: ReturnType<typeof setup>, bond = 200 * T) {
  for (const c of [s.host, ...s.members]) {
    s.program.faucet(c.id, 1_000 * T);
    s.program.deposit(c.id, c.id, 500 * T);
    await s.seq.submit(c.join());
  }
  s.seq.produceBlock();
  s.seq.produceBlock();
  for (const c of [s.host, ...s.members]) await s.seq.submit(c.bond(bond));
  s.seq.produceBlock();
}

async function runJob(s: ReturnType<typeof setup>, requester: MemberClient, prompt: string, cheat = false) {
  const promptHash = s.prompts.put(prompt);
  const jobId = `job-${s.seq.state.height}-${requester.nonce}`;
  await s.seq.submit(requester.job({ jobId, modelId: s.model.id, modelDigest: s.model.digest, promptHash, seed: 7, maxTokens: 16 }));
  s.seq.produceBlock();
  const job = s.seq.state.jobs[jobId]!;
  const worker = [s.host, ...s.members].find((c) => c.id === job.worker)!;
  const out = cheat ? 'made up output' : mockGenerate(s.model.id, prompt, 7, 16).text;
  const receipt: InferenceReceipt = { jobId, worker: worker.id, modelDigest: s.model.digest, promptHash, seed: 7, outputHash: outputHash(out), tokens: 16 };
  await s.seq.submit(worker.receipt(receipt));
  s.seq.produceBlock();
  return { jobId, worker, receipt };
}

describe('local chain and single sequencer (HIP-0002)', () => {
  it('credits deposits, bonds, and replays to the same state roots', async () => {
    const s = setup();
    await bootstrap(s);
    const m = s.seq.state.members.m0!;
    expect(m.bonded).toBe(200 * T);
    expect(m.balance).toBe(300 * T);
    const r = replay(s.params, s.seq.blocks, s.seq.opts.keys.pubkey);
    expect(r.ok).toBe(true);
  });

  it('rejects bad signatures and replayed nonces', async () => {
    const s = setup();
    await bootstrap(s);
    const tx = s.members[0]!.bond(1 * T);
    const forged = { ...tx, amount: 2 * T };
    await s.seq.submit(forged);
    await s.seq.submit(tx);
    await s.seq.submit(tx);
    const b = s.seq.produceBlock();
    expect(b.results.map((r) => r.ok)).toEqual([false, true, false]);
  });

  it('replay catches a tampered block', async () => {
    const s = setup();
    await bootstrap(s);
    const blocks = structuredClone(s.seq.blocks);
    blocks.at(-1)!.txs.pop();
    const r = replay(s.params, blocks, s.seq.opts.keys.pubkey);
    expect(r.ok).toBe(false);
  });

  it('anchors a checkpoint every epoch', async () => {
    const s = setup();
    await bootstrap(s);
    while (s.seq.state.height < 20) s.seq.produceBlock();
    const a = s.program.list();
    expect(a.map((x) => x.height)).toEqual([10, 20]);
    expect(a[1]!.blockCount).toBe(10);
  });
});

describe('swarm validation and fraud proofs (HIP-0003)', () => {
  it('an honest receipt passes a spot check', async () => {
    const s = setup();
    await bootstrap(s);
    const { jobId, worker, receipt } = await runJob(s, s.members[0]!, 'texture pass 1');
    const v = [s.host, ...s.members].find((c) => c.id !== worker.id && c.id !== 'm0')!;
    await s.seq.submit(v.attest(jobId, receipt.outputHash, true));
    s.seq.produceBlock();
    expect(s.seq.state.jobs[jobId]!.status).toBe('verified');
  });

  it('a faked receipt is proven by rerun and slashed, reporter paid', async () => {
    const s = setup();
    await bootstrap(s);
    const { jobId, worker, receipt } = await runJob(s, s.members[0]!, 'quest dialogue 3', true);
    const reporter = [s.host, ...s.members].find((c) => c.id !== worker.id)!;
    const before = s.seq.state.members[reporter.id]!.balance;
    const honest = outputHash(mockGenerate(s.model.id, 'quest dialogue 3', 7, 16).text);
    const { verdict } = await s.seq.submit(reporter.fraud({ kind: 'faked_receipt', receipt, rerunOutputHash: honest }));
    expect(verdict?.fraud).toBe(true);
    const b = s.seq.produceBlock();
    expect(b.results[0]).toEqual({ ok: true });
    const w = s.seq.state.members[worker.id]!;
    expect(w.bonded).toBe(100 * T);
    expect(s.seq.state.members[reporter.id]!.balance - before).toBe(50 * T);
    expect(s.seq.state.burned).toBe(50 * T);
    expect(s.seq.state.jobs[jobId]!.status).toBe('slashed');
    // Same evidence twice does nothing.
    await s.seq.submit(reporter.fraud({ kind: 'faked_receipt', receipt, rerunOutputHash: honest }));
    expect(s.seq.produceBlock().results[0]!.ok).toBe(false);
    expect(replay(s.params, s.seq.blocks, s.seq.opts.keys.pubkey).ok).toBe(true);
  });

  it('a false accusation against an honest worker is rejected', async () => {
    const s = setup();
    await bootstrap(s);
    const { worker, receipt } = await runJob(s, s.members[0]!, 'balance sim');
    const liar = [s.host, ...s.members].find((c) => c.id !== worker.id)!;
    const { verdict } = await s.seq.submit(liar.fraud({ kind: 'faked_receipt', receipt, rerunOutputHash: 'sha256-00' }));
    expect(verdict?.fraud).toBe(false);
    expect(s.seq.produceBlock().results[0]!.ok).toBe(false);
    expect(s.seq.state.members[worker.id]!.slashed).toBe(0);
  });

  it('a sequencer double-sign is slashed', async () => {
    const s = setup();
    await bootstrap(s);
    const forged = s.seq.equivocate();
    const reporter = s.members[1]!;
    await s.seq.submit(reporter.fraud({ kind: 'double_sign', signer: 'host', a: s.seq.head!.header, b: forged }));
    const b = s.seq.produceBlock();
    expect(b.results[0]).toEqual({ ok: true });
    expect(s.seq.state.members.host!.bonded).toBe(0);
  });
});

describe('bonding and slashing on the bond program (HIP-0004)', () => {
  it('unbond waits out the cooldown, then claims on Solana with a Merkle proof', async () => {
    const s = setup();
    await bootstrap(s);
    const m = s.members[2]!;
    await s.seq.submit(m.unbond(200 * T));
    s.seq.produceBlock();
    await s.seq.submit(m.withdraw());
    expect(s.seq.produceBlock().results[0]!.ok).toBe(true);
    // Only the free balance was ready; the unbonded stake is still cooling down.
    expect(s.seq.state.members.m2!.withdrawable).toBe(300 * T);
    while (s.seq.state.height < 20) s.seq.produceBlock();
    await s.seq.submit(m.withdraw());
    s.seq.produceBlock();
    expect(s.seq.state.members.m2!.withdrawable).toBe(500 * T);
    while (s.seq.state.height % 10) s.seq.produceBlock();
    const { leaf, proof } = s.seq.proofFor('m2');
    const wallet = s.program.wallets.get('m2')!;
    expect(s.program.claim(leaf, proof, 'm2')).toBe(500 * T);
    expect(s.program.wallets.get('m2')).toBe(wallet + 500 * T);
    expect(() => s.program.claim(leaf, proof, 'm2')).toThrow(/nothing to claim/);
    const bad = { ...leaf, withdrawable: leaf.withdrawable + 1 };
    expect(() => s.program.claim(bad, proof, 'm2')).toThrow(/does not verify/);
  });

  it('escape hatch opens when the sequencer stops anchoring', async () => {
    const s = setup();
    await bootstrap(s);
    while (s.seq.state.height < 10) s.seq.produceBlock();
    const { leaf, proof } = s.seq.proofFor('m1');
    expect(() => s.program.escapeWithdraw(leaf, proof, 'm1')).toThrow(/closed/);
    s.seq.haltAnchoring = true;
    for (let i = 0; i < 60; i++) s.seq.produceBlock();
    expect(s.program.escapeOpen()).toBe(true);
    expect(s.program.escapeWithdraw(leaf, proof, 'm1')).toBe(500 * T);
  });

  it('slashing reaches stake still in cooldown', async () => {
    const s = setup();
    await bootstrap(s);
    const { worker, receipt } = await runJob(s, s.members[0]!, 'p', true);
    await s.seq.submit(worker.unbond(200 * T));
    s.seq.produceBlock();
    const reporter = [s.host, ...s.members].find((c) => c.id !== worker.id)!;
    await s.seq.submit(reporter.fraud({ kind: 'faked_receipt', receipt, rerunOutputHash: 'x' }));
    s.seq.produceBlock();
    expect(s.seq.state.members[worker.id]!.unbonding[0]!.amount).toBe(100 * T);
  });

  it('agents can bond and validate but never vote', async () => {
    const s = setup();
    const bot = MemberClient.test('bot1', 'op-bot', true);
    s.members.push(bot);
    await bootstrap(s);
    expect(s.seq.state.members.bot1!.bonded).toBe(200 * T);
    await s.seq.submit(bot.vote(2, 'yes'));
    await s.seq.submit(s.members[0]!.vote(2, 'yes'));
    const b = s.seq.produceBlock();
    expect(b.results[0]).toEqual({ ok: false, error: 'bots never vote' });
    expect(s.seq.state.hipVotes['2']).toEqual({ m0: 'yes' });
  });
});

describe('committee rotation and BLS finality (HIP-0006)', () => {
  it('draws 21 of 26 bonded members by VRF, caps operator stake, and finalizes', async () => {
    const s = setup({ phase: 2 }, 25);
    await bootstrap(s);
    const all = [s.host, ...s.members];
    const voters = () => all.map((c) => ({ id: c.id, blsSecretKey: c.keys.blsSecretKey, online: true }));
    for (const c of all) await s.seq.submit(c.vrf(s.seq.state.epoch + 1, s.seq.state.epochSeed));
    while (s.seq.state.height < 10) s.seq.produceBlock(voters());
    expect(s.seq.state.committee).toHaveLength(21);
    const b = s.seq.produceBlock(voters());
    expect(b.cert?.rounds).toBe(1);
    expect(verifyCert(s.seq.state, b.cert!).ok).toBe(true);
    // Forging a signer set fails.
    const forged = { ...b.cert!, signers: b.cert!.signers.slice(1) };
    expect(verifyCert(s.seq.state, forged).ok).toBe(false);
  });

  it('falls back to two rounds when only 60 to 80 percent is online, and none under 60', async () => {
    const s = setup({ phase: 2 }, 25);
    await bootstrap(s);
    const all = [s.host, ...s.members];
    for (const c of all) await s.seq.submit(c.vrf(1, s.seq.state.epochSeed));
    while (s.seq.state.height < 10) s.seq.produceBlock();
    const seat = s.seq.state.committee;
    const v = (k: number) => all.map((c) => ({ id: c.id, blsSecretKey: c.keys.blsSecretKey, online: seat.indexOf(c.id) >= 0 && seat.indexOf(c.id) < k }));
    const two = s.seq.produceBlock(v(15));
    expect(two.cert?.rounds).toBe(2);
    expect(verifyCert(s.seq.state, two.cert!).ok).toBe(true);
    expect(s.seq.produceBlock(v(10)).cert).toBeUndefined();
  });
});
