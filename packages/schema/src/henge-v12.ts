/**
 * `.henge` 1.2 (HIP-0011). The v1 validator refuses the extra sections, so a 1.2 file is checked
 * against schemas/henge-v1.2.schema.json instead. v1 cross-field rules are not applied: 1.2 has
 * its own required sections (pinned repo, conduct, decisions, amendments, history).
 */
import { Ajv2020, type ValidateFunction } from 'ajv/dist/2020.js';
import henge12Schema from '../../../schemas/henge-v1.2.schema.json';
import { parseGlyphUse } from './glyph-validate';
import { schemaIssues } from './henge-ajv';
import type { GlyphManifestV1, HengeResult, HengeV1 } from './henge-v1';

let compiled: ValidateFunction | null = null;

function validator(): ValidateFunction {
  if (!compiled) {
    const ajv = new Ajv2020({ allErrors: true, strict: false });
    compiled = ajv.compile(henge12Schema);
  }
  return compiled;
}

export interface ValidateHenge12Options {
  glyphManifests?: readonly GlyphManifestV1[];
}

/** Schema check for `henge: "1.2"`. Unknown Glyph ids are listed, not failed. */
export function validateHenge12(value: unknown, opts: ValidateHenge12Options = {}): HengeResult {
  const ver = (value as { henge?: unknown } | null)?.henge;
  if (ver !== '1.2') {
    return { ok: false, issues: [{ code: 'henge_not_1_2', path: '/henge', message: 'This checker is for .henge 1.2 files.' }] };
  }
  const v = validator();
  if (!v(value)) return { ok: false, issues: schemaIssues(v.errors) };
  const henge = value as HengeV1;
  const known = new Set((opts.glyphManifests ?? []).map((g) => g.id));
  const unchecked = (henge.glyphs ?? [])
    .map((g) => parseGlyphUse(g.use)?.id)
    .filter((id): id is string => typeof id === 'string' && !known.has(id));
  return { ok: true, henge, unchecked };
}
