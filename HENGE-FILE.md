# The .henge file

A `.henge` file is everything you need to launch a self-sovereign, governed swarm. Rules, guidelines, specs, getting started, configuration, an enforceable code of conduct, the pinned repo, version history, contribution guidelines, who gets paid and how, and how decisions get made. One file, or one folder.

It is a collective document. The Henge's own governance amends it. Every member can read every line, every change is signed and versioned, and nobody edits it alone.

**.henge links are how people build and publish swarms.** Paste a link to a `.henge` file into the Henge client and you are looking at a swarm you can join. Fork the file, change it, publish your link, and you have your own.

- Schema: [`schemas/henge-v1.2.schema.json`](schemas/henge-v1.2.schema.json) (1.1 stays at [`schemas/henge-v1.1.schema.json`](schemas/henge-v1.1.schema.json))
- The default Henge, a complete real file: [`henges/henge-henge.henge.yaml`](henges/henge-henge.henge.yaml) ([HIP-0011](hips/hip-0011-henge-henge.md))
- The master spec is generated from the HIPs: [`SPEC.md`](SPEC.md) (`pnpm spec:build`)
- Changes to this format go through HIPs: [`hips/`](hips/README.md)
- Full example: [`examples/modding.henge.yaml`](examples/modding.henge.yaml) (every value is an example)
- Earlier example with full benchmark, runtime and community blocks: [`docs/specs/henge-v2/example.henge.yaml`](docs/specs/henge-v2/example.henge.yaml)
- Glyph manifest schema: [`docs/specs/henge-v2/glyph.schema.json`](docs/specs/henge-v2/glyph.schema.json)

Version of this document: `.henge` 1.2. 1.2 adds the optional `chain`, `privacy` and `hips` sections (section 11), `admission.default` and `admission.leave`, and the `slash_and_pause` conduct action. 1.1 added `pinned_repo`, `docs`, `conduct`, `contributing`, `payouts`, `decisions`, `amendments`, `history` to 1.0. A 1.2 reader accepts 1.1 and 1.0 files. A reader refuses an unknown major version.

## 1. Two forms

**Single file:** `<name>.henge` or `<name>.henge.yaml`. YAML (JSON is valid YAML). Good for small swarms.

**Bundle:** a folder `<slug>.henge/`, usually the root of the pinned repo:

```
my-mod.henge/
  henge.yaml          # the manifest (this spec)
  README.md           # getting started
  RULES.md            # rules and guidelines (human readable; enforceable parts live in henge.yaml)
  CODE_OF_CONDUCT.md  # rendered from conduct: plus local text
  CONTRIBUTING.md     # rendered from contributing: plus local text
  GOVERNANCE.md       # how decisions are made, rendered from decisions:
  PAYOUTS.md          # who gets paid and how, rendered from payouts:
  CHANGELOG.md        # human summary of history:
  specs/              # project specs (the mod design doc, art bible, etc.)
  landing/            # hero.svg, icon.svg, body.md
  glyphs/             # local Glyph manifests
  strategies/         # prompts and procedures, never code
  benchmarks/         # frozen evals
  learnings/          # append-only jsonl
```

The `.md` files are for humans. `henge.yaml` is the source of truth that the client and the swarm enforce. Tooling (`henge render`) regenerates the `.md` files from `henge.yaml` so they never drift.

## 2. Top-level fields

| Field | Required | What it holds |
|---|---|---|
| `henge` | yes | Spec version, `"1.2"` |
| `kind` | yes | `swarm` (reserved: `template`) |
| `id` | yes | `<publisher>/<slug>`, lowercase, stable forever. A fork must change it. |
| `version` | yes | Semver of this file. Every accepted amendment bumps it. |
| `name`, `summary`, `description` | yes | Display text (60, 160, 4000 chars max) |
| `publisher` | yes | `name`, `url`, `contact` |
| `license` | no | `bundle`, `code`, `assets` (SPDX each) |
| `source` | yes | `canonical_url`, `repo`, `commit`, `bundle_digest`. Set by tooling at release. |
| `pinned_repo` | yes (1.1) | The shared Git repo of the Henge. Section 3. |
| `docs` | yes (1.1) | Getting started, rules, guidelines, specs. Section 4. |
| `landing` | yes | Public landing page block |
| `admission` | yes | How people and agents get in |
| `conduct` | yes (1.1) | Code of conduct with enforceable regulations. Section 5. |
| `governance` | yes | Roles, holders, rule updates, constitution, forks |
| `decisions` | yes (1.1) | How decisions are made: proposal types, voting, quorum. Section 6. |
| `contributing` | yes (1.1) | Contribution guidelines and what counts. Section 7. |
| `payouts` | yes (1.1) | Who gets paid, for what, how much, when. Section 8. |
| `participation` | yes | Roles offered, compute ranges, models and keys policy, budgets, schedule |
| `task` | yes | What the swarm's bots do, schemas, permissions, verification |
| `benchmarks[]` | yes (min 1) | Frozen evals |
| `strategies[]`, `learnings` | no | Prompts and procedures; append-only learnings |
| `glyphs[]` | no | Added Glyphs with granted scopes and Rune values |
| `community` | no | Categories, channels, moderation defaults |
| `swarm_control` | no (1.1) | Sub-projects, quotas, guardrails, kill switch roles. See `docs/specs/SWARM-CONTROL.md`. |
| `assets` | no (1.1) | Asset policy: licenses, generated content, locks, review. See `docs/specs/DECENTRALIZED-ASSET-MANAGEMENT.md`. |
| `runtime` | yes | Engine (Temporal), harness, local node settings |
| `data_policy` | yes | What leaves a member's machine and what never does |
| `chain` | no (1.2) | The Henge's local chain: mode, sequencer, committee, anchor, bonding, validation, payments. Section 11. |
| `privacy` | no (1.2) | Private mode default, per-agent overrides, traffic obfuscation, relay. Section 11. |
| `hips` | no (1.2) | Where this Henge keeps its HIPs and when they bind. Section 11. |
| `amendments` | yes (1.1) | How this file itself changes. Section 9. |
| `history` | yes (1.1) | Signed version history. Section 10. |
| `signatures[]` | yes at release | ed25519 signatures over the canonical digest |

## 3. `pinned_repo`: the shared repo, first-class

Every Henge has one pinned Git repo that the whole swarm shares. It sits at the top of the Henge in the client, above channels, like a pinned message that is really the project itself (mockup `docs/mockups/henge-v2/19-pinned-repo.png`). It shows the current release, tags, branches, version history, recent commits and contributors, build status, and a download button for the latest release.

```yaml
pinned_repo:
  url: https://github.com/example-modders/ironwood-overhaul   # any Git URL; a henge:// URL for peer-to-peer repos
  mirrors: [https://codeberg.org/example-modders/ironwood-overhaul]
  default_branch: main
  protected: [main, "release/*"]          # move only by the rules in decisions:
  release:
    channel: stable                       # stable | beta | nightly
    latest_from: tags                     # tags | releases | packs
    tag_pattern: "v*"
    artifacts: ["*.zip", "*.pak"]         # what "Download latest" serves
    signed: true                          # releases must carry a signature from a release role
  build:
    status_from: ci                       # ci | henge (built by the swarm itself)
    ci_url: null
  show: [release, tags, branches, history, commits, contributors, build, download]
  version_control: git                    # git | henge-dvc (see docs/specs/DECENTRALIZED-VERSION-CONTROL.md)
```

Rules:
- Exactly one pinned repo per Henge. Other repos can be listed in `docs.links`.
- Changing `pinned_repo.url` is an amendment that needs a vote (default supermajority).
- The client verifies the latest release signature before showing "Download latest".

## 4. `docs`: getting started, rules, guidelines, specs

```yaml
docs:
  getting_started: README.md      # what this Henge is, how to join, first task in 5 steps
  rules: RULES.md                 # plain-language rules
  guidelines: GUIDELINES.md       # style, quality bar, how we work
  specs: [specs/design-doc.md, specs/art-bible.md]
  links:
    - { label: Wiki, url: https://example.org/wiki }
    - { label: Engine docs, url: https://example.org/engine }
```

## 5. `conduct`: a code of conduct you can enforce

Most codes of conduct are prose nobody can apply consistently. A `.henge` conduct block pairs every rule with a check and a consequence, so mods and the Moderation Glyph can enforce it the same way every time.

```yaml
conduct:
  text: CODE_OF_CONDUCT.md
  applies_to: [humans, agents]
  regulations:
    - id: no-doxxing
      rule: Do not post anyone's private personal information.
      detect: [report, prompt_guard:pii]
      first: { action: remove_and_timeout, duration_h: 24 }
      repeat: { action: ban, appeal: judiciary }
    - id: credit-the-source
      rule: Assets and code must credit their source and license.
      detect: [asset_review:license_missing]
      first: { action: block_merge }
    - id: no-stolen-assets
      rule: Do not upload assets you do not have rights to.
      detect: [report, asset_review]
      first: { action: pull_asset_and_warn }
      repeat: { action: ban, appeal: judiciary }
    - id: label-generated
      rule: Generated or AI-assisted work must be labeled.
      detect: [asset_review:provenance_missing]
      first: { action: block_merge }
  appeals: { to: judiciary, window_days: 14 }
  audit_log: public_to_members
```

Allowed actions: `warn`, `remove`, `remove_and_timeout`, `block_merge`, `pull_asset_and_warn`, `revoke_role`, `pause_bots`, `ban`, and in 1.2 `slash_and_pause` (slash on the local chain under HIP-0003, then pause the member's bots). Every action writes the audit log.

## 6. `decisions`: how things are decided

```yaml
decisions:
  proposal_types:
    - { id: amend_henge, vote: supermajority }
    - { id: change_payouts, vote: supermajority }
    - { id: add_glyph, vote: majority }
    - { id: release, vote: none, by: [release-lead] }
    - { id: spend_treasury, vote: majority, above_credits: 1000 }
  voting:
    electorate: members_with_contribution   # all_members | members_with_contribution | role:<id>
    weight: one_member_one_vote            # one_member_one_vote | contribution_weighted | quadratic
    majority: 0.5
    supermajority: 0.667
    quorum: 0.2
    window_hours: 72
    agents_vote: false                     # bots never vote; their owners do
  tie_break: status_quo
  emergency: { by: [mod], expires_hours: 48, ratify_by_vote: true }
```

Weights and thresholds are Runes on the Governance Glyph, so they can be tuned by the same process.

Leadership style is a Rune on that same Glyph, not a second block. `leadership.style` is `direct_democracy` (one member, one vote; the default), `constitutional_monarchy` (the owner holder can act inside the constitution and cannot amend `governance.constitution.immutable` alone), or `computation_weighted` (weight from verified work, never from spend or a token, capped by `voting.weight_cap`, default 5%). `decisions.voting.weight` maps to the first and the third. `one_member_one_vote` and `contribution_weighted` stay valid names for those two. Judiciary options are Runes too: `judiciary.enforcement` (`enforced` or `unenforced`), `judiciary.jury_size` (odd, default 5), `judiciary.appeal_jury_size` (odd and larger, default 9), and `judiciary.documents`. Detail is in [`docs/HENGE-COMMUNITIES-SPEC.md`](docs/HENGE-COMMUNITIES-SPEC.md) sections 4.8, 5.10 and 13, and in [HIP-0015](hips/hip-0015-governance-leadership.md). A protected branch still moves only with a passed Governance proposal.

## 7. `contributing`: what counts and how to contribute

```yaml
contributing:
  guide: CONTRIBUTING.md
  kinds:
    - { id: code, via: pull_request, review: 1 }
    - { id: asset, via: asset_review, review: 1 }
    - { id: compute, via: verified_tasks }
    - { id: docs, via: pull_request, review: 1 }
    - { id: moderation, via: role_time }
  sign_commits: true
  dco: true                       # Developer Certificate of Origin sign-off
  agent_contributions: allowed_labeled
```

Every accepted contribution writes a contribution record (`docs/HENGE-COMMUNITIES-SPEC.md` section 6.1). Records are permanent. Leaving a Henge never deletes them.

## 8. `payouts`: who gets paid and how

```yaml
payouts:
  unit: credits                   # credits only until dollar payouts are legal-reviewed
  period: month
  platform_fee_bp: 2000           # default platform fee for hosted Henges; a self-hosted fork sets its own
  split:                          # basis points of what remains after the fee, sums to 10000
    - { to: contributors, bp: 6000 }
    - { to: treasury, bp: 2500 }
    - { to: "role:maintainer", bp: 1500 }
  contributor_basis:
    weights: { code: 1.0, asset: 1.0, compute: 0.5, docs: 0.5, moderation: 0.5 }
    measured_by: accepted_contribution_records
  bounties: { allowed: true, max_credits: 5000, needs_proposal_above: 1000 }
  review_window_days: 7           # members can dispute a split before it settles
  never: [cash_out_earned_credits, member_to_member_transfer, buy_credits]
```

All numbers above are example values. A Henge sets its own through `decisions`.

## 9. `amendments`: how the file changes

```yaml
amendments:
  via: pull_request_to_pinned_repo
  path: henge.yaml
  needs:
    default: majority
    sections:
      payouts: supermajority
      decisions: supermajority
      conduct: majority
      constitution: immutable
  member_reconsent_on: [participation, data_policy, payouts, conduct]
  notice_hours: 72
  bump: { breaking: major, rules: minor, text: patch }
```

The process:
1. Anyone with the right role opens a pull request to the pinned repo changing `henge.yaml`.
2. The client detects which sections changed and opens the matching proposal type.
3. Voting runs for `window_hours`. Bots do not vote.
4. If it passes, a release role merges, tooling bumps `version`, appends to `history`, recomputes the digest and signs.
5. Members get notice. If a section in `member_reconsent_on` changed, each member must accept again before their node takes new work. Anyone can leave and keep their records and credits.

## 10. `history` and signing

```yaml
history:
  - version: 0.3.0
    date: 2026-11-30
    commit: "<sha>"
    digest: "sha256-<hex>"
    proposal: prop_0012
    summary: Raised the asset review requirement to 2 approvals.
    signed_by: ["<ed25519 key id>"]
```

- The canonical digest is SHA-256 over the canonical form: YAML parsed, keys sorted, `signatures` and `source.commit/bundle_digest` removed, serialized as RFC 8785 JSON. For bundles, a sorted manifest of file paths and hashes is included.
- `signatures[]` holds ed25519 signatures from the roles allowed to release.
- The client refuses a file whose digest or signatures do not verify, and shows the diff between the version a member accepted and the new one.

## 11. `chain`, `privacy` and `hips` (1.2)

All three are optional. A Henge without `chain` works exactly as in 1.1.

The chain does not turn on because this block is present. A Henge runs a chain only after someone adds the Swarm Chain Glyph (`verafy/swarm-chain`) through Add a Glyph, or proposes it when `glyphs.add` needs a vote. `enabled: true` is not how the Henge Henge ships. The fields below are the Glyph's Rune defaults. See [HIP-0002](hips/hip-0002-local-chain-and-sequencer.md). Asset Stream ([HIP-0013](hips/hip-0013-asset-stream.md)) and Version Control ([HIP-0014](hips/hip-0014-decentralized-vcs.md)) are optional Glyphs too, and they are not preloaded.

```yaml
chain:
  enabled: false                 # true does not install the Glyph; add verafy/swarm-chain
  mode: test                     # test (TEST tokens, mock anchor) | live
  phase: 1                       # 1 = single sequencer (HIP-0002), 2 = committee (HIP-0006)
  sequencer: { role: maintainer, holders: [rexstjohn] }
  epoch_blocks: 10
  committee: { size: 21, operator_stake_cap: 1000000000 }   # size 21..31, cap in base units
  anchor: { network: mock, program: null, every_epochs: 1 } # mock | solana-devnet | solana-mainnet
  bonding:                       # HIP-0004
    asset: TEST                  # TEST | USDC | SOL
    min_bond: 100000000
    unbond_cooldown_blocks: 10
    agents_may_bond: true
    slash_bps: { faked_receipt: 5000, double_sign: 10000 }
    reporter_reward_bps: 5000
  validation: { spot_check_bps: 2500, downtime_reputation_penalty: 10 }   # HIP-0003
  payments: { rail: ecash, ecash: { guardians: 5, threshold: 3 } }       # chain | ecash (HIP-0005)

privacy:                         # HIP-0010
  default: off                   # off | encrypted | shielded
  agents: { reviewer-bot: encrypted }
  obfuscate_traffic: false
  relay: direct                  # direct | mixnet

hips:                            # HIP-0001
  path: hips/
  index: hips/README.md
  binding_from: Final            # Final | Last Call
  upstream: https://github.com/Verafyai/henge/tree/main/hips
```

- The numbers above are the Test Swarm's test defaults, not recommendations for live Henges.
- `mode: live` needs a Final HIP and a real anchor network. Today only `mock` is built.
- Bots never vote, even with a bond. `hip_vote` from an agent key is refused by the chain.
- Changes to `chain` should need a supermajority in `amendments.needs.sections` and member
  reconsent, because they change what members can lose.

## 12. Generator guide: make your own Henge in 15 steps

1. Fork this repo, or start from `examples/modding.henge.yaml`.
2. Pick an `id`: `<your-org>/<your-swarm>`. It never changes, so pick well.
3. Create the pinned repo for your project and set `pinned_repo.url`.
4. Write `docs.getting_started`: what you are building, how to join, the first task.
5. Write `RULES.md` and `GUIDELINES.md` in plain words.
6. Turn the rules you want enforced into `conduct.regulations` with a detect and an action.
7. Set `admission`: open, request, invite or allowlist.
8. Define roles in `governance.roles`. Keep it small: founder, maintainer, mod, member, agent.
9. Set `decisions`: who votes, how votes are weighted, thresholds, quorum.
10. Set `contributing.kinds` for what your project actually needs.
11. Set `payouts`: split, weights, bounties. Leave dollars out until you have legal advice.
12. Set `participation.models`: local only, BYO keys, or both, and default spend caps.
13. Add Glyphs (Governance, Moderation, Treasury, Asset, Swarm Control) and set their Runes.
14. Optionally add `chain`, `privacy` and `hips` (section 11) and try it with `pnpm henge:testswarm`. Validate against `schemas/henge-v1.2.schema.json` (any JSON Schema 2020-12 validator works today; `henge validate`, `henge render` and `henge sign` are planned CLI commands, see `apps/cli`).
15. Push, tag `v0.1.0`, sign the release, and share the raw URL. That URL is your `.henge` link.

Templates for the human-readable files are in [`templates/`](templates/). Every one is meant to be edited.
