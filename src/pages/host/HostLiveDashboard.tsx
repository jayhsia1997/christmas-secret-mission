import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { formatSuggestedRemaining, suggestedRemainingMs } from "../../domain/game/suggestedTimer";
import type { Accusation, ActivityLogEntry, Game, Player, Submission } from "../../domain/game/types";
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
  submissions: Submission[];
  accusations: Accusation[];
  activityLog: ActivityLogEntry[];
  busy: boolean;
  busyAction?: string | null;
  actionError?: string | null;
  onDismissError?: () => void;
  onSignOut?: () => void;
  onApprove: (submissionId: string) => Promise<void>;
  onReject: (submissionId: string) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onAdjustScore: (playerId: string, delta: number) => Promise<void>;
  onEndInProgress: (bulkDismissPending: boolean) => Promise<void>;
};

type MainTab = "queue" | "log" | "scores";
type RightPaneTab = "scores" | "catalog";

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

const TAB_SELECTED =
  "rounded-sm bg-[var(--surface-container-lowest)] px-2 py-2 text-xs font-semibold text-[var(--primary)] shadow-xs transition-colors duration-100";
const TAB_IDLE =
  "rounded-sm bg-transparent px-2 py-2 text-xs font-semibold text-[var(--on-surface-variant)] transition-colors duration-100";

export function HostLiveDashboard({
  game,
  players,
  catalog,
  submissions,
  accusations,
  activityLog,
  busy,
  busyAction = null,
  actionError = null,
  onDismissError,
  onSignOut,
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
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [mainTab, setMainTab] = useState<MainTab>("queue");
  const [rightPaneTab, setRightPaneTab] = useState<RightPaneTab>("scores");
  const mainTablistId = useId();
  const rightTablistId = useId();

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
      className={`host-live-dashboard flex w-full flex-col gap-4 ${showConfirmEnd ? "pb-56 sm:pb-44" : "pb-28"}`}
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
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              aria-label={t("host.auth.signOut")}
              className="inline-flex h-9 items-center gap-1 rounded bg-[var(--primary-container)] px-2.5 text-xs font-semibold text-[var(--on-primary-container)]"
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
          className="flex items-start gap-2.5 rounded-md border border-[var(--warning)]/40 bg-[var(--secondary-container)] px-4 py-3 text-sm text-[var(--on-secondary-container)]"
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
          className="flex items-start justify-between gap-2.5 rounded-md border border-[var(--error)]/35 bg-[var(--error-container)] px-4 py-3 text-sm text-[var(--on-error-container)]"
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
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded bg-transparent text-[var(--on-error-container)]"
            >
              <Icon name="close" className="text-[16px]" />
            </button>
          ) : null}
        </div>
      ) : null}

      <section aria-label={t("host.play.statsAria")} className="grid grid-cols-3 gap-2.5 sm:gap-3">
        <div className="flex flex-col gap-1 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
          <span className="text-xs font-semibold text-[var(--on-surface-variant)]">{t("host.play.statPlayers")}</span>
          <span className="font-[family-name:var(--font-mono)] text-[22px] leading-7 font-semibold text-[var(--on-surface)] tabular-nums">
            {players.length}
          </span>
        </div>
        <div
          className={`flex flex-col gap-1 rounded-md border p-3 ${
            pendingSubmissions.length > 0
              ? "border-[var(--warning)]/40 bg-[var(--secondary-container)] text-[var(--on-secondary-container)]"
              : "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] text-[var(--on-surface)]"
          }`}
        >
          <span
            className={`text-xs font-semibold ${
              pendingSubmissions.length > 0
                ? "text-[var(--on-secondary-container)]"
                : "text-[var(--on-surface-variant)]"
            }`}
          >
            {t("host.play.statPending")}
          </span>
          <span className="font-[family-name:var(--font-mono)] text-[22px] leading-7 font-semibold tabular-nums">
            {pendingSubmissions.length}
          </span>
        </div>
        <div className="flex flex-col gap-1 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-3">
          <span className="text-xs font-semibold text-[var(--on-surface-variant)]">{t("host.play.statApproved")}</span>
          <span className="font-[family-name:var(--font-mono)] text-[22px] leading-7 font-semibold text-[var(--primary)] tabular-nums">
            {approvedSubmissionsCount}
          </span>
        </div>
      </section>

      <div
        id={mainTablistId}
        role="tablist"
        aria-label={t("host.play.mainTabsAria")}
        className="grid grid-cols-3 gap-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container)] p-1 lg:hidden"
      >
        {(
          [
            { id: "queue", label: t("host.play.tabQueue", { count: pendingSubmissions.length }) },
            { id: "log", label: t("host.play.tabLog", { count: activityLog.length }) },
            { id: "scores", label: t("host.play.tabScores", { count: players.length }) },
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

      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
        <div id={`${mainTablistId}-panel-queue`} className={mainTab === "queue" ? "min-w-0" : "min-w-0 max-lg:hidden"}>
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

        <div id={`${mainTablistId}-panel-log`} className={mainTab === "log" ? "min-w-0" : "min-w-0 max-lg:hidden"}>
          <HostActivityLogList entries={activityLog} playersById={playersById} />
        </div>

        <div
          id={`${mainTablistId}-panel-scores`}
          className={mainTab === "scores" ? "min-w-0" : "min-w-0 max-lg:hidden"}
        >
          <RightPane
            tablistId={rightTablistId}
            activeTab={rightPaneTab}
            onTabChange={setRightPaneTab}
            scoresContent={
              <HostPlayersPanel
                rankedPlayers={rankedPlayers}
                approvedCountByPlayerId={approvedCountByPlayerId}
                busy={busy}
                onAdjustScore={onAdjustScore}
              />
            }
            catalogContent={<HostCatalogPanel missions={orderedCatalog} locale={locale} />}
          />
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

function RightPane({
  tablistId,
  activeTab,
  onTabChange,
  scoresContent,
  catalogContent,
}: {
  tablistId: string;
  activeTab: RightPaneTab;
  onTabChange: (tab: RightPaneTab) => void;
  scoresContent: ReactNode;
  catalogContent: ReactNode;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3">
      <div
        id={tablistId}
        role="tablist"
        aria-label={t("host.play.rightTabsAria")}
        className="grid grid-cols-2 gap-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container)] p-1"
      >
        {(
          [
            { id: "scores", label: t("host.play.rightTabScores") },
            { id: "catalog", label: t("host.play.rightTabCatalog") },
          ] as const
        ).map((tab) => {
          const selected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`${tablistId}-${tab.id}`}
              aria-selected={selected}
              aria-controls={`${tablistId}-panel-${tab.id}`}
              tabIndex={selected ? 0 : -1}
              onClick={() => onTabChange(tab.id)}
              className={selected ? TAB_SELECTED : TAB_IDLE}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      <div
        role="tabpanel"
        id={`${tablistId}-panel-scores`}
        aria-labelledby={`${tablistId}-scores`}
        hidden={activeTab !== "scores"}
      >
        {scoresContent}
      </div>
      <div
        role="tabpanel"
        id={`${tablistId}-panel-catalog`}
        aria-labelledby={`${tablistId}-catalog`}
        hidden={activeTab !== "catalog"}
      >
        {catalogContent}
      </div>
    </div>
  );
}
