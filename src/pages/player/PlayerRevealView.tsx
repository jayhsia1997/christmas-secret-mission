import { useTranslation } from "react-i18next";
import type { GameMission, Player } from "../../domain/game/types";
import { RevealMissionList, RevealResultsHero } from "../shared/RevealResultsChrome";

type Props = {
  gameId: string;
  missions: GameMission[];
  players: Player[];
  gameCode: string;
  selfPlayerId?: string;
};

export function PlayerRevealView({ gameId, missions, players, gameCode, selfPlayerId }: Props) {
  const { t } = useTranslation();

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
          gameId={gameId}
          missions={missions}
          players={players}
          selfPlayerId={selfPlayerId}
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
