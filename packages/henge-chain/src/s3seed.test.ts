import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { AssetNode, fixtureTexture } from './assets';
import { testKeys } from './crypto';
import { S3Client, startLocalS3 } from './s3seed';

describe('local S3-compatible seed', () => {
  it('puts and gets a chunk with SigV4 and refuses a bad signature', async () => {
    const creds = { accessKeyId: `AKIA${randomBytes(8).toString('hex')}`, secretAccessKey: randomBytes(24).toString('hex') };
    const server = await startLocalS3(creds);
    try {
      const keys = testKeys('s3');
      const node = new AssetNode('member-1');
      const texture = fixtureTexture();
      const { manifest } = node.importFile('textures/stone.raw', texture, {
        license: { spdx: 'CC-BY-4.0', attribution: 'fixture' },
        provenance: { kind: 'human', authors: [keys.pubkey], modelIdHash: null, weightsHash: null, promptHash: null, seedHash: null },
        secretKey: keys.secretKey,
        pubkey: keys.pubkey,
      });
      const hash = manifest.chunks[0]!;
      const bytes = node.readChunk(hash)!;
      const client = new S3Client(server.url, creds);
      await client.putObject('henge-test', hash, bytes);
      const got = await client.getObject('henge-test', hash);
      expect(Buffer.from(got).equals(Buffer.from(bytes))).toBe(true);
      const bad = new S3Client(server.url, { ...creds, secretAccessKey: randomBytes(24).toString('hex') });
      await expect(bad.getObject('henge-test', hash)).rejects.toThrow(/403/);
    } finally {
      await server.close();
    }
  });
});
