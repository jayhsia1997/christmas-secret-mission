import { describe, expect, it } from "vitest";
import { applyAccusationCommand } from "./applyAccusationCommand";
import type { Accusation, Game, GameMission, Player, Prize } from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
} from "./types";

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
    accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
    accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
    accusationLimit: DEFAULT_ACCUSATION_LIMIT,
    closedAtMs: null,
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
    missionsConfirmed: false,
    missionReassignCount: 0,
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
          submissions: [],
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

  it("rejects CreateAccusation for a Mission with an approved Submission", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: seats,
          missions: [mission()],
          submissions: [{ id: "bob__E0", playerId: "bob", missionId: "E0", status: "approved" }],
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
      ok: false,
      reason: "Mission is no longer open for Accusation",
    });
  });

  it("rejects CreateAccusation for a Mission with a pending Submission", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: seats,
          missions: [mission()],
          submissions: [{ id: "bob__E0", playerId: "bob", missionId: "E0", status: "pending" }],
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
      ok: false,
      reason: "Mission is no longer open for Accusation",
    });
  });

  it("allows CreateAccusation after a Submission was rejected", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: seats,
          missions: [mission()],
          submissions: [{ id: "bob__E0", playerId: "bob", missionId: "E0", status: "rejected" }],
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

  it("rejects CreateAccusation for a voided Mission", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: seats,
          missions: [mission({ voided: true })],
          submissions: [],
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
      ok: false,
      reason: "Mission is no longer open for Accusation",
    });
  });

  it(`rejects CreateAccusation after ${DEFAULT_ACCUSATION_LIMIT} Accusations`, () => {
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
          submissions: [],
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
      reason: `Each Player may make at most ${DEFAULT_ACCUSATION_LIMIT} Accusations per Game`,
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
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 5 + DEFAULT_ACCUSATION_SUCCESS_POINTS }),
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
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 12 - DEFAULT_ACCUSATION_FAILURE_POINTS }),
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
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 12 - DEFAULT_ACCUSATION_FAILURE_POINTS }),
        player({ id: "bob", uid: "anon-2", nickname: "Bob" }),
      ],
      missions: [mission({ voided: true })],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });

  it("resolves a Mission with an approved Submission as dismissed without success Reward", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player({ score: 12 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
          missions: [mission()],
          submissions: [{ id: "bob__E0", playerId: "bob", missionId: "E0", status: "approved" }],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 12 - DEFAULT_ACCUSATION_FAILURE_POINTS }),
        player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 }),
      ],
      missions: [mission()],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });

  it("resolves a Mission with a pending Submission as dismissed without success Reward", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player({ score: 12 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
          missions: [mission()],
          submissions: [{ id: "bob__E0", playerId: "bob", missionId: "E0", status: "pending" }],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [
        player({ score: 12 - DEFAULT_ACCUSATION_FAILURE_POINTS }),
        player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 }),
      ],
      missions: [mission()],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });

  it("applies the Game's non-default Accusation Rewards on resolve", () => {
    const game = inProgressGame({
      accusationSuccessPoints: 8,
      accusationFailurePoints: 12,
    });

    expect(
      applyAccusationCommand(
        {
          game,
          players: [player({ score: 1 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
          missions: [mission()],
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [player({ score: 9 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
      missions: [mission({ voided: true })],
      accusations: [pendingAccusation({ status: "upheld" })],
    });

    expect(
      applyAccusationCommand(
        {
          game,
          players: [player({ score: 20 }), player({ id: "bob", uid: "anon-2", nickname: "Bob" })],
          missions: [mission({ holderPlayerId: "alice" })],
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "ResolveAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [player({ score: 8 }), player({ id: "bob", uid: "anon-2", nickname: "Bob" })],
      missions: [mission({ holderPlayerId: "alice" })],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });
});

describe("applyAccusationCommand UpholdAccusation / DismissAccusation", () => {
  it("applies the Game's non-default Accusation Rewards on uphold and dismiss", () => {
    const game = inProgressGame({
      accusationSuccessPoints: 8,
      accusationFailurePoints: 12,
    });

    expect(
      applyAccusationCommand(
        {
          game,
          players: [player({ score: 1 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
          missions: [mission()],
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "UpholdAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [player({ score: 9 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
      missions: [mission({ voided: true })],
      accusations: [pendingAccusation({ status: "upheld" })],
    });

    expect(
      applyAccusationCommand(
        {
          game,
          players: [player({ score: 20 }), player({ id: "bob", uid: "anon-2", nickname: "Bob" })],
          missions: [mission()],
          submissions: [],
          accusations: [pendingAccusation()],
        },
        { type: "DismissAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: true,
      players: [player({ score: 8 }), player({ id: "bob", uid: "anon-2", nickname: "Bob" })],
      missions: [mission()],
      accusations: [pendingAccusation({ status: "dismissed" })],
    });
  });

  it("rejects UpholdAccusation when the Mission already has an approved Submission", () => {
    expect(
      applyAccusationCommand(
        {
          game: inProgressGame(),
          players: [player({ score: 5 }), player({ id: "bob", uid: "anon-2", nickname: "Bob", score: 10 })],
          missions: [mission()],
          submissions: [{ id: "bob__E0", playerId: "bob", missionId: "E0", status: "approved" }],
          accusations: [pendingAccusation()],
        },
        { type: "UpholdAccusation", accusationId: "alice__0" }
      )
    ).toEqual({
      ok: false,
      reason: "Accused Player does not hold this Mission",
    });
  });
});

describe("applyAccusationCommand Accusation Limit", () => {
  it("enforces the Game's non-default Accusation Limit", () => {
    const existing: Accusation[] = [
      pendingAccusation({ id: "alice__0", status: "dismissed" }),
      pendingAccusation({ id: "alice__1", status: "upheld", missionId: "M1" }),
    ];

    expect(
      applyAccusationCommand(
        {
          game: inProgressGame({ accusationLimit: 2 }),
          players: seats,
          missions: [mission()],
          submissions: [],
          accusations: existing,
        },
        {
          type: "CreateAccusation",
          accusationId: "alice__2",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Each Player may make at most 2 Accusations per Game",
    });
  });
});
