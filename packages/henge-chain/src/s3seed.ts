/**
 * S3-compatible seed (HIP-0013) for a local test server.
 *
 * Speaks path-style PUT and GET with AWS SigV4 (AWS4-HMAC-SHA256). Credentials are passed in by
 * the caller. This module does not read environment secrets and does not talk to AWS.
 * The in-browser preview still uses MockS3Seed, which never opens a socket.
 */
import { createServer, type Server } from 'node:http';
import { hmac } from '@noble/hashes/hmac.js';
import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8 } from './hash';

const EMPTY_PAYLOAD = 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855';

export interface S3Creds {
  accessKeyId: string;
  secretAccessKey: string;
  region?: string;
}

function sha256HexBytes(data: Uint8Array): string {
  return bytesToHex(sha256(data));
}

function hmacRaw(key: Uint8Array | string, data: string): Uint8Array {
  return hmac(sha256, typeof key === 'string' ? utf8(key) : key, utf8(data));
}

function signingKey(secret: string, date: string, region: string): Uint8Array {
  const kDate = hmacRaw(`AWS4${secret}`, date);
  const kRegion = hmacRaw(kDate, region);
  const kService = hmacRaw(kRegion, 's3');
  return hmacRaw(kService, 'aws4_request');
}

function encodePath(path: string): string {
  return path
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
}

/** SigV4 Authorization header for one request. */
export function authorizationHeader(opts: { method: string; path: string; host: string; body: Uint8Array; creds: S3Creds; amzDate: string }): string {
  const region = opts.creds.region ?? 'us-east-1';
  const payloadHash = opts.body.length ? sha256HexBytes(opts.body) : EMPTY_PAYLOAD;
  const date = opts.amzDate.slice(0, 8);
  const canonicalHeaders = `host:${opts.host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${opts.amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonical = [opts.method, encodePath(opts.path), '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${date}/${region}/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', opts.amzDate, scope, sha256HexBytes(utf8(canonical))].join('\n');
  const sig = bytesToHex(hmac(sha256, signingKey(opts.creds.secretAccessKey, date, region), utf8(stringToSign)));
  return `AWS4-HMAC-SHA256 Credential=${opts.creds.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${sig}`;
}

export interface LocalS3 {
  url: string;
  close(): Promise<void>;
}

/** A path-style S3 server on 127.0.0.1. Refuses a request whose SigV4 signature does not match `creds`. */
export async function startLocalS3(creds: S3Creds): Promise<LocalS3> {
  const objects = new Map<string, Uint8Array>();
  const server: Server = createServer(async (req, res) => {
    const chunks: Buffer[] = [];
    for await (const c of req) chunks.push(Buffer.from(c));
    const body = new Uint8Array(Buffer.concat(chunks));
    const host = String(req.headers.host ?? '');
    const amzDate = String(req.headers['x-amz-date'] ?? '');
    const path = new URL(req.url ?? '/', 'http://127.0.0.1').pathname;
    const expect = authorizationHeader({ method: req.method ?? 'GET', path, host, body, creds, amzDate });
    if (String(req.headers.authorization ?? '') !== expect) {
      res.statusCode = 403;
      res.end('bad signature');
      return;
    }
    if (req.method === 'PUT') {
      objects.set(path, body);
      res.statusCode = 200;
      res.end();
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      const obj = objects.get(path);
      if (!obj) {
        res.statusCode = 404;
        res.end();
        return;
      }
      res.statusCode = 200;
      res.setHeader('content-length', String(obj.length));
      if (req.method === 'HEAD') res.end();
      else res.end(obj);
      return;
    }
    res.statusCode = 405;
    res.end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}

/** Path-style client. `fetch` supplies the Host header the signature covers. */
export class S3Client {
  constructor(
    readonly baseUrl: string,
    readonly creds: S3Creds,
  ) {}

  putObject(bucket: string, key: string, body: Uint8Array): Promise<void> {
    return this.call('PUT', `/${bucket}/${encodeURIComponent(key)}`, body).then(() => undefined);
  }

  getObject(bucket: string, key: string): Promise<Uint8Array> {
    return this.call('GET', `/${bucket}/${encodeURIComponent(key)}`, new Uint8Array(0));
  }

  private async call(method: string, path: string, body: Uint8Array): Promise<Uint8Array> {
    const host = new URL(this.baseUrl).host;
    const amzDate = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
    const payloadHash = body.length ? sha256HexBytes(body) : EMPTY_PAYLOAD;
    const authorization = authorizationHeader({ method, path, host, body, creds: this.creds, amzDate });
    const res = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers: { authorization, 'x-amz-date': amzDate, 'x-amz-content-sha256': payloadHash },
      body: method === 'GET' || method === 'HEAD' ? undefined : Buffer.from(body),
    });
    if (!res.ok) throw new Error(`s3 ${method} ${path} -> ${res.status}`);
    return new Uint8Array(await res.arrayBuffer());
  }
}
