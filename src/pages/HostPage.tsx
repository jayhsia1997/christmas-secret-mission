import { signOut } from "firebase/auth";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Prize, PrizeRecipient } from "../domain/game/types";
import { completeHostEmailLinkSignIn, isHostEmailSignInLink, readEmailForSignIn } from "../firebase/auth/emailLink";
import { firebaseInit } from "../firebase/client";
import { useActivityLog } from "../hooks/useActivityLog";
import { useAuthUser } from "../hooks/useAuthUser";
import { useGameAccusations } from "../hooks/useGameAccusations";
import { useGameCatalog } from "../hooks/useGameCatalog";
import { useGamePlayers } from "../hooks/useGamePlayers";
import { useGameSubmissions } from "../hooks/useGameSubmissions";
import { useHostGame } from "../hooks/useHostGame";
import { useRevealMissions } from "../hooks/useRevealMissions";
import { HostEmailLinkForm } from "./host/HostEmailLinkForm";
import { HostLiveDashboard } from "./host/HostLiveDashboard";
import { HostLobbyPanel } from "./host/HostLobbyPanel";
import { HostRevealPanel } from "./host/HostRevealPanel";
import { HostSetupForm, type AccusationRewardsDraft } from "./host/HostSetupForm";
import { ResultsView } from "./shared/ResultsView";

export function HostPage() {
  const { t } = useTranslation();
  const auth = useAuthUser();
  const [needEmailForLink, setNeedEmailForLink] = useState(() => {
    if (!firebaseInit.ok) {
      return false;
    }
    return isHostEmailSignInLink(firebaseInit.clients.auth) && !readEmailForSignIn();
  });
  const [linkError, setLinkError] = useState<string | null>(null);
  const hostUid = auth.status === "signedIn" ? auth.user.uid : null;
  const {
    state,
    busy,
    createGame,
    savePrizes,
    saveAccusationRewards,
    openLobby,
    startGame,
    pauseGame,
    resumeGame,
    adjustScore,
    endInProgress,
    showResults,
  } = useHostGame(hostUid);
  const trackedGameId =
    state.status === "ready" &&
    state.game &&
    (state.game.phase === "Lobby" ||
      state.game.phase === "InProgress" ||
      state.game.phase === "Reveal" ||
      state.game.phase === "Results")
      ? state.game.id
      : null;
  const { players, busy: playersBusy, kick, reissue } = useGamePlayers(trackedGameId);
  const playGameId = state.status === "ready" && state.game?.phase === "InProgress" ? state.game.id : null;
  const catalog = useGameCatalog(playGameId);
  const { submissions, busy: submissionsBusy, approveSubmission, rejectSubmission } = useGameSubmissions(playGameId);
  const { accusations, busy: accusationsBusy } = useGameAccusations(playGameId);
  const activityLogGameId =
    state.status === "ready" &&
    state.game &&
    (state.game.phase === "InProgress" || state.game.phase === "Reveal" || state.game.phase === "Results")
      ? state.game.id
      : null;
  const activityLog = useActivityLog(activityLogGameId);
  const revealResultsGameId =
    state.status === "ready" && (state.game?.phase === "Reveal" || state.game?.phase === "Results")
      ? state.game.id
      : null;
  const revealResultsPlayerIds = useMemo(
    () => (revealResultsGameId ? players.map((player) => player.id) : []),
    [players, revealResultsGameId]
  );
  const { missions: revealResultsMissions } = useRevealMissions(revealResultsGameId, revealResultsPlayerIds);
  const [actionError, setActionError] = useState<string | null>(null);
  const phase = state.status === "ready" ? state.game?.phase : undefined;
  const hideHostChrome =
    phase === "Setup" || phase === "Lobby" || phase === "InProgress" || phase === "Reveal" || phase === "Results";
  const showCompactSignOut = phase === "Setup" || phase === "Lobby";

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
      await createGame();
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    }
  }

  async function onSaveAndOpenLobby(prizes: Prize[], accusationRewards: AccusationRewardsDraft) {
    setActionError(null);
    const withRewards = await saveAccusationRewards(accusationRewards);
    const withPrizes = await savePrizes(prizes, withRewards);
    await openLobby(withPrizes);
  }

  async function onSignOut() {
    if (!firebaseInit.ok) {
      return;
    }
    await signOut(firebaseInit.clients.auth);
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
        <p className="text-sm text-[var(--muted)]">{t("firebase.unconfigured")}</p>
      ) : null}

      {auth.status === "loading" ? <p className="text-sm text-[var(--muted)]">{t("host.auth.checking")}</p> : null}

      {linkError ? (
        <p className="mb-4 text-sm text-red-300" role="alert">
          {linkError}
        </p>
      ) : null}

      {auth.status === "signedOut" ? (
        <div className="flex flex-col gap-4">
          <p className="text-sm text-[var(--muted)]">
            {needEmailForLink ? t("host.auth.confirmEmail") : t("host.auth.intro")}
          </p>
          <HostEmailLinkForm needEmailForLink={needEmailForLink} />
        </div>
      ) : null}

      {auth.status === "signedIn" ? (
        <div className="flex flex-col gap-4">
          {state.status === "loading" ? <p className="text-sm text-[var(--muted)]">{t("host.game.loading")}</p> : null}

          {state.status === "error" ? (
            <p className="text-sm text-red-300" role="alert">
              {state.message}
            </p>
          ) : null}

          {state.status === "ready" && !state.game ? (
            <div className="flex flex-col gap-4">
              <p className="text-sm text-[var(--muted)]">{t("host.game.createIntro")}</p>
              {actionError ? (
                <p className="text-sm text-red-300" role="alert">
                  {actionError}
                </p>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() => void onCreateGame()}
                className="rounded-lg bg-[var(--accent)] px-4 py-3 text-base font-semibold text-[var(--accent-ink)] disabled:opacity-60"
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
                  <div className="flex flex-col gap-4">
                    {actionError ? (
                      <p className="text-sm text-red-300" role="alert">
                        {actionError}
                      </p>
                    ) : null}
                    <HostLiveDashboard
                      game={playGame}
                      players={players}
                      catalog={catalog}
                      submissions={submissions}
                      accusations={accusations}
                      activityLog={activityLog}
                      busy={busy || playersBusy || submissionsBusy || accusationsBusy}
                      onSignOut={() => void onSignOut()}
                      onApprove={async (submissionId) => {
                        setActionError(null);
                        try {
                          await approveSubmission(playGame, submissionId);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                      onReject={async (submissionId) => {
                        setActionError(null);
                        try {
                          await rejectSubmission(playGame, submissionId);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                      onPause={async () => {
                        setActionError(null);
                        try {
                          await pauseGame(playGame);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                      onResume={async () => {
                        setActionError(null);
                        try {
                          await resumeGame(playGame);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                      onAdjustScore={async (playerId, delta) => {
                        setActionError(null);
                        try {
                          await adjustScore(playGame, playerId, delta);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                      onEndInProgress={async (bulkDismissPending) => {
                        setActionError(null);
                        try {
                          await endInProgress(playGame, bulkDismissPending);
                        } catch (error) {
                          setActionError(error instanceof Error ? error.message : String(error));
                        }
                      }}
                    />
                  </div>
                );
              })()
            : null}

          {state.status === "ready" && state.game?.phase === "Reveal"
            ? (() => {
                const revealGame = state.game;
                return (
                  <div className="flex flex-col gap-4">
                    {actionError ? (
                      <p className="text-sm text-red-300" role="alert">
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
