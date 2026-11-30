---
hip: 8
title: Test Swarm
status: Draft
type: Standards
created: 2026-11-30
authors: [Rex St John]
implementation: real
requires: [2, 3, 4, 5, 6, 10, 11]
code: [packages/henge-chain/src/testswarm.ts, packages/henge-chain/src/commands.ts, packages/henge-chain/bin/testswarm.ts, packages/henge-chain/src/testswarm.test.ts, TESTSWARM.md]
---

# HIP-0008: Test Swarm

## Summary

`pnpm henge:testswarm` starts a whole Henge on one machine: a sequencer plus simulated members and
agents, TEST tokens, the mock bond program and a deterministic mock model. You can add and remove
members, bond and unbond, submit jobs, watch blocks and committees rotate, trigger cheats and see
the fraud proof and slash land. The CLI is the Glyph's test harness and runs without an install.
The web view at `/chain` runs the same swarm only after the Swarm Chain Glyph is added.

## Motivation

Nobody should bond real money into a system they can't try first. The Test Swarm is how
contributors, reviewers and the CI see every chain feature work end to end.

## Specification

### 1. Command

```
pnpm henge:testswarm [--members 5] [--agents 2] [--phase 1|2] [--privacy off|encrypted|shielded]
                     [--no-ecash] [--model ollama:NAME] [--interval ms] [--blocks N] [--quiet]
                     [--port 8790]
```

- Defaults: 5 human members, 2 agents, phase 2, Private mode off, ecash on.
- `--blocks N` runs N blocks, prints a summary, replays the chain and exits non-zero on a replay
  mismatch. CI uses this.
- Otherwise it runs a REPL plus a local HTTP server (`GET /state`, `POST /cmd`). The web view can
  attach to it with `/chain?swarm=http://127.0.0.1:8790`.

### 2. REPL commands

`add [agent]`, `remove ID`, `offline ID`, `online ID`, `bond ID TEST`, `unbond ID TEST`,
`job [PROMPT]`, `cheat ID`, `doublesign`, `private off|encrypted|shielded`, `phase 1|2`,
`ecash on|off`, `vote HIP yes|no|abstain`, `auto on|off`, `status`, `members`, `log`, `pause`,
`resume`, `help`, `quit`. The web view sends the same commands through the same parser.

### 3. What runs each tick

Heartbeats, random jobs, VRF posts before epoch edges, shielded transfers when Private mode is
shielded, block production with committee finality in phase 2, deposits from the mock program,
workers sealing results when Private mode is on, ecash payments, spot checks, fraud proofs and
replay checks.

### 4. Labels

Every view says TEST. Tokens come from the faucet in `MockBondProgram`.

## Implementation status

- CLI, REPL, HTTP state server, `--blocks` CI mode: REAL. CI runs `pnpm henge:testswarm --blocks
  25 --quiet`. The command installs `verafy/swarm-chain` on an in-memory copy of the Henge Henge
  before it starts. It does not write that install back to the file, and it does not set
  `chain.enabled`.
- Web view running the swarm in the tab: REAL after the Glyph is added. The page does not start a swarm before that.
- Local model via Ollama: REAL code, untested in CI.
- Members are simulated in one process: no networking.

## Open questions

- Multi-process mode with real sockets between members.

<!-- spec-overlay:end -->
## 25. Test Swarm

From [HIP-0008](hips/hip-0008-test-swarm.md).

`pnpm henge:testswarm` installs the Swarm Chain Glyph on an in-memory copy of the Henge Henge, then runs simulated members, TEST tokens, a deterministic model, a REPL, and `--blocks` which replays the chain and fails on a mismatch. `chain.enabled` stays false. The file on disk is not changed.
<!-- /spec-overlay -->
