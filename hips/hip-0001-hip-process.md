---
hip: 1
title: HIP purpose and process
status: Review
type: Process
created: 2026-11-30
authors: [Rex St John]
implementation: real
requires: []
code: [scripts/hips-lint.mjs, hips/hip-template.md, .github/workflows/ci.yml]
---

# HIP-0001: HIP purpose and process

## Summary

A Henge Improvement Proposal (HIP) is how Henge changes. Every change to the spec, the .henge
format, the local chain, governance or the default setup starts as a HIP in `hips/`. HIPs are
also how each Henge governs itself: a Henge can keep its own `hips/` folder and point to it from
its .henge file.

## Motivation

Henge is a spec anyone can fork. Forks need a shared, readable record of what changed, why, and
who agreed. Chat threads and pull request comments get lost. A numbered file in the repo does not.

## Specification

### 1. What needs a HIP

- New or changed fields in the .henge file or its schema.
- Anything on the local chain: transaction types, state, slashing, bonding, committee rules.
- Governance, payouts, conduct and the default Henge.
- New subsystems (Private mode, Test Swarm, Henge Box).

Bug fixes, copy edits and refactors that change no behavior do not need a HIP.

### 2. Types

- **Standards**: changes behavior or formats. Needs a reference implementation before Final.
- **Process**: changes how Henge decides things, including this HIP.
- **Informational**: guidance with no binding effect.

### 3. Lifecycle

```
Draft -> Review -> Last Call -> Final
   \         \          \
    +---------+----------+--> Withdrawn
```

| Status | Meaning | Who moves it |
|---|---|---|
| Draft | Open for edits. Anyone can propose. | Author |
| Review | Author asks for review. A maintainer shepherds it. | Author, with a maintainer |
| Last Call | Final changes only. The vote opens for the window in `decisions.voting.window_hours`. | A HIP editor |
| Final | Accepted. Binding for every Henge that follows upstream HIPs. | A HIP editor, after the vote passes |
| Withdrawn | Dropped by the author or rejected by vote. Kept for the record. | Author or HIP editor |

A Standards HIP can't go Final with `implementation` other than `real`. The lint enforces this.

### 4. Numbering and files

- HIP-00 (`hips/hip-0000-henge-master-spec.md`) is the original master spec. Its status is Living:
  accepted as the baseline, and still the text later HIPs overlay. It is not renumbered. New HIPs
  start at 0001 and go up. `pnpm spec:build` assembles the root `SPEC.md` from HIP-00 plus every
  later HIP that is not Withdrawn.
- File name: `hips/hip-NNNN-short-slug.md`. The number is four digits, assigned by a HIP editor
  when the Draft is merged. Numbers are never reused.
- Front matter fields: `hip`, `title`, `status`, `type`, `created` (YYYY-MM-DD), `authors`,
  `implementation` (`real`, `partial`, `mock`, `spec-only`, `none`, `n/a`), optional `requires`
  (HIP numbers) and `code` (paths that must exist).
- Required sections: Summary, Motivation, Specification, Implementation status, Open questions.
  Start from [`hip-template.md`](hip-template.md).
- Every HIP has a row in [`README.md`](README.md) with the same status.

### 5. Ties to Henge governance and the .henge file

- The .henge file's `decisions.proposal_types` can name `hip_standards` and `hip_process`. Their
  `vote` fields set the threshold. Last Call opens the vote. `agents_vote` stays false: bots never
  vote, and the local chain refuses a `hip_vote` tx from an agent key.
- The .henge 1.2 `hips` section says where a Henge keeps its HIPs and when they bind:

```yaml
hips:
  path: hips/
  index: hips/README.md
  binding_from: Final          # or "Last Call"
  upstream: https://github.com/Verafyai/henge/tree/main/hips
```

- A Henge that sets `upstream` follows core HIPs from that repo. Its own HIPs can add rules for
  itself but can't weaken an upstream Final HIP without forking.
- HIP votes can be recorded on the Henge's local chain (`hip_vote`, HIP-0002), so the tally is
  signed and replayable.

### 6. Tooling

- `pnpm hips:lint` ([`scripts/hips-lint.mjs`](../scripts/hips-lint.mjs)) checks front matter,
  status, type, implementation, required sections, `code` paths, `requires`, the index row, and
  that no HIP contains an em dash. CI runs it on every push.

## Implementation status

- Process, template, index: REAL.
- Lint in CI: REAL (`scripts/hips-lint.mjs`, `.github/workflows/ci.yml`).
- On-chain HIP votes: REAL in the local chain (`hip_vote`), test mode only.
- Automatic Last Call windows and tallies in the client: NOT DONE (planned).

## Open questions

- Should Last Call windows be a fixed length across all Henges or per-Henge?
- Who are the first HIP editors besides the founder?
