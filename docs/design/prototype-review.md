# Representative prototype review

Review record for the three representative experiences (#33). Automated tests are not visual acceptance; the owner records acceptance in #37.

## How to preview

```sh
pnpm run preview:fixture
```

Open the printed URL (for example `http://localhost:5173/player`). This runs the real Web App shell, routing, and global App Header on reproducible in-memory data. It never contacts Firebase: fixture mode reads no `.env` files.

The dashed **Fixture** button (bottom left) opens developer controls:

| Control                             | Use it to show                                                         |
| ----------------------------------- | ---------------------------------------------------------------------- |
| Phase of `XMAS26`                   | Host starting the Game (Lobby → In Progress), Reveal, Results          |
| Paused                              | Paused In Progress notice and disabled submission actions              |
| Game Code lookup: hold / fail       | Loading ("Checking Game Code…") and lookup error                       |
| Join command: hold / fail           | Busy join/switch-Player buttons and join/switch errors                 |
| Submission command: hold / fail     | Busy submit button ("Submitting…") and submission error                |
| Host auth state                     | Signed in, signed out, loading, or unconfigured Host auth states       |
| Host auth: hold / fail              | Busy Host Email Link send/complete and auth error recovery             |
| Host dashboard load: hold / fail    | Host loading status ("Loading your Game…") and load error              |
| Host dashboard command: hold / fail | Busy Host action buttons ("Approving…", etc.) and command error        |
| Release held requests               | Finish a held lookup, join, submission, or Host command                |
| Approve / Reject pending Submission | Host approving (+points) or rejecting (retryable) a Submission         |
| Void / Restore Hard Mission         | Voided Mission state (caught by an Accusation)                         |
| Mixed Mission states                | One-click approved + rejected + voided cards for visual review         |
| Clear / Add Host pending Submission | Empty queue or re-populated pending Submissions on `/host`             |
| Jump to In Progress (missions)      | Open `XMAS26` directly in In Progress as Kevin Wu                      |
| Add Player / Remove other Players   | Long or empty Lobby                                                    |
| Remove my seat / Reissue my seat    | Host kicking or reissuing this device's seat in Lobby or In Progress   |
| Open as new device                  | A different device (new anonymous identity)                            |
| Reset fixture                       | Start over                                                             |
| Host Live Dashboard · `LATE42`      | Open `/host` directly in a populated In Progress Host dashboard        |
| Jump to Host Setup                  | Open `/host` on a fresh Setup Game (`SETUP1`) for configuration        |
| Jump to Host Lobby                  | Open `/host` on the populated Lobby Game (`XMAS26`)                    |
| Jump to Host Dashboard              | Restore Host active Game to `LATE42` In Progress                       |
| Host Email Link return              | Open `/host?hostSignInLink=1` to verify auto-complete or email confirm |
| QR link · Lobby / In Progress       | QR join links for `XMAS26` (open Lobby) and `LATE42` (not joinable)    |

Fixture data: `XMAS26` is in Lobby with four Players (Ruby Lin's seat is open to reclaim); `LATE42` is In Progress with four Players, 12 bilingual Missions, two pending Submissions, five approved Submissions, two automatically resolved Accusations, and a chronological Activity Log for `/host`. Any other code is "not found". Use the global header's language toggle for 繁體中文 / English. Fixture state lives in the tab's `sessionStorage`, so reloading keeps your seat (same-device rejoin).

Browser tests for the same journeys: `pnpm run test:e2e` (`e2e/public-and-host-auth.spec.ts`, `e2e/player-join.spec.ts`, `e2e/host-setup-lobby.spec.ts`, `e2e/player-missions.spec.ts`, `e2e/player-accusations.spec.ts`, `e2e/host-dashboard.spec.ts`, `e2e/reveal-results.spec.ts`, and the cross-role `e2e/cross-role-journey.spec.ts`).

## Player join and Lobby (#34 / #39) — Stitch `_1`

Status: connected integration complete on the owner-accepted Stitch design direction (#37 accepted; #39 verified).

States verified in both languages on a phone-sized window (`390×844`): Game Code entry, invalid code, lookup error & same-code retry, not-joinable code, checking (loading), nickname/20 Christmas preset avatars, joining (busy), join error, taken nickname, reclaiming an open seat, Lobby with Players, empty Lobby, long nickname, rules sheet, switch-Player ("Not you? Join as another Player") busy/error/success, removed and reissued seat recovery in Lobby and In Progress, same-device reload, and Host start into In Progress.

Mobile visual verification (`390×844`, English and 繁體中文):

- Retained sticky global App Header sits above the scrolling page-local header (`celebration` chip, Playfair/Noto Serif title, help `?` button, and 2-step indicator) with no double-pinned chrome or clipped controls.
- Game Code card, verified-code profile card (20 circular Christmas avatars in a 4×5 grid with single evergreen selection ring), and 2-column Lobby roster wrap cleanly in both locales with no horizontal overflow.
- Footer rejoin hint and switch-Player action clear the page bottom cleanly without overlapping content.

Intentional deviations from Stitch:

| Stitch                                            | Implementation                                                                             | Reason                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| No global header; page starts with the event chip | Real global App Header above a scrolling page header                                       | Owner decision: keep the global header; only it stays sticky                                            |
| `h1` is the product name                          | `h1` is "Join the party" / 「加入派對」                                                    | The global header already shows the product name                                                        |
| Chip shows an event date ("12/13 …")              | Chip shows "Christmas Secret Mission Night"                                                | The Game has no event date                                                                              |
| Clickable Join / Lobby tabs                       | Non-interactive step indicator (`aria-current="step"`)                                     | The Lobby exists only after joining; tabs would add a step or allow skipping one                        |
| One form with Game Code, nickname, and badge      | Game Code first; after it is verified, the same card shows the code + nickname + badge     | Existing sequence (code → nickname/avatar → Lobby) must stay; the Game must be found before seat checks |
| "Scan to fill" button beside the code             | "Code verified" chip; hint that the QR link fills the code                                 | No in-app camera scanning exists; the QR link already carries the code                                  |
| Four badges                                       | Twenty Christmas preset avatars in a 4×5 grid                                              | Existing preset avatars (#56)                                                                           |
| Initials in Lobby circles                         | Avatar icon in a tonal circle; own seat filled evergreen                                   | Avatars are the Player's chosen identity                                                                |
| "Ready" status per Player                         | "Joined" / "Seat open to reclaim" / "That's you"                                           | There is no ready state; reclaimable seats are an existing rule                                         |
| Shows five Players and "+7 others"                | Shows every Player                                                                         | Players look for friends by name; parties are small                                                     |
| Rules sheet at the page bottom, hard-coded points | Rules sheet opens under the header with the Game's configured Accusation Rewards and Limit | Configured values are authoritative; keeps the sheet visible when opened                                |
| Footer: "reload restores connection" + version    | Footer: same-device rejoin hint + "Not you? Join as another Player"                        | Existing switch-Player control; no version string in the product                                        |
| Not shown                                         | Empty Lobby message, loading/busy/error, and removed/reissued seat states                  | Required states                                                                                         |

Known limits:

- The Lobby no longer shows the frozen rules card; the same values are in the help (?) sheet, and the Lobby banner says Missions appear when the Host starts.
- Join errors from the backend (for example "Nickname is already taken") are shown as the backend's English message, as before.

## Player concealed missions (#35 / #40) — Stitch `_2`

Status: connected integration complete on the owner-accepted Stitch design direction (#37 accepted; #40 verified).

States verified in both languages on a phone-sized window (`390×844`): three concealed Mission cards (Easy / Medium / Hard) with visible Difficulty, points, and status; independent reveal and manual conceal; conceal-all on bottom-nav switch, route navigation, and browser document visibility loss; eligible Submission, busy ("Submitting…"), pending, approved (+Score update), rejected + failed/successful retry, voided, submission error & destination-switch error reset, paused Game across Missions and Accusations, long bilingual Mission text, fixed bottom-nav clearance in both locales, Accusations destination (redesigned under #41), Reveal/Results waiting state before Reveal, and authoritative Reveal/Results transitions.

Intentional deviations from Stitch:

| Stitch                                                    | Prototype                                                                          | Reason                                                                                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| Sticky page header (`Kevin Wu` + timer + notifications)   | Real sticky global App Header above a scrolling Stitch page header                 | Owner decision: keep the global header; only it stays sticky so stacked headers do not crowd mobile          |
| Notifications bell button (`notifications`)               | Rules/help button (`help`) opening `PlayerRulesSheet`                              | No Player notification center exists in the product (`CONTEXT.md`)                                           |
| Initials circle (`KW`) in page header                     | `PresetAvatar` (emphasized evergreen) matching join/Lobby                          | Keeps the Player's chosen preset badge consistent from Lobby into In Progress                                |
| Host broadcast banner (`Host 廣播…`)                      | Omitted; replaced only by the conditional Paused banner when `game.paused` is true | Broadcasts are mock-only and out of scope (`CONTEXT.md`)                                                     |
| One concealed card + separate "Mission progress log" card | Three independently concealed Mission cards (Easy 10 / Medium 20 / Hard 30)        | Existing gameplay assigns three Missions per Player; every card keeps Difficulty, points, and status visible |
| Sample points `+150 pt` and `1 / 2 進行中`                | Actual Mission points (`+10` / `+20` / `+30 pt`) and `{{completed}} / 3 approved`  | Product scoring rules are authoritative                                                                      |
| Mission title + separate detail paragraph                 | Single bilingual Mission description (`description_en` / `description_zh`)         | Mission Bank entries have one description string per locale; no schema change                                |
| Clickable `<div role="button">` cover                     | Dedicated "Reveal Mission" button inside the concealed cover                       | Avoids nested interactive controls and improves keyboard/screen-reader accessibility                         |
| Bottom nav links to static HTML files                     | In-page destinations (`Missions`, `Accuse`, `Reveal`) with `aria-current="page"`   | Keeps Player In Progress on `/player` under the authoritative phase router                                   |
| Reveal/Results link opens leaderboard directly            | Before Reveal, the Reveal destination shows an informational waiting state only    | Existing visibility rules forbid disclosing Mission holders or final rankings before Reveal                  |
| Not shown                                                 | Rejected/retry, voided, busy, error, and paused states                             | Required existing gameplay states                                                                            |

Known limits:

- Visibility-loss conceal uses browser `document.visibilitychange` (`hidden`) and `window.pagehide`; it is a visual privacy interaction, not screenshot prevention.

## Host Live Dashboard (#36 / #43) — Stitch `_4`, `_6`, `_7`

Status: connected integration complete on the owner-accepted Stitch design direction (#37 accepted; #43 verified). Browser seam coverage is in `e2e/host-dashboard.spec.ts`.

How to preview: run `pnpm run preview:fixture` and open `/host` (or click **Host Live Dashboard · LATE42** / **Jump to Host Dashboard** inside the Fixture panel). Review at mobile (`390×844`) and desktop (`1280×800`) widths in both 繁體中文 and English.

States verified in both languages: populated queue (2 pending Submissions, 5 approved, 4 Players), empty queue after approve/reject, automatic Accusation outcomes in the Host-only Activity Log without judgment controls, Player-card Score adjustment (`−` / `+` / direct numeric input), read-only Mission Catalog with Difficulty filter chips, suggested timer, Paused banner and Resume toggle, End In Progress pending-Submission warning (cancel vs. dismiss & end → Reveal), loading / load error / busy / command error via fixture controls, and Player-route role visibility (no Host Activity Log or Host judgment controls).

Mobile visual verification (`390×844`, English and 繁體中文):

- Retained sticky global App Header sits above the scrolling evergreen page header (`HOST` eyebrow + Game Code + suggested timer); page header scrolls away while Header and fixed Pause/End bar stay in view.
- Mobile work-area tabs (`Queue` / `Players` / `Catalog` / `Log`) switch one card at a time; desktop (`1280×800`) shows Players | Submissions | Catalog columns with the Host-only Activity Log full-width below, without mobile tabs.
- Pending Submission cards, Player Score steppers, and Catalog filter chips wrap cleanly in both locales; fixed bottom controls clear the last Submission card with safe-area padding.

Intentional deviations from Stitch:

| Stitch                                                          | Prototype                                                                                                                                                                                      | Reason                                                                                                                    |
| --------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Sticky evergreen page header (`HOST 控場台`) with no global bar | Real sticky global App Header above a scrolling evergreen Stitch page header                                                                                                                   | Owner decision: keep the global header; only it stays sticky so stacked headers do not crowd mobile                       |
| Pause icon button inside top page header                        | Pause / Resume button moved into the fixed bottom action bar alongside End & Reveal                                                                                                            | Design decision (`docs/design-system.md`): pause/resume and end controls live in the fixed bottom bar                     |
| Broadcast button (`發送廣播`) in footer and `_7` broadcast box  | Omitted                                                                                                                                                                                        | Broadcasts are mock-only and out of scope (`CONTEXT.md`)                                                                  |
| Tabs: `任務審核`, `指控判定` (Host-judged), `任務庫` (CRUD)     | Mobile tabs: one tab per card (`Queue`, `Players`, `Catalog`, `Log`); desktop: top 3 equal-height columns (`Players` \| `Submissions` \| `Catalog`) + full-width `Activity Log` timeline below | Existing gameplay has automatic Accusations (no Host adjudication), Host-only Activity Log, and read-only Mission Catalog |
| Sample points `+150` / `+200 pt` and `±50` Score buttons        | Actual Mission points (`+10` / `+20` / `+30 pt`) and `−1` / `+1` Player-card Score adjustment buttons                                                                                          | Existing domain scoring rules and `AdjustScore` increment controls are authoritative                                      |
| `_6` Mission pool with Add / Edit / Shuffle and holder names    | Read-only `Mission Catalog` with Difficulty filter chips only; no Add/Edit/Shuffle and no holder names                                                                                         | Mission Bank CRUD is out of scope in MVP, and Mission holders stay secret until Reveal (`CONTEXT.md`)                     |
| Initials circles (`RL`, `KW`) on Submission & Player cards      | `PresetAvatar` icon badges matching join/Lobby and Player missions                                                                                                                             | Keeps Player identity consistent across all redesigned surfaces                                                           |
| Direct link to Final Reveal in footer                           | End & Reveal button with inline pending-Submission warning banner anchored inside the fixed bottom bar                                                                                         | Preserves existing pending-Submission end warning regardless of active mobile tab or scroll position                      |
| Not shown                                                       | Empty queue, loading, load error, busy command, command error, and Paused banner states                                                                                                        | Required operational states for live party hosting                                                                        |

Known limits:

- Sign Out in fixture mode transitions Host auth to signed-out so the Host Email Link flow can be previewed and tested directly; production signs out via Firebase Auth.

## Player Accusations (#41) — Stitch `_3`

Status: connected integration complete on the owner-accepted Stitch design direction (#37 accepted). Browser seam coverage is in `e2e/player-accusations.spec.ts`.

How to preview: run `pnpm run preview:fixture`, join `XMAS26`, set Phase to In Progress (or **Jump to In Progress (missions)**), then open the Accuse bottom-nav destination. Review at mobile (`390×844`) in both 繁體中文 and English.

States verified in both languages: configured Accusation Rewards/Limit (never Stitch mock amounts), suspect list without self, searchable Mission Catalog without holder disclosure, confirmation dialog (target + Mission + deltas + remaining) with cancel vs confirm, automatic Correct/Wrong catch outcome and personal history on the same screen, exhausted limit, no eligible targets, busy/error without false success, pause retention, authoritative phase change closing an open confirmation, keyboard/focus on confirmation, and fixed bottom-nav clearance.

Intentional deviations from Stitch:

| Stitch                                | Implementation                                                                                   | Reason                                                                |
| ------------------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------- |
| Sticky page header with notifications | Real sticky global App Header above a scrolling Stitch page header + help sheet                  | Owner decision: keep the global header; no Player notification center |
| Sample rewards `+100` / `-50`         | Configured Accusation Rewards and remaining Limit                                                | Domain Accusation Rewards / Limit are authoritative (`CONTEXT.md`)    |
| Host-judged Accusation flow           | Automatic resolution only; outcome + history on the Accuse screen                                | Existing gameplay has no Host Accusation adjudication                 |
| Initials suspect chips                | `PresetAvatar` matching join / missions / Host                                                   | Consistent Player identity                                            |
| Not shown                             | Empty targets, exhausted Limit, busy, command error, pause, and phase-race close of confirmation | Required gameplay states                                              |

Known limits:

- Catalog search is client-side text filter over the Game's Mission Catalog; it never reveals holders before Reveal.

## Reveal and Results across roles (#44) — Stitch `_5`

Status: connected integration complete on the owner-accepted Stitch design direction (#37 accepted). Browser seam coverage is in `e2e/reveal-results.spec.ts` (with phase transitions also covered from Player missions/accusations and Host live dashboard).

How to preview: run `pnpm run preview:fixture`, end In Progress from `/host` (or set Phase of `XMAS26` to Reveal/Results from a joined Player). Review at mobile (`390×844`) and desktop widths in both 繁體中文 and English.

States verified in both languages: Player waiting Reveal (no holders / rankings), authoritative Reveal with all Mission holders via AppServices (fixture and Firebase), Host Score leaderboard + Prize recipient overrides + Show Results, Results leaderboard with configured Prizes, Host-only Activity Log on Host Reveal/Results, Player Results without Host controls, loading/empty Mission and Prize copy, and fixed Show Results bar clearance on mobile.

Intentional deviations from Stitch:

| Stitch                                                    | Implementation                                                       | Reason                                                                           |
| --------------------------------------------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| Single long page merging Reveal + final rankings          | Separate Reveal and Results phases with shared Winterberry chrome    | Domain keeps distinct phases; Host publishes Results deliberately (`CONTEXT.md`) |
| Mock prize titles (`最佳影帝`) and stats lines            | Configured Prize names as rank badges; omit invented stats           | Product Prizes and Score are authoritative                                       |
| `就是你` chip on a fixed sample row                       | Real `It's you` / `就是你` badge for the viewing Player on Results   | Matches Stitch intent without hard-coding a seat                                 |
| Inflated Mission outcome chips (`+200 pt`, `遭 Mia 識破`) | Difficulty · points / Voided from domain Missions                    | Existing Mission / void rules                                                    |
| Player bottom nav remains after Reveal                    | Bottom nav only during In Progress; Reveal/Results replace the shell | Authoritative phase router on `/player`                                          |
| Initials rank avatars                                     | `PresetAvatar` matching join / missions / Host dashboard             | Consistent Player identity                                                       |

Known limits:

- Remaining Host lifecycle paths outside Reveal/`showResults` (if any) continue under #50 as needed; Reveal missions and Show Results are on `AppServices`.

## Host Setup and invitation Lobby (#42) — Stitch `_9` & `qr_code`

Status: connected integration complete on the owner-accepted Stitch design direction (#37 accepted). Browser seam coverage is in `e2e/host-setup-lobby.spec.ts`; owner visual sign-off is still via fixture preview.

How to preview: run `pnpm run preview:fixture`, open Fixture controls, then **Jump to Host Setup** or **Jump to Host Lobby**. Review at mobile (`390×844`) and desktop (`1280×800`) widths in both 繁體中文 and English.

States covered in automated browser tests and/or fixture preview: Setup scoring steppers (Accusation Rewards + Limit), required Prizes for ranks 1–3, command error on open Lobby, Lobby with Game Code + QR + copy link, empty and populated Player chips, manage roster (kick / re-issue), start eligibility, busy start, and start into In Progress. No Mission Bank editing or broadcasts.

Intentional deviations from Stitch:

| Stitch                                                       | Implementation                                                                        | Reason                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Sticky evergreen page header with no global bar              | Real sticky global App Header above a scrolling evergreen Stitch page header          | Owner decision: keep the global header; only it stays sticky                         |
| Event name, duration chips, Mission-count chips, fair toggle | Omitted; Setup keeps Accusation Rewards, Limit, and Prizes only                       | Existing configuration fields are authoritative; mock-only settings are out of scope |
| Sample points `100 / 150 / 200`, `+100` / `-50`              | Authoritative `10 / 20 / 30`, configured Accusation Rewards / Limit                   | Domain scoring rules win                                                             |
| Footer CTA "建立房間並產生 QR Code" without Prize fields     | CTA "開啟 Lobby 並產生 QR Code" / "Open Lobby and generate QR" after Prize fields     | Avoids Stitch "房間"; Prizes remain required before Lobby (`CONTEXT.md`)             |
| Lobby footer secondary "調整任務庫"                          | Omitted; single primary start control                                                 | Mission Bank CRUD is out of scope                                                    |
| Lobby sample "45 分鐘" / "2 項任務"                          | Frozen rules show 3 Missions (Easy + Medium + Hard) and configured Accusation Rewards | Product assignment rules are fixed at three Missions                                 |
| Initials / plain chips only in roster management             | `PresetAvatar` icons when managing the roster; nickname chips in the compact preview  | Matches redesigned Player identity                                                   |
| Not shown                                                    | Empty Lobby, loading/busy/error, and desktop two-column QR + rules layout             | Required Host operational states                                                     |

Known limits:

- Reveal missions and Show Results are on `AppServices` (#44); any remaining Host lifecycle unification stays under #50.
- Fixture **Add Player** targets the Host's active Lobby/Setup Game when one is selected; otherwise it continues to seed `XMAS26`.

## Home, Rules, and Host sign-in (#38) — Stitch `_1` & `_8`

Status: implemented on the owner-accepted Stitch design direction (#37 accepted).

How to preview: run `pnpm run preview:fixture` and inspect `/`, `/rules`, and `/host` (switch **Host auth state** to `signedOut`, `loading`, or `unconfigured` in the Fixture panel, and use **Host Email Link return** for `/host?hostSignInLink=1`). Verify both 繁體中文 and English at mobile (`390×844`) and desktop (`1280×800`) widths.

Visual comparison and intentional deviations from Stitch:

| Surface / Stitch reference                                 | Implementation                                                                                                                                                                                   | Reason                                                                                                                     |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------- |
| Home (no dedicated Stitch screen; extends `_1`)            | Sticky global App Header + scrolling page-local header (`celebration` chip, Playfair event title, tagline), primary Join card, secondary outlined Host card, quiet tonal Rules row               | Matches `docs/design-system.md` hierarchy: Join is clearly primary, Host is secondary, Rules is a quiet link               |
| Rules (`_8`: sticky page header + `XMAS-26` + back button) | Sticky global App Header + scrolling page-local header (`menu_book` chip, `Rules` title, intro)                                                                                                  | Owner decision: keep the global App Header as the sole sticky top bar; `/rules` is also reachable before joining any Game  |
| Rules (`_8`: "即時通知中心" broadcast & approval cards)    | Omitted                                                                                                                                                                                          | No Player notification center or Host broadcast inbox exists (`CONTEXT.md`); footnote states updates appear on own screens |
| Rules (`_8`: hard-coded `+100 ~ +200 pt`, `-50 pt`)        | Authoritative default values (`10 / 20 / 30`, `+5`, `−10`, `3`) plus all five gameplay explanation cards with tonal Material icon badges                                                         | Preserves authoritative domain rules and existing gameplay explanations verbatim                                           |
| Host sign-in (no dedicated Stitch screen; extends `_1`)    | Scrolling page-local Host header + elevated Email Link card (`Passwordless` badge, email field, evergreen submit, sent/error/busy banners, return hint) plus elevated loading/unconfigured cards | Preserves Firebase Email Link auth, same-device auto-complete, cross-device email confirmation, and ownership contracts    |

## Complete redesigned Web App verification (#45)

Status: integrated redesign verified on the owner-accepted Stitch direction (#37) after screen slices #38–#44 / #41 / #43. Evidence is journey automation plus design-doc comparison; this does not claim production deployment.

### Cross-role journey (browser seam)

`e2e/cross-role-journey.spec.ts` walks one fixture Game from Home and Host Email Link through Setup → Lobby QR/`SETUP1` → Player join → Host start → concealed Missions + Submission → automatic Accusation → Host Live Dashboard (Queue + Host-only Activity Log) → Reveal → Results, asserting Player Results never expose Host controls.

Surface-level suites remain the regression mesh for states, bilingual mobile layout, and Host desktop columns.

### Gameplay preservation

- Domain Vitest suite (commands, holder visibility, Accusation/Submission/Reveal/Results, locale) continues to gate scoring and phase rules.
- Browser suites assert authentication/rejoin, automatic Accusation handling, Score updates, phase authority, holder secrecy before Reveal, and Host-only Activity Log.

### Visual / layout comparison

Compared redesigned surfaces to Stitch `_1`–`_9` / `qr_code` and the owner-accepted representative notes above in English and 繁體中文. Intentional deviations stay in the per-surface tables; no new Stitch departures were introduced by #45.

Checked mobile Player (`390×844`) and Host mobile/desktop (`390×844` / `1280×800`) via existing e2e layout assertions: sticky global App Header only, scrolling page headers, fixed bottom nav/action bars with content clearance, long bilingual Mission text, keyboard/focus on Home join and Accusation confirmation, and loading/empty/error/busy/paused states through fixture controls.

### Build / test evidence (recorded on this ticket)

| Gate                    | Result                                |
| ----------------------- | ------------------------------------- |
| `pnpm run format:check` | Pass                                  |
| `pnpm run typecheck`    | Pass                                  |
| `pnpm run test`         | Pass (132 domain/unit tests)          |
| `pnpm run test:e2e`     | Pass (includes cross-role journey)    |
| `pnpm run build`        | Pass (production static build)        |
| Full-tree ESLint        | Not a required gate (ADR / AGENTS.md) |

### Integration fix found during verification

Fixture `AppServices` adapters for join, Submission create, Accusation resolve, and Host kick/re-issue now append Activity Log entries the same way production Firebase repositories do, so Host Live Dashboard Log reflects live play during fixture preview and browser tests.

### Remaining limitations

- Visual acceptance of the representative direction remains recorded in #37 / per-slice notes; #45 does not reopen design direction.
- Remaining Host lifecycle unification outside the redesigned paths stays under #50 as noted in Reveal/Setup known limits.
- Durable Stitch HTML lives in `docs/design/stitch/`; ignored `temp/stitch_*` copies must not be treated as the source of truth.
