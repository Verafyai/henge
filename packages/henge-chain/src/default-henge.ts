/**
 * The Henge Henge (HIP-0011): the default Henge every install ships with. Its project is Henge
 * itself. Anyone can join. It is on by default and anyone can leave.
 */
export const HENGE_HENGE = {
  id: 'verafyai/henge-henge',
  name: 'Henge Henge',
  summary: 'The Henge that builds Henge. Anyone can join, bring a bot or some compute, and help ship it.',
  pinnedRepo: 'https://github.com/Verafyai/henge',
  /** The .henge file in this repo. */
  path: 'henges/henge-henge.henge.yaml',
  url: 'https://raw.githubusercontent.com/Verafyai/henge/main/henges/henge-henge.henge.yaml',
  backlog: ['https://github.com/Verafyai/henge/issues', 'https://github.com/Verafyai/henge/tree/main/hips'],
} as const;

export interface DefaultHengePrefs {
  /** The user dismissed the first-run prompt without joining. */
  dismissed?: boolean;
  /** The user left the Henge Henge on purpose. Never re-offer automatically. */
  left?: boolean;
}

/**
 * Whether to show the first-run join prompt. On by default: shown unless the user already joined,
 * dismissed it, or left. Leaving is always one click and always respected.
 */
export function shouldOfferDefaultHenge(joinedIds: readonly string[], prefs: DefaultHengePrefs): boolean {
  if (joinedIds.includes(HENGE_HENGE.id)) return false;
  return !prefs.dismissed && !prefs.left;
}

/** The seed list a fresh install starts with: the Henge Henge listed and joinable. */
export function seedHenges(): Array<{ id: string; name: string; url: string; listed: true; joinable: true; default: true }> {
  return [{ id: HENGE_HENGE.id, name: HENGE_HENGE.name, url: HENGE_HENGE.url, listed: true, joinable: true, default: true }];
}
