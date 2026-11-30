/**
 * Swarm Chain is optional (HIP-0002). A Henge runs the chain only when `verafy/swarm-chain`
 * is in its glyphs list. The .henge `chain:` block does not install it.
 */
export const SWARM_CHAIN_GLYPH = 'verafy/swarm-chain';

/** True when a .henge `glyphs[].use` entry adds Swarm Chain. */
export function swarmChainInstalled(uses: readonly string[]): boolean {
  return uses.some((use) => use === SWARM_CHAIN_GLYPH || use.startsWith(`${SWARM_CHAIN_GLYPH}@`));
}
