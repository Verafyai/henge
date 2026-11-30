import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { validateHenge12 } from './henge-v12';
import { validateHenge } from './henge-validate';

const file = resolve(import.meta.dirname, '../../../henges/henge-henge.henge.yaml');

describe('.henge 1.2', () => {
  it('accepts the Henge Henge file and the v1 checker does not', () => {
    const doc = parse(readFileSync(file, 'utf8'));
    const v12 = validateHenge12(doc);
    expect(v12.ok, v12.ok ? '' : JSON.stringify(v12.issues.slice(0, 4))).toBe(true);
    if (v12.ok) {
      expect(v12.henge.id).toBe('verafyai/henge-henge');
      expect((v12.henge as { chain?: { enabled?: boolean } }).chain?.enabled).toBe(false);
    }
    expect(validateHenge(doc).ok).toBe(false);
  });
});
