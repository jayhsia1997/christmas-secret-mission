import { useCallback, useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import { formatSuggestedRemaining, suggestedRemainingMs } from "../../domain/game/suggestedTimer";
import type { Accusation, Game, GameMission, Player, Submission } from "../../domain/game/types";
import type { CatalogMission } from "../../firebase/missions/mapMission";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";
import { EntryAlert } from "./EntryAlert";
import { PlayerAccusationLegacyPanel } from "./PlayerAccusationLegacyPanel";
import { PlayerBottomNav, type PlayerDestination } from "./PlayerBottomNav";
import { DIFFICULTY_ORDER, PlayerMissionCard } from "./PlayerMissionCard";
import { PlayerRevealWaitingView } from "./PlayerRevealWaitingView";
import { PlayerRulesSheet } from "./PlayerRulesSheet";
import { entryCard, entryLabelSm } from "./entryStyles";

type Props = {
  game: Game;
  self: Player;
  missions: GameMission[];
  catalog: CatalogMission[];
  submissions: Submission[];
  accusations: Accusation[];
  players: Player[];
  busy: boolean;
  submittingMissionId: string | null;
  accusing: boolean;
  onSubmit: (mission: GameMission) => Promise<void>;
  onAccuse: (accused: Player, mission: CatalogMission) => Promise<void>;
};

function latestSubmissionForMission(submissions: Submission[], missionId: string): Submission | undefined {
  const matches = submissions.filter((submission) => submission.missionId === missionId);
  if (matches.length === 0) {
    return undefined;
  }
  return [...matches].sort((a, b) => a.id.localeCompare(b.id)).at(-1);
}

export function PlayerMissionsView({
  game,
  self,
  missions,
  catalog,
  submissions,
  accusations,
  players,
  busy,
  submittingMissionId,
  accusing,
  onSubmit,
  onAccuse,
}: Props) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";

  const [destination, setDestination] = useState<PlayerDestination>("missions");
  const [revealedIds, setRevealedIds] = useState<ReadonlySet<string>>(() => new Set());
  const [rulesOpen, setRulesOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const concealAll = useCallback(() => {
    setRevealedIds((current) => (current.size === 0 ? current : new Set()));
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === "hidden" || document.hidden) {
        concealAll();
      }
    };
    const handlePageHide = () => {
      concealAll();
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    window.addEventListener("pagehide", handlePageHide);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      window.removeEventListener("pagehide", handlePageHide);
    };
  }, [concealAll]);

  useEffect(() => {
    if (game.startedAtMs == null) {
      return;
    }
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [game.startedAtMs]);

  const orderedMissions = useMemo(
    () => [...missions].sort((a, b) => DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty)),
    [missions]
  );

  const approvedCount = useMemo(
    () =>
      orderedMissions.filter(
        (mission) => !mission.voided && latestSubmissionForMission(submissions, mission.id)?.status === "approved"
      ).length,
    [orderedMissions, submissions]
  );

  const remainingMs = suggestedRemainingMs(game, nowMs);

  function handleSelectDestination(next: PlayerDestination) {
    if (next !== destination) {
      concealAll();
      setActionError(null);
      setDestination(next);
    }
  }

  async function runAction(work: () => Promise<void>): Promise<boolean> {
    setActionError(null);
    try {
      await work();
      return true;
    } catch (error) {
      setActionError(error instanceof Error ? error.message : String(error));
      return false;
    }
  }

  async function handleSubmitMission(mission: GameMission) {
    await runAction(() => onSubmit(mission));
  }

  async function handleCreateAccusation(accused: Player, catalogMission: CatalogMission): Promise<boolean> {
    return runAction(() => onAccuse(accused, catalogMission));
  }

  function revealMission(missionId: string) {
    setRevealedIds((current) => {
      if (current.has(missionId)) {
        return current;
      }
      const next = new Set(current);
      next.add(missionId);
      return next;
    });
  }

  function hideMission(missionId: string) {
    setRevealedIds((current) => {
      if (!current.has(missionId)) {
        return current;
      }
      const next = new Set(current);
      next.delete(missionId);
      return next;
    });
  }

  return (
    <div className="flex flex-col gap-4 pb-[calc(6rem+env(safe-area-inset-bottom))]">
      <header className="flex items-center justify-between gap-3 border-b border-[var(--outline-variant)] pb-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <PresetAvatar avatarId={self.avatarId} emphasized />
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-[16px] leading-[22px] font-semibold text-[var(--on-surface)]">
              {self.nickname}
            </span>
            <span className="font-[family-name:var(--font-mono)] text-[13px] leading-[18px] font-medium tracking-[0.3px] text-[var(--on-surface-variant)] tabular-nums">
              {t("player.play.scoreLabel", { score: self.score })}
            </span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {remainingMs !== null ? (
            <span
              aria-label={t("player.play.timerLabel")}
              className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary-container)] px-3 py-1 text-[var(--on-secondary-container)]"
            >
              <Icon name="timer" className="text-[16px]" />
              <span className={`font-[family-name:var(--font-mono)] ${entryLabelSm} tabular-nums`}>
                {formatSuggestedRemaining(remainingMs)}
              </span>
            </span>
          ) : null}
          <button
            type="button"
            aria-label={t("player.entry.rulesButton")}
            aria-expanded={rulesOpen}
            onClick={() => setRulesOpen((open) => !open)}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius)] border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] text-[var(--on-surface)] transition-colors duration-100 hover:bg-[var(--surface-container-low)]"
          >
            <Icon name="help" className="text-[20px]" />
          </button>
        </div>
      </header>

      {rulesOpen ? <PlayerRulesSheet game={game} onClose={() => setRulesOpen(false)} /> : null}

      {game.paused ? (
        <div
          role="status"
          className="flex items-start gap-2 rounded-[var(--radius)] border border-[var(--warning)]/50 bg-[var(--secondary-container)] px-3 py-2.5 text-[14px] leading-[20px] text-[var(--on-secondary-container)]"
        >
          <Icon name="pause_circle" className="mt-0.5 shrink-0 text-[18px]" />
          <p className="player-entry__text">{t("player.play.paused")}</p>
        </div>
      ) : null}

      {actionError ? <EntryAlert>{actionError}</EntryAlert> : null}

      {destination === "missions" ? (
        <section className="flex flex-col gap-3">
          <div className="flex items-baseline justify-between gap-2">
            <h1 className="player-entry__headline">{t("player.play.missionsTitle")}</h1>
            {orderedMissions.length > 0 ? (
              <span className="shrink-0 font-[family-name:var(--font-mono)] text-[13px] leading-[18px] font-medium text-[var(--on-surface-variant)] tabular-nums">
                {t("player.play.missionsProgress", {
                  completed: approvedCount,
                  total: orderedMissions.length,
                })}
              </span>
            ) : null}
          </div>

          {orderedMissions.length === 0 ? (
            <div className={entryCard}>
              <p className="player-entry__intro">{t("player.play.missionsLoading")}</p>
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              {orderedMissions.map((mission) => (
                <PlayerMissionCard
                  key={mission.id}
                  mission={mission}
                  submission={latestSubmissionForMission(submissions, mission.id)}
                  locale={locale}
                  revealed={revealedIds.has(mission.id)}
                  paused={game.paused}
                  busy={busy}
                  submittingThis={submittingMissionId === mission.id}
                  onReveal={() => revealMission(mission.id)}
                  onHide={() => hideMission(mission.id)}
                  onSubmit={handleSubmitMission}
                />
              ))}
            </div>
          )}
        </section>
      ) : null}

      {destination === "accuse" ? (
        <PlayerAccusationLegacyPanel
          game={game}
          catalog={catalog}
          accusations={accusations}
          players={players}
          selfId={self.id}
          locale={locale}
          busy={busy}
          accusing={accusing}
          onAccuse={handleCreateAccusation}
        />
      ) : null}

      {destination === "reveal" ? <PlayerRevealWaitingView /> : null}

      <PlayerBottomNav active={destination} onSelect={handleSelectDestination} />
    </div>
  );
}
