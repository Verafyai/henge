import type { Metadata } from 'next';
import { ChainGate } from './gate';
import './chain.css';

export const metadata: Metadata = { title: 'Swarm Chain' };

/**
 * /chain is the Swarm Chain Glyph (HIP-0002). It stays dark until the Glyph is added.
 * After that it runs the Test Swarm in the tab, or attaches to `pnpm henge:testswarm`
 * with `?swarm=http://127.0.0.1:8790`. Test tokens only. The Glyph is not in the site nav.
 */
export default function ChainPage() {
  return <ChainGate />;
}
