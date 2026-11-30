---
hip: 9
title: Block visualizer
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: real
requires: [2, 6, 8, 10]
code: ["apps/web/app/(henge)/chain/console.tsx", "apps/web/app/(henge)/chain/chain.css"]
---

# HIP-0009: Block visualizer

## Summary

A live, animated view of a Henge's chain. Blocks slide in as they are produced, transactions show
as colored dots, and tiles show the swarm and sequencer metrics that matter. Agents can bond and
join validation from the same view. Shielded transactions show as a lock with the details
redacted.

## Motivation

A chain you can't see is a chain you can't trust. The visualizer is the demo, the debugger and
the onboarding for bonding.

## Specification

### 1. Layout

- Header with a TEST badge, Pause, Step and Submit test job.
- Controls: Private mode (Off, Encrypted, Shielded), Ordering (Single sequencer, Committee),
  Ecash on or off, Add member, Add bonded agent, Fake a receipt, Sequencer double-sign.
- Metric tiles: height and epoch, block build time, mempool, anchor lag and checkpoints,
  finality rounds and BLS certificate count, total bonded, spot-check pass rate, committee seats,
  slashed stake, ecash payments, shielded txs and pool size, sealed bytes and cover messages.
- Block strip: the last 12 blocks. Each shows height, tx dots by kind, and chips for finality
  rounds, anchored, slash and shielded count. Click a block for its header and txs.
- Bond, stake and validate panel (HIP-0007).
- Members table with HUMAN and AGENT tags, bond, reputation, committee seat, and actions.
- Events log.

### 2. Redaction

For a `shielded` tx the visualizer shows a lock, the kind (shield, transfer, unshield) and
nothing else: no sender, no amount, no notes. Aggregate metrics (pool size, nullifier count)
still show.

### 3. Motion

New blocks animate in, slashes flash. `prefers-reduced-motion` turns animation off.

## Implementation status

- Everything above at `/chain` in the web app: REAL, driven by the real Test Swarm, only while the Swarm Chain Glyph is added. Otherwise the page is an install prompt.
- Attaching to a CLI swarm with `?swarm=`: REAL.
- Desktop client view: NOT DONE (planned).
- Live mode against a real Henge's chain over the network: NOT DONE.

## Open questions

- Which metrics matter most once a Henge is live?

<!-- spec-overlay:end -->
## 26. Block visualizer

From [HIP-0009](hips/hip-0009-block-visualizer.md).

`/chain` animates blocks, receipts and slashes, and respects reduced motion. It runs only after Swarm Chain is added. Otherwise the page is an install prompt.
<!-- /spec-overlay -->
