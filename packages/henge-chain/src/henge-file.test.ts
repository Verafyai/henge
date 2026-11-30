import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { assetStreamStatus } from './assets';
import { vcsStatus } from './vcs';
import { HENGE_HENGE, seedHenges, shouldOfferDefaultHenge } from './default-henge';
import { installOptionalGlyph, SWARM_CHAIN_GLYPH, swarmChainInstalled } from './swarm-chain-glyph';

const root = resolve(__dirname, '../../..');
const schema = JSON.parse(readFileSync(resolve(root, 'schemas/henge-v1.2.schema.json'), 'utf8'));
const ajv = new Ajv2020({ allErrors: true, strict: false });
const validate = ajv.compile(schema);
const load = (p: string) => parse(readFileSync(resolve(root, p), 'utf8'));

describe('.henge 1.2 schema', () => {
  it('validates the Henge Henge file', () => {
    const doc = load(HENGE_HENGE.path);
    expect(validate(doc), JSON.stringify(validate.errors)).toBe(true);
    expect(doc.id).toBe(HENGE_HENGE.id);
    expect(doc.admission.mode).toBe('open');
    expect(doc.pinned_repo.url).toBe(HENGE_HENGE.pinnedRepo);
    expect(doc.chain.mode).toBe('test');
    expect(doc.chain.enabled).toBe(false);
    const uses = (doc.glyphs as { use: string }[]).map((g) => g.use);
    expect(swarmChainInstalled(uses)).toBe(false);
    expect(uses.join(' ')).not.toMatch(/verafy\/assets|decentralized-vcs|swarm-chain/);
  });

  it('treats a glyphs entry as the install switch', () => {
    expect(swarmChainInstalled([])).toBe(false);
    expect(swarmChainInstalled(['verafy/governance@^1.0.0'])).toBe(false);
    expect(swarmChainInstalled(['verafy/swarm-chain@^1.0.0'])).toBe(true);
    expect(assetStreamStatus().storesBytes).toBe(true);
    expect(assetStreamStatus().s3).toBe('REAL');
    expect(vcsStatus().crdt).toBe('REAL');
    expect(vcsStatus().libp2p).toBe('NOT DONE');
  });

  it('installs Swarm Chain in memory without setting chain.enabled', () => {
    const doc = load(HENGE_HENGE.path) as { chain: { enabled: boolean }; glyphs: { use: string }[] };
    expect(doc.chain.enabled).toBe(false);
    expect(swarmChainInstalled(doc.glyphs.map((g) => g.use))).toBe(false);
    const next = installOptionalGlyph(doc, SWARM_CHAIN_GLYPH, ['chain:read', 'chain:submit', 'chain:bond', 'chain:validate']);
    expect(next.installed).toBe(true);
    expect(next.doc.chain.enabled).toBe(false);
    expect(swarmChainInstalled((next.doc.glyphs ?? []).map((g) => g.use))).toBe(true);
    expect(installOptionalGlyph(next.doc, SWARM_CHAIN_GLYPH, ['chain:read']).installed).toBe(false);
    const disk = load(HENGE_HENGE.path) as { glyphs: { use: string }[] };
    expect(swarmChainInstalled(disk.glyphs.map((g) => g.use))).toBe(false);
  });

  it('validates the modding example with chain, privacy and hips', () => {
    expect(validate(load('examples/modding.henge.yaml')), JSON.stringify(validate.errors)).toBe(true);
  });

  it('rejects a committee size outside 21 to 31 and an unknown privacy level', () => {
    const doc = load(HENGE_HENGE.path);
    doc.chain.committee.size = 5;
    expect(validate(doc)).toBe(false);
    const doc2 = load(HENGE_HENGE.path);
    doc2.privacy.default = 'invisible';
    expect(validate(doc2)).toBe(false);
  });
});

describe('Henge Henge default (HIP-0011)', () => {
  it('is offered by default, not after joining, dismissing or leaving', () => {
    expect(shouldOfferDefaultHenge([], {})).toBe(true);
    expect(shouldOfferDefaultHenge([HENGE_HENGE.id], {})).toBe(false);
    expect(shouldOfferDefaultHenge([], { dismissed: true })).toBe(false);
    expect(shouldOfferDefaultHenge([], { left: true })).toBe(false);
    expect(seedHenges()[0]).toMatchObject({ id: HENGE_HENGE.id, listed: true, joinable: true, default: true });
  });
});
