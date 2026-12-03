---
name: "Winterberry & Evergreen"
description: "Crisp, festive party-game design system for Secret Mission Christmas, pairing deep evergreen and warm amber-gold with tactile 1px-bordered cards for mobile-only play."
---

## Overview

Winterberry & Evergreen is designed for **Secret Mission Christmas**, a live mobile-only social deduction party game. The aesthetic balances festive warmth with crisp, high-legibility utility so players can discreetly check secret missions under dim party lighting and hosts can verify submissions in seconds. The style is **Compact Crisp**: clean off-white surfaces (`#F8FAF9`), deep evergreen (`#14532D`) as the authoritative primary anchor, warm amber-gold (`#D97706`) for festive rewards and urgency, and winterberry crimson (`#75333E` / `#BA1A1A`) reserved for accusations and alerts.

## Colors

The palette pairs an evergreen primary with an amber-gold secondary and winterberry tertiary. Surfaces step subtly from pure white cards (`surface-container-lowest`) over a cool-tinted mist ground (`surface`) so structure reads clearly through 1px hairline borders rather than heavy shadows.

- **Primary (Evergreen):** Anchors primary actions, active states, and the host control bar.
- **Secondary (Amber Gold):** Highlights scores, difficulty tiers, countdowns, and award moments.
- **Tertiary (Winterberry):** Signals secret mission reveals, accusations, and high-stakes alerts.
- **Status (`success`, `warning`, `error`):** Communicates mission approval, pending review, and failed accusations.

```yaml
colors:
  accent: "#D97706"
  success: "#14532D"
  warning: "#B56100"
  light:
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
  dark:
    primary: "#96D5A3"
    on-primary: "#00391A"
    primary-container: "#14532D"
    on-primary-container: "#B1F2BE"
    secondary: "#FFB77D"
    on-secondary: "#4D2600"
    secondary-container: "#6E3900"
    on-secondary-container: "#FFDCC3"
    tertiary: "#FFB2BB"
    on-tertiary: "#571C27"
    tertiary-container: "#75333E"
    on-tertiary-container: "#FFD9DC"
    error: "#FFB4AB"
    on-error: "#690005"
    error-container: "#93000A"
    on-error-container: "#FFDAD6"
    surface: "#111414"
    surface-container-lowest: "#0B0F0F"
    surface-container-low: "#191C1C"
    surface-container: "#1D2020"
    surface-container-high: "#272B2A"
    on-surface: "#E1E3E2"
    on-surface-variant: "#C0C9BE"
    outline: "#8A9389"
    outline-variant: "#404941"
    inverse-surface: "#E1E3E2"
    inverse-on-surface: "#2E3131"
```

## Typography

A three-family pairing gives party moments warmth without sacrificing mobile scan speed. **Playfair Display** brings classic invitation elegance to event titles and final reveal headers. **DM Sans** handles all UI copy, mission descriptions, and Traditional Chinese fallback (`Noto Sans TC` via system/browser fallback) with clean proportions. **IBM Plex Mono** renders game codes, countdown timers, and tabular scores.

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
    letterSpacing: 0px
  body-md:
    fontFamily: "DM Sans"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 21px
    letterSpacing: 0px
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

## Layout & Spacing

Mobile-Only (`390px` viewport) using a single-column **Fluid Grid** with `16px` page margins and `12px`–`16px` vertical rhythm. Built on a strict `4px` base step. Sticky top status bars (game code + live timer) and sticky bottom navigation bars leave generous breathing room for one-handed thumb reach.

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

## Elevation & Depth

**Low-contrast outlines (Compact Crisp):** Hierarchy relies on tonal surface stepping (`surface` → `surface-container-lowest`) paired with crisp `1px` hairline borders (`outline-variant`). Avoid heavy drop shadows; reserve subtle `shadow-sm` only for floating bottom docks or active mission cards.

## Shapes

Compact and crisp geometry: `12px` (`md`) for mission and player cards, `8px` (`DEFAULT`) for buttons and inputs, `4px` (`sm`) for difficulty/status tags, and `9999px` (`full`) for player avatars and live indicator pills.

```yaml
rounded:
  sm: 4px
  DEFAULT: 8px
  md: 12px
  lg: 16px
  full: 9999px
```

## Motion & Micro-interaction

Fast, tactile feedback suited for live party play. Button presses and tab switches resolve in `100ms`; secret mission card flips and modal sheets decelerate smoothly in `220ms`. Nothing loops purely for decoration.

```yaml
motion:
  state-change:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-out
  card-flip:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  sheet-enter:
    duration: 240ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Playful, conspiratorial, and crystal clear — like a sharp party host whispering a secret dare. Written in natural Traditional Chinese (繁體中文) with concise English terms (`Game Code`, `MVP`, `Host`) where familiar.
- **Button and action labels:** Action-oriented verbs naming the exact outcome (e.g., `加入派對`, `長按查看秘密任務`, `回報任務完成`, `提出指控`, `核准得分`).
- **Numbers & timers:** Always use `tabular-nums` in `IBM Plex Mono` for countdowns (`24:18`), room codes (`XMAS-26`), and point values (`+150 pt`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Chip** → `@components/chip.html` — `chip-action`, `chip-input`, `chip-with-icon`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
