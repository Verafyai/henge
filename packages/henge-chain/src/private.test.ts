import { describe, expect, it } from 'vitest';
import { TEST_PARAMS, TEST_UNIT } from './chain';
import { MemberClient } from './client';
import { testKeys } from './crypto';
import { mockModel, ModelRegistry, PromptStore } from './model';
import {
  atRestKey,
  Batcher,
  decryptAtRest,
  DirectRelay,
  encryptAtRest,
  levelFor,
  open,
  openText,
  outputCommitment,
  PAD_BUCKETS,
  proveSpotCheck,
  RELATIONS,
  seal,
  sealText,
  ShieldedPool,
  ShieldedWallet,
  TrustedMockProver,
} from './private';
import { MockBondProgram } from './program';
import { replay, Sequencer } from './sequencer';

const enc = (s: string) => new TextEncoder().encode(s);

describe('Private mode encryption (HIP-0010, real crypto)', () => {
  it('seals to a member and only that member opens it', () => {
    const a = testKeys('alice');
    const b = testKeys('bob');
    const env = sealText(a.boxPubkey, 'prompt: upscale tile 12', 'job-1');
    expect(openText(a.boxSecretKey, env, 'job-1')).toBe('prompt: upscale tile 12');
    expect(() => open(b.boxSecretKey, env, 'job-1')).toThrow();
    expect(() => open(a.boxSecretKey, env, 'job-2')).toThrow();
    const tampered = { ...env, ct: env.ct.replace(/^../, env.ct.startsWith('00') ? '01' : '00') };
    expect(() => open(a.boxSecretKey, tampered, 'job-1')).toThrow();
  });

  it('encrypts at rest with a per-member key', () => {
    const k = atRestKey(testKeys('alice').boxSecretKey);
    const blob = encryptAtRest(k, 'output text', 'job-9/output');
    expect(blob).not.toContain('output');
    expect(decryptAtRest(k, blob, 'job-9/output')).toBe('output text');
    expect(() => decryptAtRest(atRestKey(testKeys('bob').boxSecretKey), blob, 'job-9/output')).toThrow();
  });

  it('pads to buckets so short and long messages look the same size', () => {
    const a = testKeys('alice');
    const short = sealText(a.boxPubkey, 'hi', '', true);
    const longer = sealText(a.boxPubkey, 'x'.repeat(200), '', true);
    expect(short.ct.length).toBe(longer.ct.length);
    expect(short.ct.length / 2).toBe(PAD_BUCKETS[0]! + 16);
    expect(openText(a.boxSecretKey, longer, '', true)).toBe('x'.repeat(200));
  });

  it('batches with cover traffic so every tick looks the same', () => {
    const relay = new DirectRelay();
    const b = new Batcher(relay, 4, ['m1', 'm2']);
    b.enqueue('m1', seal(testKeys('m1').boxPubkey, enc('real')));
    b.flush();
    b.flush();
    expect(b.sentReal).toBe(1);
    expect(b.sentCover).toBe(7);
  });

  it('per-agent override beats the Henge default', () => {
    const s = { henge: 'encrypted' as const, agents: { 'bot-7': 'shielded' as const }, obfuscateTraffic: true };
    expect(levelFor(s, 'bot-7')).toBe('shielded');
    expect(levelFor(s, 'm1')).toBe('encrypted');
  });
});

describe('shielded notes (HIP-0010, real note model, MOCK prover)', () => {
  const prover = TrustedMockProver.test();

  it('shield, private transfer, unshield; double spend fails', () => {
    const pool = new ShieldedPool(prover);
    const alice = new ShieldedWallet('alice-sk', prover);
    const bob = new ShieldedWallet('bob-sk', prover);
    const s1 = alice.shield(50);
    pool.apply(s1);
    alice.confirm(s1);
    const { payload, outNote } = alice.send(pool, bob.address, 20);
    pool.apply(payload);
    alice.confirm(payload);
    bob.accept(pool, outNote);
    expect(alice.balance()).toBe(30);
    expect(bob.balance()).toBe(20);
    expect(() => pool.apply(payload)).toThrow(/already spent/);
    const out = bob.unshield(pool, 20, 'bob');
    pool.apply(out);
    expect(pool.poolValue()).toBe(30);
    // Transfers reveal no amount or owner.
    expect(JSON.stringify(payload)).not.toMatch(/"value"|bob-sk|alice-sk/);
  });

  it('the mock prover refuses a bad witness and the verifier refuses a forged proof', () => {
    expect(() => prover.prove(RELATIONS.shield, { amount: 10, cm: 'cm-x' }, { note: { value: 9, owner: 'o', rho: 'r', r: 'r' } })).toThrow();
    const pool = new ShieldedPool(prover);
    const w = new ShieldedWallet('k', prover);
    const p = w.shield(5);
    const forged = { ...p, amount: 500 };
    expect(() => pool.apply(forged)).toThrow(/bad shield proof/);
  });

  it('ZK-attested spot check proves a match without showing the output', () => {
    const salt = 'salt-1';
    const cm = outputCommitment('the output', salt);
    const proof = proveSpotCheck(prover, 'job-1', cm, 'the output', salt);
    expect(prover.verify('spot_check', { jobId: 'job-1', outputCommitment: cm }, proof)).toBe(true);
    expect(JSON.stringify(proof)).not.toContain('the output');
    expect(() => proveSpotCheck(prover, 'job-1', cm, 'a different output', salt)).toThrow();
  });

  it('shielded txs run on the local chain, replay, and keep the pool value public', async () => {
    const params = { ...TEST_PARAMS, hengeId: 'test/private', zkVerifierKey: prover.pubkey };
    const program = new MockBondProgram(params.hengeId, 'host', 50);
    const seq = new Sequencer({ params, id: 'host', keys: testKeys('host'), program, models: new ModelRegistry().add(mockModel()), prompts: new PromptStore() });
    const host = new MemberClient('host', seq.opts.keys);
    const a = MemberClient.test('a');
    for (const c of [host, a]) {
      program.faucet(c.id, 100 * TEST_UNIT);
      program.deposit(c.id, c.id, 100 * TEST_UNIT);
      await seq.submit(c.join());
    }
    seq.produceBlock();
    const w = new ShieldedWallet('a-sk', prover);
    const sh = w.shield(40 * TEST_UNIT);
    await seq.submit(a.shielded(sh));
    expect(seq.produceBlock().results[0]).toEqual({ ok: true });
    w.confirm(sh);
    const other = new ShieldedWallet('b-sk', prover);
    const { payload } = w.send(seq.state.shielded, other.address, 15 * TEST_UNIT);
    await seq.submit(host.shielded(payload));
    const b = seq.produceBlock();
    expect(b.results[0]).toEqual({ ok: true });
    expect(b.events.find((e) => e.type === 'shielded')).toEqual({ type: 'shielded', op: 'transfer', publicAmount: null });
    expect(seq.state.members.a!.balance).toBe(60 * TEST_UNIT);
    expect(seq.state.shielded.shieldedIn - seq.state.shielded.shieldedOut).toBe(40 * TEST_UNIT);
    expect(replay(params, seq.blocks, seq.opts.keys.pubkey).ok).toBe(true);
  });
});
