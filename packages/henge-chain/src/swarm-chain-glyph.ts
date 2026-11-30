/**
 * Swarm Chain is optional (HIP-0002). A Henge runs the chain only when `verafy/swarm-chain`
 * is in its glyphs list. The .henge `chain:` block does not install it.
 */
export const SWARM_CHAIN_GLYPH = 'verafy/swarm-chain';

/** True when a .henge `glyphs[].use` entry adds Swarm Chain. */
export function swarmChainInstalled(uses: readonly string[]): boolean {
  return uses.some((use) => use === SWARM_CHAIN_GLYPH || use.startsWith(`${SWARM_CHAIN_GLYPH}@`));
}

export interface GlyphUseEntry {
  use: string;
  granted?: string[];
  runes?: Record<string, unknown>;
}

/**
 * Add an optional Glyph to a Henge document. Does not set `chain.enabled`.
 * The file on disk is unchanged until a caller writes `doc` back. Test Swarm does not write it back.
 */
export function installOptionalGlyph<T extends { glyphs?: GlyphUseEntry[]; chain?: { enabled?: boolean } }>(doc: T, id: string, granted: string[]): { doc: T; installed: boolean } {
  const glyphs = [...(doc.glyphs ?? [])];
  const already = glyphs.some((g) => g.use === id || g.use.startsWith(`${id}@`));
  if (!already) glyphs.push({ use: `${id}@^1.0.0`, granted });
  const chain = doc.chain ? { ...doc.chain } : undefined;
  return { doc: { ...doc, glyphs, ...(chain ? { chain } : {}) }, installed: !already };
}
