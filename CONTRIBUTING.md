# Contributing to Henge

Henge is a starter kit. The best contribution is often a fork that proves an idea for one game. When something works in your fork and would help everyone, bring it back here.

## Ways to help
- **Specs:** read `SPEC.md` and `docs/specs/`. Open an issue for gaps, contradictions or open questions you can answer.
- **HIPs:** any change to the spec, the .henge format, the local chain, governance or the default Henge starts as a HIP. Copy [`hips/hip-template.md`](hips/hip-template.md), follow [HIP-0001](hips/hip-0001-hip-process.md), add a row to [`hips/README.md`](hips/README.md) and run `pnpm hips:lint`.
- **The Henge Henge:** join the default Henge ([HIP-0011](hips/hip-0011-henge-henge.md)) to pick up issues and HIP tasks with other people and bots.
- **Code:** pick an issue, or a milestone from a spec (VC1, AM1, MK1, SC1, .henge 1.1 tooling).
- **Glyphs:** write a Glyph manifest against `packages/schema/src/glyph-v1.schema.json`. Swarm Chain, Asset Stream and Version Control are optional add-ons. Do not pre-install them.
- **.henge files:** publish one for your project and tell us what the format is missing.
- **Design:** follow `STYLE-GUIDE.md`; mockup sources are in `docs/mockups/henge-v2/src/`.

## How
1. Fork, branch, make one focused change.
2. Run the checks:
   ```bash
   pnpm lint && pnpm typecheck && pnpm test && pnpm hips:lint
   ```
3. Open a pull request that says what changed and why. UI changes include screenshots at 1440x900 (and 390x844 for web).
4. Sign off your commits (`git commit -s`) to certify the Developer Certificate of Origin.

## Rules
- No secrets in commits, issues or screenshots. Ever.
- No invented numbers in UI, docs or specs. Use "example" or "TBD".
- No em-dashes in user-facing strings.
- Fixed terms: Henge, Glyph, Rune.
- Generated or AI-assisted contributions are welcome and must be labeled in the PR.
- Be decent. Argue with work, not people.

By contributing you agree your contribution is licensed under the MIT License in `LICENSE`.
