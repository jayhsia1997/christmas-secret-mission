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
A secret text objective assigned to exactly one Player, copied from the Mission Bank into a Game. Each Player receives exactly three Missions: one Easy, one Medium, and one Hard. The same Mission text is never assigned to more than one Player in a Game. A successful Accusation against a Mission voids it: the holder cannot score it; the text stays listed on the Mission Catalog but other Players do not learn the holder until Reveal. The Host can see holder mappings on the Live Dashboard once Missions are assigned. A Mission that already has a `pending` or `approved` Submission, or is already voided, cannot be a successful Accusation catch. If the Host rejects a pending Submission and the Mission is not voided, it becomes open for Accusation again. UI shows `description_zh` or `description_en` by active locale.
_Avoid_: Task, quest, challenge, objective

**Mission Catalog**:
The per-Game list of Mission texts currently in play (drawn from the Mission Bank on Assign Missions; updated by Reassign during Mission Check). The Host can read the Catalog and holders once Missions are assigned. Players cannot read the Catalog during Mission Check (they see only their own three Missions); from In Progress onward Players can read all Catalog texts but do not learn holders until Reveal. Catalog entries carry a public `closed` signal when a Submission is pending or Host-approved, or when the Mission is voided (Players may infer a text is closed without learning the holder). Host rejection of a non-voided Mission clears `closed`. An Accusation names a Player plus one still-open text from this catalog; the Accuse Mission picker omits closed texts. Host Mission Catalog and Reveal still list all texts.
_Avoid_: Mission Bank (global seed), task list

**Difficulty**:
The tier of a Mission: Easy, Medium, or Hard.
_Avoid_: Level, weight (unless discussing scoring math casually)

**Assign Missions**:
The Host action that leaves Lobby, assigns Missions, builds the Mission Catalog, and enters Mission Check. Roster must already be final: join and Kick happen only in Lobby.
_Avoid_: Start Game (prefer Assign Missions when meaning leave Lobby into Mission Check), Review Mission, Deal Missions, Enter Mission Check

**Confirm Missions**:
A Player action during Mission Check that marks their three assigned Missions as acceptable. The Player may revoke that confirmation before In Progress (back to unconfirmed). When every Player has confirmed, the Host can start In Progress without an extra warning; the Host may still start earlier with an explicit warning that lists who has not confirmed (one start action, not a separate Force Start command). Cleared if the Host Reassigns any of that Player's Missions.
_Avoid_: Accept deal, ready up (prefer Confirm Missions), approve (Host verifies Submissions), Force Start (not a separate domain command)

**Reassign**:
A Host-only action during Mission Check that replaces exactly one of a Player's Missions with a new text of the same Difficulty that is not already in the Mission Catalog. The replacement is drawn from the Mission Bank, including texts previously removed by an earlier Reassign in this Game, as long as they are not currently in the Catalog. The replaced text leaves the Catalog. Reassign clears that Player's Confirm Missions. Each Player may be the target of at most three successful Reassigns during Mission Check (across their three Missions combined). Not available after the Game leaves Mission Check.
_Avoid_: Redeal, redraw, replace mission (prefer Reassign), Reissue (that re-issues Player access)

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
The Host-only real-time view of Game progress, Submissions, Scores, holder mappings for assigned Missions, and the Activity Log. Players have no notification feed; they learn state from their own screens as the Game updates.
_Avoid_: Admin panel, notification center, activity feed (for Players)

**Activity Log**:
A Host-only durable chronological record of Player and Host actions in the Game. Each action appends its own Log entry: joins and seat changes (including Reissue), Assign Missions, Confirm Missions and revoking that confirmation, Reassign, start into In Progress (including whether anyone had not confirmed), Submissions and their Host resolutions, Accusations and their automatic outcomes (including failed catches), Score changes with cause, and Host control actions such as pause, resume, score adjust, and ending In Progress. Domain or infrastructure rejections are not Log entries. Players never see this Log.
_Avoid_: notification feed, activity feed (for Players), audit trail (prefer Activity Log)

**Prize**:
A Host-configured award for leaderboard ranks 1–3 (name and optional description of what is won). Recipients default to those ranks by Score; the Host may override before Results are shown.
_Avoid_: Award (prefer Prize when meaning the configured reward), trophy, badge

## Lifecycle

**Setup**:
Host configures the Game before Players join, including Prizes, Accusation Rewards, and Accusation Limit. Missions are drawn from the Mission Bank on Assign Missions; Host does not edit the bank in-app in MVP.

**Lobby**:
Players join and wait; Missions are not assigned yet. Join and Kick happen here. The Host runs Assign Missions to enter Mission Check; the roster is then locked for join/Kick.

**Mission Check**:
Missions are assigned; play has not started. Players review their own three Missions, may Confirm Missions, and may revoke that confirmation; they cannot read the Mission Catalog yet. No Submissions or Accusations. Roster locked: no join, Kick, or return to Lobby. Reissue of an existing seat remains allowed if a device is lost. The Host may Reassign (at most three successful Reassigns per Player). The Host may Cancel the Game here (same as Setup/Lobby) before play begins. The Host starts In Progress with a single start action (warning if anyone has not Confirm Missions).
_Avoid_: Deal review, confirmation phase (prefer Mission Check), Lobby (join/wait only)

**In Progress**:
Play is active after the Host leaves Mission Check. The Mission Catalog becomes readable to Players. Submissions and Accusations are resolved continuously during this phase. A suggested timer may be shown; only the Host can end the phase. Reassign is not available.

**Reveal**:
Triggered by the Host after ending In Progress (with a warning if unresolved Submissions remain). All Missions are shown at once.

**Results**:
Final leaderboard and Prizes are shown.
