import { useMemo } from "react";
import { useTranslation } from "react-i18next";
import type { GameMission, Player } from "../../domain/game/types";
import { RevealMissionList, RevealResultsHero } from "../shared/RevealResultsChrome";

type Props = {
  missions: GameMission[];
  players: Player[];
  gameCode: string;
};

export function PlayerRevealView({ missions, players, gameCode }: Props) {
  const { t } = useTranslation();
  const playersById = useMemo(() => new Map(players.map((player) => [player.id, player])), [players]);

  return (
    <div className="flex flex-col pb-8">
      <RevealResultsHero
        phaseLabel={t("player.reveal.phaseLabel")}
        title={t("player.reveal.title")}
        intro={t("player.reveal.intro")}
        gameCode={gameCode}
      />

      <div className="flex flex-col gap-8 pt-5">
        <RevealMissionList
          missions={missions}
          playersById={playersById}
          title={t("player.reveal.missionsTitle", { count: missions.length })}
          playersCountLabel={t("player.reveal.playersCount", { count: players.length })}
          loadingLabel={t("player.reveal.missionsLoading")}
          voidedLabel={t("player.reveal.voided")}
          holderMissingLabel={t("player.reveal.holderMissing")}
          metaLabel={(mission) =>
            t("player.reveal.missionMeta", {
              difficulty: t(`player.play.difficulty.${mission.difficulty}`),
              points: mission.points,
            })
          }
        />
      </div>
    </div>
  );
}
