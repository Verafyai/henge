'use client';

import { useEffect, useState } from 'react';
import { Repo, testKeys } from '@swarm-explorer/henge-chain';
import { VCS_ID, glyphAdded } from '../glyph-flag';

interface Row {
  ref: string;
  message: string;
  ok: string;
}

export function RepoScreen() {
  const [ready, setReady] = useState(false);
  const [on, setOn] = useState(false);
  const [rows, setRows] = useState<Row[]>([]);
  const [log, setLog] = useState('');

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setOn(glyphAdded(VCS_ID));
      setReady(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  if (!ready) return <div className="cx"><p className="cx-wrap cx-muted">Checking Glyphs.</p></div>;
  if (!on) {
    return (
      <div className="cx">
        <div className="cx-wrap">
          <section className="cx-join" aria-label="Version Control Glyph">
            <div>
              <p className="cx-kicker">// PINNED REPO</p>
              <h1>Version Control is not added</h1>
              <p className="cx-muted">The history view stays closed until the Glyph is added. GitHub stays a conventional remote. Nothing is pushed.</p>
            </div>
            <a className="cx-btn cx-btn-primary" href="/add-glyph">Add a Glyph</a>
          </section>
        </div>
      </div>
    );
  }

  return (
    <div className="cx">
      <div className="cx-wrap">
        <p className="cx-kicker">// PINNED REPO <span className="cx-test">TEST</span></p>
        <h1>Repo history</h1>
        <p className="cx-muted">Signed commits and a signed ref log. A protected branch does not move without a passed Governance proposal. Notes can merge in the library. This view shows commit history. GitHub is not contacted.</p>
        <button
          type="button"
          className="cx-btn cx-btn-primary"
          onClick={() => {
            const a = testKeys('repo-ui-a');
            const repo = new Repo('member-1', 'verafyai/henge-henge');
            const peer = new Repo('member-2', 'verafyai/henge-henge');
            const blob = repo.putBlob(new TextEncoder().encode('hello\n'));
            const commit = repo.commit({ files: [{ path: 'README.md', blob }], message: 'init', secretKey: a.secretKey, pubkey: a.pubkey });
            let refused = '';
            try {
              repo.moveRef({ ref: 'refs/heads/main', commit: commit.hash, secretKey: a.secretKey, pubkey: a.pubkey });
            } catch (err) {
              refused = err instanceof Error ? err.message : 'refused';
            }
            repo.moveRef({
              ref: 'refs/heads/main',
              commit: commit.hash,
              secretKey: a.secretKey,
              pubkey: a.pubkey,
              decision: { proposal: 'prop-ui', passed: true },
            });
            repo.replicateTo(peer);
            const verified = peer.verifyCommit(commit.hash, a.pubkey);
            setRows(repo.history().map((c) => ({ ref: 'main', message: c.message, ok: verified ? 'peer verified' : 'peer failed' })));
            setLog(refused);
          }}
        >
          Commit and replicate
        </button>
        {log ? <p className="cx-out">{log}</p> : null}
        <table className="cx-table">
          <thead>
            <tr>
              <th>Ref</th>
              <th>Message</th>
              <th>Peer</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.message}>
                <td>{r.ref}</td>
                <td>{r.message}</td>
                <td>{r.ok}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
