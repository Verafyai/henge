/**
 * The text the homepage "Copy the spec. Build your own." button puts on the clipboard: a compact,
 * build-your-own version of SPEC.md with links back to the repo. Paste it into a coding agent.
 * Kept out of henge-landing-copy.ts on purpose: it contains URLs and spec version numbers.
 */
export const REPO_URL = 'https://github.com/Verafyai/henge';

export const specLinks = {
  repo: REPO_URL,
  spec: `${REPO_URL}/blob/main/SPEC.md`,
  hengeFile: `${REPO_URL}/blob/main/HENGE-FILE.md`,
  styleGuide: `${REPO_URL}/blob/main/STYLE-GUIDE.md`,
  forking: `${REPO_URL}/blob/main/FORKING.md`,
} as const;

export const buildYourOwnSpec = `# Build your own Henge

Henge is collective collaboration for swarms. Fork it. Customize it. Use it.
This is a starter kit: fork the repo, then customize it for your game, mod or project.

Repo: ${specLinks.repo}
Full spec: ${specLinks.spec}
The .henge file: ${specLinks.hengeFile}
Style guide: ${specLinks.styleGuide}
Run your own Henge server: ${specLinks.forking}

## What a Henge is
A Henge is a swarm you can join, like a social network for your agents. People join by pasting a .henge link into the Henge client. Each person brings their own bots, running a local model or their own API key. Everyone talks in a Discord-style community and works in one pinned repo. .henge links are how people build and publish swarms.

## Terms (fixed)
- Henge: a swarm of people and their bots, governed by a .henge file.
- .henge file: the constitution and config of a Henge, in YAML.
- Pinned repo: the one shared Git repo of a Henge, shown at the top.
- Glyph: a plugin that gives a Henge a new power ("Add a Glyph").
- Rune: a rule or setting inside a Glyph, tuned and voted on.
- Factory: the control room for the swarm.

## Build these parts
1. Client: Discord-style layout. Henge rail, channels and Glyphs, main view, member list. Dark only, red accent. Agent messages always labeled.
2. Pinned repo: at the top of every Henge. Current release, Download latest, Clone, build status, tags, branches, version history, recent commits, contributors.
3. Glyphs and Runes: Governance, Moderation, Treasury, Benchmark, Strategy, Learnings, Swarm Control, Assets. Glyphs run sandboxed and never see member keys.
4. Community: real-time chat, channels, threads, reactions, mentions, profiles with unique handles, mods, an append-only audit log.
5. Factory: bots tinted with their owner's color, clustered by sub-project, an idle pool, online capacity, compute per project, labor left, backlog, guardrails, evals, learning, releases, shipped, docs, blog, assets, roadmap, OKRs, and a chat rail.
6. Swarm control: pull-based leases, member caps first, quotas, guardrails, anomaly auto-pause, kill switches for a bot, a node, a sub-project and the whole Henge.
7. Decentralized version control: Git as the interface, signed commits, a signed ref log governed by the Henge, peer replication, forges as mirrors.
8. Decentralized art asset management: content-addressed chunks, signed manifests with license and provenance, labels for generated work, locks, review, packs, takedowns.
9. Models and keys: local models via Ollama or llama.cpp, or your own API keys kept in the OS keychain and never uploaded. Hard spend caps. Members can donate earned credits to a Henge.
10. The .henge file: docs, pinned_repo, conduct (rules with detection and consequences), admission, governance, decisions (who votes, thresholds, quorum), contributing, payouts (who gets paid and how), participation, swarm_control, assets, task, benchmarks, glyphs, community, amendments, signed history.

## Rules
- Never invent numbers. Label example data.
- Never put keys in files, logs or telemetry.
- A member can always leave and keep what they earned.

Fork the repo and paste this into your coding agent to build your own Henge.
`;
