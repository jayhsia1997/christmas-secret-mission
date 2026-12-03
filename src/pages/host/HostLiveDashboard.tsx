import { useEffect, useMemo, useState } from "react";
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
  onApprove: (submissionId: string) => Promise<void>;
  onReject: (submissionId: string) => Promise<void>;
  onPause: () => Promise<void>;
  onResume: () => Promise<void>;
  onAdjustScore: (playerId: string, delta: number) => Promise<void>;
  onEndInProgress: (bulkDismissPending: boolean) => Promise<void>;
};

export function HostLiveDashboard({
  game,
  players,
  catalog,
  submissions,
  accusations,
  activityLog,
  busy,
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
    <section className="flex max-w-md flex-col gap-5">
      <div>
        <p className="text-sm text-[var(--muted)]">{t("host.play.intro")}</p>
        <p className="mt-1 text-xs uppercase tracking-[0.14em] text-[var(--muted)]">
          {t("host.play.phaseLabel")} · {game.phase}
          {game.paused ? ` · ${t("host.play.paused")}` : ""}
        </p>
        <p className="mt-2 text-sm text-[var(--ink)]">{timerLabel}</p>
        <p className="mt-1 text-xs text-[var(--muted)]">{t("host.play.timerHint")}</p>
      </div>

      <div className="flex gap-2">
        {game.paused ? (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onResume()}
            className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
          >
            {t("host.play.resume")}
          </button>
        ) : (
          <button
            type="button"
            disabled={busy}
            onClick={() => void onPause()}
            className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60"
          >
            {t("host.play.pause")}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void handleEndClick()}
          className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60"
        >
          {t("host.play.end")}
        </button>
      </div>

      {confirmEnd ? (
        <div className="rounded-xl border border-amber-700/60 bg-[var(--bg-elevated)] p-4">
          <p className="text-sm text-[var(--ink)]">{t("host.play.endPendingWarning", { count: pendingCount })}</p>
          <div className="mt-3 flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleEndClick()}
              className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
            >
              {t("host.play.endWithDismiss")}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setConfirmEnd(false)}
              className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60"
            >
              {t("host.play.endCancel")}
            </button>
          </div>
        </div>
      ) : null}

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t("host.play.scoresTitle", { count: rankedPlayers.length })}
        </p>
        {rankedPlayers.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t("host.play.scoresEmpty")}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-2">
            {rankedPlayers.map((player) => (
              <li
                key={player.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-[var(--line)] bg-[var(--bg)] px-3 py-2"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <AvatarBadge avatarId={player.avatarId} />
                  <span className="truncate text-sm text-[var(--ink)]">{player.nickname}</span>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("host.play.scoreMinusAria", { name: player.nickname })}
                    onClick={() => void onAdjustScore(player.id, -1)}
                    className="rounded-md border border-[var(--line)] bg-[var(--bg-elevated)] px-2 py-1 text-sm text-[var(--ink)] disabled:opacity-60"
                  >
                    −
                  </button>
                  <span className="min-w-12 text-center text-sm font-semibold text-[var(--ink)]">
                    {t("host.play.scoreValue", { score: player.score })}
                  </span>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={t("host.play.scorePlusAria", { name: player.nickname })}
                    onClick={() => void onAdjustScore(player.id, 1)}
                    className="rounded-md border border-[var(--line)] bg-[var(--bg-elevated)] px-2 py-1 text-sm text-[var(--ink)] disabled:opacity-60"
                  >
                    +
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <HostActivityLogList entries={activityLog} playersById={playersById} />

      <div className="rounded-xl border border-[var(--line)] bg-[var(--bg-elevated)] p-4">
        <p className="text-sm font-semibold text-[var(--ink)]">
          {t("host.play.queueTitle", { count: pendingSubmissions.length })}
        </p>
        {pendingSubmissions.length === 0 ? (
          <p className="mt-2 text-sm text-[var(--muted)]">{t("host.play.queueEmpty")}</p>
        ) : (
          <ul className="mt-3 flex flex-col gap-3">
            {pendingSubmissions.map((submission) => {
              const seat = playersById.get(submission.playerId);
              const mission = catalogById.get(submission.missionId);
              return (
                <li key={submission.id} className="rounded-lg border border-[var(--line)] bg-[var(--bg)] p-3">
                  <p className="text-sm font-medium text-[var(--ink)]">{seat?.nickname ?? submission.playerId}</p>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {mission
                      ? `${t(`host.play.difficulty.${mission.difficulty}`)} · ${mission.points}`
                      : submission.missionId}
                  </p>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--ink)]">
                    {mission ? missionDescription(mission, locale) : t("host.play.missionMissing")}
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onApprove(submission.id)}
                      className="flex-1 rounded-lg bg-[var(--accent)] px-3 py-2 text-sm font-semibold text-[var(--accent-ink)] disabled:opacity-60"
                    >
                      {t("host.play.approve")}
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void onReject(submission.id)}
                      className="flex-1 rounded-lg border border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--ink)] disabled:opacity-60"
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
    </section>
  );
}
