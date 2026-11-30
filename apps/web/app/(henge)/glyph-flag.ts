/** Browser preview of Add a Glyph. The client writes the same id into the Henge file. */

export function glyphStorageKey(id: string): string {
  return `henge.glyph.${id}`;
}

export function glyphAdded(id: string): boolean {
  return localStorage.getItem(glyphStorageKey(id)) === 'added';
}

export function setGlyphAdded(id: string, on: boolean): void {
  if (on) localStorage.setItem(glyphStorageKey(id), 'added');
  else localStorage.removeItem(glyphStorageKey(id));
}

export const SWARM_CHAIN_ID = 'verafy/swarm-chain';
export const ASSETS_ID = 'verafy/assets';
export const VCS_ID = 'verafy/decentralized-vcs';
