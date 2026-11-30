/**
 * Fraud-proof verifier (HIP-0003, HIP-0004). Two kinds of fraud slash stake:
 *
 * 1. `faked_receipt`: a worker posted an output hash that an honest rerun of the same model, prompt
 *    and seed does not reproduce. The verifier fetches the prompt from the off-chain store, checks
 *    it against the on-chain prompt hash, reruns the model and compares output hashes.
 * 2. `double_sign`: one key signed two different block headers at the same height. Checked with
 *    the signer's ed25519 key alone, no rerun needed.
 *
 * `checkFraudProofStatic` is the part every replaying node checks. `verifyFraudProof` adds the
 * rerun. A non-deterministic model (a real GPU model) needs two matching reruns that both disagree
 * with the receipt before it counts as fraud.
 */
import { unsigned, verifyBody } from './crypto';
import { digest } from './hash';
import { outputHash, promptHash, type Model, type ModelRegistry, type PromptStore } from './model';
import type { ChainState, FraudProof } from './types';

export type StaticCheck = { ok: true; offender: string; evidenceKey: string } | { ok: false; reason: string };

export interface FraudVerdict {
  fraud: boolean;
  reason: string;
  /** Output hash the verifier got on rerun. */
  rerunOutputHash?: string;
}

export function checkFraudProofStatic(state: ChainState, proof: FraudProof): StaticCheck {
  if (proof.kind === 'faked_receipt') {
    const j = state.jobs[proof.receipt.jobId];
    if (!j?.receipt) return { ok: false, reason: 'no receipt on chain for that job' };
    if (digest(j.receipt) !== digest(proof.receipt)) return { ok: false, reason: 'receipt does not match the one on chain' };
    if (j.status === 'slashed') return { ok: false, reason: 'job already slashed' };
    if (proof.rerunOutputHash === proof.receipt.outputHash) return { ok: false, reason: 'claimed rerun matches the receipt' };
    return { ok: true, offender: j.worker, evidenceKey: `receipt:${proof.receipt.jobId}` };
  }
  const { a, b, signer } = proof;
  const m = state.members[signer];
  if (!m) return { ok: false, reason: 'unknown signer' };
  if (a.height !== b.height) return { ok: false, reason: 'headers are at different heights' };
  if (a.hengeId !== b.hengeId || a.hengeId !== state.params.hengeId) return { ok: false, reason: 'headers from another Henge' };
  if (a.proposer !== signer || b.proposer !== signer) return { ok: false, reason: 'signer did not propose both headers' };
  if (digest(unsigned(a)) === digest(unsigned(b))) return { ok: false, reason: 'headers are identical' };
  if (!verifyBody(unsigned(a), a.sig, m.pubkey) || !verifyBody(unsigned(b), b.sig, m.pubkey)) return { ok: false, reason: 'a header signature does not verify' };
  return { ok: true, offender: signer, evidenceKey: `ds:${signer}:${a.height}` };
}

export async function verifyFraudProof(
  state: ChainState,
  proof: FraudProof,
  deps: { models: ModelRegistry; prompts: PromptStore },
): Promise<FraudVerdict> {
  const stat = checkFraudProofStatic(state, proof);
  if (!stat.ok) return { fraud: false, reason: stat.reason };
  if (proof.kind === 'double_sign') return { fraud: true, reason: 'two signed headers at one height' };
  const r = proof.receipt;
  const model = deps.models.get(r.modelDigest);
  if (!model) return { fraud: false, reason: 'verifier does not have that model' };
  const prompt = deps.prompts.get(r.promptHash);
  if (prompt === undefined) return { fraud: false, reason: 'prompt not available' };
  if (promptHash(prompt) !== r.promptHash) return { fraud: false, reason: 'prompt does not match its hash' };
  const job = state.jobs[r.jobId]!.job;
  const first = outputHash((await model.run(prompt, r.seed, job.maxTokens)).text);
  if (!model.deterministic) {
    const second = outputHash((await model.run(prompt, r.seed, job.maxTokens)).text);
    if (first !== second) return { fraud: false, reason: 'model is not reproducible on this verifier; escalate to a second validator', rerunOutputHash: first };
  }
  if (first === r.outputHash) return { fraud: false, reason: 'rerun matches the receipt', rerunOutputHash: first };
  return { fraud: true, reason: 'rerun output differs from the receipt', rerunOutputHash: first };
}

/**
 * One validator's rerun. A deterministic model is a single run. A non-deterministic model must
 * agree with itself. If its two runs differ, the caller asks a second validator instead of
 * calling fraud. One noisy rerun is not a slash.
 */
export async function rerunForCheck(model: Model, prompt: string, seed: number, maxTokens: number): Promise<{ status: 'hash'; outputHash: string } | { status: 'escalate' }> {
  const first = outputHash((await model.run(prompt, seed, maxTokens)).text);
  if (model.deterministic) return { status: 'hash', outputHash: first };
  const second = outputHash((await model.run(prompt, seed, maxTokens)).text);
  if (first !== second) return { status: 'escalate' };
  return { status: 'hash', outputHash: first };
}
