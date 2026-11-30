---
hip: 2
title: Per-Henge local chain and single sequencer
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [1]
code: [packages/henge-chain/src/chain.ts, packages/henge-chain/src/sequencer.ts, packages/henge-chain/src/types.ts, packages/henge-chain/src/chain.test.ts, packages/schema/fixtures/glyphs/verafy/swarm-chain.glyph.yaml, packages/henge-chain/src/swarm-chain-glyph.ts]
---

# HIP-0002: Per-Henge local chain and single sequencer

## Summary

A Henge can run its own small chain, but only after someone adds the Swarm Chain Glyph
(`verafy/swarm-chain`). The chain is not on by default and it is not in the site nav. The
Henge Henge does not pre-install it and does not set `chain.enabled: true`.

Once added, the chain records jobs, inference receipts (hashes only), stake, attestations,
reputation and HIP votes. Phase 1 is one sequencer, the Henge host, that orders transactions,
signs blocks and posts checkpoints to Solana. Anyone can replay the chain, post a fraud proof,
or leave through an escape hatch on Solana. This is the L2 model. The code is the TypeScript
module `packages/henge-chain` (runtime type `typescript`, not wasm). Chain settings that used
to live only in the `.henge` `chain:` block are Runes on the Glyph.

## Motivation

A Henge pools compute from home boxes. Members need a shared, tamper-evident record of who did
what work, who is bonded, who cheated and how votes went. A global chain is too heavy for a home
box and puts every Henge's business in one place. A per-Henge chain keeps state tiny and local.

## Specification

### 1. What goes on chain

| Tx | Signed by | Effect |
|---|---|---|
| `join` | new member | Registers ed25519 key, BLS key with proof of possession, operator, agent flag |
| `leave` | member | Deactivates; all bonded stake starts unbonding |
| `bond`, `unbond`, `withdraw` | member | HIP-0004 |
| `heartbeat` | member | Liveness for reputation (HIP-0003) |
| `vrf` | member | Committee draw input for the next epoch (HIP-0006) |
| `job` | requester | Model digest, prompt hash, seed, max tokens. Fee escrowed. Worker assigned by the chain. |
| `receipt` | assigned worker | Output hash and token count |
| `attest` | bonded validator | Spot-check result (HIP-0003) |
| `fraud_proof` | anyone bonded | Faked receipt or double-sign (HIP-0003) |
| `hip_vote` | human member | Yes, no or abstain on a HIP. Agents are refused. |
| `shielded` | member or relayer | Shielded pool op (HIP-0010) |

Never on chain: prompts, outputs, model weights, keys. Only their hashes.

Every tx carries `from`, `nonce` (per sender, starts at 0) and an ed25519 `sig` over the canonical
JSON of the tx without `sig`. Canonical JSON: sorted keys, no whitespace, safe integers only.
Amounts are integers in base units of the bond asset.

### 2. Blocks

A header holds `hengeId`, `height`, `epoch`, `prevHash`, `txRoot` (Merkle root of tx digests),
`depositRoot` (Solana deposits credited), `stateRoot`, `time` (logical, the height in test mode),
`proposer` and the proposer's signature. The block hash is the digest of the signed header.

Order inside a block: txs in mempool order, then Solana deposits, then the epoch edge if
`height % epoch_blocks == 0` (downtime reputation, committee rotation, new epoch seed).

A failed tx is kept in the block with its error and changes nothing, so the sequencer can't
quietly drop it after the fact.

### 3. State root

`stateRoot` is the digest of: Henge id, height, epoch, the members Merkle root, the jobs Merkle
root, the committee, HIP votes, burned stake, the shielded pool root and nullifiers, and every
member's reputation. The members root is over leaves
`{id, pubkey, bonded, unbonding, balance, withdrawable}`. The bond program checks withdrawals
against it (HIP-0004).

### 4. Checkpoints

At every epoch edge the sequencer posts to Solana: Henge id, epoch, height, block hash, state
root, members root, batch digest (digest of every block hash since the last checkpoint) and block
count. The program refuses a checkpoint from anyone but the sequencer key and refuses a height
that doesn't increase.

### 5. Watching the sequencer

`replay(params, blocks, sequencerPubkey)` rebuilds state from genesis and checks every header
signature, parent link, tx root, deposit root and state root. Any member can run it. A mismatch is
evidence. A sequencer that signs two headers at one height is slashed by a double-sign proof.

The sequencer can censor or stall. It can't steal: if it stops posting checkpoints for
`escape_after_epochs`, the escape hatch opens on Solana (HIP-0004).

### 6. Anchor adapters

`Anchor` is the interface. `MockBondProgram` implements it in memory for test mode. A Solana
devnet adapter (a memo or program instruction per checkpoint) is planned.

## Rationale

One sequencer is how most rollups start. It is fast and simple, and Solana provides the
accountability. Phase 2 (HIP-0006) adds a committee once a Henge has value worth protecting.

## Security and privacy

- Replay and state roots make tampering visible. Fraud proofs make it costly.
- The sequencer sees tx metadata. Private mode (HIP-0010) narrows what it sees.
- Logical time means no wall-clock trust in test mode. Live mode needs a time rule (open question).

## Implementation status

- Optional Glyph install (`verafy/swarm-chain`), off until added: REAL. `chain.enabled: true` in a file does not install it.
- Tx and block types, canonical hashing, ed25519 signing: REAL.
- State machine, state roots, single sequencer, replay with tamper detection: REAL, tested.
- Checkpoints every epoch to the anchor interface: REAL against `MockBondProgram` (MOCK Solana).
- Solana devnet anchor adapter: NOT DONE (planned).
- Networking between members (gossip, sync): NOT DONE. The Test Swarm runs every member in one
  process.

## Open questions

- Wall-clock time rule for live mode.
- Forced inclusion: should members be able to push a tx through Solana if the sequencer censors it?

<!-- spec-overlay:end -->
## 19. Local chain

From [HIP-0002](hips/hip-0002-local-chain-and-sequencer.md). Optional Swarm Chain Glyph `verafy/swarm-chain`. Not in the nav. Not installed on the Henge Henge.

A Henge that adds the Glyph runs a small chain: signed blocks, state roots, one sequencer in phase 1, replay that detects tampering. Checkpoints go to a mock Solana program in test mode. A devnet adapter is not built. The code is TypeScript in `packages/henge-chain`, not wasm.
<!-- /spec-overlay -->
