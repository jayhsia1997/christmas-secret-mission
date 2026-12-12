import { useState, useSyncExternalStore } from "react";
import type { GamePhase } from "../domain/game/types";
import {
  FIXTURE_IN_PROGRESS_CODE,
  FIXTURE_IN_PROGRESS_GAME_ID,
  FIXTURE_LOBBY_CODE,
  FIXTURE_LOBBY_GAME_ID,
  type FixtureBackend,
  type FixtureHostAuthMode,
  type FixtureOutcome,
  type FixtureRequestKind,
} from "./fixtureBackend";

const PHASES: readonly GamePhase[] = [
  "Lobby",
  "MissionCheck",
  "InProgress",
  "Reveal",
  "Results",
  "Archived",
  "Cancelled",
];
const HOST_AUTH_MODES: readonly FixtureHostAuthMode[] = ["signedIn", "signedOut", "loading", "unconfigured"];
const OUTCOMES: readonly FixtureOutcome[] = ["succeed", "hold", "fail"];
const REQUEST_LABELS: Record<FixtureRequestKind, string> = {
  lookup: "Game Code lookup",
  join: "Join command",
  submit: "Submission command",
  accuse: "Accusation command",
  hostAuth: "Host auth",
  hostLoad: "Host dashboard load",
  hostAction: "Host dashboard command",
  hostHistory: "Host history",
};

type Props = { backend: FixtureBackend };

/** Developer-only controls for the fixture preview. Never rendered by the production entry. */
export function FixturePanel({ backend }: Props) {
  const [open, setOpen] = useState(false);
  const snapshot = useSyncExternalStore(
    (listener) => backend.subscribe(listener),
    () => backend.getState()
  );
  const heldCount = useSyncExternalStore(
    (listener) => backend.subscribe(listener),
    () => backend.heldCount()
  );
  const lobbyGame = snapshot.games.find((game) => game.id === FIXTURE_LOBBY_GAME_ID);
  const hostGame = snapshot.games.find((game) => game.id === FIXTURE_IN_PROGRESS_GAME_ID);
  const hostActiveGame = snapshot.games.find((game) => game.id === snapshot.hostActiveGameId);
  const playerRosterGameId =
    hostActiveGame?.phase === "Lobby" || hostActiveGame?.phase === "Setup" ? hostActiveGame.id : FIXTURE_LOBBY_GAME_ID;
  const lobbySubmissions = snapshot.submissions[FIXTURE_LOBBY_GAME_ID] ?? [];
  const hostSubmissions = snapshot.submissions[FIXTURE_IN_PROGRESS_GAME_ID] ?? [];
  const hasPendingSubmission = lobbySubmissions.some((submission) => submission.status === "pending");
  const hasHostPendingSubmission = hostSubmissions.some((submission) => submission.status === "pending");
  const selfSeat = (snapshot.players[FIXTURE_LOBBY_GAME_ID] ?? []).find((player) => player.uid === snapshot.uid);
  const hardMission = (snapshot.missions[FIXTURE_LOBBY_GAME_ID] ?? []).find(
    (mission) => mission.holderPlayerId === selfSeat?.id && mission.difficulty === "Hard"
  );

  return (
    <aside className="fixture-panel" aria-label="Fixture controls">
      <button type="button" className="fixture-panel__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
        Fixture{heldCount > 0 ? ` · ${heldCount} held` : ""}
      </button>
      {open ? (
        <div className="fixture-panel__body">
          <p className="fixture-panel__note">
            Preview data only — no Firebase. Device <code>{snapshot.uid}</code>
          </p>

          <fieldset>
            <legend>
              Phase of <code>{FIXTURE_LOBBY_CODE}</code>
            </legend>
            {PHASES.map((phase) => (
              <label key={phase}>
                <input
                  type="radio"
                  name="fixture-phase"
                  checked={lobbyGame?.phase === phase}
                  onChange={() => backend.setPhase(FIXTURE_LOBBY_GAME_ID, phase)}
                />
                {phase}
              </label>
            ))}
            <label>
              <input
                type="checkbox"
                checked={Boolean(lobbyGame?.paused)}
                onChange={(event) => backend.setPaused(FIXTURE_LOBBY_GAME_ID, event.target.checked)}
              />
              Paused
            </label>
            <label>
              <input
                type="checkbox"
                checked={snapshot.exactMissionBank}
                onChange={(event) => backend.setExactMissionBank(event.target.checked)}
              />
              Exact Mission Bank (no Reassign pool)
            </label>
          </fieldset>

          <fieldset>
            <legend>Host auth state</legend>
            {HOST_AUTH_MODES.map((mode) => (
              <label key={mode}>
                <input
                  type="radio"
                  name="fixture-host-auth"
                  checked={snapshot.hostAuthState === mode}
                  onChange={() => backend.setHostAuthState(mode)}
                />
                {mode}
              </label>
            ))}
          </fieldset>

          {(Object.keys(REQUEST_LABELS) as FixtureRequestKind[]).map((kind) => (
            <fieldset key={kind}>
              <legend>{REQUEST_LABELS[kind]}</legend>
              {OUTCOMES.map((outcome) => (
                <label key={outcome}>
                  <input
                    type="radio"
                    name={`fixture-${kind}`}
                    checked={snapshot.outcomes[kind] === outcome}
                    onChange={() => backend.setOutcome(kind, outcome)}
                  />
                  {outcome}
                </label>
              ))}
            </fieldset>
          ))}

          <div className="fixture-panel__actions">
            <button type="button" disabled={heldCount === 0} onClick={() => backend.releaseHeld()}>
              Release held requests
            </button>
            <button
              type="button"
              disabled={!hasPendingSubmission}
              onClick={() => backend.resolvePendingSubmission(FIXTURE_LOBBY_GAME_ID, "approve")}
            >
              Approve pending Submission
            </button>
            <button
              type="button"
              disabled={!hasPendingSubmission}
              onClick={() => backend.resolvePendingSubmission(FIXTURE_LOBBY_GAME_ID, "reject")}
            >
              Reject pending Submission
            </button>
            <button
              type="button"
              disabled={!hardMission}
              onClick={() => backend.setMissionVoided(FIXTURE_LOBBY_GAME_ID, "Hard", !hardMission?.voided)}
            >
              {hardMission?.voided ? "Restore Hard Mission" : "Void Hard Mission"}
            </button>
            <button
              type="button"
              disabled={!hardMission}
              onClick={() => backend.applyMixedMissionStates(FIXTURE_LOBBY_GAME_ID)}
            >
              Mixed Mission states
            </button>
            <button type="button" onClick={() => backend.addGuest(playerRosterGameId)}>
              Add Player
            </button>
            <button type="button" onClick={() => backend.clearGuests(playerRosterGameId)}>
              Remove other Players
            </button>
            <button type="button" disabled={!selfSeat} onClick={() => backend.kickSelf(FIXTURE_LOBBY_GAME_ID)}>
              Remove my seat
            </button>
            <button type="button" disabled={!selfSeat} onClick={() => backend.reissueSelf(FIXTURE_LOBBY_GAME_ID)}>
              Reissue my seat
            </button>
            <button
              type="button"
              disabled={!hasHostPendingSubmission}
              onClick={() => backend.clearPendingSubmissions(FIXTURE_IN_PROGRESS_GAME_ID)}
            >
              Clear Host pending queue
            </button>
            <button
              type="button"
              disabled={hostGame?.phase !== "InProgress"}
              onClick={() => backend.addPendingSubmission(FIXTURE_IN_PROGRESS_GAME_ID)}
            >
              Add Host pending Submission
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToPlayerMissions();
                window.location.assign(`/player?code=${FIXTURE_LOBBY_CODE}`);
              }}
            >
              Jump to In Progress (missions)
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToTenPlayerReveal();
                window.location.assign(`/player?code=${FIXTURE_LOBBY_CODE}`);
              }}
            >
              Jump to 10-Player Reveal (Player)
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToTenPlayerReveal();
                window.location.assign("/host");
              }}
            >
              Jump to 10-Player Reveal (Host)
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToHostCreate();
                window.location.assign("/host");
              }}
            >
              Jump to Host Create
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToHostSetup();
                window.location.assign("/host");
              }}
            >
              Jump to Host Setup
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToHostLobby();
                window.location.assign("/host");
              }}
            >
              Jump to Host Lobby
            </button>
            <button
              type="button"
              onClick={() => {
                backend.jumpToHostDashboard();
                window.location.assign("/host");
              }}
            >
              Jump to Host Dashboard
            </button>
            <button type="button" onClick={() => backend.clearHostHistory()}>
              Clear Host history
            </button>
            <button
              type="button"
              disabled={!lobbyGame || (lobbyGame.phase !== "Archived" && lobbyGame.phase !== "Cancelled")}
              onClick={() => backend.deleteClosedGame(FIXTURE_LOBBY_GAME_ID)}
            >
              Delete closed {FIXTURE_LOBBY_CODE}
            </button>
            <button
              type="button"
              onClick={() => {
                backend.switchDevice();
                window.location.reload();
              }}
            >
              Open as new device
            </button>
            <button
              type="button"
              onClick={() => {
                backend.reset();
                window.location.assign("/player");
              }}
            >
              Reset fixture
            </button>
          </div>

          <nav className="fixture-panel__links" aria-label="Fixture join links">
            <a href="/host">Host Live Dashboard · {FIXTURE_IN_PROGRESS_CODE}</a>
            <a href="/host?hostSignInLink=1">Host Email Link return</a>
            <a href={`/player?code=${FIXTURE_LOBBY_CODE}`}>QR link · Lobby {FIXTURE_LOBBY_CODE}</a>
            <a href={`/player?code=${FIXTURE_IN_PROGRESS_CODE}`}>QR link · In Progress {FIXTURE_IN_PROGRESS_CODE}</a>
          </nav>
        </div>
      ) : null}
    </aside>
  );
}
