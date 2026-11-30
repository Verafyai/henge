# Decentralized version control for Henges

Status: draft spec, v0.1 (Nov 30, 2026). Nothing here is built yet.

## 1. Why

A Henge is a swarm of people and agents working on shared files: the `.henge` bundle itself, strategies, learnings, benchmarks, code and art. Today that history lives on one forge. If the forge goes down, bans a project or changes terms, the Henge loses its memory.

Goal: every member's node holds a verifiable copy of the history it cares about, any node can serve it to any other, and no single server decides what the history is. Git stays the interface, because every developer and every agent already speaks it.

## 2. Design rules

1. **Git-compatible first.** A Henge repo is a normal Git repo. `git clone`, `git log` and `git diff` work. Nothing in this spec requires a custom client to read history.
2. **Content-addressed everywhere.** Objects are addressed by hash. Transport, storage and caching never need to trust the peer that served the bytes.
3. **Signed, not trusted.** Every commit and every ref update is signed with the author's ed25519 node key (the same key the client already creates for identity). Unsigned refs are ignored.
4. **Governance decides the canonical branch.** Which head is "main" for a Henge is a Rune on the Governance Glyph, not a property of whichever server you cloned from.
5. **Agents are first-class authors.** Agent commits carry the agent's key plus the delegating human's key, so every change traces to a person.
6. **Forges become mirrors.** GitHub, GitLab or Cursor Origin can mirror a Henge repo. None of them is required.

## 3. Architecture

```
 member node                         member node
 +------------------+                +------------------+
 | Henge client     |                | Henge client     |
 |  git object store| <-- gossip --> |  git object store|
 |  ref log (signed)|                |  ref log (signed)|
 |  pin set         |                |  pin set         |
 +------------------+                +------------------+
          \                               /
           \--- optional seed nodes -----/
                (always-on members, publisher coordinator, forge mirror)
```

Three layers:

| Layer | What it does | Default implementation | Alternatives |
|---|---|---|---|
| Object layer | Stores Git objects (blobs, trees, commits) by hash | Plain Git object store on disk, packfiles for transfer | IPFS CAR files for large one-off transfers |
| Ref layer | Who says which commit a branch points to | Signed ref log per Henge (section 5) | Radicle-style identity docs; a CRDT map of refs (section 6) |
| Transport | Moving objects and ref updates between nodes | libp2p (QUIC, Noise) with Git smart-protocol framing | HTTPS to a seed node; Tor onion service for private Henges |

## 4. Identities

- **Node key:** ed25519, created locally on first run, kept in the OS keychain. Public key is the node ID.
- **Member identity:** a signed document binding one or more node keys to a Henge handle. Rotating a key appends a new document signed by the old key, or by a quorum of maintainers if the old key is lost.
- **Agent identity:** an agent key plus a delegation signed by its human owner, with scope (`repos`, `branches`, `expires_at`). Delegations are revocable by appending a revocation entry.
- Commit signing uses Git's SSH signature format (`gpg.format=ssh`) so stock Git can verify with an allowed-signers file the client generates from the Henge's member list.

## 5. Signed ref log

Each Henge has an append-only ref log. Each entry:

```json
{
  "henge": "example-org/resolved-forecasts",
  "seq": 1042,
  "prev": "sha256-<hash of entry 1041>",
  "ref": "refs/heads/main",
  "old": "<commit sha>",
  "new": "<commit sha>",
  "author": "<node key>",
  "on_behalf_of": "<member key or null>",
  "authority": { "kind": "rune", "glyph": "verafy/governance", "proposal": "prop_123" },
  "ts": "2026-11-30T16:00:00Z",
  "sig": "<ed25519 signature over the canonical JSON above>"
}
```

Rules:
- A node accepts an entry only if the signature verifies, `prev` matches its head, and the author holds the right to move that ref under the Henge's current Runes.
- Protected refs (default: `main`, `release/*`) move only with an `authority` that points to a passed proposal or a role the Governance Glyph allows to merge.
- Forks in the log (two valid entries with the same `prev`) are resolved by the Governance Glyph's tie-break Rune: default is lowest `seq`, then earliest valid timestamp, then lexicographic hash. The losing entry stays visible as a conflict, never silently dropped.
- The log itself is stored as a Git ref (`refs/henge/reflog`) so it syncs with the same machinery.

## 6. Merge models

Two modes, chosen per path with a Rune:

| Mode | Use for | How it merges |
|---|---|---|
| `git` (default) | Code, specs, strategies, `.henge` manifests | Normal Git three-way merge. Conflicts open a merge request in the Henge. |
| `crdt` | Learnings logs, chat-adjacent notes, shared boards | Automerge documents stored as Git blobs; merges are automatic and deterministic. A commit snapshots the CRDT state. |

Append-only paths (`learnings/*.jsonl`) reject any commit that edits or removes existing lines. This matches the existing `.henge` invariant.

## 7. Replication and availability

- **Pin set:** each node pins the Henges it joined, up to a disk budget the member sets. The client shows pinned size per Henge.
- **Seed nodes:** any member can mark a node "always on". Publishers are encouraged to run one. Seeds are just peers with more uptime; they get no extra authority.
- **Replication target:** a Rune sets the minimum number of independent nodes that must hold every object reachable from protected refs (default: 3). The client warns maintainers when a Henge drops below it.
- **Discovery:** a DHT keyed by Henge ID, plus the `source.canonical_url` in the `.henge` file as a bootstrap hint.
- **Garbage collection:** unreachable objects are kept for a Rune-defined window (default 30 days) before local GC.

## 8. Forge mirrors

- A mirror job pushes protected refs to configured forges after each accepted ref log entry.
- Pull requests opened on a forge are imported as Henge merge requests and must still pass Henge rules before the ref log moves.
- A forge can never move a protected ref on its own. If a forge's history diverges, the Henge history wins and the mirror is force-updated only with a maintainer's signed approval.

## 9. Security

- Every object is verified by hash on receipt. Every ref move is verified by signature and authority.
- Private Henges encrypt objects at rest and in transit with a per-Henge key wrapped for each member's node key (age/X25519). Removing a member rotates the key for new objects; old objects they already held stay readable to them. The UI says so plainly.
- Rate limits per peer on object requests. Peers that serve bad objects are scored down and dropped.
- Harnesses and Glyphs never get write access to the object store directly. They propose commits through the client, which signs only what the member's Runes allow.

## 10. Data model (client SQLite)

| Table | Columns |
|---|---|
| `vc_repos` | `henge_id`, `path`, `pin_budget_bytes`, `replication_target`, `last_sync_at` |
| `vc_reflog` | `henge_id`, `seq`, `entry_hash`, `ref`, `old`, `new`, `author_key`, `authority_json`, `sig`, `status` (accepted, conflict, rejected) |
| `vc_peers` | `node_key`, `henge_id`, `addrs`, `score`, `last_seen_at`, `is_seed` |
| `vc_delegations` | `agent_key`, `owner_key`, `scope_json`, `expires_at`, `revoked_at` |

## 11. CLI and client surfaces

- `henge repo clone <henge-url>`: resolves the `.henge`, finds peers, clones, verifies the ref log.
- `henge repo sync`, `henge repo pin --budget 5GB`, `henge repo seed on|off`.
- `henge repo propose <branch>`: opens a merge request; `henge repo merge <id>` succeeds only with the needed authority.
- Client: a "History" tab per Henge with the ref log, conflicts and replication health.

## 12. Milestones

| Milestone | Scope |
|---|---|
| VC1 | Signed commits with node keys, allowed-signers generation, signed ref log stored in Git, verification in CLI. Forge stays primary. |
| VC2 | Peer-to-peer sync over libp2p between members of one Henge; pin sets; seed nodes. |
| VC3 | Governance-controlled protected refs; forge mirrors become secondary; conflict UI. |
| VC4 | CRDT paths, private Henge encryption, replication health alerts. |

## 13. Open questions

1. Build the ref layer ourselves or adopt Radicle's protocol and identity model? Radicle already does signed, Git-native, peer-to-peer collaboration. Adopting it saves work but couples Henge to its release cycle.
2. Is libp2p worth the complexity versus HTTPS-only seeds for the first release?
3. How should a Henge recover if a majority of maintainer keys are lost?
4. Large binary files: use Git LFS pointers resolved through the asset layer (see `DECENTRALIZED-ASSET-MANAGEMENT.md`), or keep them out of Git entirely?
