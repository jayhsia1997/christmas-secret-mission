import { useEffect, useId, useMemo, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
import { formatSuggestedRemaining, suggestedRemainingMs } from "../../domain/game/suggestedTimer";
import type { Accusation, ActivityLogEntry, Game, Player, Submission } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";
import { HostActivityLogList } from "./HostActivityLogList";

type Props = {
  game: Game;
  players: Player[];
  catalog: CatalogMission[];
  submissions: Submission[];
  accusations: Accusation[];
  activityLog: ActivityLogEntry[];
  busy: boolean;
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
  "rounded-sm bg-[var(--surface-container-lowest)] px-2 py-2 text-xs font-semibold text-[var(--primary)]";
const TAB_IDLE = "rounded-sm px-2 py-2 text-xs font-semibold text-[var(--on-surface-variant)]";

export function HostLiveDashboard({
  game,
  players,
  catalog,
  submissions,
  accusations,
  activityLog,
  busy,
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

  const pendingAccusations = useMemo(
    () => accusations.filter((accusation) => accusation.status === "pending"),
    [accusations]
  );

  const pendingCount = pendingSubmissions.length + pendingAccusations.length;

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
  const timerLabel =
    remainingMs == null
      ? t("host.play.timerUnavailable")
      : remainingMs <= 0
        ? t("host.play.timerElapsed")
        : t("host.play.timerRemaining", { time: formatSuggestedRemaining(remainingMs) });

  async function handleEndClick() {
    if (pendingCount > 0 && !confirmEnd) {
      setConfirmEnd(true);
      return;
    }

    setConfirmEnd(false);
    await onEndInProgress(pendingCount > 0);
  }

  return (
    <section className="host-live-dashboard flex w-full flex-col gap-4">
      <header className="host-phase-status">
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[var(--on-surface-variant)]">
            {t("host.play.phaseLabel")} · {t("host.play.phaseInProgress")}
            {game.paused ? ` · ${t("host.play.paused")}` : ""}
          </p>
          <p className="font-[family-name:var(--font-mono)] text-[22px] font-semibold tracking-[0.08em] text-[var(--primary)] tabular-nums">
            <span className="sr-only">{t("host.play.gameCodeLabel")}: </span>
            {game.gameCode}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2 text-right">
          <p className="font-[family-name:var(--font-mono)] text-sm font-medium text-[var(--secondary)] tabular-nums">
            {timerLabel}
          </p>
          <p className="text-xs text-[var(--on-surface-variant)]">{t("host.play.timerHint")}</p>
          {onSignOut ? (
            <button
              type="button"
              onClick={onSignOut}
              className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-1.5 text-xs font-semibold text-[var(--on-surface)]"
            >
              {t("host.auth.signOut")}
            </button>
          ) : null}
        </div>
      </header>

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
            { id: "scores", label: t("host.play.tabScores") },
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
        <div
          role="tabpanel"
          id={`${mainTablistId}-panel-queue`}
          aria-labelledby={`${mainTablistId}-queue`}
          className={mainTab === "queue" ? "min-w-0" : "min-w-0 max-lg:hidden"}
        >
          <SubmissionQueue
            pendingSubmissions={pendingSubmissions}
            playersById={playersById}
            catalogById={catalogById}
            locale={locale}
            busy={busy}
            onApprove={onApprove}
            onReject={onReject}
          />
        </div>

        <div
          role="tabpanel"
          id={`${mainTablistId}-panel-log`}
          aria-labelledby={`${mainTablistId}-log`}
          className={mainTab === "log" ? "min-w-0" : "min-w-0 max-lg:hidden"}
        >
          <HostActivityLogList entries={activityLog} playersById={playersById} />
        </div>

        <div
          role="tabpanel"
          id={`${mainTablistId}-panel-scores`}
          aria-labelledby={`${mainTablistId}-scores`}
          className={mainTab === "scores" ? "min-w-0" : "min-w-0 max-lg:hidden"}
        >
          <RightPane
            tablistId={rightTablistId}
            activeTab={rightPaneTab}
            onTabChange={setRightPaneTab}
            scoresContent={
              <ScoresAndControls
                rankedPlayers={rankedPlayers}
                busy={busy}
                paused={game.paused}
                confirmEnd={confirmEnd}
                pendingCount={pendingCount}
                onPause={onPause}
                onResume={onResume}
                onAdjustScore={onAdjustScore}
                onEndClick={() => void handleEndClick()}
                onCancelEnd={() => setConfirmEnd(false)}
              />
            }
            catalogContent={<ReadOnlyMissionCatalog missions={orderedCatalog} locale={locale} />}
          />
        </div>
      </div>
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

function SubmissionQueue({
  pendingSubmissions,
  playersById,
  catalogById,
  locale,
  busy,
  onApprove,
  onReject,
}: {
  pendingSubmissions: Submission[];
  playersById: Map<string, Player>;
  catalogById: Map<string, CatalogMission>;
  locale: AppLocale;
  busy: boolean;
  onApprove: (submissionId: string) => Promise<void>;
  onReject: (submissionId: string) => Promise<void>;
}) {
  const { t } = useTranslation();

  return (
    <div className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
      <p className="text-sm font-semibold text-[var(--on-surface)]">
        {t("host.play.queueTitle", { count: pendingSubmissions.length })}
      </p>
      {pendingSubmissions.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.play.queueEmpty")}</p>
      ) : (
        <ul className="mt-3 flex max-h-[36rem] flex-col gap-3 overflow-y-auto">
          {pendingSubmissions.map((submission) => {
            const seat = playersById.get(submission.playerId);
            const mission = catalogById.get(submission.missionId);
            return (
              <li
                key={submission.id}
                className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface)] p-3"
              >
                <div className="flex min-w-0 items-center gap-2">
                  {seat ? <AvatarBadge avatarId={seat.avatarId} /> : null}
                  <p className="truncate text-sm font-medium text-[var(--on-surface)]">
                    {seat?.nickname ?? submission.playerId}
                  </p>
                </div>
                <p className="mt-1 text-xs text-[var(--on-surface-variant)]">
                  {mission
                    ? `${t(`host.play.difficulty.${mission.difficulty}`)} · ${mission.points}`
                    : submission.missionId}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[var(--on-surface)]">
                  {mission ? missionDescription(mission, locale) : t("host.play.missionMissing")}
                </p>
                <div className="mt-3 flex gap-2 border-t border-[var(--outline-variant)] pt-3">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onApprove(submission.id)}
                    className="flex-1 rounded bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-60"
                  >
                    {t("host.play.approve")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void onReject(submission.id)}
                    className="flex-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-3 py-2 text-sm font-semibold text-[var(--tertiary)] disabled:opacity-60"
                  >
                    {t("host.play.reject")}
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function ScoresAndControls({
  rankedPlayers,
  busy,
  paused,
  confirmEnd,
  pendingCount,
  onPause,
  onResume,
  onAdjustScore,
  onEndClick,
  onCancelEnd,
}: {
  rankedPlayers: Player[];
  busy: boolean;
  paused: boolean;
  confirmEnd: boolean;
  pendingCount: number;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onAdjustScore: (playerId: string, delta: number) => Promise<void>;
  onEndClick: () => void;
  onCancelEnd: () => void;
}) {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        {paused ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onResume()}
            className="flex-1 rounded bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-60"
          >
            {t("host.play.resume")}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onPause()}
            className="flex-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-sm font-semibold text-[var(--on-surface)] disabled:opacity-60"
          >
            {t("host.play.pause")}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={onEndClick}
          className="flex-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-sm font-semibold text-[var(--on-surface)] disabled:opacity-60"
        >
          {t("host.play.end")}
        </button>
      </div>

      {confirmEnd ? (
        <div className="rounded-md border border-[var(--warning)]/50 bg-[var(--secondary-container)] p-4">
          <p className="text-sm text-[var(--on-secondary-container)]">
            {t("host.play.endPendingWarning", { count: pendingCount })}
          </p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={onEndClick}
              className="flex-1 rounded bg-[var(--primary)] px-3 py-2 text-sm font-semibold text-[var(--on-primary)] disabled:opacity-60"
            >
              {t("host.play.endWithDismiss")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={onCancelEnd}
              className="flex-1 rounded border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] px-3 py-2 text-sm text-[var(--on-surface)] disabled:opacity-60"
            >
              {t("host.play.endCancel")}
            </button>
          </div>
        </div>
      ) : null}

      <div className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
        <p className="text-sm font-semibold text-[var(--on-surface)]">
          {t("host.play.scoresTitle", { count: rankedPlayers.length })}
        </p>
        {rankedPlayers.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.play.scoresEmpty")}</p>
        ) : (
          <ul className="mt-3 flex max-h-[28rem] flex-col gap-2 overflow-y-auto">
            {rankedPlayers.map((player) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 rounded-md border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <AvatarBadge avatarId={player.avatarId} />
                  <span className="truncate text-sm text-[var(--on-surface)]">{player.nickname}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("host.play.scoreMinusAria", { name: player.nickname })}
                    onClick={() => void onAdjustScore(player.id, -1)}
                    className="rounded border border-[var(--outline-variant)] bg-[var(--surface-container-low)] px-2 py-1 font-[family-name:var(--font-mono)] text-sm text-[var(--on-surface)] disabled:opacity-60"
                  >
                    −
                  </button>
                  <span className="min-w-12 text-center font-[family-name:var(--font-mono)] text-sm font-semibold text-[var(--secondary)] tabular-nums">
                    {t("host.play.scoreValue", { score: player.score })}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("host.play.scorePlusAria", { name: player.nickname })}
                    onClick={() => void onAdjustScore(player.id, 1)}
                    className="rounded bg-[var(--secondary-container)] px-2 py-1 font-[family-name:var(--font-mono)] text-sm text-[var(--on-secondary-container)] disabled:opacity-60"
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function ReadOnlyMissionCatalog({ missions, locale }: { missions: CatalogMission[]; locale: AppLocale }) {
  const { t } = useTranslation();

  return (
    <div className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4">
      <p className="text-sm font-semibold text-[var(--on-surface)]">{t("host.play.catalogTitle")}</p>
      <p className="mt-1 text-xs text-[var(--on-surface-variant)]">{t("host.play.catalogHint")}</p>
      {missions.length === 0 ? (
        <p className="mt-2 text-sm text-[var(--on-surface-variant)]">{t("host.play.catalogEmpty")}</p>
      ) : (
        <ul className="mt-3 flex max-h-[36rem] flex-col gap-2 overflow-y-auto">
          {missions.map((mission) => (
            <li
              key={mission.id}
              className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--on-surface)]"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--secondary)]">
                  {t(`host.play.difficulty.${mission.difficulty}`)}
                </span>
                <span className="font-[family-name:var(--font-mono)] text-xs text-[var(--secondary)] tabular-nums">
                  {mission.points}
                </span>
              </div>
              <p className="mt-1 leading-relaxed">{missionDescription(mission, locale)}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
