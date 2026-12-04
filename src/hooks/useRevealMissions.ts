import { useEffect, useMemo, useState } from "react";
import { useAppServices } from "../app/services";
import type { GameMission } from "../domain/game/types";

type RevealMissionsSource = "player" | "host";

/**
 * Subscribe to every Player's Missions for Reveal / Results via AppServices
 * (Firebase in production; fixture in `vite --mode fixture`).
 */
export function useRevealMissions(gameId: string | null, playerIds: string[], source: RevealMissionsSource = "player") {
  const { playerPlay, hostLive } = useAppServices();
  const gateway = source === "host" ? hostLive : playerPlay;
  const [missions, setMissions] = useState<GameMission[]>([]);
  const playerKey = useMemo(() => [...playerIds].sort().join("|"), [playerIds]);
  const active = Boolean(gameId && playerKey && gateway);

  useEffect(() => {
    if (!gameId || !gateway || !playerKey) {
      setMissions([]);
      return;
    }
    const stablePlayerIds = playerKey.split("|");
    return gateway.subscribeAllPlayerMissions(gameId, stablePlayerIds, setMissions);
  }, [gameId, gateway, playerKey]);

  return {
    missions: active ? missions : [],
  };
}
