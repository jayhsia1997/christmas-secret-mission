import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Icon } from "../../components/Icon";
import { PresetAvatar } from "../../components/PresetAvatar";
import { rankPlayers } from "../../domain/game/rankPlayers";
import {
  defaultRevealedMissionPlayerId,
  missionsForRevealedPlayer,
  resolveRevealedMissionPlayerId,
  type RevealedMissionSelection,
} from "../../domain/game/revealedMissions";
import type { GameMission, Player, Prize } from "../../domain/game/types";
import { missionDescription } from "../../domain/missionBank/missionDescription";
import type { AppLocale } from "../../i18n/resolveLocale";
import { isAppLocale } from "../../i18n/resolveLocale";

type RevealResultsHeroProps = {
  phaseLabel: string;
  title: string;
  intro: string;
  gameCode?: string;
};

/** Shared Reveal/Results page chrome — continuous long-page skin across the phase boundary. */
export function RevealResultsHero({ phaseLabel, title, intro, gameCode }: RevealResultsHeroProps) {
  return (
    <header className="reveal-results-hero -mx-[var(--page-margin)] bg-[var(--primary)] px-[var(--page-margin)] py-6 text-[var(--on-primary)]">
      <div className="flex items-center justify-between gap-3">
        <span className="inline-flex items-center gap-1 rounded-full bg-[var(--secondary-container)] px-3 py-1 text-xs font-semibold text-[var(--on-secondary-container)]">
          <Icon name="emoji_events" className="text-[14px]" />
          <span>{phaseLabel}</span>
        </span>
        {gameCode ? (
          <span className="font-[family-name:var(--font-mono)] text-sm opacity-90 tabular-nums">{gameCode}</span>
        ) : null}
      </div>
      <h1 className="mt-3 font-[family-name:var(--font-display)] text-[28px] leading-[34px]">{title}</h1>
      <p className="mt-2 text-sm opacity-90">{intro}</p>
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
        <ol className="m-0 flex list-none flex-col gap-2 p-0">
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
  gameId: string;
  missions: GameMission[];
  players: Player[];
  selfPlayerId?: string;
  title: string;
  playersCountLabel: string;
  loadingLabel: string;
  voidedLabel: string;
  holderMissingLabel: string;
  metaLabel: (mission: GameMission) => string;
};

export function RevealMissionList({
  gameId,
  missions,
  players,
  selfPlayerId,
  title,
  playersCountLabel,
  loadingLabel,
  voidedLabel,
  holderMissingLabel,
  metaLabel,
}: MissionListProps) {
  const { t, i18n } = useTranslation();
  const locale: AppLocale = isAppLocale(i18n.language) ? i18n.language : "en";
  const baseId = useId();
  const tablistRef = useRef<HTMLDivElement | null>(null);
  const tabRefs = useRef<Map<string, HTMLButtonElement>>(new Map());

  const rankedPlayers = useMemo(() => rankPlayers(players), [players]);
  const [selection, setSelection] = useState<RevealedMissionSelection | null>(() => {
    const initialId = defaultRevealedMissionPlayerId(rankedPlayers, selfPlayerId);
    return initialId ? { gameId, playerId: initialId } : null;
  });

  const selectedPlayerId = useMemo(
    () =>
      resolveRevealedMissionPlayerId({
        rankedPlayers,
        currentSelection: selection,
        gameId,
        selfPlayerId,
      }),
    [rankedPlayers, selection, gameId, selfPlayerId]
  );

  // Lock in the resolved selection so ranking changes keep the same Player active,
  // and clear stale selections if the Player list empties or the Player disappears.
  useEffect(() => {
    if (selectedPlayerId === null) {
      if (selection !== null) {
        setSelection(null);
      }
      return;
    }
    if (selection?.gameId !== gameId || selection.playerId !== selectedPlayerId) {
      setSelection({ gameId, playerId: selectedPlayerId });
    }
  }, [gameId, selectedPlayerId, selection]);

  // Keep the selected tab visible within the horizontal tab row without scrolling the page vertically.
  useEffect(() => {
    if (!selectedPlayerId) {
      return;
    }
    const container = tablistRef.current;
    const tab = tabRefs.current.get(selectedPlayerId);
    if (!container || !tab) {
      return;
    }
    const containerRect = container.getBoundingClientRect();
    const tabRect = tab.getBoundingClientRect();
    if (tabRect.left < containerRect.left) {
      container.scrollLeft -= containerRect.left - tabRect.left + 8;
    } else if (tabRect.right > containerRect.right) {
      container.scrollLeft += tabRect.right - containerRect.right + 8;
    }
  }, [selectedPlayerId, rankedPlayers]);

  const selectedMissions = useMemo(
    () => missionsForRevealedPlayer(missions, selectedPlayerId),
    [missions, selectedPlayerId]
  );

  function selectPlayer(playerId: string) {
    setSelection({ gameId, playerId });
  }

  function handleTabKeyDown(event: KeyboardEvent<HTMLButtonElement>, currentIndex: number) {
    if (rankedPlayers.length === 0) {
      return;
    }
    let nextIndex: number | null = null;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % rankedPlayers.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + rankedPlayers.length) % rankedPlayers.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = rankedPlayers.length - 1;
    }
    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    const nextPlayer = rankedPlayers[nextIndex];
    selectPlayer(nextPlayer.id);
    tabRefs.current.get(nextPlayer.id)?.focus();
  }

  const panelId = `${baseId}-panel`;
  const selectedIndex = selectedPlayerId ? rankedPlayers.findIndex((player) => player.id === selectedPlayerId) : -1;
  const selectedPlayer = selectedIndex >= 0 ? rankedPlayers[selectedIndex] : undefined;
  const selectedTabId = selectedIndex >= 0 ? `${baseId}-tab-${selectedIndex}` : undefined;

  return (
    <section className="flex min-w-0 flex-col gap-3" aria-label={title}>
      <div className="flex items-center justify-between gap-3">
        <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--on-surface)] sm:text-2xl">{title}</h2>
        <span className="shrink-0 text-xs text-[var(--on-surface-variant)]">{playersCountLabel}</span>
      </div>
      {rankedPlayers.length === 0 ? (
        <p className="text-sm text-[var(--on-surface-variant)]" role="status">
          {t("results.playersEmpty")}
        </p>
      ) : (
        <>
          <div
            ref={tablistRef}
            role="tablist"
            aria-label={t("results.playerTabsAria")}
            aria-orientation="horizontal"
            className="flex min-w-0 max-w-full flex-nowrap items-center gap-2 overflow-x-auto overscroll-x-contain pb-1"
          >
            {rankedPlayers.map((player, index) => {
              const isSelected = player.id === selectedPlayerId;
              const tabId = `${baseId}-tab-${index}`;
              return (
                <button
                  key={player.id}
                  ref={(node) => {
                    if (node) {
                      tabRefs.current.set(player.id, node);
                    } else {
                      tabRefs.current.delete(player.id);
                    }
                  }}
                  type="button"
                  role="tab"
                  id={tabId}
                  aria-selected={isSelected}
                  aria-controls={panelId}
                  tabIndex={isSelected ? 0 : -1}
                  onClick={() => selectPlayer(player.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, index)}
                  className={`inline-flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border py-1.5 pl-1.5 pr-3.5 text-sm font-semibold transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent-gold)] ${
                    isSelected
                      ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--on-primary)]"
                      : "border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] text-[var(--on-surface)] hover:bg-[var(--surface-container-low)]"
                  }`}
                >
                  <PresetAvatar avatarId={player.avatarId} size="sm" />
                  <span>{player.nickname}</span>
                </button>
              );
            })}
          </div>

          <div role="tabpanel" id={panelId} aria-labelledby={selectedTabId} className="min-w-0">
            {missions.length === 0 ? (
              <p className="text-sm text-[var(--on-surface-variant)]" role="status">
                {loadingLabel}
              </p>
            ) : selectedMissions.length === 0 ? (
              <p className="text-sm text-[var(--on-surface-variant)]" role="status">
                {t("results.playerMissionsEmpty")}
              </p>
            ) : (
              <ul className="m-0 flex list-none flex-col gap-3 p-0">
                {selectedMissions.map((mission) => (
                  <li
                    key={mission.id}
                    className="flex flex-col gap-2 rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        {selectedPlayer ? <PresetAvatar avatarId={selectedPlayer.avatarId} size="sm" /> : null}
                        <span className="truncate text-base font-semibold text-[var(--on-surface)]">
                          {selectedPlayer?.nickname ?? holderMissingLabel}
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
                ))}
              </ul>
            )}
          </div>
        </>
      )}
    </section>
  );
}
