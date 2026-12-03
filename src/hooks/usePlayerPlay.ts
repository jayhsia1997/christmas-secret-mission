import { useCallback, useEffect, useState } from "react";
import { useAppServices } from "../app/services";
import type { Accusation, Game, GameMission, Player, Submission } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

export function usePlayerPlay(gameId: string | null, player: Player | null) {
  const { playerPlay } = useAppServices();
  const playerId = player?.id ?? null;
  const playerUid = player?.uid ?? null;

  const [catalog, setCatalog] = useState<CatalogMission[]>([]);
  const [missions, setMissions] = useState<GameMission[]>([]);
  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [accusations, setAccusations] = useState<Accusation[]>([]);
  const [submittingMissionId, setSubmittingMissionId] = useState<string | null>(null);
  const [accusationsBusy, setAccusationsBusy] = useState(false);

  useEffect(() => {
    if (!gameId || !playerPlay) {
      return;
    }
    return playerPlay.subscribeCatalog(gameId, setCatalog);
  }, [gameId, playerPlay]);

  useEffect(() => {
    if (!gameId || !playerId || !playerPlay) {
      return;
    }
    return playerPlay.subscribePlayerMissions(gameId, playerId, setMissions);
  }, [gameId, playerId, playerPlay]);

  useEffect(() => {
    if (!gameId || !playerUid || !playerPlay) {
      return;
    }
    return playerPlay.subscribeSubmissions(gameId, playerUid, setSubmissions);
  }, [gameId, playerUid, playerPlay]);

  useEffect(() => {
    if (!gameId || !playerUid || !playerPlay) {
      return;
    }
    return playerPlay.subscribeAccusations(gameId, playerUid, setAccusations);
  }, [gameId, playerUid, playerPlay]);

  const createSubmission = useCallback(
    async (game: Game, activePlayer: Player, mission: GameMission) => {
      if (!playerPlay) {
        throw new Error("Firebase is not configured");
      }
      setSubmittingMissionId(mission.id);
      try {
        return await playerPlay.createSubmission(game, activePlayer, mission);
      } finally {
        setSubmittingMissionId(null);
      }
    },
    [playerPlay]
  );

  const createAccusation = useCallback(
    async (game: Game, accuser: Player, accused: Player, catalogMission: CatalogMission) => {
      if (!playerPlay) {
        throw new Error("Firebase is not configured");
      }
      setAccusationsBusy(true);
      try {
        return await playerPlay.createAccusation(game, accuser, accused, catalogMission);
      } finally {
        setAccusationsBusy(false);
      }
    },
    [playerPlay]
  );

  const active = Boolean(gameId && playerId);
  return {
    catalog: active ? catalog : [],
    missions: active ? missions : [],
    submissions: active ? submissions : [],
    accusations: active ? accusations : [],
    submittingMissionId,
    submissionsBusy: submittingMissionId !== null,
    accusationsBusy,
    createSubmission,
    createAccusation,
  };
}
