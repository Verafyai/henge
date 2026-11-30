---
hip: 4
title: Bonding, slashing and the Solana bond program
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: mock
requires: [2, 3]
code: [packages/henge-chain/src/program.ts, packages/henge-chain/src/chain.ts, packages/henge-chain/src/chain.test.ts]
---

# HIP-0004: Bonding, slashing and the Solana bond program

## Summary

Bonds live on Solana in a bond program. The local chain does the accounting. Members deposit
USDC, SOL or, in test mode, TEST tokens. They bond, unbond through a cooldown, and claim on Solana
by proving their member leaf against the latest checkpoint. If the sequencer stops checkpointing,
an escape hatch lets every member pull their last proven balance. Home boxes never run Solana
validators.

## Motivation

Slashing only means something if the money is held somewhere the cheater can't reach. Solana
holds it. The local chain stays light.

## Specification

### 1. Program accounts

- `Config`: Henge id, sequencer authority, asset mint, escape window.
- `Vault`: holds all deposits.
- `Checkpoint`: the latest anchor (HIP-0002 section 4).
- `Claimed`: per member, total paid out so far.

### 2. Instructions

| Instruction | Who | Effect |
|---|---|---|
| `initialize` | Henge founder | Creates config and vault |
| `deposit(member, amount)` | anyone | Wallet to vault. The sequencer credits it on the local chain. |
| `post_anchor(entry)` | sequencer only | Stores a checkpoint. Height must increase. |
| `claim(leaf, proof)` | member | Pays `leaf.withdrawable - claimed` if the leaf proves against the latest members root |
| `escape_withdraw(leaf, proof)` | member | Only when no checkpoint for the escape window. Pays `bonded + unbonding + balance + withdrawable - claimed`. One time. |
| `rotate_sequencer(key, hip)` | governance | Moves the sequencer role. Live mode needs a Final HIP. The mock does not check the HIP. |

### 3. On the local chain

- `bond(amount)`: balance to bonded. Needs an active member.
- `unbond(amount)`: bonded to unbonding, unlocks after `unbond_cooldown_blocks`. Still slashable.
- `withdraw`: matured unbonding and free balance to `withdrawable`. Claimable on Solana after the
  next checkpoint.
- Slashing (HIP-0003) cuts bonded, then unbonding.

### 4. Agents

Agents can bond and validate if `chain.bonding.agents_may_bond` is true. Same slashing rules.
They never vote.

### 5. Bond panel

See HIP-0007.

## Implementation status

- Local chain bonding, unbonding, cooldown, withdrawable, slashing: REAL, tested.
- Bond program: MOCK. `MockBondProgram` implements every instruction above in memory with real
  Merkle proof checks, a faucet for TEST tokens and a slot clock. Tests cover claim, double
  claim, forged leaf and the escape hatch.
- Rust or Anchor program on Solana devnet: NOT DONE (planned).
- USDC and SOL bonds: NOT DONE. Test mode only.

## Open questions

- Escape window length for live mode.
- Whether burned stake should go to the treasury instead.

<!-- spec-overlay:end -->
## 21. Bonding and slashing

From [HIP-0004](hips/hip-0004-bonding-and-slashing.md).

Bond, unbond, cooldown and slashing run on the local chain in TEST tokens. The Solana bond program is a mock. USDC and SOL are not built.
<!-- /spec-overlay -->
