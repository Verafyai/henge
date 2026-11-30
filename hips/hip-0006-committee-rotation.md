---
hip: 6
title: Phase 2 committee rotation and BLS finality
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [2, 4]
code: [packages/henge-chain/src/committee.ts, packages/henge-chain/src/crypto.ts, packages/henge-chain/src/chain.test.ts]
---

# HIP-0006: Phase 2 committee rotation and BLS finality

## Summary

Once a Henge is big enough, a single sequencer is the weak point. Phase 2 draws a committee of
21 to 31 bonded members each epoch with a VRF, caps stake per operator, and finalizes blocks with
an aggregated BLS certificate in one or two rounds, in the style of Solana's Alpenglow Votor.
Checkpoints still go to Solana.

## Motivation

The committee makes withholding and reordering visible and lets the Henge rotate who runs things.
The stake cap stops one operator with many boxes from owning the committee.

## Specification

### 1. Draw

- Eligible: active, bonded at least `min_bond`, posted a `vrf` tx for the next epoch.
- VRF input: `henge-vrf | epoch_seed`. Proof: the member's ed25519 signature over that input.
  Output: the hash of the proof. Anyone can verify it with the member's public key. ed25519
  signatures are deterministic, so a member can't grind for a better output.
- Weights: bonded stake, with each operator's total capped at `operator_stake_cap` and scaled
  down across its members.
- Weighted sample without replacement (Efraimidis-Spirakis): key `ln(u) / w` with `u` from the
  VRF output, top `committee.size` keys win. Size is clamped to 21..31 and to the eligible count.
- The next epoch seed is the digest of the new epoch number and the edge block's parent hash.
  Mixing in the VRF outputs is an open question.

### 2. Finality

- Each committee member BLS-signs `henge_id | height | block_hash | round`.
- Round 1: signers holding at least 80% of capped committee stake finalize the block (fast path).
- Otherwise round 2: at least 60% notarize in round 1 and at least 60% sign round 2.
- The certificate carries the signer list and one aggregate signature. Anyone verifies it with the
  signers' BLS keys. Keys need a proof of possession at `join` to block rogue-key attacks.
- Under 60%: the block is produced but stays unfinalized.

### 3. Checkpoints

Unchanged from HIP-0002. In live mode the checkpoint should carry the certificate (planned).

## Implementation status

- VRF-style draw, stake cap, weighted sampling, 21..31 clamp, epoch rotation: REAL, tested with 25
  members.
- BLS keys with proof of possession, aggregate votes, one and two round certificates, certificate
  verification: REAL, tested.
- The VRF is an ed25519 signature hash, not RFC 9381 ECVRF. Deterministic and verifiable, but not
  a standard VRF. Left as is on purpose.
- Leader rotation: REAL. After a committee exists, each block is signed by `H(epochSeed, height)`
  mod the committee, and replay rejects a different proposer. View change when that leader is
  offline: NOT DONE.
- Certificate on Solana checkpoints: NOT DONE.

## Open questions

- Should the committee size scale with total stake?
- Penalties for committee members who don't vote.

<!-- spec-overlay:end -->
## 23. Committee rotation

From [HIP-0006](hips/hip-0006-committee-rotation.md).

Phase 2 draws 21 to 31 seats from bonded members, with an operator stake cap. Finality is one or two rounds of aggregated BLS signatures. The draw is an ed25519 signature used as a VRF, not RFC 9381. After the draw, block proposers rotate through the committee. View change for an offline leader is not built.
<!-- /spec-overlay -->
