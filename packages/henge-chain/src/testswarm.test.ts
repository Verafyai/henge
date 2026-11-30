import { describe, expect, it } from 'vitest';
import { runCommand } from './commands';
import { scheduledLeader } from './committee';
import { scriptedModel } from './model';
import { replay } from './sequencer';
import { HENGE_HENGE_ID, TestSwarm } from './testswarm';

async function ticks(s: TestSwarm, n: number) {
  for (let i = 0; i < n; i++) await s.tick();
}

describe('Test Swarm (HIP-0008)', () => {
  it('starts 5 members, 2 bonded agents and a host on the Henge Henge test chain', async () => {
    const s = new TestSwarm();
    await ticks(s, 3);
    const snap = s.snapshot();
    expect(snap.mode).toBe('TEST');
    expect(snap.hengeId).toBe(HENGE_HENGE_ID);
    expect(snap.members).toHaveLength(8);
    expect(snap.members.filter((m) => m.agent && m.bondedTest === 200)).toHaveLength(2);
    expect(snap.blocks.every((b) => b.txs.every((t) => t.ok))).toBe(true);
  });

  it('catches an armed cheat with a spot check, fraud proof and slash', async () => {
    const s = new TestSwarm({ seed: 3 });
    await ticks(s, 3);
    s.cheat('member-2');
    await ticks(s, 12);
    const m = s.snapshot().members.find((x) => x.id === 'member-2')!;
    expect(m.slashedTest).toBeGreaterThan(0);
    expect(s.log.some((l) => l.kind === 'slash' && l.text.startsWith('member-2'))).toBe(true);
  });

  it('slashes a sequencer double-sign', async () => {
    const s = new TestSwarm();
    await ticks(s, 3);
    s.cheatDoubleSign();
    await ticks(s, 2);
    expect(s.seq.state.members.host!.slashed).toBe(200_000_000);
  });

  it('rotates the committee by epoch, finalizes with BLS, anchors, and replays', async () => {
    const s = new TestSwarm();
    await ticks(s, 21);
    const snap = s.snapshot();
    expect(snap.metrics.epoch).toBe(2);
    expect(snap.metrics.anchors).toBe(2);
    expect(snap.metrics.committee).toBe(8);
    expect(snap.blocks.at(-1)!.cert?.rounds).toBe(1);
    expect(replay(s.params, s.seq.blocks, s.seq.opts.keys.pubkey).ok).toBe(true);
  });

  it('pays workers in ecash and runs Private mode with sealed payloads and shielded txs', async () => {
    const s = new TestSwarm({ privacy: 'shielded', seed: 11 });
    await ticks(s, 14);
    const snap = s.snapshot();
    expect(snap.metrics.ecashPayments).toBeGreaterThan(0);
    expect(snap.metrics.sealedBytes).toBeGreaterThan(0);
    expect(snap.metrics.shieldedTxs).toBeGreaterThan(0);
    const shieldedTx = snap.blocks.flatMap((b) => b.txs).find((t) => t.type === 'shielded')!;
    expect(shieldedTx.lock).toBe('shielded');
    const job = snap.blocks.flatMap((b) => b.txs).find((t) => t.type === 'job')!;
    expect(job.label).toBe('job (sealed payload)');
  });

  it('adds and removes members, bonds and unbonds', async () => {
    const s = new TestSwarm({ members: 2, agents: 0 });
    await ticks(s, 2);
    const id = s.addMember(true);
    await ticks(s, 3);
    expect(s.seq.state.members[id]!.bonded).toBe(200_000_000);
    s.unbond('member-1', 50);
    s.removeMember('member-2');
    await ticks(s, 1);
    expect(s.seq.state.members['member-1']!.bonded).toBe(150_000_000);
    expect(s.seq.state.members['member-2']!.active).toBe(false);
  });

  it('rotates the phase 2 block proposer after the committee is drawn', async () => {
    const s = new TestSwarm({ members: 8, agents: 0, ecash: false, jobsPerTick: 0 });
    s.auto = false;
    await ticks(s, 18);
    const rotated = s.seq.blocks.filter((b) => b.header.height > 10);
    expect(rotated.length).toBeGreaterThan(3);
    expect(rotated.some((b) => b.header.proposer !== 'host')).toBe(true);
    expect(replay(s.params, s.seq.blocks, s.seq.opts.keys.pubkey).ok).toBe(true);
    const leaders = rotated.map((b) => b.header.proposer);
    expect(new Set(leaders).size).toBeGreaterThan(1);
    expect(scheduledLeader([], 'seed', 1)).toBeNull();
  });

  it('withdraws matured unbonding through the command', async () => {
    const s = new TestSwarm({ members: 2, agents: 0, ecash: false, phase: 1, params: { unbondCooldownBlocks: 0 } });
    s.auto = false;
    await ticks(s, 2);
    s.unbond('member-1', 50);
    await ticks(s, 1);
    expect(runCommand(s, 'withdraw member-1')).toBe('withdraw queued');
    await ticks(s, 1);
    expect(s.seq.state.members['member-1']!.withdrawable).toBeGreaterThan(0);
    expect(s.snapshot().members.find((m) => m.id === 'member-1')!.withdrawableTest).toBeGreaterThan(0);
  });

  it('escalates a noisy model to a second validator and slashes only when that rerun is stable', async () => {
    const noisy = new TestSwarm({
      members: 4,
      agents: 0,
      ecash: false,
      phase: 1,
      params: { spotCheckBps: 10_000 },
      model: scriptedModel(['worker', 'a', 'b', 'c', 'd']),
    });
    noisy.auto = false;
    for (const m of noisy.members.values()) m.cheater = true;
    await ticks(noisy, 2);
    await noisy.submitJob('one prompt');
    await ticks(noisy, 2);
    expect(noisy.log.some((l) => l.text.includes('second validator is also noisy'))).toBe(true);
    expect(noisy.snapshot().members.every((m) => m.slashedTest === 0)).toBe(true);

    const caught = new TestSwarm({
      members: 4,
      agents: 0,
      ecash: false,
      phase: 1,
      params: { spotCheckBps: 10_000 },
      model: scriptedModel(['worker', 'a', 'b', 'caught', 'caught', 'caught', 'caught']),
    });
    caught.auto = false;
    for (const m of caught.members.values()) m.cheater = true;
    await ticks(caught, 2);
    await caught.submitJob('one prompt');
    await ticks(caught, 3);
    expect(caught.log.some((l) => l.text.includes('escalating to a second validator'))).toBe(true);
    expect(caught.log.some((l) => l.kind === 'fraud' && l.text.includes('verifier says fraud'))).toBe(true);
    expect(caught.snapshot().members.some((m) => m.slashedTest > 0)).toBe(true);
  });

  it('agents are refused on HIP votes', async () => {
    const s = new TestSwarm({ members: 2, agents: 1 });
    await ticks(s, 2);
    s.vote(9, 'yes');
    await ticks(s, 1);
    expect(Object.keys(s.seq.state.hipVotes['9']!).sort()).toEqual(['host', 'member-1', 'member-2']);
  });
});
