# Decentralized art asset management for Henges

Status: draft spec, v0.1 (Nov 30, 2026). Nothing here is built yet.

## 1. Why

Mods, games and creative projects are mostly art: textures, meshes, rigs, audio, maps, concept art, video. Git handles code well and large binaries badly. Studios solve this with Perforce and an asset pipeline behind a firewall. A Henge has no firewall and no single owner, so it needs the same control without the central server.

What a Henge needs from asset management:
- Store and move large files cheaply between members.
- Know who made every asset, under which license, from which inputs, with which model if any.
- Lock files that cannot be merged, so two people do not repaint the same texture.
- Review and approve assets before they ship in a build.
- Keep generated and human-made work clearly labeled.
- Pull an asset out fast if it turns out to be stolen or unsafe.

## 2. Concepts

| Term | Meaning |
|---|---|
| Asset | One logical piece of art (for example `characters/raider/body`). Has many versions. |
| Asset version | Immutable, content-addressed bytes plus a signed manifest. |
| Chunk | A content-defined slice of a file (FastCDC, 64 KiB to 4 MiB target), addressed by BLAKE3 hash. Shared chunks deduplicate across versions. |
| Asset manifest | Signed record describing a version: chunks, format, license, provenance, review state. |
| Pack | A named, versioned set of asset versions that a build consumes (`packs/release-0.3.toml`). |
| Lock | A signed, time-limited claim on an asset path for exclusive edits. |

## 3. Architecture

```
 Git repo (code, specs, pack files, asset pointers)
        |
        |  pointer files: assets/<path>.asset.json  -> manifest hash
        v
 Asset layer on every node
   chunk store (BLAKE3, FastCDC)   manifest store (signed JSON)   lock table (CRDT)
        |                                  |
        +---------- peer transfer (libp2p bitswap-style, or HTTPS seeds) ----------+
                                           |
                     optional pinning: member seeds, S3-compatible bucket, IPFS, Filecoin, Arweave for releases
```

- Git holds only small pointer files. Assets never bloat the repo.
- Pointer format is Git LFS-compatible where possible, so existing tools can read it with a custom LFS transfer agent (`henge-lfs`).
- Chunks move peer to peer. Any S3-compatible bucket can be added as a pinning backend. Releases can be pinned to a permanent store if the Henge votes to pay for it.

## 4. Asset manifest

```json
{
  "schema": "henge-asset-v1",
  "asset": "characters/raider/body",
  "version": 7,
  "prev": "blake3-<hash of manifest v6>",
  "media_type": "model/gltf-binary",
  "size": 18234112,
  "chunks": ["blake3-...", "blake3-..."],
  "root": "blake3-<hash over ordered chunk list>",
  "preview": "blake3-<hash of 512px webp>",
  "license": { "spdx": "CC-BY-4.0", "attribution": "@handle" },
  "provenance": {
    "kind": "human | generated | mixed",
    "authors": [{ "handle": "@handle", "key": "<ed25519>" }],
    "inputs": ["blake3-<manifest of a source asset>"],
    "tools": [{ "name": "Blender", "version": "4.x" }],
    "model": { "id": "<model id or null>", "weights_hash": "<hash or null>", "prompt_ref": "blake3-<hash or null>" },
    "c2pa": "blake3-<C2PA manifest, if present>"
  },
  "review": { "state": "draft | in_review | approved | rejected | pulled", "by": [], "proposal": null },
  "created_at": "2026-11-30T16:00:00Z",
  "sig": "<ed25519 over canonical JSON>"
}
```

Rules:
- A manifest without a license is a draft and can never enter a pack.
- `provenance.kind` is required. `generated` and `mixed` need the `model` block. Members cannot hide that a model was used.
- If the file carries C2PA content credentials, the client keeps them and links them. If a member strips them, the review check flags it.
- Inputs form a graph. A derived asset inherits license constraints from its inputs; the client blocks a pack if licenses conflict (for example a `CC-BY-NC` input inside a pack marked for paid distribution).

## 5. Locks

- Binary formats that cannot merge (`.psd`, `.blend`, `.fbx`, `.uasset`, audio stems) require a lock to edit. The Asset Glyph's Runes list which extensions lock.
- A lock is a signed entry in a CRDT map keyed by asset path: `{holder, expires_at, reason}`. Default expiry 24 hours, renewable.
- Conflicting locks (two nodes claim while offline) resolve by earliest valid timestamp, then key order. The loser is told immediately on reconnect and keeps their work as a branch version.
- Mods can break a lock. Breaking writes to the audit log.

## 6. Review and packs

- The **Asset Glyph** adds an Assets tab to the client (the "Assets" item in the Factory nav) with a grid of previews, filters by state, license and provenance kind, and a diff view (side-by-side image, turntable for meshes, waveform for audio).
- Runes on the Asset Glyph: `review.required_approvals` (default 1), `review.roles` (default maintainer, art-lead), `generated.allowed` (true/false/per-path), `license.allowed` (SPDX list), `lock.extensions`, `pack.publish_requires_vote`.
- A pack file lists exact manifest hashes. Builds consume packs, never "latest". Shipping a pack moves it to Shipped in the Factory.

## 7. Takedown

- Any member can report an asset. Reports go to the Moderation Glyph queue.
- Mods can set `review.state = pulled`. Pulled assets are removed from all future packs, nodes stop serving their chunks by default, and the client shows a tombstone with the reason.
- Content already shipped in a past release stays in history for audit, but nodes stop redistributing it.
- Legal takedown requests to the publisher are handled the same way and logged.

## 8. Contribution and payout hooks

- Every approved asset version writes a contribution record (`kind: asset`, `ref: manifest hash`) in the ledger described in `docs/HENGE-COMMUNITIES-SPEC.md`.
- Payout rules in the `.henge` file can weight asset contributions (see `HENGE-FILE.md`, `payouts`). This spec does not set weights.

## 9. Data model

Client SQLite and Henge web Postgres share these shapes:

| Table | Columns |
|---|---|
| `assets` | `henge_id`, `path`, `latest_manifest`, `locked_by`, `lock_expires_at` |
| `asset_versions` | `manifest_hash`, `henge_id`, `path`, `version`, `media_type`, `size`, `license_spdx`, `provenance_kind`, `review_state`, `author_key`, `created_at` |
| `asset_inputs` | `manifest_hash`, `input_manifest_hash` |
| `asset_packs` | `henge_id`, `name`, `version`, `manifest_hashes[]`, `published_at`, `proposal_id` |
| `chunks` (client only) | `hash`, `size`, `refcount`, `pinned` |

## 10. Milestones

| Milestone | Scope |
|---|---|
| AM1 | Pointer files, chunk store, `henge-lfs` transfer agent, signed manifests with license and provenance. S3-compatible seed only. |
| AM2 | Assets tab, previews, review states, packs consumed by builds. |
| AM3 | Peer-to-peer chunk transfer, locks, takedown flow. |
| AM4 | License graph checks, C2PA ingestion, permanent pinning for releases. |

## 11. Open questions

1. Engine-specific formats (Unreal `.uasset`, Unity `.prefab`) need engine-aware previews. Which engines first?
2. Should generated assets be allowed in packs by default, or opt-in per Henge? Default proposed: allowed, always labeled.
3. Who pays for permanent pinning? Proposal: the Treasury, by vote.
4. How do we prove a member owns the rights to an uploaded human-made asset? Proposal: signed attestation plus a dispute path through the Judiciary.
