---
hip: 5
title: Optional Fedimint-style ecash for job payments
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [2, 4]
code: [packages/henge-chain/src/ecash.ts, packages/henge-chain/src/ecash.test.ts]
---

# HIP-0005: Optional Fedimint-style ecash for job payments

## Summary

A Henge can run a small federation mint. Members swap bonded-asset balance for blind-signed ecash
notes and pay each other for jobs off chain. The mint can't link who paid whom. Ecash is optional
(`chain.payments.rail: ecash`). Bonds and slashing stay on the chain and Solana.

## Motivation

Paying per job on chain puts every payment, sender and amount in the sequencer's view and in the
block log. Ecash moves small payments off the chain and hides the link between issuance and spend.

## Specification

### 1. Federation

- `n` guardians, threshold `t`. Each denomination (powers of two in base units) has its own mint
  key, split with Shamir sharing. Any `t` guardians can sign. Fewer can't.
- Guardians are members picked by the Henge (often the committee). Test Swarm default: 5
  guardians, threshold 3.

### 2. Notes

- A note is `(denomination, secret, signature)`. The signature is a BLS signature over
  `hash_to_curve(secret)` under the denomination's mint key.
- Issue: the wallet blinds `H(secret)` with a random scalar `r`, guardians each sign the blinded
  point with their share, the wallet combines `t` partial signatures with Lagrange coefficients
  and unblinds by `r^-1`. Guardians only ever see blinded points.
- Spend: the payee sends the note to the federation in `reissue`. The federation checks the
  signature and that the secret's nullifier is unspent, marks it spent and issues fresh notes to
  the payee's blinded outputs. Inputs must equal outputs.
- Redeem: notes back to balance. The federation's reserve goes down.

### 3. Ties to the chain

- Issuance is backed one to one by bonded-asset balance moved into the federation's reserve.
- Guardians who sign double spends are slashable under HIP-0003 with a `fraud_proof`. Planned.

## Security and privacy

- Unlinkable to the mint by construction (blind signatures). Amount and timing still leak through
  denominations and when notes are reissued.
- Custodial: `t` colluding guardians can print notes or freeze funds. Keep amounts small.
- Legal: running a mint can be money transmission in some places. Test mode only until a Henge has
  counsel.

## Implementation status

- Threshold blind BLS signatures, issue, reissue with change, redeem, double-spend refusal,
  offline guardians below threshold: REAL crypto, tested.
- Feldman VSS key generation: REAL, tested. No trusted dealer. The joint secret is not stored.
  Parties run in one test process.
- Guardian networking and consensus between hosts: NOT DONE. Reserve is a counter, not a Solana account.
- Slashing guardians for double-sign: NOT DONE.

## Open questions

- DKG choice (Pedersen or FROST-style) for live mode.
- Whether to reuse the committee as guardians.

<!-- spec-overlay:end -->
## 22. Ecash

From [HIP-0005](hips/hip-0005-ecash.md).

Optional micropayments use threshold blind BLS signatures: issue, reissue, redeem, and a second spend is refused. The mint key is a Feldman verifiable secret sharing ceremony: each guardian holds a share and the joint secret is not stored. Guardians still run in one test process. Host-to-host consensus is not built.
<!-- /spec-overlay -->
