import type { Metadata } from 'next';
import { glyphDirectory } from '@/lib/henge-landing-copy';
import { GlyphIcon } from '../chrome';

export const metadata: Metadata = { title: glyphDirectory.title };

function GlyphCard({ g, addon = false }: { g: { name: string; kind: string; body: string; runes: readonly string[] }; addon?: boolean }) {
  return (
    <li className="hg-card" data-glyph={g.kind} data-addon={addon ? 'true' : undefined} data-set={addon ? 'addon' : 'builtin'}>
      <div className="hg-glyph-head">
        <span className="hg-glyph-icon">
          <GlyphIcon />
        </span>
        <div>
          <h2>{g.name}</h2>
          <span className="hg-kind">{addon ? `${g.kind} · optional` : g.kind}</span>
        </div>
      </div>
      <p>{g.body}</p>
      <p className="hg-runes-label">{glyphDirectory.runesLabel}</p>
      <ul className="hg-runes">
        {g.runes.map((r) => (
          <li key={r}>{r}</li>
        ))}
      </ul>
    </li>
  );
}

/** /glyphs: the six built-in Glyphs, then optional add-ons that are not installed by default. */
export default function GlyphsPage() {
  return (
    <div className="hg-page">
      <div className="hg-wrap">
        <p className="hg-kicker">{glyphDirectory.kicker}</p>
        <h1 className="hg-h1-page">{glyphDirectory.h1}</h1>
        <p className="hg-p">{glyphDirectory.p}</p>
        <ul className="hg-grid3">
          {glyphDirectory.items.map((g) => (
            <GlyphCard key={g.name} g={g} />
          ))}
        </ul>
        <h2 className="hg-h2">{glyphDirectory.addonsTitle}</h2>
        <p className="hg-p">{glyphDirectory.addonsP}</p>
        <ul className="hg-grid3">
          {glyphDirectory.addons.map((g) => (
            <GlyphCard key={g.name} g={g} addon />
          ))}
        </ul>
        <p className="hg-fine">{glyphDirectory.note}</p>
      </div>
    </div>
  );
}
