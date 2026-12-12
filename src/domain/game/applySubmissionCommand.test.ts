import { describe, expect, it } from "vitest";
import { applySubmissionCommand } from "./applySubmissionCommand";
import type { Game, GameMission, Player, Prize, Submission } from "./types";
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
    holderPlayerId: "alice",
    voided: false,
    ...overrides,
  };
}

function pendingSubmission(overrides: Partial<Submission> = {}): Submission {
  return {
    id: "sub-1",
    playerId: "alice",
    missionId: "E0",
    status: "pending",
    ...overrides,
  };
}

describe("applySubmissionCommand CreateSubmission", () => {
  it("creates a pending Submission for an eligible owned Mission", () => {
    const result = applySubmissionCommand(
      {
        game: inProgressGame(),
        players: [player()],
        missions: [mission()],
        submissions: [],
      },
      {
        type: "CreateSubmission",
        submissionId: "sub-1",
        playerId: "alice",
        missionId: "E0",
      }
    );

    expect(result).toEqual({
      ok: true,
      players: [player()],
      submissions: [pendingSubmission()],
    });
  });

  it("rejects CreateSubmission outside In Progress", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame({ phase: "Lobby" }),
          players: [player()],
          missions: [mission()],
          submissions: [],
        },
        {
          type: "CreateSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Submissions can only be created while In Progress",
    });
  });

  it("rejects CreateSubmission while the Game is paused", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame({ paused: true }),
          players: [player()],
          missions: [mission()],
          submissions: [],
        },
        {
          type: "CreateSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Submissions are blocked while the Game is paused",
    });
  });

  it("rejects CreateSubmission for a Mission the Player does not own", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission({ holderPlayerId: "bob" })],
          submissions: [],
        },
        {
          type: "CreateSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Mission is not owned by this Player",
    });
  });

  it("rejects CreateSubmission for a voided Mission", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission({ voided: true })],
          submissions: [],
        },
        {
          type: "CreateSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Voided Missions cannot be submitted",
    });
  });

  it("rejects CreateSubmission when a pending or approved Submission already exists for the Mission", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission()],
          submissions: [pendingSubmission()],
        },
        {
          type: "CreateSubmission",
          submissionId: "sub-2",
          playerId: "alice",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Mission already has an open or approved Submission",
    });

    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission()],
          submissions: [pendingSubmission({ status: "approved" })],
        },
        {
          type: "CreateSubmission",
          submissionId: "sub-2",
          playerId: "alice",
          missionId: "E0",
        }
      )
    ).toEqual({
      ok: false,
      reason: "Mission already has an open or approved Submission",
    });
  });

  it("reopens a rejected Submission slot to pending", () => {
    const result = applySubmissionCommand(
      {
        game: inProgressGame(),
        players: [player()],
        missions: [mission()],
        submissions: [pendingSubmission({ status: "rejected" })],
      },
      {
        type: "CreateSubmission",
        submissionId: "sub-1",
        playerId: "alice",
        missionId: "E0",
      }
    );

    expect(result).toEqual({
      ok: true,
      players: [player()],
      submissions: [pendingSubmission()],
    });
  });
});

describe("applySubmissionCommand ApproveSubmission", () => {
  it("approves a pending Submission and adds Mission.points to Score", () => {
    const hard = mission({
      id: "H0",
      bankId: "H0",
      difficulty: "Hard",
      points: 30,
    });
    const result = applySubmissionCommand(
      {
        game: inProgressGame(),
        players: [player({ score: 5 })],
        missions: [hard],
        submissions: [pendingSubmission({ id: "sub-h", missionId: "H0" })],
      },
      { type: "ApproveSubmission", submissionId: "sub-h" }
    );

    expect(result).toEqual({
      ok: true,
      players: [player({ score: 35 })],
      submissions: [pendingSubmission({ id: "sub-h", missionId: "H0", status: "approved" })],
    });
  });

  it("rejects ApproveSubmission when Submission is not pending", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission()],
          submissions: [pendingSubmission({ status: "approved" })],
        },
        { type: "ApproveSubmission", submissionId: "sub-1" }
      )
    ).toEqual({
      ok: false,
      reason: "Only pending Submissions can be approved",
    });
  });

  it("rejects ApproveSubmission when the Mission is voided", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission({ voided: true })],
          submissions: [pendingSubmission()],
        },
        { type: "ApproveSubmission", submissionId: "sub-1" }
      )
    ).toEqual({
      ok: false,
      reason: "Voided Missions cannot be scored",
    });
  });
});

describe("applySubmissionCommand RejectSubmission", () => {
  it("rejects a pending Submission without changing Score", () => {
    const result = applySubmissionCommand(
      {
        game: inProgressGame(),
        players: [player({ score: 12 })],
        missions: [mission()],
        submissions: [pendingSubmission()],
      },
      { type: "RejectSubmission", submissionId: "sub-1" }
    );

    expect(result).toEqual({
      ok: true,
      players: [player({ score: 12 })],
      submissions: [pendingSubmission({ status: "rejected" })],
    });
  });

  it("rejects RejectSubmission when Submission is not pending", () => {
    expect(
      applySubmissionCommand(
        {
          game: inProgressGame(),
          players: [player()],
          missions: [mission()],
          submissions: [pendingSubmission({ status: "rejected" })],
        },
        { type: "RejectSubmission", submissionId: "sub-1" }
      )
    ).toEqual({
      ok: false,
      reason: "Only pending Submissions can be rejected",
    });
  });
});
