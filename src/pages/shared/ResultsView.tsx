import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import { AvatarBadge } from "../../components/AvatarBadge";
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
};

export function ResultsView({ game, players, titleKey, introKey, missions, activityLog }: Props) {
  const { t } = useTranslation();
  const ranked = useMemo(() => rankPlayers(players), [players]);
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);
  const recipients = game.prizeRecipients ?? [];

  return (
    <div className="flex flex-col">
      <RevealResultsHero
        phaseLabel={t("results.phaseLabel")}
        title={t(titleKey)}
        intro={t(introKey)}
        gameCode={game.gameCode}
      />

      <div className="flex flex-col gap-8 pt-5">
        <RevealResultsLeaderboard players={ranked} title={t("results.leaderboardTitle")} />

        <section className="flex flex-col gap-3">
          <h3 className="font-[family-name:var(--font-display)] text-2xl text-[var(--on-surface)]">
            {t("results.prizesTitle")}
          </h3>
          <ul className="flex flex-col gap-3">
            {game.prizes.map((prize) => {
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
                    {recipient ? <AvatarBadge avatarId={recipient.avatarId} size="sm" /> : null}
                    <span>{recipient?.nickname ?? t("results.recipientMissing")}</span>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {missions ? (
          <RevealMissionList
            missions={missions}
            playersById={playersById}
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
