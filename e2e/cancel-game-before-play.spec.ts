import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Host can dismiss or confirm Cancel Game from Setup and Lobby, then create an isolated next Game", async ({
  page,
}) => {
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  // In Progress does not expose Cancel Game.
  await expect(page.getByRole("button", { name: "Cancel Game" })).toHaveCount(0);

  // Jump to Setup and test dismiss then confirm.
  await fixture.click("Jump to Host Setup");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  await page.getByRole("button", { name: "Cancel Game" }).click();
  const dialog = page.getByRole("dialog", { name: "Cancel Game?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("cannot be reversed");
  await dialog.getByRole("button", { name: "Keep Game" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  // Confirm cancellation from Setup frees the Host slot and persists across reload.
  await page.getByRole("button", { name: "Cancel Game" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm Cancel" }).click();
  await expect(page.getByRole("button", { name: "Create Game" })).toBeVisible();

  await page.reload();
  await expect(page.getByRole("button", { name: "Create Game" })).toBeVisible();

  // Create a new Game, configure Setup, and open Lobby.
  await page.getByRole("button", { name: "Create Game" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Golden Star");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Silver Bell");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Pine Mug");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("NEXT02", { exact: true })).toBeVisible();

  // Add a waiting Player, dismiss cancel confirmation once, then confirm cancel from Lobby.
  await fixture.click("Add Player");
  await expect(main.getByText("Noel Wang")).toBeVisible();

  await page.getByRole("button", { name: "Cancel Game" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Keep Game" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("Noel Wang")).toBeVisible();

  await page.getByRole("button", { name: "Cancel Game" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm Cancel" }).click();
  await expect(page.getByRole("button", { name: "Create Game" })).toBeVisible();

  // Creating another Game after Lobby cancellation produces a separate fresh Game.
  await page.getByRole("button", { name: "Create Game" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Cocoa Tin");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Pine Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Candy Cane");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("NEXT03", { exact: true })).toBeVisible();
  await expect(main.getByText("NEXT02", { exact: true })).toHaveCount(0);
  await expect(main.getByText("Noel Wang")).toHaveCount(0);

  // Cancel remains available after Assign Missions enters Mission Check.
  await fixture.click("Add Player");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await page.getByRole("button", { name: "Cancel Game" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm Cancel" }).click();
  await expect(page.getByRole("button", { name: "Create Game" })).toBeVisible();
});

test("Cancel Game supports failure recovery and busy hold in 繁體中文 on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await fixture.click("Jump to Host Lobby");

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "邀請玩家加入" })).toBeVisible();

  const cancelButton = page.getByRole("button", { name: "取消遊戲" });
  await expect(cancelButton).toBeVisible();
  await cancelButton.click();

  const dialog = page.getByRole("dialog", { name: "確定要取消遊戲？" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("無法復原");

  // Simulate failure: stays in Lobby with recoverable alert.
  await fixture.setOutcome("Host dashboard command", "fail");
  await dialog.getByRole("button", { name: "確認取消" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(page.getByRole("heading", { level: 1, name: "邀請玩家加入" })).toBeVisible();

  // Hold to verify busy state, then release to complete cancellation.
  await fixture.setOutcome("Host dashboard command", "hold");
  await dialog.getByRole("button", { name: "確認取消" }).click();
  await expect(dialog.getByRole("button", { name: "取消中…" })).toBeDisabled();
  await expect(page.getByRole("complementary", { name: "Fixture controls" })).toContainText("1 held");
  await fixture.releaseHeld();

  await expect(page.getByRole("button", { name: "建立 Game" })).toBeVisible();
});

test("Waiting Player sees cancellation in realtime and after reload with recovery paths while new joins are rejected", async ({
  page,
}) => {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  // Realtime cancellation from Lobby informs the waiting Player.
  const fixture = fixtureControls(page);
  await fixture.setPhase("Cancelled");
  await expect(page.getByRole("heading", { level: 1, name: "This Game was cancelled" })).toBeVisible();
  await expect(page.getByText("XMAS26", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Back to Home" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Join another Game" })).toBeVisible();

  // Reloading preserves the cancellation notice.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "This Game was cancelled" })).toBeVisible();

  // Back to Home navigates cleanly to the landing page.
  await page.getByRole("link", { name: "Back to Home" }).click();
  await expect(page.getByRole("link", { name: "Join Game" })).toBeVisible();

  // A new device cannot join the cancelled Game.
  await page.goto("/player?code=XMAS26");
  await fixture.openAsNewDevice();
  await expect(page.getByText("This Game was cancelled by the Host.")).toBeVisible();
  await expect(page.getByLabel("Your party nickname")).toHaveCount(0);
});

test("Cancelled Player can jump straight to entering another Game Code or back Home", async ({ page }) => {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  const fixture = fixtureControls(page);
  await fixture.setPhase("Cancelled");
  await expect(page.getByRole("heading", { level: 1, name: "This Game was cancelled" })).toBeVisible();

  await page.getByRole("button", { name: "Join another Game" }).click();
  await expect(page.getByLabel("Game Code")).toBeVisible();
  await expect(page.getByLabel("Game Code")).toHaveValue("");
});
