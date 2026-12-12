import { test as base, expect, type Page } from "@playwright/test";

/** Every test boots the real Web App shell on the fixture backend (`vite --mode fixture`). */
export const test = base.extend({
  page: async ({ page }, provide) => {
    // Web fonts are not part of the behavior under test; keep runs offline-safe and fast.
    await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
    await provide(page);
  },
});

export { expect };

/** Developer-only fixture controls rendered next to the app in fixture mode. */
export function fixtureControls(page: Page) {
  const panel = page.getByRole("complementary", { name: "Fixture controls" });
  const toggle = panel.getByRole("button", { name: /^Fixture/ });
  // Open the panel for one action, then close it so it never covers the app under test.
  const withPanel = async (action: () => Promise<void>) => {
    await toggle.click();
    await action();
    if ((await toggle.getAttribute("aria-expanded")) === "true") {
      await toggle.click();
    }
  };
  return {
    setPhase: (phase: "Lobby" | "MissionCheck" | "InProgress" | "Reveal" | "Results" | "Archived" | "Cancelled") =>
      withPanel(() =>
        panel
          .getByRole("group", { name: /^Phase of/ })
          .getByLabel(phase, { exact: true })
          .check()
      ),
    setPaused: (paused: boolean) =>
      withPanel(async () => {
        const box = panel.getByRole("group", { name: /^Phase of/ }).getByLabel("Paused", { exact: true });
        if (paused) {
          await box.check();
        } else {
          await box.uncheck();
        }
      }),
    setExactMissionBank: (exact: boolean) =>
      withPanel(async () => {
        const box = panel.getByLabel("Exact Mission Bank (no Reassign pool)", { exact: true });
        if (exact) {
          await box.check();
        } else {
          await box.uncheck();
        }
      }),
    setHostAuth: (mode: "signedIn" | "signedOut" | "loading" | "unconfigured") =>
      withPanel(() => panel.getByRole("group", { name: "Host auth state" }).getByLabel(mode, { exact: true }).check()),
    setOutcome: (
      request:
        | "Game Code lookup"
        | "Join command"
        | "Submission command"
        | "Accusation command"
        | "Host auth"
        | "Host dashboard load"
        | "Host dashboard command"
        | "Host history",
      outcome: "succeed" | "hold" | "fail"
    ) => withPanel(() => panel.getByRole("group", { name: request }).getByLabel(outcome, { exact: true }).check()),
    releaseHeld: () => withPanel(() => panel.getByRole("button", { name: "Release held requests" }).click()),
    click: (
      name:
        | "Add Player"
        | "Remove other Players"
        | "Remove my seat"
        | "Reissue my seat"
        | "Approve pending Submission"
        | "Reject pending Submission"
        | "Void Hard Mission"
        | "Restore Hard Mission"
        | "Mixed Mission states"
        | "Clear Host pending queue"
        | "Add Host pending Submission"
        | "Jump to Host Create"
        | "Jump to Host Setup"
        | "Jump to Host Lobby"
        | "Jump to Host Dashboard"
        | "Clear Host history"
        | "Delete closed XMAS26"
    ) => withPanel(() => panel.getByRole("button", { name }).click()),
    async openAsNewDevice() {
      await toggle.click();
      await panel.getByRole("button", { name: "Open as new device" }).click();
    },
  };
}
