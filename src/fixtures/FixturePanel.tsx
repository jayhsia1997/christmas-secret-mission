import { useState, useSyncExternalStore } from "react";
import type { GamePhase } from "../domain/game/types";
import {
  FIXTURE_IN_PROGRESS_CODE,
  FIXTURE_LOBBY_CODE,
  FIXTURE_LOBBY_GAME_ID,
  type FixtureBackend,
  type FixtureOutcome,
  type FixtureRequestKind,
} from "./fixtureBackend";

const PHASES: readonly GamePhase[] = ["Lobby", "InProgress", "Reveal", "Results"];
const OUTCOMES: readonly FixtureOutcome[] = ["succeed", "hold", "fail"];
const REQUEST_LABELS: Record<FixtureRequestKind, string> = {
  lookup: "Game Code lookup",
  join: "Join command",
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
            <button type="button" onClick={() => backend.addGuest(FIXTURE_LOBBY_GAME_ID)}>
              Add Player
            </button>
            <button type="button" onClick={() => backend.clearGuests(FIXTURE_LOBBY_GAME_ID)}>
              Remove other Players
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
            <a href={`/player?code=${FIXTURE_LOBBY_CODE}`}>QR link · Lobby {FIXTURE_LOBBY_CODE}</a>
            <a href={`/player?code=${FIXTURE_IN_PROGRESS_CODE}`}>QR link · In Progress {FIXTURE_IN_PROGRESS_CODE}</a>
          </nav>
        </div>
      ) : null}
    </aside>
  );
}
