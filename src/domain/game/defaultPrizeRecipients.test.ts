import { describe, expect, it } from "vitest";
import { defaultPrizeRecipients } from "./defaultPrizeRecipients";
import type { Player } from "./types";

function player(id: string, score: number, nickname = id): Player {
  return {
    id,
    uid: `uid-${id}`,
    nickname,
    avatarId: "holly",
    score,
  };
}

describe("defaultPrizeRecipients", () => {
  it("maps top three Scores to Prize ranks 1–3", () => {
    expect(
      defaultPrizeRecipients([
        player("alice", 10),
        player("bob", 40),
        player("cara", 25),
        player("dan", 5),
      ]),
    ).toEqual([
      { rank: 1, playerId: "bob" },
      { rank: 2, playerId: "cara" },
      { rank: 3, playerId: "alice" },
    ]);
  });

  it("breaks Score ties by nickname then id", () => {
    expect(
      defaultPrizeRecipients([
        player("z", 20, "Zoe"),
        player("a", 20, "Amy"),
        player("b", 20, "Amy"),
      ]),
    ).toEqual([
      { rank: 1, playerId: "a" },
      { rank: 2, playerId: "b" },
      { rank: 3, playerId: "z" },
    ]);
  });

  it("returns fewer than three recipients when the Game has fewer Players", () => {
    expect(defaultPrizeRecipients([player("solo", 7)])).toEqual([{ rank: 1, playerId: "solo" }]);
  });
});
