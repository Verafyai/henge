'use client';

import {
  HENGE_HENGE,
  runCommand,
  shouldOfferDefaultHenge,
  TestSwarm,
  type BlockView,
  type DefaultHengePrefs,
  type PrivacyLevel,
  type SwarmSnapshot,
} from '@swarm-explorer/henge-chain';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

/** Where the snapshot comes from: a swarm running in this tab, or the CLI's HTTP server. */
interface Driver {
  kind: 'in-browser' | 'cli';
  tick(): Promise<SwarmSnapshot>;
  cmd(line: string): Promise<string>;
}

function localDriver(): Driver {
  const swarm = new TestSwarm();
  return {
    kind: 'in-browser',
    tick: async () => {
      await swarm.tick();
      return swarm.snapshot();
    },
    cmd: async (line) => runCommand(swarm, line),
  };
}

function cliDriver(base: string): Driver {
  return {
    kind: 'cli',
    tick: async () => (await fetch(`${base}/state`)).json() as Promise<SwarmSnapshot>,
    cmd: async (line) => ((await (await fetch(`${base}/cmd`, { method: 'POST', body: JSON.stringify({ cmd: line }) })).json()) as { out: string }).out,
  };
}

const PREFS_KEY = 'henge.defaultHenge';
const JOINED_KEY = 'henge.joined';

function readPrefs(): { prefs: DefaultHengePrefs; joined: string[] } {
  try {
    return { prefs: JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}') as DefaultHengePrefs, joined: JSON.parse(localStorage.getItem(JOINED_KEY) ?? '[]') as string[] };
  } catch {
    return { prefs: {}, joined: [] };
  }
}

const short = (h: string) => h.replace('sha256-', '').slice(0, 8);
const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString('en-US') : n.toFixed(2));

const TX_COLOR: Record<string, string> = {
  join: '#8fb4ff',
  bond: '#3fd0a8',
  unbond: '#e0b862',
  withdraw: '#e0b862',
  leave: '#9a9ea6',
  heartbeat: '#3a3b40',
  vrf: '#b69cff',
  job: '#c9ccd1',
  receipt: '#e6e8eb',
  attest: '#3fd0a8',
  fraud_proof: '#ff2a3d',
  hip_vote: '#b69cff',
  shielded: '#ff7a85',
};

function Lock({ kind }: { kind: 'encrypted' | 'shielded' }) {
  return (
    <svg viewBox="0 0 12 12" width="10" height="10" aria-label={kind} role="img" className={`cx-lock cx-lock-${kind}`}>
      <rect x="2" y="5.2" width="8" height="5.8" rx="1.2" fill="currentColor" />
      <path d="M3.8 5.2V3.8a2.2 2.2 0 0 1 4.4 0v1.4" fill="none" stroke="currentColor" strokeWidth="1.3" />
    </svg>
  );
}

function BlockCard({ b, selected, onPick }: { b: BlockView; selected: boolean; onPick: () => void }) {
  const real = b.txs.filter((t) => t.type !== 'heartbeat');
  return (
    <button type="button" className={`cx-block${selected ? ' is-sel' : ''}${b.slashes ? ' is-slash' : ''}`} onClick={onPick} aria-pressed={selected}>
      <span className="cx-block-h">#{b.height}</span>
      <span className="cx-mono cx-faint">{short(b.hash)}</span>
      <span className="cx-dots" aria-hidden="true">
        {real.slice(0, 24).map((t, i) => (
          <i key={i} className={`cx-dot${t.ok ? '' : ' is-fail'}${t.lock !== 'none' ? ' is-lock' : ''}`} style={{ background: t.lock === 'shielded' ? '#ff7a85' : TX_COLOR[t.type] ?? '#6b6e75' }} />
        ))}
      </span>
      <span className="cx-chips">
        <span className="cx-chip">{real.length} tx</span>
        {b.cert ? <span className="cx-chip cx-chip-ok">final r{b.cert.rounds}</span> : null}
        {b.anchored ? <span className="cx-chip cx-chip-info">anchored</span> : null}
        {b.slashes ? <span className="cx-chip cx-chip-red">slash</span> : null}
        {b.shielded ? (
          <span className="cx-chip cx-chip-lock">
            <Lock kind="shielded" /> {b.shielded}
          </span>
        ) : null}
      </span>
    </button>
  );
}

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="cx-stat">
      <span className="cx-stat-v">{value}</span>
      {sub ? <span className="cx-stat-sub">{sub}</span> : null}
      <span className="cx-stat-l">{label}</span>
    </div>
  );
}

export function ChainConsole() {
  const driverRef = useRef<Driver | null>(null);
  const [snap, setSnap] = useState<SwarmSnapshot | null>(null);
  const [running, setRunning] = useState(true);
  const [picked, setPicked] = useState<number | null>(null);
  const [me, setMe] = useState('member-1');
  const [amount, setAmount] = useState('50');
  const [out, setOut] = useState('');
  const [offer, setOffer] = useState(false);
  const [joined, setJoined] = useState(false);
  const [driverKind, setDriverKind] = useState<Driver['kind'] | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const remote = p.get('swarm');
    driverRef.current = remote ? cliDriver(remote) : localDriver();
    const kind = driverRef.current.kind;
    const { prefs, joined: j } = readPrefs();
    // Read browser-only state after mount, outside the effect body, so SSR and hydration agree.
    queueMicrotask(() => {
      setDriverKind(kind);
      setJoined(j.includes(HENGE_HENGE.id));
      setOffer(shouldOfferDefaultHenge(j, prefs));
      if (p.get('paused') === '1') setRunning(false);
    });
  }, []);

  const step = useCallback(async () => {
    if (!driverRef.current || busy.current) return;
    busy.current = true;
    try {
      setSnap(await driverRef.current.tick());
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    void step();
  }, [step]);

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => void step(), 1100);
    return () => clearInterval(t);
  }, [running, step]);

  const cmd = useCallback(async (line: string) => {
    if (!driverRef.current) return;
    setOut(await driverRef.current.cmd(line));
  }, []);

  const joinDefault = (join: boolean) => {
    const { prefs, joined: j } = readPrefs();
    const nextJoined = join ? [...new Set([...j, HENGE_HENGE.id])] : j.filter((x) => x !== HENGE_HENGE.id);
    localStorage.setItem(JOINED_KEY, JSON.stringify(nextJoined));
    localStorage.setItem(PREFS_KEY, JSON.stringify(join ? { ...prefs, left: false } : { ...prefs, ...(joined ? { left: true } : { dismissed: true }) }));
    setJoined(join);
    setOffer(false);
  };

  const block = useMemo(() => snap?.blocks.find((b) => b.height === picked) ?? snap?.blocks.at(-1), [snap, picked]);
  const mine = snap?.members.find((m) => m.id === me);
  const m = snap?.metrics;
  const blocks = snap?.blocks.slice(-12) ?? [];

  return (
    <div className="cx">
      <div className="cx-wrap">
        {offer ? (
          <section className="cx-join" aria-label="Default Henge">
            <div>
              <p className="cx-kicker">// DEFAULT HENGE</p>
              <h2>Join the {HENGE_HENGE.name}</h2>
              <p className="cx-muted">{HENGE_HENGE.summary} Every Henge install ships with it. You can leave any time.</p>
            </div>
            <div className="cx-row">
              <button type="button" className="cx-btn cx-btn-primary" onClick={() => joinDefault(true)}>
                Join Henge Henge
              </button>
              <button type="button" className="cx-btn cx-btn-ghost" onClick={() => joinDefault(false)}>
                Not now
              </button>
            </div>
          </section>
        ) : null}

        <header className="cx-head">
          <div>
            <p className="cx-kicker">
              // LOCAL CHAIN <span className="cx-test">TEST</span>
            </p>
            <h1>{joined ? `${HENGE_HENGE.name} test chain` : 'Test chain'}</h1>
            <p className="cx-muted">
              {snap ? `${snap.hengeId} · ${driverKind === 'cli' ? 'attached to pnpm henge:testswarm' : 'Test Swarm running in this tab'} · test tokens only, no real funds` : 'Starting the Test Swarm'}
              {joined ? (
                <>
                  {' · '}
                  <button type="button" className="cx-link" onClick={() => joinDefault(false)}>
                    Leave Henge Henge
                  </button>
                </>
              ) : null}
            </p>
          </div>
          <div className="cx-row">
            <button type="button" className="cx-btn cx-btn-ghost" onClick={() => setRunning((r) => !r)}>
              {running ? 'Pause' : 'Run'}
            </button>
            <button type="button" className="cx-btn cx-btn-ghost" onClick={() => void step()} disabled={running}>
              Step
            </button>
            <button type="button" className="cx-btn cx-btn-primary" onClick={() => void cmd('job')}>
              Submit test job
            </button>
          </div>
        </header>

        <section className="cx-controls" aria-label="Swarm controls">
          <div className="cx-seg" role="group" aria-label="Private mode">
            <span className="cx-label">Private mode</span>
            {(['off', 'encrypted', 'shielded'] as PrivacyLevel[]).map((lv) => (
              <button key={lv} type="button" className={snap?.privacy === lv ? 'is-on' : ''} aria-pressed={snap?.privacy === lv} onClick={() => void cmd(`private ${lv}`)}>
                {lv === 'off' ? 'Off' : lv === 'encrypted' ? 'Encrypted' : 'Shielded'}
              </button>
            ))}
          </div>
          <div className="cx-seg" role="group" aria-label="Phase">
            <span className="cx-label">Ordering</span>
            <button type="button" className={snap?.phase === 1 ? 'is-on' : ''} onClick={() => void cmd('phase 1')}>
              Single sequencer
            </button>
            <button type="button" className={snap?.phase === 2 ? 'is-on' : ''} onClick={() => void cmd('phase 2')}>
              Committee
            </button>
          </div>
          <div className="cx-seg" role="group" aria-label="Ecash">
            <span className="cx-label">Ecash</span>
            <button type="button" className={snap?.ecash ? 'is-on' : ''} onClick={() => void cmd(snap?.ecash ? 'ecash off' : 'ecash on')}>
              {snap?.ecash ? 'On' : 'Off'}
            </button>
          </div>
          <div className="cx-row">
            <button type="button" className="cx-btn cx-btn-quiet" onClick={() => void cmd('add')}>
              Add member
            </button>
            <button type="button" className="cx-btn cx-btn-quiet" onClick={() => void cmd('add agent')}>
              Add bonded agent
            </button>
            <button type="button" className="cx-btn cx-btn-red" onClick={() => void cmd('cheat member-2')}>
              Fake a receipt
            </button>
            <button type="button" className="cx-btn cx-btn-red" onClick={() => void cmd('doublesign')}>
              Sequencer double-sign
            </button>
          </div>
        </section>
        {out ? <p className="cx-out cx-mono">{out}</p> : null}

        <section className="cx-metrics" aria-label="Key metrics">
          <Stat label="Height" value={m ? fmt(m.height) : '-'} sub={m ? `epoch ${m.epoch}` : undefined} />
          <Stat label="Block build" value={m ? `${m.avgBlockBuildMs} ms` : '-'} sub="avg, last 10" />
          <Stat label="Pending" value={m ? fmt(m.pending) : '-'} sub="mempool" />
          <Stat label="Anchor lag" value={m ? `${m.anchorLag}` : '-'} sub={m ? `${m.anchors} checkpoints` : undefined} />
          <Stat label="Finality" value={m ? (snap?.phase === 2 ? (m.lastFinalityRounds ? `${m.lastFinalityRounds} round${m.lastFinalityRounds > 1 ? 's' : ''}` : 'waiting') : 'sequencer') : '-'} sub={m ? `${m.finalizedBlocks} BLS certs` : undefined} />
          <Stat label="Bonded" value={m ? fmt(m.bondedTest) : '-'} sub="TEST" />
          <Stat label="Pass rate" value={m?.passRateBps != null ? `${(m.passRateBps / 100).toFixed(0)}%` : '-'} sub={m ? `${m.checks} spot checks` : undefined} />
          <Stat label="Committee" value={m ? `${m.committee}` : '-'} sub={m ? `seats (${m.committeeRange[0]} to ${m.committeeRange[1]} at scale)` : undefined} />
          <Stat label="Slashed" value={m ? fmt(m.slashedTest) : '-'} sub={m ? `${m.slashes} slashes` : undefined} />
          <Stat label="Ecash" value={m ? fmt(m.ecashPayments) : '-'} sub={m ? `payments, ${m.ecashVolume} units` : undefined} />
          <Stat label="Shielded" value={m ? fmt(m.shieldedTxs) : '-'} sub={m ? `pool ${fmt(m.shieldedPoolTest)} TEST` : undefined} />
          <Stat label="Sealed" value={m ? `${Math.round(m.sealedBytes / 1024)} KB` : '-'} sub={m ? `${m.coverMessages} cover msgs` : undefined} />
        </section>

        <section className="cx-viz" aria-label="Block visualizer">
          <div className="cx-viz-head">
            <h2>Block visualizer</h2>
            <span className="cx-mono cx-faint">sequencer: host · {snap?.phase === 2 ? 'committee BLS finality' : 'single sequencer'}</span>
          </div>
          <div className="cx-strip">
            {blocks.map((b) => (
              <BlockCard key={b.hash} b={b} selected={block?.height === b.height} onPick={() => setPicked(b.height)} />
            ))}
          </div>
          {block ? (
            <div className="cx-detail">
              <div className="cx-kv">
                <span>Block</span>
                <b>#{block.height}</b>
                <span>Hash</span>
                <b className="cx-mono">{short(block.hash)}</b>
                <span>Parent</span>
                <b className="cx-mono">{short(block.prevHash)}</b>
                <span>State root</span>
                <b className="cx-mono">{short(block.stateRoot)}</b>
                <span>Proposer</span>
                <b>{block.proposer}</b>
                <span>Finality</span>
                <b>{block.cert ? `${block.cert.rounds} round, ${block.cert.signers} signers, ${(block.cert.stakeBps / 100).toFixed(0)}% stake` : snap?.phase === 2 ? 'not finalized' : 'sequencer signed'}</b>
                <span>Anchor</span>
                <b className="cx-mono">{block.anchored ?? 'not an epoch edge'}</b>
              </div>
              <ul className="cx-txs">
                {block.txs
                  .filter((t) => t.type !== 'heartbeat')
                  .map((t, i) => (
                    <li key={i} className={`${t.ok ? '' : 'is-fail'}${t.lock !== 'none' ? ' is-lock' : ''}`}>
                      <i className="cx-dot" style={{ background: t.lock === 'shielded' ? '#ff7a85' : TX_COLOR[t.type] ?? '#6b6e75' }} />
                      <span className="cx-mono cx-type">{t.type}</span>
                      {t.lock !== 'none' ? <Lock kind={t.lock} /> : null}
                      <span>{t.lock === 'shielded' && t.label === 'shielded transfer' ? <span className="cx-redact">shielded transfer: amount and owners hidden</span> : t.label}</span>
                      <span className="cx-faint cx-from">{t.from}</span>
                      {t.ok ? null : <span className="cx-err">{t.error}</span>}
                    </li>
                  ))}
                {block.txs.filter((t) => t.type !== 'heartbeat').length === 0 ? <li className="cx-faint">Heartbeats only.</li> : null}
              </ul>
            </div>
          ) : null}
        </section>

        <div className="cx-grid">
          <section className="cx-panel" aria-label="Bond, stake and validate">
            <h2>Bond, stake and validate</h2>
            <label className="cx-label" htmlFor="cx-me">
              Acting as
            </label>
            <select id="cx-me" className="cx-input" value={me} onChange={(e) => setMe(e.target.value)}>
              {snap?.members.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.id} {x.agent ? '(agent)' : ''}
                </option>
              ))}
            </select>
            {mine ? (
              <>
                <div className="cx-kv">
                  <span>Status</span>
                  <b className={mine.bondedTest > 0 ? 'cx-ok' : 'cx-pending'}>{!mine.active ? 'Left' : mine.bondedTest > 0 ? 'Bonded' : mine.unbondingTest > 0 ? 'Unbonding' : 'Not bonded'}</b>
                  <span>Bond</span>
                  <b>{fmt(mine.bondedTest)} TEST</b>
                  <span>Unbonding</span>
                  <b>{mine.unbondingTest ? `${fmt(mine.unbondingTest)} TEST, unlocks at #${mine.unlockHeight}` : 'none'}</b>
                  <span>Free balance</span>
                  <b>{fmt(mine.balanceTest)} TEST</b>
                  <span>Committee</span>
                  <b>{mine.onCommittee ? 'Seated this epoch' : 'Not seated'}</b>
                  <span>Rewards</span>
                  <b className="cx-ok">{fmt(mine.rewardsTest)} TEST</b>
                  <span>Slashed</span>
                  <b className={mine.slashedTest ? 'cx-red' : ''}>{fmt(mine.slashedTest)} TEST</b>
                  <span>Reputation</span>
                  <b>{mine.reputation} / 1000</b>
                  <span>Ecash</span>
                  <b>{mine.ecash} units</b>
                </div>
                <div className="cx-row">
                  <input className="cx-input cx-amt" inputMode="decimal" aria-label="Amount in TEST" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  <button type="button" className="cx-btn cx-btn-primary" onClick={() => void cmd(`bond ${me} ${amount}`)}>
                    Bond
                  </button>
                  <button type="button" className="cx-btn cx-btn-ghost" onClick={() => void cmd(`unbond ${me} ${amount}`)}>
                    Unbond
                  </button>
                  <button type="button" className="cx-btn cx-btn-ghost" onClick={() => void cmd(`withdraw ${me}`)}>
                    Withdraw
                  </button>
                </div>
                <p className="cx-fine">Unbonding waits out a cooldown and stays slashable until it ends. Withdraw moves matured unbonding stake and the free TEST balance to withdrawable. Test mode: TEST tokens from a faucet on a mock Solana program.</p>
              </>
            ) : null}
          </section>

          <section className="cx-panel cx-members" aria-label="Swarm members">
            <h2>Swarm</h2>
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Kind</th>
                  <th>Bond</th>
                  <th>Rep</th>
                  <th>Jobs</th>
                  <th>Seat</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {snap?.members.map((x) => (
                  <tr key={x.id} className={x.active ? '' : 'is-gone'}>
                    <td>
                      <i className={`cx-pip${x.online && x.active ? ' is-on' : ''}`} />
                      {x.id}
                      {x.cheater ? <span className="cx-chip cx-chip-red">cheat armed</span> : null}
                    </td>
                    <td>
                      <span className={`cx-tag ${x.agent ? 'cx-tag-agent' : 'cx-tag-human'}`}>{x.agent ? 'AGENT' : 'HUMAN'}</span>
                    </td>
                    <td className="cx-mono">{fmt(x.bondedTest)}</td>
                    <td className="cx-mono">{x.reputation}</td>
                    <td className="cx-mono">{x.jobsDone}</td>
                    <td>{x.onCommittee ? <span className="cx-chip cx-chip-ok">seated</span> : <span className="cx-faint">-</span>}</td>
                    <td className="cx-actions">
                      {x.id !== 'host' && x.active ? (
                        <>
                          <button type="button" className="cx-link" onClick={() => void cmd(`${x.online ? 'offline' : 'online'} ${x.id}`)}>
                            {x.online ? 'offline' : 'online'}
                          </button>
                          <button type="button" className="cx-link" onClick={() => void cmd(`cheat ${x.id}`)}>
                            cheat
                          </button>
                          <button type="button" className="cx-link" onClick={() => void cmd(`remove ${x.id}`)}>
                            remove
                          </button>
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="cx-panel cx-log" aria-label="Events">
            <h2>Events</h2>
            <ol>
              {snap?.log
                .slice(-16)
                .reverse()
                .map((l, i) => (
                  <li key={`${l.height}-${i}-${l.text}`} className={`cx-ev cx-ev-${l.kind}`}>
                    <span className="cx-mono cx-faint">#{l.height}</span> <span className="cx-mono cx-evk">{l.kind}</span> {l.text}
                  </li>
                ))}
            </ol>
          </section>
        </div>
        <p className="cx-fine">
          Real: signatures, state roots, replay, fraud proofs, slashing, BLS finality, ecash blind signatures, Private mode encryption. Mock: the Solana program and anchor, the ZK prover (a trusted signer, not zero knowledge), the inference model (deterministic) unless you pass a local model to the CLI. See hips/.
        </p>
      </div>
    </div>
  );
}
