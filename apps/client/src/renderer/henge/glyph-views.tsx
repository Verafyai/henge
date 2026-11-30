import { AssetNode, fixtureGenerated, fixtureTexture, Repo, runCommand, TestSwarm, testKeys, type SwarmSnapshot } from '@swarm-explorer/henge-chain';
import { useEffect, useState } from 'react';
import type { LocalHenge } from '../../shared/henge';
import { useUi } from './data';
import { Frame, glyphInstalled, HengeColumn } from './shell';

function Gate({ h, title, body }: { h: LocalHenge; title: string; body: string }) {
  const ui = useUi();
  return (
    <Frame
      column={<HengeColumn h={h} />}
      main={
        <main className="hg-main" style={{ padding: 28 }}>
          <p className="hg-kicker">{title}</p>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>{title} is not added</h1>
          <p className="hg-muted" style={{ marginTop: 8, maxWidth: 520 }}>{body}</p>
          <button type="button" className="hg-btn primary" style={{ marginTop: 16 }} onClick={() => ui.openAddGlyph(h.key)}>
            Add a Glyph
          </button>
        </main>
      }
    />
  );
}

function useChain() {
  const [swarm] = useState(() => new TestSwarm({ members: 3, agents: 0, phase: 1, ecash: false }));
  const [snap, setSnap] = useState<SwarmSnapshot | null>(null);
  const [out, setOut] = useState('');
  const [amount, setAmount] = useState('10');
  const [me, setMe] = useState('member-1');
  const refresh = async (blocks = 1) => {
    for (let i = 0; i < blocks; i++) await swarm.tick();
    setSnap(swarm.snapshot());
  };
  useEffect(() => {
    let live = true;
    void (async () => {
      for (let i = 0; i < 2; i++) await swarm.tick();
      if (live) setSnap(swarm.snapshot());
    })();
    return () => {
      live = false;
    };
  }, [swarm]);
  const act = async (line: string) => {
    setOut(runCommand(swarm, line));
    await swarm.tick();
    setSnap(swarm.snapshot());
  };
  return { snap, out, amount, setAmount, me, setMe, act, refresh };
}

/** Bond panel on the desktop client. Shown only after Swarm Chain is added. TEST tokens. */
export function ChainView({ h }: { h: LocalHenge }) {
  const chain = useChain();
  if (!glyphInstalled(h, 'verafy/swarm-chain')) {
    return <Gate h={h} title="Swarm Chain" body="This Henge does not run a chain until someone adds the Swarm Chain Glyph. chain.enabled in a file does not install it." />;
  }
  const mine = chain.snap?.members.find((m) => m.id === chain.me);
  return (
    <Frame
      column={<HengeColumn h={h} />}
      main={
        <main className="hg-main" style={{ padding: 28, overflowY: 'auto' }} aria-label="Bond, stake and validate">
          <p className="hg-kicker">CHAIN <span className="hg-tag plain">TEST</span></p>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>Bond, stake and validate</h1>
          <p className="hg-muted" style={{ marginTop: 8, maxWidth: 560 }}>
            TEST tokens from a faucet. Withdraw moves matured unbonding stake and the free balance to withdrawable. No real funds. The anchor is a mock program.
          </p>
          <label className="hg-label" htmlFor="bond-me" style={{ display: 'block', marginTop: 18 }}>
            Acting as
          </label>
          <select id="bond-me" className="hg-input" value={chain.me} onChange={(e) => chain.setMe(e.target.value)} style={{ maxWidth: 280 }}>
            {(chain.snap?.members ?? []).map((m) => (
              <option key={m.id} value={m.id}>
                {m.id}
              </option>
            ))}
          </select>
          {mine && (
            <div className="hg-card" style={{ marginTop: 16, padding: 16, maxWidth: 520 }}>
              <p>Bond {mine.bondedTest} TEST</p>
              <p>Unbonding {mine.unbondingTest} TEST{mine.unlockHeight != null ? `, unlocks at #${mine.unlockHeight}` : ''}</p>
              <p>Free balance {mine.balanceTest} TEST</p>
              <p>Withdrawable {mine.withdrawableTest} TEST</p>
              <div style={{ display: 'flex', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                <input className="hg-input" style={{ width: 100 }} aria-label="Amount in TEST" value={chain.amount} onChange={(e) => chain.setAmount(e.target.value)} />
                <button type="button" className="hg-btn primary" onClick={() => void chain.act(`bond ${chain.me} ${chain.amount}`)}>
                  Bond
                </button>
                <button type="button" className="hg-btn ghost" onClick={() => void chain.act(`unbond ${chain.me} ${chain.amount}`)}>
                  Unbond
                </button>
                <button type="button" className="hg-btn ghost" onClick={() => void chain.act(`withdraw ${chain.me}`)}>
                  Withdraw
                </button>
                <button type="button" className="hg-btn ghost" onClick={() => void chain.refresh(10)}>
                  Produce 10 blocks
                </button>
              </div>
              {chain.out ? <p className="hg-mono" style={{ marginTop: 10 }}>{chain.out}</p> : null}
            </div>
          )}
        </main>
      }
    />
  );
}

/** Assets view. Shown only after the Assets Glyph is added. */
export function AssetsView({ h }: { h: LocalHenge }) {
  const [rows, setRows] = useState<Array<{ path: string; chunks: number; license: string; kind: string; pinned: string }>>([]);
  if (!glyphInstalled(h, 'verafy/assets')) {
    return <Gate h={h} title="Assets" body="This view stays closed until the Assets Glyph is added. Nothing is preinstalled." />;
  }
  const load = (path: string, chunks: number, license: string, kind: string, pinned: string) => {
    setRows((prev) => [...prev, { path, chunks, license, kind, pinned }]);
  };
  return (
    <Frame
      column={<HengeColumn h={h} />}
      main={
        <main className="hg-main" style={{ padding: 28, overflowY: 'auto' }} aria-label="Assets">
          <p className="hg-kicker">ASSETS <span className="hg-tag plain">TEST</span></p>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>Assets</h1>
          <p className="hg-muted" style={{ marginTop: 8, maxWidth: 560 }}>
            Fixture files only. Chunks are content-addressed. This view keeps bytes in memory. A local S3 seed is tested in Node and is not opened here.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
            <button
              type="button"
              className="hg-btn primary"
              onClick={() => {
                const keys = testKeys('desktop-asset');
                const node = new AssetNode('member-1');
                const got = node.importFile('textures/stone.raw', fixtureTexture(), {
                  license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
                  provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
                  secretKey: keys.secretKey,
                  pubkey: keys.pubkey,
                });
                const peer = new AssetNode('member-2');
                node.replicateChunk(got.manifest.chunks[0]!, peer);
                peer.pin('member-2', got.manifest.chunks[0]!);
                load('textures/stone.raw', got.manifest.chunks.length, got.manifest.license.spdx, got.manifest.provenance.kind, peer.pinnedBy(got.manifest.chunks[0]!).join(', '));
              }}
            >
              Import fixture texture
            </button>
            <button
              type="button"
              className="hg-btn ghost"
              onClick={() => {
                const keys = testKeys('desktop-asset');
                const node = new AssetNode('member-1');
                const gen = fixtureGenerated();
                const got = node.importFile('art/red-stone.raw', gen.bytes, {
                  license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
                  provenance: { ...gen.provenance, authors: [keys.pubkey] },
                  secretKey: keys.secretKey,
                  pubkey: keys.pubkey,
                });
                load('art/red-stone.raw', got.manifest.chunks.length, got.manifest.license.spdx, got.manifest.provenance.kind, 'not pinned');
              }}
            >
              Import fixture generative image
            </button>
          </div>
          <table style={{ marginTop: 16, width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th align="left">Path</th>
                <th align="left">Chunks</th>
                <th align="left">License</th>
                <th align="left">Provenance</th>
                <th align="left">Pinned</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={`${r.path}-${r.chunks}`}>
                  <td>{r.path}</td>
                  <td>{r.chunks}</td>
                  <td>{r.license}</td>
                  <td>{r.kind}</td>
                  <td>{r.pinned}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 ? <p className="hg-faint">No assets yet. Import a fixture.</p> : null}
        </main>
      }
    />
  );
}

/** Repo history. Shown only after Version Control is added. GitHub is not contacted. */
export function RepoView({ h }: { h: LocalHenge }) {
  const [rows, setRows] = useState<Array<{ message: string; peer: string }>>([]);
  const [log, setLog] = useState('');
  if (!glyphInstalled(h, 'verafy/decentralized-vcs')) {
    return <Gate h={h} title="Version Control" body="The history view stays closed until the Glyph is added. GitHub stays a conventional remote. Nothing is pushed." />;
  }
  return (
    <Frame
      column={<HengeColumn h={h} />}
      main={
        <main className="hg-main" style={{ padding: 28, overflowY: 'auto' }} aria-label="Repo history">
          <p className="hg-kicker">PINNED REPO <span className="hg-tag plain">TEST</span></p>
          <h1 style={{ fontSize: 28, marginTop: 8 }}>Repo history</h1>
          <p className="hg-muted" style={{ marginTop: 8, maxWidth: 560 }}>
            Signed commits and a signed ref log. A protected branch does not move without a passed Governance proposal. GitHub is not contacted.
          </p>
          <button
            type="button"
            className="hg-btn primary"
            style={{ marginTop: 16 }}
            onClick={() => {
              const a = testKeys('desktop-repo');
              const repo = new Repo('member-1', h.henge.id);
              const peer = new Repo('member-2', h.henge.id);
              const blob = repo.putBlob(new TextEncoder().encode('hello\n'));
              const commit = repo.commit({ files: [{ path: 'README.md', blob }], message: 'init', secretKey: a.secretKey, pubkey: a.pubkey });
              let refused = '';
              try {
                repo.moveRef({ ref: 'refs/heads/main', commit: commit.hash, secretKey: a.secretKey, pubkey: a.pubkey });
              } catch (err) {
                refused = err instanceof Error ? err.message : 'refused';
              }
              repo.moveRef({ ref: 'refs/heads/main', commit: commit.hash, secretKey: a.secretKey, pubkey: a.pubkey, decision: { proposal: 'prop-ui', passed: true } });
              repo.replicateTo(peer);
              const verified = peer.verifyCommit(commit.hash, a.pubkey);
              setRows(repo.history().map((c) => ({ message: c.message, peer: verified ? 'peer verified' : 'peer failed' })));
              setLog(refused);
            }}
          >
            Commit and replicate
          </button>
          {log ? <p style={{ marginTop: 12 }}>{log}</p> : null}
          <table style={{ marginTop: 16, width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr>
                <th align="left">Message</th>
                <th align="left">Peer</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.message}>
                  <td>{r.message}</td>
                  <td>{r.peer}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </main>
      }
    />
  );
}
