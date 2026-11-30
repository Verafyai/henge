/**
 * SSH signature armor (PROTOCOL.sshsig), the format `gpg.format ssh` uses.
 * Namespace `git` is what Git passes to ssh-keygen -Y sign. This does not call GitHub.
 */
import { ed25519 } from '@noble/curves/ed25519.js';
import { sha256, sha512 } from '@noble/hashes/sha2.js';
import { bytesToHex, hexToBytes, utf8 } from './hash';

const MAGIC = utf8('SSHSIG');

function u32(n: number): Uint8Array {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, n);
  return b;
}

function sshBytes(data: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + data.length);
  out.set(u32(data.length), 0);
  out.set(data, 4);
  return out;
}

function sshText(s: string): Uint8Array {
  return sshBytes(utf8(s));
}

function concat(parts: Uint8Array[]): Uint8Array {
  const n = parts.reduce((s, p) => s + p.length, 0);
  const out = new Uint8Array(n);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

function readString(buf: Uint8Array, at: { i: number }): Uint8Array {
  if (at.i + 4 > buf.length) throw new Error('truncated ssh string');
  const n = new DataView(buf.buffer, buf.byteOffset, buf.byteLength).getUint32(at.i);
  at.i += 4;
  const data = buf.slice(at.i, at.i + n);
  if (data.length !== n) throw new Error('truncated ssh string');
  at.i += n;
  return data;
}

/** OpenSSH one-line public key: `ssh-ed25519 AAAA...` */
export function sshPublicKeyLine(pubkeyHex: string): string {
  const blob = concat([sshText('ssh-ed25519'), sshBytes(hexToBytes(pubkeyHex))]);
  return `ssh-ed25519 ${Buffer.from(blob).toString('base64')}`;
}

/** Parse an OpenSSH ed25519 public key line. Returns the raw 32-byte key as hex. */
export function parseSshPublicKeyLine(line: string): string {
  const parts = line.trim().split(/\s+/);
  const b64 = parts[1];
  if (parts[0] !== 'ssh-ed25519' || !b64) throw new Error('not an ssh-ed25519 public key');
  const blob = new Uint8Array(Buffer.from(b64, 'base64'));
  const at = { i: 0 };
  const type = new TextDecoder().decode(readString(blob, at));
  if (type !== 'ssh-ed25519') throw new Error('not an ssh-ed25519 public key');
  const pk = readString(blob, at);
  if (pk.length !== 32) throw new Error('bad ed25519 public key length');
  return bytesToHex(pk);
}

function hashMessage(algorithm: string, message: Uint8Array): Uint8Array {
  if (algorithm === 'sha512') return sha512(message);
  if (algorithm === 'sha256') return sha256(message);
  throw new Error(`unsupported ssh hash ${algorithm}`);
}

function signedBlob(namespace: string, hashAlgorithm: string, message: Uint8Array): Uint8Array {
  return concat([MAGIC, sshText(namespace), sshText(''), sshText(hashAlgorithm), sshBytes(hashMessage(hashAlgorithm, message))]);
}

function ed25519KeyBlob(pubkey: Uint8Array): Uint8Array {
  return concat([sshText('ssh-ed25519'), sshBytes(pubkey)]);
}

/** Armored SSH signature over `message` in `namespace` (use `git` for Git commits). */
export function signSsh(namespace: string, message: Uint8Array, secretKey: Uint8Array): string {
  const pubkey = ed25519.getPublicKey(secretKey);
  const sig = ed25519.sign(signedBlob(namespace, 'sha512', message), secretKey);
  const sigBlob = concat([sshText('ssh-ed25519'), sshBytes(sig)]);
  const body = concat([MAGIC, u32(1), sshBytes(ed25519KeyBlob(pubkey)), sshText(namespace), sshText(''), sshText('sha512'), sshBytes(sigBlob)]);
  const b64 = Buffer.from(body).toString('base64');
  const lines = b64.match(/.{1,70}/g) ?? [];
  return `-----BEGIN SSH SIGNATURE-----\n${lines.join('\n')}\n-----END SSH SIGNATURE-----\n`;
}

/** True when the armored signature is a valid ed25519 SSHSIG over `message`. */
export function verifySsh(namespace: string, message: Uint8Array, armor: string, pubkeyHex: string): boolean {
  const m = armor.match(/-----BEGIN SSH SIGNATURE-----\n([\s\S]*?)\n-----END SSH SIGNATURE-----/);
  if (!m?.[1]) return false;
  try {
    const body = new Uint8Array(Buffer.from(m[1].replace(/\s/g, ''), 'base64'));
    if (body.length < 10 || new TextDecoder().decode(body.slice(0, 6)) !== 'SSHSIG') return false;
    const version = new DataView(body.buffer, body.byteOffset, body.byteLength).getUint32(6);
    if (version !== 1) return false;
    const at = { i: 10 };
    const pkBlob = readString(body, at);
    const ns = new TextDecoder().decode(readString(body, at));
    readString(body, at);
    const hashAlg = new TextDecoder().decode(readString(body, at));
    const sigWrap = readString(body, at);
    if (ns !== namespace || (hashAlg !== 'sha512' && hashAlg !== 'sha256')) return false;
    const keyAt = { i: 0 };
    const keyType = new TextDecoder().decode(readString(pkBlob, keyAt));
    const embedded = readString(pkBlob, keyAt);
    if (keyType !== 'ssh-ed25519' || bytesToHex(embedded) !== pubkeyHex) return false;
    const inner = { i: 0 };
    const type = new TextDecoder().decode(readString(sigWrap, inner));
    const sig = readString(sigWrap, inner);
    if (type !== 'ssh-ed25519') return false;
    return ed25519.verify(sig, signedBlob(namespace, hashAlg, message), embedded);
  } catch {
    return false;
  }
}
