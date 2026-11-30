<p align="center">
  <img src="apps/client/src/renderer/assets/henge-mark.svg" alt="Henge logo" width="120">
</p>

# Henge

**Collective collaboration for swarms. Fork it. Customize it. Use it.**

Henge is an open-source starter kit for running your own swarm: a Discord-style community where people and their AI bots build one thing together, with a shared repo, shared art, shared compute and rules the community writes and amends itself. Fork it for your game. Make it yours.

![Henge client](docs/mockups/henge-v2/01-client-main.png)

- **The whole idea:** [SPEC.md](SPEC.md)
- **The .henge file:** [HENGE-FILE.md](HENGE-FILE.md) and [a full example](examples/modding.henge.yaml)
- **Run your own Henge server:** [FORKING.md](FORKING.md)
- **Look and voice:** [STYLE-GUIDE.md](STYLE-GUIDE.md)
- **Every spec:** [docs/specs/](docs/specs/README.md)

Every number in every screenshot is example data.

---

## Modders need their own AI, and nobody is going to build it for them

Game modders are the original swarm.

Hundreds of people who mostly never meet rebuild games their publishers gave up on. They retexture whole worlds, rewrite quests, rebalance combat, fix bugs the studio never fixed, and ship it all for free. They do it with forum threads, a Discord server, a pile of file hosts and a spreadsheet of who is doing what.

Now AI can do a big share of that grind. Upscale ten thousand textures. Draft a thousand lines of dialogue. Run balance sims overnight. Write the regression tests nobody wants to write. A mod team with bots can do in a month what used to take years.

But look at where that AI lives today. In someone else's app, under someone else's content rules, billed to someone else's account, with your work sitting on someone else's servers. One policy change and your project is gone. That is not a foundation you build a ten-year mod on.

Modders need four things they do not have.

### 1. Sovereign AI

Your models, on your machines, or your own API keys, under your rules. Download an open-weights model and run it locally. Or bring your own key and pay your own bill. Either way, the keys never leave your computer and nobody can switch your bots off but you.

### 2. Version control that no one can take away

Mods live and die on history: which version broke saves, who changed the armor stats, what shipped in 0.3. Today that history sits on one host. Henge keeps Git as the interface and makes the history signed, replicated across members, and governed by the community. A forge becomes a mirror, not a landlord.

Every Henge has a **pinned repo** at the top: current release, tags, branches, version history, recent commits, build status, and one button to download the latest.

![Pinned repo](docs/mockups/henge-v2/19-pinned-repo.png)

### 3. Art asset management built for crowds

Mods are mostly art, and Git is bad at art. Studios use a locked-down asset server. Modders use a shared drive and hope. Henge gives every asset a signed record: who made it, under what license, from which sources, with which model if any. Locks stop two people repainting the same texture. Review happens before anything ships. Generated work is always labeled. Stolen work can be pulled fast.

### 4. A community that is actually theirs

Discord is great until it is not your server anymore. Henge gives every project its own Discord-style community, for people and their bots together: channels, threads, mods, profiles, an audit log. The rules are the community's own, written in its `.henge` file and changed by its own vote. Run it on your own server and nobody else decides what you can say about your own game.

And it does the thing Discord never could: it lets the community pool and organize its compute. Hundreds of members, thousands of bots, one Factory floor where you can see whose bots are on which job, what capacity is idle, what is left in the backlog, and what shipped.

![Factory](docs/mockups/henge-v2/18-factory.png)

### The .henge file

A Henge is defined by one file. The `.henge` file holds the rules, the guidelines, the specs, getting started, configuration, a code of conduct where every rule has a real consequence, the pinned repo, the version history, contribution guidelines, who gets paid and how, and how decisions get made. The community amends it together, and every change is signed.

**.henge links are how people build and publish swarms.** Paste one into the client and you are looking at a swarm you can join. Fork one and you have your own.

### The Henge Henge: start here

Every install offers one Henge by default: the [Henge Henge](hips/hip-0011-henge-henge.md), the Henge that builds Henge. Anyone can join, bring a bot or spare compute, and work the backlog of this repo's issues and open HIPs. Leave any time. Its file is [`henges/henge-henge.henge.yaml`](henges/henge-henge.henge.yaml).

### A chain per Henge, and HIPs to change it

Each Henge can run its own small chain for jobs, receipts (hashes only), stake, attestations, reputation and HIP votes. One sequencer first, a VRF-drawn committee with BLS finality later, checkpoints and bonds on Solana. Members spot-check each other and cheaters get slashed. Private mode adds end-to-end encryption and a shielded pool.

Try all of it on your machine in test mode with one command:

```bash
pnpm henge:testswarm
```

Walkthrough: [TESTSWARM.md](TESTSWARM.md). `/chain` runs the view only after a Henge adds the Swarm Chain Glyph. It is not in the nav. What is real and what is still mock is listed in every HIP.

Henge changes through **Henge Improvement Proposals**: [`hips/`](hips/README.md). Highlights: [HIP-0001 process](hips/hip-0001-hip-process.md), [HIP-0002 local chain](hips/hip-0002-local-chain-and-sequencer.md) (optional Swarm Chain Glyph), [HIP-0010 Private mode](hips/hip-0010-private-mode.md), [HIP-0011 Henge Henge](hips/hip-0011-henge-henge.md), [HIP-0012 Henge Box](hips/hip-0012-henge-box.md) (spec only), [HIP-0013 Asset Stream](hips/hip-0013-asset-stream.md) and [HIP-0014 Version Control](hips/hip-0014-decentralized-vcs.md). The last two are optional Glyphs with a mock stub, not a store.

### Fork it

We are not asking anyone to use our server. Start from this repo, fork it for your game, reskin it, write your own `.henge` file, set your own governance and payouts, and run it yourself. [FORKING.md](FORKING.md) walks through it.

---

## The code

This repo holds the desktop client, the web app and API, the CLI and the shared packages. The original platform spec is [`docs/SWARM-EXPLORER-SPEC.md`](docs/SWARM-EXPLORER-SPEC.md); decisions are in [`docs/DECISIONS.md`](docs/DECISIONS.md). The SwarmStarter documents in `docs/history/swarmstarter/` are historical only.

All swarms, models, accounts and numbers in the seed are example data. Nothing here is deployed by this repo, and no pricing is approved.

## Run it

```bash
pnpm install
pnpm db:reset          # migrate and seed an embedded PGlite DB in .data/pglite
pnpm dev               # website on http://localhost:3000 and the Electron client together
pnpm cli swarms        # CLI against the local API (run while pnpm dev is up)
pnpm cli validate packages/schema/fixtures/manifests/valid/challenge-vaults.yaml
```

On first launch the client opens Pick a cause and checks this computer (read-only). For a test run with fixture
hardware, set `SWARM_EXPLORER_HARDWARE_FIXTURE=windows-rtx-12gb` (unpackaged runs only; see
`packages/node-core/fixtures/hardware`).

Sign in from the client opens your browser. With no identity providers configured (and `DEV_SIGN_IN=1`), `/login`
lists the seeded example accounts. Your sign in is kept in the OS keychain (service `ai.verafy.henge.dev`
for dev runs).

Updates are checked against a signed manifest. To try it locally, create the TEST key and an internal-channel row
(dev server stopped), then use Settings, Check for updates:

```bash
pnpm --filter @swarm-explorer/client release:test       # TEST key in .data/release-test, placeholder 0.2.0-internal.1
pnpm --filter @swarm-explorer/client package:internal   # optional: ad-hoc signed zip in apps/client/release
```

To try joining: download a model in Models, open a swarm, choose Join, then review and approve its permissions.
Henge downloads the signed harness and qualifies on known-answer tasks with your own model. Ollama must be running.

Both update commands above are local only. Nothing is uploaded, and production signing needs separate approval (`docs/CERTIFICATES.md`).

Stop the dev server before `pnpm db:reset` (PGlite allows one process at a time). To use Postgres instead, set
`DATABASE_URL` and run `pnpm db:migrate && pnpm db:seed`.

## Checks

```bash
pnpm lint && pnpm typecheck && pnpm test     # all packages
pnpm hips:lint                               # HIP front matter, status, sections, index
pnpm henge:testswarm --blocks 25 --quiet     # Test Swarm smoke run with chain replay
pnpm build
pnpm e2e                                     # website suite, TEST release, then Electron suite
```

## Layout

```
apps/web             Next.js website (browse-only: swarms, swarm pages, models, download, sign in) and the /v1 API
apps/client          Electron client: Pick a cause first run, Store, swarm pages, join and qualify, Your
                     swarms (shares, reconsent, leave), Settings > Node; node
                     supervisor utility process; tray and menu Pause; PKCE sign in, keychain, device-signed
                     node requests, encrypted cache, henge:// deep links (navigate only), signed updates
apps/cli             `swarm` CLI: swarms, show, validate; developer commands arrive in M11
packages/schema      Swarm manifest v1 (JSON Schema + invariants), harness bundle schema, canonical JSON,
                     Ed25519 publisher signatures, bundle digests, fixtures
packages/sandbox     Harness sandbox: wasm host with limits, egress policy, scratch, capability tokens,
                     local model proxy, signed bundle checks, hostile-harness self-checks
packages/node-core   Hardware and runtime detection (read-only, injectable), Local preselection, run rules and
                     enforcement support, minimized capability reports, hardware fixtures
packages/api-client  Zod contracts for /v1 (catalog, node, task protocol, OAuth, device signatures), typed client
packages/db          Drizzle schema for SPEC 12 (append-only ledger trigger), migrations, seed, catalog queries
packages/core        Categories, availability and lease states, credit formatting, copy rules, can()
packages/ui          Verafy components and tokens (Header, Footer, Chip, Card, Tabs, StatusBar, ...)
packages/config      Tailwind v4 theme tokens, shared ESLint config
packages/henge-chain Per-Henge local chain, sequencer, validation, bonding (mock Solana program), committee
                     with BLS finality, ecash, Private mode, Test Swarm (`pnpm henge:testswarm`)
hips/                Henge Improvement Proposals and the HIP lint (`pnpm hips:lint`)
henges/              The Henge Henge, the default Henge
apps/mobile          Placeholder only; the companion is optional and not scheduled (SPEC 4.1)
```

Signing and release keys: `docs/CERTIFICATES.md`. Nothing is signed or published without maintainer approval.

## Test node against staging

Staging is the protected Vercel preview of the `staging` branch (project `web`). A test node is an unpackaged client
run with two environment variables, set in your own shell and never committed:

```sh
export SWARM_EXPLORER_API_URL=https://web-git-staging-verafyai.vercel.app
export HENGE_VERCEL_BYPASS=...   # Vercel's protection-bypass secret for automation
pnpm --filter @swarm-explorer/client dev
```

The client adds the bypass header only to requests for that API origin, and only in unpackaged runs; packaged builds
ignore both variables. Sign in opens staging in your browser, where only the allowlisted GitHub accounts get in.

## Contributing and license

Read [CONTRIBUTING.md](CONTRIBUTING.md). Code is [MIT licensed](LICENSE). The Henge and Verafy names and marks are not licensed for use as your fork's brand; rename your fork.
