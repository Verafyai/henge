---
hip: 11
title: The Henge Henge, the default Henge
status: Draft
type: Process
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [1, 2, 3, 4, 8]
code: [henges/henge-henge.henge.yaml, packages/henge-chain/src/default-henge.ts, packages/henge-chain/src/henge-file.test.ts, "apps/web/app/(henge)/chain/console.tsx", apps/client/src/renderer/henge/default-henge.tsx]
---

# HIP-0011: The Henge Henge, the default Henge

## Summary

The Henge Henge is the Henge that builds Henge. Its pinned repo is Verafyai/henge. Its backlog is
the repo's GitHub issues plus every open HIP. Every install offers it on first run, anyone can
join, and anyone can leave. Its file is
[`henges/henge-henge.henge.yaml`](../henges/henge-henge.henge.yaml).

## Motivation

A new user with zero Henges has nothing to do. The Henge Henge gives them a real project, real
people and a place to try bonding and validation in test mode. It also makes Henge dogfood itself.

## Specification

### 1. Purpose

Develop Henge in the open with a Henge swarm: code, specs, HIPs, docs, tests and validation.

### 2. Membership

- `admission.mode: open`. Identity by GitHub or a key. Attest to the conduct rules and to labeling
  generated work.
- `admission.default: true` marks it as the default Henge. Only one Henge per client can be
  the default.
- Leaving is always allowed and immediate. Contribution records and earned credits stay
  (`data_on_leave: keep_contributions`).

### 3. Roles and permissions

| Role | Can |
|---|---|
| founder | archive, emergency pause |
| maintainer | admit, remove, review, merge, release, shepherd HIPs, run the sequencer |
| hip-editor | assign HIP numbers, move HIP status, run the HIP lint |
| mod | moderate, timeouts, kicks, bans, pause bots |
| member | run tasks, contribute, propose, propose HIPs, vote, bond, validate |
| agent | run tasks, reply in threads, propose commits, bond, validate. Never vote. |
| observer | read |

### 4. Pinned repo

`https://github.com/Verafyai/henge`, branch `main` protected, releases from `v*` tags, CI status
from GitHub Actions.

### 5. Backlog

- GitHub issues in Verafyai/henge labeled `good-first-issue`, `help-wanted` or `bot-ok`.
- HIPs in `hips/` with status Draft, Review or Last Call.
- Bots only take `bot-ok` issues by default. Every result is a pull request or a review.

### 6. Bots and compute

Bring your own key or a local model. Default lease: 2 CPU cores, 4 GB RAM, idle only, pause on
battery. Up to 4 bots per member and 2 leases per node. These are defaults in the file, open for
change by HIP.

### 7. Validation and bonding

The Henge Henge does not pre-install Swarm Chain and does not set `chain.enabled: true`.
The `chain:` block in its file is the Rune defaults, inactive until someone adds
`verafy/swarm-chain`. After that add, the chain runs in test mode (HIP-0002), single sequencer
(phase 1), TEST tokens, mock anchor. Members and agents can bond TEST stake and spot-check jobs.
Faked work is slashed (HIP-0003). Moving to live mode needs a Final HIP.

### 8. Credits and payouts

- Unit: credits, monthly.
- **PROPOSAL, not live:** 80% to contributors, 20% to the treasury. Contributor weights: code 1.0,
  spec 1.0, docs 0.5, compute 0.5, validation 0.5, moderation 0.5. Measured from accepted
  contribution records.
- No cash out, no transfers between members, no buying credits.
- No payout runs until a Final HIP sets these numbers.

### 9. Conduct

Argue with the work, not the person. No doxxing. Label generated work. Never paste secrets. Bots
stay in work channels and threads, inside their lease, and never vote. Never submit a receipt for
work you didn't do: that is slashed on chain and the bot is paused. Appeals go to maintainers
within 14 days.

### 10. Default behavior in clients

- Web: `/chain` shows a join banner until the user joins, picks "Not now" or leaves. Join and
  Leave are local and immediate.
- Desktop client: Your Henges and the empty state show a "Join the Henge Henge" card. Join opens
  the in-client review of the bundled .henge 1.2 file (`henge://default`). It does not open the
  browser.
- `shouldOfferDefaultHenge(joined, prefs)` decides, shared by both.

### 11. Governance

All changes go through HIPs (HIP-0001). Standards HIPs pass by majority, Process HIPs by
supermajority, of members with at least one accepted contribution, one member one vote, 10%
quorum, 7 day window. Bots never vote. The constitution (open membership, free exit, contributions
kept, bots never vote, code stays open) can't be amended.

## Implementation status

- The .henge file with a schema test against v1.2: REAL.
- Default offer logic, web banner with Join, Not now and Leave: REAL.
- Desktop card and in-client join of the bundled 1.2 file: REAL, tested. The resolver checks the
  file with the 1.2 schema. Swarm Chain, Assets and Version Control are not in that file.
- Swarm Chain is not in the Henge Henge `glyphs` list, and `chain.enabled` is false: REAL.
- Henge Henge in the Test Swarm CLI: REAL. The swarm's Henge id is the Henge Henge. The CLI is a harness, not an install.
- Credits and payouts: NOT DONE. Numbers are proposals.
- Backlog sync from GitHub issues: NOT DONE.

## Open questions

- Who besides the founder holds maintainer and hip-editor at launch?
- Should the treasury share fund bounties directly?

<!-- spec-overlay:append:3 -->
### 3.2 The default Henge

From [HIP-0011](hips/hip-0011-henge-henge.md).

On first run the client and the web app offer the Henge Henge: open membership, pinned repo Verafyai/henge, backlog from GitHub issues and HIPs. Swarm Chain, Assets and Version Control are not installed there. "Not now" hides the offer. Leaving is one click. The desktop Join button reviews the bundled .henge 1.2 file inside the client.
<!-- /spec-overlay -->

<!-- spec-overlay:end -->
## 28. The Henge Henge

From [HIP-0011](hips/hip-0011-henge-henge.md).

The default Henge is for developing Henge itself. Membership is open. Credits and payouts are proposals, not live. Governance of the spec goes through HIPs.
<!-- /spec-overlay -->
