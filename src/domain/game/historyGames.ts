import { isClosedPhase, type Game } from "./types";

function compareNullableDesc(a: number | null, b: number | null): number {
  if (a === b) {
    return 0;
  }
  if (a === null) {
    return 1;
  }
  if (b === null) {
    return -1;
  }
  return b - a;
}

/** Filter to the owning Host's Archived/Cancelled Games in stable reverse-chronological order. */
export function selectHistoryGames(games: readonly Game[], hostUid: string): Game[] {
  return games
    .filter((game) => game.hostUid === hostUid && isClosedPhase(game.phase))
    .sort((a, b) => {
      const byClosed = compareNullableDesc(a.closedAtMs, b.closedAtMs);
      if (byClosed !== 0) {
        return byClosed;
      }
      const byStarted = compareNullableDesc(a.startedAtMs, b.startedAtMs);
      if (byStarted !== 0) {
        return byStarted;
      }
      const byCode = a.gameCode.localeCompare(b.gameCode);
      if (byCode !== 0) {
        return byCode;
      }
      return a.id.localeCompare(b.id);
    });
}

export type DeleteHistoryGameEligibility = { ok: true } | { ok: false; reason: string };

/** Only the owning Host may permanently delete an Archived or Cancelled Game. */
export function canDeleteHistoryGame(game: Game, hostUid: string): DeleteHistoryGameEligibility {
  if (game.hostUid !== hostUid) {
    return { ok: false, reason: "Only the owning Host can delete this Game" };
  }
  if (!isClosedPhase(game.phase)) {
    return { ok: false, reason: "Only Archived or Cancelled Games can be deleted" };
  }
  return { ok: true };
}
