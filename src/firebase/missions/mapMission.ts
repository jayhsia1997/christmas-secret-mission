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

export type PlayerMissionDocument = {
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
    voided: mission.voided,
  };
}

export function fromCatalogAndPlayerMission(
  id: string,
  holderPlayerId: string,
  catalog: CatalogDocument,
  playerMission: PlayerMissionDocument
): GameMission {
  return {
    id,
    bankId: catalog.bankId,
    difficulty: catalog.difficulty,
    points: catalog.points,
    descriptionEn: catalog.descriptionEn,
    descriptionZh: catalog.descriptionZh,
    holderPlayerId,
    voided: playerMission.voided,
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
