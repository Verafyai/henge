'use client';

import { useEffect, useState } from 'react';
import { ASSETS_ID, SWARM_CHAIN_ID, VCS_ID, glyphAdded, setGlyphAdded } from '../glyph-flag';

const GLYPHS = [
  {
    id: SWARM_CHAIN_ID,
    name: 'Swarm Chain',
    href: '/chain',
    scopes: ['Read the local chain', 'Submit test transactions', 'Bond TEST stake', 'Spot-check receipts'],
    cannot: ['Move real funds', 'See API keys', 'Read prompts'],
    runes: ['mode test', 'phase single sequencer', 'privacy off'],
  },
  {
    id: ASSETS_ID,
    name: 'Assets',
    href: '/assets',
    scopes: ['Read asset hashes', 'Write manifests', 'Pin chunks'],
    cannot: ['Store a raw prompt', 'Move real funds', 'Put bytes in git'],
    runes: ['license CC-BY', 'generated allowed', 'locks for psd blend fbx'],
  },
  {
    id: VCS_ID,
    name: 'Version Control',
    href: '/repo',
    scopes: ['Read git objects', 'Write commits', 'Propose a merge'],
    cannot: ['See GitHub tokens', 'Move main without a passed proposal'],
    runes: ['protected main', 'signed commits', 'GitHub stays a remote'],
  },
] as const;

export function AddGlyphScreen() {
  const [added, setAdded] = useState<Record<string, boolean>>({});
  useEffect(() => {
    const id = requestAnimationFrame(() => setAdded(Object.fromEntries(GLYPHS.map((g) => [g.id, glyphAdded(g.id)]))));
    return () => cancelAnimationFrame(id);
  }, []);

  return (
    <div className="cx">
      <div className="cx-wrap">
        <p className="cx-kicker">// ADD A GLYPH</p>
        <h1>Optional Glyphs, not added</h1>
        <p className="cx-muted">
          Swarm Chain, Assets and Version Control stay off until you add them. The Henge Henge does not include them. Test mode only. No real funds.
        </p>
        <div className="cx-cards">
          {GLYPHS.map((g) => {
            const on = added[g.id] === true;
            return (
              <section key={g.id} className="cx-card" aria-label={g.name}>
                <p className="cx-stat-l">{on ? 'Added' : 'Not added'}</p>
                <h2>{g.name}</h2>
                <p className="cx-fine">{g.id}</p>
                <p className="cx-label">This Glyph will be able to</p>
                <ul>
                  {g.scopes.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <p className="cx-label">It cannot</p>
                <ul>
                  {g.cannot.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <p className="cx-label">Runes</p>
                <ul>
                  {g.runes.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <div className="cx-row">
                  <button
                    type="button"
                    className="cx-btn cx-btn-primary"
                    onClick={() => {
                      setGlyphAdded(g.id, !on);
                      setAdded((prev) => ({ ...prev, [g.id]: !on }));
                    }}
                  >
                    {on ? 'Remove Glyph' : `Add ${g.name} Glyph`}
                  </button>
                  <a className="cx-btn cx-btn-ghost" href={g.href}>
                    Open view
                  </a>
                </div>
              </section>
            );
          })}
        </div>
      </div>
    </div>
  );
}
