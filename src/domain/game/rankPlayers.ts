import type { Player } from "./types";

function comparePlayersForRank(a: Player, b: Player): number {
  if (b.score !== a.score) {
    return b.score - a.score;
  }
  const byNickname = a.nickname.localeCompare(b.nickname);
  if (byNickname !== 0) {
    return byNickname;
  }
  return a.id.localeCompare(b.id);
}

/** Score leaderboard order used for Results display and default Prize mapping. */
export function rankPlayers(players: Player[]): Player[] {
  return [...players].sort(comparePlayersForRank);
}
