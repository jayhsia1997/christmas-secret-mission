import { useEffect, useState } from "react";
import { firebaseInit } from "../firebase/client";
import type { CatalogMission } from "../firebase/missions/mapMission";
import { subscribeCatalog } from "../firebase/missions/repository";

export function useGameCatalog(gameId: string | null) {
  const [catalog, setCatalog] = useState<CatalogMission[]>([]);

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      return;
    }

    return subscribeCatalog(firebaseInit.clients.db, gameId, setCatalog);
  }, [gameId]);

  return gameId ? catalog : [];
}
