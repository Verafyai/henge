'use client';

import { useEffect, useState } from 'react';
import { SWARM_CHAIN_ID, glyphAdded, setGlyphAdded } from '../glyph-flag';
import { ChainConsole } from './console';

const SCOPES = [
  'Read the local chain',
  'Submit test transactions',
  'Bond and unbond TEST stake',
  'Spot-check receipts',
  'Post in #chain',
];

const RUNES = ['mode test', 'phase 1', 'committee size', 'bond asset TEST', 'private mode off', 'ecash on'];

/**
 * /chain runs only after Swarm Chain is added. The Henge Henge file does not pre-install it.
 * This browser flag is the preview of Add a Glyph. The client writes the same Glyph into the Henge.
 */
export function ChainGate() {
  const [added, setAdded] = useState<boolean | null>(null);
  useEffect(() => {
    const id = requestAnimationFrame(() => setAdded(glyphAdded(SWARM_CHAIN_ID)));
    return () => cancelAnimationFrame(id);
  }, []);

  if (added === null) {
    return (
      <div className="cx">
        <p className="cx-wrap cx-muted">Checking whether Swarm Chain is added.</p>
      </div>
    );
  }

  if (!added) {
    return (
      <div className="cx">
        <div className="cx-wrap">
          <section className="cx-join" aria-label="Add a Glyph">
            <div>
              <p className="cx-kicker">// ADD A GLYPH</p>
              <h1>Swarm Chain is not added</h1>
              <p className="cx-muted">
                Swarm Chain is an optional Glyph (`verafy/swarm-chain`). This Henge does not run a chain until someone adds it. Test tokens only. No real funds. Asset Stream and Version Control are optional too, and they are not added.
              </p>
              <p className="cx-label">This Glyph will be able to</p>
              <ul>
                {SCOPES.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
              <p className="cx-label">It cannot</p>
              <ul>
                <li>Move real funds</li>
                <li>See member API keys</li>
                <li>Read prompts or model outputs</li>
              </ul>
              <p className="cx-label">Runes</p>
              <ul>
                {RUNES.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            </div>
            <div className="cx-row">
              <button
                type="button"
                className="cx-btn cx-btn-primary"
                onClick={() => {
                  setGlyphAdded(SWARM_CHAIN_ID, true);
                  setAdded(true);
                }}
              >
                Add Swarm Chain Glyph
              </button>
              <a className="cx-btn cx-btn-ghost" href="/add-glyph">
                Add a Glyph
              </a>
            </div>
          </section>
        </div>
      </div>
    );
  }

  return (
    <>
      <div className="cx">
        <p className="cx-wrap cx-fine">
          Swarm Chain Glyph is added in this browser.{' '}
          <button
            type="button"
            className="cx-link"
            onClick={() => {
              setGlyphAdded(SWARM_CHAIN_ID, false);
              setAdded(false);
            }}
          >
            Remove Glyph
          </button>
        </p>
      </div>
      <ChainConsole />
    </>
  );
}
