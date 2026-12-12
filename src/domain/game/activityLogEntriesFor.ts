import type { ActivityLogAction, ActivityLogEntry } from "./types";

export type ActivityLogMeta = {
  nowMs: number;
  entryId: string;
};

/**
 * Domain mapping seam: successful Game actions → Activity Log entries.
 * Call only after a command succeeds; rejections must not reach this function.
 */
export function activityLogEntriesFor(action: ActivityLogAction, meta: ActivityLogMeta): ActivityLogEntry[] {
  const base = { id: meta.entryId, atMs: meta.nowMs };

  switch (action.type) {
    case "JoinPlayer":
      return [{ ...base, kind: "playerJoined", playerId: action.playerId, nickname: action.nickname }];
    case "KickPlayer":
      return [{ ...base, kind: "playerKicked", playerId: action.playerId, nickname: action.nickname }];
    case "ReissuePlayerAccess":
      return [{ ...base, kind: "playerAccessReissued", playerId: action.playerId, nickname: action.nickname }];
    case "ClaimPlayerSeat":
      return [{ ...base, kind: "playerSeatClaimed", playerId: action.playerId, nickname: action.nickname }];
    case "CreateSubmission":
      return [
        {
          ...base,
          kind: "submissionCreated",
          submissionId: action.submissionId,
          playerId: action.playerId,
          missionId: action.missionId,
        },
      ];
    case "ApproveSubmission":
      return [
        {
          ...base,
          kind: "submissionApproved",
          submissionId: action.submissionId,
          playerId: action.playerId,
          missionId: action.missionId,
          scoreDelta: action.scoreDelta,
          scoreCause: "submissionApproved",
        },
      ];
    case "RejectSubmission":
      return [
        {
          ...base,
          kind: "submissionRejected",
          submissionId: action.submissionId,
          playerId: action.playerId,
          missionId: action.missionId,
        },
      ];
    case "UpholdAccusation":
      return [
        {
          ...base,
          kind: "accusationUpheld",
          accusationId: action.accusationId,
          accuserPlayerId: action.accuserPlayerId,
          accusedPlayerId: action.accusedPlayerId,
          missionId: action.missionId,
          scoreDelta: action.scoreDelta,
          scoreCause: "accusationUpheld",
        },
      ];
    case "DismissAccusation":
      return [
        {
          ...base,
          kind: "accusationDismissed",
          accusationId: action.accusationId,
          accuserPlayerId: action.accuserPlayerId,
          accusedPlayerId: action.accusedPlayerId,
          missionId: action.missionId,
          scoreDelta: action.scoreDelta,
          scoreCause: "accusationDismissed",
        },
      ];
    case "AdjustScore":
      return [
        {
          ...base,
          kind: "scoreAdjusted",
          playerId: action.playerId,
          scoreDelta: action.scoreDelta,
          scoreCause: "hostAdjust",
        },
      ];
    case "PauseGame":
      return [{ ...base, kind: "gamePaused" }];
    case "ResumeGame":
      return [{ ...base, kind: "gameResumed" }];
    case "EndInProgress":
      return [{ ...base, kind: "inProgressEnded" }];
    case "AssignMissions":
      return [{ ...base, kind: "missionsAssigned" }];
    case "ConfirmMissions":
      return [
        {
          ...base,
          kind: "missionsConfirmed",
          playerId: action.playerId,
          nickname: action.nickname,
        },
      ];
    case "RevokeConfirmMissions":
      return [
        {
          ...base,
          kind: "missionsConfirmRevoked",
          playerId: action.playerId,
          nickname: action.nickname,
        },
      ];
    case "ReassignMission":
      return [
        {
          ...base,
          kind: "missionReassigned",
          playerId: action.playerId,
          nickname: action.nickname,
          previousMissionId: action.previousMissionId,
          missionId: action.missionId,
        },
      ];
    case "StartInProgress":
      return [
        {
          ...base,
          kind: "inProgressStarted",
          ...(action.unconfirmedNicknames.length > 0 ? { unconfirmedNicknames: action.unconfirmedNicknames } : {}),
        },
      ];
    case "ArchiveGame":
      return [{ ...base, kind: "gameArchived" }];
    case "CancelGame":
      return [{ ...base, kind: "gameCancelled" }];
  }
}
