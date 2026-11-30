---
hip: 13
title: Asset Stream, optional streaming asset storage
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [1]
code: [packages/schema/fixtures/glyphs/verafy/assets.glyph.yaml, packages/henge-chain/src/assets.ts, packages/henge-chain/src/assets.test.ts]
---

# HIP-0013: Asset Stream, optional streaming asset storage

## Summary

Asset Stream is an optional Glyph (`verafy/asset-stream`) for game assets and generative art.
It is not installed on the Henge Henge and it is not one of the six built-in Glyphs. This HIP
is the spec. The manifest can be added. The store is not built.

## Motivation

Mods are mostly art, and Git is a poor place for it. A Henge needs content-addressed blobs,
streaming reads, dedup, and a record of who made a generated image, without putting the bytes
on the local chain or inside git history.

## Specification

### 1. Install

The Glyph id is `verafy/asset-stream`, kind `custom` (it is not the Swarm Chain kind). Runtime
type is `typescript`, entry `packages/henge-chain/src/addons/asset-stream.ts`, which is a marked
MOCK stub. It is not wasm.

A Henge gets it only through Add a Glyph (consent, granted scopes, Runes) or a proposal when
`glyphs.add` needs a vote. Nobody preloads it.

### 2. What is stored

| Thing | Where |
|---|---|
| Chunk bytes | Member nodes that pin them. Not on the chain. NOT DONE. |
| Content hash of each blob and chunk | The asset manifest, and optionally a hash on the chain once Swarm Chain is installed. |
| Pack manifest (version, file list, hashes, license) | The asset manifest. |
| Generative provenance | Hashes of the prompt, the model and the seed. Never the raw prompt, the weights or the seed. |

Chunking splits a blob so a client can stream a range. Dedup stores one copy of a chunk hash.
Pinning asks bonded members to keep N copies (Rune `pin.copies`, example default 3). None of
that code exists.

### 3. Payments

Rune `payments.rail` is `off` or `ecash`. Ecash exists only if Swarm Chain is also installed
(HIP-0005). Paying for a pin is NOT DONE. Test mode never moves real funds.

### 4. Private mode

Rune `chunks.private` asks for encrypted chunks (HIP-0010). Ciphertext would use the same
sealed-box construction as the chain. That path is NOT DONE. A private chunk's key never goes
on chain.

### 5. Licenses and abuse

Rune `license` is the pack default (example: CC-BY-4.0). Rune `attribution.required` defaults
to true. Retention and takedown follow the Henge's conduct rules. A hash on chain can outlive
the bytes. Deleting bytes does not rewrite a chain hash. The abuse process is NOT DONE.

### 6. Roadmap

1. MOCK stub and manifest (this HIP).
2. Content-addressed put/get of one blob, with a hash check.
3. Chunking, range reads, dedup.
4. Pin sets across bonded members.
5. Provenance hashes on pack publish.
6. Optional ecash payment when Swarm Chain is installed.
7. Encrypted chunks.

## Rationale

Assets and the chain are different Glyphs so a Henge can store art without running a chain, and
can run a chain without a blob store. Large files stay out of git (HIP-0014).

## Security and privacy

- Hashes are public if the manifest is public. Bytes follow the private Rune.
- Provenance hashes do not reveal the prompt.
- The stub must not report a blob as stored.

## Implementation status

- Glyph manifest `verafy/assets`, scopes and Runes: REAL.
- Test-mode chunk store, signed manifests, range reads, locks, review, packs, takedown, pins, pointer files: REAL, tested.
- S3-compatible seed: REAL against a local SigV4 server in Node tests. No stored secrets. The
  in-browser and desktop previews still use in-memory bytes (`MockS3Seed` on the web preview).
- License-graph checks: REAL for derivation edges on a fixed SPDX table (CC0, CC-BY, CC-BY-SA,
  CC-BY-NC, MIT, Apache-2.0). Full SPDX expressions: NOT DONE.
- Ecash payment for a pin: REAL in test mode. The notes are redeemed and a second spend fails.
- libp2p transfer, C2PA: NOT DONE.
- Encrypted chunks when Private mode is on: REAL at rest, tested.

<!-- spec-overlay:replace:10 -->
## 10. Decentralized art asset management

From [HIP-0013](hips/hip-0013-asset-stream.md), which is the Assets Glyph named in section 5. It is optional and not installed until a Henge adds `verafy/assets`.

Content-defined chunks addressed by BLAKE3, signed asset manifests with license and provenance (human, generated or mixed, with model, seed and prompt hashes, never the raw secrets), locks for unmergeable files, review states, packs that builds consume, and a takedown path. Git holds small pointer files. Chunks can be pinned on a member. A local S3-compatible seed speaks SigV4 in Node tests. The browser preview keeps bytes in memory. Peer transfer in production (libp2p) is not built. C2PA is not built. A derivation license check covers a fixed SPDX table, not full SPDX expressions. A pin can be paid with test ecash. The test view is `/assets`, and the desktop Assets view stays closed until the Glyph is added.

Detail: [`docs/specs/DECENTRALIZED-ASSET-MANAGEMENT.md`](docs/specs/DECENTRALIZED-ASSET-MANAGEMENT.md).
<!-- /spec-overlay -->

## Open questions

- Who may forget a pin, and after how long?
- Should a public pack's hash list be on the chain even when payments are off?
