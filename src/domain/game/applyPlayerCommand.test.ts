import { describe, expect, it } from "vitest";
import { PRESET_AVATAR_IDS } from "./avatars";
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

describe("applyPlayerCommand JoinPlayer", () => {
  it.each(PRESET_AVATAR_IDS)("allows a new seat with %s even when another Player uses it", (avatarId) => {
    const result = applyPlayerCommand(
      { game: lobbyGame(), players: [player({ avatarId })] },
      { type: "JoinPlayer", uid: "anon-2", nickname: "Bob", avatarId }
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.players[1].avatarId).toBe(avatarId);
  });

  it.each(["holly", "bell", "gift", "candle", "mitten", "sled"])("rejects retired %s for new seats", (avatarId) => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame(), players: [] },
        { type: "JoinPlayer", uid: "anon-2", nickname: "Bob", avatarId }
      )
    ).toEqual({ ok: false, reason: "avatarId must be a preset avatar" });
  });

  it("adds a Player seat during Lobby", () => {
    const result = applyPlayerCommand(
      { game: lobbyGame(), players: [] },
      {
        type: "JoinPlayer",
        uid: "anon-1",
        nickname: "Alice",
        avatarId: "santa",
      }
    );

    expect(result).toEqual({
      ok: true,
      players: [
        {
          id: "alice",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "santa",
          score: 0,
          missionsConfirmed: false,
          missionReassignCount: 0,
        },
      ],
    });
  });

  it("rejects JoinPlayer outside Lobby including Mission Check", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "Setup" }), players: [] },
        {
          type: "JoinPlayer",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "santa",
        }
      )
    ).toEqual({ ok: false, reason: "Players can only join during Lobby" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "MissionCheck" }), players: [] },
        {
          type: "JoinPlayer",
          uid: "anon-1",
          nickname: "Alice",
          avatarId: "santa",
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
          avatarId: "santa",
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
        avatarId: "elf",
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
        avatarId: "elf",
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
          avatarId: "santa",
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
        players: [player(), player({ id: "bob", uid: "anon-2", nickname: "Bob", avatarId: "elf" })],
      },
      { type: "KickPlayer", playerId: "alice" }
    );

    expect(result).toEqual({
      ok: true,
      players: [player({ id: "bob", uid: "anon-2", nickname: "Bob", avatarId: "elf" })],
    });
  });

  it("rejects KickPlayer when the Player does not exist", () => {
    expect(
      applyPlayerCommand({ game: lobbyGame(), players: [player()] }, { type: "KickPlayer", playerId: "missing" })
    ).toEqual({ ok: false, reason: "Player does not exist" });
  });

  it("rejects KickPlayer outside Lobby including Mission Check", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "MissionCheck" }), players: [player()] },
        { type: "KickPlayer", playerId: "alice" }
      )
    ).toEqual({ ok: false, reason: "Players can only be kicked during Lobby" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "InProgress" }), players: [player()] },
        { type: "KickPlayer", playerId: "alice" }
      )
    ).toEqual({ ok: false, reason: "Players can only be kicked during Lobby" });
  });
});

describe("applyPlayerCommand ReissuePlayerAccess and ClaimPlayerSeat", () => {
  it("allows ReissuePlayerAccess during Mission Check", () => {
    const reissued = applyPlayerCommand(
      { game: lobbyGame({ phase: "MissionCheck" }), players: [player()] },
      { type: "ReissuePlayerAccess", playerId: "alice" }
    );

    expect(reissued).toEqual({
      ok: true,
      players: [player({ uid: null })],
    });
  });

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
          players: [player({ uid: null }), player({ id: "bob", uid: "anon-9", nickname: "Bob", avatarId: "elf" })],
        },
        { type: "ClaimPlayerSeat", playerId: "alice", uid: "anon-9" }
      )
    ).toEqual({
      ok: false,
      reason: "This device already has a Player seat",
    });
  });

  it.each(["Archived", "Cancelled"] as const)(
    "rejects JoinPlayer, ClaimPlayerSeat, ReissuePlayerAccess, and KickPlayer when %s",
    (phase) => {
      const closed = lobbyGame({ phase, closedAtMs: 1_700_003_600_000 });

      expect(
        applyPlayerCommand(
          { game: closed, players: [player()] },
          { type: "JoinPlayer", uid: "anon-2", nickname: "Bob", avatarId: "santa" }
        ).ok
      ).toBe(false);

      expect(
        applyPlayerCommand(
          { game: closed, players: [player({ uid: null })] },
          { type: "ClaimPlayerSeat", playerId: "alice", uid: "anon-9" }
        )
      ).toEqual({ ok: false, reason: "Player seat cannot be claimed in this phase" });

      expect(
        applyPlayerCommand({ game: closed, players: [player()] }, { type: "ReissuePlayerAccess", playerId: "alice" })
      ).toEqual({ ok: false, reason: `${phase} Game cannot be modified` });

      expect(
        applyPlayerCommand({ game: closed, players: [player()] }, { type: "KickPlayer", playerId: "alice" })
      ).toEqual({ ok: false, reason: "Players can only be kicked during Lobby" });
    }
  );
});

describe("applyPlayerCommand ConfirmMissions and RevokeConfirmMissions", () => {
  it("confirms Missions during Mission Check", () => {
    const result = applyPlayerCommand(
      { game: lobbyGame({ phase: "MissionCheck" }), players: [player()] },
      { type: "ConfirmMissions", playerId: "alice" }
    );

    expect(result).toEqual({
      ok: true,
      players: [player({ missionsConfirmed: true })],
    });
  });

  it("revokes Confirm Missions during Mission Check", () => {
    const result = applyPlayerCommand(
      { game: lobbyGame({ phase: "MissionCheck" }), players: [player({ missionsConfirmed: true })] },
      { type: "RevokeConfirmMissions", playerId: "alice" }
    );

    expect(result).toEqual({
      ok: true,
      players: [player({ missionsConfirmed: false })],
    });
  });

  it("rejects Confirm and revoke outside Mission Check", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "Lobby" }), players: [player()] },
        { type: "ConfirmMissions", playerId: "alice" }
      )
    ).toEqual({ ok: false, reason: "Missions can only be confirmed during Mission Check" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "InProgress" }), players: [player({ missionsConfirmed: true })] },
        { type: "RevokeConfirmMissions", playerId: "alice" }
      )
    ).toEqual({
      ok: false,
      reason: "Mission confirmation can only be revoked during Mission Check",
    });
  });

  it("rejects Confirm when already confirmed and revoke when not confirmed", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "MissionCheck" }), players: [player({ missionsConfirmed: true })] },
        { type: "ConfirmMissions", playerId: "alice" }
      )
    ).toEqual({ ok: false, reason: "Missions are already confirmed" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "MissionCheck" }), players: [player()] },
        { type: "RevokeConfirmMissions", playerId: "alice" }
      )
    ).toEqual({ ok: false, reason: "Missions are not confirmed" });
  });

  it("rejects Confirm and revoke when the Player does not exist", () => {
    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "MissionCheck" }), players: [player()] },
        { type: "ConfirmMissions", playerId: "missing" }
      )
    ).toEqual({ ok: false, reason: "Player does not exist" });

    expect(
      applyPlayerCommand(
        { game: lobbyGame({ phase: "MissionCheck" }), players: [player()] },
        { type: "RevokeConfirmMissions", playerId: "missing" }
      )
    ).toEqual({ ok: false, reason: "Player does not exist" });
  });
});
