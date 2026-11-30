import {
  computationWeights,
  monarchAct,
  passRuleText,
  passThreshold,
  pctLabel,
  readGovernance,
  runTestJury,
  GOVERNANCE_DEFAULTS,
  JURY_DOCUMENTS,
  type Enforcement,
  type JuryDocumentId,
  type LeadershipStyle,
  type Remedy,
} from '@swarm-explorer/schema';
import { useState, type ReactNode } from 'react';
import type { LocalHenge } from '../../shared/henge';
import { useNav } from '../router';
import { GlyphIcon } from './bits';
import { useCommunity, useGlyphCatalog, useSetHenge } from './data';

type View = 'overview' | 'proposals' | 'judiciary' | 'constitution' | 'case';

const STYLE_LABEL: Record<LeadershipStyle, string> = {
  direct_democracy: 'Direct democracy',
  constitutional_monarchy: 'Constitutional monarchy',
  computation_weighted: 'Computation-weighted',
};

const DOC_LABEL: Record<JuryDocumentId, { title: string; detail: string }> = {
  constitution: { title: 'Constitution', detail: 'Immutable clauses in this .henge file. A separate constitution version history is not built.' },
  henge_file: { title: '.henge file', detail: 'The file pinned for this Henge.' },
  code_of_conduct: { title: 'Code of conduct', detail: 'GOVERNANCE.md or the conduct block, when this Henge has one.' },
  filing_and_evidence: { title: 'Filing, response, and evidence', detail: 'The case filing and its evidence. Always given.' },
  contribution_records: { title: 'Contribution records cited in the case', detail: 'Accepted work records named by the filing.' },
  hips: { title: 'Relevant HIPs', detail: 'HIP text the filing names.' },
};

function Example({ children = 'Example' }: { children?: string }) {
  return <span className="hg-tag pending">{children}</span>;
}

function sameDocs(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

/** Governance Glyph pages. Leadership and judiciary are Runes, not a second system. */
export function GovernancePage({ h }: { h: LocalHenge }) {
  const { go } = useNav();
  const store = useCommunity();
  const setHenge = useSetHenge();
  const catalog = useGlyphCatalog();
  const glyph = catalog.data?.find((g) => g.id === 'verafy/governance');
  const read = readGovernance(h.henge);
  const [view, setView] = useState<View>('overview');
  const [preview, setPreview] = useState<LeadershipStyle>(read.config.style);
  const [enforcement, setEnforcement] = useState<Enforcement>(read.judiciary.enforcement);
  const [jurySize, setJurySize] = useState(read.judiciary.jurySize);
  const [docs, setDocs] = useState<JuryDocumentId[]>([...read.judiciary.documents]);
  const [status, setStatus] = useState<string | null>(null);
  const example = /\(example\)/i.test(h.henge.name) || h.henge.id.includes('example');
  const proposals = store.proposals(h.key).filter((p) => p.status === 'open');
  const topic =
    view === 'judiciary' || view === 'case'
      ? 'Cases, the jury, and whether a ruling is applied.'
      : view === 'constitution'
        ? 'Immutable clauses, and who can change them.'
        : view === 'proposals'
          ? 'Open proposals. A vote is recorded here. Closing is not run yet.'
          : 'How this Henge decides, and how a case is judged.';

  const propose = async (changes: Record<string, unknown>, title: string) => {
    setStatus(null);
    const plan = await window.swarm.henges.planRunes({ key: h.key, glyphId: 'verafy/governance', changes });
    if (!plan) return setStatus('The Governance Glyph is not available on this computer.');
    if (plan.issues.length) return setStatus(plan.issues.map((i) => i.message).join(' '));
    const applied = await window.swarm.henges.applyRunes({ key: h.key, glyphId: 'verafy/governance', changes });
    if (!applied.ok) return setStatus(applied.issues.map((i) => i.message).join(' '));
    if (applied.applied.length) setHenge(applied.henge);
    if (!Object.keys(applied.proposal).length) return setStatus(applied.applied.length ? 'Saved into the .henge file.' : 'Nothing to change.');
    const opened = await store.openProposal({
      hengeId: h.key,
      channelId: 'proposals',
      glyphId: 'verafy/governance',
      title,
      body: 'Rune change. Nothing in the .henge file changes until this proposal passes.',
      changes: applied.proposal,
    });
    if (!opened.ok) return setStatus(`Not written into the file. It needs a passed proposal. ${opened.message}`);
    setStatus(`Proposal #${opened.value.number} is open in #proposals. It takes effect only if it passes. Closing the vote is not run by a Glyph workflow yet.`);
    setView('proposals');
  };

  return (
    <main className="hg-main" aria-label="Governance" data-testid="governance">
      <header className="hg-main-head">
        <span style={{ color: '#ff7a85', display: 'inline-flex' }}>
          <GlyphIcon size={16} />
        </span>
        <span>Governance</span>
        <span className="hg-tag glyph">Glyph</span>
        <span className="hg-topic">{topic}</span>
        <span className="hg-faint hg-mono" style={{ marginLeft: 'auto', fontSize: 12, flex: 'none' }}>
          verafy / governance, v{glyph?.version ?? '1.0.0'}
        </span>
      </header>
      <div className="hg-gov-scroll">
        <nav className="hg-gov-sub" aria-label="Governance sections">
          {(
            [
              ['overview', 'Overview'],
              ['proposals', 'Proposals'],
              ['judiciary', 'Judiciary'],
              ['constitution', 'Constitution'],
            ] as const
          ).map(([id, label]) => (
            <button key={id} type="button" aria-current={view === id || (id === 'judiciary' && view === 'case') ? 'page' : undefined} onClick={() => { setStatus(null); setView(id); }}>
              {label}
            </button>
          ))}
        </nav>

        {view === 'overview' && (
          <Overview
            h={h}
            preview={preview}
            setPreview={setPreview}
            example={example}
            onChangeStyle={() => void propose({ 'leadership.style': preview }, `Leadership style: ${STYLE_LABEL[preview]}`)}
          />
        )}
        {(view === 'overview' || view === 'proposals') && (
          <Proposals h={h} proposals={proposals} example={example} onVote={async (id, choice) => setStatus((await store.vote(id, choice)).ok ? 'Your vote is recorded on this computer. The proposal stays open. Nothing is applied yet.' : 'That vote was not recorded.')} />
        )}
        {view === 'judiciary' && (
          <Judiciary
            enforcement={enforcement}
            setEnforcement={setEnforcement}
            jurySize={jurySize}
            setJurySize={setJurySize}
            appeal={read.judiciary.appealJurySize}
            docs={docs}
            setDocs={setDocs}
            saved={read.judiciary}
            example={example}
            onReset={() => {
              setEnforcement(read.judiciary.enforcement);
              setJurySize(read.judiciary.jurySize);
              setDocs([...read.judiciary.documents]);
              setStatus(null);
            }}
            onPropose={() => {
              const changes: Record<string, unknown> = {};
              if (enforcement !== read.judiciary.enforcement) changes['judiciary.enforcement'] = enforcement;
              if (jurySize !== read.judiciary.jurySize) changes['judiciary.jury_size'] = jurySize;
              if (!sameDocs(docs, read.judiciary.documents)) changes['judiciary.documents'] = docs;
              let appeal = read.judiciary.appealJurySize;
              if (appeal <= jurySize) {
                appeal = jurySize + 2;
                if (appeal > GOVERNANCE_DEFAULTS.appealMax) return setStatus('That jury is too large for an appeal jury that stays odd and larger.');
                changes['judiciary.appeal_jury_size'] = appeal;
              }
              if (!Object.keys(changes).length) return setStatus('Nothing is different from the saved Runes.');
              void propose(changes, 'Judiciary Runes');
            }}
            onOpenCase={() => { setStatus(null); setView('case'); }}
          />
        )}
        {view === 'constitution' && <Constitution h={h} />}
        {view === 'case' && <Case h={h} enforcement={enforcement} jurySize={jurySize} docs={docs} onBack={() => setView('judiciary')} />}

        {status && view !== 'proposals' && (
          <p role="status" className="hg-gov-note">
            {status}
          </p>
        )}
        {view === 'proposals' && status && (
          <p role="status" className="hg-gov-note">
            {status}
          </p>
        )}

        <p className="hg-gov-foot">
          Example data is marked. A test-mode jury runs on this page. A live draw, drand, Prompt Guard, and judiciary.verafy.ai are not running.
        </p>
        <button type="button" className="hg-link" style={{ justifySelf: 'start' }} onClick={() => go({ name: 'henge-settings', key: h.key, section: 'glyph', glyph: 'verafy/governance' })}>
          All Runes
        </button>
      </div>
    </main>
  );
}

function Overview({
  h,
  preview,
  setPreview,
  example,
  onChangeStyle,
}: {
  h: LocalHenge;
  preview: LeadershipStyle;
  setPreview: (s: LeadershipStyle) => void;
  example: boolean;
  onChangeStyle: () => void;
}) {
  const read = readGovernance(h.henge);
  const shown = { ...read.config, style: preview };
  const inForce = preview === read.config.style;
  const threshold = passThreshold(shown);
  const monarch = shown.monarch ?? 'no owner holder';
  const blocked = monarchAct(shown, monarch, { kind: 'amend_immutable' });
  const inside = monarchAct({ ...shown, style: 'constitutional_monarchy' }, monarch, { kind: 'admit' });
  const weights = computationWeights(
    [
      { memberId: 'ada-example', kind: 'verified_task', units: 80, spent: 40 },
      { memberId: 'ben-example', kind: 'contribution_record', units: 10 },
      { memberId: 'cy-example', kind: 'test_swarm_receipt', units: 10 },
    ],
    shown.weightCap,
  );
  return (
    <section aria-label="Leadership style">
      <div className="hg-label">Leadership style</div>
      <div className="hg-style-tabs" role="tablist" aria-label="Leadership style">
        {(Object.keys(STYLE_LABEL) as LeadershipStyle[]).map((id) => (
          <button key={id} type="button" role="tab" aria-selected={preview === id} onClick={() => setPreview(id)}>
            {STYLE_LABEL[id]}
            {read.config.style === id && <span className="hg-faint"> In force</span>}
          </button>
        ))}
      </div>
      <div className="hg-gov-lead">
        <div>
          <h2>{STYLE_LABEL[preview]}</h2>
          <p>{passRuleText(shown)}</p>
        </div>
        <button type="button" className="hg-btn ghost" disabled={inForce} onClick={onChangeStyle}>
          {inForce ? 'In force' : 'Change style'}
        </button>
      </div>
      {preview === 'direct_democracy' && (
        <div className="hg-gov-cards">
          <Card kicker="Who votes" tag="Maintainer, member">
            <p>Members and maintainers in voting.eligible. Agents do not vote.</p>
            {example && <Example />}
          </Card>
          <Card kicker="Pass" tag={pctLabel(threshold)}>
            <p>
              Yes must be at least {pctLabel(threshold)} of votes cast. Quorum {pctLabel(shown.quorum)}. Period {shown.periodHours} hours.
            </p>
            {example && <Example />}
          </Card>
          <Card kicker="Veto" tag="No veto">
            <p>None. A passed proposal takes effect. The owner cannot block it.</p>
          </Card>
        </div>
      )}
      {preview === 'constitutional_monarchy' && (
        <div className="hg-gov-cards">
          <Card kicker="Monarch">
            <p>
              <strong>{monarch}</strong> holds the monarch seat. Named in governance.holders.owner.
            </p>
            {example && <Example />}
          </Card>
          <Card kicker="Can do alone" tag="Inside the constitution">
            <p>{inside.message} This check does not admit anyone.</p>
          </Card>
          <Card kicker="Cannot do alone" tag="Blocked by code">
            <p>{blocked.message}</p>
          </Card>
        </div>
      )}
      {preview === 'computation_weighted' && (
        <>
          <div className="hg-gov-cards">
            <Card kicker="Weight source" tag="Verified work">
              <p>{weights.label}</p>
              <Example />
            </Card>
            <Card kicker="Cap" tag={`${pctLabel(shown.weightCap)} max per member`}>
              <p>
                Configured cap {pctLabel(shown.weightCap)}. With {Object.keys(weights.rawUnits).length} people in the example, the effective cap is {pctLabel(weights.effectiveCap)}.
              </p>
              <Example />
            </Card>
            <Card kicker="Never" tag="No token">
              <p>Spending, credits bought, and tokens do not add weight. Unverified compute does not count.</p>
            </Card>
          </div>
          <div className="hg-gov-card" style={{ marginTop: 12 }}>
            <div className="hg-gov-kicker">
              Example records <Example />
            </div>
            <ul className="hg-gov-weights">
              {Object.entries(weights.rawUnits).map(([id, units]) => (
                <li key={id}>
                  <span>{id}</span>
                  <span className="hg-mono">
                    {units} units, share {pctLabel(weights.shares[id] ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
            <p className="hg-faint" style={{ margin: '8px 0 0', fontSize: 12.5 }}>
              ada-example spent 40 in the example record. That spend is ignored. The shares above are the real weight function.
            </p>
          </div>
        </>
      )}
    </section>
  );
}

function Card({ kicker, tag, children }: { kicker: string; tag?: string; children: ReactNode }) {
  return (
    <article className="hg-gov-card">
      <div className="hg-gov-kicker">{kicker}</div>
      {tag && <div className="hg-gov-tagline">{tag}</div>}
      {children}
    </article>
  );
}

function Proposals({
  h,
  proposals,
  example,
  onVote,
}: {
  h: LocalHenge;
  proposals: ReturnType<ReturnType<typeof useCommunity>['proposals']>;
  example: boolean;
  onVote: (id: string, choice: 'yes' | 'no') => void;
}) {
  const read = readGovernance(h.henge);
  return (
    <section className="hg-gov-card" aria-label="Open proposals">
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
        <div className="hg-gov-kicker">Open proposals</div>
        <div className="hg-faint" style={{ fontSize: 12.5 }}>
          {proposals.length} open {example && proposals.length === 0 && <Example />}
        </div>
      </div>
      {proposals.map((p) => (
        <div key={p.id} className="hg-gov-proposal">
          <div>
            <strong>
              Proposal #{p.number}. {p.title}
            </strong>
            <div className="hg-faint" style={{ fontSize: 12.5, marginTop: 4 }}>
              Needs the {STYLE_LABEL[read.config.style].toLowerCase()} rule. Your vote is stored on this computer.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="hg-btn ghost sm" onClick={() => onVote(p.id, 'yes')}>
              Vote yes
            </button>
            <button type="button" className="hg-btn ghost sm" onClick={() => onVote(p.id, 'no')}>
              Vote no
            </button>
          </div>
        </div>
      ))}
      <div className="hg-gov-proposal" data-testid="example-proposal">
        <div>
          <strong>Proposal #12. Promote learning into strategy.</strong> <Example />
          <div className="hg-faint" style={{ fontSize: 12.5, marginTop: 4 }}>
            Example only. It is not open here, and these buttons do not vote.
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="hg-btn ghost sm" disabled>
            Vote yes
          </button>
          <button type="button" className="hg-btn ghost sm" disabled>
            Vote no
          </button>
        </div>
      </div>
    </section>
  );
}

function Judiciary({
  enforcement,
  setEnforcement,
  jurySize,
  setJurySize,
  appeal,
  docs,
  setDocs,
  saved,
  example,
  onReset,
  onPropose,
  onOpenCase,
}: {
  enforcement: Enforcement;
  setEnforcement: (e: Enforcement) => void;
  jurySize: number;
  setJurySize: (n: number) => void;
  appeal: number;
  docs: JuryDocumentId[];
  setDocs: (d: JuryDocumentId[]) => void;
  saved: { enforcement: Enforcement; jurySize: number; documents: readonly JuryDocumentId[] };
  example: boolean;
  onReset: () => void;
  onPropose: () => void;
  onOpenCase: () => void;
}) {
  const dirty = enforcement !== saved.enforcement || jurySize !== saved.jurySize || !sameDocs(docs, saved.documents);
  const toggle = (id: JuryDocumentId) => {
    if (id === 'constitution' || id === 'filing_and_evidence') return;
    setDocs(docs.includes(id) ? docs.filter((d) => d !== id) : [...docs, id]);
  };
  const majority = Math.floor(jurySize / 2) + 1;
  return (
    <section aria-label="Judiciary" style={{ display: 'grid', gap: 12 }}>
      <article className="hg-gov-card hg-gov-row">
        <div>
          <div className="hg-gov-kicker">Rune</div>
          <h3>Enforcement</h3>
          <p>Enforced: code carries out a typed remedy. Unenforced: the ruling is published and nothing is applied. Changing this Rune needs a member vote.</p>
        </div>
        <div className="hg-style-tabs" role="radiogroup" aria-label="Enforcement" style={{ minWidth: 280 }}>
          {(['enforced', 'unenforced'] as const).map((id) => (
            <button key={id} type="button" role="radio" aria-checked={enforcement === id} onClick={() => setEnforcement(id)}>
              {id === 'enforced' ? 'Enforced' : 'Unenforced'}
            </button>
          ))}
        </div>
      </article>
      <article className="hg-gov-card hg-gov-row">
        <div>
          <div className="hg-gov-kicker">Rune</div>
          <h3>Jury size</h3>
          <p>
            How many agent seats sit on a first jury. Must be odd. {example && <Example />} Appeal jury is larger.
          </p>
          <p className="hg-faint" style={{ fontSize: 12.5 }}>
            Changing this Rune needs a member vote.
          </p>
        </div>
        <div>
          <div className="hg-stepper" aria-label="Jury size">
            <button type="button" aria-label="Fewer jurors" disabled={jurySize <= GOVERNANCE_DEFAULTS.juryMin} onClick={() => setJurySize(jurySize - 2)}>
              -
            </button>
            <span className="hg-mono">{jurySize}</span>
            <span className="hg-faint">agents</span>
            <button type="button" aria-label="More jurors" disabled={jurySize >= GOVERNANCE_DEFAULTS.juryMax} onClick={() => setJurySize(jurySize + 2)}>
              +
            </button>
          </div>
          <p className="hg-faint" style={{ fontSize: 12.5, marginTop: 8, textAlign: 'right' }}>
            Appeal jury {appeal <= jurySize ? jurySize + 2 : appeal}. Majority {majority} of {jurySize}.
          </p>
        </div>
      </article>
      <article className="hg-gov-card">
        <div className="hg-gov-kicker">Rune</div>
        <h3>Documents the jury considers</h3>
        <p>Only checked documents go into the juror context. The case page shows exactly what each seat received. Constitution and the filing stay on.</p>
        <ul className="hg-doc-list">
          {JURY_DOCUMENTS.map((id) => (
            <li key={id}>
              <label>
                <input className="hg-check" type="checkbox" checked={docs.includes(id)} disabled={id === 'constitution' || id === 'filing_and_evidence'} onChange={() => toggle(id)} />
                <span>
                  <strong>{DOC_LABEL[id].title}</strong>
                  <span className="hg-faint"> {DOC_LABEL[id].detail}</span>
                </span>
              </label>
            </li>
          ))}
          <li>
            <label>
              <input className="hg-check" type="checkbox" disabled checked={false} readOnly />
              <span>
                <strong>Chat outside the filing</strong>
                <span className="hg-faint"> Not a jury document. It is not copied into the juror context.</span>
              </span>
            </label>
          </li>
        </ul>
      </article>
      <article className="hg-gov-card hg-gov-row">
        <div>
          <div className="hg-gov-kicker">
            Open case {example && <Example />}
          </div>
          <h3>Was the contribution credited correctly?</h3>
          <p>
            {jurySize} agent seats. {enforcement === 'enforced' ? 'Enforced' : 'Unenforced'}. {docs.length} documents in context.
          </p>
        </div>
        <button type="button" className="hg-btn ghost" onClick={onOpenCase}>
          Open case
        </button>
      </article>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
        <button type="button" className="hg-btn ghost" disabled={!dirty} onClick={onReset}>
          Reset
        </button>
        <button type="button" className="hg-btn primary" onClick={onPropose}>
          Propose changes
        </button>
      </div>
    </section>
  );
}

function Constitution({ h }: { h: LocalHenge }) {
  const clauses = h.henge.governance.constitution.immutable;
  return (
    <section className="hg-gov-card" aria-label="Constitution">
      <div className="hg-gov-kicker">Immutable clauses</div>
      <h2 style={{ fontSize: 22, margin: '8px 0' }}>What code will not let a monarch change alone</h2>
      <p className="hg-muted">These are the clauses in this .henge file. A constitution version history, with a hash per version, is specified and not built on this screen.</p>
      <ol className="hg-clause-list">
        {clauses.map((c) => (
          <li key={c}>{c}</li>
        ))}
      </ol>
      {clauses.length === 0 && <p>This file lists no immutable clauses.</p>}
    </section>
  );
}

function Case({ h, enforcement, jurySize, docs, onBack }: { h: LocalHenge; enforcement: Enforcement; jurySize: number; docs: readonly JuryDocumentId[]; onBack: () => void }) {
  const clauses = h.henge.governance.constitution.immutable.join('\n');
  const filing = 'Example filing. A member says a verified task was not credited. This text is example data, not a live dispute.';
  const bodies: Record<JuryDocumentId, { title: string; detail: string; body: string }> = {
    constitution: { title: 'Constitution', detail: 'Immutable clauses in force in this file', body: clauses || 'No immutable clauses in this file.' },
    henge_file: { title: '.henge file', detail: `Version ${h.henge.version}`, body: `${h.henge.name}, id ${h.henge.id}, version ${h.henge.version}` },
    code_of_conduct: { title: 'Code of conduct', detail: 'Not a separate GOVERNANCE.md on this screen', body: 'The conduct block is in the .henge file. This case passes that note only when the document is selected.' },
    filing_and_evidence: { title: 'Filing and evidence', detail: 'Example filing, no evidence files attached', body: filing },
    contribution_records: { title: 'Contribution records', detail: 'Example record', body: 'Example record rec-1, 0 units, not accepted. Example data.' },
    hips: { title: 'Relevant HIPs', detail: 'HIP-0015 if selected', body: 'HIP-0015 leadership and judiciary. Included only when selected.' },
  };
  const selected = docs.filter((id) => bodies[id]);
  const remedy: Remedy = { type: 'credit_contribution', recordId: 'rec-1', decision: 'accept' };
  const dissent: Remedy = { type: 'no_action' };
  const seats = Array.from({ length: jurySize }, (_, i) => ({
    agentId: `juror-${i + 1}`,
    remedy: i < Math.floor(jurySize / 2) + 1 ? remedy : dissent,
  }));
  const result = runTestJury({
    jurySize,
    enforcement,
    documents: selected.map((id) => ({ id, title: bodies[id].title, body: bodies[id].body })),
    seats,
    ledger: { contributions: { 'rec-1': { units: 0, accepted: false } }, members: {}, treasury: {}, votes: {}, splits: {} },
  });
  return (
    <section aria-label="Case" data-testid="governance-case">
      <button type="button" className="hg-link" onClick={onBack}>
        Judiciary
      </button>
      <div className="hg-gov-case-title">
        <h2>Was the contribution credited correctly?</h2>
        <span className="hg-tag pending">Test mode</span>
        <Example />
      </div>
      <div className="hg-gov-case">
        <article className="hg-gov-card">
          <div className="hg-gov-kicker">Documents the jury considers</div>
          <ul className="hg-context-list">
            {JURY_DOCUMENTS.map((id) => {
              const given = result.documentsReceived.includes(id);
              return (
                <li key={id}>
                  <div>
                    <strong>{bodies[id].title}</strong>
                    <div className="hg-faint" style={{ fontSize: 12.5 }}>{bodies[id].detail}</div>
                  </div>
                  <span className={`hg-tag ${given ? 'human' : 'plain'}`}>{given ? 'In context' : 'Not given'}</span>
                </li>
              );
            })}
          </ul>
          <p className="hg-faint" style={{ fontSize: 12.5 }}>
            Same set for every seat. Prompt Guard has not been run. drand was not called. These seats are local procedure agents, not outside models.
          </p>
        </article>
        <article className="hg-gov-card">
          <div className="hg-gov-kicker">
            Jury, {result.jurySize} agents, {enforcement}
          </div>
          <ul className="hg-context-list">
            {result.seats.map((seat) => (
              <li key={seat.agentId}>
                <div>
                  <strong>
                    J{seat.seat} {seat.agentId}
                  </strong>
                  <div className="hg-faint hg-mono" style={{ fontSize: 12 }}>
                    {seat.remedy.type}
                  </div>
                </div>
                <span className="hg-tag agent">Agent</span>
              </li>
            ))}
          </ul>
          <p>{result.note}</p>
          <p className="hg-faint" style={{ fontSize: 12.5 }}>
            {result.applied
              ? 'The example ledger accepted rec-1. That ledger is the test, not this Henge\'s Treasury.'
              : 'The example ledger was not changed.'}
          </p>
        </article>
      </div>
    </section>
  );
}
