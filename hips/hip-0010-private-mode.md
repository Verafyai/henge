---
hip: 10
title: Private mode
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [2, 3, 4, 9]
code: [packages/henge-chain/src/private.ts, packages/henge-chain/src/private.test.ts, packages/henge-chain/src/testswarm.ts]
---

# HIP-0010: Private mode

## Summary

Private mode is a per-Henge setting with per-agent overrides. It has two levels.

- **Encrypted**: messages and job payloads are end-to-end encrypted between members, stored
  encrypted at rest, and each member has their own keys. Built on audited libraries.
- **Shielded**: on top of that, value moves through a shielded pool in the Zcash and Aztec note
  model (commitments and nullifiers), receipts carry only salted commitments or ZK-attested
  results, and traffic is padded and batched with a hook for a relay or mixnet.

The zero-knowledge prover in this PR is a **mock** behind the real interface. It is labeled MOCK
in code, in the UI and here.

## Motivation

Some Henges work on private code or data. Some members don't want their earnings or job history
readable by everyone in the Henge. Without Private mode the local chain is a public ledger to every
member and to the sequencer.

## Specification

### 1. Settings

```yaml
privacy:
  default: off | encrypted | shielded
  agents: { <agent id>: off | encrypted | shielded }   # override per agent
  obfuscate_traffic: true | false                       # padding, batching, cover traffic
  relay: direct | mixnet
```

`shielded` implies `encrypted`. An agent override beats the Henge default.

### 2. Keys

Each member has an ed25519 signing key (chain), a BLS key (finality) and an x25519 box key
(encryption), all registered at `join`. The at-rest key is HKDF-SHA256 of the box secret with a
fixed label. Keys never leave the device.

### 3. Encrypted level

- Sealed box: ephemeral x25519 ECDH with the recipient's box key, HKDF-SHA256, XChaCha20-Poly1305
  with a random 24-byte nonce. The job id is bound as associated data so a payload can't be
  replayed into another job. Library: `@noble/curves`, `@noble/hashes`, `@noble/ciphers`
  (audited, no native code).
- Job flow: the requester seals the prompt to the assigned worker. The worker seals the output
  back to the requester. On chain: hashes only, as always.
- At rest: prompts, outputs and messages stored with XChaCha20-Poly1305 under the at-rest key,
  with a label as associated data.

### 4. Shielded level

- Note: `(value, owner, rho, r)`. Commitment `cm = H(value | owner | rho | r)`. Owner is
  `H(spending key)`. Nullifier `nf = H(spending key | rho)`.
- The chain keeps the list of commitments, a set of known Merkle roots and a nullifier set.
- `shield(amount, cm)`: public amount in, one commitment out.
- `transfer(root, nullifiers, commitments)`: spends notes and creates notes. Inputs equal outputs.
  Amounts and owners stay hidden.
- `unshield(root, nullifier, amount)`: one note out to a public balance.
- Each op carries a proof of the relation: inputs are in the tree, the spender owns them, the
  nullifiers are correct, values balance. A spent nullifier or unknown root is refused.

### 5. Receipts and spot checks

- In Private mode a receipt commits to the output with a salt, `H(output | salt)`, so nobody can
  test guesses against it.
- For a spot check the worker seals `{output, salt}` to the validator only. The validator reruns
  and proves "my rerun matches the commitment" (`spot_check` relation). The chain learns pass or
  fail, not the output.

### 6. Metadata

- Pad every sealed payload to the next bucket (256, 1024, 4096, 16384 or 65536 bytes).
- Send in fixed-size batches each tick, filling with cover messages.
- `RelayHook` is the interface for a relay or mixnet. `DirectRelay` is the only one shipped.

### 7. Proof system

`ZkProver` and `ZkVerifier` are the interface. This PR ships `TrustedMockProver`: it checks the
witness, then signs the statement with an ed25519 key. That is a trusted attestation, **not zero
knowledge and not sound against whoever holds the prover key**. The planned real prover is a
circuit for the four relations (shield, transfer, unshield, spot_check) in Noir, Halo2 or Groth16,
with the verifier key in a planned `chain.zk_verifier_key` field.

## Tradeoffs, stated plainly

- **Spot checks vs privacy.** A validator must see the prompt to rerun it. Private mode limits
  that to one validator per check, sealed to them. It does not hide the prompt from that
  validator. Fewer validators who see data means weaker checks. A Henge that wants both needs
  validators it trusts or a future proof of inference.
- **What the sequencer still sees.** In encrypted mode: who sent which tx, when, to which job,
  tx types, sizes before padding (after padding, the bucket), IP addresses unless a relay is used.
  In shielded mode: that a shielded op happened, its kind, public amounts at shield and unshield,
  timing, and the sender's IP unless relayed. It can still censor or delay txs. It can't read
  sealed payloads or link shielded transfers.
- **Bonding and slashing stay public.** Stake has to be visible to be slashable. Shielded value
  is not stake.
- **Legal and compliance.** Shielded pools and mixers face sanctions and money-transmission rules
  in several countries. Tornado Cash is the example everyone cites. A Henge turning on shielded
  mode in live mode needs counsel, may need view keys for audit, and may have to geofence. Test
  mode moves TEST tokens only. This HIP is not legal advice.
- **Moderation.** Encrypted content can't be scanned by the Henge. Conduct rules fall back to
  member reports with the reporter revealing the plaintext.
- **Mock prover.** Until a real circuit exists, shielded mode is only as honest as the prover key
  holder. Do not use it for anything of value.

## Visualizer

Shielded txs show as a lock with the kind and nothing else (HIP-0009). Encrypted jobs show as
"sealed payload". Aggregate metrics stay visible: shielded tx count, pool size, sealed bytes and
cover messages.

## Implementation status

- Sealed boxes, encryption at rest, per-member keys, padding, batching with cover traffic, relay
  hook: REAL, tested.
- Per-Henge level and per-agent override (`levelFor`): REAL in the library and tested. The Test
  Swarm and web view switch the Henge level only; per-agent overrides in the UI are NOT DONE.
- Encryption at rest is in the library; the Test Swarm keeps state in memory and doesn't use it.
- Note model, commitments, nullifiers, shielded pool on the local chain, replay: REAL, tested.
- ZK proofs: MOCK (`TrustedMockProver`, `mockVerifier`).
- Mixnet relay: NOT DONE. View keys: NOT DONE.

## Open questions

- Which proof system, and who runs the trusted setup if it needs one.
- View keys for audit: per note, per member or none?
- Should a Henge be able to force encrypted mode for all agents?

<!-- spec-overlay:end -->
## 27. Private mode

From [HIP-0010](hips/hip-0010-private-mode.md).

Off, encrypted or shielded, per Henge and per agent. Encrypted mode uses sealed boxes (x25519, HKDF, XChaCha20-Poly1305), padding, batching and cover traffic. Shielded mode keeps commitments, nullifiers and Merkle roots on chain. The prover is a trusted signer, not a zero-knowledge proof. When Private mode is on, asset chunks and git objects from the optional Glyphs can be encrypted at rest. A mixnet is not built.
<!-- /spec-overlay -->
