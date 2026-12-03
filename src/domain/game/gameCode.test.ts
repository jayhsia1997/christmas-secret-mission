import { describe, expect, it } from "vitest";
import { buildJoinPath, createGameCode } from "./gameCode";

describe("createGameCode", () => {
  it("returns a 6-character Game Code from the safe alphabet", () => {
    const code = createGameCode(() => 0);

    expect(code).toHaveLength(6);
    expect(code).toMatch(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/);
  });

  it("varies with the random source", () => {
    const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let n = 0;
    const code = createGameCode(() => {
      const value = n / alphabet.length;
      n += 1;
      return value;
    });

    expect(code).toBe("ABCDEF");
  });
});

describe("buildJoinPath", () => {
  it("builds the Player join path for a Game Code", () => {
    expect(buildJoinPath("AB12CD")).toBe("/player?code=AB12CD");
  });
});
