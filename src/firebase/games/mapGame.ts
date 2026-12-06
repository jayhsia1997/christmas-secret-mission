import type { Game, GamePhase, Prize, PrizeRecipient } from "../../domain/game/types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
  DEFAULT_SUGGESTED_DURATION_MINUTES,
} from "../../domain/game/types";

export type GameDocument = {
  hostUid: string;
  gameCode: string;
  phase: GamePhase;
  prizes: Prize[];
  prizeRecipients: PrizeRecipient[] | null;
  paused: boolean;
  startedAtMs: number | null;
  suggestedDurationMinutes: number;
  accusationSuccessPoints: number;
  accusationFailurePoints: number;
  accusationLimit: number;
  closedAtMs?: number | null;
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
    accusationSuccessPoints: game.accusationSuccessPoints,
    accusationFailurePoints: game.accusationFailurePoints,
    accusationLimit: game.accusationLimit,
    closedAtMs: game.closedAtMs,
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
    accusationSuccessPoints: data.accusationSuccessPoints ?? DEFAULT_ACCUSATION_SUCCESS_POINTS,
    accusationFailurePoints: data.accusationFailurePoints ?? DEFAULT_ACCUSATION_FAILURE_POINTS,
    accusationLimit: data.accusationLimit ?? DEFAULT_ACCUSATION_LIMIT,
    closedAtMs: data.closedAtMs ?? null,
  };
}
