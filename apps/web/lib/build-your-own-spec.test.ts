import { describe, expect, it } from 'vitest';
import { buildYourOwnSpec, specLinks } from './build-your-own-spec';

describe('build-your-own spec', () => {
  it('links to the repo and the four root docs', () => {
    for (const url of Object.values(specLinks)) expect(buildYourOwnSpec).toContain(url);
    expect(Object.keys(specLinks)).toHaveLength(5);
  });

  it('has no em or en dashes', () => {
    expect(buildYourOwnSpec).not.toMatch(/[\u2013\u2014]/);
  });
});
