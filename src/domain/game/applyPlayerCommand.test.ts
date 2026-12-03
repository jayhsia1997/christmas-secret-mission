import { describe, expect, it } from "vitest";
import { applyPlayerCommand } from "./applyPlayerCommand";
import type { Game, Player, Prize } from "./types";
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

function lobbyGame(overrides: Partial<Game> = {}): Game {
  return {
    id: "game-1",
    hostUid: "host-1",
    gameCode: "AB12CD",
    phase: "Lobby",
    prizes,
    prizeRecipients: null,
    paused: false,
    startedAtMs: null,
    suggestedDurationMinutes: 60,
    accusationSuccessPoints: DEFAULT_ACCUSATION_SUCCESS_POINTS,
    accusationFailurePoints: DEFAULT_ACCUSATION_FAILURE_POINTS,
    accusationLimit: DEFAULT_ACCUSATION_LIMIT,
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

describe("applyPlayerCommand JoinPlayer", () => {
  it("adds a Player seat during Lobby", () => {
    const result = applyPlayerCommand(
      { game: lobbyGame(), players: [] },
      {
        type: "JoinPlayer",
        uid: "anon-1",
        nickname: "Alice",
        avatarId: "holly",
      }
    );

    expect(result).toEqual({
      ok: true,
      players: [
        {
          id: "alice",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "holly",
          score: 0,
        },
      ],
    });
  });

  it("rejects JoinPlayer outside Lobby", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "Setup" }), players: [] },
        {
          type: "JoinPlayer",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "holly",
        }
      )
    ).toEqual({ ok: false, reason: "Players can only join during Lobby" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "InProgress" }), players: [] },
        {
          type: "JoinPlayer",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "holly",
        }
      )
    ).toEqual({ ok: false, reason: "Players can only join during Lobby" });
  });

  it("rejects JoinPlayer when uid already has a seat", () => {
    const result = applyPlayerCommand(
      { game: lobbyGame(), players: [player({ id: "alice" })] },
      {
        type: "JoinPlayer",
        uid: "anon-1",
        nickname: "Bob",
        avatarId: "bell",
      }
    );

    expect(result).toEqual({
      ok: false,
      reason: "This device already has a Player seat",
    });
  });

  it("rejects JoinPlayer when nickname is taken", () => {
    const result = applyPlayerCommand(
      { game: lobbyGame(), players: [player({ id: "alice" })] },
      {
        type: "JoinPlayer",
        uid: "anon-2",
        nickname: " alice ",
        avatarId: "bell",
      }
    );

    expect(result).toEqual({
      ok: false,
      reason: "Nickname is already taken",
    });
  });

  it("rejects JoinPlayer with blank nickname or invalid avatar", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame(), players: [] },
        {
          type: "JoinPlayer",
          uid: "anon-1",
          nickname: "  ",
          avatarId: "holly",
        }
      )
    ).toEqual({ ok: false, reason: "nickname is required" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame(), players: [] },
        {
          type: "JoinPlayer",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "dragon",
        }
      )
    ).toEqual({ ok: false, reason: "avatarId must be a preset avatar" });
  });
});

describe("applyPlayerCommand KickPlayer", () => {
  it("removes a Player from the Lobby", () => {
    const result = applyPlayerCommand(
      {
        game: lobbyGame(),
        players: [player(), player({ id: "bob", uid: "anon-2", nickname: "Bob", avatarId: "bell" })],
      },
      { type: "KickPlayer", playerId: "alice" }
    );

    expect(result).toEqual({
      ok: true,
      players: [player({ id: "bob", uid: "anon-2", nickname: "Bob", avatarId: "bell" })],
    });
  });

  it("rejects KickPlayer when the Player does not exist", () => {
    expect(
      applyPlayerCommand({ game: lobbyGame(), players: [player()] }, { type: "KickPlayer", playerId: "missing" })
    ).toEqual({ ok: false, reason: "Player does not exist" });
  });
});

describe("applyPlayerCommand ReissuePlayerAccess and ClaimPlayerSeat", () => {
  it("clears the bound uid so a new Anonymous session can claim the seat", () => {
    const reissued = applyPlayerCommand(
      { game: lobbyGame(), players: [player()] },
      { type: "ReissuePlayerAccess", playerId: "alice" }
    );

    expect(reissued).toEqual({
      ok: true,
      players: [player({ uid: null })],
    });

    const claimed = applyPlayerCommand(
      {
        game: lobbyGame(),
        players: reissued.ok ? reissued.players : [],
      },
      { type: "ClaimPlayerSeat", playerId: "alice", uid: "anon-9" }
    );

    expect(claimed).toEqual({
      ok: true,
      players: [player({ uid: "anon-9" })],
    });
  });

  it("rejects ReissuePlayerAccess when the seat has no bound uid", () => {
    expect(
      applyPlayerCommand(
        {
          game: lobbyGame(),
          players: [player({ uid: null })],
        },
        { type: "ReissuePlayerAccess", playerId: "alice" }
      )
    ).toEqual({
      ok: false,
      reason: "Player access is already open for claim",
    });
  });

  it("rejects ClaimPlayerSeat when the seat is still bound", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame(), players: [player()] },
        { type: "ClaimPlayerSeat", playerId: "alice", uid: "anon-9" }
      )
    ).toEqual({
      ok: false,
      reason: "Player seat is not open for claim",
    });
  });

  it("rejects ClaimPlayerSeat when the new uid already has a seat", () => {
    expect(
      applyPlayerCommand(
        {
          game: lobbyGame(),
          players: [player({ uid: null }), player({ id: "bob", uid: "anon-9", nickname: "Bob", avatarId: "bell" })],
        },
        { type: "ClaimPlayerSeat", playerId: "alice", uid: "anon-9" }
      )
    ).toEqual({
      ok: false,
      reason: "This device already has a Player seat",
    });
  });
});
