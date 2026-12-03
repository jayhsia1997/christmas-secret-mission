import type { Game } from "./types";

export function suggestedRemainingMs(game: Game, nowMs: number): number | null {
  if (game.startedAtMs == null) {
    return null;
  }

  const endsAt = game.startedAtMs + game.suggestedDurationMinutes * 60_000;
  return endsAt - nowMs;
}

export function formatSuggestedRemaining(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${seconds.toString().padStart(2, "0")}`;
}
