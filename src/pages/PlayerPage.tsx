import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import type { GameMission, Player } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";
import { useGameAccusations } from "../hooks/useGameAccusations";
import { useGameSubmissions } from "../hooks/useGameSubmissions";
import { usePlayerJoin } from "../hooks/usePlayerJoin";
import { usePlayerMissions } from "../hooks/usePlayerMissions";
import { useRevealMissions } from "../hooks/useRevealMissions";
import { PlayerCodeForm } from "./player/PlayerCodeForm";
import { PlayerLobbyView } from "./player/PlayerLobbyView";
import { PlayerMissionsView } from "./player/PlayerMissionsView";
import { PlayerProfileForm } from "./player/PlayerProfileForm";
import { PlayerRevealView } from "./player/PlayerRevealView";
import { ResultsView } from "./shared/ResultsView";

export function PlayerPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const initialCode = useMemo(() => params.get("code"), [params]);
  const { state, codeInput, setCodeInput, submitCode, joinWithProfile, switchPlayer, busy } =
    usePlayerJoin(initialCode);
  const inProgressSelf = state.status === "inProgress" ? state.self : null;
  const inProgressGame = state.status === "inProgress" ? state.game : null;
  const inProgressGameId = inProgressGame?.id ?? null;
  const { missions, catalog } = usePlayerMissions(inProgressGameId, inProgressSelf?.id ?? null);
  const {
    submissions,
    busy: submissionsBusy,
    createSubmission,
  } = useGameSubmissions(inProgressGameId, inProgressSelf?.uid ?? null);
  const {
    accusations,
    busy: accusationsBusy,
    createAccusation,
  } = useGameAccusations(inProgressGameId, inProgressSelf?.uid ?? null);
  const revealGameId = state.status === "inReveal" ? state.game.id : null;
  const revealPlayerIds = state.status === "inReveal" ? state.players.map((player) => player.id) : [];
  const { missions: revealMissions } = useRevealMissions(revealGameId, revealPlayerIds);
  const [actionError, setActionError] = useState<string | null>(null);
  const hidePlayerChrome = state.status === "inReveal" || state.status === "inResults";

  function onSubmitCode(code: string) {
    const next = submitCode(code);
    if (!next) {
      return;
    }
    setParams({ code: next }, { replace: true });
  }

  function errorMessage(code: string) {
    return t(`player.errors.${code}`);
  }

  return (
    <section className="page player-flow mx-auto w-full max-w-md">
      {hidePlayerChrome ? null : (
        <header className="mb-5">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
            {t("player.phaseEyebrow")}
          </p>
          <h1 className="mt-1 font-[family-name:var(--font-display)] text-3xl text-[var(--on-surface)]">
            {t("player.title")}
          </h1>
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("player.subtitle")}</p>
        </header>
      )}

      {state.status === "unconfigured" ? (
        <p className="text-sm text-[var(--on-surface-variant)]">{t("firebase.unconfigured")}</p>
      ) : null}

      {state.status === "needCode" ? (
        <PlayerCodeForm code={codeInput} onCodeChange={setCodeInput} onSubmit={onSubmitCode} />
      ) : null}

      {state.status === "loading" ? (
        <p className="text-sm text-[var(--on-surface-variant)]">{t("player.join.loading")}</p>
      ) : null}

      {state.status === "error" ? (
        <div className="flex flex-col gap-4">
          <p
            className="rounded border border-[var(--error)]/40 bg-[var(--error-container)] px-3 py-2 text-sm text-[var(--on-error-container)]"
            role="alert"
          >
            {errorMessage(state.code)}
          </p>
          <PlayerCodeForm code={codeInput} onCodeChange={setCodeInput} onSubmit={onSubmitCode} />
        </div>
      ) : null}

      {state.status === "notJoinable" ? (
        <div className="flex flex-col gap-4">
          <p
            className="rounded border border-[var(--error)]/40 bg-[var(--error-container)] px-3 py-2 text-sm text-[var(--on-error-container)]"
            role="alert"
          >
            {errorMessage(state.code)}
          </p>
          <PlayerCodeForm code={codeInput} onCodeChange={setCodeInput} onSubmit={onSubmitCode} />
        </div>
      ) : null}

      {state.status === "needProfile" ? (
        <PlayerProfileForm
          busy={busy}
          onSubmit={async (input) => {
            await joinWithProfile(input);
          }}
        />
      ) : null}

      {state.status === "inLobby" ? (
        <PlayerLobbyView
          self={state.self}
          players={state.players}
          game={state.game}
          busy={busy}
          onSwitchPlayer={switchPlayer}
        />
      ) : null}

      {state.status === "inProgress" && inProgressGame && inProgressSelf ? (
        <div className="flex flex-col gap-4">
          {actionError ? (
            <p
              className="rounded border border-[var(--error)]/40 bg-[var(--error-container)] px-3 py-2 text-sm text-[var(--on-error-container)]"
              role="alert"
            >
              {actionError}
            </p>
          ) : null}
          <PlayerMissionsView
            missions={missions}
            catalog={catalog}
            submissions={submissions}
            accusations={accusations}
            players={state.players}
            selfId={inProgressSelf.id}
            paused={inProgressGame.paused}
            busy={busy || submissionsBusy || accusationsBusy}
            score={inProgressSelf.score}
            accusationSuccessPoints={inProgressGame.accusationSuccessPoints}
            accusationFailurePoints={inProgressGame.accusationFailurePoints}
            accusationLimit={inProgressGame.accusationLimit}
            onSubmit={async (mission: GameMission) => {
              setActionError(null);
              try {
                await createSubmission(inProgressGame, inProgressSelf, mission);
              } catch (error) {
                setActionError(error instanceof Error ? error.message : String(error));
              }
            }}
            onAccuse={async (accused: Player, catalogMission: CatalogMission) => {
              setActionError(null);
              try {
                await createAccusation(inProgressGame, inProgressSelf, accused, catalogMission);
              } catch (error) {
                setActionError(error instanceof Error ? error.message : String(error));
              }
            }}
          />
        </div>
      ) : null}

      {state.status === "inReveal" ? (
        <PlayerRevealView missions={revealMissions} players={state.players} gameCode={state.game.gameCode} />
      ) : null}

      {state.status === "inResults" ? (
        <ResultsView
          game={state.game}
          players={state.players}
          titleKey="player.results.title"
          introKey="player.results.intro"
        />
      ) : null}
    </section>
  );
}
