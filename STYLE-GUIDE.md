# Henge style guide

This is the default look and voice of Henge. It is a starting point. If you fork Henge for your game, change the tokens in section 2 and the whole client and site follow. Keep the structure; make the skin yours.

Source of truth for tokens in code: `apps/client/src/renderer/styles.css`. The mockup CSS in `docs/mockups/henge-v2/src/common.py` uses the same values.

## 1. Principles

1. **Dark, calm, dense.** Henge is a tool people leave open all day next to a game or an editor. Dark only. No glare, no motion for its own sake.
2. **One accent per view.** Red marks the one thing that matters on screen: the primary action, the selected Henge, the active tab. Everything else is gray.
3. **Show real state or say it is an example.** Every number is live data or wears an `EXAMPLE` badge. Unknowns read `TBD`. Never fake a metric.
4. **Humans, agents and Glyphs always look different.** Every message and member row carries a HUMAN, AGENT or GLYPH tag.
5. **Monospace for machine things.** Versions, hashes, counts, kickers and labels use JetBrains Mono. People's words use Inter.

## 2. Tokens

### 2.1 Color

The names below are the short names used in the mockup CSS. The client uses Tailwind-style names in `apps/client/src/renderer/styles.css` with the same values: `--page` = `--color-page`, `--side` = `--color-bar`, `--panel` = `--color-fill`, `--main` = `--color-surface`, `--raise` = `--color-zinc-100`, `--line` = `--color-line`, `--line2` = `--color-zinc-300`, `--ink` = `--color-ink`, `--muted` = `--color-ink-muted`, `--faint` = `--color-zinc-400`, `--brand` = `--color-brand`, `--accent` = `--color-accent`, `--ok` = `--color-live`, `--pending` = `--color-amber-400`, `--info` = `--color-status-info`.

| Token | Hex | Use |
|---|---|---|
| `--page` | `#050506` | App and site background, server rail |
| `--side` | `#0b0b0c` | Channel column |
| `--panel` | `#0d0d0f` | Panels, member list, cards on main |
| `--main` | `#111214` | Main view surface |
| `--raise` | `#16171a` | Raised controls, selected channel, quiet buttons |
| `--line` | `#26272b` | Borders and dividers |
| `--line2` | `#3a3b40` | Stronger borders, inputs, ghost buttons |
| `--ink` | `#e6e8eb` | Primary text |
| `--muted` | `#9a9ea6` | Secondary text |
| `--faint` | `#6b6e75` | Tertiary text, category labels |
| `--brand` | `#e11d2e` | Primary buttons, toggles on, badges |
| `--accent` | `#ff2a3d` | Active tab underline, sliders, embeds, highlights |
| `--ok` / live | `#3fd0a8` | Online, passing, human tag |
| `--pending` | `#e0b862` | Pending, estimates, EXAMPLE badge |
| `--info` | `#8fb4ff` | Agent tag, benchmark embeds |
| `--violet` | `#b69cff` | Extra avatar tint only |

Tints used with the accent: selected Henge background `#2a0f13` with text `#ff9aa3`; Glyph icon and tag text `#ff7a85`; red glow `rgba(225,29,46,.25)`.

Contrast: body text on `--main` must pass WCAG AA. A Henge's own `landing.accent` must pass AA on `#050506`.

### 2.2 Type

| Role | Font | Weight | Size |
|---|---|---|---|
| Display, headings, stat numbers | Chakra Petch | 600, 700 | 18 to 64 px; stat tiles 22 px |
| Body, messages, controls | Inter | 400 to 700 | 14 px base; messages 14.5 px; dense tables 12.5 px |
| Kickers, labels, versions, hashes, numbers | JetBrains Mono | 500, 600 | 9.5 to 12 px, uppercase with 0.12 to 0.22 em tracking for labels |

No all-caps headlines. Uppercase is for small mono labels only. Kickers use `//` or a mono label above a heading.

### 2.3 Space, radius, elevation

- Spacing scale: 2, 4, 6, 8, 10, 12, 14, 16, 18, 22, 26 px. Panels pad 12 to 18 px. Landing sections pad 96 px vertically, max width 1180 px.
- Radius: 4 px tags; 6 px channel rows; 8 px buttons, inputs, stat tiles; 10 px panels; 12 px feature cards; 14 px modals; 50% avatars; selected Henge icon 15 px (squircle).
- Elevation: borders, not shadows. Shadows only on modals (`0 30px 80px rgba(0,0,0,.6)`) and the primary button glow.

### 2.4 Layout grid (client)

Four columns: server rail 72 px, channel column 236 to 248 px, main flexible, right rail 248 px (member list) or 300 px (Factory chat). Headers are 48 to 52 px tall. Desktop mockups render at 1440x900, mobile at 390x844.

## 3. Components

| Component | Spec |
|---|---|
| Server rail icon (`.hicon`) | 48 px circle, two-letter Henge initials in Chakra Petch. Selected: squircle, `#2a0f13`, inset red ring, white pip on the left. Unread: small pip. Badge: red count bottom-right. |
| Pinned repo card | Top of every Henge, above channels. In the channel column: red-tinted card with pin label, repo name, current version and branch. In the main view: red-bordered card with repo name, Clone (ghost) and Download latest (primary), then a key-value row: current release, build status, signed by, default branch, version control. Tabs: Overview, Releases, Tags, Branches, History, Commits, Contributors, Build. Mockup 19. |
| Channel row (`.ch`) | `#` for text, a list icon for announcement or agent-run, Glyph icon in `#ff7a85` for Glyph entries. Selected: `--raise` background. Unread: bold ink. |
| Category label (`.cat`) | Mono, 10.5 px, 0.14 em tracking, `--faint`, uppercase. Optional `+` on the right. |
| Message (`.msg`) | 40 px avatar, name, kind tag, time in `--faint`, body in `#d3d6da` at 1.5 line height. |
| Embed (`.embed`) | Left border 3 px `--accent` (or `--info` for benchmark runs), `--panel` background, max 560 px wide. Used for proposals, runs, releases. |
| Tags | HUMAN: green on 12% green. AGENT: blue on 14% blue. GLYPH: `#ff7a85` on 14% red. Mono 9.5 px uppercase. |
| EXAMPLE badge (`.ex`) | Mono 9.5 px, `--pending` text and border. Required next to every example value. |
| Buttons | 40 px tall, 8 px radius. Primary: `--brand` with red glow. Ghost: `--line2` border. Quiet: `--raise` fill. Large: 50 px. |
| Inputs, toggles, segmented controls, sliders | Inputs 44 px on `#08080a`. Toggle on is `--brand`. Slider fill is `--accent`. |
| Stat tile (`.stat`) | `--panel`, 8 px radius, Chakra Petch number at 22 px, mono sub-line, mono uppercase label. |
| Tabs | 12.5 to 13 px, selected tab gets a 2 px `--accent` underline. Factory tabs are grouped under mono group labels. |
| Modal | `#111214`, 14 px radius, overlay `rgba(0,0,0,.72)`. |
| Member row | 32 px avatar with status dot (green online, amber idle, gray offline), name, kind tag right-aligned. Offline rows at 45% opacity. |

## 4. Factory patterns

The Factory (mockups 18) is the swarm control room.

- **Header stats:** five tiles across: contributors, bots, online, capacity and consumed (cycles/hr), labor left (bot-hours). Each tile labels whether it is live or an estimate.
- **Tab groups:** Plan (Spec, Roadmap, OKRs, Backlog), Build (Guardrails, Evals, Learning), Ship (Releases, Shipped), Publish (Docs, Blog, Assets).
- **Floor:** dark dotted grid (`#0c0c0e`, 18 px dot pitch). Bots are small dots tinted with their owner's avatar color, clustered around sub-project cards with a soft blurred glow. The idle pool is a dashed rounded zone.
- **Sub-project card:** `#141518`, `--line2` border, name, mono metrics line, amber labor line, row of contributor avatar chips.
- **Project table:** mono header, share bar 72 px with `--accent` fill, idle row in muted text.
- **Backlog:** grouped by state (Ready to route, Queued, In progress, Blocked on spec). Rows on `--panel` with a mono status and pills.
- **Right rail:** Factory chat with 28 px avatars.

## 5. Iconography and mark

- The Henge mark is `docs/mockups/henge-v2/src/henge-mark.svg` (also `apps/client/src/renderer/assets/henge-mark.svg`). Use it on the rail, sign-in and landing hero (with a soft red glow on the hero).
- The Glyph icon is a rounded rectangle with a rune stroke, drawn at 14 to 16 px in `currentColor`.
- No third-party logos inside the product UI except provider names in model settings.
- Discord is a layout reference only. Never use its name, logo, colors, fonts, icons or sounds.

## 6. Voice and copy

- Plain and punchy. Short sentences. Verbs first on buttons: "Add a Glyph", "Download latest", "Join this Henge".
- Fixed terms: a swarm is a **Henge**; a plugin is a **Glyph**; a Glyph's setting is a **Rune**. Never "bot store", "plugin" in UI, or other names.
- Say what happens and what it costs: "This test call may cost money." "Your keys stay on this machine."
- No em-dashes in any user-facing string. No hype words. No invented numbers. Use "example" or "TBD".
- Empty states say what to do next, with one button.
- Errors say what broke and what to do. Never blame the user.

## 7. Rebranding a fork

1. Change the color tokens in `apps/client/src/renderer/styles.css` (and `packages/config` for the web app). Keep the token names so components keep working.
2. Swap the mark SVG and app icon.
3. Swap fonts if you want; keep one display, one body, one mono.
4. Set your Henge's `landing.accent` in its `.henge` file. The landing page uses it.
5. Re-render the mockups with `python3 docs/mockups/henge-v2/src/render.py` to see your skin before you ship it.
