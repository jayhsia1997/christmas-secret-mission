import { describe, expect, it } from "vitest";
import { formatSuggestedRemaining, suggestedRemainingMs } from "./suggestedTimer";
import type { Game } from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
} from "./types";

const baseGame: Game = {
  id: "game-1",
  hostUid: "host-1",
  gameCode: "AB12CD",
  phase: "InProgress",
  prizes: [],
  prizeRecipients: null,
  paused: false,
  startedAtMs: 1_000_000,
  suggestedDurationMinutes: 60,
  accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
  accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
  accusationLimit: DEFAULT_ACCUSATION_LIMIT,
  closedAtMs: null,
};

describe("suggestedTimer", () => {
  it("returns null before the Game has started", () => {
    expect(suggestedRemainingMs({ ...baseGame, startedAtMs: null }, 1_000_000)).toBeNull();
  });

  it("returns remaining ms until the suggested end", () => {
    expect(suggestedRemainingMs(baseGame, 1_000_000 + 5 * 60_000)).toBe(55 * 60_000);
  });

  it("formats remaining time as m:ss and clamps at zero", () => {
    expect(formatSuggestedRemaining(125_000)).toBe("2:05");
    expect(formatSuggestedRemaining(-1_000)).toBe("0:00");
  });
});
