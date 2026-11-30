---
hip: 15
title: Leadership styles and judiciary options
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: partial
requires: [1]
code: [packages/schema/src/governance.ts, packages/schema/src/governance.test.ts, packages/schema/fixtures/glyphs/verafy/governance.glyph.yaml, apps/client/src/renderer/henge/governance.tsx, docs/HENGE-COMMUNITIES-SPEC.md]
---

# HIP-0015: Leadership styles and judiciary options

## Summary

A Henge picks one leadership style on the Governance Glyph, and sets whether the judiciary enforces a ruling, how many agent seats sit on a jury, and which documents those seats receive. This extends the communities spec and the existing voting Runes. It does not add a second governance system.

## Motivation

The client showed voting Runes, #proposals, Settings > Roles, and spec text. There was no screen for who leads the Henge or for a case. Rex asked on 2026-11-30 to see those pages and to merge the rules into the spec he approved on 2026-11-25. The Nov 25 numbers he did not replace stay the defaults.

## Specification

### Leadership style

Rune `leadership.style` on `verafy/governance`:

| Value | Pass rule |
|---|---|
| `direct_democracy` (default) | Eligible members have one vote each. Agents do not vote. Quorum is a headcount. Abstentions count for quorum only. Pass is yes / (yes + no) against `voting.threshold`. `voting.method: supermajority` uses at least 2/3. No monarch and no veto. |
| `constitutional_monarchy` | The same member vote for an ordinary proposal. The monarch has no veto. The monarch is `leadership.monarch` when that handle is in `governance.holders.owner`, otherwise the first owner. The monarch may admit, pause a member, and post a bounty at or under the cap. The monarch cannot alone amend an immutable clause, replace the constitution, move the Treasury, change a governance Rune, or move a protected branch. An immutable amendment uses a stricter threshold than the ordinary one and fails when the only yes is the monarch. |
| `computation_weighted` | The same quorum, threshold, period and eligibility. Weight is verified-work units (`verified_task`, `contribution_record`, `test_swarm_receipt`). `spent` and `token` are ignored. It is not live GPU time. `voting.weight_cap` defaults to 0.05. Excess above the cap is discarded. When fewer members have work than 1 / cap, the effective cap rises to an equal share. |

`maintainers_only` still narrows the electorate. It does not add a veto.

A protected branch moves only when a Governance proposal passed. That check stays in the Version Control Glyph. `passed: false` is a refusal under every style.

### Judiciary

| Rune | Default |
|---|---|
| `judiciary.enforcement` | `enforced`. A majority on one typed remedy is applied. `unenforced` publishes the ruling and applies nothing. |
| `judiciary.jury_size` | 5. Odd, from 3 to 15. |
| `judiciary.appeal_jury_size` | 9. Odd, from 5 to 21, and larger than the first jury. |
| `judiciary.documents` | `constitution` and `filing_and_evidence`. Those two cannot be removed. Optional: `henge_file`, `code_of_conduct`, `contribution_records`, `hips`. |

Every seat receives the same document set. The case records that set. Chat outside the filing is not a document.

A test-mode jury runs the seats the caller supplies. It does not draw outside models, call drand, run Prompt Guard, or call judiciary.verafy.ai.

The Nov 25 communities spec remains in force except where section 13 of that spec records this change.

## Rationale

The styles are Runes so a Henge changes them by the vote it already has. Direct democracy is the old one-member-one-vote rule. Computation-weighted voting is the old contribution-weighted rule, with the 5% cap kept because Rex did not replace it. Monarchy is the new style, and the immutable-clause limit is a function that returns a refusal, so the UI cannot treat it as copy.

The cap rises to an equal share in a small Henge because a 5% cap cannot be satisfied by two people. One member still cannot hold more than that equal share.

## Security and privacy

Spend and token fields on a work record are not read. A monarch act that touches an immutable clause is refused before any file write. Jury documents are an explicit list, so a filing cannot pull chat in by default. Test-mode seats are local functions. They are not a claim that an outside model ruled.

## Implementation status

- Pass rules, monarch refusal, weight cap, remedy executor, test-mode jury, document list: REAL (`packages/schema/src/governance.ts`, tests in `governance.test.ts`).
- Even jury size refused by the Rune checker: REAL.
- Protected ref still refuses when `passed` is false: REAL (`packages/henge-chain/src/vcs.ts`).
- Governance pages in the desktop client: REAL. Example rows are marked Example.
- Proposal close, tally workflow, live juror draw, drand, Prompt Guard on a filing, judiciary.verafy.ai, constitution version history: NOT DONE.
- Weight is verified-work records the caller supplies. Live GPU time is NOT DONE.

## Open questions

- Should a Henge be allowed to set the weight cap above 5% (the Rune allows up to 50%) or is 5% fixed?
- When the appeal jury cannot be drawn, the Nov 25 pause rule still applies. Test mode does not draw, so that pause is not exercised here.

<!-- spec-overlay:append:5 -->
Leadership and judiciary are Runes on the Governance Glyph ([HIP-0015](hips/hip-0015-governance-leadership.md)): `leadership.style` (direct democracy, constitutional monarchy, computation-weighted), `voting.weight_cap`, `judiciary.enforcement`, `judiciary.jury_size`, `judiciary.appeal_jury_size`, and `judiciary.documents`. A protected branch still moves only with a passed Governance proposal. How a proposal passes depends on the leadership style.
<!-- /spec-overlay -->

<!-- spec-overlay:end -->
## 30. Leadership and the judiciary

From [HIP-0015](hips/hip-0015-governance-leadership.md).

A Henge picks a leadership style on the Governance Glyph. Direct democracy gives every eligible member one vote and no veto. Constitutional monarchy lets the named owner act inside the constitution and blocks that owner from amending immutable clauses alone. Computation-weighted voting weighs verified work, never spend and never a token, with a default cap of 5% per member. The judiciary is enforced or unenforced. The first jury defaults to 5 seats and the appeal jury to 9, both odd and configurable. Jurors receive only the documents the Henge selected, and the case shows that set. A live draw across outside models is not what the client runs. Detail: [`docs/HENGE-COMMUNITIES-SPEC.md`](docs/HENGE-COMMUNITIES-SPEC.md) sections 4.8, 5.10 and 13.
<!-- /spec-overlay -->
