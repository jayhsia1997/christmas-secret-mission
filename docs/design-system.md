---
name: "Winterberry & Evergreen"
description: "Crisp, festive party-game design system for Secret Mission Christmas — light-only Compact Crisp tokens for mobile-first play with a responsive Host Live Dashboard."
---

# Winterberry & Evergreen

Canonical design system for **Secret Mission Christmas**. Runtime CSS variables in `src/index.css` are the source of truth for tokens; this doc is the human-readable contract. Stitch HTML under `temp/` is **reference-only** — when a mock conflicts with `CONTEXT.md` or an ADR, the domain decision wins.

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

Restyle it to Winterberry light surfaces: white/mist bar, hairline `outline-variant` bottom border, Playfair brand, DM Sans nav labels, evergreen active/hover. Keep the current navigation structure (mobile menu toggle + desktop inline nav). Do not replace it with Stitch page-local headers.

## Stacked status bars

Page-level phase status (Game Code, live timer, pause, phase label) **stacks beneath** the App Header — it is not merged into the global header. Sticky page status bars should sit under the sticky App Header (`z-index` below header) so brand + language stay reachable during In Progress.

## Host Live Dashboard (`lg+`)

Host Live Dashboard is one responsive experience, not a separate desktop product:

- **Below `lg`:** tabs for Submission queue / Activity Log / Scores + controls
- **`lg+`:** three columns — queue | Activity Log | Scores + controls; the right pane can secondary-tab to a read-only Mission Catalog

Stitch mobile mocks that invent Host Accusation judgment or Mission Bank CRUD stay reference-only; domain rules in `CONTEXT.md` / ADRs win.

## Voice

Playful, conspiratorial, crystal clear — natural Traditional Chinese with concise English terms (`Game Code`, `MVP`, `Host`) where familiar. Action labels name the outcome. Numbers and timers use `IBM Plex Mono` + `tabular-nums`.
