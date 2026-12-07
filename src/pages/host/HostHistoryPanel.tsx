import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import { isClosedPhase, type Game } from "../../domain/game/types";
import type { HostHistoryDetailState, HostHistoryListState } from "../../hooks/useHostHistory";
import { entryCard, entryLabelSm } from "../player/entryStyles";
import { ResultsView } from "../shared/ResultsView";
import { DeleteGameDialog } from "./DeleteGameDialog";
import { HostActivityLogList } from "./HostActivityLogList";

type Props = {
  listState: HostHistoryListState;
  detailState: HostHistoryDetailState;
  currentGame: Game | null;
  deletingGameId: string | null;
  deleteError: string | null;
  onRefresh: () => void;
  onSelectGame: (gameId: string) => void;
  onCloseDetail: () => void;
  onDeleteGame: (gameId: string) => Promise<boolean>;
  onClearDeleteError: () => void;
  onExitHistory: () => void;
  onSignOut: () => void;
};

function formatTimestamp(ms: number | null, locale: string): string | null {
  if (ms === null) {
    return null;
  }
  try {
    return new Intl.DateTimeFormat(locale, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(ms));
  } catch {
    return new Date(ms).toLocaleString();
  }
}

function HistoryErrorAlert({
  message,
  retryLabel,
  disabled,
  onRetry,
}: {
  message: string;
  retryLabel: string;
  disabled?: boolean;
  onRetry: () => void;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--error)]/30 bg-[var(--error-container)] px-4 py-3.5 text-sm text-[var(--on-error-container)]"
    >
      <div className="flex items-start gap-2">
        <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
        <span>{message}</span>
      </div>
      <div>
        <button
          type="button"
          disabled={disabled}
          onClick={onRetry}
          className="inline-flex items-center gap-1.5 rounded bg-[var(--surface-container-lowest)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] disabled:opacity-60"
        >
          <Icon name="refresh" className="text-[16px]" />
          <span>{retryLabel}</span>
        </button>
      </div>
    </div>
  );
}

export function HostHistoryPanel({
  listState,
  detailState,
  currentGame,
  deletingGameId,
  deleteError,
  onRefresh,
  onSelectGame,
  onCloseDetail,
  onDeleteGame,
  onClearDeleteError,
  onExitHistory,
  onSignOut,
}: Props) {
  const { t, i18n } = useTranslation();
  const [confirmDeleteGame, setConfirmDeleteGame] = useState<Game | null>(null);
  const locale = i18n.language || "en";
  const backToHostLabel = currentGame ? t("host.history.backToCurrent") : t("host.history.backToHost");
  const listBusy = listState.status === "loading";
  const deleteBusy = deletingGameId !== null;

  function openDeleteConfirm(game: Game) {
    if (!isClosedPhase(game.phase) || deleteBusy) {
      return;
    }
    onClearDeleteError();
    setConfirmDeleteGame(game);
  }

  function dismissDeleteConfirm() {
    if (deleteBusy) {
      return;
    }
    onClearDeleteError();
    setConfirmDeleteGame(null);
  }

  function confirmDelete() {
    if (!confirmDeleteGame || deleteBusy) {
      return;
    }
    void onDeleteGame(confirmDeleteGame.id).then((deleted) => {
      if (deleted) {
        setConfirmDeleteGame(null);
      }
    });
  }

  const deleteDialog = confirmDeleteGame ? (
    <DeleteGameDialog
      game={confirmDeleteGame}
      deleting={deletingGameId === confirmDeleteGame.id}
      error={deleteError}
      onDismiss={dismissDeleteConfirm}
      onConfirm={confirmDelete}
    />
  ) : null;

  function closedAtText(closedAtMs: number | null): string {
    const formatted = formatTimestamp(closedAtMs, locale);
    return formatted ? t("host.history.closedAt", { time: formatted }) : t("host.history.closedAtUnknown");
  }

  const cancelledPlayersById = useMemo(() => {
    if (detailState.status !== "ready") {
      return new Map();
    }
    return new Map(detailState.detail.players.map((player) => [player.id, player]));
  }, [detailState]);

  if (detailState.status !== "idle") {
    return (
      <div className="flex flex-col gap-4">
        <nav
          aria-label={t("host.history.title")}
          className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2.5"
        >
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onCloseDetail}
              className="inline-flex items-center gap-1.5 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container)]"
            >
              <Icon name="arrow_back" className="text-[16px]" />
              <span>{t("host.history.backToHistory")}</span>
            </button>
            <button
              type="button"
              onClick={onExitHistory}
              className="inline-flex items-center gap-1.5 rounded bg-[var(--primary-container)] px-3 py-1.5 text-xs font-semibold text-[var(--on-primary-container)] transition-colors duration-100"
            >
              <Icon name="sports_esports" className="text-[16px]" />
              <span>{backToHostLabel}</span>
              {currentGame ? (
                <span className="font-[family-name:var(--font-mono)] tracking-[0.06em] tabular-nums">
                  ({currentGame.gameCode})
                </span>
              ) : null}
            </button>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            aria-label={t("host.auth.signOut")}
            className="inline-flex items-center gap-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-2.5 py-1.5 text-xs font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)]"
          >
            <Icon name="logout" className="text-[16px]" />
            <span className="hidden sm:inline">{t("host.auth.signOut")}</span>
          </button>
        </nav>

        {detailState.status === "loading" ? (
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3.5 text-sm text-[var(--on-surface-variant)]"
          >
            <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
            <span>{t("host.history.detailLoading")}</span>
          </div>
        ) : null}

        {detailState.status === "error" ? (
          <HistoryErrorAlert
            message={detailState.message}
            retryLabel={t("host.history.retry")}
            onRetry={() => onSelectGame(detailState.gameId)}
          />
        ) : null}

        {detailState.status === "notFound" ? (
          <article role="status" className={entryCard}>
            <p className="player-entry__intro">{t("host.history.notFound")}</p>
          </article>
        ) : null}

        {detailState.status === "ready" && detailState.detail.game.phase === "Archived" ? (
          <div className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-2.5 text-xs text-[var(--on-surface-variant)]">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 font-semibold text-[var(--primary)]">
                  <Icon name="inventory_2" className="text-[15px]" />
                  <span>{t("host.history.status.Archived")}</span>
                </span>
                <span>{closedAtText(detailState.detail.game.closedAtMs)}</span>
              </div>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => openDeleteConfirm(detailState.detail.game)}
                className="inline-flex items-center gap-1 rounded border border-[var(--error)]/40 bg-[var(--surface-container-lowest)] px-2.5 py-1 text-xs font-semibold text-[var(--error)] transition-colors duration-100 hover:bg-[var(--error-container)] disabled:opacity-60"
              >
                <Icon name="delete_forever" className="text-[15px]" />
                <span>{t("host.history.deleteButton")}</span>
              </button>
            </div>
            <ResultsView
              game={detailState.detail.game}
              players={detailState.detail.players}
              missions={detailState.detail.missions}
              activityLog={detailState.detail.activityLog}
              titleKey="host.history.archivedDetailTitle"
              introKey="host.history.archivedDetailIntro"
            />
          </div>
        ) : null}

        {detailState.status === "ready" && detailState.detail.game.phase === "Cancelled" ? (
          <div className="flex flex-col gap-6 pb-8">
            <header className="-mx-[var(--page-margin)] bg-[var(--surface-container-high)] px-[var(--page-margin)] py-6 text-[var(--on-surface)]">
              <div className="flex items-center justify-between gap-3">
                <span className="inline-flex items-center gap-1 rounded-full bg-[var(--error-container)] px-3 py-1 text-xs font-semibold text-[var(--on-error-container)]">
                  <Icon name="cancel" className="text-[14px]" />
                  <span>{t("host.history.status.Cancelled")}</span>
                </span>
                <span className="font-[family-name:var(--font-mono)] text-sm font-semibold tabular-nums text-[var(--on-surface)]">
                  {detailState.detail.game.gameCode}
                </span>
              </div>
              <h1 className="mt-3 font-[family-name:var(--font-display)] text-[28px] leading-[34px] text-[var(--on-surface)]">
                {t("host.history.cancelledDetailTitle")}
              </h1>
              <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.history.cancelledDetailIntro")}</p>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="m-0 text-xs font-medium text-[var(--on-surface-variant)]">
                  {closedAtText(detailState.detail.game.closedAtMs)}
                </p>
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => openDeleteConfirm(detailState.detail.game)}
                  className="inline-flex items-center gap-1 rounded border border-[var(--error)]/40 bg-[var(--surface-container-lowest)] px-2.5 py-1 text-xs font-semibold text-[var(--error)] transition-colors duration-100 hover:bg-[var(--error-container)] disabled:opacity-60"
                >
                  <Icon name="delete_forever" className="text-[15px]" />
                  <span>{t("host.history.deleteButton")}</span>
                </button>
              </div>
            </header>

            <div
              role="status"
              className="flex items-start gap-2.5 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3 text-sm text-[var(--on-surface-variant)]"
            >
              <Icon name="info" className="mt-0.5 shrink-0 text-[18px] text-[var(--secondary)]" />
              <span>{t("host.history.cancelledNotice")}</span>
            </div>

            <section
              className="flex flex-col gap-3"
              aria-label={t("host.history.cancelledRosterTitle", { count: detailState.detail.players.length })}
            >
              <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--on-surface)] sm:text-2xl">
                {t("host.history.cancelledRosterTitle", { count: detailState.detail.players.length })}
              </h2>
              {detailState.detail.players.length === 0 ? (
                <p className="text-sm text-[var(--on-surface-variant)]">{t("host.history.cancelledRosterEmpty")}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-2 p-0">
                  {detailState.detail.players.map((player) => (
                    <li
                      key={player.id}
                      className="flex items-center gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3"
                    >
                      <PresetAvatar avatarId={player.avatarId} size="sm" />
                      <span className="truncate text-sm font-semibold text-[var(--on-surface)]">{player.nickname}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <HostActivityLogList entries={detailState.detail.activityLog} playersById={cancelledPlayersById} />
          </div>
        ) : null}
        {deleteDialog}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-5 pb-8">
      <header className="host-phase-status">
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className={`${entryLabelSm} text-[var(--on-primary)]/85`}>{t("host.history.eyebrow")}</span>
          <h1 className="player-entry__headline text-[var(--on-primary)]">{t("host.history.title")}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onExitHistory}
            className="inline-flex h-9 items-center gap-1.5 rounded-md border-0 bg-[var(--secondary-container)] px-3 text-xs font-semibold text-[var(--on-secondary-container)]"
          >
            <Icon name="arrow_back" className="text-[16px]" />
            <span>{backToHostLabel}</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            aria-label={t("host.auth.signOut")}
            className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
          >
            <Icon name="logout" className="text-[16px]" />
            <span className="hidden sm:inline">{t("host.auth.signOut")}</span>
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="player-entry__intro flex-1">{t("host.history.intro")}</p>
        <button
          type="button"
          disabled={listBusy}
          onClick={onRefresh}
          className="inline-flex shrink-0 items-center gap-1.5 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)] disabled:opacity-60"
        >
          <Icon
            name={listBusy ? "progress_activity" : "refresh"}
            className={`text-[16px] ${listBusy ? "icon-spin" : ""}`}
          />
          <span>{listBusy ? t("host.history.refreshing") : t("host.history.refresh")}</span>
        </button>
      </div>

      {listState.status === "loading" && listState.games.length === 0 ? (
        <div
          role="status"
          className="flex items-center gap-2.5 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-4 py-3.5 text-sm text-[var(--on-surface-variant)]"
        >
          <Icon name="progress_activity" className="icon-spin text-[18px] text-[var(--primary)]" />
          <span>{t("host.history.loading")}</span>
        </div>
      ) : null}

      {listState.status === "error" ? (
        <HistoryErrorAlert
          message={listState.message}
          retryLabel={t("host.history.retry")}
          disabled={listBusy}
          onRetry={onRefresh}
        />
      ) : null}

      {listState.status === "ready" && listState.games.length === 0 ? (
        <article role="status" className={entryCard}>
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-container)] text-[var(--on-surface-variant)]">
              <Icon name="history" className="text-[20px]" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <h2 className="player-entry__section-title">{t("host.history.emptyTitle")}</h2>
              <p className="player-entry__intro">{t("host.history.emptyBody")}</p>
            </div>
          </div>
        </article>
      ) : null}

      {listState.games.length > 0 ? (
        <ul className="m-0 flex list-none flex-col gap-3 p-0" aria-label={t("host.history.title")}>
          {listState.games.map((game) => {
            const isArchived = game.phase === "Archived";
            const startedLabel = formatTimestamp(game.startedAtMs, locale);
            const statusText = isArchived ? t("host.history.status.Archived") : t("host.history.status.Cancelled");
            return (
              <li
                key={game.id}
                className="flex flex-col gap-3 rounded-[var(--radius-md)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 flex-col gap-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-[family-name:var(--font-mono)] text-lg font-semibold tracking-[0.08em] text-[var(--on-surface)] tabular-nums">
                      {game.gameCode}
                    </span>
                    <span
                      className={
                        isArchived
                          ? "inline-flex items-center gap-1 rounded-full bg-[var(--primary-container)] px-2.5 py-0.5 text-xs font-semibold text-[var(--on-primary-container)]"
                          : "inline-flex items-center gap-1 rounded-full bg-[var(--error-container)] px-2.5 py-0.5 text-xs font-semibold text-[var(--on-error-container)]"
                      }
                    >
                      <Icon name={isArchived ? "inventory_2" : "cancel"} className="text-[13px]" />
                      <span>{statusText}</span>
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--on-surface-variant)]">
                    <span>{closedAtText(game.closedAtMs)}</span>
                    <span aria-hidden="true">•</span>
                    <span>
                      {startedLabel
                        ? t("host.history.startedAt", { time: startedLabel })
                        : t("host.history.neverStarted")}
                    </span>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={listBusy || deleteBusy}
                    onClick={() => onSelectGame(game.id)}
                    aria-label={`${t("host.history.viewRecord")} ${game.gameCode} (${statusText})`}
                    className="inline-flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3.5 py-2 text-xs font-semibold text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container)] disabled:opacity-60 sm:flex-initial"
                  >
                    <span>{t("host.history.viewRecord")}</span>
                    <Icon name="chevron_right" className="text-[16px]" />
                  </button>
                  {isClosedPhase(game.phase) ? (
                    <button
                      type="button"
                      disabled={listBusy || deleteBusy}
                      onClick={() => openDeleteConfirm(game)}
                      aria-label={`${t("host.history.deleteButton")} ${game.gameCode} (${statusText})`}
                      className="inline-flex shrink-0 items-center justify-center gap-1 rounded border border-[var(--error)]/40 bg-[var(--surface-container-lowest)] px-3 py-2 text-xs font-semibold text-[var(--error)] transition-colors duration-100 hover:bg-[var(--error-container)] disabled:opacity-60"
                    >
                      <Icon name="delete_forever" className="text-[16px]" />
                      <span>{t("host.history.deleteButton")}</span>
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      ) : null}
      {deleteDialog}
    </div>
  );
}
