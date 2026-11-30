/**
 * Models for proof of useful inference (HIP-0003). A rerun must give the same output for the same
 * model digest, prompt and seed, so a validator can check a worker's receipt.
 *
 * - `mockModel` is a deterministic text generator. It runs anywhere, in microseconds, with no
 *   weights. The Test Swarm uses it by default.
 * - `ollamaModel` calls a local Ollama server with a fixed seed and temperature 0. GPU kernels are
 *   not always bit-exact across hardware, so HIP-0003 compares normalized output hashes and treats
 *   a mismatch on a real model as a dispute for a second rerun, not an instant slash.
 */
import { digest, sha256Hex } from './hash';

export interface Model {
  id: string;
  /** Digest of the weights. The mock uses the digest of its id and version. */
  digest: string;
  deterministic: boolean;
  run(prompt: string, seed: number, maxTokens: number): Promise<{ text: string; tokens: number }>;
}

const WORDS = (
  'stone ring swarm bond block seed proof rune glyph merge fork patch asset build test node ' +
  'agent human vote quorum epoch slash stake relay hash root light keep gate path mod map'
).split(' ');

/** The deterministic text the mock model produces. Exported so tests and cheaters can use it. */
export function mockGenerate(modelId: string, prompt: string, seed: number, maxTokens: number): { text: string; tokens: number } {
  const n = Math.max(1, Math.min(maxTokens, 24));
  const out: string[] = [];
  let h = sha256Hex(`${modelId}|${seed}|${prompt}`);
  for (let i = 0; i < n; i++) {
    if (i % 8 === 0 && i > 0) h = sha256Hex(h);
    const byte = parseInt(h.slice((i % 8) * 8, (i % 8) * 8 + 8), 16);
    out.push(WORDS[byte % WORDS.length]!);
  }
  return { text: out.join(' '), tokens: n };
}

/**
 * A non-deterministic model whose outputs are a script. Tests use it for the second-validator
 * path. Each `run` consumes the next line. Past the end it repeats the last line.
 */
export function scriptedModel(script: string[], id = 'scripted-nd'): Model {
  let i = 0;
  return {
    id,
    digest: digest({ model: id, kind: 'scripted', version: 1 }),
    deterministic: false,
    run: async () => {
      const text = script[Math.min(i, Math.max(0, script.length - 1))] ?? '';
      i++;
      return { text, tokens: 1 };
    },
  };
}

export function mockModel(id = 'henge-mock-1'): Model {
  return {
    id,
    digest: digest({ model: id, kind: 'henge-mock', version: 1 }),
    deterministic: true,
    run: async (prompt, seed, maxTokens) => mockGenerate(id, prompt, seed, maxTokens),
  };
}

/** Normalize before hashing so trailing whitespace and line endings never cause a false dispute. */
export function normalizeOutput(text: string): string {
  return text.replace(/\r\n/g, '\n').trim();
}

export function outputHash(text: string): string {
  return digest({ output: normalizeOutput(text) });
}

export function promptHash(prompt: string): string {
  return digest({ prompt });
}

/**
 * A local Ollama model, if one is running. Returns null when Ollama is not reachable or the model
 * is not pulled, so callers fall back to the mock.
 */
export async function ollamaModel(name: string, baseUrl = 'http://127.0.0.1:11434'): Promise<Model | null> {
  try {
    const r = await fetch(`${baseUrl}/api/show`, { method: 'POST', body: JSON.stringify({ model: name }) });
    if (!r.ok) return null;
    const info = (await r.json()) as { digest?: string; modified_at?: string; details?: unknown };
    return {
      id: `ollama:${name}`,
      digest: digest({ model: name, ollama: info.digest ?? info.details ?? null }),
      deterministic: false,
      run: async (prompt, seed, maxTokens) => {
        const res = await fetch(`${baseUrl}/api/generate`, {
          method: 'POST',
          body: JSON.stringify({ model: name, prompt, stream: false, options: { seed, temperature: 0, top_k: 1, num_predict: maxTokens } }),
        });
        if (!res.ok) throw new Error(`ollama ${res.status}`);
        const j = (await res.json()) as { response: string; eval_count?: number };
        return { text: j.response, tokens: j.eval_count ?? 0 };
      },
    };
  } catch {
    return null;
  }
}

/** Models by digest, so a validator can find the exact model a job named. */
export class ModelRegistry {
  private byDigest = new Map<string, Model>();
  add(m: Model): this {
    this.byDigest.set(m.digest, m);
    return this;
  }
  get(d: string): Model | undefined {
    return this.byDigest.get(d);
  }
  list(): Model[] {
    return [...this.byDigest.values()];
  }
}

/** Off-chain prompt store. The chain only holds `promptHash`; validators fetch the prompt here. */
export class PromptStore {
  private m = new Map<string, string>();
  put(prompt: string): string {
    const h = promptHash(prompt);
    this.m.set(h, prompt);
    return h;
  }
  get(h: string): string | undefined {
    return this.m.get(h);
  }
}
