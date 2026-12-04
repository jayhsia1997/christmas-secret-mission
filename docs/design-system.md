---
name: "Winterberry & Evergreen"
description: "Crisp, festive party-game design system for Secret Mission Christmas — light-only Compact Crisp tokens for mobile-first play with a responsive Host Live Dashboard."
---

# Winterberry & Evergreen

Canonical design system for **Secret Mission Christmas**. Runtime CSS variables in `src/index.css` are the source of truth for tokens; this doc is the human-readable contract. Stitch HTML under `docs/design/stitch/` is the visual and interaction baseline for the UI redesign, including page composition, hierarchy, cards, spacing, page headers, and bottom navigation or action bars. Departures require an explicit reason, such as adapting a mock to existing gameplay or a different viewport. When a mock conflicts with `CONTEXT.md` or a gameplay ADR, the domain decision wins.

## Redesign decisions (2026-12-03)

- Redesign all UI surfaces around the Stitch baseline; applying its colors and typography alone is insufficient.
- Preserve the existing global App Header. Place Stitch-style page headers beneath it rather than replacing it.
- Keep only the global App Header sticky at the top; page-local headers scroll with content. Fix contextual bottom navigation or primary action bars to the bottom, with enough content clearance to avoid overlap.
- Preserve existing gameplay and functionality; changes cover presentation and interaction. Mock-only features, including Host-judged Accusations, Mission Bank editing, broadcasts, and a Player notification center, are not additions to scope.
- Prioritize mobile fidelity for Player screens. Design Host screens for both mobile and desktop, adapting Stitch's visual language to desktop layouts.
- During In Progress, separate Player missions and Accusations into screens with bottom navigation: secret missions, accuse a Player, and reveal/results. Before Reveal, the reveal/results destination shows a waiting state without revealing holders or final rankings.
- Each of the three secret Mission cards starts concealed and can be revealed or concealed independently. Keep Difficulty and Submission status visible outside the concealed text. Conceal all cards on page navigation or when the browser document becomes hidden (for example, switching browser tabs or moving to another app); returning to the Web App requires revealing them again. This is a Web App interaction, not a native app lifecycle feature.
- On mobile, Host Live Dashboard uses tabbed work areas for pending Submissions, Players/Scores, read-only Mission Catalog, and Host-only Activity Log. Score adjustment starts from the Player card; pause/resume and end controls use the fixed bottom action bar. Desktop presents Players | Submissions | Catalog columns with the Activity Log full-width below.
- Before sending an Accusation, show a confirmation dialog with the selected Player, Mission text, success/failure Score deltas, and remaining Accusations. After submission, show the automatic outcome and the Player's Accusation history on the same screen.
- Follow authoritative Game phase changes automatically: Lobby to missions, In Progress to Reveal, and Reveal to Results. Close unsubmitted forms and confirmation dialogs on phase changes. Pause keeps the current screen visible, displays a pause notice, and disables submission actions.
- Redesign Home in the same visual language with the event title, a short introduction, a primary join action, a secondary Host action, and a Rules link. Preserve the Game Code to nickname/avatar to Lobby join sequence without adding steps.
- Validate three interactive representative screens against Stitch before expanding the redesign to all screens: Player missions, Host Live Dashboard, and join/Lobby. Review both supported languages and important UI states.
- These are agreed design constraints, not evidence of implemented or visually accepted screens. The owner requested spec publication after confirming the design decisions; representative prototype work and visual acceptance remain pending.

## Stitch screen mapping

Paths below are relative to `docs/design/stitch/`. Reference markup describes design intent; its sample data, scripts, and unsupported features do not override the product rules.

| Reference           | Redesign surface                       | Required adaptation                                                                                                        |
| ------------------- | -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `_1/code.html`      | Player join and Lobby                  | Preserve the existing sequential join flow and preset avatars.                                                             |
| `_2/code.html`      | Player secret missions and Submissions | Render three independently concealed Mission cards; use existing Difficulty, Score, and Submission rules; omit broadcasts. |
| `_3/code.html`      | Player Accusations                     | Use automatic adjudication and configured rewards/limit; add the agreed confirmation step.                                 |
| `_4/code.html`      | Host Live Dashboard                    | Review Submissions only; display Accusation outcomes without Host adjudication; adapt to three work areas.                 |
| `_5/code.html`      | Reveal and Results                     | Preserve separate authoritative phases, reveal visibility, leaderboard rules, and configured Prizes.                       |
| `_6/code.html`      | Read-only Mission Catalog              | Reuse the list treatment without Mission Bank creation/editing controls.                                                   |
| `_7/code.html`      | Host Players and Scores                | Preserve existing Player management and manual Score adjustment; omit broadcasts.                                          |
| `_8/code.html`      | Rules                                  | Reuse the rules presentation; omit the notification center.                                                                |
| `_9/code.html`      | Host Setup                             | Preserve existing configuration fields and rules, including Accusation Rewards and Limit.                                  |
| `qr_code/code.html` | Host invitation and Lobby              | Use existing Game Code, QR join link, Player list, and phase controls.                                                     |

Owner review notes and intentional deviations for each representative prototype live in `docs/design/prototype-review.md`.

## Icons

Use **Material Symbols Outlined** (as in the Stitch screens) through the `Icon` component. `index.html` loads a subset via `icon_names`, which must stay alphabetical; add every new symbol there or it renders as plain text. Icons are decorative (`aria-hidden`), so pair each with visible text or an accessible label.

Home and Host Email Link authentication have no dedicated screen in this export. Extend the same tokens, card treatments, typography, and action hierarchy to these surfaces while preserving their existing functions.

The product is **light-only**. Do not ship a dark theme.

## Overview

The aesthetic balances festive warmth with crisp, high-legibility utility so players can discreetly check secret missions under dim party lighting and hosts can verify submissions in seconds. The style is **Compact Crisp**: cool-tinted mist ground (`surface` `#F6F8F7`), pure white cards (`surface-container-lowest`), deep evergreen (`#14532D`) as the authoritative primary, warm amber-gold (`#D97706` / secondary `#904D00`) for rewards and urgency, and winterberry crimson (`#75333E` / `#BA1A1A`) reserved for accusations and alerts.

## Colors (light only)

- **Primary (Evergreen):** Primary actions, active states, Host control chrome.
- **Secondary (Amber Gold):** Scores, difficulty tiers, countdowns, award moments.
- **Tertiary (Winterberry):** Secret mission emphasis, accusations, high-stakes alerts.
- **Status (`success`, `warning`, `error`):** Mission approval, pending review, failed accusations / system errors.

```yaml
colors:
  accent: "#D97706"
  success: "#14532D"
  warning: "#B56100"
  primary: "#14532D"
  on-primary: "#FFFFFF"
  primary-container: "#DCEFE1"
  on-primary-container: "#003B1B"
  secondary: "#904D00"
  on-secondary: "#FFFFFF"
  secondary-container: "#FFEDE3"
  on-secondary-container: "#4D2600"
  tertiary: "#75333E"
  on-tertiary: "#FFFFFF"
  tertiary-container: "#FFD9DC"
  on-tertiary-container: "#3C0613"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
  error-container: "#FFDAD6"
  on-error-container: "#690005"
  surface: "#F6F8F7"
  surface-container-lowest: "#FFFFFF"
  surface-container-low: "#EFF2F0"
  surface-container: "#E6EAE8"
  surface-container-high: "#DCE5DA"
  on-surface: "#191C1C"
  on-surface-variant: "#404941"
  outline: "#717970"
  outline-variant: "#C0C9BE"
  inverse-surface: "#2E3131"
  inverse-on-surface: "#EFF1F0"
```

## Typography

**Playfair Display** for event titles and reveal headers. **DM Sans** for UI copy and mission text, with **Noto Sans TC** as Traditional Chinese fallback. **IBM Plex Mono** for Game Codes, countdowns, and tabular scores (`tabular-nums`).

```yaml
typography:
  display-lg:
    fontFamily: "Playfair Display"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Playfair Display"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Playfair Display"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.2px
  headline-md:
    fontFamily: "DM Sans"
    fontSize: 20px
    fontWeight: 700
    lineHeight: 26px
    letterSpacing: -0.1px
  title-md:
    fontFamily: "DM Sans"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 22px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
  label-lg:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 600
    lineHeight: 18px
    letterSpacing: 0.1px
  label-sm:
    fontFamily: "DM Sans"
    fontSize: 12px
    fontWeight: 600
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-lg:
    fontFamily: "IBM Plex Mono"
    fontSize: 22px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 1px
  mono-sm:
    fontFamily: "IBM Plex Mono"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
    letterSpacing: 0.3px
```

## Layout & spacing

Mobile-first (`390px` reference) single-column fluid grid: `16px` page margins, `12px`–`16px` vertical rhythm, `4px` base step.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 24px
  section: 32px
  page-margin: 16px
```

## Elevation, shape, motion

Hierarchy uses tonal surface stepping plus `1px` hairline borders (`outline-variant`). Avoid heavy drop shadows; reserve subtle shadow only for floating docks or active mission cards.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px

motion:
  state-change: { duration: 100ms, timingFunction: ease-out }
  card-flip: { duration: 220ms, timingFunction: cubic-bezier(0.2, 0, 0, 1) }
  sheet-enter: { duration: 240ms, timingFunction: cubic-bezier(0.2, 0, 0, 1) }
```

## App Header (global chrome)

The existing App Header stays as global chrome for every route:

- **Brand** (links Home)
- **Language toggle** (zh-Hant / en)
- **Nav**: Home, Rules, Host, Player

Restyle it to Winterberry light surfaces: white/mist bar, hairline `outline-variant` bottom border, Playfair brand, DM Sans nav labels, evergreen active/hover. Keep the current navigation structure (mobile menu toggle + desktop inline nav). Stitch page-local headers sit below this global header; they do not replace it.

## Stacked status bars

Page-level phase status (Game Code, live timer, pause, phase label) **stacks beneath** the App Header — it is not merged into the global header. Page-local status bars scroll with the content; only the global App Header remains sticky at the top so brand and language stay reachable without keeping two top bars pinned.

## Host Live Dashboard (`lg+`)

Host Live Dashboard is one responsive experience, not a separate desktop product:

- **Below `lg`:** tabs for pending Submissions / Players and Scores / read-only Mission Catalog / Activity Log, with pause/resume and end controls in a fixed bottom action bar
- **`lg+`:** three equal-height columns — Players and Scores | pending Submissions | read-only Mission Catalog — with the Host-only Activity Log full-width below

Stitch mobile mocks that invent Host Accusation judgment or Mission Bank CRUD stay reference-only; domain rules in `CONTEXT.md` / ADRs win. Owner-accepted layout notes live in `docs/design/prototype-review.md`.

## Voice

Playful, conspiratorial, crystal clear — natural Traditional Chinese with concise English terms (`Game Code`, `MVP`, `Host`) where familiar. Action labels name the outcome. Numbers and timers use `IBM Plex Mono` + `tabular-nums`.
