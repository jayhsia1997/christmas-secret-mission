import { describe, expect, it } from "vitest";
import {
  ACCUSATION_FAILURE_POINTS,
  ACCUSATION_SUCCESS_POINTS,
  applyAccusationCommand,
  MAX_ACCUSATIONS_PER_PLAYER,
} from "./applyAccusationCommand";
import type { Accusation, Game, GameMission, Player, Prize } from "./types";

const prizes: Prize[] = [
  { rank: 1, name: "Gold cocoa" },
  { rank: 2, name: "Silver scarf" },
  { rank: 3, name: "Bronze socks" },
];

function inProgressGame(overrides: Partial<Game> = {}): Game {
  return {
    id: "game-1",
    hostUid: "host-1",
    gameCode: "AB12CD",
    phase: "InProgress",
    prizes,
    prizeRecipients: null,
    paused: false,
    startedAtMs: 1_700_000_000_000,
    suggestedDurationMinutes: 60,
    ...overrides,
  };
}

function player(overrides: Partial<Player> = {}): Player {
  return {
    id: "alice",
    uid: "anon-1",
    nickname: "Alice",
    avatarId: "holly",
    score: 0,
    ...overrides,
  };
}

function mission(overrides: Partial<GameMission> = {}): GameMission {
  return {
    id: "E0",
    bankId: "E0",
    difficulty: "Easy",
    points: 10,
    descriptionEn: "E0 en",
    descriptionZh: "E0 zh",
    holderPlayerId: "bob",
    voided: false,
    ...overrides,
  };
}

function pendingAccusation(overrides: Partial<Accusation> = {}): Accusation {
  return {
    id: "alice__0",
    accuserPlayerId: "alice",
    accusedPlayerId: "bob",
    missionId: "E0",
    status: "pending",
    ...overrides,
  };
}

const seats = [player(), player({ id: "bob", uid: "anon-2", nickname: "Bob" })];

describe("applyAccusationCommand CreateAccusation", () => {
  it("creates a pending Accusation against another Player and Catalog Mission", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: seats,
          missions: [mission()],
          accusations: [],
        },
        {
          type: "CreateAccusation",
          accusationId: "alice__0",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: true,
      players: seats,
      missions: [mission()],
      accusations: [pendingAccusation()],
    });
  });

  it(`rejects CreateAccusation after ${MAX_ACCUSATIONS_PER_PLAYER} Accusations`, () => {
    const existing: Accusation[] = [
      pendingAccusation({ id: "alice__0", status: "dismissed" }),
      pendingAccusation({ id: "alice__1", status: "upheld", missionId: "M1" }),
      pendingAccusation({ id: "alice__2", status: "dismissed", missionId: "M2" }),
    ];

    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: seats,
          missions: [mission()],
          accusations: existing,
        },
        {
          type: "CreateAccusation",
          accusationId: "alice__3",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: `Each Player may make at most ${MAX_ACCUSATIONS_PER_PLAYER} Accusations per Game`,
    });
  });
});

describe("applyAccusationCommand ResolveAccusation", () => {
  it("resolves a correct catch to upheld with +5 and void", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player({ score: 5 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
          missions: [mission()],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 5 + ACCUSATION_SUCCESS_POINTS }),
        player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 }),
      ],
      missions: [mission({ voided: true })],
      accusations: [pendingAccusation({ status: "upheld" })],
    });
  });

  it("resolves a wrong catch to dismissed with −10 and no void", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player({ score: 12 }), player({ id: "bob", uid: "anon-2", nickname: "Bob" })],
          missions: [mission({ holderPlayerId: "alice" })],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 12 - ACCUSATION_FAILURE_POINTS }),
        player({ id: "bob", uid: "anon-2", nickname: "Bob" }),
      ],
      missions: [mission({ holderPlayerId: "alice" })],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });

  it("resolves an already-voided Mission as dismissed", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player({ score: 12 }), player({ id: "bob", uid: "anon-2", nickname: "Bob" })],
          missions: [mission({ voided: true })],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 12 - ACCUSATION_FAILURE_POINTS }),
        player({ id: "bob", uid: "anon-2", nickname: "Bob" }),
      ],
      missions: [mission({ voided: true })],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });
});
