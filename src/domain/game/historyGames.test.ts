import { describe, expect, it } from "vitest";
import { canDeleteHistoryGame, selectHistoryGames } from "./historyGames";
import type { Game, GamePhase } from "./types";

function makeGame(overrides: Partial<Game> & { id: string; gameCode: string; phase: GamePhase }): Game {
  return {
    hostUid: "host-a",
    prizes: [],
    prizeRecipients: null,
    paused: false,
    startedAtMs: null,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: 5,
    accusationFailurePoints: 10,
    accusationLimit: 3,
    closedAtMs: null,
    ...overrides,
  };
}

describe("selectHistoryGames", () => {
  it("returns only the owning Host's Archived and Cancelled Games", () => {
    const games: Game[] = [
      makeGame({ id: "g-setup", gameCode: "SET001", phase: "Setup" }),
      makeGame({ id: "g-lobby", gameCode: "LOB001", phase: "Lobby" }),
      makeGame({ id: "g-play", gameCode: "PLY001", phase: "InProgress", startedAtMs: 1000 }),
      makeGame({ id: "g-reveal", gameCode: "REV001", phase: "Reveal", startedAtMs: 2000 }),
      makeGame({ id: "g-results", gameCode: "RES001", phase: "Results", startedAtMs: 3000 }),
      makeGame({ id: "g-archived", gameCode: "ARC001", phase: "Archived", closedAtMs: 5000 }),
      makeGame({ id: "g-cancelled", gameCode: "CAN001", phase: "Cancelled", closedAtMs: 4000 }),
      makeGame({ id: "g-other-host", hostUid: "host-b", gameCode: "OTH001", phase: "Archived", closedAtMs: 9000 }),
    ];

    const result = selectHistoryGames(games, "host-a");
    expect(result.map((game) => game.id)).toEqual(["g-archived", "g-cancelled"]);
  });

  it("orders most recently closed first with deterministic tie-breakers and without mutating input", () => {
    const input: Game[] = [
      makeGame({ id: "g-null-b", gameCode: "ZZZ001", phase: "Cancelled", closedAtMs: null }),
      makeGame({ id: "g-null-a", gameCode: "AAA001", phase: "Archived", closedAtMs: null, startedAtMs: 2000 }),
      makeGame({ id: "g-tie-2", gameCode: "BBB002", phase: "Archived", closedAtMs: 5000, startedAtMs: 1000 }),
      makeGame({ id: "g-tie-1", gameCode: "AAA002", phase: "Archived", closedAtMs: 5000, startedAtMs: 1000 }),
      makeGame({ id: "g-tie-started", gameCode: "CCC001", phase: "Archived", closedAtMs: 5000, startedAtMs: 3000 }),
      makeGame({ id: "g-latest", gameCode: "NEW001", phase: "Cancelled", closedAtMs: 8000 }),
    ];
    const originalOrder = input.map((game) => game.id);

    const sorted = selectHistoryGames(input, "host-a");
    expect(sorted.map((game) => game.id)).toEqual([
      "g-latest",
      "g-tie-started",
      "g-tie-1",
      "g-tie-2",
      "g-null-a",
      "g-null-b",
    ]);
    expect(input.map((game) => game.id)).toEqual(originalOrder);
  });
});

describe("canDeleteHistoryGame", () => {
  it("allows the owning Host to delete Archived and Cancelled Games", () => {
    expect(canDeleteHistoryGame(makeGame({ id: "g-a", gameCode: "ARC001", phase: "Archived" }), "host-a")).toEqual({
      ok: true,
    });
    expect(canDeleteHistoryGame(makeGame({ id: "g-c", gameCode: "CAN001", phase: "Cancelled" }), "host-a")).toEqual({
      ok: true,
    });
  });

  it("rejects deleting unfinished Games in every non-terminal phase", () => {
    const unfinishedPhases: GamePhase[] = ["Setup", "Lobby", "MissionCheck", "InProgress", "Reveal", "Results"];
    for (const phase of unfinishedPhases) {
      const result = canDeleteHistoryGame(makeGame({ id: `g-${phase}`, gameCode: "UNF001", phase }), "host-a");
      expect(result.ok).toBe(false);
    }
  });

  it("rejects deleting a Game owned by a different Host", () => {
    const result = canDeleteHistoryGame(
      makeGame({ id: "g-other", hostUid: "host-b", gameCode: "OTH001", phase: "Archived" }),
      "host-a"
    );
    expect(result.ok).toBe(false);
  });
});
