import type { GameMission, Player } from "./types";

const DIFFICULTY_ORDER = ["Easy", "Medium", "Hard"] as const;

export type RevealedMissionSelection = {
  gameId: string;
  playerId: string;
};

/** Default selected Player for revealed Missions: viewing Player when present, else first-ranked. */
export function defaultRevealedMissionPlayerId(rankedPlayers: readonly Player[], selfPlayerId?: string): string | null {
  if (rankedPlayers.length === 0) {
    return null;
  }
  if (selfPlayerId && rankedPlayers.some((player) => player.id === selfPlayerId)) {
    return selfPlayerId;
  }
  return rankedPlayers[0].id;
}

/**
 * Keep the selected Player stable across ordinary updates (including rank changes) within the same Game;
 * fall back to default selection on Game change or if the selected Player disappears.
 */
export function resolveRevealedMissionPlayerId(params: {
  rankedPlayers: readonly Player[];
  currentSelection: RevealedMissionSelection | null;
  gameId: string;
  selfPlayerId?: string;
}): string | null {
  const { rankedPlayers, currentSelection, gameId, selfPlayerId } = params;
  if (rankedPlayers.length === 0) {
    return null;
  }
  if (
    currentSelection !== null &&
    currentSelection.gameId === gameId &&
    rankedPlayers.some((player) => player.id === currentSelection.playerId)
  ) {
    return currentSelection.playerId;
  }
  return defaultRevealedMissionPlayerId(rankedPlayers, selfPlayerId);
}

/** Selected Player's Missions ordered Easy → Medium → Hard with stable id ordering for equal Difficulty. */
export function missionsForRevealedPlayer(missions: readonly GameMission[], playerId: string | null): GameMission[] {
  if (!playerId) {
    return [];
  }
  return missions
    .filter((mission) => mission.holderPlayerId === playerId)
    .sort((a, b) => {
      const byDifficulty = DIFFICULTY_ORDER.indexOf(a.difficulty) - DIFFICULTY_ORDER.indexOf(b.difficulty);
      if (byDifficulty !== 0) {
        return byDifficulty;
      }
      return a.id.localeCompare(b.id);
    });
}
