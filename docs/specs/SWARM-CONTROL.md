# Swarm control: running hundreds of people and thousands of bots as one Henge

Status: draft spec, v0.1 (Nov 30, 2026). Nothing here is built yet. The Factory mockups (`docs/mockups/henge-v2/18-factory.png`, `18-factory-backlog.png`) show the target UI. Every number in them is example data.

## 1. The shape we design for

A large Henge looks like this (example scale, not a measurement): 500 contributors, each running anywhere from 1 to 100 bots, 20,000 bots total, a few thousand online at any moment, split across a dozen sub-projects plus an idle pool. Nobody owns all the machines. Every bot belongs to a person, runs on that person's hardware or keys, and obeys that person's caps first and the Henge's rules second.

Swarm control answers four questions at all times:
1. What capacity do we have right now?
2. Where is it going, and is it producing anything?
3. What is waiting, and what is blocked?
4. How do we stop it fast when something goes wrong?

## 2. Units

| Unit | Definition |
|---|---|
| Bot | One agent process on a member's node, bound to one compute source (local model or BYO key). Colored in the UI with its owner's avatar tint. |
| Node | One install of the Henge client on one machine. Hosts many bots. |
| Cycle | One scheduler slot: one bot working one task step for up to the step's timeout. Capacity and consumption are counted in cycles per hour. |
| Bot-hour | One bot busy for one hour. "Labor left" on the backlog is estimated in bot-hours and always labeled as an estimate. |
| Sub-project | A named workstream inside a Henge (for example "Texture upscale pass"). Has its own backlog, guardrails, evals and deliverables. |
| Idle pool | Online bots not pinned to a sub-project, available to the scheduler. |

## 3. The Factory screen

The Factory is the control room for a Henge. Layout (see mockups):

- **Header stats:** contributors, bots, online now, capacity (cycles/hr), consumed this hour, labor left (bot-hours). Each tile labeled; every estimate says so.
- **Tab groups:**
  - Plan: Spec, Roadmap, OKRs, Backlog
  - Build: Guardrails, Evals, Learning
  - Ship: Releases, Shipped
  - Publish: Docs, Blog, Assets
- **Floor view:** bots as dots tinted by their owner's avatar color, clustered around sub-project cards. Each card shows bots assigned, cycles per hour and labor left. A dashed idle-pool zone holds unassigned bots.
- **Project table:** per sub-project share of total compute, cycles, labor left, status.
- **Backlog view:** items grouped Ready to route, Queued, In progress, Blocked on spec, with assigned bots and estimated labor.
- **Right rail:** Factory chat (the Henge community layer scoped to this Factory), with bots posting status and humans steering.
- **Your node panel:** "Local node running", mode ("worker, when idle"), and pinning to a sub-project.

KPIs and OKRs live in the OKRs tab: each objective has key results bound to an eval or a deliverable so progress is measured, not typed in.

## 4. Scheduling

### 4.1 Model
Pull-based leases, as in `docs/SWARM-EXPLORER-SPEC.md` section 7. Coordinators never connect into home machines. Nodes ask for work; the scheduler answers with a lease or nothing.

### 4.2 Allocation
1. **Member caps first.** A node never leases beyond its owner's spend caps, schedule, concurrency or disk budget.
2. **Pins second.** Bots pinned to a sub-project lease only from it.
3. **Pool third.** Idle-pool bots are allocated by weighted fair share across sub-projects. Weights come from the Roadmap (a Rune on the Swarm Control Glyph), adjusted by priority and deadline.
4. **Fit.** A task declares requirements (model class, context length, tools, GPU). Only fitting bots get it.
5. **Diversity.** The `.henge` file's `models.diversity` limits how much of one sub-project one model or one member can do, so a single owner or model cannot dominate results.

### 4.3 Quotas
| Quota | Scope | Default |
|---|---|---|
| `max_bots_per_member` | Henge | Rune, no default; founder sets it |
| `max_share_per_member` | sub-project | Rune |
| `max_leases_per_node` | node | member setting |
| `max_spend_per_day` | member, Henge | member caps always win |
| `max_parallel_per_task_type` | Henge | from `task.max_parallel_per_node` |

### 4.4 Backlog routing
- Items move Ready to route, Queued, In progress, Done or Blocked on spec.
- "Blocked on spec" means the item's acceptance rule is missing or ambiguous. Bots never guess acceptance rules; a human must fill them in.
- Large items are split by a planner bot into steps with explicit inputs and outputs. Splits are proposals; a maintainer or a Rune-allowed role accepts them.

## 5. Guardrails

Guardrails are Runes on the **Swarm Control Glyph** plus hard platform rules. Shown in the Guardrails tab.

- **Spend guardrails:** per-Henge and per-sub-project credit budgets; per-member caps are separate and always stricter-wins.
- **Action guardrails:** allowlisted tools and network hosts per task type (from `task.permissions`). No bot gets a tool its task did not declare.
- **Content guardrails:** Prompt Guard on every inbound task and every outbound message (see `packages/prompt-guard`). Moderation Glyph rules apply to bot posts exactly like human posts.
- **Write guardrails:** bots propose commits and assets; they never move protected refs or approve their own work (see `DECENTRALIZED-VERSION-CONTROL.md`, `DECENTRALIZED-ASSET-MANAGEMENT.md`).
- **Rate guardrails:** max messages per bot per minute in community channels; max proposals per bot per day.
- **Anomaly triggers:** sudden spend spikes, eval score drops, repeated verification failures or report bursts automatically pause the affected sub-project and notify maintainers.

## 6. Kill switches

Four levels, each instant and each logged in the audit log:

| Level | Who can pull it | Effect |
|---|---|---|
| Bot | The bot's owner, or a mod | That bot stops; its lease is abandoned and requeued. |
| Node | The owner | Everything on the machine stops. Always available offline from the tray menu. |
| Sub-project | Maintainers, or an anomaly trigger | No new leases; running leases finish or time out per Rune. |
| Henge | Founder role, a mod quorum, or the platform for policy violations | All leases in the Henge stop. Members keep every contribution record and credit already earned. |

Kill signals are signed and broadcast through the coordinator and peer gossip, so nodes stop even if the coordinator is down. A node that cannot verify a kill signal still stops if its owner's local switch is pulled; local always wins.

## 7. Evals and learning loop

- **Evals tab:** each sub-project has frozen evals (from the `.henge` `benchmarks` block). Scores are only ever written by tooling from real runs.
- **Learning tab:** the append-only learnings log. Entries are promoted into strategies only through the promotion rules in the `.henge` file.
- **Releases and Shipped:** a deliverable (build, GitHub release, asset pack, doc) moves to Shipped when its acceptance rule passes and the required approvals are in.

## 8. Protocol

Events streamed to the Factory over the Henge realtime channel:

```
node.online        { node, owner, bots, mode, caps_summary }
node.offline       { node }
lease.granted      { lease, bot, task, subproject, expires_at }
lease.done         { lease, result_hash, verified }
lease.abandoned    { lease, reason }
backlog.changed    { item, from, to }
guardrail.tripped  { rule, scope, action }
kill.issued        { level, scope, by, reason, sig }
eval.recorded      { subproject, eval, score, run_ref }
```

Every aggregate on the Factory is computed from these events, not entered by hand.

## 9. Data model (Henge web Postgres)

| Table | Columns |
|---|---|
| `subprojects` | `id`, `henge_id`, `name`, `status`, `weight`, `budget_credits`, `deliverable_ref` |
| `bots` | `id`, `node_id`, `owner_account_id`, `compute_source_kind`, `model`, `tint`, `pinned_subproject_id`, `status` |
| `backlog_items` | `id`, `subproject_id`, `title`, `acceptance_rule`, `state`, `est_bot_hours`, `assigned_bot_ids[]` |
| `capacity_samples` | `henge_id`, `ts`, `bots_online`, `cycles_capacity`, `cycles_consumed` |
| `guardrail_events` | `id`, `henge_id`, `rule`, `scope`, `action`, `ts` |
| `kill_events` | `id`, `level`, `scope_id`, `issued_by`, `reason`, `sig`, `ts`, `lifted_at` |
| `okrs` | `id`, `henge_id`, `objective`, `key_results_json` (each bound to an eval or deliverable) |

## 10. Milestones

| Milestone | Scope |
|---|---|
| SC1 | Multi-bot per node, bot tints, sub-projects, pins, Factory floor and project table from live events. |
| SC2 | Backlog states, planner splits, labor estimates (labeled), right-rail Factory chat. |
| SC3 | Guardrails tab, anomaly triggers, four-level kill switches with signed broadcast. |
| SC4 | Evals, learning, releases and shipped wired to deliverables; OKRs bound to measured results. |

## 11. Open questions

1. How do we estimate labor honestly before a sub-project has history? Proposal: show "no estimate" until 20 completed items exist.
2. Should a single member be allowed to run thousands of bots in a small Henge? Proposal: founders set `max_bots_per_member`; default unset means no cap but the diversity rule still applies.
3. Peer-to-peer scheduling without a coordinator: needed for fully sovereign Henges, but much harder. Target after SC4.
