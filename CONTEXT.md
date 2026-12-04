# Secret Mission Christmas

Domain language for a one-shot Christmas party game tool: players compete on secret missions during a single physical event, with a host refereeing and a final reveal for entertainment.

## Language

**Game**:
A single party playthrough for the Dec 13 event. Exactly one Game is in scope for the product.
_Avoid_: Session, match, room, lobby (lobby is a phase, not the Game), event (the physical party, not the software object)

**Host**:
The single person who creates, configures, and referees the Game. The Host does not play and has no Player seat. The Host is the Firebase user who created the Game after signing in with Email Link.
_Avoid_: Admin, moderator, GM (unless speaking casually)

**Player**:
A competing seat in the Game. Join path is Game Code or QR → silent Firebase Anonymous Auth → nickname and preset avatar → Lobby (no email login). Bound to that anonymous identity for rules and rejoin on the same device; the Host can re-issue access for a nickname if that device loses its session.
_Avoid_: User, participant, guest, account

**Score**:
The points total that determines a Player's rank on the final leaderboard. The system applies Score changes automatically from verified Submissions and resolved Accusations using the Mission's points field (seed data: Easy 10, Medium 20, Hard 30); successful and failed Accusation deltas use the Game's Host-configured Accusation Rewards; a voided Mission awards no points to its holder. Each Player may make at most as many Accusations as the Game's Accusation Limit. The Host may manually adjust Score as emergency relief.
_Avoid_: Points pool, rating, Elo

**Accusation Rewards**:
The Host-configured Score deltas applied when an Accusation is resolved automatically: points awarded to the accuser on a successful catch, and points deducted from the accuser on a failed catch. Set during Setup (defaults: success +5, failure −10). Not changed after the Game leaves Setup.
_Avoid_: Accusation scoring rules (prefer Accusation Rewards), bounty

**Accusation Limit**:
The Host-configured maximum number of Accusations each Player may make in the Game. Set during Setup (default: 3). Not changed after the Game leaves Setup.
_Avoid_: accusation cap (prefer Accusation Limit), snitch quota

**Mission Bank**:
The global bilingual seed set of Mission templates (from `docs/secret_mission_christmas.csv`, imported into Firebase by script). Not edited through Host UI in MVP.
_Avoid_: Catalog (that is per-Game), CSV (the file is the source, not the runtime term)

**Mission**:
A secret text objective assigned to exactly one Player, copied from the Mission Bank into a Game. Each Player receives exactly three Missions: one Easy, one Medium, and one Hard. The same Mission text is never assigned to more than one Player in a Game. A successful Accusation against a Mission voids it: the holder cannot score it; the text stays listed on the Mission Catalog but the holder mapping stays secret until Reveal. A Mission that already has a `pending` or `approved` Submission, or is already voided, cannot be a successful Accusation catch. If the Host rejects a pending Submission and the Mission is not voided, it becomes open for Accusation again. UI shows `description_zh` or `description_en` by active locale.
_Avoid_: Task, quest, challenge, objective

**Mission Catalog**:
The public list of all Mission texts in the Game (drawn from the Mission Bank at start). Everyone can read the texts; only assignment of holder remains secret until Reveal. Catalog entries carry a public `closed` signal when a Submission is pending or Host-approved, or when the Mission is voided (Players may infer a text is closed without learning the holder). Host rejection of a non-voided Mission clears `closed`. An Accusation names a Player plus one still-open text from this catalog; the Accuse Mission picker omits closed texts. Host Mission Catalog and Reveal still list all texts.
_Avoid_: Mission Bank (global seed), task list

**Difficulty**:
The tier of a Mission: Easy, Medium, or Hard.
_Avoid_: Level, weight (unless discussing scoring math casually)

**Submission**:
A Player's claim that one of their Missions is complete, awaiting Host verification before it affects Score.
_Avoid_: Report, check-in, completion mark

**Accusation**:
A Player's claim that another Player holds a specific Mission Catalog text. Resolved instantly: a correct catch (accused holds that Mission and it is still open—not voided, and with no pending or approved Submission) succeeds; otherwise it fails. Creating an Accusation against a closed Catalog text is rejected. No Host decision.
_Avoid_: Report, call-out, snitch

**Game Code**:
A short code Players enter to join the Game. A QR code encodes the same join link.
_Avoid_: PIN, room ID, invite token (unless discussing implementation)

**Live Dashboard**:
The Host-only real-time view of Game progress, Submissions, Scores, and the Activity Log. Players have no notification feed; they learn state from their own screens as the Game updates.
_Avoid_: Admin panel, notification center, activity feed (for Players)

**Activity Log**:
A Host-only durable chronological record of Player and Host actions in the Game. Each action appends its own Log entry: joins and seat changes, Submissions and their Host resolutions, Accusations and their automatic outcomes (including failed catches), Score changes with cause, and Host control actions such as pause, resume, score adjust, and ending In Progress. Domain or infrastructure rejections are not Log entries. Players never see this Log.
_Avoid_: notification feed, activity feed (for Players), audit trail (prefer Activity Log)

**Prize**:
A Host-configured award for leaderboard ranks 1–3 (name and optional description of what is won). Recipients default to those ranks by Score; the Host may override before Results are shown.
_Avoid_: Award (prefer Prize when meaning the configured reward), trophy, badge

## Lifecycle

**Setup**:
Host configures the Game before Players join, including Prizes, Accusation Rewards, and Accusation Limit. Missions come from the Mission Bank at start; Host does not edit the bank in-app in MVP.

**Lobby**:
Players join and wait; the Game has not started.

**In Progress**:
Missions have been assigned and play is active. Submissions and Accusations are resolved continuously during this phase. A suggested timer may be shown; only the Host can end the phase.

**Reveal**:
Triggered by the Host after ending In Progress (with a warning if unresolved Submissions remain). All Missions are shown at once.

**Results**:
Final leaderboard and Prizes are shown.
