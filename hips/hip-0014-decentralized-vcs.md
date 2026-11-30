---
hip: 14
title: Version Control, optional decentralized git
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [1]
code: [packages/schema/fixtures/glyphs/verafy/decentralized-vcs.glyph.yaml, packages/henge-chain/src/vcs.ts, packages/henge-chain/src/vcs.test.ts]
---

# HIP-0014: Version Control, optional decentralized git

## Summary

Version Control is an optional Glyph (`verafy/decentralized-vcs`) for a git-compatible object
store hosted by members. It is not installed on the Henge Henge and it is not one of the six
built-in Glyphs. This HIP is the spec. The manifest can be added. The store is not built.

## Motivation

A Henge's history should not depend on one forge. Git is still the interface people know.
GitHub can stay a remote. Members should also be able to replicate objects, sign commits, and
merge through the Henge's own proposals.

## Specification

### 1. Install

The Glyph id is `verafy/decentralized-vcs`. Display name: Version Control Glyph. Kind `custom`.
Runtime type `typescript`, entry `packages/henge-chain/src/addons/decentralized-vcs.ts`, a marked
MOCK stub. It is not wasm.

A Henge gets it only through Add a Glyph or a proposal. It is not preloaded.

### 2. Objects

Commits, trees and blobs are content-addressed, the same way git addresses them. A member-hosted
replica stores the objects it has accepted. GitHub, or any other forge, is an ordinary remote
(Rune `remote.github`, default true). Push and fetch to that remote use the member's own
credentials. The Glyph never sees those tokens.

### 3. Signed commits and review

Rune `commits.signed` defaults to true: a commit the Henge accepts carries a signature from the
author's Henge key. Rune `protected_branches` names branches that do not move except by a merge.
Rune `review.governance` defaults to true: a merge into a protected branch is a Governance Glyph
proposal. HIP changes to the .henge file stay on that path too.

### 4. How it sits next to the other Glyphs

- Swarm Chain (HIP-0002) is optional. If it is installed, a merge can record the commit hash on
  the chain. The chain is not required to replicate git objects.
- Asset Stream (HIP-0013) holds large binaries. Rune `large_files.pointer` defaults to true:
  a big file is a pointer (hash, size, pack id), not a git blob. The pointer format is NOT DONE.

### 5. Access

`vcs:read` sees objects the member is allowed to read. `vcs:write` adds objects to a replica the
member hosts. `vcs:propose` opens a merge proposal. It cannot force-push a protected branch.
That refusal is spec only until the store exists.

### 6. Roadmap

1. MOCK stub and manifest (this HIP).
2. Read a local git directory and verify commit signatures.
3. Replicate objects between members who opted in.
4. Protected-branch merge via a Governance proposal.
5. Large-file pointers to Asset Stream.
6. Optional chain anchor of the default-branch hash when Swarm Chain is installed.

## Rationale

Keeping git's object model means existing tools still work. The Henge adds signatures, review
and replication. It does not replace GitHub on day one, and it does not stuff textures into the
packfile.

## Security and privacy

- A signature binds an author to a commit. A replica can still withhold objects (censorship).
  More than one replica is the mitigation. NOT DONE.
- Forge tokens stay on the member's machine.
- History rewrites of protected branches need a passed proposal.

## Implementation status

- Glyph manifest `verafy/decentralized-vcs`, scopes and Runes: REAL.
- Test-mode git objects, signed commits, signed ref log, protected-branch refusal, peer copy that re-hashes: REAL, tested.
- Large-file pointers when Assets is installed: REAL, tested.
- Encryption at rest when Private mode is on: REAL, tested.
- CRDT notes: REAL. Two authors merge to the same text. It is not a full editor.
- Local forge push: REAL. Objects move to another member. Protected `main` still needs a passed
  Governance proposal. GitHub is not contacted.
- SSH signatures: REAL. `gpg.format ssh` armor (namespace `git`) verifies with ssh-keygen, and
  ssh-keygen signatures verify here.
- libp2p: NOT DONE. GitHub is a recorded remote and is not contacted.

<!-- spec-overlay:append:4 -->
When the Version Control Glyph is installed, the pinned repo also shows a History view of the signed ref log ([HIP-0014](hips/hip-0014-decentralized-vcs.md)). GitHub stays a conventional remote. The Glyph is not installed by default.
<!-- /spec-overlay -->

<!-- spec-overlay:replace:5 -->
## 5. Glyphs and Runes

From [HIP-0002](hips/hip-0002-local-chain-and-sequencer.md), [HIP-0013](hips/hip-0013-asset-stream.md) and [HIP-0014](hips/hip-0014-decentralized-vcs.md).

Glyphs are the plugins of Henge. Add one and your Henge gains a new power. Each Glyph is configured with Runes, small rules you can tune and vote on.

| | |
|---|---|
| ![Add a Glyph](docs/mockups/henge-v2/05-add-a-glyph.png) | ![Glyph Runes](docs/mockups/henge-v2/06-glyph-runes.png) |
| Add a Glyph, with permission consent | The Governance Glyph's Runes |

Built-in Glyphs ship as examples (publisher `verafy`). They are the ones a new Henge can start with:

| Glyph | Power | Example Runes |
|---|---|---|
| Governance | Proposals and votes | voting method, threshold, quorum, window |
| Moderation | Reports, timeouts, bans, audit log | auto-timeout on N reports, link filter |
| Treasury | Shared credit pool with spend rules | caps, who can propose spends |
| Benchmark | Frozen evals and leaderboards | runs per condition, metrics |
| Strategy | Prompts and procedures the swarm uses | promotion rules |
| Learnings | Append-only shared knowledge | promotion requires held-out gain |

Optional add-ons are not installed until someone adds the Glyph. The Henge Henge does not include them. Swarm Control is specified in section 8 and does not have a manifest in this repo yet.

| Glyph | Id | Power |
|---|---|---|
| Swarm Chain | `verafy/swarm-chain` | Local chain, TEST bonds, validation, Private mode |
| Assets | `verafy/assets` | Art review, locks, licenses, packs, content-defined chunks |
| Version Control | `verafy/decentralized-vcs` | Signed git objects and the signed ref log |

Glyph manifests are checked by `packages/schema/src/glyph-v1.schema.json`. A Glyph runs as declarative rules, wasm, a container, or a TypeScript module on the node. TypeScript is not wasm. A Glyph only gets the permission scopes the Henge granted it, and it never sees member API keys.
<!-- /spec-overlay -->

<!-- spec-overlay:replace:9 -->
## 9. Decentralized version control

From [HIP-0014](hips/hip-0014-decentralized-vcs.md). Optional Glyph `verafy/decentralized-vcs`. Not installed by default.

Git stays the interface. Commits and ref moves are signed with node keys. A signed, append-only ref log decides what `main` is, under the Henge's governance: a protected branch does not move without a passed Governance proposal. Peers replicate objects and check the hash. A local push to another member follows the same rule. Forges, including GitHub, stay conventional remotes and are not contacted. Large binaries are pointer files into the Assets Glyph when that Glyph is also installed. Notes can merge with a small CRDT. SSH signatures use the git namespace and check against ssh-keygen. libp2p is not built.

The history view sits with the pinned repo at `/repo` and stays closed until the Glyph is added.

Detail: [`docs/specs/DECENTRALIZED-VERSION-CONTROL.md`](docs/specs/DECENTRALIZED-VERSION-CONTROL.md).
<!-- /spec-overlay -->

## Open questions

- Which git signature format (SSH, the Henge ed25519 key, or both)?
- How a new member catches up when every replica is partial.
