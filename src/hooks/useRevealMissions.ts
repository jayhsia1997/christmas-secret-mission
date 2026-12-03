import { useEffect, useMemo, useState } from "react";
import type { GameMission } from "../domain/game/types";
import { firebaseInit } from "../firebase/client";
import type { CatalogMission, PlayerMissionDocument } from "../firebase/missions/mapMission";
import {
  mergeAllPlayerMissions,
  subscribeAllPlayerMissionItems,
  subscribeCatalog,
} from "../firebase/missions/repository";

export function useRevealMissions(gameId: string | null, playerIds: string[]) {
  const [catalog, setCatalog] = useState<CatalogMission[]>([]);
  const [itemsByPlayer, setItemsByPlayer] = useState<
    Record<string, Array<{ id: string; data: PlayerMissionDocument }>>
  >({});
  const playerKey = [...playerIds].sort().join("|");
  const active = Boolean(gameId && playerKey);

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return;
    }
    return subscribeCatalog(firebaseInit.clients.db, gameId, setCatalog);
  }, [gameId]);

  useEffect(() => {
    if (!gameId || !firebaseInit.ok || !playerKey) {
      return;
    }
    const stablePlayerIds = playerKey.split("|");
    return subscribeAllPlayerMissionItems(firebaseInit.clients.db, gameId, stablePlayerIds, setItemsByPlayer);
  }, [gameId, playerKey]);

  const missions: GameMission[] = useMemo(() => {
    if (!active) {
      return [];
    }
    return mergeAllPlayerMissions(catalog, itemsByPlayer);
  }, [active, catalog, itemsByPlayer]);

  return {
    catalog: gameId ? catalog : [],
    missions,
  };
}
