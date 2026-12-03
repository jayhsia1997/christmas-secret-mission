import { useEffect, useState } from "react";
import type { ActivityLogEntry } from "../domain/game/types";
import { subscribeActivityLog } from "../firebase/activityLog/repository";
import { firebaseInit } from "../firebase/client";

export function useActivityLog(gameId: string | null): ActivityLogEntry[] {
  const [entries, setEntries] = useState<ActivityLogEntry[]>([]);

  useEffect(() => {
    if (!gameId || !firebaseInit.ok) {
      setEntries([]);
      return;
    }

    return subscribeActivityLog(firebaseInit.clients.db, gameId, setEntries);
  }, [gameId]);

  return entries;
}
