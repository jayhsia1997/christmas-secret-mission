import { describe, expect, it } from "vitest";
import { applyCommand } from "./applyCommand";
import type { Difficulty, Game, MissionBankEntry, Player, Prize } from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
  isUnfinishedPhase,
} from "./types";

const prizes: Prize[] = [
  { rank: 1, name: "Gold cocoa", description: "Fancy mug" },
  { rank: 2, name: "Silver scarf" },
  { rank: 3, name: "Bronze socks" },
];

function createdGame(overrides: Partial<Game> = {}): Game {
  return {
    id: "game-1",
    hostUid: "host-1",
    gameCode: "AB12CD",
    phase: "Setup",
    prizes: [],
    prizeRecipients: null,
    paused: false,
    startedAtMs: null,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
    accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
    accusationLimit: DEFAULT_ACCUSATION_LIMIT,
    closedAtMs: null,
    ...overrides,
  };
}

function player(id: string): Player {
  return {
    id,
    uid: `uid-${id}`,
    nickname: id,
    avatarId: "holly",
    score: 0,
    missionsConfirmed: false,
    missionReassignCount: 0,
  };
}

function bankEntry(id: string, difficulty: Difficulty, points: number): MissionBankEntry {
  return {
    id,
    difficulty,
    points,
    descriptionEn: `${id} en`,
    descriptionZh: `${id} zh`,
  };
}

function bankForPlayers(playerCount: number): MissionBankEntry[] {
  const entries: MissionBankEntry[] = [];
  for (let i = 0; i < playerCount; i += 1) {
    entries.push(bankEntry(`E${i}`, "Easy", 10));
    entries.push(bankEntry(`M${i}`, "Medium", 20));
    entries.push(bankEntry(`H${i}`, "Hard", 30));
  }
  return entries;
}

describe("applyCommand", () => {
  it("creates a Game in Setup owned by the Host", () => {
    const result = applyCommand(null, {
      type: "CreateGame",
      gameId: "game-1",
      hostUid: "host-1",
      gameCode: "AB12CD",
    });

    expect(result).toEqual({
      ok: true,
      game: {
        id: "game-1",
        hostUid: "host-1",
        gameCode: "AB12CD",
        phase: "Setup",
        prizes: [],
        prizeRecipients: null,
        paused: false,
        startedAtMs: null,
        suggestedDurationMinutes: 60,
        accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
        accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
        accusationLimit: DEFAULT_ACCUSATION_LIMIT,
        closedAtMs: null,
      },
    });
  });

  it("configures Accusation Rewards and Limit during Setup", () => {
    const result = applyCommand(createdGame(), {
      type: "ConfigureAccusationRewards",
      successPoints: 7,
      failurePoints: 15,
      accusationLimit: 5,
    });

    expect(result).toEqual({
      ok: true,
      game: createdGame({
        accusationSuccessPoints: 7,
        accusationFailurePoints: 15,
        accusationLimit: 5,
      }),
    });
  });

  it("rejects ConfigureAccusationRewards outside Setup", () => {
    const result = applyCommand(createdGame({ phase: "Lobby", prizes }), {
      type: "ConfigureAccusationRewards",
      successPoints: 7,
      failurePoints: 15,
      accusationLimit: 5,
    });

    expect(result).toEqual({
      ok: false,
      reason: "Accusation Rewards can only be configured during Setup",
    });
  });

  it("rejects ConfigureAccusationRewards with invalid values", () => {
    expect(
      applyCommand(createdGame(), {
        type: "ConfigureAccusationRewards",
        successPoints: -1,
        failurePoints: 10,
        accusationLimit: 3,
      })
    ).toEqual({
      ok: false,
      reason: "Accusation Rewards and Limit must be valid integers",
    });

    expect(
      applyCommand(createdGame(), {
        type: "ConfigureAccusationRewards",
        successPoints: 5,
        failurePoints: 10,
        accusationLimit: 0,
      })
    ).toEqual({
      ok: false,
      reason: "Accusation Rewards and Limit must be valid integers",
    });
  });

  it("rejects CreateGame when a Game already exists", () => {
    const result = applyCommand(createdGame(), {
      type: "CreateGame",
      gameId: "game-2",
      hostUid: "host-2",
      gameCode: "ZZ99YY",
    });

    expect(result).toEqual({
      ok: false,
      reason: "Game already exists",
    });
  });

  it("rejects CreateGame when hostUid or gameCode is blank", () => {
    expect(
      applyCommand(null, {
        type: "CreateGame",
        gameId: "game-1",
        hostUid: "  ",
        gameCode: "AB12CD",
      })
    ).toEqual({ ok: false, reason: "hostUid is required" });

    expect(
      applyCommand(null, {
        type: "CreateGame",
        gameId: "game-1",
        hostUid: "host-1",
        gameCode: "",
      })
    ).toEqual({ ok: false, reason: "gameCode is required" });
  });

  it("configures Prizes for ranks 1–3 during Setup", () => {
    const result = applyCommand(createdGame(), {
      type: "ConfigurePrizes",
      prizes,
    });

    expect(result).toEqual({
      ok: true,
      game: createdGame({ prizes }),
    });
  });

  it("rejects ConfigurePrizes outside Setup", () => {
    const result = applyCommand(createdGame({ phase: "Lobby", prizes }), {
      type: "ConfigurePrizes",
      prizes: [
        { rank: 1, name: "A" },
        { rank: 2, name: "B" },
        { rank: 3, name: "C" },
      ],
    });

    expect(result).toEqual({
      ok: false,
      reason: "Prizes can only be configured during Setup",
    });
  });

  it("rejects ConfigurePrizes when ranks 1–3 names are incomplete", () => {
    const result = applyCommand(createdGame(), {
      type: "ConfigurePrizes",
      prizes: [
        { rank: 1, name: "Gold" },
        { rank: 2, name: "  " },
        { rank: 3, name: "Bronze" },
      ],
    });

    expect(result).toEqual({
      ok: false,
      reason: "Prize name is required for ranks 1–3",
    });
  });

  it("opens Lobby from Setup after create", () => {
    const result = applyCommand(createdGame({ prizes }), {
      type: "OpenLobby",
    });

    expect(result).toEqual({
      ok: true,
      game: createdGame({ phase: "Lobby", prizes }),
    });
  });

  it("rejects OpenLobby when phase is not Setup", () => {
    expect(
      applyCommand(createdGame({ phase: "Lobby", prizes }), {
        type: "OpenLobby",
      })
    ).toEqual({
      ok: false,
      reason: "Lobby can only be opened from Setup",
    });

    expect(
      applyCommand(createdGame({ phase: "InProgress", prizes }), {
        type: "OpenLobby",
      })
    ).toEqual({
      ok: false,
      reason: "Lobby can only be opened from Setup",
    });
  });

  it("rejects OpenLobby when Prizes are not configured", () => {
    const result = applyCommand(createdGame(), { type: "OpenLobby" });

    expect(result).toEqual({
      ok: false,
      reason: "Prizes for ranks 1–3 are required before Lobby",
    });
  });

  it("rejects commands that require an existing Game", () => {
    expect(applyCommand(null, { type: "OpenLobby" })).toEqual({
      ok: false,
      reason: "Game does not exist",
    });

    expect(
      applyCommand(null, {
        type: "ConfigurePrizes",
        prizes,
      })
    ).toEqual({
      ok: false,
      reason: "Game does not exist",
    });
  });

  it("rejects AssignMissions when phase is not Lobby", () => {
    const result = applyCommand(createdGame({ phase: "Setup", prizes }), {
      type: "AssignMissions",
      players: [
        {
          id: "alice",
          uid: "u1",
          nickname: "Alice",
          avatarId: "holly",
          score: 0,
          missionsConfirmed: false,
          missionReassignCount: 0,
        },
      ],
      missionBank: [],
    });

    expect(result).toEqual({
      ok: false,
      reason: "Missions can only be assigned from Lobby",
    });
  });

  it("rejects AssignMissions when there are no Players", () => {
    const result = applyCommand(createdGame({ phase: "Lobby", prizes }), {
      type: "AssignMissions",
      players: [],
      missionBank: [],
    });

    expect(result).toEqual({
      ok: false,
      reason: "At least one Player is required to assign Missions",
    });
  });

  it("rejects AssignMissions when Mission Bank cannot cover one E/M/H per Player", () => {
    const result = applyCommand(createdGame({ phase: "Lobby", prizes }), {
      type: "AssignMissions",
      players: [player("alice"), player("bob")],
      missionBank: [
        bankEntry("E0", "Easy", 10),
        bankEntry("M0", "Medium", 20),
        bankEntry("M1", "Medium", 20),
        bankEntry("H0", "Hard", 30),
        bankEntry("H1", "Hard", 30),
      ],
    });

    expect(result).toEqual({
      ok: false,
      reason: "Mission Bank does not have enough Missions for every Player",
    });
  });

  it("assigns Missions into Mission Check with one Easy, Medium, and Hard Mission per Player and no reused texts", () => {
    const players = [player("alice"), player("bob")];
    const missionBank = bankForPlayers(2);
    let tick = 0;
    const random = () => {
      tick += 1;
      return (tick % 10) / 10;
    };

    const result = applyCommand(createdGame({ phase: "Lobby", prizes }), {
      type: "AssignMissions",
      players,
      missionBank,
      random,
    });

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.game.phase).toBe("MissionCheck");
    expect(result.game.startedAtMs).toBeNull();
    expect(result.missions).toHaveLength(6);

    const bankIds = result.missions!.map((mission) => mission.bankId);
    expect(new Set(bankIds).size).toBe(6);

    for (const seat of players) {
      const held = result.missions!.filter((mission) => mission.holderPlayerId === seat.id);
      expect(held.map((mission) => mission.difficulty).sort()).toEqual(["Easy", "Hard", "Medium"]);
      expect(held.every((mission) => mission.voided === false)).toBe(true);
    }

    for (const mission of result.missions!) {
      const source = missionBank.find((entry) => entry.id === mission.bankId);
      expect(source).toBeTruthy();
      expect(mission).toMatchObject({
        id: mission.bankId,
        difficulty: source!.difficulty,
        points: source!.points,
        descriptionEn: source!.descriptionEn,
        descriptionZh: source!.descriptionZh,
        voided: false,
      });
    }
  });

  it("starts In Progress from Mission Check", () => {
    const missionCheck = createdGame({ phase: "MissionCheck", prizes });
    const result = applyCommand(missionCheck, {
      type: "StartInProgress",
      nowMs: 1_700_000_000_000,
    });

    expect(result).toEqual({
      ok: true,
      game: {
        ...missionCheck,
        phase: "InProgress",
        startedAtMs: 1_700_000_000_000,
        suggestedDurationMinutes: 60,
      },
    });
  });

  it("rejects StartInProgress outside Mission Check and rejects returning to Lobby", () => {
    expect(
      applyCommand(createdGame({ phase: "Lobby", prizes }), {
        type: "StartInProgress",
        nowMs: 1_700_000_000_000,
      })
    ).toEqual({
      ok: false,
      reason: "In Progress can only be started from Mission Check",
    });

    expect(
      applyCommand(createdGame({ phase: "MissionCheck", prizes }), {
        type: "OpenLobby",
      })
    ).toEqual({
      ok: false,
      reason: "Lobby can only be opened from Setup",
    });
  });

  it("archives a Game from Results and records closedAtMs", () => {
    const resultsGame = createdGame({
      phase: "Results",
      prizes,
      prizeRecipients: [{ rank: 1, playerId: "alice" }],
      startedAtMs: 1_700_000_000_000,
    });

    const result = applyCommand(resultsGame, {
      type: "ArchiveGame",
      nowMs: 1_700_003_600_000,
    });

    expect(result).toEqual({
      ok: true,
      game: {
        ...resultsGame,
        phase: "Archived",
        closedAtMs: 1_700_003_600_000,
      },
    });
  });

  it.each(["Setup", "Lobby", "InProgress", "Reveal", "Archived", "Cancelled"] as const)(
    "rejects ArchiveGame from %s",
    (phase) => {
      const result = applyCommand(createdGame({ phase, prizes }), {
        type: "ArchiveGame",
        nowMs: 1_700_003_600_000,
      });

      expect(result).toEqual({
        ok: false,
        reason: "Game can only be archived from Results",
      });
    }
  );

  it("rejects ArchiveGame when Game does not exist or closedAtMs is invalid", () => {
    expect(applyCommand(null, { type: "ArchiveGame", nowMs: 1000 })).toEqual({
      ok: false,
      reason: "Game does not exist",
    });

    expect(applyCommand(createdGame({ phase: "Results" }), { type: "ArchiveGame", nowMs: -1 })).toEqual({
      ok: false,
      reason: "closedAtMs must be a non-negative integer",
    });
  });

  it("cancels a Game from Setup, Lobby, or Mission Check and records closedAtMs", () => {
    const setupGame = createdGame({ phase: "Setup" });
    expect(applyCommand(setupGame, { type: "CancelGame", nowMs: 1_700_001_000_000 })).toEqual({
      ok: true,
      game: {
        ...setupGame,
        phase: "Cancelled",
        closedAtMs: 1_700_001_000_000,
      },
    });

    const lobbyGame = createdGame({ phase: "Lobby", prizes });
    expect(applyCommand(lobbyGame, { type: "CancelGame", nowMs: 1_700_002_000_000 })).toEqual({
      ok: true,
      game: {
        ...lobbyGame,
        phase: "Cancelled",
        closedAtMs: 1_700_002_000_000,
      },
    });

    const missionCheckGame = createdGame({ phase: "MissionCheck", prizes });
    expect(applyCommand(missionCheckGame, { type: "CancelGame", nowMs: 1_700_002_500_000 })).toEqual({
      ok: true,
      game: {
        ...missionCheckGame,
        phase: "Cancelled",
        closedAtMs: 1_700_002_500_000,
      },
    });
  });

  it.each(["InProgress", "Reveal", "Results", "Archived", "Cancelled"] as const)(
    "rejects CancelGame from %s",
    (phase) => {
      const result = applyCommand(createdGame({ phase, prizes }), {
        type: "CancelGame",
        nowMs: 1_700_003_600_000,
      });

      expect(result).toEqual({
        ok: false,
        reason: "Game can only be cancelled from Setup, Lobby, or Mission Check",
      });
    }
  );

  it("rejects CancelGame when Game does not exist or closedAtMs is invalid", () => {
    expect(applyCommand(null, { type: "CancelGame", nowMs: 1000 })).toEqual({
      ok: false,
      reason: "Game does not exist",
    });

    expect(applyCommand(createdGame({ phase: "Setup" }), { type: "CancelGame", nowMs: -1 })).toEqual({
      ok: false,
      reason: "closedAtMs must be a non-negative integer",
    });
  });

  it("treats Archived and Cancelled as irreversible for lifecycle commands and outside unfinished phases", () => {
    const archived = createdGame({ phase: "Archived", prizes, closedAtMs: 1_700_003_600_000 });
    const cancelled = createdGame({ phase: "Cancelled", prizes, closedAtMs: 1_700_003_600_000 });
    expect(isUnfinishedPhase("Setup")).toBe(true);
    expect(isUnfinishedPhase("Lobby")).toBe(true);
    expect(isUnfinishedPhase("MissionCheck")).toBe(true);
    expect(isUnfinishedPhase("InProgress")).toBe(true);
    expect(isUnfinishedPhase("Reveal")).toBe(true);
    expect(isUnfinishedPhase("Results")).toBe(true);
    expect(isUnfinishedPhase("Archived")).toBe(false);
    expect(isUnfinishedPhase("Cancelled")).toBe(false);

    for (const terminal of [archived, cancelled]) {
      expect(applyCommand(terminal, { type: "OpenLobby" }).ok).toBe(false);
      expect(applyCommand(terminal, { type: "ConfigurePrizes", prizes }).ok).toBe(false);
      expect(
        applyCommand(terminal, {
          type: "ConfigureAccusationRewards",
          successPoints: 5,
          failurePoints: 10,
          accusationLimit: 3,
        }).ok
      ).toBe(false);
      expect(
        applyCommand(terminal, {
          type: "AssignMissions",
          players: [player("alice")],
          missionBank: bankForPlayers(1),
        }).ok
      ).toBe(false);
      expect(applyCommand(terminal, { type: "StartInProgress", nowMs: 1_700_004_000_000 }).ok).toBe(false);
      expect(applyCommand(terminal, { type: "ArchiveGame", nowMs: 1_700_004_000_000 }).ok).toBe(false);
      expect(applyCommand(terminal, { type: "CancelGame", nowMs: 1_700_004_000_000 }).ok).toBe(false);
    }
  });
});
