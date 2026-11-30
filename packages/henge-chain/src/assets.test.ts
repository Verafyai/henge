import { describe, expect, it } from 'vitest';
import { testKeys } from './crypto';
import { EcashWallet, Federation } from './ecash';
import { atRestKey } from './private';
import {
  AssetNode,
  CHUNK_TEST,
  MockS3Seed,
  assetStreamStatus,
  contentDefinedChunks,
  fixtureGenerated,
  fixtureTexture,
} from './assets';

function importer(name = 'member-1') {
  const keys = testKeys(name);
  const node = new AssetNode(name);
  return { keys, node };
}

describe('Assets Glyph test store', () => {
  it('chunks a fixture texture, streams a range, and checks the hash', () => {
    const { keys, node } = importer();
    const texture = fixtureTexture();
    const parts = contentDefinedChunks(texture, CHUNK_TEST);
    expect(parts.length).toBeGreaterThan(1);
    const { manifest, manifestHash } = node.importFile('textures/stone.raw', texture, {
      window: CHUNK_TEST,
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
      secretKey: keys.secretKey,
      pubkey: keys.pubkey,
    });
    expect(manifest.chunks.length).toBe(parts.length);
    expect(node.verify(manifestHash)).toBe(true);
    const range = node.readRange(manifestHash, 10, 20);
    expect(range).toEqual(texture.slice(10, 30));
  });

  it('stores generative provenance as hashes, not the raw prompt', () => {
    const { keys, node } = importer();
    const gen = fixtureGenerated();
    const { manifest } = node.importFile('art/red-stone.raw', gen.bytes, {
      window: CHUNK_TEST,
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { ...gen.provenance, authors: [keys.pubkey] },
      secretKey: keys.secretKey,
      pubkey: keys.pubkey,
    });
    const blob = JSON.stringify(manifest);
    expect(blob).not.toContain('fixture prompt');
    expect(blob).not.toContain('fixture-seed');
    expect(manifest.provenance.promptHash).toMatch(/^sha256-/);
    expect(manifest.provenance.kind).toBe('generated');
  });

  it('pins a chunk on another member and seeds the mock bucket', () => {
    const a = importer('member-1');
    const texture = fixtureTexture();
    const { manifest } = a.node.importFile('textures/stone.raw', texture, {
      window: CHUNK_TEST,
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { kind: 'human', authors: [a.keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
    });
    const hash = manifest.chunks[0]!;
    const peer = new AssetNode('member-2');
    a.node.replicateChunk(hash, peer);
    peer.pin('member-2', hash);
    expect(peer.pinnedBy(hash)).toEqual(['member-2']);
    const seed = new MockS3Seed();
    a.node.seedTo(seed, hash);
    expect(seed.label).toMatch(/MOCK/);
    expect(seed.get(hash)?.length).toBeGreaterThan(0);
    expect(assetStreamStatus().s3).toBe('REAL');
    expect(assetStreamStatus().s3Browser).toBe('MOCK');
    expect(assetStreamStatus().p2p).toBe('NOT DONE');
    expect(assetStreamStatus().c2pa).toBe('NOT DONE');
  });

  it('refuses a pack of a pulled asset and stops serving its chunks', () => {
    const { keys, node } = importer();
    const { manifestHash } = node.importFile('textures/stone.raw', fixtureTexture(), {
      window: CHUNK_TEST,
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
      secretKey: keys.secretKey,
      pubkey: keys.pubkey,
    });
    node.setReview(manifestHash, 'pulled', keys.pubkey, 'fixture takedown');
    expect(() => node.publishPack('release', [manifestHash])).toThrow(/pulled/);
    expect(() => node.readRange(manifestHash, 0, 4)).toThrow(/pulled/);
  });

  it('encrypts chunks at rest when Private mode is on and still streams the plaintext', () => {
    const { keys, node } = importer();
    const key = atRestKey(keys.boxSecretKey);
    const texture = fixtureTexture();
    const { manifest, manifestHash } = node.importFile('textures/stone.raw', texture, {
      window: CHUNK_TEST,
      atRestKey: key,
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
      secretKey: keys.secretKey,
      pubkey: keys.pubkey,
    });
    expect(node.storedCiphertext(manifest.chunks[0]!)).toBe(true);
    expect(node.readRange(manifestHash, 0, texture.length, key)).toEqual(texture);
    expect(node.verify(manifestHash, key)).toBe(true);
  });

  it('pays a pin fee in ecash and refuses a second spend of the same notes', () => {
    const { keys, node } = importer();
    const { manifest } = node.importFile('textures/stone.raw', fixtureTexture(), {
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
      secretKey: keys.secretKey,
      pubkey: keys.pubkey,
    });
    const hash = manifest.chunks[0]!;
    const fed = new Federation(3, 2, [1, 2, 4, 8]);
    const payer = new EcashWallet(fed);
    payer.mint(8);
    const notes = node.pinPaid('member-1', hash, payer, fed, 3);
    expect(node.pinnedBy(hash)).toEqual(['member-1']);
    expect(notes.reduce((s, n) => s + n.denom, 0)).toBe(3);
    expect(() => fed.redeem(notes)).toThrow(/already spent/);
  });
});
