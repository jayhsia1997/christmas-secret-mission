import { useEffect, useId, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { formatSuggestedRemaining, suggestedRemainingMs } from "../../domain/game/suggestedTimer";
import type { Accusation, ActivityLogEntry, Game, GameMission, Player, Submission } from "../../domain/game/types";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";
import { HostActivityLogList } from "./HostActivityLogList";
import { HostBottomActionBar } from "./HostBottomActionBar";
import { HostCatalogPanel } from "./HostCatalogPanel";
import { HostPlayersPanel } from "./HostPlayersPanel";
import { HostSubmissionQueue } from "./HostSubmissionQueue";

type Props = {
  game: Game;
  players: Player[];
  catalog: CatalogMission[];
  /** Holder Missions for Host Catalog mapping during In Progress. */
  assignedMissions?: GameMission[];
  submissions: Submission[];
  accusations: Accusation[];
  activityLog: ActivityLogEntry[];
  busy: boolean;
  busyAction?: string | null;
  actionError?: string | null;
  onDismissError?: () => void;
  onSignOut?: () => void;
  onOpenHistory?: () => void;
  onApprove: (submissionId: string) => Promise<void>;
  onReject: (submissionId: string) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onAdjustScore: (playerId: string, delta: number) => Promise<void>;
  onEndInProgress: (bulkDismissPending: boolean) => Promise<void>;
};

type MainTab = "queue" | "scores" | "catalog" | "log";

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

const TAB_SELECTED =
  "rounded-md border-0 bg-[var(--surface-container-lowest)] px-2 py-2 text-xs font-semibold text-[var(--primary)] shadow-xs transition-colors duration-100";
const TAB_IDLE =
  "rounded-md border-0 bg-transparent px-2 py-2 text-xs font-semibold text-[var(--on-surface-variant)] transition-colors duration-100";

export function HostLiveDashboard({
  game,
  players,
  catalog,
  assignedMissions = [],
  submissions,
  accusations,
  activityLog,
  busy,
  busyAction = null,
  actionError = null,
  onDismissError,
  onSignOut,
  onOpenHistory,
  onApprove,
  onReject,
  onPause,
  onResume,
  onAdjustScore,
  onEndInProgress,
}: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const catalogById = useMemo(() => new Map(catalog.map((mission) => [mission.id, mission])), [catalog]);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const holdersByMissionId = useMemo(() => {
    const map = new Map<string, string>();
    for (const mission of assignedMissions) {
      const holder = playersById.get(mission.holderPlayerId);
      if (holder) {
        map.set(mission.id, holder.nickname);
      }
    }
    return map;
  }, [assignedMissions, playersById]);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [mainTab, setMainTab] = useState<MainTab>("queue");
  const mainTablistId = useId();

  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const pendingSubmissions = useMemo(
    () => submissions.filter((submission) => submission.status === "pending").sort((a, b) => a.id.localeCompare(b.id)),
    [submissions]
  );

  const approvedSubmissionsCount = useMemo(
    () => submissions.filter((submission) => submission.status === "approved").length,
    [submissions]
  );

  const approvedCountByPlayerId = useMemo(() => {
    const counts = new Map<string, number>();
    for (const submission of submissions) {
      if (submission.status === "approved") {
        counts.set(submission.playerId, (counts.get(submission.playerId) ?? 0) + 1);
      }
    }
    return counts;
  }, [submissions]);

  const pendingAccusations = useMemo(
    () => accusations.filter((accusation) => accusation.status === "pending"),
    [accusations]
  );

  const pendingCount = pendingSubmissions.length + pendingAccusations.length;
  const showConfirmEnd = confirmEnd && pendingCount > 0;

  useEffect(() => {
    if (pendingCount === 0) {
      setConfirmEnd(false);
    }
  }, [pendingCount]);

  const rankedPlayers = useMemo(
    () => [...players].sort((a, b) => b.score - a.score || a.nickname.localeCompare(b.nickname)),
    [players]
  );

  const orderedCatalog = useMemo(
    () =>
      [...catalog].sort((a, b) => {
        const byDifficulty = DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty);
        if (byDifficulty !== 0) {
          return byDifficulty;
        }
        return a.id.localeCompare(b.id);
      }),
    [catalog]
  );

  const remainingMs = suggestedRemainingMs(game, nowMs);
  const timerShort =
    remainingMs == null
      ? "—"
      : remainingMs <= 0
        ? t("host.play.timerElapsedShort")
        : formatSuggestedRemaining(remainingMs);
  const timerAriaLabel =
    remainingMs == null
      ? t("host.play.timerUnavailable")
      : remainingMs <= 0
        ? t("host.play.timerElapsed")
        : t("host.play.timerRemaining", { time: formatSuggestedRemaining(remainingMs) });

  async function handleEndClick() {
    if (pendingCount > 0 && !showConfirmEnd) {
      setConfirmEnd(true);
      return;
    }

    setConfirmEnd(false);
    await onEndInProgress(pendingCount > 0);
  }

  return (
    <section
      className={`host-live-dashboard flex w-full flex-col gap-5 ${showConfirmEnd ? "pb-56 sm:pb-44" : "pb-28"}`}
    >
      <header className="host-phase-status">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-semibold text-[var(--on-primary)]/85">
            <span>{t("host.play.eyebrow")}</span>
            <span aria-hidden="true">•</span>
            <span className="font-[family-name:var(--font-mono)] tracking-[0.06em] tabular-nums">
              <span className="sr-only">{t("host.play.gameCodeLabel")}: </span>
              {game.gameCode}
            </span>
          </div>
          <h1 className="player-entry__headline text-[var(--on-primary)]">
            {game.paused ? t("host.play.headingPaused") : t("host.play.headingActive")}
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            aria-label={timerAriaLabel}
            title={t("host.play.timerHint")}
            className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary-container)] px-3 py-1 font-[family-name:var(--font-mono)] text-xs font-semibold text-[var(--on-secondary-container)] tabular-nums"
          >
            <Icon name="timer" className="text-[15px]" />
            <span>{timerShort}</span>
          </span>
          {onOpenHistory ? (
            <button
              type="button"
              onClick={onOpenHistory}
              aria-label={t("host.history.openButton")}
              className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
            >
              <Icon name="history" className="text-[16px]" />
              <span className="hidden sm:inline">{t("host.history.openButton")}</span>
            </button>
          ) : null}
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={t("host.auth.signOut")}
              className="inline-flex h-9 items-center gap-1 rounded-md border-0 bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
            >
              <Icon name="logout" className="text-[16px]" />
              <span className="hidden sm:inline">{t("host.auth.signOut")}</span>
            </button>
          ) : null}
        </div>
      </header>

      {game.paused ? (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[var(--warning)]/40 bg-[var(--secondary-container)] px-4 py-3 text-sm text-[var(--on-secondary-container)]"
        >
          <Icon name="pause_circle" className="mt-0.5 shrink-0 text-[20px] text-[var(--secondary)]" />
          <p className="player-entry__text font-medium text-[var(--on-secondary-container)]">
            {t("host.play.pausedBanner")}
          </p>
        </div>
      ) : null}

      {actionError ? (
        <div
          role="alert"
          className="flex items-start justify-between gap-2.5 rounded-xl border border-[var(--error)]/35 bg-[var(--error-container)] px-4 py-3 text-sm text-[var(--on-error-container)]"
        >
          <div className="flex items-start gap-2">
            <Icon name="error" className="mt-0.5 shrink-0 text-[18px]" />
            <p className="player-entry__text font-medium text-[var(--on-error-container)]">{actionError}</p>
          </div>
          {onDismissError ? (
            <button
              type="button"
              aria-label={t("host.play.dismissError")}
              onClick={onDismissError}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded border-0 bg-transparent p-0 text-[var(--on-error-container)]"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          ) : null}
        </div>
      ) : null}

      <section aria-label={t("host.play.statsAria")} className="grid grid-cols-3 gap-2.5 sm:gap-5">
        <div className="flex items-center gap-3 rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3.5 sm:p-5">
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--surface-container-low)] text-[var(--on-surface-variant)] sm:inline-flex">
            <Icon name="group" className="text-[22px]" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="font-[family-name:var(--font-mono)] text-xl leading-7 font-bold text-[var(--on-surface)] tabular-nums sm:text-2xl">
              {players.length}
            </span>
            <span className="truncate text-xs font-medium text-[var(--on-surface-variant)]">
              {t("host.play.statPlayers")}
            </span>
          </div>
        </div>

        <div
          className={`flex items-center gap-3 rounded-xl border p-3.5 sm:p-5 ${
            pendingSubmissions.length > 0
              ? "border-[var(--warning)]/40 bg-[var(--secondary-container)]/55 text-[var(--on-secondary-container)]"
              : "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] text-[var(--on-surface)]"
          }`}
        >
          <span
            className={`hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg sm:inline-flex ${
              pendingSubmissions.length > 0
                ? "bg-[var(--secondary-container)] text-[var(--on-secondary-container)]"
                : "bg-[var(--surface-container-low)] text-[var(--on-surface-variant)]"
            }`}
          >
            <Icon name="assignment" className="text-[22px]" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="font-[family-name:var(--font-mono)] text-xl leading-7 font-bold tabular-nums sm:text-2xl">
              {pendingSubmissions.length}
            </span>
            <span
              className={`truncate text-xs font-medium ${
                pendingSubmissions.length > 0
                  ? "text-[var(--on-secondary-container)]"
                  : "text-[var(--on-surface-variant)]"
              }`}
            >
              {t("host.play.statPending")}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-xl border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3.5 sm:p-5">
          <span className="hidden h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[var(--primary-container)] text-[var(--on-primary-container)] sm:inline-flex">
            <Icon name="task_alt" className="text-[22px]" />
          </span>
          <div className="flex min-w-0 flex-col">
            <span className="font-[family-name:var(--font-mono)] text-xl leading-7 font-bold text-[var(--primary)] tabular-nums sm:text-2xl">
              {approvedSubmissionsCount}
            </span>
            <span className="truncate text-xs font-medium text-[var(--on-surface-variant)]">
              {t("host.play.statApproved")}
            </span>
          </div>
        </div>
      </section>

      <div
        id={mainTablistId}
        role="tablist"
        aria-label={t("host.play.mainTabsAria")}
        className="grid grid-cols-4 gap-1 rounded-lg border border-[var(--outline-variant)] bg-[var(--surface-container)] p-1 lg:hidden"
      >
        {(
          [
            { id: "queue", label: t("host.play.tabQueue", { count: pendingSubmissions.length }) },
            { id: "scores", label: t("host.play.tabScores", { count: players.length }) },
            { id: "catalog", label: t("host.play.tabCatalog") },
            { id: "log", label: t("host.play.tabLog", { count: activityLog.length }) },
          ] as const
        ).map((tab) => {
          const selected = mainTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${mainTablistId}-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${mainTablistId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => setMainTab(tab.id)}
              className={selected ? TAB_SELECTED : TAB_IDLE}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-12 lg:items-stretch">
        <div
          id={`${mainTablistId}-panel-scores`}
          className={mainTab === "scores" ? "min-w-0 lg:col-span-4" : "min-w-0 max-lg:hidden lg:col-span-4"}
        >
          <HostPlayersPanel
            rankedPlayers={rankedPlayers}
            approvedCountByPlayerId={approvedCountByPlayerId}
            busy={busy}
            onAdjustScore={onAdjustScore}
          />
        </div>

        <div
          id={`${mainTablistId}-panel-queue`}
          className={mainTab === "queue" ? "min-w-0 lg:col-span-4" : "min-w-0 max-lg:hidden lg:col-span-4"}
        >
          <HostSubmissionQueue
            pendingSubmissions={pendingSubmissions}
            playersById={playersById}
            catalogById={catalogById}
            locale={locale}
            busy={busy}
            busyAction={busyAction}
            onApprove={onApprove}
            onReject={onReject}
          />
        </div>

        <div
          id={`${mainTablistId}-panel-catalog`}
          className={mainTab === "catalog" ? "min-w-0 lg:col-span-4" : "min-w-0 max-lg:hidden lg:col-span-4"}
        >
          <HostCatalogPanel missions={orderedCatalog} locale={locale} holdersByMissionId={holdersByMissionId} />
        </div>

        <div
          id={`${mainTablistId}-panel-log`}
          className={mainTab === "log" ? "min-w-0 lg:col-span-12" : "min-w-0 max-lg:hidden lg:col-span-12"}
        >
          <HostActivityLogList entries={activityLog} playersById={playersById} />
        </div>
      </div>

      <HostBottomActionBar
        paused={game.paused}
        busy={busy}
        busyAction={busyAction}
        confirmEnd={showConfirmEnd}
        pendingCount={pendingCount}
        onPause={onPause}
        onResume={onResume}
        onEndClick={() => void handleEndClick()}
        onCancelEnd={() => setConfirmEnd(false)}
      />
    </section>
  );
}
