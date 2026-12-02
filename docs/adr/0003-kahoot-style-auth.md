# Kahoot-style auth: Host Email Link, Player Anonymous

Host signs in with Firebase Email Link and owns the Game by UID. Players do not use email: they join via Game Code or QR, get a silent Firebase Anonymous Auth UID, then set nickname and avatar—same join friction model as Kahoot participants. Same-device rejoin uses the anonymous session; Host can re-issue access for a nickname if the device loses it. No Host Key in MVP. Optional on-screen join CAPTCHA (Kahoot 2-Step style) is out of MVP.

## Considered Options

- Email Link for Host and every Player (ADR-0002) — rejected after comparing to Kahoot party UX
- Host Email Link + Player Anonymous ← **chosen**
- No Firebase Auth — rejected for Security Rules

## Consequences

- Firestore Rules: Host operations require `request.auth.uid == game.hostUid`; Player-owned reads/writes key off anonymous UIDs bound to Player docs.
- Party join stays PIN/QR → nickname; email delay only affects Host setup, not Lobby intake.
- Anonymous UIDs are device-scoped; clearing browser data needs Host re-issue.
