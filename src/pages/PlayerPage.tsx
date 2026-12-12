import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router-dom";
import { Icon } from "../components/Icon";
import type { GameMission, Player } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";
import { usePlayerJoin } from "../hooks/usePlayerJoin";
import { usePlayerPlay } from "../hooks/usePlayerPlay";
import { useRevealMissions } from "../hooks/useRevealMissions";
import { EntryAlert } from "./player/EntryAlert";
import { entryCard, entryLabelSm, entryPrimaryButton } from "./player/entryStyles";
import { PlayerCodeForm } from "./player/PlayerCodeForm";
import { PlayerEntryLayout } from "./player/PlayerEntryLayout";
import { PlayerLobbyView } from "./player/PlayerLobbyView";
import { PlayerMissionCheckView } from "./player/PlayerMissionCheckView";
import { PlayerMissionsView } from "./player/PlayerMissionsView";
import { PlayerProfileForm } from "./player/PlayerProfileForm";
import { PlayerRevealView } from "./player/PlayerRevealView";
import { ResultsView } from "./shared/ResultsView";

export function PlayerPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const initialCode = useMemo(() => params.get("code"), [params]);
  const { state, codeInput, setCodeInput, submitCode, clearCode, joinWithProfile, switchPlayer, busy } =
    usePlayerJoin(initialCode);
  const playSelf = state.status === "inProgress" || state.status === "inMissionCheck" ? state.self : null;
  const playGame = state.status === "inProgress" || state.status === "inMissionCheck" ? state.game : null;
  const playGameId = playGame?.id ?? null;
  const {
    missions,
    catalog,
    submissions,
    accusations,
    submittingMissionId,
    submissionsBusy,
    accusationsBusy,
    confirmBusy,
    createSubmission,
    createAccusation,
    confirmMissions,
    revokeConfirmMissions,
  } = usePlayerPlay(playGameId, playSelf, { catalogEnabled: state.status === "inProgress" });
  const revealResultsGameId = state.status === "inReveal" || state.status === "inResults" ? state.game.id : null;
  const revealResultsPlayers = state.status === "inReveal" || state.status === "inResults" ? state.players : null;
  const revealResultsPlayerIds = useMemo(
    () => (revealResultsPlayers ? revealResultsPlayers.map((player) => player.id) : []),
    [revealResultsPlayers]
  );
  const { missions: revealMissions } = useRevealMissions(revealResultsGameId, revealResultsPlayerIds);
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

  if (state.status === "inMissionCheck" && playGame && playSelf) {
    return (
      <section className="mx-auto w-full max-w-md">
        <PlayerMissionCheckView
          key={`${playGame.id}:${playSelf.id}:check`}
          game={playGame}
          self={playSelf}
          missions={missions}
          busy={confirmBusy}
          onConfirm={async () => {
            await confirmMissions(playGame, playSelf);
          }}
          onRevoke={async () => {
            await revokeConfirmMissions(playGame, playSelf);
          }}
        />
      </section>
    );
  }

  if (state.status === "inProgress" && playGame && playSelf) {
    return (
      <section className="mx-auto w-full max-w-md">
        <PlayerMissionsView
          key={`${playGame.id}:${playSelf.id}`}
          game={playGame}
          self={playSelf}
          missions={missions}
          catalog={catalog}
          submissions={submissions}
          accusations={accusations}
          players={state.players}
          busy={busy || submissionsBusy || accusationsBusy}
          submittingMissionId={submittingMissionId}
          accusing={accusationsBusy}
          onSubmit={async (mission: GameMission) => {
            await createSubmission(playGame, playSelf, mission);
          }}
          onAccuse={async (accused: Player, catalogMission: CatalogMission) => {
            return createAccusation(playGame, playSelf, accused, catalogMission);
          }}
        />
      </section>
    );
  }

  if (state.status === "unavailable") {
    return (
      <section className="page player-flow mx-auto w-full max-w-md">
        <article role="status" className={`${entryCard} gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--surface-container-high)] px-3 py-1 text-[var(--on-surface-variant)]">
              <Icon name="block" className="text-[14px]" />
              <span className={entryLabelSm}>{t("player.unavailable.badge")}</span>
            </span>
            <span className="rounded bg-[var(--surface-container-low)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-surface-variant)] tabular-nums">
              {state.gameCode}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="player-entry__title">{t("player.unavailable.title")}</h1>
            <p className="player-entry__intro">{t("player.unavailable.description")}</p>
          </div>
          <div className="flex flex-col gap-2">
            <Link to="/" className={`${entryPrimaryButton} no-underline`}>
              <Icon name="home" className="text-[18px]" />
              <span>{t("player.unavailable.backHome")}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                clearCode();
                setParams({}, { replace: true });
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)]"
            >
              <Icon name="qr_code_2" className="text-[18px]" />
              <span>{t("player.unavailable.joinAnother")}</span>
            </button>
          </div>
        </article>
      </section>
    );
  }

  if (state.status === "cancelled") {
    return (
      <section className="page player-flow mx-auto w-full max-w-md">
        <article role="status" className={`${entryCard} gap-4`}>
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--error-container)] px-3 py-1 text-[var(--on-error-container)]">
              <Icon name="cancel" className="text-[14px]" />
              <span className={entryLabelSm}>{t("player.cancelled.badge")}</span>
            </span>
            <span className="rounded bg-[var(--surface-container-low)] px-2 py-0.5 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-surface-variant)] tabular-nums">
              {state.game.gameCode}
            </span>
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="player-entry__title">{t("player.cancelled.title")}</h1>
            <p className="player-entry__intro">{t("player.cancelled.description")}</p>
          </div>
          <div className="flex flex-col gap-2">
            <Link to="/" className={`${entryPrimaryButton} no-underline`}>
              <Icon name="home" className="text-[18px]" />
              <span>{t("player.cancelled.backHome")}</span>
            </Link>
            <button
              type="button"
              onClick={() => {
                clearCode();
                setParams({}, { replace: true });
              }}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-2.5 text-[14px] leading-[18px] font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)]"
            >
              <Icon name="qr_code_2" className="text-[18px]" />
              <span>{t("player.cancelled.joinAnother")}</span>
            </button>
          </div>
        </article>
      </section>
    );
  }

  return (
    <section className="page player-flow mx-auto w-full max-w-md">
      {state.status === "inReveal" ? (
        <PlayerRevealView
          gameId={state.game.id}
          missions={revealMissions}
          players={state.players}
          gameCode={state.game.gameCode}
          selfPlayerId={state.self.id}
        />
      ) : null}

      {state.status === "inResults" ? (
        <ResultsView
          game={state.game}
          players={state.players}
          missions={revealMissions}
          titleKey="player.results.title"
          introKey="player.results.intro"
          selfPlayerId={state.self.id}
        />
      ) : null}
    </section>
  );
}
