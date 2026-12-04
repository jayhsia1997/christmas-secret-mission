import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import type { GameMission, Player, Prize } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

type RevealResultsHeroProps = {
  phaseLabel: string;
  title: string;
  intro: string;
  gameCode?: string;
};

/** Shared Reveal/Results page chrome — continuous long-page skin across the phase boundary. */
export function RevealResultsHero({ phaseLabel, title, intro, gameCode }: RevealResultsHeroProps) {
  return (
    <header className="-mx-[var(--page-margin)] bg-[var(--primary)] px-[var(--page-margin)] py-6 text-[var(--on-primary)]">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
          <Icon name="emoji_events" className="text-[14px]" />
          <span>{phaseLabel}</span>
        </span>
        {gameCode ? (
          <span className="font-[family-name:var(--font-mono)] text-sm opacity-90 tabular-nums">{gameCode}</span>
        ) : null}
      </div>
      <h1 className="mt-3 font-[family-name:var(--font-display)] text-[28px] leading-[34px] text-[var(--on-primary)]">
        {title}
      </h1>
      <p className="mt-2 text-sm text-[var(--on-primary)]/90">{intro}</p>
    </header>
  );
}

type LeaderboardProps = {
  players: Player[];
  title: string;
  /** Configured Prizes shown as rank badges when present (Results / Host Reveal). */
  prizes?: Prize[];
  /** Highlight the viewing Player's row (Stitch "it's you"). */
  selfPlayerId?: string;
  selfBadgeLabel?: string;
};

function rankTone(rank: number): {
  row: string;
  badge: string;
  score: string;
} {
  if (rank === 1) {
    return {
      row: "border-[var(--accent-gold)] bg-[var(--secondary-container)]",
      badge: "bg-[var(--secondary)] text-[var(--on-secondary)]",
      score: "text-[var(--secondary)]",
    };
  }
  if (rank === 2) {
    return {
      row: "border-[var(--primary)] bg-[var(--surface-container-lowest)]",
      badge: "bg-[var(--primary)] text-[var(--on-primary)]",
      score: "text-[var(--primary)]",
    };
  }
  if (rank === 3) {
    return {
      row: "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)]",
      badge: "bg-[var(--tertiary-container)] text-[var(--on-tertiary-container)]",
      score: "text-[var(--on-surface)]",
    };
  }
  return {
    row: "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)]",
    badge: "bg-[var(--surface-container)] text-[var(--on-surface-variant)]",
    score: "text-[var(--on-surface)]",
  };
}

export function RevealResultsLeaderboard({
  players,
  title,
  prizes = [],
  selfPlayerId,
  selfBadgeLabel,
}: LeaderboardProps) {
  const { t } = useTranslation();
  const prizeByRank = useMemo(() => new Map(prizes.map((prize) => [prize.rank, prize])), [prizes]);

  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--on-surface)] sm:text-2xl">{title}</h2>
      {players.length === 0 ? (
        <p className="text-sm text-[var(--on-surface-variant)]">{t("results.leaderboardEmpty")}</p>
      ) : (
        <ol className="flex flex-col gap-2">
          {players.map((player, index) => {
            const rank = index + 1;
            const tone = rankTone(rank);
            const prize = prizeByRank.get(rank as 1 | 2 | 3);
            const isSelf = selfPlayerId !== undefined && player.id === selfPlayerId;
            return (
              <li
                key={player.id}
                className={`flex items-center justify-between gap-3 rounded-md border p-3 ${tone.row} ${
                  rank === 1 ? "p-4" : ""
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span
                    className={`inline-flex shrink-0 items-center justify-center rounded-full font-[family-name:var(--font-mono)] text-sm font-bold ${tone.badge} ${
                      rank === 1 ? "h-10 w-10" : "h-9 w-9"
                    }`}
                  >
                    {rank}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <PresetAvatar avatarId={player.avatarId} size="sm" emphasized={isSelf} />
                      <span className="truncate text-base font-semibold text-[var(--on-surface)]">
                        {player.nickname}
                      </span>
                      {prize ? (
                        <span className="rounded-sm bg-[var(--surface-container-lowest)] px-2 py-0.5 text-xs font-semibold text-[var(--secondary)]">
                          {prize.name}
                        </span>
                      ) : null}
                      {isSelf && selfBadgeLabel ? (
                        <span className="rounded-sm bg-[var(--primary-container)] px-2 py-0.5 text-xs font-semibold text-[var(--on-primary-container)]">
                          {selfBadgeLabel}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </div>
                <span className={`font-[family-name:var(--font-mono)] text-[22px] tabular-nums ${tone.score}`}>
                  {player.score}
                </span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}

type MissionListProps = {
  missions: GameMission[];
  playersById: Map<string, Player>;
  title: string;
  playersCountLabel: string;
  loadingLabel: string;
  voidedLabel: string;
  holderMissingLabel: string;
  metaLabel: (mission: GameMission) => string;
};

export function RevealMissionList({
  missions,
  playersById,
  title,
  playersCountLabel,
  loadingLabel,
  voidedLabel,
  holderMissingLabel,
  metaLabel,
}: MissionListProps) {
  const { i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const orderedMissions = useMemo(
    () =>
      [...missions].sort((a, b) => {
        const byDifficulty = DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty);
        if (byDifficulty !== 0) {
          return byDifficulty;
        }
        return a.id.localeCompare(b.id);
      }),
    [missions]
  );

  return (
    <section className="flex flex-col gap-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--on-surface)] sm:text-2xl">{title}</h2>
        <span className="text-xs text-[var(--on-surface-variant)]">{playersCountLabel}</span>
      </div>
      {orderedMissions.length === 0 ? (
        <p className="text-sm text-[var(--on-surface-variant)]" role="status">
          {loadingLabel}
        </p>
      ) : (
        <ul className="flex flex-col gap-3">
          {orderedMissions.map((mission) => {
            const holder = playersById.get(mission.holderPlayerId);
            return (
              <li
                key={mission.id}
                className="flex flex-col gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    {holder ? <PresetAvatar avatarId={holder.avatarId} size="sm" /> : null}
                    <span className="truncate text-base font-semibold text-[var(--on-surface)]">
                      {holder?.nickname ?? holderMissingLabel}
                    </span>
                  </div>
                  <span
                    className={
                      mission.voided
                        ? "shrink-0 rounded-sm bg-[var(--error-container)] px-2 py-0.5 text-xs font-semibold text-[var(--on-error-container)]"
                        : "shrink-0 rounded-sm bg-[var(--primary-container)] px-2 py-0.5 text-xs font-semibold text-[var(--on-primary-container)]"
                    }
                  >
                    {mission.voided ? voidedLabel : metaLabel(mission)}
                  </span>
                </div>
                <p className="text-sm text-balance text-[var(--on-surface-variant)]">
                  {missionDescription(mission, locale)}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
