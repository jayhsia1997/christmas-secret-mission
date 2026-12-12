import { describe, expect, it } from "vitest";
import { rankPlayers } from "./rankPlayers";
import {
  defaultRevealedMissionPlayerId,
  missionsForRevealedPlayer,
  resolveRevealedMissionPlayerId,
} from "./revealedMissions";
import type { GameMission, Player } from "./types";

function player(id: string, nickname: string, score: number): Player {
  return {
    id,
    uid: `uid-${id}`,
    nickname,
    avatarId: "santa",
    score,
    missionsConfirmed: false,
    missionReassignCount: 0,
  };
}

function mission(
  id: string,
  holderPlayerId: string,
  difficulty: GameMission["difficulty"],
  voided = false
): GameMission {
  return {
    id,
    bankId: `bank-${id}`,
    difficulty,
    points: difficulty === "Easy" ? 10 : difficulty === "Medium" ? 20 : 30,
    descriptionEn: `Mission ${id}`,
    descriptionZh: `任務 ${id}`,
    holderPlayerId,
    voided,
  };
}

describe("defaultRevealedMissionPlayerId", () => {
  it("returns null for an empty Player list", () => {
    expect(defaultRevealedMissionPlayerId([], "p-self")).toBeNull();
    expect(defaultRevealedMissionPlayerId([])).toBeNull();
  });

  it("selects the viewing Player when present", () => {
    const ranked = rankPlayers([player("p1", "Ruby", 30), player("p2", "Kevin", 10)]);
    expect(defaultRevealedMissionPlayerId(ranked, "p2")).toBe("p2");
  });

  it("selects the first-ranked Player when selfPlayerId is omitted or unavailable", () => {
    const ranked = rankPlayers([player("p2", "Kevin", 10), player("p1", "Ruby", 30)]);
    expect(defaultRevealedMissionPlayerId(ranked)).toBe("p1");
    expect(defaultRevealedMissionPlayerId(ranked, "missing-id")).toBe("p1");
  });
});

describe("resolveRevealedMissionPlayerId", () => {
  it("keeps the selected Player across ranking changes in the same Game", () => {
    const updatedRanked = rankPlayers([player("p1", "Ruby", 10), player("p2", "Kevin", 40)]);
    expect(updatedRanked[0].id).toBe("p2");

    expect(
      resolveRevealedMissionPlayerId({
        rankedPlayers: updatedRanked,
        currentSelection: { gameId: "game-1", playerId: "p1" },
        gameId: "game-1",
      })
    ).toBe("p1");
  });

  it("falls back to default selection when the selected Player disappears", () => {
    const remaining = rankPlayers([player("p1", "Ruby", 30), player("p2", "Kevin", 10)]);

    // Host surface: falls back to first-ranked.
    expect(
      resolveRevealedMissionPlayerId({
        rankedPlayers: remaining,
        currentSelection: { gameId: "game-1", playerId: "p-removed" },
        gameId: "game-1",
      })
    ).toBe("p1");

    // Player surface: falls back to viewing Player when present.
    expect(
      resolveRevealedMissionPlayerId({
        rankedPlayers: remaining,
        currentSelection: { gameId: "game-1", playerId: "p-removed" },
        gameId: "game-1",
        selfPlayerId: "p2",
      })
    ).toBe("p2");
  });

  it("resets to default selection when entering a different Game", () => {
    const ranked = rankPlayers([player("p1", "Ruby", 30), player("p2", "Kevin", 10)]);

    expect(
      resolveRevealedMissionPlayerId({
        rankedPlayers: ranked,
        currentSelection: { gameId: "game-1", playerId: "p2" },
        gameId: "game-2",
      })
    ).toBe("p1");
  });

  it("returns null safely when Player list becomes empty", () => {
    expect(
      resolveRevealedMissionPlayerId({
        rankedPlayers: [],
        currentSelection: { gameId: "game-1", playerId: "p1" },
        gameId: "game-1",
        selfPlayerId: "p1",
      })
    ).toBeNull();
  });
});

describe("missionsForRevealedPlayer", () => {
  it("filters to the selected Player and orders Easy, Medium, Hard with stable id tie-breaker", () => {
    const allMissions = [
      mission("m-hard-b", "p1", "Hard"),
      mission("m-other-easy", "p2", "Easy"),
      mission("m-medium-1", "p1", "Medium"),
      mission("m-hard-a", "p1", "Hard", true),
      mission("m-easy-1", "p1", "Easy"),
    ];

    const selected = missionsForRevealedPlayer(allMissions, "p1");
    expect(selected.map((m) => m.id)).toEqual(["m-easy-1", "m-medium-1", "m-hard-a", "m-hard-b"]);
    expect(selected.every((m) => m.holderPlayerId === "p1")).toBe(true);
  });

  it("returns an empty list without falling back to another Player's Missions", () => {
    const allMissions = [mission("m-other", "p2", "Easy")];
    expect(missionsForRevealedPlayer(allMissions, "p1")).toEqual([]);
    expect(missionsForRevealedPlayer(allMissions, null)).toEqual([]);
  });
});
