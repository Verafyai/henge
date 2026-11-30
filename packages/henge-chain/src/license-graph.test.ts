import { describe, expect, it } from 'vitest';
import { checkLicenseGraph, licenseCompatible } from './license-graph';

describe('license derivation graph', () => {
  it('allows CC-BY to CC-BY-SA and refuses CC-BY-SA back to CC-BY', () => {
    expect(licenseCompatible('CC-BY-4.0', 'CC-BY-SA-4.0')).toBe(true);
    expect(licenseCompatible('CC-BY-SA-4.0', 'CC-BY-4.0')).toBe(false);
    expect(licenseCompatible('PROPRIETARY', 'MIT')).toBe(false);
    expect(
      checkLicenseGraph([
        { id: 'base', spdx: 'CC-BY-4.0', derivedFrom: [] },
        { id: 'mod', spdx: 'CC-BY-SA-4.0', derivedFrom: ['base'] },
      ]).ok,
    ).toBe(true);
    const bad = checkLicenseGraph([
      { id: 'base', spdx: 'CC-BY-NC-4.0', derivedFrom: [] },
      { id: 'mod', spdx: 'MIT', derivedFrom: ['base'] },
    ]);
    expect(bad.ok).toBe(false);
  });
});
