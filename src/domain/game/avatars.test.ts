import { describe, expect, it } from "vitest";
import { resolvePresetAvatarId } from "./avatars";

describe("existing Player avatar display", () => {
  it.each([
    ["holly", "reindeer"],
    ["bell", "elf"],
    ["gift", "santa"],
    ["candle", "angel"],
    ["mitten", "snowman"],
    ["sled", "penguin"],
    ["tree", "tree"],
    ["star", "star"],
  ])("displays stored %s as %s", (stored, displayed) => {
    expect(resolvePresetAvatarId(stored)).toBe(displayed);
  });

  it.each(["missing", "toString", "__proto__"])("uses the unknown-avatar fallback for %s", (id) => {
    expect(resolvePresetAvatarId(id)).toBeUndefined();
  });
});
