import type { Difficulty, MissionBankEntry } from "../../domain/game/types";

export type MissionBankDocument = {
  difficulty: Difficulty;
  points: number;
  descriptionEn: string;
  descriptionZh: string;
};

export function toMissionBankDocument(entry: MissionBankEntry): MissionBankDocument {
  return {
    difficulty: entry.difficulty,
    points: entry.points,
    descriptionEn: entry.descriptionEn,
    descriptionZh: entry.descriptionZh,
  };
}

export function fromMissionBankDocument(id: string, data: MissionBankDocument): MissionBankEntry {
  return {
    id,
    difficulty: data.difficulty,
    points: data.points,
    descriptionEn: data.descriptionEn,
    descriptionZh: data.descriptionZh,
  };
}
