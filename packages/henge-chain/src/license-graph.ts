/**
 * Derivation license check (HIP-0013).
 *
 * A child asset's SPDX id must be one this table allows given each parent's id.
 * This is a fixed table, not a full SPDX expression parser. Unknown ids fail closed.
 */
const ALLOWS: Record<string, readonly string[]> = {
  'CC0-1.0': ['CC0-1.0', 'CC-BY-4.0', 'CC-BY-SA-4.0', 'MIT', 'Apache-2.0'],
  'CC-BY-4.0': ['CC-BY-4.0', 'CC-BY-SA-4.0'],
  'CC-BY-SA-4.0': ['CC-BY-SA-4.0'],
  'CC-BY-NC-4.0': ['CC-BY-NC-4.0'],
  MIT: ['MIT', 'Apache-2.0', 'CC-BY-4.0'],
  'Apache-2.0': ['Apache-2.0'],
};

export interface LicenseNode {
  id: string;
  spdx: string;
  derivedFrom: string[];
}

export function licenseCompatible(parent: string, child: string): boolean {
  return (ALLOWS[parent] ?? []).includes(child);
}

/** Every derivation edge must be compatible. A missing parent fails. */
export function checkLicenseGraph(nodes: LicenseNode[]): { ok: true } | { ok: false; edge: string } {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  for (const n of nodes) {
    for (const parentId of n.derivedFrom) {
      const parent = byId.get(parentId);
      if (!parent) return { ok: false, edge: `${n.id} derives from missing ${parentId}` };
      if (!licenseCompatible(parent.spdx, n.spdx)) return { ok: false, edge: `${parent.spdx} does not allow ${n.spdx} (${parentId} -> ${n.id})` };
    }
  }
  return { ok: true };
}
