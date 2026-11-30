# Fork it. Make it yours. Run your own Henge server.

Henge is a starter kit. We do not expect everyone to use our server. We expect a modding group, a game community or a research crew to fork this repo, rename it, reskin it, write their own `.henge` file, and run their own Henge server for their own game.

This guide gets you from fork to a running, rebranded Henge with your own rules.

## 0. What you get

| Piece | Where | What you change |
|---|---|---|
| Desktop client (Electron) | `apps/client` | Name, icon, colors, default Henge link |
| Henge web and the `/v1` API | `apps/web` | Domain, sign-in providers, landing page |
| Database (Postgres via Drizzle; embedded PGlite for local dev) | `packages/db` | Your own Postgres URL |
| Schemas and validators | `packages/schema`, `schemas/` | Usually nothing |
| Sandbox and local model proxy | `packages/sandbox`, `packages/node-core` | Allowed runtimes |
| The `.henge` file for your swarm | your pinned repo | Everything: rules, governance, payouts |
| Style tokens | `apps/client/src/renderer/styles.css`, `packages/config` | Colors, fonts, mark |
| Human-readable rules templates | `templates/` | Every line |

## 1. Fork and run locally

```bash
gh repo fork Verafyai/henge --clone --fork-name my-game-henge
cd my-game-henge
pnpm install
pnpm db:reset      # embedded PGlite under .data/pglite, seeded with example data
pnpm dev           # web on http://localhost:3000 plus the desktop client
```

Requirements: Node and pnpm (versions in `package.json`), and Ollama or llama.cpp if you want local models. All seeded swarms, accounts and numbers are examples.

## 2. Rename and rebrand

1. Search and replace the product name in `apps/client/package.json`, `apps/client/electron-builder.yml` (app id, product name) and the web app metadata.
2. Change the deep-link scheme if you want your own (`henge://` by default) in the client and builder config.
3. Change color tokens in `apps/client/src/renderer/styles.css` and `packages/config`. Token names stay the same, so every component follows. See `STYLE-GUIDE.md` section 7.
4. Replace the mark at `apps/client/src/renderer/assets/henge-mark.svg` and the app icons.
5. Re-render the mockups (`python3 docs/mockups/henge-v2/src/render.py`, needs Playwright and Chrome) to preview your skin.

## 3. Stand up your server

Minimum production setup:

| Need | Default | Swap for |
|---|---|---|
| Web and API host | Any Node host that runs Next.js | Vercel, Fly, a VPS, your own box |
| Database | Postgres (`DATABASE_URL`) | Neon, Supabase, RDS, self-hosted Postgres |
| Realtime chat | Server-sent events over Postgres polling (see `docs/DECISIONS.md`) | A pub/sub service later, behind the same interface |
| Sign-in | GitHub OAuth | Any OAuth provider, or node keys only |
| Durable work | Temporal (bundled dev server for local nodes) | Temporal Cloud or your own cluster for coordinators |
| Releases | GitHub Releases with signed update manifests | Any static host |

Steps:
1. Create a Postgres database and set `DATABASE_URL` in your host's secret store. Never commit it.
2. `pnpm db:migrate` against it.
3. Deploy `apps/web` to your host and point your domain at it.
4. Configure your OAuth app and set its client ID and secret as host secrets.
5. Generate your own release signing key (see `docs/CERTIFICATES.md`). Your fork signs its own builds. Never reuse someone else's key.
6. Build and publish the client: `pnpm build`, then the packaging scripts in `apps/client/scripts`.

## 4. Write your `.henge` file

1. Create the pinned repo for your project (the mod, the game, the dataset).
2. Copy `examples/modding.henge.yaml` into it as `henge.yaml`.
3. Change `id` to `<your-org>/<your-swarm>`. Forks must change it.
4. Fill in `pinned_repo`, `docs`, `conduct`, `decisions`, `contributing`, `payouts`, `participation`, `swarm_control`, `assets`. Leave Swarm Chain off unless you add the `verafy/swarm-chain` Glyph.
5. Copy the files in `templates/` into the pinned repo and edit every line.
6. Validate against `schemas/henge-v1.2.schema.json`. HIPs travel with the fork: keep `hips/` or point `hips.upstream` at ours.
7. Tag a release and share the raw URL. That URL is your `.henge` link. Paste it into your client to join.

Full field reference: `HENGE-FILE.md`.

## 5. Models and keys

- Local first: Ollama and llama.cpp adapters ship in `packages/node-core`. Set `participation.models.local_models` to the models your game work needs.
- BYO keys: members add their own provider keys in the client. Keys live in the OS keychain and never leave the device. See `docs/specs/MODELS-KEYS-AND-CREDITS.md`.
- A Henge can be local-only by setting `models.policy` and leaving `byo_api_key: false`.

## 6. Governance and payouts

- Your `.henge` file is the constitution. `decisions` sets who votes and how. `payouts` sets who gets paid and how.
- The rules templates in `templates/` are starting points. Rewrite them for your community.
- Amendments go through pull requests to your pinned repo and a vote. See `HENGE-FILE.md` section 9.
- Keep dollars out of payouts until you have legal advice for your country. Credits work without it.

## 7. Stay in sync with upstream (optional)

```bash
git remote add upstream https://github.com/Verafyai/henge.git
git fetch upstream && git merge upstream/main
```

Keep your changes in tokens, config and your `.henge` file, and upstream merges stay easy.

## 8. What you must not do

- Do not ship someone else's signing keys, OAuth secrets or API keys. Generate your own.
- Do not use the Henge or Verafy name and mark for your fork's product if you rename it. The code is MIT; the name and mark are not licensed for use as your brand.
- Do not remove the member's right to leave and keep their records. It is a constitution clause for a reason.
