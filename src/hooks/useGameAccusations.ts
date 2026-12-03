import { useCallback, useEffect, useState } from "react";
import type { Accusation, Game, Player } from "../domain/game/types";
import { createPlayerAccusation, subscribeAccusations } from "../firebase/accusations/repository";
import { firebaseInit } from "../firebase/client";
import type { CatalogMission } from "../firebase/missions/mapMission";

export function useGameAccusations(gameId: string | null, playerUid?: string | null) {
  const [accusations, setAccusations] = useState<Accusation[]>([]);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return;
    }

    return subscribeAccusations(firebaseInit.clients.db, gameId, setAccusations, playerUid ?? undefined);
  }, [gameId, playerUid]);

  const createAccusation = useCallback(
    async (game: Game, accuser: Player, accused: Player, catalogMission: CatalogMission) => {
      if (!firebaseInit.ok) {
        throw new Error("Firebase is not configured");
      }

      setBusy(true);
      try {
        return await createPlayerAccusation(firebaseInit.clients.db, game, {
          accuser,
          accused,
          catalogMission,
        });
      } finally {
        setBusy(false);
      }
    },
    []
  );

  return {
    accusations: gameId ? accusations : [],
    busy,
    createAccusation,
  };
}
