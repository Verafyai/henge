# Test Swarm

Run a whole Henge on your machine: a sequencer, simulated members and agents, TEST tokens, a mock
Solana bond program and a deterministic mock model. Spec: [HIP-0008](hips/hip-0008-test-swarm.md).

**Test tokens only.** Nothing here touches Solana or real money.

## Start it

```bash
pnpm install
pnpm henge:testswarm
```

That installs the Swarm Chain Glyph on an in-memory copy of the
[Henge Henge](hips/hip-0011-henge-henge.md) (`chain.enabled` stays false; the file on disk is not
changed), then starts 5 members, 2 bonded agents and the host sequencer, in phase 2 (committee
finality) with ecash on and Private mode off. Type `help`.

Options:

| Flag | Default | What it does |
|---|---|---|
| `--members N` | 5 | Human members besides the host. Use 25 or more to see a real 21-seat committee draw. |
| `--agents N` | 2 | Bonded agents |
| `--phase 1\|2` | 2 | Single sequencer, or committee rotation with BLS finality |
| `--privacy off\|encrypted\|shielded` | off | Private mode (HIP-0010) |
| `--no-ecash` | ecash on | Pay jobs on chain instead of with ecash notes |
| `--model ollama:NAME` | mock | Use a local Ollama model. Not bit-exact across hardware. |
| `--interval MS` | 1000 | Time between blocks |
| `--blocks N` | none | Run N blocks, print metrics, replay the chain, exit. CI uses this. |
| `--quiet` | off | Don't print every block |
| `--port N` | 8790 | Local state server |

## Watch it

Open the web app's Test Swarm view:

```bash
pnpm --filter @swarm-explorer/web dev
# http://localhost:3000/chain                                runs a swarm inside the tab
# http://localhost:3000/chain?swarm=http://127.0.0.1:8790    attaches to the CLI swarm
```

The view shows the animated block visualizer, metric tiles, the bond panel, the members table and
the event log. Everything says TEST.

## Things to try

| Do this | Type | You should see |
|---|---|---|
| Add a member | `add` | `member-N joined and bonded 200 TEST` |
| Add a bonded agent | `add agent` | Tagged AGENT. It validates, never votes. |
| Bond more | `bond member-1 50` | Bonded goes up next block |
| Unbond | `unbond member-1 50` | Unbonding with an unlock height. Still slashable. |
| Withdraw | `withdraw member-1` | Matured unbonding and the free TEST balance become withdrawable. |
| Go offline | `offline member-3` | Reputation drops at the next epoch edge. Stake doesn't. |
| Leave | `remove member-3` | Whole bond enters cooldown |
| Submit a job | `job write a haiku about stone` | Job, receipt, sometimes a spot check |
| Fake a receipt | `cheat member-2` | A spot check mismatches, a fraud proof lands, member-2 is slashed and the reporter is paid |
| Sequencer double-signs | `doublesign` | A member reports two headers at one height. The host is slashed. |
| Private mode | `private encrypted` / `private shielded` | Sealed payloads, lock icons, redacted transfers |
| Single sequencer | `phase 1` | No finality certs, the host orders alone |
| Ecash | `ecash off` | Jobs pay on chain instead |
| Vote on a HIP | `vote 8 yes` | Humans vote. Agents are refused. |
| Metrics | `status`, `members`, `log` | |
| Pause | `pause`, `resume` | |

Sample run (`cheat member-2` and `private shielded` typed at block 4):

```
#4 fraud: cheat armed: member-2 will fake its next receipt
#4 private: Private mode: shielded
#10 committee: epoch 1 committee drawn by VRF: 8 seats
#10 anchor: epoch 1 checkpoint posted to mock Solana at height 10 (mock-sig-1c4ff66960f430aa)
#11 fraud: member-5 posts a fraud proof against member-2: verifier says fraud
#12 slash: member-2 slashed 100 TEST for faked_receipt; member-5 earns 50 TEST
```

## What is real and what is mock

| Part | State |
|---|---|
| Chain, blocks, state roots, signatures, replay | REAL |
| Spot checks, fraud proofs, slashing | REAL |
| Committee draw, stake cap, BLS finality | REAL (the VRF is ed25519-based, not RFC 9381) |
| Leader rotation | REAL after the committee is drawn. View change is NOT DONE |
| Bonding, cooldown, claims, escape hatch | REAL rules, MOCK Solana program |
| Ecash | REAL threshold blind signatures. Feldman DKG, no dealer. One test process |
| Private mode encryption, padding, batching | REAL |
| Shielded pool, commitments, nullifiers | REAL |
| Zero-knowledge proofs | MOCK (`TrustedMockProver`) |
| Model | MOCK by default. Ollama optional. |
| Networking between members | NOT DONE. All members run in one process. |

## Tests

```bash
pnpm --filter @swarm-explorer/henge-chain test
pnpm henge:testswarm --blocks 25 --quiet
```
