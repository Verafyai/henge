---
hip: 3
title: Swarm validation and proof of useful inference
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: real
requires: [2]
code: [packages/henge-chain/src/fraud.ts, packages/henge-chain/src/model.ts, packages/henge-chain/src/chain.test.ts]
---

# HIP-0003: Swarm validation and proof of useful inference

## Summary

Swarm members check each other. A share of jobs gets rerun by another bonded member with the same
model, prompt and seed. A mismatch leads to a fraud proof, a rerun by the verifier, and a slash
that pays the reporter. Liveness counts as reputation, and downtime costs reputation, never stake.

## Motivation

Home boxes are paid for work nobody can watch. Without checks, faking output is free money.
Rerunning every job doubles the cost. Spot checks plus slashing make cheating a losing bet.

## Specification

### 1. Receipts

A receipt holds `jobId, worker, modelDigest, promptHash, seed, outputHash, tokens`. It must match
the job's model digest, prompt hash and seed. `outputHash` is the digest of the normalized output
(CRLF to LF, trimmed).

### 2. Worker assignment

The chain picks the worker: among active members bonded at least `min_bond`, excluding the
requester, index `H(jobId, prevBlockHash) mod n`. Nobody picks their own worker.

### 3. Spot checks

- A share `spot_check_bps` of receipts gets checked (test default 2500, so one in four).
- The validator must be bonded and must not be the worker. It fetches the prompt from the
  off-chain prompt store, checks it against `promptHash`, reruns and posts `attest` with its
  output hash. The chain checks that `agrees` matches the hashes.
- Agree: job becomes `verified`, worker +2 reputation, validator +1.
- Disagree: job becomes `disputed`. The validator posts a fraud proof.

### 4. Fraud proofs

- `faked_receipt`: the exact on-chain receipt plus the honest rerun hash. The sequencer's verifier
  reruns the job itself before including the proof, and records the verdict in the block. Full
  verifiers can rerun again.
- `double_sign`: two headers at one height, both validly signed by the same key, with different
  contents.
- One piece of evidence slashes once. A member can't report itself.

### 5. Slashing

Slash amounts are basis points of the offender's bonded plus unbonding stake (test defaults: 5000
for a faked receipt, 10000 for double-signing). Bonded stake goes first, then stake in cooldown.
`reporter_reward_bps` of the slash goes to the reporter (test default 5000); the rest is burned.
The offender loses 200 reputation.

### 6. Determinism

The mock model is bit-exact by construction. Real GPU models are not always bit-exact across
hardware, even with a fixed seed and temperature 0. For a model marked non-deterministic, the
verifier reruns twice; if its own reruns disagree it refuses to call fraud and the dispute
escalates to another validator. No slash on a single noisy rerun.

### 7. Liveness

Members send `heartbeat` txs (+1 reputation). At each epoch edge a member with no heartbeat for a
full epoch loses `downtime_reputation_penalty` (test default 10). Downtime never slashes stake.

## Implementation status

- Receipts, assignment, spot checks, attestations, both fraud proof kinds, slashing with reporter
  reward and burn, one-shot evidence, liveness reputation: REAL, tested.
- Deterministic mock model: REAL. Local Ollama adapter with fixed seed: REAL code, not covered by
  CI because CI has no model.
- Second validator for a non-deterministic model: REAL in test mode. If one validator's two reruns
  disagree, a second validator reruns. A slash happens only when that second pair agrees with
  itself and disagrees with the receipt. Two noisy validators do not slash.

## Open questions

- Spot-check rate per Henge or adaptive by reputation?
- Normalization rules for structured outputs (JSON, code).

<!-- spec-overlay:end -->
## 20. Swarm validation

From [HIP-0003](hips/hip-0003-swarm-validation.md).

Spot-check reruns use a fixed seed. A faked receipt and a sequencer double-sign are fraud proofs. The reporter is paid part of the slash. Liveness is reputation. A non-deterministic model escalates to a second validator in test mode. One noisy rerun does not slash.
<!-- /spec-overlay -->
