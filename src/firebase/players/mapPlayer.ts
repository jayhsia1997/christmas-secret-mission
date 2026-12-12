import type { Player } from "../../domain/game/types";

export type PlayerDocument = {
  uid: string | null;
  nickname: string;
  avatarId: string;
  score: number;
  missionsConfirmed?: boolean;
};

export function toPlayerDocument(player: Player): PlayerDocument {
  return {
    uid: player.uid,
    nickname: player.nickname,
    avatarId: player.avatarId,
    score: player.score,
    missionsConfirmed: player.missionsConfirmed,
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
  };
}
