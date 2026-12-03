import { describe, expect, it } from "vitest";
import { resolveLocale } from "./resolveLocale";

describe("resolveLocale", () => {
  it("uses a stored zh-Hant preference over the browser", () => {
    expect(resolveLocale(["en-US"], "zh-Hant")).toBe("zh-Hant");
  });

  it("uses a stored en preference over a zh browser", () => {
    expect(resolveLocale(["zh-TW"], "en")).toBe("en");
  });

  it("defaults to zh-Hant when any browser language starts with zh", () => {
    expect(resolveLocale(["zh-TW", "en-US"], null)).toBe("zh-Hant");
    expect(resolveLocale(["zh-CN"], null)).toBe("zh-Hant");
    expect(resolveLocale(["zh"], null)).toBe("zh-Hant");
  });

  it("defaults to en when no browser language is Chinese", () => {
    expect(resolveLocale(["en-US", "fr-FR"], null)).toBe("en");
    expect(resolveLocale([], null)).toBe("en");
  });

  it("ignores unknown stored values and falls back to the browser", () => {
    expect(resolveLocale(["zh-HK"], "fr")).toBe("zh-Hant");
    expect(resolveLocale(["en-GB"], "not-a-locale")).toBe("en");
  });
});
