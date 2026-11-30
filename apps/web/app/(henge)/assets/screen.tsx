'use client';

import { useEffect, useState } from 'react';
import { AssetNode, fixtureGenerated, fixtureTexture, testKeys, type AssetManifest } from '@swarm-explorer/henge-chain';
import { ASSETS_ID, glyphAdded } from '../glyph-flag';

interface Shown {
  path: string;
  hash: string;
  chunks: number;
  license: string;
  kind: string;
  promptHash: string | null;
  range: string;
  pinned: string;
}

export function AssetsScreen() {
  const [ready, setReady] = useState(false);
  const [on, setOn] = useState(false);
  const [rows, setRows] = useState<Shown[]>([]);
  const [note, setNote] = useState('');

  useEffect(() => {
    const id = requestAnimationFrame(() => {
      setOn(glyphAdded(ASSETS_ID));
      setReady(true);
    });
    return () => cancelAnimationFrame(id);
  }, []);

  if (!ready) return <div className="cx"><p className="cx-wrap cx-muted">Checking Glyphs.</p></div>;
  if (!on) {
    return (
      <div className="cx">
        <div className="cx-wrap">
          <section className="cx-join" aria-label="Assets Glyph">
            <div>
              <p className="cx-kicker">// ASSETS</p>
              <h1>Assets is not added</h1>
              <p className="cx-muted">This view stays closed until the Assets Glyph is added. Nothing is preinstalled.</p>
            </div>
            <a className="cx-btn cx-btn-primary" href="/add-glyph">Add a Glyph</a>
          </section>
        </div>
      </div>
    );
  }

  const load = (path: string, manifest: AssetManifest, hash: string, node: AssetNode, pinned: string) => {
    const range = node.readRange(hash, 0, 8);
    setRows((prev) => [
      ...prev,
      {
        path,
        hash,
        chunks: manifest.chunks.length,
        license: manifest.license.spdx,
        kind: manifest.provenance.kind,
        promptHash: manifest.provenance.promptHash,
        range: [...range].map((b) => b.toString(16).padStart(2, '0')).join(''),
        pinned,
      },
    ]);
  };

  return (
    <div className="cx">
      <div className="cx-wrap">
        <p className="cx-kicker">// ASSETS <span className="cx-test">TEST</span></p>
        <h1>Assets</h1>
        <p className="cx-muted">Fixture files only. Chunks are content-addressed. This tab keeps bytes in memory. A local S3 seed is tested in Node, not in this tab. No real files leave the tab.</p>
        <div className="cx-row">
          <button
            type="button"
            className="cx-btn cx-btn-primary"
            onClick={() => {
              const keys = testKeys('asset-ui');
              const node = new AssetNode('member-1');
              const bytes = fixtureTexture();
              const got = node.importFile('textures/stone.raw', bytes, {
                license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
                provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
                secretKey: keys.secretKey,
                pubkey: keys.pubkey,
              });
              const peer = new AssetNode('member-2');
              node.replicateChunk(got.manifest.chunks[0]!, peer);
              peer.pin('member-2', got.manifest.chunks[0]!);
              load('textures/stone.raw', got.manifest, got.manifestHash, node, peer.pinnedBy(got.manifest.chunks[0]!).join(', '));
              setNote(`Pointer ${got.pointer.asset} -> ${got.pointer.manifest.slice(0, 24)}`);
            }}
          >
            Import fixture texture
          </button>
          <button
            type="button"
            className="cx-btn cx-btn-ghost"
            onClick={() => {
              const keys = testKeys('asset-ui');
              const node = new AssetNode('member-1');
              const gen = fixtureGenerated();
              const got = node.importFile('art/red-stone.raw', gen.bytes, {
                license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
                provenance: { ...gen.provenance, authors: [keys.pubkey] },
                secretKey: keys.secretKey,
                pubkey: keys.pubkey,
              });
              load('art/red-stone.raw', got.manifest, got.manifestHash, node, 'not pinned');
            }}
          >
            Import fixture generative image
          </button>
        </div>
        {note ? <p className="cx-out cx-mono">{note}</p> : null}
        <table className="cx-table">
          <thead>
            <tr>
              <th>Path</th>
              <th>Chunks</th>
              <th>License</th>
              <th>Provenance</th>
              <th>Prompt hash</th>
              <th>Range</th>
              <th>Pinned</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.hash}>
                <td>{r.path}</td>
                <td>{r.chunks}</td>
                <td>{r.license}</td>
                <td>{r.kind}</td>
                <td className="cx-mono">{r.promptHash ? r.promptHash.slice(0, 18) : 'none'}</td>
                <td className="cx-mono">{r.range}</td>
                <td>{r.pinned}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 ? <p className="cx-muted">No assets yet. Import a fixture.</p> : null}
      </div>
    </div>
  );
}
