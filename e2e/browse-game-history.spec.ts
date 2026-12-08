import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Host can browse Archived and Cancelled Game History read-only and return to the current Game without interrupting hosting", async ({
  page,
}) => {
  await page.goto("/host");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await expect(main.getByText("LATE42")).toBeVisible();

  // Open Game History from an active In Progress Game.
  await page.getByRole("button", { name: "Game History" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game History" })).toBeVisible();

  // Lists only the signed-in Host's Archived and Cancelled Games in stable order (newest closed first).
  const entries = main.getByRole("list", { name: "Game History" }).getByRole("listitem");
  await expect(entries).toHaveCount(2);
  await expect(entries.nth(0)).toContainText("PAST25");
  await expect(entries.nth(0)).toContainText("Archived");
  await expect(entries.nth(0)).toContainText("Closed ");
  await expect(entries.nth(1)).toContainText("VOID24");
  await expect(entries.nth(1)).toContainText("Cancelled");
  await expect(entries.nth(1)).toContainText("Ended before play began");

  // Another Host's closed Game is never shown.
  await expect(main.getByText("OTHR99")).toHaveCount(0);

  // Open Archived entry: retained leaderboard, Prizes, revealed Missions, and Host Activity Log, read-only.
  await page.getByRole("button", { name: /View record PAST25/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Archived Game Results" })).toBeVisible();
  await expect(main.getByText("PAST25", { exact: true })).toBeVisible();
  await expect(main.getByText("Clara Lin").first()).toBeVisible();
  await expect(main.getByText("Gingerbread House").first()).toBeVisible();
  await expect(main.getByText("Cinnamon Candle").first()).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: /All Missions/ })).toBeVisible();

  // Host Archived Results defaults to first-ranked Player (Clara Lin) in leaderboard order.
  const missionTabs = main.getByRole("tablist", { name: "Revealed Missions by Player" });
  const tabs = missionTabs.getByRole("tab");
  await expect(tabs).toHaveCount(3);
  await expect(tabs.nth(0)).toHaveText("Clara Lin");
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toHaveText("Leo Wu");
  await expect(tabs.nth(2)).toHaveText("Zoe Chen");
  const missionPanel = main.getByRole("tabpanel");
  await expect(missionPanel).toContainText("hand you a drink or snack");
  await expect(missionPanel).not.toContainText("spontaneous toast");

  // Switching to Zoe Chen shows her voided Hard Mission and hides Clara's Missions.
  await missionTabs.getByRole("tab", { name: "Zoe Chen" }).click();
  await expect(missionTabs.getByRole("tab", { name: "Zoe Chen" })).toHaveAttribute("aria-selected", "true");
  await expect(missionPanel.getByText("Voided", { exact: true })).toBeVisible();
  await expect(missionPanel).not.toContainText("hand you a drink or snack");

  await expect(main.getByRole("heading", { level: 2, name: "Activity Log" })).toBeVisible();

  // No editable gameplay controls appear on archived records.
  await expect(page.getByRole("button", { name: "Archive Game" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Results" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Pause Game" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Cancel Game" })).toHaveCount(0);

  // Return to history list, then open Cancelled entry.
  await page.getByRole("button", { name: "Back to Game History" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game History" })).toBeVisible();

  await page.getByRole("button", { name: /View record VOID24/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Cancelled Game Record" })).toBeVisible();
  await expect(main.getByText("VOID24", { exact: true })).toBeVisible();
  await expect(main.getByText(/does not represent completed Game results/)).toBeVisible();
  await expect(main.getByText("Sam Ho").first()).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: "Activity Log" })).toBeVisible();

  // Cancelled record never masquerades as completed results.
  await expect(main.getByRole("heading", { level: 2, name: "Final Leaderboard" })).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 2, name: "Prizes" })).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 2, name: /All Missions/ })).toHaveCount(0);

  // Return directly to the unfinished current Game without interrupting hosting.
  await page.getByRole("button", { name: /Back to current Game/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await expect(main.getByText("LATE42")).toBeVisible();

  // Reloading while browsing history restores the unfinished Game, never an Archived/Cancelled Game.
  await page.getByRole("button", { name: "Game History" }).click();
  await page.getByRole("button", { name: /View record PAST25/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Archived Game Results" })).toBeVisible();
  await page.reload();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await expect(main.getByText("LATE42")).toBeVisible();
});

test("Game History works without an unfinished Game, shows empty state, and never becomes default after reload", async ({
  page,
}) => {
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await fixture.click("Jump to Host Create");

  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Create Game" })).toBeVisible();

  await page.getByRole("button", { name: "Game History" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game History" })).toBeVisible();
  await expect(main.getByText("PAST25", { exact: true })).toBeVisible();
  await expect(main.getByText("VOID24", { exact: true })).toBeVisible();

  // Clear history and refresh to verify empty state.
  await fixture.click("Clear Host history");
  await page.getByRole("button", { name: "Refresh" }).click();
  await expect(main.getByRole("heading", { level: 2, name: "No past Games yet" })).toBeVisible();

  // Return to Host create screen and confirm reload keeps no unfinished Game.
  await page.getByRole("button", { name: "Back to Host" }).click();
  await expect(main.getByRole("button", { name: "Create Game" })).toBeVisible();

  await page.reload();
  await expect(main.getByRole("button", { name: "Create Game" })).toBeVisible();
});

test("Game History handles loading, busy, and recoverable error states in 繁體中文 on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = fixtureControls(page);
  await page.goto("/host");

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "遊戲進行中" })).toBeVisible();

  // Simulate list load failure and recover via retry.
  await fixture.setOutcome("Host history", "fail");
  await page.getByRole("button", { name: "遊戲紀錄" }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");

  // Hold list retry to verify busy + loading indicators, then release.
  await fixture.setOutcome("Host history", "hold");
  await page.getByRole("button", { name: "重試" }).click();
  await expect(page.getByRole("button", { name: "更新中…" })).toBeDisabled();
  await expect(main.getByRole("status")).toContainText("正在載入遊戲紀錄…");
  await expect(page.getByRole("complementary", { name: "Fixture controls" })).toContainText("1 held");
  await fixture.releaseHeld();

  await expect(main.getByText("PAST25", { exact: true })).toBeVisible();
  await expect(main.getByText("已封存", { exact: true })).toBeVisible();
  await expect(main.getByText("VOID24", { exact: true })).toBeVisible();
  await expect(main.getByText("已取消", { exact: true })).toBeVisible();

  // Simulate detail load failure and recover via retry.
  await fixture.setOutcome("Host history", "fail");
  await page.getByRole("button", { name: /查看紀錄 PAST25/ }).click();
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");

  await fixture.setOutcome("Host history", "succeed");
  await page.getByRole("button", { name: "重試" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "已封存的遊戲結果" })).toBeVisible();

  // Return to the active Game on mobile.
  await page.getByRole("button", { name: /返回目前遊戲/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "遊戲進行中" })).toBeVisible();
});
