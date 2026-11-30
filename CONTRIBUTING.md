# Contributing to Henge

Henge is a starter kit. The best contribution is often a fork that proves an idea for one game. When something works in your fork and would help everyone, bring it back here.

## Ways to help
- **Specs:** read `SPEC.md` and `docs/specs/`. Open an issue for gaps, contradictions or open questions you can answer.
- **Code:** pick an issue, or a milestone from a spec (VC1, AM1, MK1, SC1, .henge 1.1 tooling).
- **Glyphs:** write a Glyph manifest against `docs/specs/henge-v2/glyph.schema.json`.
- **.henge files:** publish one for your project and tell us what the format is missing.
- **Design:** follow `STYLE-GUIDE.md`; mockup sources are in `docs/mockups/henge-v2/src/`.

## How
1. Fork, branch, make one focused change.
2. Run the checks:
   ```bash
   pnpm lint && pnpm typecheck && pnpm test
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
