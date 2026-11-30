import type { Metadata } from 'next';
import { AddGlyphScreen } from './screen';
import '../chain/chain.css';

export const metadata: Metadata = { title: 'Add a Glyph' };

/** Optional Glyphs are listed here until a Henge adds them. They are not in the site nav. */
export default function AddGlyphPage() {
  return <AddGlyphScreen />;
}
