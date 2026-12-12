import { describe, expect, it } from "vitest";
import { applyHostLiveCommand } from "./applyHostLiveCommand";
import type { Accusation, Game, Player, Submission } from "./types";
import {
  DEFAULT_ACCUSATION_FAILURE_POINTS,
  DEFAULT_ACCUSATION_LIMIT,
  DEFAULT_ACCUSATION_SUCCESS_POINTS,
} from "./types";

function game(overrides: Partial<Game> = {}): Game {
  return {
    id: "game-1",
    hostUid: "host-1",
    gameCode: "AB12CD",
    phase: "InProgress",
    prizes: [
      { rank: 1, name: "Gold" },
      { rank: 2, name: "Silver" },
      { rank: 3, name: "Bronze" },
    ],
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

function player(id: string, score = 0): Player {
  return {
    id,
    uid: `uid-${id}`,
    nickname: id,
    avatarId: "holly",
    score,
    missionsConfirmed: false,
    missionReassignCount: 0,
  };
}

function pendingSubmission(id: string, playerId = "alice"): Submission {
  return {
    id,
    playerId,
    missionId: "m1",
    status: "pending",
  };
}

function pendingAccusation(id: string): Accusation {
  return {
    id,
    accuserPlayerId: "alice",
    accusedPlayerId: "bob",
    missionId: "m1",
    status: "pending",
  };
}

describe("applyHostLiveCommand", () => {
  it("pauses an In Progress Game", () => {
    const result = applyHostLiveCommand(
      {
        game: game(),
        players: [player("alice", 10)],
        submissions: [],
        accusations: [],
      },
      { type: "PauseGame" }
    );

    expect(result).toEqual({
      ok: true,
      game: game({ paused: true }),
      players: [player("alice", 10)],
      submissions: [],
      accusations: [],
    });
  });

  it("rejects PauseGame when not In Progress", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game({ phase: "Lobby" }),
          players: [],
          submissions: [],
          accusations: [],
        },
        { type: "PauseGame" }
      )
    ).toEqual({
      ok: false,
      reason: "Game can only be paused while In Progress",
    });
  });

  it("rejects PauseGame when already paused", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game({ paused: true }),
          players: [],
          submissions: [],
          accusations: [],
        },
        { type: "PauseGame" }
      )
    ).toEqual({
      ok: false,
      reason: "Game is already paused",
    });
  });

  it("resumes a paused In Progress Game", () => {
    const result = applyHostLiveCommand(
      {
        game: game({ paused: true }),
        players: [player("alice")],
        submissions: [],
        accusations: [],
      },
      { type: "ResumeGame" }
    );

    expect(result).toEqual({
      ok: true,
      game: game({ paused: false }),
      players: [player("alice")],
      submissions: [],
      accusations: [],
    });
  });

  it("rejects ResumeGame when the Game is not paused", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game(),
          players: [],
          submissions: [],
          accusations: [],
        },
        { type: "ResumeGame" }
      )
    ).toEqual({
      ok: false,
      reason: "Game is not paused",
    });
  });

  it("adjusts a Player Score by delta while In Progress", () => {
    const result = applyHostLiveCommand(
      {
        game: game({ paused: true }),
        players: [player("alice", 20), player("bob", 5)],
        submissions: [],
        accusations: [],
      },
      { type: "AdjustScore", playerId: "alice", delta: -5 }
    );

    expect(result).toEqual({
      ok: true,
      game: game({ paused: true }),
      players: [player("alice", 15), player("bob", 5)],
      submissions: [],
      accusations: [],
    });
  });

  it("rejects AdjustScore when delta is zero", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game(),
          players: [player("alice", 10)],
          submissions: [],
          accusations: [],
        },
        { type: "AdjustScore", playerId: "alice", delta: 0 }
      )
    ).toEqual({
      ok: false,
      reason: "Score adjustment delta must be a non-zero integer",
    });
  });

  it("rejects AdjustScore when Player does not exist", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game(),
          players: [player("alice")],
          submissions: [],
          accusations: [],
        },
        { type: "AdjustScore", playerId: "missing", delta: 1 }
      )
    ).toEqual({
      ok: false,
      reason: "Player does not exist",
    });
  });

  it("rejects EndInProgress when pending items remain and bulk dismiss is off", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game(),
          players: [player("alice")],
          submissions: [pendingSubmission("s1")],
          accusations: [pendingAccusation("a1")],
        },
        { type: "EndInProgress", bulkDismissPending: false }
      )
    ).toEqual({
      ok: false,
      reason: "Pending Submissions or Accusations remain",
    });
  });

  it("ends In Progress into Reveal when queues are clear", () => {
    const result = applyHostLiveCommand(
      {
        game: game({ paused: true }),
        players: [player("alice", 10)],
        submissions: [{ id: "s1", playerId: "alice", missionId: "m1", status: "approved" }],
        accusations: [
          {
            id: "a1",
            accuserPlayerId: "alice",
            accusedPlayerId: "bob",
            missionId: "m1",
            status: "dismissed",
          },
        ],
      },
      { type: "EndInProgress", bulkDismissPending: false }
    );

    expect(result).toEqual({
      ok: true,
      game: game({ phase: "Reveal", paused: false }),
      players: [player("alice", 10)],
      submissions: [{ id: "s1", playerId: "alice", missionId: "m1", status: "approved" }],
      accusations: [
        {
          id: "a1",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "m1",
          status: "dismissed",
        },
      ],
    });
  });

  it("bulk-dismisses pending items when ending In Progress", () => {
    const result = applyHostLiveCommand(
      {
        game: game(),
        players: [player("alice", 10), player("bob", 3)],
        submissions: [
          pendingSubmission("s1", "alice"),
          { id: "s2", playerId: "bob", missionId: "m2", status: "approved" },
        ],
        accusations: [pendingAccusation("a1")],
      },
      { type: "EndInProgress", bulkDismissPending: true }
    );

    expect(result).toEqual({
      ok: true,
      game: game({ phase: "Reveal", paused: false }),
      players: [player("alice", 10), player("bob", 3)],
      submissions: [
        { id: "s1", playerId: "alice", missionId: "m1", status: "rejected" },
        { id: "s2", playerId: "bob", missionId: "m2", status: "approved" },
      ],
      accusations: [
        {
          id: "a1",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "m1",
          status: "dismissed",
        },
      ],
    });
  });

  it("rejects EndInProgress when not In Progress", () => {
    expect(
      applyHostLiveCommand(
        {
          game: game({ phase: "Reveal" }),
          players: [],
          submissions: [],
          accusations: [],
        },
        { type: "EndInProgress", bulkDismissPending: true }
      )
    ).toEqual({
      ok: false,
      reason: "Game can only be ended while In Progress",
    });
  });
});
