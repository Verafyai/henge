---
hip: 7
title: Bond, stake and validate panel
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [4, 6]
code: ["apps/web/app/(henge)/chain/console.tsx"]
---

# HIP-0007: Bond, stake and validate panel

## Summary

One panel shows a member where they stand: bond amount, status, committee seat, rewards, slashes,
reputation and the unbond cooldown. It reads the real local chain. In test mode it says TEST
everywhere.

## Motivation

People won't bond money they can't see. The panel is the trust surface for HIP-0004.

## Specification

The panel shows, for the selected member:

| Field | Source |
|---|---|
| Status | Not bonded, Bonded, Unbonding, Slashed, Left |
| Bonded | `member.bonded` |
| Unbonding | each entry with amount and unlock height |
| Balance and withdrawable | `member.balance`, `member.withdrawable` |
| Committee | in this epoch's committee, and the epoch number |
| Rewards | reporter rewards plus job fees earned |
| Slashed | total slashed |
| Reputation | 0..1000 |
| Ecash | wallet balance when ecash is on |

Actions: Bond, Unbond, Withdraw. Each one sends a signed tx. A banner says TEST and that tokens
are not real. In live mode the panel adds the Solana wallet, deposit and claim.

## Implementation status

- Web panel at `/chain` reading the real local chain in test mode: REAL, and only after the Swarm Chain Glyph is added. With the Glyph absent, `/chain` shows an install prompt and does not run a chain.
- Bond, Unbond and Withdraw buttons: REAL on the web chain view and the desktop chain view. Each
  sends a signed tx. Withdraw moves matured unbonding stake and the free TEST balance.
- Desktop chain view: REAL after the Glyph is added. It is not in the nav before that.
- Live mode wallet, deposit and claim: NOT DONE.

## Open questions

- Show other members' bonds publicly or only to the committee?

<!-- spec-overlay:end -->
## 24. Bond panel

From [HIP-0007](hips/hip-0007-bonding-ui.md).

The bond, stake and validate panel reads the real local chain, and only after Swarm Chain is added. Bond, Unbond and Withdraw are buttons on the web chain view and on the desktop chain view. Live-mode wallets are not built.
<!-- /spec-overlay -->
