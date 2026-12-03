# Representative prototype review

Review record for the three representative experiences (#33). Automated tests are not visual acceptance; the owner records acceptance in #37.

## How to preview

```sh
pnpm run preview:fixture
```

Open the printed URL (for example `http://localhost:5173/player`). This runs the real Web App shell, routing, and global App Header on reproducible in-memory data. It never contacts Firebase: fixture mode reads no `.env` files.

The dashed **Fixture** button (bottom left) opens developer controls:

| Control                           | Use it to show                                                      |
| --------------------------------- | ------------------------------------------------------------------- |
| Phase of `XMAS26`                 | Host starting the Game (Lobby → In Progress), Reveal, Results       |
| Game Code lookup: hold / fail     | Loading ("Checking Game Code…") and lookup error                    |
| Join command: hold / fail         | Busy join button and join error                                     |
| Release held requests             | Finish a held lookup or join                                        |
| Add Player / Remove other Players | Long or empty Lobby                                                 |
| Open as new device                | A different device (new anonymous identity)                         |
| Reset fixture                     | Start over                                                          |
| QR link · Lobby / In Progress     | QR join links for `XMAS26` (open Lobby) and `LATE42` (not joinable) |

Fixture data: `XMAS26` is in Lobby with four Players (Ruby Lin's seat is open to reclaim); `LATE42` is In Progress. Any other code is "not found". Use the global header's language toggle for 繁體中文 / English. Fixture state lives in the tab's `sessionStorage`, so reloading keeps your seat (same-device rejoin).

Browser tests for the same journeys: `pnpm run test:e2e` (`e2e/player-join.spec.ts`).

## Player join and Lobby (#34) — Stitch `_1`

Status: prototype ready for owner review. Not yet accepted.

States to review in both languages on a phone-sized window: Game Code entry, invalid code, not-joinable code, checking (loading), nickname/avatar, joining (busy), join error, taken nickname, reclaiming an open seat, Lobby with Players, empty Lobby, long nickname, rules sheet, same-device reload, and Host start.

Intentional deviations from Stitch:

| Stitch                                            | Prototype                                                                                  | Reason                                                                                                  |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| No global header; page starts with the event chip | Real global App Header above a scrolling page header                                       | Owner decision: keep the global header; only it stays sticky                                            |
| `h1` is the product name                          | `h1` is "Join the party" / 「加入派對」                                                    | The global header already shows the product name                                                        |
| Chip shows an event date ("12/13 …")              | Chip shows "Christmas Secret Mission Night"                                                | The Game has no event date                                                                              |
| Clickable Join / Lobby tabs                       | Non-interactive step indicator (`aria-current="step"`)                                     | The Lobby exists only after joining; tabs would add a step or allow skipping one                        |
| One form with Game Code, nickname, and badge      | Game Code first; after it is verified, the same card shows the code + nickname + badge     | Existing sequence (code → nickname/avatar → Lobby) must stay; the Game must be found before seat checks |
| "Scan to fill" button beside the code             | "Code verified" chip; hint that the QR link fills the code                                 | No in-app camera scanning exists; the QR link already carries the code                                  |
| Four badges                                       | Eight preset avatars in a 4×2 grid                                                         | Existing preset avatars                                                                                 |
| Initials in Lobby circles                         | Avatar icon in a tonal circle; own seat filled evergreen                                   | Avatars are the Player's chosen identity                                                                |
| "Ready" status per Player                         | "Joined" / "Seat open to reclaim" / "That's you"                                           | There is no ready state; reclaimable seats are an existing rule                                         |
| Shows five Players and "+7 others"                | Shows every Player                                                                         | Players look for friends by name; parties are small                                                     |
| Rules sheet at the page bottom, hard-coded points | Rules sheet opens under the header with the Game's configured Accusation Rewards and Limit | Configured values are authoritative; keeps the sheet visible when opened                                |
| Footer: "reload restores connection" + version    | Footer: same-device rejoin hint + "Not you? Join as another Player"                        | Existing switch-Player control; no version string in the product                                        |
| Not shown                                         | Empty Lobby message, loading/busy/error states                                             | Required states                                                                                         |

Known limits:

- After the Host starts the Game, the Player sees the existing (not yet redesigned) In Progress screen; #35 redesigns it. In fixture mode it shows no Missions because only join/Lobby data is faked so far.
- Avatars use the new icon style (`PresetAvatar`) only on join/Lobby. Other screens still use `AvatarBadge` (initials) until their redesign tickets, so the same Player looks different after the Game starts.
- The Lobby no longer shows the frozen rules card; the same values are in the help (?) sheet, and the Lobby banner says Missions appear when the Host starts.
- "Not you? Join as another Player" has no hold/fail fixture control yet.
- Join errors from the backend (for example "Nickname is already taken") are shown as the backend's English message, as before.
