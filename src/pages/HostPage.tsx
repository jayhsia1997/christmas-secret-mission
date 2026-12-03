import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../components/Icon";
import type { Prize, PrizeRecipient } from "../domain/game/types";
import { completeHostEmailLinkSignIn, isHostEmailSignInLink, readEmailForSignIn } from "../firebase/auth/emailLink";
import { firebaseInit } from "../firebase/client";
import { useGamePlayers } from "../hooks/useGamePlayers";
import { useHostGame } from "../hooks/useHostGame";
import { useHostLive } from "../hooks/useHostLive";
import { useRevealMissions } from "../hooks/useRevealMissions";
import { HostEmailLinkForm } from "./host/HostEmailLinkForm";
import { HostLiveDashboard } from "./host/HostLiveDashboard";
import { HostLobbyPanel } from "./host/HostLobbyPanel";
import { HostRevealPanel } from "./host/HostRevealPanel";
import { HostSetupForm, type AccusationRewardsDraft } from "./host/HostSetupForm";
import { ResultsView } from "./shared/ResultsView";

export function HostPage() {
  const { t } = useTranslation();
  const {
    auth,
    gameState: state,
    players,
    catalog,
    submissions,
    accusations,
    activityLog,
    busy: liveBusy,
    busyAction,
    setActiveGame,
    signOut: hostSignOut,
    approveSubmission,
    rejectSubmission,
    pauseGame,
    resumeGame,
    adjustScore,
    endInProgress,
  } = useHostLive();
  const [needEmailForLink, setNeedEmailForLink] = useState(() => {
    if (!firebaseInit.ok) {
      return false;
    }
    return isHostEmailSignInLink(firebaseInit.clients.auth) && !readEmailForSignIn();
  });
  const [linkError, setLinkError] = useState<string | null>(null);
  const hostUid = auth.status === "signedIn" ? auth.uid : null;
  const {
    busy: lifecycleBusy,
    createGame,
    savePrizes,
    saveAccusationRewards,
    openLobby,
    startGame,
    showResults,
  } = useHostGame(firebaseInit.ok ? hostUid : null, { subscribe: false });
  const lobbyGameId = state.status === "ready" && state.game?.phase === "Lobby" ? state.game.id : null;
  const { busy: playersBusy, kick, reissue } = useGamePlayers(firebaseInit.ok ? lobbyGameId : null);
  const revealResultsGameId =
    state.status === "ready" && (state.game?.phase === "Reveal" || state.game?.phase === "Results")
      ? state.game.id
      : null;
  const revealResultsPlayerIds = useMemo(
    () => (revealResultsGameId ? players.map((player) => player.id) : []),
    [players, revealResultsGameId]
  );
  const { missions: revealResultsMissions } = useRevealMissions(
    firebaseInit.ok ? revealResultsGameId : null,
    revealResultsPlayerIds
  );
  const [actionError, setActionError] = useState<string | null>(null);
  const phase = state.status === "ready" ? state.game?.phase : undefined;
  const hideHostChrome =
    phase === "Setup" || phase === "Lobby" || phase === "InProgress" || phase === "Reveal" || phase === "Results";
  const showCompactSignOut = phase === "Setup" || phase === "Lobby";
  const busy = liveBusy || lifecycleBusy;

  useEffect(() => {
    if (!firebaseInit.ok) {
      return;
    }

    const { auth: firebaseAuth } = firebaseInit.clients;
    if (!isHostEmailSignInLink(firebaseAuth)) {
      return;
    }

    const storedEmail = readEmailForSignIn();
    if (!storedEmail) {
      return;
    }

    let cancelled = false;
    void completeHostEmailLinkSignIn(firebaseAuth, storedEmail)
      .then(() => {
        if (!cancelled) {
          window.history.replaceState({}, document.title, "/host");
          setNeedEmailForLink(false);
        }
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setLinkError(error instanceof Error ? error.message : String(error));
          setNeedEmailForLink(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  async function onCreateGame() {
    setActionError(null);
    try {
      const created = await createGame();
      setActiveGame(created);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    }
  }

  async function onSaveAndOpenLobby(prizes: Prize[], accusationRewards: AccusationRewardsDraft) {
    setActionError(null);
    if (state.status !== "ready" || !state.game) {
      return;
    }
    const withRewards = await saveAccusationRewards(accusationRewards, state.game);
    const withPrizes = await savePrizes(prizes, withRewards);
    await openLobby(withPrizes);
  }

  async function onSignOut() {
    await hostSignOut();
  }

  async function runHostAction(action: () => Promise<unknown>) {
    setActionError(null);
    try {
      await action();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    }
  }

  return (
    <section className={`page host-flow mx-auto w-full ${phase === "InProgress" ? "max-w-none" : "max-w-md"}`}>
      {hideHostChrome ? null : (
        <div className="mb-5 flex items-start justify-between gap-3">
          <div>
            <h1 className="font-[family-name:var(--font-display)] text-3xl text-[var(--on-surface)]">
              {t("host.title")}
            </h1>
            <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.subtitle")}</p>
          </div>
          {auth.status === "signedIn" ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="shrink-0 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-sm text-[var(--on-surface)]"
            >
              {t("host.auth.signOut")}
            </button>
          ) : null}
        </div>
      )}
      {showCompactSignOut && auth.status === "signedIn" ? (
        <div className="mb-3 flex justify-end">
          <button
            type="button"
            onClick={() => void onSignOut()}
            className="shrink-0 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-sm text-[var(--on-surface)]"
          >
            {t("host.auth.signOut")}
          </button>
        </div>
      ) : null}

      {auth.status === "unconfigured" ? (
        <p className="text-sm text-[var(--on-surface-variant)]">{t("firebase.unconfigured")}</p>
      ) : null}

      {auth.status === "loading" ? (
        <div
          role="status"
          className="flex items-center gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3 text-sm text-[var(--on-surface-variant)]"
        >
          <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
          <span>{t("host.auth.checking")}</span>
        </div>
      ) : null}

      {linkError ? (
        <p
          className="mb-4 rounded-md border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-sm text-[var(--on-error-container)]"
          role="alert"
        >
          {linkError}
        </p>
      ) : null}

      {auth.status === "signedOut" ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[var(--on-surface-variant)]">
            {needEmailForLink ? t("host.auth.confirmEmail") : t("host.auth.intro")}
          </p>
          <HostEmailLinkForm needEmailForLink={needEmailForLink} />
        </div>
      ) : null}

      {auth.status === "signedIn" ? (
        <div className="flex flex-col gap-4">
          {state.status === "loading" ? (
            <div
              role="status"
              className="flex items-center gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3 text-sm text-[var(--on-surface-variant)]"
            >
              <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
              <span>{t("host.game.loading")}</span>
            </div>
          ) : null}

          {state.status === "error" ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-md border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-sm text-[var(--on-error-container)]"
            >
              <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
              <span>{state.message}</span>
            </div>
          ) : null}

          {state.status === "ready" && !state.game ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-[var(--on-surface-variant)]">{t("host.game.createIntro")}</p>
              {actionError ? (
                <p
                  className="rounded-md border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-sm text-[var(--on-error-container)]"
                  role="alert"
                >
                  {actionError}
                </p>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() => void onCreateGame()}
                className="rounded-lg bg-[var(--primary)] px-4 py-3 text-base font-semibold text-[var(--on-primary)] disabled:opacity-60"
              >
                {busy ? t("host.game.creating") : t("host.game.create")}
              </button>
            </div>
          ) : null}

          {state.status === "ready" && state.game?.phase === "Setup" ? (
            <HostSetupForm
              initialPrizes={state.game.prizes}
              initialAccusationRewards={{
                successPoints: state.game.accusationSuccessPoints,
                failurePoints: state.game.accusationFailurePoints,
                accusationLimit: state.game.accusationLimit,
              }}
              busy={busy}
              onSaveAndOpenLobby={onSaveAndOpenLobby}
            />
          ) : null}

          {state.status === "ready" && state.game?.phase === "Lobby"
            ? (() => {
                const lobbyGame = state.game;
                return (
                  <HostLobbyPanel
                    game={lobbyGame}
                    players={players}
                    busy={busy || playersBusy}
                    onKick={async (playerId) => {
                      await kick(lobbyGame, playerId);
                    }}
                    onReissue={async (playerId) => {
                      await reissue(lobbyGame, playerId);
                    }}
                    onStart={async () => {
                      setActionError(null);
                      await startGame(lobbyGame);
                    }}
                  />
                );
              })()
            : null}

          {state.status === "ready" && state.game?.phase === "InProgress"
            ? (() => {
                const playGame = state.game;
                return (
                  <HostLiveDashboard
                    game={playGame}
                    players={players}
                    catalog={catalog}
                    submissions={submissions}
                    accusations={accusations}
                    activityLog={activityLog}
                    busy={busy || playersBusy}
                    busyAction={busyAction}
                    actionError={actionError}
                    onDismissError={() => setActionError(null)}
                    onSignOut={() => void onSignOut()}
                    onApprove={(submissionId) => runHostAction(() => approveSubmission(playGame, submissionId))}
                    onReject={(submissionId) => runHostAction(() => rejectSubmission(playGame, submissionId))}
                    onPause={() => runHostAction(() => pauseGame(playGame))}
                    onResume={() => runHostAction(() => resumeGame(playGame))}
                    onAdjustScore={(playerId, delta) => runHostAction(() => adjustScore(playGame, playerId, delta))}
                    onEndInProgress={(bulkDismissPending) =>
                      runHostAction(() => endInProgress(playGame, bulkDismissPending))
                    }
                  />
                );
              })()
            : null}

          {state.status === "ready" && state.game?.phase === "Reveal"
            ? (() => {
                const revealGame = state.game;
                return (
                  <div className="flex flex-col gap-4">
                    {actionError ? (
                      <p
                        className="rounded-md border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-sm text-[var(--on-error-container)]"
                        role="alert"
                      >
                        {actionError}
                      </p>
                    ) : null}
                    <HostRevealPanel
                      game={revealGame}
                      players={players}
                      missions={revealResultsMissions}
                      activityLog={activityLog}
                      busy={busy || playersBusy}
                      onShowResults={async (recipients: PrizeRecipient[]) => {
                        setActionError(null);
                        try {
                          await showResults(revealGame, recipients);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                    />
                  </div>
                );
              })()
            : null}

          {state.status === "ready" && state.game?.phase === "Results" ? (
            <ResultsView
              game={state.game}
              players={players}
              missions={revealResultsMissions}
              activityLog={activityLog}
              titleKey="host.results.title"
              introKey="host.results.intro"
            />
          ) : null}
        </div>
      ) : null}
    </section>
  );
}
