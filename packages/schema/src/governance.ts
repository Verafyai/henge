/**
 * Leadership styles and judiciary options on the Governance Glyph (HIP-0015).
 *
 * These rules extend the communities spec (2026-11-25). They do not replace it.
 * Direct democracy is `one_member_one_vote`. Computation-weighted voting is
 * `contribution_weighted` with the 5% cap. Constitutional monarchy is the
 * 2026-11-30 addition: a named owner can act inside the constitution and
 * cannot amend immutable clauses alone.
 *
 * REAL: the functions in this file, exercised by governance.test.ts.
 * NOT DONE: a live juror draw, drand, Prompt Guard, and judiciary.verafy.ai.
 * A test-mode jury runs only the seats the caller supplies.
 */
import { canonicalJson } from './canonical';

export const LEADERSHIP_STYLES = ['direct_democracy', 'constitutional_monarchy', 'computation_weighted'] as const;
export type LeadershipStyle = (typeof LEADERSHIP_STYLES)[number];

export const VOTE_METHODS = ['majority', 'supermajority', 'maintainers_only'] as const;
export type VoteMethod = (typeof VOTE_METHODS)[number];

export const ENFORCEMENT = ['enforced', 'unenforced'] as const;
export type Enforcement = (typeof ENFORCEMENT)[number];

/** Documents a jury may be given. Chat is not one of them. */
export const JURY_DOCUMENTS = ['constitution', 'henge_file', 'code_of_conduct', 'filing_and_evidence', 'contribution_records', 'hips'] as const;
export type JuryDocumentId = (typeof JURY_DOCUMENTS)[number];

/**
 * Nov 25: a case is judged against the constitution in force, and the filing is the dispute.
 * Those two are always in the juror context. The Henge may add the others.
 */
export const REQUIRED_JURY_DOCUMENTS: readonly JuryDocumentId[] = ['constitution', 'filing_and_evidence'];

/**
 * Defaults Rex did not replace on 2026-11-30.
 * Threshold 0.5, quorum 0.25 and a 72 hour period are the Governance Glyph Rune defaults.
 * The example .henge file sets threshold 0.67 with method supermajority. That is an example, not a new default.
 * Weight cap 0.05 is the communities-spec open-source template (500 basis points).
 * Jury 5 and appeal jury 9 are the Nov 25 sizes.
 */
export const GOVERNANCE_DEFAULTS = {
  style: 'direct_democracy' as LeadershipStyle,
  method: 'majority' as VoteMethod,
  threshold: 0.5,
  quorum: 0.25,
  periodHours: 72,
  eligibleRoles: ['maintainer', 'member'] as readonly string[],
  /** Share of counted weight one member may hold once the Henge is large enough. */
  weightCap: 0.05,
  enforcement: 'enforced' as Enforcement,
  jurySize: 5,
  appealJurySize: 9,
  /** Smallest odd panel that is not a single seat. */
  juryMin: 3,
  /** Large enough to sit above the Nov 25 appeal jury, small enough to run as test-mode seats. */
  juryMax: 15,
  appealMin: 5,
  appealMax: 21,
  documents: ['constitution', 'filing_and_evidence'] as readonly JuryDocumentId[],
};

export type VoteChoice = 'yes' | 'no' | 'abstain';

export type Ballot = {
  memberId: string;
  choice: VoteChoice;
  /** Role keys this member holds. Agents never vote, even if a role list names them. */
  roles: readonly string[];
};

export type GovernanceConfig = {
  style: LeadershipStyle;
  method: VoteMethod;
  threshold: number;
  quorum: number;
  periodHours: number;
  eligibleRoles: readonly string[];
  /** Handle of the monarch. Meaningful only under constitutional monarchy. */
  monarch: string | null;
  weightCap: number;
  immutable: readonly string[];
};

export type JudiciaryConfig = {
  enforcement: Enforcement;
  jurySize: number;
  appealJurySize: number;
  documents: readonly JuryDocumentId[];
};

export type GovernanceIssue = { code: string; message: string };

const isStyle = (v: unknown): v is LeadershipStyle => LEADERSHIP_STYLES.includes(v as LeadershipStyle);
const isMethod = (v: unknown): v is VoteMethod => VOTE_METHODS.includes(v as VoteMethod);
const isEnforcement = (v: unknown): v is Enforcement => ENFORCEMENT.includes(v as Enforcement);
const isDoc = (v: unknown): v is JuryDocumentId => JURY_DOCUMENTS.includes(v as JuryDocumentId);

export function isOddInRange(n: number, min: number, max: number): boolean {
  return Number.isInteger(n) && n >= min && n <= max && n % 2 === 1;
}

/** Supermajority uses the Rune when it is already at least 2/3, and 2/3 otherwise. */
export function passThreshold(config: Pick<GovernanceConfig, 'method' | 'threshold'>): number {
  if (config.method === 'supermajority') return Math.max(config.threshold, 2 / 3);
  return config.threshold;
}

/**
 * Amendment of an immutable clause must be stricter than an ordinary decision
 * (communities spec 4.2). Ordinary 0.5 becomes 2/3. Ordinary 0.67 becomes 0.72.
 */
export function amendmentThreshold(ordinary: number): number {
  const bumped = Math.min(0.9, Math.max(ordinary + 0.05, 2 / 3));
  return bumped > ordinary + 1e-9 ? bumped : Math.min(0.95, ordinary + 0.05);
}

export type GovernanceSource = {
  governance: {
    holders: { owner: readonly string[] };
    constitution: { immutable: readonly string[] };
  };
  glyphs?: readonly { use: string; runes?: Record<string, unknown> }[];
};

function governanceRunes(source: GovernanceSource): Record<string, unknown> {
  const entry = source.glyphs?.find((g) => g.use.startsWith('verafy/governance@') || g.use === 'verafy/governance');
  return entry?.runes ?? {};
}

function pick<T>(value: unknown, ok: (v: unknown) => v is T, fallback: T, issues: GovernanceIssue[], code: string, message: string): T {
  if (value === undefined) return fallback;
  if (ok(value)) return value;
  issues.push({ code, message });
  return fallback;
}

/** Read leadership and judiciary Runes off a .henge file. Missing Runes use the defaults above. */
export function readGovernance(source: GovernanceSource): { config: GovernanceConfig; judiciary: JudiciaryConfig; issues: GovernanceIssue[] } {
  const issues: GovernanceIssue[] = [];
  const runes = governanceRunes(source);
  const style = pick(runes['leadership.style'], isStyle, GOVERNANCE_DEFAULTS.style, issues, 'bad_style', 'leadership.style is not a known style. Using direct democracy.');
  const method = pick(runes['voting.method'], isMethod, GOVERNANCE_DEFAULTS.method, issues, 'bad_method', 'voting.method is not a known method. Using majority.');
  const threshold = pick(
    runes['voting.threshold'],
    (v): v is number => typeof v === 'number' && v >= 0.5 && v <= 1,
    GOVERNANCE_DEFAULTS.threshold,
    issues,
    'bad_threshold',
    'voting.threshold must be from 0.5 to 1. Using 0.5.',
  );
  const quorum = pick(
    runes['voting.quorum'],
    (v): v is number => typeof v === 'number' && v >= 0 && v <= 1,
    GOVERNANCE_DEFAULTS.quorum,
    issues,
    'bad_quorum',
    'voting.quorum must be from 0 to 1. Using 0.25.',
  );
  const periodHours = pick(
    runes['voting.period_hours'],
    (v): v is number => Number.isInteger(v) && (v as number) >= 1 && (v as number) <= 720,
    GOVERNANCE_DEFAULTS.periodHours,
    issues,
    'bad_period',
    'voting.period_hours must be a whole number of hours from 1 to 720. Using 72.',
  );
  const eligibleRoles = pick(
    runes['voting.eligible'],
    (v): v is string[] => Array.isArray(v) && v.every((x) => typeof x === 'string'),
    [...GOVERNANCE_DEFAULTS.eligibleRoles],
    issues,
    'bad_eligible',
    'voting.eligible must be a list of roles. Using maintainer and member.',
  );
  const weightCap = pick(
    runes['voting.weight_cap'],
    (v): v is number => typeof v === 'number' && v >= 0.05 && v <= 0.5,
    GOVERNANCE_DEFAULTS.weightCap,
    issues,
    'bad_weight_cap',
    'voting.weight_cap must be from 0.05 to 0.5. Using 0.05.',
  );
  const owners = source.governance.holders.owner.filter((h) => h.trim());
  const named = runes['leadership.monarch'];
  let monarch = owners[0] ?? null;
  if (named !== undefined && named !== null && named !== '') {
    if (typeof named !== 'string' || !owners.includes(named)) {
      issues.push({ code: 'bad_monarch', message: 'leadership.monarch must be a handle listed in governance.holders.owner. Using the first owner.' });
    } else monarch = named;
  }
  const enforcement = pick(runes['judiciary.enforcement'], isEnforcement, GOVERNANCE_DEFAULTS.enforcement, issues, 'bad_enforcement', 'judiciary.enforcement must be enforced or unenforced. Using enforced.');
  const jurySize = pick(
    runes['judiciary.jury_size'],
    (v): v is number => isOddInRange(v as number, GOVERNANCE_DEFAULTS.juryMin, GOVERNANCE_DEFAULTS.juryMax),
    GOVERNANCE_DEFAULTS.jurySize,
    issues,
    'bad_jury_size',
    `judiciary.jury_size must be an odd whole number from ${GOVERNANCE_DEFAULTS.juryMin} to ${GOVERNANCE_DEFAULTS.juryMax}. Using 5.`,
  );
  const appealJurySize = pick(
    runes['judiciary.appeal_jury_size'],
    (v): v is number => isOddInRange(v as number, GOVERNANCE_DEFAULTS.appealMin, GOVERNANCE_DEFAULTS.appealMax),
    GOVERNANCE_DEFAULTS.appealJurySize,
    issues,
    'bad_appeal_size',
    `judiciary.appeal_jury_size must be an odd whole number from ${GOVERNANCE_DEFAULTS.appealMin} to ${GOVERNANCE_DEFAULTS.appealMax}. Using 9.`,
  );
  if (appealJurySize <= jurySize) {
    issues.push({ code: 'appeal_not_larger', message: 'The appeal jury must be a larger odd number than the first jury. The Nov 25 default is 9 after 5.' });
  }
  const documents = normalizeDocuments(runes['judiciary.documents'], issues);
  return {
    config: { style, method, threshold, quorum, periodHours, eligibleRoles, monarch, weightCap, immutable: [...source.governance.constitution.immutable] },
    judiciary: { enforcement, jurySize, appealJurySize, documents: documents.given },
    issues,
  };
}

/** Keep required documents, drop unknown ids (including chat), and preserve the selected order. */
export function normalizeDocuments(value: unknown, issues: GovernanceIssue[] = []): { given: JuryDocumentId[]; dropped: string[] } {
  const dropped: string[] = [];
  const picked: JuryDocumentId[] = [];
  if (value === undefined) return { given: [...GOVERNANCE_DEFAULTS.documents], dropped };
  if (!Array.isArray(value)) {
    issues.push({ code: 'bad_documents', message: 'judiciary.documents must be a list. Using the constitution and the filing.' });
    return { given: [...REQUIRED_JURY_DOCUMENTS], dropped };
  }
  for (const item of value) {
    if (!isDoc(item)) {
      dropped.push(String(item));
      continue;
    }
    if (!picked.includes(item)) picked.push(item);
  }
  for (const req of [...REQUIRED_JURY_DOCUMENTS].reverse()) if (!picked.includes(req)) picked.unshift(req);
  if (dropped.length) issues.push({ code: 'document_dropped', message: `Not jury documents, so they are not given to jurors: ${dropped.join(', ')}.` });
  return { given: picked, dropped };
}

export type Tally = {
  style: LeadershipStyle;
  passed: boolean;
  reason: string;
  yes: number;
  no: number;
  abstain: number;
  eligible: number;
  /** Weight of yes and no. 1 per member, except computation-weighted. */
  yesWeight: number;
  noWeight: number;
  threshold: number;
  quorum: number;
  quorumMet: boolean;
  amendsImmutable: boolean;
};

function inElectorate(config: GovernanceConfig, roles: readonly string[]): boolean {
  if (roles.includes('agent') && !roles.some((r) => r !== 'agent')) return false;
  if (config.method === 'maintainers_only') return roles.includes('maintainer');
  return roles.some((r) => r !== 'agent' && config.eligibleRoles.includes(r));
}

/**
 * Does this proposal pass under the Henge's leadership style?
 * Quorum is a headcount: abstentions count for quorum only (communities spec 4.2).
 * The pass ratio is yes / (yes + no), weighted under computation-weighted voting.
 * No style gives the monarch a veto. A failed vote stays failed.
 */
export function tallyProposal(
  config: GovernanceConfig,
  input: {
    ballots: readonly Ballot[];
    /** Snapshot of who may vote, taken when voting opened. Agents are ignored. */
    eligibleMembers: readonly { memberId: string; roles: readonly string[] }[];
    /** Capped shares from `computationWeights`. Ignored unless the style is computation-weighted. */
    weightShares?: Readonly<Record<string, number>>;
    amendsImmutable?: boolean;
  },
): Tally {
  const amendsImmutable = input.amendsImmutable === true;
  const pool = input.eligibleMembers.filter((m) => inElectorate(config, m.roles));
  const poolIds = new Set(pool.map((m) => m.memberId));
  const cast = input.ballots.filter((b) => poolIds.has(b.memberId) && inElectorate(config, b.roles));
  const eligible = pool.length;
  const yesBallots = cast.filter((b) => b.choice === 'yes');
  const noBallots = cast.filter((b) => b.choice === 'no');
  const abstain = cast.filter((b) => b.choice === 'abstain').length;
  const weightOf = (b: Ballot) => {
    if (config.style !== 'computation_weighted') return 1;
    return input.weightShares?.[b.memberId] ?? 0;
  };
  const yesWeight = yesBallots.reduce((s, b) => s + weightOf(b), 0);
  const noWeight = noBallots.reduce((s, b) => s + weightOf(b), 0);
  const ordinary = passThreshold(config);
  const threshold = amendsImmutable ? amendmentThreshold(ordinary) : ordinary;
  const quorum = config.quorum;
  const votingHeadcount = yesBallots.length + noBallots.length + abstain;
  const quorumMet = eligible === 0 ? false : votingHeadcount / eligible >= quorum - 1e-12;
  const ratioBase = yesWeight + noWeight;
  const ratioMet = ratioBase > 0 && yesWeight / ratioBase >= threshold - 1e-12;
  let passed = quorumMet && ratioMet;
  let reason = passed ? 'The proposal passes.' : !quorumMet ? 'Quorum was not met.' : ratioBase <= 0 ? 'No counted votes.' : 'The yes share is under the threshold.';
  if (config.style === 'constitutional_monarchy' && amendsImmutable && passed) {
    const otherYes = yesBallots.some((b) => b.memberId !== config.monarch);
    if (!otherYes) {
      passed = false;
      reason = 'The monarch cannot amend an immutable clause alone. Another eligible member must vote yes, and the amendment threshold still applies.';
    }
  }
  if (passed && amendsImmutable) reason = 'The amendment passes under the stricter amendment rule.';
  else if (passed && config.style === 'direct_democracy') reason = 'Eligible members passed it. There is no veto.';
  else if (passed && config.style === 'computation_weighted') reason = 'Counted verified-work weight passed it. Spend and tokens were not weighed.';
  else if (passed && config.style === 'constitutional_monarchy') reason = 'Members passed it. The monarch has no veto.';
  return {
    style: config.style,
    passed,
    reason,
    yes: yesBallots.length,
    no: noBallots.length,
    abstain,
    eligible,
    yesWeight,
    noWeight,
    threshold,
    quorum,
    quorumMet,
    amendsImmutable,
  };
}

export type VerifiedWork = {
  memberId: string;
  /** Only these kinds count. Anything else, including a token or a payment, is ignored. */
  kind: 'verified_task' | 'contribution_record' | 'test_swarm_receipt';
  units: number;
  /** Ignored on purpose, so a test can prove spend does not buy weight. */
  spent?: number;
  token?: number;
};

export type WeightResult = {
  source: 'verified_work';
  /**
   * What the number actually is. Not live GPU time. Not a token. Not spend.
   * Test Swarm validation receipts count only when the caller labels them test_swarm_receipt.
   */
  label: string;
  rawUnits: Record<string, number>;
  /** Share of counted weight after the cap. Sums to at most 1. Excess is discarded, not given to anyone. */
  shares: Record<string, number>;
  configuredCap: number;
  /** Rises to 1/n when fewer members have work than the configured cap allows. */
  effectiveCap: number;
  discardedShare: number;
  ignoredFields: ['spent', 'token'];
};

/**
 * Vote weight from verified work for this Henge.
 * `spent` and `token` are never read. One member's share of counted weight cannot exceed the cap.
 * With fewer than 1/cap members, the effective cap rises to an equal share so a 5% cap does not
 * make a two-person Henge unable to decide, and one member still cannot hold more than that equal share.
 */
export function computationWeights(records: readonly VerifiedWork[], cap = GOVERNANCE_DEFAULTS.weightCap): WeightResult {
  const rawUnits: Record<string, number> = {};
  for (const rec of records) {
    if (rec.kind !== 'verified_task' && rec.kind !== 'contribution_record' && rec.kind !== 'test_swarm_receipt') continue;
    if (!(rec.units > 0)) continue;
    rawUnits[rec.memberId] = (rawUnits[rec.memberId] ?? 0) + rec.units;
  }
  const ids = Object.keys(rawUnits);
  const n = ids.length;
  const configuredCap = cap;
  if (n === 0) {
    return {
      source: 'verified_work',
      label: 'No verified-work records. Weight is not computed from spend or from a token.',
      rawUnits,
      shares: {},
      configuredCap,
      effectiveCap: configuredCap,
      discardedShare: 0,
      ignoredFields: ['spent', 'token'],
    };
  }
  const effectiveCap = Math.min(1, Math.max(configuredCap, 1 / n));
  let active = ids.map((id) => ({ id, w: rawUnits[id]! }));
  const shares: Record<string, number> = {};
  let budget = 1;
  for (let guard = 0; guard < n + 1 && active.length && budget > 1e-12; guard++) {
    const total = active.reduce((s, a) => s + a.w, 0);
    const over = active.filter((a) => (a.w / total) * budget > effectiveCap + 1e-9);
    if (!over.length) {
      for (const a of active) shares[a.id] = (a.w / total) * budget;
      budget = 0;
      break;
    }
    for (const a of over) shares[a.id] = effectiveCap;
    budget -= over.length * effectiveCap;
    const overIds = new Set(over.map((a) => a.id));
    active = active.filter((a) => !overIds.has(a.id));
  }
  const used = Object.values(shares).reduce((s, v) => s + v, 0);
  return {
    source: 'verified_work',
    label: 'Sum of verified-work units this Henge accepted (contribution records and Test Swarm validation receipts the caller marked as passed). Not live GPU time. Not spend. Not a token.',
    rawUnits,
    shares,
    configuredCap,
    effectiveCap,
    discardedShare: Math.max(0, 1 - used),
    ignoredFields: ['spent', 'token'],
  };
}

export type MonarchAction =
  | { kind: 'admit' }
  | { kind: 'pause_member' }
  | { kind: 'post_bounty'; credits: number; cap: number }
  | { kind: 'amend_immutable' }
  | { kind: 'replace_constitution' }
  | { kind: 'treasury_spend'; viaPassedProposal: boolean }
  | { kind: 'move_protected_ref'; decisionPassed: boolean }
  | { kind: 'change_governance_rune'; votePassed: boolean };

export type MonarchDecision = { allowed: boolean; code: string; message: string };

/**
 * What the monarch may do alone. Immutable clauses, the constitution, protected
 * refs, treasury spends and governance Runes are refused unless the matching
 * vote has already passed. Other styles have no monarch power at all.
 * Moving a protected ref still requires a passed proposal under every style;
 * call `protectedRefAllowed` for that check.
 */
export function monarchAct(config: GovernanceConfig, actorHandle: string, action: MonarchAction): MonarchDecision {
  if (action.kind === 'move_protected_ref') return protectedRefAllowed(action.decisionPassed);
  if (config.style !== 'constitutional_monarchy') {
    return { allowed: false, code: 'not_a_monarchy', message: 'This Henge has no monarch. The act needs the ordinary vote.' };
  }
  if (!config.monarch || actorHandle !== config.monarch) {
    return { allowed: false, code: 'not_the_monarch', message: 'Only the named monarch can use a monarch act.' };
  }
  switch (action.kind) {
    case 'admit':
      return { allowed: true, code: 'inside_constitution', message: 'Admitting a member is inside the constitution. The monarch may do it alone.' };
    case 'pause_member':
      return { allowed: true, code: 'inside_constitution', message: 'Pausing a member is a safety act inside the constitution. The monarch may do it alone.' };
    case 'post_bounty':
      if (action.credits > action.cap) return { allowed: false, code: 'over_bounty_cap', message: 'That bounty is over the constitution cap. It needs a proposal.' };
      return { allowed: true, code: 'inside_constitution', message: 'A bounty at or under the cap is inside the constitution.' };
    case 'amend_immutable':
      return { allowed: false, code: 'immutable', message: 'The monarch cannot amend an immutable clause alone. It needs the amendment vote.' };
    case 'replace_constitution':
      return { allowed: false, code: 'immutable', message: 'The monarch cannot replace the constitution alone. It needs the amendment vote.' };
    case 'treasury_spend':
      if (!action.viaPassedProposal) return { allowed: false, code: 'needs_proposal', message: 'The monarch cannot move the Treasury alone. It needs a passed proposal.' };
      return { allowed: true, code: 'proposal_passed', message: 'A passed proposal authorizes this spend. The monarch is not spending alone.' };
    case 'change_governance_rune':
      if (!action.votePassed) return { allowed: false, code: 'needs_vote', message: 'The monarch cannot change a governance Rune alone. It needs a passed proposal.' };
      return { allowed: true, code: 'proposal_passed', message: 'The vote passed, so the Rune can change. The monarch did not change it alone.' };
    default:
      return { allowed: false, code: 'unknown_act', message: 'That act is not a monarch power.' };
  }
}

/** Every leadership style: a protected branch moves only when a Governance proposal passed. */
export function protectedRefAllowed(decisionPassed: boolean): MonarchDecision {
  if (!decisionPassed) return { allowed: false, code: 'needs_passed_proposal', message: 'A protected branch moves only with a passed Governance proposal.' };
  return { allowed: true, code: 'proposal_passed', message: 'A passed Governance proposal allows this ref move.' };
}

export type Remedy =
  | { type: 'credit_contribution'; recordId: string; decision: 'accept' | 'correct'; units?: number }
  | { type: 'reverse_treasury_action'; actionId: string }
  | { type: 'restore_member'; memberId: string }
  | { type: 'revoke_role'; memberId: string; role: string }
  | { type: 'void_vote'; proposalId: string }
  | { type: 'rerun_vote'; proposalId: string }
  | { type: 'recompute_split'; period: string }
  | { type: 'no_action' };

const REMEDY_TYPES = new Set(['credit_contribution', 'reverse_treasury_action', 'restore_member', 'revoke_role', 'void_vote', 'rerun_vote', 'recompute_split', 'no_action']);

export function remedyHash(remedy: Remedy): string {
  return canonicalJson(remedy);
}

export type JuryDocument = { id: JuryDocumentId; title: string; body: string };

export type CaseLedger = {
  contributions: Record<string, { units: number; accepted: boolean }>;
  members: Record<string, { roles: string[]; removed?: boolean }>;
  treasury: Record<string, { credits: number; final: boolean }>;
  votes: Record<string, { voided: boolean; rerun: boolean }>;
  splits: Record<string, { version: number }>;
};

export function emptyLedger(): CaseLedger {
  return { contributions: {}, members: {}, treasury: {}, votes: {}, splits: {} };
}

/** Apply one typed remedy. Unknown types throw. Returns a new ledger. */
export function applyRemedy(ledger: CaseLedger, remedy: Remedy): CaseLedger {
  if (!REMEDY_TYPES.has(remedy.type)) throw new Error(`refused remedy: ${String((remedy as { type: string }).type)}`);
  const next: CaseLedger = structuredClone(ledger);
  switch (remedy.type) {
    case 'credit_contribution': {
      const cur = next.contributions[remedy.recordId] ?? { units: 0, accepted: false };
      next.contributions[remedy.recordId] = {
        units: remedy.decision === 'correct' && remedy.units !== undefined ? remedy.units : cur.units,
        accepted: remedy.decision === 'accept' || remedy.decision === 'correct',
      };
      break;
    }
    case 'reverse_treasury_action': {
      const row = next.treasury[remedy.actionId];
      if (!row || row.final) throw new Error('refused remedy: treasury action is missing or already final');
      next.treasury[remedy.actionId] = { credits: 0, final: false };
      break;
    }
    case 'restore_member': {
      const m = next.members[remedy.memberId] ?? { roles: ['member'] };
      next.members[remedy.memberId] = { ...m, removed: false };
      break;
    }
    case 'revoke_role': {
      const m = next.members[remedy.memberId] ?? { roles: [] };
      next.members[remedy.memberId] = { ...m, roles: m.roles.filter((r) => r !== remedy.role) };
      break;
    }
    case 'void_vote':
      next.votes[remedy.proposalId] = { voided: true, rerun: false };
      break;
    case 'rerun_vote':
      next.votes[remedy.proposalId] = { voided: true, rerun: true };
      break;
    case 'recompute_split': {
      const cur = next.splits[remedy.period] ?? { version: 0 };
      next.splits[remedy.period] = { version: cur.version + 1 };
      break;
    }
    case 'no_action':
      break;
  }
  return next;
}

export type SeatOpinion = { agentId: string; remedy: Remedy };

export type JuryResult = {
  mode: 'test';
  /** Local seats the caller supplied. Not a draw across outside models. */
  liveDraw: false;
  promptGuardRan: false;
  drand: false;
  enforcement: Enforcement;
  jurySize: number;
  /** Document ids actually placed in every seat's context. Same set for every seat. */
  documentsReceived: JuryDocumentId[];
  documentBodies: Record<string, string>;
  seats: Array<{ seat: number; agentId: string; remedy: Remedy; remedyHash: string; documentsReceived: JuryDocumentId[] }>;
  majority: boolean;
  winningRemedy: Remedy | null;
  applied: boolean;
  published: boolean;
  ledger: CaseLedger;
  note: string;
};

/**
 * Run a test-mode jury. The seats are the caller-supplied agents. This does not
 * draw outside models, call drand, or run Prompt Guard.
 * Enforced: a majority on one typed remedy is applied to the ledger.
 * Unenforced: the same majority is published and the ledger is left untouched.
 */
export function runTestJury(input: {
  jurySize: number;
  enforcement: Enforcement;
  documents: readonly JuryDocument[];
  seats: readonly SeatOpinion[];
  ledger: CaseLedger;
}): JuryResult {
  if (!isOddInRange(input.jurySize, GOVERNANCE_DEFAULTS.juryMin, GOVERNANCE_DEFAULTS.appealMax)) {
    throw new Error(`jury size ${input.jurySize} is not an odd size this procedure can seat`);
  }
  if (input.seats.length !== input.jurySize) throw new Error(`this jury needs ${input.jurySize} seats and received ${input.seats.length}`);
  const seen = new Set<string>();
  for (const seat of input.seats) {
    if (seen.has(seat.agentId)) throw new Error(`seat ${seat.agentId} is listed twice`);
    seen.add(seat.agentId);
    if (!REMEDY_TYPES.has(seat.remedy.type)) throw new Error(`seat ${seat.agentId} returned a remedy the executor cannot carry out`);
  }
  const given = normalizeDocuments(input.documents.map((d) => d.id));
  const byId = new Map(input.documents.map((d) => [d.id, d]));
  const documentsReceived = given.given.filter((id) => byId.has(id));
  const documentBodies: Record<string, string> = {};
  for (const id of documentsReceived) documentBodies[id] = byId.get(id)!.body;
  const seats = input.seats.map((seat, i) => ({
    seat: i + 1,
    agentId: seat.agentId,
    remedy: seat.remedy,
    remedyHash: remedyHash(seat.remedy),
    documentsReceived: [...documentsReceived],
  }));
  const counts = new Map<string, { n: number; remedy: Remedy }>();
  for (const seat of seats) {
    const cur = counts.get(seat.remedyHash) ?? { n: 0, remedy: seat.remedy };
    cur.n += 1;
    counts.set(seat.remedyHash, cur);
  }
  let winning: { n: number; remedy: Remedy } | null = null;
  for (const cur of counts.values()) if (!winning || cur.n > winning.n) winning = cur;
  const need = Math.floor(input.jurySize / 2) + 1;
  const majority = Boolean(winning && winning.n >= need);
  const winningRemedy = majority && winning ? winning.remedy : null;
  let ledger = input.ledger;
  let applied = false;
  if (majority && winningRemedy && input.enforcement === 'enforced') {
    ledger = applyRemedy(input.ledger, winningRemedy);
    applied = true;
  }
  const note = input.enforcement === 'enforced'
    ? majority
      ? 'Enforced: the majority remedy was applied by code.'
      : 'Enforced: no majority on one remedy, so nothing was applied.'
    : 'Unenforced: the ruling is published and nothing was applied.';
  return {
    mode: 'test',
    liveDraw: false,
    promptGuardRan: false,
    drand: false,
    enforcement: input.enforcement,
    jurySize: input.jurySize,
    documentsReceived,
    documentBodies,
    seats,
    majority,
    winningRemedy,
    applied,
    published: true,
    ledger,
    note,
  };
}

export function pctLabel(n: number): string {
  return `${Math.round(n * 100)}%`;
}

/** One paragraph the governance page can show for the style that is in force. */
export function passRuleText(config: GovernanceConfig): string {
  const threshold = passThreshold(config);
  const window = `${config.periodHours} hour${config.periodHours === 1 ? '' : 's'}`;
  const bar = `Yes must be at least ${pctLabel(threshold)} of votes cast. Quorum ${pctLabel(config.quorum)}. Period ${window}.`;
  if (config.style === 'direct_democracy') return `Every eligible member has one vote. No one can veto a passed proposal. ${bar} Agents do not vote.`;
  if (config.style === 'constitutional_monarchy') {
    const who = config.monarch ?? 'the owner holder';
    return `${who} can act inside the constitution and cannot amend an immutable clause alone. Ordinary proposals use the member vote, and the monarch has no veto. An immutable amendment needs ${pctLabel(amendmentThreshold(threshold))} and a yes from someone other than the monarch. ${bar}`;
  }
  return `Vote weight is verified work this Henge accepted, capped so one member holds at most ${pctLabel(config.weightCap)} once enough members have work. Never from spending. Never from a token. ${bar}`;
}
