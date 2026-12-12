import { describe, expect, it } from "vitest";
import { applyCommand } from "./applyCommand";
import { applyReassignCommand } from "./applyReassignCommand";
import type { Difficulty, Game, MissionBankEntry, Player, Prize } from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
  MAX_MISSION_REASSIGNS_PER_PLAYER,
} from "./types";

const prizes: Prize[] = [
  { rank: 1, name: "Gold cocoa" },
  { rank: 2, name: "Silver scarf" },
  { rank: 3, name: "Bronze socks" },
];

function createdGame(overrides: Partial<Game> = {}): Game {
  return {
    id: "game-1",
    hostUid: "host-1",
    gameCode: "AB12CD",
    phase: "MissionCheck",
    prizes,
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

function player(id: string, overrides: Partial<Player> = {}): Player {
  return {
    id,
    uid: `uid-${id}`,
    nickname: id,
    avatarId: "holly",
    score: 0,
    missionsConfirmed: false,
    missionReassignCount: 0,
    ...overrides,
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

function bankForPlayers(playerCount: number, extrasPerDifficulty = 0): MissionBankEntry[] {
  const entries: MissionBankEntry[] = [];
  for (let i = 0; i < playerCount + extrasPerDifficulty; i += 1) {
    entries.push(bankEntry(`E${i}`, "Easy", 10));
    entries.push(bankEntry(`M${i}`, "Medium", 20));
    entries.push(bankEntry(`H${i}`, "Hard", 30));
  }
  return entries;
}

function dealMissions(players: Player[], missionBank: MissionBankEntry[]) {
  const lobby = createdGame({ phase: "Lobby" });
  const result = applyCommand(lobby, {
    type: "AssignMissions",
    players,
    missionBank,
    random: () => 0,
  });
  expect(result.ok).toBe(true);
  if (!result.ok) {
    throw new Error(result.reason);
  }
  return { game: result.game, missions: result.missions! };
}

describe("applyReassignCommand", () => {
  it("rejects Reassign outside Mission Check", () => {
    const alice = player("alice");
    const missionBank = bankForPlayers(1, 1);
    const { missions } = dealMissions([alice], missionBank);
    const target = missions.find((mission) => mission.holderPlayerId === "alice")!;

    expect(
      applyReassignCommand(
        { game: createdGame({ phase: "InProgress" }), players: [alice], missions },
        { type: "ReassignMission", playerId: "alice", missionId: target.id, missionBank }
      )
    ).toEqual({
      ok: false,
      reason: "Missions can only be reassigned during Mission Check",
    });
  });

  it("reassigns one Mission with same Difficulty, clears Confirm, and increments count", () => {
    const alice = player("alice", { missionsConfirmed: true });
    const bob = player("bob", { missionsConfirmed: true });
    const missionBank = bankForPlayers(2, 1);
    const { game, missions } = dealMissions([alice, bob], missionBank);
    const target = missions.find((mission) => mission.holderPlayerId === "alice" && mission.difficulty === "Easy")!;
    const catalogBefore = new Set(missions.map((mission) => mission.bankId));

    const result = applyReassignCommand(
      { game, players: [alice, bob], missions },
      {
        type: "ReassignMission",
        playerId: "alice",
        missionId: target.id,
        missionBank,
        random: () => 0,
      }
    );

    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }

    expect(result.previousMissionId).toBe(target.id);
    expect(result.missionId).not.toBe(target.id);
    expect(result.missions).toHaveLength(missions.length);
    expect(result.missions.find((mission) => mission.id === target.id)).toBeUndefined();

    const replacement = result.missions.find((mission) => mission.id === result.missionId)!;
    expect(replacement).toMatchObject({
      difficulty: "Easy",
      holderPlayerId: "alice",
      voided: false,
      id: replacement.bankId,
    });
    expect(catalogBefore.has(replacement.bankId)).toBe(false);

    const nextAlice = result.players.find((seat) => seat.id === "alice")!;
    expect(nextAlice.missionsConfirmed).toBe(false);
    expect(nextAlice.missionReassignCount).toBe(1);

    const nextBob = result.players.find((seat) => seat.id === "bob")!;
    expect(nextBob).toEqual(bob);
    expect(result.missions.filter((mission) => mission.holderPlayerId === "bob")).toEqual(
      missions.filter((mission) => mission.holderPlayerId === "bob")
    );
  });

  it("rejects when the Player already has three successful Reassigns", () => {
    const alice = player("alice", { missionReassignCount: MAX_MISSION_REASSIGNS_PER_PLAYER });
    const missionBank = bankForPlayers(1, 1);
    const { game, missions } = dealMissions([alice], missionBank);
    const target = missions[0]!;

    expect(
      applyReassignCommand(
        { game, players: [alice], missions },
        { type: "ReassignMission", playerId: "alice", missionId: target.id, missionBank }
      )
    ).toEqual({
      ok: false,
      reason: `Player already has ${MAX_MISSION_REASSIGNS_PER_PLAYER} Reassigns`,
    });
  });

  it("rejects when no same-Difficulty Catalog-unique bank text remains", () => {
    const alice = player("alice");
    const missionBank = bankForPlayers(1, 0);
    const { game, missions } = dealMissions([alice], missionBank);
    const target = missions.find((mission) => mission.difficulty === "Easy")!;

    expect(
      applyReassignCommand(
        { game, players: [alice], missions },
        { type: "ReassignMission", playerId: "alice", missionId: target.id, missionBank }
      )
    ).toEqual({
      ok: false,
      reason: "No eligible replacement Mission of that Difficulty remains in the Mission Bank",
    });
  });

  it("allows a previously Reassigned-away text to return once it leaves the Catalog", () => {
    const alice = player("alice");
    const missionBank = bankForPlayers(1, 1);
    const { game, missions } = dealMissions([alice], missionBank);
    const firstEasy = missions.find((mission) => mission.difficulty === "Easy")!;

    const first = applyReassignCommand(
      { game, players: [alice], missions },
      {
        type: "ReassignMission",
        playerId: "alice",
        missionId: firstEasy.id,
        missionBank,
        random: () => 0,
      }
    );
    expect(first.ok).toBe(true);
    if (!first.ok) {
      return;
    }

    const secondTarget = first.missions.find((mission) => mission.difficulty === "Easy")!;
    const second = applyReassignCommand(
      { game, players: first.players, missions: first.missions },
      {
        type: "ReassignMission",
        playerId: "alice",
        missionId: secondTarget.id,
        missionBank,
        // Only one eligible Easy left after first swap: the original firstEasy bank id.
        random: () => 0,
      }
    );

    expect(second.ok).toBe(true);
    if (!second.ok) {
      return;
    }
    expect(second.missionId).toBe(firstEasy.id);
    expect(second.missions.find((mission) => mission.id === firstEasy.id)?.holderPlayerId).toBe("alice");
  });

  it("rejects unknown Player, missing Mission, and wrong holder", () => {
    const alice = player("alice");
    const bob = player("bob");
    const missionBank = bankForPlayers(2, 1);
    const { game, missions } = dealMissions([alice, bob], missionBank);
    const bobMission = missions.find((mission) => mission.holderPlayerId === "bob")!;

    expect(
      applyReassignCommand(
        { game, players: [alice, bob], missions },
        { type: "ReassignMission", playerId: "carol", missionId: bobMission.id, missionBank }
      )
    ).toEqual({ ok: false, reason: "Player does not exist" });

    expect(
      applyReassignCommand(
        { game, players: [alice, bob], missions },
        { type: "ReassignMission", playerId: "alice", missionId: "missing", missionBank }
      )
    ).toEqual({ ok: false, reason: "Mission is not in the Catalog" });

    expect(
      applyReassignCommand(
        { game, players: [alice, bob], missions },
        { type: "ReassignMission", playerId: "alice", missionId: bobMission.id, missionBank }
      )
    ).toEqual({ ok: false, reason: "Mission is not held by that Player" });
  });
});
