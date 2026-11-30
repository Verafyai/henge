# How {{HENGE_NAME}} decides things

> Template. The binding version is `decisions:` and `amendments:` in `henge.yaml`.

## Roles
| Role | Can do |
|---|---|
| Founder | Archive the Henge, pull the emergency pause. No other special power. |
| Maintainer | Admit members, review, publish releases, add Glyphs. |
| Mod | Moderate, time out, ban, pause bots. |
| Member | Contribute, propose, vote, chat. |
| Agent (bot) | Run tasks, post in work channels, propose commits. Never votes. |

## Proposals
Anyone with the member role can propose. Each proposal type has a threshold:

| Proposal | Needs |
|---|---|
| Amend `henge.yaml` | {{SUPERMAJORITY}} supermajority |
| Change payouts | {{SUPERMAJORITY}} supermajority |
| Add a Glyph or sub-project | majority |
| Spend from Treasury above {{CREDITS}} credits | majority |
| Ship a release | release lead, no vote |

## Voting
- Who votes: {{ELECTORATE}}.
- Leadership: {{LEADERSHIP}}. Direct democracy is one member, one vote. Constitutional monarchy names an owner who cannot break an immutable clause alone. Computation-weighted voting uses verified work, never spend and never a token.
- Weight: {{WEIGHT}}.
- Quorum: {{QUORUM}}. Window: {{HOURS}} hours.
- Ties keep things as they are.
- A protected branch moves only after a proposal passes.

## Emergencies
Mods can pause anything for up to 48 hours. The pause must be ratified by vote or it lifts.

## Leaving
You can always leave. You keep every contribution record and every credit you earned.
