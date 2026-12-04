import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router-dom";
import type { GameMission, Player } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";
import { usePlayerJoin } from "../hooks/usePlayerJoin";
import { usePlayerPlay } from "../hooks/usePlayerPlay";
import { useRevealMissions } from "../hooks/useRevealMissions";
import { Icon } from "../components/Icon";
import { PlayerCodeForm } from "./player/PlayerCodeForm";
import { EntryAlert } from "./player/EntryAlert";
import { PlayerEntryLayout } from "./player/PlayerEntryLayout";
import { PlayerLobbyView } from "./player/PlayerLobbyView";
import { PlayerMissionsView } from "./player/PlayerMissionsView";
import { PlayerProfileForm } from "./player/PlayerProfileForm";
import { PlayerRevealView } from "./player/PlayerRevealView";
import { ResultsView } from "./shared/ResultsView";
import { entryLabelSm } from "./player/entryStyles";

export function PlayerPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const initialCode = useMemo(() => params.get("code"), [params]);
  const { state, codeInput, setCodeInput, submitCode, joinWithProfile, switchPlayer, busy } =
    usePlayerJoin(initialCode);
  const inProgressSelf = state.status === "inProgress" ? state.self : null;
  const inProgressGame = state.status === "inProgress" ? state.game : null;
  const inProgressGameId = inProgressGame?.id ?? null;
  const {
    missions,
    catalog,
    submissions,
    accusations,
    submittingMissionId,
    submissionsBusy,
    accusationsBusy,
    createSubmission,
    createAccusation,
  } = usePlayerPlay(inProgressGameId, inProgressSelf);
  const revealGameId = state.status === "inReveal" ? state.game.id : null;
  const revealPlayerIds = state.status === "inReveal" ? state.players.map((player) => player.id) : [];
  const { missions: revealMissions } = useRevealMissions(revealGameId, revealPlayerIds);
  const [actionError, setActionError] = useState<string | null>(null);
  const [switchError, setSwitchError] = useState<{ uid: string; message: string } | null>(null);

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

  if (
    state.status === "unconfigured" ||
    state.status === "needCode" ||
    state.status === "loading" ||
    state.status === "error" ||
    state.status === "notJoinable" ||
    state.status === "needProfile" ||
    state.status === "inLobby"
  ) {
    const entryGame = state.status === "needProfile" || state.status === "inLobby" ? state.game : null;
    return (
      <section className="mx-auto w-full max-w-md">
        <PlayerEntryLayout
          step={state.status === "inLobby" ? "lobby" : "join"}
          lobbyCount={state.status === "inLobby" ? state.players.length : null}
          game={entryGame}
          footerAction={
            state.status === "inLobby" ? (
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    const currentUid = state.uid;
                    setSwitchError(null);
                    void switchPlayer().catch((error: unknown) => {
                      setSwitchError({
                        uid: currentUid,
                        message: error instanceof Error ? error.message : String(error),
                      });
                    });
                  }}
                  className={`inline-flex items-center gap-1 self-start border-0 bg-transparent p-0 ${entryLabelSm} text-[var(--primary)] disabled:cursor-not-allowed disabled:opacity-50`}
                >
                  <Icon
                    name={busy ? "progress_activity" : "person_add"}
                    className={busy ? "icon-spin text-[16px]" : "text-[16px]"}
                  />
                  {t("player.entry.lobby.switchPlayer")}
                </button>
                {switchError?.uid === state.uid ? <EntryAlert>{switchError.message}</EntryAlert> : null}
              </div>
            ) : null
          }
        >
          {state.status === "unconfigured" ? <EntryAlert>{t("firebase.unconfigured")}</EntryAlert> : null}

          {state.status === "needCode" ||
          state.status === "loading" ||
          state.status === "error" ||
          state.status === "notJoinable" ? (
            <PlayerCodeForm
              code={codeInput}
              onCodeChange={setCodeInput}
              onSubmit={onSubmitCode}
              checking={state.status === "loading"}
              error={state.status === "error" || state.status === "notJoinable" ? errorMessage(state.code) : null}
            />
          ) : null}

          {state.status === "needProfile" ? (
            <PlayerProfileForm
              gameCode={state.game.gameCode}
              busy={busy}
              onSubmit={async (input) => {
                await joinWithProfile(input);
              }}
            />
          ) : null}

          {state.status === "inLobby" ? (
            <PlayerLobbyView self={state.self} players={state.players} game={state.game} />
          ) : null}
        </PlayerEntryLayout>
      </section>
    );
  }

  if (state.status === "inProgress" && inProgressGame && inProgressSelf) {
    return (
      <section className="mx-auto w-full max-w-md">
        <PlayerMissionsView
          game={inProgressGame}
          self={inProgressSelf}
          missions={missions}
          catalog={catalog}
          submissions={submissions}
          accusations={accusations}
          players={state.players}
          busy={busy || submissionsBusy || accusationsBusy}
          submittingMissionId={submittingMissionId}
          actionError={actionError}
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
      </section>
    );
  }

  return (
    <section className="page player-flow mx-auto w-full max-w-md">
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
