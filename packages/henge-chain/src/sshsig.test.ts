import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { testKeys } from './crypto';
import { parseSshPublicKeyLine, signSsh, sshPublicKeyLine, verifySsh } from './sshsig';

describe('SSH signature wrapper', () => {
  it('verifies ssh-keygen signatures and is verified by ssh-keygen', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'henge-sshsig-'));
    const key = path.join(dir, 'id');
    execFileSync('ssh-keygen', ['-t', 'ed25519', '-f', key, '-N', '', '-q']);
    const message = path.join(dir, 'commit');
    const bytes = Buffer.from('tree deadbeef\nauthor test 1700000000 +0000\n\ninit\n');
    writeFileSync(message, bytes);
    execFileSync('ssh-keygen', ['-Y', 'sign', '-f', key, '-n', 'git', message]);
    const armor = readFileSync(`${message}.sig`, 'utf8');
    const hex = parseSshPublicKeyLine(readFileSync(`${key}.pub`, 'utf8'));
    expect(verifySsh('git', bytes, armor, hex)).toBe(true);
    expect(verifySsh('file', bytes, armor, hex)).toBe(false);

    const ours = testKeys('ssh-wrap');
    const signed = signSsh('git', bytes, ours.secretKey);
    expect(verifySsh('git', bytes, signed, ours.pubkey)).toBe(true);
    const allowed = path.join(dir, 'allowed');
    writeFileSync(allowed, `henge-test namespaces="git" ${sshPublicKeyLine(ours.pubkey)}\n`);
    const sig = path.join(dir, 'ours.sig');
    writeFileSync(sig, signed);
    execFileSync('ssh-keygen', ['-Y', 'verify', '-f', allowed, '-I', 'henge-test', '-n', 'git', '-s', sig], { input: bytes });
  });
});
