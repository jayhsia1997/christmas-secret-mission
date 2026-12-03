import type { Game, GamePhase, Prize, PrizeRecipient } from "../../domain/game/types";
import { DEFAULT_SUGGESTED_DURATION_MINUTES } from "../../domain/game/types";

export type GameDocument = {
  hostUid: string;
  gameCode: string;
  phase: GamePhase;
  prizes: Prize[];
  prizeRecipients: PrizeRecipient[] | null;
  paused: boolean;
  startedAtMs: number | null;
  suggestedDurationMinutes: number;
};

export function toGameDocument(game: Game): GameDocument {
  return {
    hostUid: game.hostUid,
    gameCode: game.gameCode,
    phase: game.phase,
    prizes: game.prizes,
    prizeRecipients: game.prizeRecipients,
    paused: game.paused,
    startedAtMs: game.startedAtMs,
    suggestedDurationMinutes: game.suggestedDurationMinutes,
  };
}

export function fromGameDocument(id: string, data: GameDocument): Game {
  return {
    id,
    hostUid: data.hostUid,
    gameCode: data.gameCode,
    phase: data.phase,
    prizes: data.prizes,
    prizeRecipients: data.prizeRecipients ?? null,
    paused: data.paused ?? false,
    startedAtMs: data.startedAtMs ?? null,
    suggestedDurationMinutes: data.suggestedDurationMinutes ?? DEFAULT_SUGGESTED_DURATION_MINUTES,
  };
}
