import type { Page } from "@playwright/test";
import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

async function advanceHostToResults(page: Page) {
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  await fixture.click("Clear Host pending queue");
  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();

  await page.getByRole("button", { name: "Show Results" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();
}

test("Results stays current until confirmed archive, then enables an isolated next Game selected on reload", async ({
  page,
}) => {
  await advanceHostToResults(page);

  // Results remains the current Game on reload until explicitly archived.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();
  await expect(page.getByText("LATE42", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Create Game" })).toHaveCount(0);

  // Dismissing confirmation leaves Results unchanged.
  await page.getByRole("button", { name: "Archive Game" }).click();
  const dialog = page.getByRole("dialog", { name: "Archive Game?" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("cannot reopen");
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();

  // Confirming Archive frees the Host slot.
  await page.getByRole("button", { name: "Archive Game" }).click();
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "Confirm Archive" }).click();
  await expect(page.getByRole("button", { name: "Create Game" })).toBeVisible();

  // Reloading with no unfinished Game stays on creation rather than returning to archived Results.
  await page.reload();
  await expect(page.getByRole("button", { name: "Create Game" })).toBeVisible();

  // Creating the next Game yields fresh Setup defaults and an isolated Lobby with a separate Game Code.
  await page.getByRole("button", { name: "Create Game" }).click();
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Golden Star");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Silver Bell");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Pine Mug");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("SETUP1", { exact: true })).toBeVisible();
  await expect(main.getByText(/\+5 \/ −10 \(limit 3\)/)).toBeVisible();
  await expect(main.getByText("LATE42", { exact: true })).toHaveCount(0);
  await expect(main.getByText("Ruby Lin")).toHaveCount(0);
  await expect(main).toContainText("Need at least one Player before assigning Missions.");

  // Reload selects the new unfinished Game instead of the archived one.
  await page.reload();
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("SETUP1", { exact: true })).toBeVisible();
});

test("Archive supports failure, busy hold, and safe retry in 繁體中文 on mobile", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "遊戲進行中" })).toBeVisible();

  await fixture.click("Clear Host pending queue");
  const bottomBar = page.getByRole("region", { name: "Host 場次控制列" });
  await bottomBar.getByRole("button", { name: "結束並揭曉" }).click();
  await page.getByRole("button", { name: "顯示 Results" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "最終結算" })).toBeVisible();

  const archiveButton = page.getByRole("button", { name: "封存遊戲" });
  await expect(archiveButton).toBeVisible();
  await archiveButton.click();

  const dialog = page.getByRole("dialog", { name: "確定要封存遊戲？" });
  await expect(dialog).toBeVisible();

  // Fail once: stays in Results with visible error and no false success.
  await fixture.setOutcome("Host dashboard command", "fail");
  await dialog.getByRole("button", { name: "確認封存" }).click();
  await expect(dialog.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(page.getByRole("heading", { level: 1, name: "最終結算" })).toBeVisible();

  // Hold once to observe busy state, then release to complete archive.
  await fixture.setOutcome("Host dashboard command", "hold");
  await dialog.getByRole("button", { name: "確認封存" }).click();
  await expect(dialog.getByRole("button", { name: "封存中…" })).toBeDisabled();
  await expect(page.getByRole("complementary", { name: "Fixture controls" })).toContainText("1 held");
  await fixture.releaseHeld();

  await expect(page.getByRole("button", { name: "建立 Game" })).toBeVisible();
});

test("Existing Player keeps read-only access to archived Results and revealed Missions while new joins are rejected", async ({
  page,
}) => {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  const fixture = fixtureControls(page);
  await fixture.setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();

  await fixture.setPhase("Results");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();

  await fixture.setPhase("Archived");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(page.getByText("It's you")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prizes" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /All Missions/i })).toBeVisible();
  const missionTabs = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  await expect(missionTabs.getByRole("tab", { name: "Kevin Wu" })).toHaveAttribute("aria-selected", "true");
  const missionPanel = page.getByRole("tabpanel");
  await expect(missionPanel).toContainText("hand you a drink or snack");
  await expect(missionPanel).not.toContainText("spontaneous toast");
  await missionTabs.getByRole("tab", { name: "Mia Chen" }).click();
  await expect(missionTabs.getByRole("tab", { name: "Mia Chen" })).toHaveAttribute("aria-selected", "true");
  await expect(missionPanel).toContainText("spontaneous toast");
  await expect(missionPanel).not.toContainText("hand you a drink or snack");
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Archive Game" })).toHaveCount(0);

  // Reloading on the original device preserves read-only archived results.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByText("Archived", { exact: true })).toBeVisible();

  // A new device cannot join an archived Game.
  await fixture.openAsNewDevice();
  await expect(page.getByText("Lobby is not open for this Game Code.")).toBeVisible();
  await expect(page.getByLabel("Your party nickname")).toHaveCount(0);
});
