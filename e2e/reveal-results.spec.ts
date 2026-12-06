import type { Page } from "@playwright/test";
import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

async function joinPlayerInProgress(page: Page, nickname = "Kevin Wu") {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill(nickname);
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
  await fixtureControls(page).setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
}

test("Player waiting Reveal stays sealed, then Reveal shows holders and Results shows rankings without Host controls", async ({
  page,
}) => {
  await joinPlayerInProgress(page);
  const fixture = fixtureControls(page);
  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });

  await bottomNav.getByRole("button", { name: "Reveal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reveal hasn't started yet" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toHaveCount(0);
  await expect(page.getByText("Loading Missions…")).toHaveCount(0);

  await fixture.setPhase("Reveal");
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: /Missions and holders/ })).toBeVisible();
  await expect(page.getByText("Kevin Wu").first()).toBeVisible();
  await expect(page.getByText("Loading Missions…")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Results" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toHaveCount(0);

  await fixture.setPhase("Results");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(page.getByText("It's you")).toBeVisible();
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Results" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
});

test("Host Reveal publishes Missions and Prize recipients, then Show Results locks the finale", async ({ page }) => {
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  await fixture.click("Clear Host pending queue");
  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Score leaderboard" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All Missions revealed" })).toBeVisible();
  await expect(page.getByText("Ruby Lin").first()).toBeVisible();
  await expect(page.getByText("Loading Missions…")).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toBeVisible();
  await expect(page.getByText("Winterberry Mug").first()).toBeVisible();

  const showResults = page.getByRole("button", { name: "Show Results" });
  await expect(showResults).toBeEnabled();
  await showResults.click();

  await expect(page.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prizes" })).toBeVisible();
  await expect(page.getByText("Winterberry Mug").first()).toBeVisible();
  await expect(page.getByText("Evergreen Candle").first()).toBeVisible();
  await expect(page.getByRole("button", { name: "Show Results" })).toHaveCount(0);
});

test("Reveal and Results remain readable in 繁體中文 with fixed Show Results clearance", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "遊戲進行中" })).toBeVisible();

  await fixtureControls(page).click("Clear Host pending queue");
  const bottomBar = page.getByRole("region", { name: "Host 場次控制列" });
  await bottomBar.getByRole("button", { name: "結束並揭曉" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "秘密任務大揭曉" })).toBeVisible();
  await expect(page.getByText("載入 Mission 中…")).toHaveCount(0);

  const showResults = page.getByRole("button", { name: "顯示 Results" });
  await expect(showResults).toBeVisible();
  const lastPrize = page.getByText("Hot Cocoa Tin").first();
  await lastPrize.scrollIntoViewIfNeeded();
  const prizeBox = await lastPrize.boundingBox();
  const buttonBox = await showResults.boundingBox();
  expect(prizeBox).not.toBeNull();
  expect(buttonBox).not.toBeNull();
  expect(prizeBox!.y + prizeBox!.height).toBeLessThanOrEqual(buttonBox!.y);

  await showResults.click();
  await expect(page.getByRole("heading", { level: 1, name: "最終結算" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "最終積分排行榜" })).toBeVisible();
});

test("Host Show Results supports hold, failure, and recovery via fixture controls", async ({ page }) => {
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  await fixture.click("Clear Host pending queue");
  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();

  // Fail once and stay on Reveal with visible alert.
  await fixture.setOutcome("Host dashboard command", "fail");
  await page.getByRole("button", { name: "Show Results" }).click();
  await expect(page.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();

  // Hold once to observe busy state, then release into Results.
  await fixture.setOutcome("Host dashboard command", "hold");
  await page.getByRole("button", { name: "Show Results" }).click();
  await expect(page.getByRole("button", { name: "Showing Results…" })).toBeDisabled();
  await expect(page.getByRole("complementary", { name: "Fixture controls" })).toContainText("1 held");
  await fixture.releaseHeld();

  await expect(page.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();
});
