import { describe, expect, it } from "vitest";
import { activityLogEntriesFor } from "./activityLogEntriesFor";
import type { ActivityLogAction } from "./types";

const meta = { nowMs: 1_700_000_000_000, entryId: "log-1" };

describe("activityLogEntriesFor", () => {
  it("maps JoinPlayer to a playerJoined entry", () => {
    const action: ActivityLogAction = {
      type: "JoinPlayer",
      playerId: "alice",
      nickname: "Alice",
    };

    expect(activityLogEntriesFor(action, meta)).toEqual([
      {
        id: "log-1",
        atMs: 1_700_000_000_000,
        kind: "playerJoined",
        playerId: "alice",
        nickname: "Alice",
      },
    ]);
  });

  it("maps KickPlayer, ReissuePlayerAccess, and ClaimPlayerSeat seat changes", () => {
    expect(activityLogEntriesFor({ type: "KickPlayer", playerId: "bob", nickname: "Bob" }, meta)).toEqual([
      {
        id: "log-1",
        atMs: 1_700_000_000_000,
        kind: "playerKicked",
        playerId: "bob",
        nickname: "Bob",
      },
    ]);

    expect(
      activityLogEntriesFor(
        { type: "ReissuePlayerAccess", playerId: "bob", nickname: "Bob" },
        { nowMs: 2, entryId: "log-2" }
      )
    ).toEqual([
      {
        id: "log-2",
        atMs: 2,
        kind: "playerAccessReissued",
        playerId: "bob",
        nickname: "Bob",
      },
    ]);

    expect(
      activityLogEntriesFor(
        { type: "ClaimPlayerSeat", playerId: "bob", nickname: "Bob" },
        { nowMs: 3, entryId: "log-3" }
      )
    ).toEqual([
      {
        id: "log-3",
        atMs: 3,
        kind: "playerSeatClaimed",
        playerId: "bob",
        nickname: "Bob",
      },
    ]);
  });

  it("maps Submission create and Host resolutions, including Score cause on approve", () => {
    expect(
      activityLogEntriesFor(
        {
          type: "CreateSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "m1",
        },
        meta
      )
    ).toEqual([
      {
        id: "log-1",
        atMs: 1_700_000_000_000,
        kind: "submissionCreated",
        submissionId: "sub-1",
        playerId: "alice",
        missionId: "m1",
      },
    ]);

    expect(
      activityLogEntriesFor(
        {
          type: "ApproveSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "m1",
          scoreDelta: 20,
        },
        meta
      )
    ).toEqual([
      {
        id: "log-1",
        atMs: 1_700_000_000_000,
        kind: "submissionApproved",
        submissionId: "sub-1",
        playerId: "alice",
        missionId: "m1",
        scoreDelta: 20,
        scoreCause: "submissionApproved",
      },
    ]);

    expect(
      activityLogEntriesFor(
        {
          type: "RejectSubmission",
          submissionId: "sub-1",
          playerId: "alice",
          missionId: "m1",
        },
        { nowMs: 4, entryId: "log-4" }
      )
    ).toEqual([
      {
        id: "log-4",
        atMs: 4,
        kind: "submissionRejected",
        submissionId: "sub-1",
        playerId: "alice",
        missionId: "m1",
      },
    ]);
  });

  it("maps Accusation outcomes including failed catches with Score cause", () => {
    expect(
      activityLogEntriesFor(
        {
          type: "UpholdAccusation",
          accusationId: "acc-1",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "m1",
          scoreDelta: 5,
        },
        meta
      )
    ).toEqual([
      {
        id: "log-1",
        atMs: 1_700_000_000_000,
        kind: "accusationUpheld",
        accusationId: "acc-1",
        accuserPlayerId: "alice",
        accusedPlayerId: "bob",
        missionId: "m1",
        scoreDelta: 5,
        scoreCause: "accusationUpheld",
      },
    ]);

    expect(
      activityLogEntriesFor(
        {
          type: "DismissAccusation",
          accusationId: "acc-2",
          accuserPlayerId: "alice",
          accusedPlayerId: "bob",
          missionId: "m2",
          scoreDelta: -10,
        },
        { nowMs: 5, entryId: "log-5" }
      )
    ).toEqual([
      {
        id: "log-5",
        atMs: 5,
        kind: "accusationDismissed",
        accusationId: "acc-2",
        accuserPlayerId: "alice",
        accusedPlayerId: "bob",
        missionId: "m2",
        scoreDelta: -10,
        scoreCause: "accusationDismissed",
      },
    ]);
  });

  it("maps Host pause, resume, AdjustScore with cause, and end In Progress", () => {
    expect(activityLogEntriesFor({ type: "PauseGame" }, meta)).toEqual([
      {
        id: "log-1",
        atMs: 1_700_000_000_000,
        kind: "gamePaused",
      },
    ]);

    expect(activityLogEntriesFor({ type: "ResumeGame" }, { nowMs: 6, entryId: "log-6" })).toEqual([
      {
        id: "log-6",
        atMs: 6,
        kind: "gameResumed",
      },
    ]);

    expect(
      activityLogEntriesFor({ type: "AdjustScore", playerId: "alice", scoreDelta: -1 }, { nowMs: 7, entryId: "log-7" })
    ).toEqual([
      {
        id: "log-7",
        atMs: 7,
        kind: "scoreAdjusted",
        playerId: "alice",
        scoreDelta: -1,
        scoreCause: "hostAdjust",
      },
    ]);

    expect(activityLogEntriesFor({ type: "EndInProgress" }, { nowMs: 8, entryId: "log-8" })).toEqual([
      {
        id: "log-8",
        atMs: 8,
        kind: "inProgressEnded",
      },
    ]);

    expect(activityLogEntriesFor({ type: "AssignMissions" }, { nowMs: 8.5, entryId: "log-8b" })).toEqual([
      {
        id: "log-8b",
        atMs: 8.5,
        kind: "missionsAssigned",
      },
    ]);

    expect(
      activityLogEntriesFor({ type: "StartInProgress", unconfirmedNicknames: [] }, { nowMs: 8.75, entryId: "log-8c" })
    ).toEqual([
      {
        id: "log-8c",
        atMs: 8.75,
        kind: "inProgressStarted",
      },
    ]);

    expect(
      activityLogEntriesFor(
        { type: "StartInProgress", unconfirmedNicknames: ["Alice", "Bob"] },
        { nowMs: 8.8, entryId: "log-8d" }
      )
    ).toEqual([
      {
        id: "log-8d",
        atMs: 8.8,
        kind: "inProgressStarted",
        unconfirmedNicknames: ["Alice", "Bob"],
      },
    ]);

    expect(
      activityLogEntriesFor(
        { type: "ConfirmMissions", playerId: "alice", nickname: "Alice" },
        { nowMs: 8.9, entryId: "log-8e" }
      )
    ).toEqual([
      {
        id: "log-8e",
        atMs: 8.9,
        kind: "missionsConfirmed",
        playerId: "alice",
        nickname: "Alice",
      },
    ]);

    expect(
      activityLogEntriesFor(
        { type: "RevokeConfirmMissions", playerId: "alice", nickname: "Alice" },
        { nowMs: 8.95, entryId: "log-8f" }
      )
    ).toEqual([
      {
        id: "log-8f",
        atMs: 8.95,
        kind: "missionsConfirmRevoked",
        playerId: "alice",
        nickname: "Alice",
      },
    ]);

    expect(
      activityLogEntriesFor(
        {
          type: "ReassignMission",
          playerId: "alice",
          nickname: "Alice",
          previousMissionId: "E0",
          missionId: "E1",
        },
        { nowMs: 8.97, entryId: "log-8g" }
      )
    ).toEqual([
      {
        id: "log-8g",
        atMs: 8.97,
        kind: "missionReassigned",
        playerId: "alice",
        nickname: "Alice",
        previousMissionId: "E0",
        missionId: "E1",
      },
    ]);

    expect(activityLogEntriesFor({ type: "ArchiveGame" }, { nowMs: 9, entryId: "log-9" })).toEqual([
      {
        id: "log-9",
        atMs: 9,
        kind: "gameArchived",
      },
    ]);

    expect(activityLogEntriesFor({ type: "CancelGame" }, { nowMs: 10, entryId: "log-10" })).toEqual([
      {
        id: "log-10",
        atMs: 10,
        kind: "gameCancelled",
      },
    ]);
  });
});
