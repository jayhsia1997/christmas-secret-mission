import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Host can permanently delete Archived and Cancelled Games, dismiss safely, and keep the current unfinished Game intact", async ({
  page,
}) => {
  await page.goto("/host");
  const main = page.getByRole("main");

  // Unfinished In Progress Game never offers permanent deletion.
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await expect(main.getByText("LATE42")).toBeVisible();
  await expect(page.getByRole("button", { name: /^Delete/ })).toHaveCount(0);

  // Open Game History: both Archived (PAST25) and Cancelled (VOID24) offer deletion.
  await page.getByRole("button", { name: "Game History" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game History" })).toBeVisible();
  await expect(main.getByRole("list", { name: "Game History" }).getByRole("listitem")).toHaveCount(2);

  // Dismissing confirmation leaves PAST25 untouched.
  await page.getByRole("button", { name: /Delete PAST25/ }).click();
  const dialog = page.getByRole("dialog", { name: "Delete Game permanently?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("PAST25");
  await expect(dialog).toContainText("Archived");
  await expect(dialog).toContainText(/permanently delete/i);
  await expect(dialog).toContainText(/Existing Player links and access will stop working immediately/i);

  await dialog.getByRole("button", { name: "Keep Game" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByText("PAST25", { exact: true })).toBeVisible();

  // Confirm deleting the Archived Game from the list.
  await page.getByRole("button", { name: /Delete PAST25/ }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByText("PAST25", { exact: true })).toHaveCount(0);
  await expect(main.getByText("VOID24", { exact: true })).toBeVisible();

  // Open the Cancelled Game detail view and permanently delete it from there.
  await page.getByRole("button", { name: /View record VOID24/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Cancelled Game Record" })).toBeVisible();
  await main.getByRole("button", { name: "Delete" }).click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("VOID24");
  await expect(dialog).toContainText("Cancelled");
  await dialog.getByRole("button", { name: "Delete permanently" }).click();
  await expect(dialog).toHaveCount(0);

  // History returns to the empty state after both closed Games are deleted.
  await expect(main.getByRole("heading", { level: 2, name: "No past Games yet" })).toBeVisible();

  // Returning to hosting confirms the current unfinished Game is completely unaffected.
  await page.getByRole("button", { name: /Back to current Game/ }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await expect(main.getByText("LATE42")).toBeVisible();

  // Navigating to the deleted Archived and Cancelled Player links shows the unavailable-Game state with a way home.
  await page.goto("/player?code=PAST25");
  await expect(page.getByRole("heading", { level: 1, name: "This Game is no longer available" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();

  await page.goto("/player?code=VOID24");
  await expect(page.getByRole("heading", { level: 1, name: "This Game is no longer available" })).toBeVisible();
});

test("Host sees busy progress and recoverable error states on delete failure and retry in 繁體中文 on mobile", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = fixtureControls(page);
  await page.goto("/host");

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "遊戲進行中" })).toBeVisible();

  await page.getByRole("button", { name: "遊戲紀錄" }).click();
  const main = page.getByRole("main");
  await expect(main.getByText("PAST25", { exact: true })).toBeVisible();

  // Simulate cleanup failure: dialog shows error and entry remains in Game History.
  await fixture.setOutcome("Host history", "fail");
  await page.getByRole("button", { name: /永久刪除 PAST25/ }).click();
  const dialog = page.getByRole("dialog", { name: "永久刪除此場遊戲？" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "確認永久刪除" }).click();

  await expect(dialog.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(main.getByRole("list", { name: "遊戲紀錄" }).getByText("PAST25", { exact: true })).toBeVisible();

  // Hold retry to verify busy state and disabled controls, then release to complete deletion.
  await fixture.setOutcome("Host history", "hold");
  await dialog.getByRole("button", { name: "重試刪除" }).click();
  await expect(dialog.getByRole("button", { name: "正在刪除…" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "保留遊戲" })).toBeDisabled();
  await expect(page.getByRole("complementary", { name: "Fixture controls" })).toContainText("1 held");

  await fixture.releaseHeld();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByText("PAST25", { exact: true })).toHaveCount(0);
  await expect(main.getByText("VOID24", { exact: true })).toBeVisible();
});

test("Original Players see an unavailable-Game state with a way home on live deletion and reloaded old links", async ({
  page,
}) => {
  const fixture = fixtureControls(page);

  // Player joins XMAS26 Lobby, then XMAS26 becomes Archived so the original Player is viewing retained Results.
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill("Alice");
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  await fixture.setPhase("Archived");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();

  // Host permanently deletes the Archived Game while the Player's subscription is open.
  await fixture.click("Delete closed XMAS26");

  // Player's active subscription immediately transitions to the unavailable-Game state with a way home.
  await expect(page.getByRole("heading", { level: 1, name: "This Game is no longer available" })).toBeVisible();
  await expect(page.getByText("XMAS26", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();

  // Reloading the old Player link still shows the unavailable-Game state and never redirects to another Game.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "This Game is no longer available" })).toBeVisible();
  await expect(page.getByText("LATE42")).toHaveCount(0);

  // Following Back to Home navigates cleanly to the home page.
  await page.getByRole("link", { name: "Back to Home" }).click();
  await expect(page).toHaveURL(/\/$/);
});
