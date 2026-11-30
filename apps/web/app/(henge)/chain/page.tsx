import type { Metadata } from 'next';
import { ChainConsole } from './console';
import './chain.css';

export const metadata: Metadata = { title: 'Local chain and Test Swarm' };

/**
 * /chain: the Henge local chain in test mode (HIP-0007, HIP-0008, HIP-0009, HIP-0010, HIP-0011).
 * Runs a real Test Swarm in the browser, or attaches to `pnpm henge:testswarm` with
 * `?swarm=http://127.0.0.1:8790`. Test tokens only.
 */
export default function ChainPage() {
  return <ChainConsole />;
}
