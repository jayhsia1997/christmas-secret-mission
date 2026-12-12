import type { Difficulty, GameMission } from "../../domain/game/types";

export type CatalogDocument = {
  bankId: string;
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
  /** True when pending/approved or voided; Players may read this without learning the holder. */
  closed: boolean;
};

/**
 * Holder-side Mission fields. Text is denormalized so Players can read their own deal
 * during Mission Check without listing the Mission Catalog.
 */
export type PlayerMissionDocument = {
  bankId: string;
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
  voided: boolean;
};

export function toCatalogDocument(mission: GameMission): CatalogDocument {
  return {
    bankId: mission.bankId,
    difficulty: mission.difficulty,
    points: mission.points,
    descriptionEn: mission.descriptionEn,
    descriptionZh: mission.descriptionZh,
    closed: false,
  };
}

export function toPlayerMissionDocument(mission: GameMission): PlayerMissionDocument {
  return {
    bankId: mission.bankId,
    difficulty: mission.difficulty,
    points: mission.points,
    descriptionEn: mission.descriptionEn,
    descriptionZh: mission.descriptionZh,
    voided: mission.voided,
  };
}

export function fromPlayerMissionDocument(
  id: string,
  holderPlayerId: string,
  playerMission: PlayerMissionDocument
): GameMission | null {
  if (
    typeof playerMission.bankId !== "string" ||
    typeof playerMission.descriptionEn !== "string" ||
    typeof playerMission.descriptionZh !== "string" ||
    typeof playerMission.points !== "number" ||
    (playerMission.difficulty !== "Easy" &&
      playerMission.difficulty !== "Medium" &&
      playerMission.difficulty !== "Hard")
  ) {
    return null;
  }

  return {
    id,
    bankId: playerMission.bankId,
    difficulty: playerMission.difficulty,
    points: playerMission.points,
    descriptionEn: playerMission.descriptionEn,
    descriptionZh: playerMission.descriptionZh,
    holderPlayerId,
    voided: playerMission.voided === true,
  };
}

export function fromCatalogAndPlayerMission(
  id: string,
  holderPlayerId: string,
  catalog: CatalogDocument,
  playerMission: PlayerMissionDocument
): GameMission {
  const fromHolder = fromPlayerMissionDocument(id, holderPlayerId, playerMission);
  if (fromHolder) {
    return fromHolder;
  }

  return {
    id,
    bankId: catalog.bankId,
    difficulty: catalog.difficulty,
    points: catalog.points,
    descriptionEn: catalog.descriptionEn,
    descriptionZh: catalog.descriptionZh,
    holderPlayerId,
    voided: playerMission.voided === true,
  };
}

export type CatalogMission = {
  id: string;
  bankId: string;
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
  /** True when pending/approved or voided; omit from Accusation picks. */
  closed: boolean;
};

export function fromCatalogDocument(id: string, data: CatalogDocument): CatalogMission {
  return {
    id,
    bankId: data.bankId,
    difficulty: data.difficulty,
    points: data.points,
    descriptionEn: data.descriptionEn,
    descriptionZh: data.descriptionZh,
    closed: data.closed === true,
  };
}
