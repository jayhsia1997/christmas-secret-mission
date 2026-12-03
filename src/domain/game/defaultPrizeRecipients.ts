import { rankPlayers } from "./rankPlayers";
import type { Player, PrizeRecipient } from "./types";

/** Maps Score leaderboard ranks 1–3 (or fewer when the Game has fewer Players). */
export function defaultPrizeRecipients(players: Player[]): PrizeRecipient[] {
  return rankPlayers(players)
    .slice(0, 3)
    .map((player, index) => ({
      rank: (index + 1) as 1 | 2 | 3,
      playerId: player.id,
    }));
}
