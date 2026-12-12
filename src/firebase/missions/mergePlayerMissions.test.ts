import { describe, expect, it } from "vitest";
import type { CatalogMission, PlayerMissionDocument } from "./mapMission";
import { mergePlayerMissions } from "./repository";

const catalog: CatalogMission[] = [
  {
    id: "m1",
    bankId: "bank-1",
    difficulty: "Easy",
    points: 10,
    descriptionEn: "Catalog Easy",
    descriptionZh: "目錄 Easy",
    closed: false,
  },
];

describe("mergePlayerMissions", () => {
  it("builds Missions from denormalized holder docs without Catalog", () => {
    const items: Array<{ id: string; data: PlayerMissionDocument }> = [
      {
        id: "m1",
        data: {
          bankId: "bank-1",
          difficulty: "Easy",
          points: 10,
          descriptionEn: "Holder Easy",
          descriptionZh: "持有 Easy",
          voided: false,
        },
      },
    ];

    expect(mergePlayerMissions([], items, "alice")).toEqual([
      {
        id: "m1",
        bankId: "bank-1",
        difficulty: "Easy",
        points: 10,
        descriptionEn: "Holder Easy",
        descriptionZh: "持有 Easy",
        holderPlayerId: "alice",
        voided: false,
      },
    ]);
  });

  it("falls back to Catalog text for legacy holder docs that only store voided", () => {
    const items = [{ id: "m1", data: { voided: false } as PlayerMissionDocument }];

    expect(mergePlayerMissions(catalog, items, "alice")).toEqual([
      {
        id: "m1",
        bankId: "bank-1",
        difficulty: "Easy",
        points: 10,
        descriptionEn: "Catalog Easy",
        descriptionZh: "目錄 Easy",
        holderPlayerId: "alice",
        voided: false,
      },
    ]);
  });

  it("omits legacy holder docs when Catalog is unavailable", () => {
    const items = [{ id: "m1", data: { voided: false } as PlayerMissionDocument }];
    expect(mergePlayerMissions([], items, "alice")).toEqual([]);
  });
});
