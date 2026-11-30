import { describe, expect, it } from 'vitest';
import { checkRuneValue } from './glyph-validate';
import {
  amendmentThreshold,
  applyRemedy,
  computationWeights,
  emptyLedger,
  monarchAct,
  protectedRefAllowed,
  readGovernance,
  remedyHash,
  runTestJury,
  tallyProposal,
  type Ballot,
  type GovernanceConfig,
  type Remedy,
  type VerifiedWork,
} from './governance';

const members = [
  { memberId: 'ada', roles: ['member'] },
  { memberId: 'ben', roles: ['member'] },
  { memberId: 'cy', roles: ['maintainer'] },
  { memberId: 'dee', roles: ['member'] },
  { memberId: 'agent-1', roles: ['agent'] },
];

function cfg(over: Partial<GovernanceConfig> = {}): GovernanceConfig {
  return {
    style: 'direct_democracy',
    method: 'majority',
    threshold: 0.5,
    quorum: 0.25,
    periodHours: 72,
    eligibleRoles: ['maintainer', 'member'],
    monarch: 'ada',
    weightCap: 0.05,
    immutable: ['Held-out questions stay unpublished.'],
    ...over,
  };
}

function vote(memberId: string, choice: Ballot['choice'], roles: string[] = ['member']): Ballot {
  return { memberId, choice, roles };
}

describe('direct democracy', () => {
  it('passes on a majority of votes cast once quorum is met, and the monarch has no veto', () => {
    const ballots = [vote('ada', 'no'), vote('ben', 'yes'), vote('cy', 'yes', ['maintainer']), vote('dee', 'abstain')];
    const t = tallyProposal(cfg(), { ballots, eligibleMembers: members });
    expect(t.passed).toBe(true);
    expect(t.reason).toMatch(/no veto/i);
    expect(t.abstain).toBe(1);
    expect(t.yesWeight).toBe(2);
  });

  it('fails when quorum is missed, and an agent ballot never counts', () => {
    const ballots = [vote('ada', 'yes'), vote('agent-1', 'yes', ['agent'])];
    const t = tallyProposal(cfg({ quorum: 0.75 }), { ballots, eligibleMembers: members });
    expect(t.passed).toBe(false);
    expect(t.reason).toMatch(/quorum/i);
    expect(t.yes).toBe(1);
    expect(t.eligible).toBe(4);
  });

  it('uses the example supermajority threshold of 0.67 when the Rune says so', () => {
    const ballots = [vote('ada', 'yes'), vote('ben', 'yes'), vote('cy', 'no', ['maintainer'])];
    const under = tallyProposal(cfg({ method: 'supermajority', threshold: 0.67, quorum: 0.25 }), { ballots, eligibleMembers: members });
    expect(under.passed).toBe(false);
    expect(under.threshold).toBeCloseTo(0.67);
    const over = tallyProposal(cfg({ method: 'supermajority', threshold: 0.67, quorum: 0.25 }), {
      ballots: [vote('ada', 'yes'), vote('ben', 'yes'), vote('cy', 'yes', ['maintainer'])],
      eligibleMembers: members,
    });
    expect(over.passed).toBe(true);
  });
});

describe('constitutional monarchy', () => {
  const monarchy = cfg({ style: 'constitutional_monarchy', monarch: 'ada' });

  it('lets the monarch act inside the constitution and blocks immutable amendments in code', () => {
    expect(monarchAct(monarchy, 'ada', { kind: 'admit' }).allowed).toBe(true);
    expect(monarchAct(monarchy, 'ada', { kind: 'post_bounty', credits: 10, cap: 10 }).allowed).toBe(true);
    expect(monarchAct(monarchy, 'ada', { kind: 'post_bounty', credits: 11, cap: 10 }).code).toBe('over_bounty_cap');
    const amend = monarchAct(monarchy, 'ada', { kind: 'amend_immutable' });
    expect(amend.allowed).toBe(false);
    expect(amend.code).toBe('immutable');
    expect(monarchAct(monarchy, 'ada', { kind: 'replace_constitution' }).allowed).toBe(false);
    expect(monarchAct(monarchy, 'ben', { kind: 'admit' }).code).toBe('not_the_monarch');
    expect(monarchAct(monarchy, 'ada', { kind: 'treasury_spend', viaPassedProposal: false }).allowed).toBe(false);
    expect(monarchAct(monarchy, 'ada', { kind: 'change_governance_rune', votePassed: false }).allowed).toBe(false);
    expect(monarchAct(monarchy, 'ada', { kind: 'change_governance_rune', votePassed: true }).allowed).toBe(true);
  });

  it('refuses a monarch act under the other styles', () => {
    expect(monarchAct(cfg({ style: 'direct_democracy' }), 'ada', { kind: 'admit' }).code).toBe('not_a_monarchy');
    expect(monarchAct(cfg({ style: 'computation_weighted' }), 'ada', { kind: 'amend_immutable' }).allowed).toBe(false);
  });

  it('does not let the monarch pass an immutable amendment alone, even as the only yes', () => {
    const ballots = [vote('ada', 'yes'), vote('ben', 'abstain'), vote('cy', 'abstain', ['maintainer']), vote('dee', 'abstain')];
    const alone = tallyProposal(monarchy, { ballots, eligibleMembers: members, amendsImmutable: true });
    expect(alone.passed).toBe(false);
    expect(alone.reason).toMatch(/cannot amend an immutable clause alone/);
    const withSomeone = tallyProposal(monarchy, {
      ballots: [vote('ada', 'yes'), vote('ben', 'yes'), vote('cy', 'yes', ['maintainer']), vote('dee', 'yes')],
      eligibleMembers: members,
      amendsImmutable: true,
    });
    expect(withSomeone.passed).toBe(true);
    expect(withSomeone.threshold).toBeCloseTo(amendmentThreshold(0.5));
  });

  it('gives the monarch no veto on an ordinary proposal', () => {
    const t = tallyProposal(monarchy, {
      ballots: [vote('ada', 'no'), vote('ben', 'yes'), vote('cy', 'yes', ['maintainer']), vote('dee', 'yes')],
      eligibleMembers: members,
    });
    expect(t.passed).toBe(true);
    expect(t.reason).toMatch(/no veto/);
  });
});

describe('protected branches', () => {
  it('refuses a protected ref move without a passed proposal under every style', () => {
    for (const style of ['direct_democracy', 'constitutional_monarchy', 'computation_weighted'] as const) {
      expect(protectedRefAllowed(false).allowed).toBe(false);
      expect(monarchAct(cfg({ style }), 'ada', { kind: 'move_protected_ref', decisionPassed: false }).code).toBe('needs_passed_proposal');
      expect(monarchAct(cfg({ style }), 'ada', { kind: 'move_protected_ref', decisionPassed: true }).allowed).toBe(true);
    }
  });
});

describe('computation-weighted voting', () => {
  it('ignores spend and tokens, and caps one member so they cannot hold the tally alone', () => {
    const records: VerifiedWork[] = [
      { memberId: 'ada', kind: 'verified_task', units: 1000, spent: 50_000, token: 999 },
      { memberId: 'ben', kind: 'contribution_record', units: 10, spent: 0 },
      { memberId: 'cy', kind: 'test_swarm_receipt', units: 10 },
      { memberId: 'dee', kind: 'verified_task', units: 0, spent: 1_000_000 },
    ];
    const w = computationWeights(records, 0.05);
    expect(w.ignoredFields).toEqual(['spent', 'token']);
    expect(w.rawUnits).toEqual({ ada: 1000, ben: 10, cy: 10 });
    expect(w.shares.ada).toBeLessThanOrEqual(w.effectiveCap + 1e-9);
    expect(w.shares.ada).toBeLessThan(0.5);
    expect(w.label).toMatch(/Not spend/);
    expect(w.label).toMatch(/Not a token/);
    const shares = w.shares;
    const whaleWins = tallyProposal(cfg({ style: 'computation_weighted', quorum: 0.25, threshold: 0.67 }), {
      ballots: [vote('ada', 'yes'), vote('ben', 'no'), vote('cy', 'no', ['maintainer'])],
      eligibleMembers: members,
      weightShares: shares,
    });
    expect(whaleWins.passed).toBe(false);
    const others = tallyProposal(cfg({ style: 'computation_weighted', quorum: 0.25, threshold: 0.5 }), {
      ballots: [vote('ada', 'no'), vote('ben', 'yes'), vote('cy', 'yes', ['maintainer']), vote('dee', 'yes')],
      eligibleMembers: members,
      weightShares: shares,
    });
    expect(others.passed).toBe(true);
  });

  it('raises the effective cap to an equal share when only two members have work', () => {
    const w = computationWeights(
      [
        { memberId: 'ada', kind: 'verified_task', units: 99, spent: 10 },
        { memberId: 'ben', kind: 'test_swarm_receipt', units: 1 },
      ],
      0.05,
    );
    expect(w.effectiveCap).toBeCloseTo(0.5);
    expect(w.shares.ada).toBeCloseTo(0.5);
    expect(w.shares.ben).toBeCloseTo(0.5);
    expect(w.configuredCap).toBe(0.05);
  });

  it('keeps a 5% cap when twenty members have work', () => {
    const records: VerifiedWork[] = [{ memberId: 'whale', kind: 'verified_task', units: 900 }];
    for (let i = 0; i < 19; i++) records.push({ memberId: `m${i}`, kind: 'contribution_record', units: 100 / 19 });
    const w = computationWeights(records, 0.05);
    expect(w.effectiveCap).toBeCloseTo(0.05);
    expect(w.shares.whale).toBeCloseTo(0.05);
    const rest = Object.entries(w.shares)
      .filter(([id]) => id !== 'whale')
      .reduce((s, [, v]) => s + v, 0);
    expect(rest).toBeGreaterThan(0.9);
  });
});

describe('judiciary', () => {
  const docs = [
    { id: 'constitution' as const, title: 'Constitution', body: 'clause: leave is always allowed' },
    { id: 'henge_file' as const, title: '.henge file', body: 'version 0.3.0' },
    { id: 'filing_and_evidence' as const, title: 'Filing', body: 'the contribution was missed' },
    { id: 'hips' as const, title: 'HIPs', body: 'HIP-0015' },
  ];
  const remedy: Remedy = { type: 'credit_contribution', recordId: 'rec-1', decision: 'accept' };
  const other: Remedy = { type: 'no_action' };

  it('enforced applies the typed majority remedy, and every seat received the same documents', () => {
    const seats = [
      { agentId: 'juror-1', remedy },
      { agentId: 'juror-2', remedy },
      { agentId: 'juror-3', remedy },
      { agentId: 'juror-4', remedy: other },
      { agentId: 'juror-5', remedy: other },
    ];
    const result = runTestJury({
      jurySize: 5,
      enforcement: 'enforced',
      documents: docs.filter((d) => d.id !== 'hips'),
      seats,
      ledger: emptyLedger(),
    });
    expect(result.applied).toBe(true);
    expect(result.liveDraw).toBe(false);
    expect(result.promptGuardRan).toBe(false);
    expect(result.drand).toBe(false);
    expect(result.ledger.contributions['rec-1']).toEqual({ units: 0, accepted: true });
    expect(result.documentsReceived).toEqual(['constitution', 'henge_file', 'filing_and_evidence']);
    for (const seat of result.seats) expect(seat.documentsReceived).toEqual(result.documentsReceived);
    expect(result.documentBodies.constitution).toContain('leave is always allowed');
    expect(result.documentBodies.hips).toBeUndefined();
  });

  it('unenforced publishes the ruling and does not change the ledger', () => {
    const before = emptyLedger();
    const result = runTestJury({
      jurySize: 3,
      enforcement: 'unenforced',
      documents: docs,
      seats: [
        { agentId: 'juror-1', remedy },
        { agentId: 'juror-2', remedy },
        { agentId: 'juror-3', remedy: other },
      ],
      ledger: before,
    });
    expect(result.majority).toBe(true);
    expect(result.applied).toBe(false);
    expect(result.published).toBe(true);
    expect(result.ledger).toEqual(before);
    expect(result.documentsReceived).toContain('hips');
    expect(result.note).toMatch(/nothing was applied/);
  });

  it('does not treat two different remedies as a majority', () => {
    const result = runTestJury({
      jurySize: 3,
      enforcement: 'enforced',
      documents: [docs[0]!, docs[2]!],
      seats: [
        { agentId: 'juror-1', remedy },
        { agentId: 'juror-2', remedy: { type: 'credit_contribution', recordId: 'rec-1', decision: 'correct', units: 4 } },
        { agentId: 'juror-3', remedy: other },
      ],
      ledger: emptyLedger(),
    });
    expect(result.majority).toBe(false);
    expect(result.applied).toBe(false);
    expect(remedyHash(remedy)).not.toBe(remedyHash({ type: 'credit_contribution', recordId: 'rec-1', decision: 'correct', units: 4 }));
  });

  it('refuses an even jury and a remedy the executor cannot carry out', () => {
    expect(() =>
      runTestJury({
        jurySize: 4,
        enforcement: 'enforced',
        documents: [docs[0]!, docs[2]!],
        seats: [],
        ledger: emptyLedger(),
      }),
    ).toThrow(/odd/);
    expect(() => applyRemedy(emptyLedger(), { type: 'mint_token' } as unknown as Remedy)).toThrow(/refused remedy/);
    const reversed = applyRemedy(
      { ...emptyLedger(), treasury: { pay: { credits: 20, final: false } } },
      { type: 'reverse_treasury_action', actionId: 'pay' },
    );
    expect(reversed.treasury.pay).toEqual({ credits: 0, final: false });
    expect(() => applyRemedy({ ...emptyLedger(), treasury: { pay: { credits: 20, final: true } } }, { type: 'reverse_treasury_action', actionId: 'pay' })).toThrow(/final/);
  });

  it('always gives jurors the constitution and the filing, and drops chat', () => {
    const read = readGovernance({
      governance: { holders: { owner: ['ada'] }, constitution: { immutable: ['Leave is allowed.'] } },
      glyphs: [{ use: 'verafy/governance@^1.0.0', runes: { 'judiciary.documents': ['hips', 'chat_outside_filing'], 'judiciary.jury_size': 5, 'judiciary.appeal_jury_size': 9 } }],
    });
    expect(read.judiciary.documents[0]).toBe('constitution');
    expect(read.judiciary.documents).toContain('filing_and_evidence');
    expect(read.judiciary.documents).toContain('hips');
    expect(read.judiciary.documents).not.toContain('chat_outside_filing');
    expect(read.issues.some((i) => i.code === 'document_dropped')).toBe(true);
  });

  it('keeps Nov 25 defaults when the new Runes are absent, and rejects an even jury size at the Rune check', () => {
    const read = readGovernance({
      governance: { holders: { owner: ['example-owner'] }, constitution: { immutable: ['Scores use the pinned scorer.'] } },
      glyphs: [{ use: 'verafy/governance@^1.0.0', runes: { 'voting.method': 'supermajority', 'voting.threshold': 0.67, 'voting.quorum': 0.25, 'voting.period_hours': 72 } }],
    });
    expect(read.config.style).toBe('direct_democracy');
    expect(read.config.threshold).toBe(0.67);
    expect(read.config.quorum).toBe(0.25);
    expect(read.config.periodHours).toBe(72);
    expect(read.config.weightCap).toBe(0.05);
    expect(read.judiciary).toMatchObject({ enforcement: 'enforced', jurySize: 5, appealJurySize: 9 });
    expect(read.config.monarch).toBe('example-owner');
    const rune = { id: 'judiciary.jury_size', name: 'Jury size', type: 'integer' as const, min: 3, max: 15 };
    expect(checkRuneValue(rune, 4, '/runes/judiciary.jury_size').map((i) => i.code)).toContain('rune_not_odd');
    expect(checkRuneValue(rune, 5, '/runes/judiciary.jury_size')).toEqual([]);
  });
});
