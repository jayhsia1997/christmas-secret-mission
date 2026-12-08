import { describe, expect, it } from "vitest";
import { APP_RELEASE_IDENTITY } from "./releaseIdentity";

describe("APP_RELEASE_IDENTITY", () => {
  it("exposes frozen default tag and commit in non-release environments", () => {
    expect(APP_RELEASE_IDENTITY).toEqual({
      tag: "dev",
      commit: "local",
    });
    expect(Object.isFrozen(APP_RELEASE_IDENTITY)).toBe(true);
  });
});
