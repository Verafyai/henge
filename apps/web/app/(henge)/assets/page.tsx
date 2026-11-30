import type { Metadata } from 'next';
import { AssetsScreen } from './screen';
import '../chain/chain.css';

export const metadata: Metadata = { title: 'Assets' };

/** The Assets view exists only after the Assets Glyph is added. */
export default function AssetsPage() {
  return <AssetsScreen />;
}
