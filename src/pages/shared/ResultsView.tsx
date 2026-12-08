import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { PresetAvatar } from "../../components/PresetAvatar";
import { rankPlayers } from "../../domain/game/rankPlayers";
import type { ActivityLogEntry, Game, GameMission, Player } from "../../domain/game/types";
import { HostActivityLogList } from "../host/HostActivityLogList";
import { RevealMissionList, RevealResultsHero, RevealResultsLeaderboard } from "./RevealResultsChrome";

type Props = {
  game: Game;
  players: Player[];
  titleKey: string;
  introKey: string;
  missions?: GameMission[];
  /** Host-only Activity Log; omit for Players. */
  activityLog?: ActivityLogEntry[];
  /** Highlight the viewing Player on the leaderboard. */
  selfPlayerId?: string;
  /** Reserve clearance for a fixed Host bottom action bar. */
  extraBottomPadding?: boolean;
};

export function ResultsView({
  game,
  players,
  titleKey,
  introKey,
  missions,
  activityLog,
  selfPlayerId,
  extraBottomPadding = false,
}: Props) {
  const { t } = useTranslation();
  const ranked = useMemo(() => rankPlayers(players), [players]);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const recipients = game.prizeRecipients ?? [];
  const displayPrizes = useMemo(
    () => game.prizes.filter((prize) => prize.rank <= Math.min(3, Math.max(players.length, 0))),
    [game.prizes, players.length]
  );

  return (
    <div className={`flex flex-col ${extraBottomPadding ? "pb-28" : "pb-8"}`}>
      <RevealResultsHero
        phaseLabel={game.phase === "Archived" ? t("results.archivedPhaseLabel") : t("results.phaseLabel")}
        title={t(titleKey)}
        intro={t(introKey)}
        gameCode={game.gameCode}
      />

      <div className="flex flex-col gap-8 pt-5">
        <RevealResultsLeaderboard
          players={ranked}
          title={t("results.leaderboardTitle")}
          prizes={displayPrizes}
          selfPlayerId={selfPlayerId}
          selfBadgeLabel={selfPlayerId ? t("results.youBadge") : undefined}
        />

        <section className="flex flex-col gap-3" aria-label={t("results.prizesTitle")}>
          <h2 className="font-[family-name:var(--font-display)] text-xl text-[var(--on-surface)] sm:text-2xl">
            {t("results.prizesTitle")}
          </h2>
          {displayPrizes.length === 0 ? (
            <p className="text-sm text-[var(--on-surface-variant)]" role="status">
              {t("results.prizesEmpty")}
            </p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {displayPrizes.map((prize) => {
                const recipientId = recipients.find((item) => item.rank === prize.rank)?.playerId;
                const recipient = recipientId ? playersById.get(recipientId) : undefined;
                return (
                  <li
                    key={prize.rank}
                    className="rounded-md border border-[var(--outline-variant)] bg-[var(--surface-container-lowest)] p-4"
                  >
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--on-surface-variant)]">
                      {t("results.prizeRank", { rank: prize.rank })}
                    </p>
                    <p className="mt-1 text-base font-semibold text-[var(--on-surface)]">{prize.name}</p>
                    {prize.description ? (
                      <p className="mt-1 text-sm text-[var(--on-surface-variant)]">{prize.description}</p>
                    ) : null}
                    <div className="mt-2 flex items-center gap-2 text-sm text-[var(--on-surface)]">
                      {recipient ? <PresetAvatar avatarId={recipient.avatarId} size="sm" /> : null}
                      <span>{recipient?.nickname ?? t("results.recipientMissing")}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {missions ? (
          <RevealMissionList
            gameId={game.id}
            missions={missions}
            players={players}
            selfPlayerId={selfPlayerId}
            title={t("results.missionsTitle", { count: missions.length })}
            playersCountLabel={t("results.playersCount", { count: players.length })}
            loadingLabel={t("results.missionsLoading")}
            voidedLabel={t("results.voided")}
            holderMissingLabel={t("results.holderMissing")}
            metaLabel={(mission) =>
              t("results.missionMeta", {
                difficulty: t(`host.play.difficulty.${mission.difficulty}`),
                points: mission.points,
              })
            }
          />
        ) : null}

        {activityLog ? <HostActivityLogList entries={activityLog} playersById={playersById} /> : null}
      </div>
    </div>
  );
}
