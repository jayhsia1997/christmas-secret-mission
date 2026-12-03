# [Spec] Stitch-led full Web App UI redesign

## Problem Statement

The current Web App does not sufficiently resemble the supplied Stitch prototype. Sharing the Winterberry & Evergreen palette and typography has not delivered the requested page composition, information hierarchy, navigation, cards, or interactions. The owner wants a comprehensive redesign grounded in those designs, while retaining the existing global App Header and all existing gameplay.

The current Player In Progress experience combines missions and Accusations in a long page, and exposes secret Mission text immediately. The redesign must make party use clearer and more discreet. Host controls must support quick operation on phones and an effective multi-column desktop experience.

## Solution

Use the supplied Stitch screens as the visual and interaction baseline for the entire Web App. Reproduce their composition, spacing, typography, card treatments, iconography, hierarchy, page headers, and contextual bottom navigation/action bars wherever compatible with existing gameplay. Applying tokens alone does not meet acceptance.

Retain the existing global App Header, including brand, language toggle, and Home/Rules/Host/Player navigation. Place Stitch-style page headers below it. Only the global header stays sticky at the top; page headers scroll. Contextual bottom navigation and primary action bars stay fixed with adequate content clearance.

First build three interactive representative experiences for owner review against Stitch: Player missions, Host Live Dashboard, and join/Lobby. Review both supported languages, important states, and the relevant mobile/desktop layouts. Expand to the remaining screens after the owner accepts this direction. These prototypes and their visual acceptance have not yet occurred.

## User Stories

1. As the product owner, I want the redesign to closely follow the supplied Stitch layouts and interactions, so that the result matches the intended design rather than merely sharing its colors.
2. As the product owner, I want departures from Stitch to have explicit reasons, so that visual fidelity is reviewable.
3. As the product owner, I want to review three interactive representative experiences before the whole redesign proceeds, so that design errors are caught early.
4. As a visitor, I want the familiar global App Header retained, so that brand, language selection, and navigation remain accessible.
5. As a mobile visitor, I want only one top header pinned, so that stacked headers do not consume excessive screen space.
6. As a visitor, I want consistent typography, surfaces, cards, icons, spacing, and action hierarchy, so that every screen feels like the same product.
7. As a visitor, I want the interface to work in Traditional Chinese and English, so that I can use my preferred language without clipped controls or broken layouts.
8. As a visitor, I want a clear Home page with joining as the primary action, hosting as the secondary action, and a Rules link, so that I can quickly choose my role.
9. As a Player, I want to join with a Game Code or QR link, so that I can enter the Game without email authentication.
10. As a Player, I want the existing Game Code, nickname/avatar, and Lobby sequence preserved, so that the redesign does not add joining steps.
11. As a Player, I want to choose from the existing preset avatars, so that joining remains simple.
12. As a Player, I want a clear Lobby showing my identity, joined Players, and waiting state, so that I know I have joined successfully.
13. As a returning Player, I want existing same-device rejoin and identity behavior preserved, so that styling changes do not disrupt my seat.
14. As a Player, I want bottom navigation separating secret missions, Accusations, and reveal/results, so that I can reach each activity without scrolling through a long combined page.
15. As a Player, I want all three of my Missions presented with Difficulty, points, and Submission state, so that I can understand my available actions.
16. As a Player, I want each Mission card concealed initially and independently revealable, so that nearby people cannot immediately read all my secrets.
17. As a Player, I want to conceal a revealed Mission manually, so that I can protect it while remaining on the screen.
18. As a Player, I want all Mission text concealed when navigating away or when the browser document becomes hidden, so that returning does not immediately expose my Missions.
19. As a Player, I want Difficulty and Submission state readable while Mission text is concealed, so that I can track progress discreetly.
20. As a Player, I want to submit an eligible Mission and see pending, approved, rejected, or voided states clearly, so that I understand the Host's verification and my next permitted action.
21. As a Player, I want to select another Player and a Mission Catalog text for an Accusation, so that I can make a specific claim without learning secret assignments.
22. As a Player, I want to review the target, Mission, configured success/failure Score deltas, and remaining Accusations before confirming, so that an accidental tap does not consume a chance.
23. As a Player, I want the automatic Accusation outcome and my history shown on the same screen, so that I understand the result without Host adjudication.
24. As a Player, I want the reveal/results destination to show a waiting state before Reveal, so that it does not disclose holders or final rankings early.
25. As a Player, I want the screen to follow Host-controlled phase changes automatically, so that I do not remain on an obsolete form.
26. As a Player, I want pause to retain my current screen while disabling submission actions and explaining the pause, so that I understand why I cannot act.
27. As a Player, I want Reveal and Results to preserve their separate phases and existing visibility rules, so that Missions, rankings, and Prizes appear at the correct time.
28. As a Host, I want Email Link authentication restyled consistently, so that hosting begins in the same visual language as the rest of the Web App.
29. As a Host, I want existing Setup options preserved, including Prizes, Accusation Rewards, and Accusation Limit, so that the redesign does not alter Game configuration.
30. As a Host, I want a clear invitation/Lobby view with Game Code, QR link, joined Players, and existing phase controls, so that I can gather and start the Game.
31. As a mobile Host, I want three work areas for pending Submissions, Activity Log, and Players/Scores, so that I can focus on one task at a time.
32. As a desktop Host, I want those work areas visible in three columns, so that I can monitor and referee efficiently.
33. As a Host, I want Submission cards with clear approval/rejection actions, so that I can verify claims quickly.
34. As a Host, I want Accusations displayed as automatically resolved outcomes, so that the UI does not imply I should judge them.
35. As a Host, I want manual Score adjustment accessible from a Player card, so that existing emergency correction remains available.
36. As a Host, I want pause/resume and end controls in a fixed contextual bottom action bar, so that Game controls remain reachable.
37. As a Host, I want existing warnings and safeguards around ending In Progress preserved, so that pending Submissions are handled deliberately.
38. As a Host, I want read-only Mission Catalog access and a Host-only Activity Log preserved, so that I can monitor the Game without introducing Mission Bank editing or a Player feed.
39. As a Host, I want existing Reveal, Prize recipient selection, and Results controls retained, so that I can finish the Game correctly.
40. As a visitor, I want Rules presented clearly without an invented notification center, so that I can understand the existing game.
41. As a visitor, I want readable empty, loading, error, busy, and disabled states, so that I can understand what is happening and recover where existing behavior permits.
42. As a mobile visitor, I want fixed bars to avoid obscuring content or focused inputs, so that the Web App remains usable on small screens and with the software keyboard open.

## Implementation Decisions

- Preserve the React Web App architecture, routing, Firebase integration, authentication ownership, and domain command contracts. No gameplay, data schema, or API contract changes are required by this redesign.
- Redesign the shared application shell, Home, Rules, Host authentication/Setup/Lobby/Live Dashboard/Reveal/Results, Player join/profile/Lobby/missions/Accusations/Reveal/Results, and their shared components and UI states.
- Keep the current global App Header structure and functions. Place page-local Stitch headers beneath it in document flow. Only the global header is sticky at the top. Preserve light-only Winterberry & Evergreen styling.
- Use the supplied ten Stitch screens as the baseline for join/Lobby, missions/Submissions, Accusations, Host dashboard, Reveal/Results, Mission Catalog, Players/Scores, Rules, Setup, and Host invitations. Home and Host authentication extend the same visual language because there are no dedicated references for them.
- Keep product terminology and existing domain behavior authoritative. Adapt reference sample content to the configured Game and actual Player data. Omit mock-only broadcasts, notifications, Host Accusation judgment, and Mission Bank CRUD rather than adding them.
- Treat Player screens as mobile-first. Design Host screens for both mobile and desktop; adapt Stitch composition to desktop rather than stretching a phone mock. Retain the existing large-screen breakpoint convention for the three-column Host experience.
- Split Player In Progress content into secret missions, accuse a Player, and reveal/results destinations using contextual bottom navigation. Before Reveal, the third destination is an informational waiting state. Do not expose holders or final rankings early.
- Conceal each of the three Mission texts by default. Support independent reveal/conceal controls and visible Difficulty/Submission status. Conceal all cards on navigation and browser document visibility loss; returning requires explicit reveal. Use browser lifecycle signals, not a native app lifecycle. This is visual privacy behavior and does not replace existing data-access rules.
- Use the configured Accusation Rewards and Limit in the confirmation dialog, never the mock's sample amounts. Confirmation shows target, Mission, success/failure deltas, and remaining count. Cancel does not submit; only confirmation sends the command. Show the automatic result and the Player's history on the same screen.
- Follow authoritative phase changes automatically: Lobby to missions, In Progress to Reveal, and Reveal to Results. Close unsubmitted forms and confirmation dialogs on phase change. Preserve existing command validation for phase-change races; do not report a command as successful before its actual result.
- Pause retains the current screen, shows a pause notice, and disables submission actions. Preserve the existing rules for retryable rejected Submissions, voided Missions, exhausted Accusations, and busy states.
- On mobile, the Host dashboard has pending Submissions, Activity Log, and Players/Scores work areas. On desktop, show three columns. Start manual Score adjustment from the Player card; retain read-only Mission Catalog access. Place pause/resume and end controls in the fixed bottom action bar, preserving end-of-phase warnings.
- Preserve distinct Reveal and Results phases, existing leaderboard ordering, and Host Prize recipient controls. Do not merge phases merely because a reference combines their content.
- Home has an event title, concise introduction, prominent join action, secondary Host action, and Rules link. Joining retains Game Code or QR entry, nickname/preset avatar, and Lobby without extra steps.
- Review the three representative interactive experiences before expanding to all remaining screens. Include the actual global Header and contextual controls in previews; verify connected interactions rather than approving isolated static cards. Record the accepted visual direction and reasons for deviations from Stitch.
- Preserve a durable, shareable copy of the supplied Stitch reference before implementation handoff. The current local export is in an ignored temporary directory; the design must not depend on its continued presence on one machine.
- Retain the existing formatter and Git hook setup. Adding a second formatter, Husky, or lint-staged is not part of this work.

## Testing Decisions

- The owner approved the primary seam: observable user journeys through the complete rendered Web App, including the real application shell and routing, with reproducible test data. Prefer this single high-level UI seam over separate tests for individual components or hooks.
- The repo currently uses Vitest in a Node environment for domain, locale, and data/configuration behavior. It has no browser UI testing setup. Add browser-level test capability at the application boundary; do not imply that the existing suite already exercises rendered screens. The exact runner and fixture mechanism are implementation choices, not decisions made in this conversation.
- Keep fixture control at the outer data/auth boundary or use an isolated test environment, exercising real page composition and interactions beneath it. Fixtures must reproduce phase changes, command results, and browser visibility events without relying on a live party or production data.
- Test outcomes visible to a person: navigation destinations, visible/concealed Mission text, confirmation summaries, canceled versus confirmed commands, pending/result/error states, disabled controls, phase transitions, and access to contextual controls. Do not assert private component state, class strings, hook call counts, or markup that merely mirrors implementation.
- Cover Player journeys from Game Code/QR entry through profile/Lobby, phase start, three independently concealed Missions, manual conceal, navigation and document-hidden conceal, Submission outcomes, Accusation confirmation/cancel/result/history, exhausted Accusations, pause, and phase transition while a confirmation is open.
- Cover Host journeys through Setup/invitations/Lobby and the responsive dashboard, including Submission review, automatic Accusation outcomes, Player Score adjustment, pause/resume, existing end warnings, Reveal, and Results. Verify Activity Log remains Host-only and Mission Catalog remains read-only.
- Reuse existing domain regression coverage for Accusation command handling, Submission command handling, Host controls, Mission holder visibility, suggested timers, Reveal/Results, Prize defaults, and locale resolution. These pure-function Vitest tests are prior art for preserving gameplay, not proof of visual fidelity. Add domain tests only if implementation changes expose a meaningful coverage gap.
- Manually compare each representative experience against its Stitch reference in Traditional Chinese and English. Review Player mobile layouts and Host mobile/desktop layouts, including the real retained Header. Check typography, icons, hierarchy, card composition, spacing, navigation, fixed bars, and important empty/loading/error/paused states. Record observations and owner acceptance before expanding the redesign.
- Check narrow-screen readability, long bilingual Mission text, keyboard/focus operation, accessible control labels, contrast, safe-area clearance, and software-keyboard overlap. Verify visibility-loss conceal in supported browsers without describing it as screenshot prevention.
- Run formatting checks, TypeScript checks, relevant automated tests, and the production build for implementation. Full-tree ESLint is not a required agent or CI gate in this repo.
- No feature tests have been run for this spec-only publication; implementation evidence and visual acceptance remain future work.

## Out of Scope

- Changing gameplay, scoring, Mission assignment, Accusation adjudication or limits, Submission verification, lifecycle authority, ranking, Prizes, or identity/rejoin rules.
- Adding Host-judged Accusations, Mission Bank editing, broadcasts, a Player notification center, or any other mock-only feature.
- Replacing the existing global App Header or pinning both top headers.
- Native mobile applications, native lifecycle handling, dark mode, additional locales, backend redesign, schema migrations, or new API contracts.
- Revealing Mission holders or final rankings before the existing rules allow them.
- Expanding the full redesign before owner acceptance of the three representative experiences, treating automated checks as visual acceptance, or claiming the existing UI has already passed that review.
- Ticket decomposition, deployment, or production rollout as part of publishing this spec.

## Further Notes

This spec synthesizes the owner's accepted answers from Q1–Q11. The testing seam was separately confirmed before publication. The owner requested the existing global Header explicitly, overriding the earlier suggestion to remove it.

The design-system contract and Winterberry & Evergreen ADR have been updated locally to record the decisions; those documentation changes are not yet committed or published through a PR. The domain glossary is unchanged because no gameplay concept was redefined.

Implementation must preserve existing behavior even where older reference copy or ADR examples mention features outside the current product scope. The current domain glossary and the decisions above define this redesign's boundaries. Differences from Stitch caused by those boundaries should be recorded during visual review.
