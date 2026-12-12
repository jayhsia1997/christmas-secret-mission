import type { ActivityLogEntry, ActivityLogKind, ActivityLogScoreCause } from "../../domain/game/types";

export type ActivityLogDocument = {
  atMs: number;
  kind: ActivityLogKind;
  playerId?: string;
  nickname?: string;
  submissionId?: string;
  accusationId?: string;
  accuserPlayerId?: string;
  accusedPlayerId?: string;
  missionId?: string;
  previousMissionId?: string;
  scoreDelta?: number;
  scoreCause?: ActivityLogScoreCause;
  unconfirmedNicknames?: string[];
};

export function toActivityLogDocument(entry: ActivityLogEntry): ActivityLogDocument {
  const doc: ActivityLogDocument = {
    atMs: entry.atMs,
    kind: entry.kind,
  };
  if (entry.playerId !== undefined) doc.playerId = entry.playerId;
  if (entry.nickname !== undefined) doc.nickname = entry.nickname;
  if (entry.submissionId !== undefined) doc.submissionId = entry.submissionId;
  if (entry.accusationId !== undefined) doc.accusationId = entry.accusationId;
  if (entry.accuserPlayerId !== undefined) doc.accuserPlayerId = entry.accuserPlayerId;
  if (entry.accusedPlayerId !== undefined) doc.accusedPlayerId = entry.accusedPlayerId;
  if (entry.missionId !== undefined) doc.missionId = entry.missionId;
  if (entry.previousMissionId !== undefined) doc.previousMissionId = entry.previousMissionId;
  if (entry.scoreDelta !== undefined) doc.scoreDelta = entry.scoreDelta;
  if (entry.scoreCause !== undefined) doc.scoreCause = entry.scoreCause;
  if (entry.unconfirmedNicknames !== undefined) doc.unconfirmedNicknames = entry.unconfirmedNicknames;
  return doc;
}

export function fromActivityLogDocument(id: string, data: ActivityLogDocument): ActivityLogEntry {
  return {
    id,
    atMs: data.atMs,
    kind: data.kind,
    ...(data.playerId !== undefined ? { playerId: data.playerId } : {}),
    ...(data.nickname !== undefined ? { nickname: data.nickname } : {}),
    ...(data.submissionId !== undefined ? { submissionId: data.submissionId } : {}),
    ...(data.accusationId !== undefined ? { accusationId: data.accusationId } : {}),
    ...(data.accuserPlayerId !== undefined ? { accuserPlayerId: data.accuserPlayerId } : {}),
    ...(data.accusedPlayerId !== undefined ? { accusedPlayerId: data.accusedPlayerId } : {}),
    ...(data.missionId !== undefined ? { missionId: data.missionId } : {}),
    ...(data.previousMissionId !== undefined ? { previousMissionId: data.previousMissionId } : {}),
    ...(data.scoreDelta !== undefined ? { scoreDelta: data.scoreDelta } : {}),
    ...(data.scoreCause !== undefined ? { scoreCause: data.scoreCause } : {}),
    ...(data.unconfirmedNicknames !== undefined ? { unconfirmedNicknames: data.unconfirmedNicknames } : {}),
  };
}
