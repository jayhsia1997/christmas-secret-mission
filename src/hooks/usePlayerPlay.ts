import { useCallback, useEffect, useState } from "react";
import { useAppServices } from "../app/services";
import type { Accusation, Game, GameMission, Player, Submission } from "../domain/game/types";
import type { CatalogMission } from "../firebase/missions/mapMission";

type ScopedList<T> = {
  scope: string;
  items: T[];
};

const EMPTY_CATALOG: CatalogMission[] = [];
const EMPTY_MISSIONS: GameMission[] = [];
const EMPTY_SUBMISSIONS: Submission[] = [];
const EMPTY_ACCUSATIONS: Accusation[] = [];

export function usePlayerPlay(gameId: string | null, player: Player | null, options?: { catalogEnabled?: boolean }) {
  const { playerPlay } = useAppServices();
  const playerId = player?.id ?? null;
  const playerUid = player?.uid ?? null;
  const catalogEnabled = options?.catalogEnabled ?? false;

  const catalogScope = catalogEnabled && gameId ? gameId : "";
  const missionsScope = gameId && playerId ? `${gameId}:${playerId}` : "";
  const uidScope = gameId && playerUid ? `${gameId}:${playerUid}` : "";

  const [catalogState, setCatalogState] = useState<ScopedList<CatalogMission>>({ scope: "", items: EMPTY_CATALOG });
  const [missionsState, setMissionsState] = useState<ScopedList<GameMission>>({ scope: "", items: EMPTY_MISSIONS });
  const [submissionsState, setSubmissionsState] = useState<ScopedList<Submission>>({
    scope: "",
    items: EMPTY_SUBMISSIONS,
  });
  const [accusationsState, setAccusationsState] = useState<ScopedList<Accusation>>({
    scope: "",
    items: EMPTY_ACCUSATIONS,
  });
  const [submittingMissionId, setSubmittingMissionId] = useState<string | null>(null);
  const [accusationsBusy, setAccusationsBusy] = useState(false);
  const [confirmBusy, setConfirmBusy] = useState(false);

  useEffect(() => {
    if (!catalogEnabled || !gameId || !playerPlay) {
      setCatalogState({ scope: "", items: EMPTY_CATALOG });
      return;
    }
    // Players may read Catalog only from In Progress onward.
    return playerPlay.subscribeCatalog(gameId, (items) => setCatalogState({ scope: catalogScope, items }));
  }, [catalogEnabled, gameId, catalogScope, playerPlay]);

  useEffect(() => {
    if (!gameId || !playerId || !playerPlay) {
      return;
    }
    return playerPlay.subscribePlayerMissions(gameId, playerId, (items) =>
      setMissionsState({ scope: missionsScope, items })
    );
  }, [gameId, playerId, missionsScope, playerPlay]);

  useEffect(() => {
    if (!gameId || !playerUid || !playerPlay) {
      return;
    }
    return playerPlay.subscribeSubmissions(gameId, playerUid, (items) =>
      setSubmissionsState({ scope: uidScope, items })
    );
  }, [gameId, playerUid, uidScope, playerPlay]);

  useEffect(() => {
    if (!gameId || !playerUid || !playerPlay) {
      return;
    }
    return playerPlay.subscribeAccusations(gameId, playerUid, (items) =>
      setAccusationsState({ scope: uidScope, items })
    );
  }, [gameId, playerUid, uidScope, playerPlay]);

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

  const confirmMissions = useCallback(
    async (game: Game, activePlayer: Player) => {
      if (!playerPlay) {
        throw new Error("Firebase is not configured");
      }
      setConfirmBusy(true);
      try {
        return await playerPlay.confirmMissions(game, activePlayer);
      } finally {
        setConfirmBusy(false);
      }
    },
    [playerPlay]
  );

  const revokeConfirmMissions = useCallback(
    async (game: Game, activePlayer: Player) => {
      if (!playerPlay) {
        throw new Error("Firebase is not configured");
      }
      setConfirmBusy(true);
      try {
        return await playerPlay.revokeConfirmMissions(game, activePlayer);
      } finally {
        setConfirmBusy(false);
      }
    },
    [playerPlay]
  );

  const active = Boolean(gameId && playerId);
  return {
    catalog: active && catalogState.scope === catalogScope ? catalogState.items : EMPTY_CATALOG,
    missions: active && missionsState.scope === missionsScope ? missionsState.items : EMPTY_MISSIONS,
    submissions: active && submissionsState.scope === uidScope ? submissionsState.items : EMPTY_SUBMISSIONS,
    accusations: active && accusationsState.scope === uidScope ? accusationsState.items : EMPTY_ACCUSATIONS,
    submittingMissionId,
    submissionsBusy: submittingMissionId !== null,
    accusationsBusy,
    confirmBusy,
    createSubmission,
    createAccusation,
    confirmMissions,
    revokeConfirmMissions,
  };
}
