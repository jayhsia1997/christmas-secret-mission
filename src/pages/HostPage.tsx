import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useAppServices } from "../app/services";
import { Icon } from "../components/Icon";
import { isUnfinishedPhase, type Prize, type PrizeRecipient } from "../domain/game/types";
import { useHostHistory } from "../hooks/useHostHistory";
import { useHostLive } from "../hooks/useHostLive";
import { useRevealMissions } from "../hooks/useRevealMissions";
import { ArchiveGameDialog } from "./host/ArchiveGameDialog";
import { CancelGameDialog } from "./host/CancelGameDialog";
import { HostEmailLinkForm } from "./host/HostEmailLinkForm";
import { HostHistoryPanel } from "./host/HostHistoryPanel";
import { HostLiveDashboard } from "./host/HostLiveDashboard";
import { HostLobbyPanel } from "./host/HostLobbyPanel";
import { HostMissionCheckPanel } from "./host/HostMissionCheckPanel";
import { HostRevealPanel } from "./host/HostRevealPanel";
import { HostSetupForm, type AccusationRewardsDraft } from "./host/HostSetupForm";
import { entryCard, entryLabelSm, entryPrimaryButton } from "./player/entryStyles";
import { ResultsView } from "./shared/ResultsView";

export function HostPage() {
  const { t } = useTranslation();
  const { hostLive } = useAppServices();
  const {
    auth,
    gameState: state,
    players,
    catalog,
    submissions,
    accusations,
    activityLog,
    busy,
    busyAction,
    signOut: hostSignOut,
    createGame,
    saveAndOpenLobby,
    assignMissions,
    startInProgress,
    reassignMission,
    kickPlayer,
    reissuePlayer,
    approveSubmission,
    rejectSubmission,
    pauseGame,
    resumeGame,
    adjustScore,
    endInProgress,
    showResults,
    archiveGame,
    cancelGame,
  } = useHostLive();
  const [needEmailForLink, setNeedEmailForLink] = useState(() => {
    if (!hostLive) {
      return false;
    }
    return hostLive.isEmailSignInLink() && !hostLive.readStoredEmailForSignIn();
  });
  const [linkError, setLinkError] = useState<string | null>(null);
  const hostUid = auth.status === "signedIn" ? auth.uid : null;
  const {
    listState: historyListState,
    detailState: historyDetailState,
    deletingGameId: historyDeletingGameId,
    deleteError: historyDeleteError,
    loadHistory,
    openGame: openHistoryGame,
    closeDetail: closeHistoryDetail,
    deleteGame: deleteHistoryGame,
    clearDeleteError: clearHistoryDeleteError,
  } = useHostHistory(hostUid);
  const [viewingHistory, setViewingHistory] = useState(false);
  const revealResultsGameId =
    state.status === "ready" && (state.game?.phase === "Reveal" || state.game?.phase === "Results")
      ? state.game.id
      : null;
  const assignedMissionsGameId =
    state.status === "ready" && (state.game?.phase === "MissionCheck" || state.game?.phase === "InProgress")
      ? state.game.id
      : null;
  const holderMissionsGameId = revealResultsGameId ?? assignedMissionsGameId;
  const holderMissionsPlayerIds = useMemo(
    () => (holderMissionsGameId ? players.map((player) => player.id) : []),
    [players, holderMissionsGameId]
  );
  const { missions: holderMissions } = useRevealMissions(holderMissionsGameId, holderMissionsPlayerIds, "host");
  const revealResultsMissions = revealResultsGameId ? holderMissions : [];
  const assignedMissions = assignedMissionsGameId ? holderMissions : [];
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const currentGame = state.status === "ready" ? state.game : null;
  const phase = currentGame?.phase;
  const isViewingHistory = auth.status === "signedIn" && viewingHistory;
  const hideHostChrome = isViewingHistory || (phase !== undefined && isUnfinishedPhase(phase));
  const wideHostLayout = !isViewingHistory && (phase === "Lobby" || phase === "MissionCheck" || phase === "InProgress");

  useEffect(() => {
    if (auth.status !== "signedIn") {
      setViewingHistory(false);
    }
  }, [auth.status]);

  useEffect(() => {
    setActionError(null);
    setConfirmArchive(false);
    setConfirmCancel(false);
  }, [phase]);

  useEffect(() => {
    if (!hostLive || !hostLive.isEmailSignInLink()) {
      return;
    }

    const storedEmail = hostLive.readStoredEmailForSignIn();
    if (!storedEmail) {
      return;
    }

    let cancelled = false;
    void hostLive
      .completeEmailSignInLink(storedEmail)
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
  }, [hostLive]);

  async function onCreateGame() {
    setActionError(null);
    if (!hostUid) {
      return;
    }
    try {
      await createGame(hostUid);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
    }
  }

  async function onSaveAndOpenLobby(prizes: Prize[], accusationRewards: AccusationRewardsDraft) {
    setActionError(null);
    if (state.status !== "ready" || !state.game) {
      return;
    }
    await saveAndOpenLobby(state.game, accusationRewards, prizes);
  }

  async function onSignOut() {
    setViewingHistory(false);
    await hostSignOut();
  }

  function onOpenHistory() {
    closeHistoryDetail();
    setViewingHistory(true);
    void loadHistory();
  }

  function onExitHistory() {
    closeHistoryDetail();
    setViewingHistory(false);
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
    <section className={`page host-flow mx-auto w-full ${wideHostLayout ? "max-w-none" : "max-w-md"}`}>
      {hideHostChrome ? null : (
        <header className="mb-6 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-[var(--primary-container)] px-3 py-1 text-[var(--on-primary-container)]">
              <Icon name="verified" className="text-[14px]" />
              <span className={entryLabelSm}>
                {auth.status === "signedIn" ? t("host.title") : t("host.auth.eyebrow")}
              </span>
            </span>
            {auth.status === "signedIn" ? (
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  onClick={onOpenHistory}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-[13px] font-semibold text-[var(--on-surface)] transition-colors duration-100 ease-out hover:bg-[var(--surface-container-low)]"
                >
                  <Icon name="history" className="text-[16px]" />
                  <span>{t("host.history.openButton")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-[13px] font-semibold text-[var(--on-surface)] transition-colors duration-100 ease-out hover:bg-[var(--surface-container-low)]"
                >
                  <Icon name="logout" className="text-[16px]" />
                  <span>{t("host.auth.signOut")}</span>
                </button>
              </div>
            ) : null}
          </div>
          <h1 className="player-entry__title">{t("host.title")}</h1>
          <p className="player-entry__intro">{t("host.subtitle")}</p>
        </header>
      )}

      {auth.status === "unconfigured" ? (
        <article role="status" className={`${entryCard} flex-row items-start gap-3`}>
          <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--secondary-container)] text-[var(--on-secondary-container)]">
            <Icon name="warning" className="text-[20px]" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <h2 className="player-entry__section-title">{t("host.auth.unconfiguredTitle")}</h2>
            <p className="player-entry__intro">{t("firebase.unconfigured")}</p>
          </div>
        </article>
      ) : null}

      {auth.status === "loading" ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3.5 text-[14px] text-[var(--on-surface-variant)]"
        >
          <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
          <span>{t("host.auth.checking")}</span>
        </div>
      ) : null}

      {linkError ? (
        <div
          className="mb-4 flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-[14px] leading-[20px] text-[var(--on-error-container)]"
          role="alert"
        >
          <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
          <span>{linkError}</span>
        </div>
      ) : null}

      {auth.status === "signedOut" ? (
        <HostEmailLinkForm
          needEmailForLink={needEmailForLink}
          onCompleted={() => {
            setNeedEmailForLink(false);
            setLinkError(null);
          }}
        />
      ) : null}

      {auth.status === "signedIn" && isViewingHistory ? (
        <HostHistoryPanel
          listState={historyListState}
          detailState={historyDetailState}
          currentGame={currentGame}
          deletingGameId={historyDeletingGameId}
          deleteError={historyDeleteError}
          onRefresh={() => void loadHistory()}
          onSelectGame={(gameId) => void openHistoryGame(gameId)}
          onCloseDetail={closeHistoryDetail}
          onDeleteGame={deleteHistoryGame}
          onClearDeleteError={clearHistoryDeleteError}
          onExitHistory={onExitHistory}
          onSignOut={() => void onSignOut()}
        />
      ) : null}

      {auth.status === "signedIn" ? (
        <div className="flex flex-col gap-4" hidden={isViewingHistory}>
          {state.status === "loading" ? (
            <div
              role="status"
              className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3.5 text-[14px] text-[var(--on-surface-variant)]"
            >
              <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
              <span>{t("host.game.loading")}</span>
            </div>
          ) : null}

          {state.status === "error" ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3 text-[14px] leading-[20px] text-[var(--on-error-container)]"
            >
              <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
              <span>{state.message}</span>
            </div>
          ) : null}

          {state.status === "ready" && !state.game ? (
            <article className={entryCard}>
              <p className="player-entry__intro">{t("host.game.createIntro")}</p>
              {actionError ? (
                <div
                  className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--error)]/30 bg-[var(--error-container)] px-3 py-2.5 text-[14px] text-[var(--on-error-container)]"
                  role="alert"
                >
                  <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
                  <span>{actionError}</span>
                </div>
              ) : null}
              <button type="button" disabled={busy} onClick={() => void onCreateGame()} className={entryPrimaryButton}>
                {busy ? <Icon name="progress_activity" className="icon-spin text-[18px]" /> : null}
                <span>{busy ? t("host.game.creating") : t("host.game.create")}</span>
              </button>
            </article>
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
              onSignOut={() => void onSignOut()}
              onOpenHistory={onOpenHistory}
              onRequestCancel={() => {
                setActionError(null);
                setConfirmCancel(true);
              }}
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
                    busy={busy}
                    onSignOut={() => void onSignOut()}
                    onOpenHistory={onOpenHistory}
                    onRequestCancel={() => {
                      setActionError(null);
                      setConfirmCancel(true);
                    }}
                    onKick={async (playerId) => {
                      await kickPlayer(lobbyGame, playerId);
                    }}
                    onReissue={async (playerId) => {
                      await reissuePlayer(lobbyGame, playerId);
                    }}
                    onStart={async () => {
                      setActionError(null);
                      await assignMissions(lobbyGame);
                    }}
                  />
                );
              })()
            : null}

          {state.status === "ready" && state.game?.phase === "MissionCheck"
            ? (() => {
                const checkGame = state.game;
                return (
                  <HostMissionCheckPanel
                    game={checkGame}
                    players={players}
                    missions={assignedMissions}
                    busy={busy}
                    onSignOut={() => void onSignOut()}
                    onOpenHistory={onOpenHistory}
                    onRequestCancel={() => {
                      setActionError(null);
                      setConfirmCancel(true);
                    }}
                    onReissue={async (playerId) => {
                      await reissuePlayer(checkGame, playerId);
                    }}
                    onReassign={async (playerId, missionId) => {
                      await reassignMission(checkGame, playerId, missionId);
                    }}
                    onStartInProgress={async () => {
                      setActionError(null);
                      await startInProgress(checkGame);
                    }}
                  />
                );
              })()
            : null}

          {confirmCancel &&
          state.status === "ready" &&
          state.game &&
          (state.game.phase === "Setup" || state.game.phase === "Lobby" || state.game.phase === "MissionCheck")
            ? (() => {
                const cancellableGame = state.game;
                return (
                  <CancelGameDialog
                    gameCode={cancellableGame.gameCode}
                    busy={busy}
                    cancelling={busyAction === "cancel"}
                    error={actionError}
                    onDismiss={() => {
                      setActionError(null);
                      setConfirmCancel(false);
                    }}
                    onConfirm={() => {
                      setActionError(null);
                      void cancelGame(cancellableGame)
                        .then((cancelled) => {
                          if (cancelled) {
                            setConfirmCancel(false);
                          }
                        })
                        .catch((error: unknown) => {
                          setActionError(error instanceof Error ? error.message : String(error));
                        });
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
                    key={playGame.id}
                    game={playGame}
                    players={players}
                    catalog={catalog}
                    assignedMissions={assignedMissions}
                    submissions={submissions}
                    accusations={accusations}
                    activityLog={activityLog}
                    busy={busy}
                    busyAction={busyAction}
                    actionError={actionError}
                    onDismissError={() => setActionError(null)}
                    onSignOut={() => void onSignOut()}
                    onOpenHistory={onOpenHistory}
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
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={onOpenHistory}
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)]"
                      >
                        <Icon name="history" className="text-[16px]" />
                        <span>{t("host.history.openButton")}</span>
                      </button>
                    </div>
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
                      busy={busy}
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

          {state.status === "ready" && state.game?.phase === "Results"
            ? (() => {
                const resultsGame = state.game;
                return (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center justify-end">
                      <button
                        type="button"
                        onClick={onOpenHistory}
                        className="inline-flex items-center gap-1.5 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)]"
                      >
                        <Icon name="history" className="text-[16px]" />
                        <span>{t("host.history.openButton")}</span>
                      </button>
                    </div>
                    <ResultsView
                      game={resultsGame}
                      players={players}
                      missions={revealResultsMissions}
                      activityLog={activityLog}
                      titleKey="host.results.title"
                      introKey="host.results.intro"
                      extraBottomPadding
                    />
                    <div className="fixed bottom-0 left-0 right-0 z-10 border-t border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-[var(--page-margin)] pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3">
                      <div className="mx-auto w-full max-w-md">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setActionError(null);
                            setConfirmArchive(true);
                          }}
                          className="inline-flex w-full items-center justify-center gap-2 rounded bg-[var(--primary)] px-4 py-3 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-60"
                        >
                          <Icon name="inventory_2" className="text-[18px]" />
                          <span>{t("host.results.archive")}</span>
                        </button>
                      </div>
                    </div>
                    {confirmArchive ? (
                      <ArchiveGameDialog
                        gameCode={resultsGame.gameCode}
                        busy={busy}
                        archiving={busyAction === "archive"}
                        error={actionError}
                        onCancel={() => {
                          setActionError(null);
                          setConfirmArchive(false);
                        }}
                        onConfirm={() => {
                          setActionError(null);
                          void archiveGame(resultsGame)
                            .then((archived) => {
                              if (archived) {
                                setConfirmArchive(false);
                              }
                            })
                            .catch((error: unknown) => {
                              setActionError(error instanceof Error ? error.message : String(error));
                            });
                        }}
                      />
                    ) : null}
                  </div>
                );
              })()
            : null}
        </div>
      ) : null}
    </section>
  );
}
