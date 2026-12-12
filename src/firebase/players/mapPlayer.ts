import type { Player } from "../../domain/game/types";

export type PlayerDocument = {
  uid: string | null;
  nickname: string;
  avatarId: string;
  score: number;
  missionsConfirmed?: boolean;
  missionReassignCount?: number;
};

export function toPlayerDocument(player: Player): PlayerDocument {
  return {
    uid: player.uid,
    nickname: player.nickname,
    avatarId: player.avatarId,
    score: player.score,
    missionsConfirmed: player.missionsConfirmed,
    missionReassignCount: player.missionReassignCount,
  };
}

export function fromPlayerDocument(id: string, data: PlayerDocument): Player {
  return {
    id,
    uid: data.uid,
    nickname: data.nickname,
    avatarId: data.avatarId,
    score: typeof data.score === "number" ? data.score : 0,
    missionsConfirmed: data.missionsConfirmed === true,
    missionReassignCount:
      typeof data.missionReassignCount === "number" && Number.isInteger(data.missionReassignCount)
        ? data.missionReassignCount
        : 0,
  };
}
