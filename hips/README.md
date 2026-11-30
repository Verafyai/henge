# Henge Improvement Proposals (HIPs)

A HIP is how Henge changes. The process is [HIP-0001](hip-0001-hip-process.md). Start from
[`hip-template.md`](hip-template.md). Run `pnpm hips:lint` before you open a pull request.

`Implementation` says what exists today: **real** (working code and tests), **partial** (some
parts real, some mock or not done), **mock** (a marked stub behind the real interface),
**spec-only** (nothing built, on purpose).

| HIP | Title | Type | Status | Implementation |
|---|---|---|---|---|
| [00](hip-0000-henge-master-spec.md) | Henge master spec | Standards | Living | partial |
| [0001](hip-0001-hip-process.md) | HIP purpose and process | Process | Review | real |
| [0002](hip-0002-local-chain-and-sequencer.md) | Per-Henge local chain and single sequencer | Standards | Draft | partial |
| [0003](hip-0003-swarm-validation.md) | Swarm validation and proof of useful inference | Standards | Draft | real |
| [0004](hip-0004-bonding-and-slashing.md) | Bonding, slashing and the Solana bond program | Standards | Draft | mock |
| [0005](hip-0005-ecash.md) | Optional Fedimint-style ecash for job payments | Standards | Draft | partial |
| [0006](hip-0006-committee-rotation.md) | Phase 2 committee rotation and BLS finality | Standards | Draft | partial |
| [0007](hip-0007-bonding-ui.md) | Bond, stake and validate panel | Standards | Draft | partial |
| [0008](hip-0008-test-swarm.md) | Test Swarm | Standards | Draft | real |
| [0009](hip-0009-block-visualizer.md) | Block visualizer | Standards | Draft | real |
| [0010](hip-0010-private-mode.md) | Private mode | Standards | Draft | partial |
| [0011](hip-0011-henge-henge.md) | The Henge Henge, the default Henge | Process | Draft | partial |
| [0012](hip-0012-henge-box.md) | Henge Box, an optional Omarchy appliance | Informational | Draft | spec-only |
| [0013](hip-0013-asset-stream.md) | Asset Stream, optional streaming asset storage | Standards | Draft | partial |
| [0014](hip-0014-decentralized-vcs.md) | Version Control, optional decentralized git | Standards | Draft | partial |
| [0015](hip-0015-governance-leadership.md) | Leadership styles and judiciary options | Standards | Draft | partial |
