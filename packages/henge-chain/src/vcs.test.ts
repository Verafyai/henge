import { describe, expect, it } from 'vitest';
import { AssetNode, fixtureTexture } from './assets';
import { testKeys } from './crypto';
import { atRestKey } from './private';
import { Repo, vcsStatus } from './vcs';

function actor(name: string) {
  const keys = testKeys(name);
  const repo = new Repo(name, 'verafyai/henge-henge');
  return { keys, repo };
}

describe('Version Control Glyph test repo', () => {
  it('inits, commits, branches, and rejects a protected move without governance', () => {
    const a = actor('member-1');
    const blob = a.repo.putBlob(new TextEncoder().encode('hello henge\n'));
    const commit = a.repo.commit({
      files: [{ path: 'README.md', blob }],
      message: 'init',
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
    });
    expect(a.repo.verifyCommit(commit.hash, a.keys.pubkey)).toBe(true);
    expect(() => a.repo.moveRef({ ref: 'refs/heads/main', commit: commit.hash, secretKey: a.keys.secretKey, pubkey: a.keys.pubkey })).toThrow(/passed Governance/);
    const moved = a.repo.moveRef({
      ref: 'refs/heads/main',
      commit: commit.hash,
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
      decision: { proposal: 'prop-1', passed: true },
    });
    expect(moved.authority).toMatchObject({ kind: 'proposal', proposal: 'prop-1' });
    const side = a.repo.commit({
      files: [{ path: 'README.md', blob }],
      message: 'side',
      parent: commit.hash,
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
    });
    a.repo.moveRef({ ref: 'refs/heads/feature', commit: side.hash, secretKey: a.keys.secretKey, pubkey: a.keys.pubkey });
    expect(a.repo.head('refs/heads/feature')).toBe(side.hash);
    expect(a.repo.history().map((c) => c.message)).toEqual(['init']);
  });

  it('replicates objects to a second member and that member verifies the signature', () => {
    const a = actor('member-1');
    const b = actor('member-2');
    const blob = a.repo.putBlob(new TextEncoder().encode('replicated\n'));
    const commit = a.repo.commit({
      files: [{ path: 'NOTES.md', blob }],
      message: 'note',
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
    });
    a.repo.moveRef({
      ref: 'refs/heads/main',
      commit: commit.hash,
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
      decision: { proposal: 'prop-2', passed: true },
    });
    const copied = a.repo.replicateTo(b.repo);
    expect(copied.objects).toBeGreaterThan(0);
    expect(b.repo.hasObject(commit.hash)).toBe(true);
    expect(b.repo.verifyCommit(commit.hash, a.keys.pubkey)).toBe(true);
    expect(b.repo.head()).toBe(commit.hash);
    expect(vcsStatus().crdt).toBe('NOT DONE');
    expect(a.repo.githubRemote).toContain('github.com');
  });

  it('stores a pointer instead of a large blob when Assets is installed', () => {
    const a = actor('member-1');
    const assets = new AssetNode('member-1');
    const texture = fixtureTexture();
    const imported = assets.importFile('textures/stone.raw', texture, {
      license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
      provenance: { kind: 'human', authors: [a.keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
    });
    const withAssets = a.repo.putFile(texture, imported.pointer);
    expect(withAssets.kind).toBe('pointer');
    const text = new TextDecoder().decode(a.repo.readBlob(withAssets.hash)!);
    expect(text).toContain(imported.pointer.manifest);
    expect(text.length).toBeLessThan(texture.length);
    const raw = a.repo.putFile(texture, null);
    expect(raw.kind).toBe('blob');
    expect(a.repo.readBlob(raw.hash)?.length).toBe(texture.length);
  });

  it('encrypts git objects at rest when Private mode is on', () => {
    const a = actor('member-1');
    const key = atRestKey(a.keys.boxSecretKey);
    const blob = a.repo.putBlob(new TextEncoder().encode('secret note\n'), key);
    expect(a.repo.isEncrypted(blob)).toBe(true);
    expect(new TextDecoder().decode(a.repo.readBlob(blob, key)!)).toBe('secret note\n');
    const commit = a.repo.commit({
      files: [{ path: 'secret.txt', blob }],
      message: 'sealed',
      secretKey: a.keys.secretKey,
      pubkey: a.keys.pubkey,
      atRestKey: key,
    });
    expect(a.repo.verifyCommit(commit.hash, a.keys.pubkey, key)).toBe(true);
  });
});
