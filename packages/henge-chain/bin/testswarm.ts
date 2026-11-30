/**
 * `pnpm henge:testswarm`: start a local Test Swarm (HIP-0008).
 *
 *   pnpm henge:testswarm                      5 members, 2 agents, phase 2, ecash on
 *   pnpm henge:testswarm --members 25         enough members for a real 21-seat committee draw
 *   pnpm henge:testswarm --privacy shielded   Private mode on from the start
 *   pnpm henge:testswarm --model ollama:llama3.2   use a local Ollama model if it is running
 *   pnpm henge:testswarm --blocks 30          run 30 blocks, print a summary, exit (CI)
 *
 * While it runs, type `help`. It also serves http://127.0.0.1:8790/state and POST /cmd so the
 * Test Swarm view in the Henge web app can attach to it (/chain?swarm=http://127.0.0.1:8790).
 * Test tokens only. Nothing touches Solana or any real funds.
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { ollamaModel, replay, runCommand, TestSwarm, type PrivacyLevel } from '../src/index';
import { installOptionalGlyph, SWARM_CHAIN_GLYPH, swarmChainInstalled } from '../src/swarm-chain-glyph';

/** Read the Henge Henge file and install Swarm Chain in memory. `chain.enabled` is left as written. */
export function installSwarmChainForHarness(text: string): { id: string; enabled: boolean; installed: boolean; uses: string[] } {
  const doc = parse(text) as { id?: string; chain?: { enabled?: boolean }; glyphs?: { use: string }[] };
  const next = installOptionalGlyph(doc, SWARM_CHAIN_GLYPH, ['chain:read', 'chain:submit', 'chain:bond', 'chain:validate']);
  const uses = (next.doc.glyphs ?? []).map((g) => g.use);
  if (!swarmChainInstalled(uses)) throw new Error('Swarm Chain glyph install failed');
  if (doc.chain?.enabled === false && next.doc.chain?.enabled !== false) throw new Error('glyph install must not set chain.enabled');
  return { id: String(doc.id ?? ''), enabled: next.doc.chain?.enabled === true, installed: next.installed, uses };
}

const hengeFile = fileURLToPath(new URL('../../../henges/henge-henge.henge.yaml', import.meta.url));
const installed = installSwarmChainForHarness(readFileSync(hengeFile, 'utf8'));
console.log(`glyph: ${installed.installed ? 'installed' : 'already present'} ${SWARM_CHAIN_GLYPH} on ${installed.id}; chain.enabled ${installed.enabled}. The Henge Henge file on disk is unchanged.`);

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

const modelArg = arg('model');
let model;
if (modelArg?.startsWith('ollama:')) {
  model = (await ollamaModel(modelArg.slice(7))) ?? undefined;
  console.log(model ? `using local model ${model.id} (not bit-exact across hardware; mismatches escalate, see HIP-0003)` : `Ollama model ${modelArg} not reachable, using the deterministic mock`);
}

const swarm = new TestSwarm({
  members: Number(arg('members') ?? 5),
  agents: Number(arg('agents') ?? 2),
  phase: (Number(arg('phase') ?? 2) as 1 | 2),
  privacy: (arg('privacy') as PrivacyLevel) ?? 'off',
  ecash: !flag('no-ecash'),
  ...(model ? { model } : {}),
});
const interval = Number(arg('interval') ?? 1000);
const maxBlocks = arg('blocks') ? Number(arg('blocks')) : null;
const quiet = flag('quiet');

function run(line: string): string {
  const cmd = line.trim().split(/\s+/)[0];
  if (cmd === 'pause') return ((paused = true), 'paused');
  if (cmd === 'resume') return ((paused = false), 'resumed');
  if (cmd === 'quit') process.exit(0);
  return runCommand(swarm, line);
}

let paused = false;
let printed = 0;
const port = Number(arg('port') ?? 8790);
if (maxBlocks === null) {
  createServer((req, res) => {
    res.setHeader('access-control-allow-origin', '*');
    res.setHeader('access-control-allow-headers', 'content-type');
    if (req.method === 'OPTIONS') return void res.end();
    if (req.url === '/state') {
      res.setHeader('content-type', 'application/json');
      return void res.end(JSON.stringify(swarm.snapshot()));
    }
    if (req.url === '/cmd' && req.method === 'POST') {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        const { cmd } = JSON.parse(body || '{}') as { cmd?: string };
        res.end(JSON.stringify({ out: cmd ? run(cmd) : 'no cmd' }));
      });
      return;
    }
    res.statusCode = 404;
    res.end();
  }).listen(port, '127.0.0.1', () => console.log(`TEST SWARM on ${swarm.params.hengeId}: http://127.0.0.1:${port}/state  (type help)`));
  createInterface({ input: process.stdin }).on('line', (l) => l.trim() && console.log(run(l)));
}

for (;;) {
  if (!paused) {
    const v = await swarm.tick();
    if (!quiet) {
      const flags = [v.cert ? `final r${v.cert.rounds}` : '', v.anchored ? 'anchored' : '', v.slashes ? `SLASH x${v.slashes}` : '', v.shielded ? `shielded x${v.shielded}` : ''].filter(Boolean).join(' ');
      console.log(`#${String(v.height).padStart(4)} ${v.hash.slice(7, 19)} txs ${String(v.txs.length).padStart(2)} ${flags}`);
      for (const l of swarm.log.slice(printed)) if (l.kind !== 'check' || l.text.includes('MISMATCH')) console.log(`      ${l.kind}: ${l.text}`);
      printed = swarm.log.length;
    }
    if (maxBlocks !== null && v.height >= maxBlocks) {
      console.log(JSON.stringify(swarm.snapshot().metrics, null, 2));
      // Rebuild the chain from genesis and check every signature, link and root (HIP-0002 section 5).
      const r = replay(swarm.params, swarm.seq.blocks, swarm.seq.opts.keys.pubkey);
      if (!r.ok) {
        console.error(`replay FAILED at height ${r.height}: ${r.reason}`);
        process.exit(1);
      }
      console.log(`replay ok: ${swarm.seq.blocks.length} blocks rebuilt from genesis, state roots match`);
      process.exit(0);
    }
  }
  await new Promise((r) => setTimeout(r, maxBlocks !== null ? 0 : interval));
}
