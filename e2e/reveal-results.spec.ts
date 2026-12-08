import type { Page } from "@playwright/test";
import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

async function joinPlayerInLobby(page: Page, nickname = "Kevin Wu") {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill(nickname);
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
}

async function joinPlayerInProgress(page: Page, nickname = "Kevin Wu") {
  await joinPlayerInLobby(page, nickname);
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
  await expect(page.getByText("Loading Missions…")).toHaveCount(0);

  // Player Reveal defaults to the viewing Player (Kevin Wu) even though Eric Tsai is first alphabetically at 0 pt.
  const revealTabs = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  const revealTabItems = revealTabs.getByRole("tab");
  await expect(revealTabItems).toHaveCount(5);
  await expect(revealTabItems.nth(0)).toHaveText("Eric Tsai");
  await expect(revealTabItems.nth(1)).toHaveText("Jason Ho");
  await expect(revealTabItems.nth(2)).toHaveText("Kevin Wu");
  await expect(revealTabItems.nth(2)).toHaveAttribute("aria-selected", "true");
  await expect(revealTabItems.nth(3)).toHaveText("Mia Chen");
  await expect(revealTabItems.nth(4)).toHaveText("Ruby Lin");

  const revealPanel = page.getByRole("tabpanel");
  const kevinCards = revealPanel.getByRole("listitem");
  await expect(kevinCards).toHaveCount(3);
  await expect(kevinCards.nth(0)).toContainText("Easy · 10 pt");
  await expect(kevinCards.nth(1)).toContainText("Medium · 20 pt");
  await expect(kevinCards.nth(2)).toContainText("Hard · 30 pt");
  await expect(revealPanel).toContainText("hand you a drink or snack");
  await expect(revealPanel).not.toContainText("spontaneous toast");

  // Switching to Mia Chen replaces the panel with Mia's Missions in Easy → Medium → Hard order.
  await revealTabs.getByRole("tab", { name: "Mia Chen" }).click();
  await expect(revealTabs.getByRole("tab", { name: "Mia Chen" })).toHaveAttribute("aria-selected", "true");
  const miaCards = revealPanel.getByRole("listitem");
  await expect(miaCards).toHaveCount(3);
  await expect(miaCards.nth(0)).toContainText("Easy · 10 pt");
  await expect(miaCards.nth(1)).toContainText("Medium · 20 pt");
  await expect(miaCards.nth(2)).toContainText("Hard · 30 pt");
  await expect(revealPanel).toContainText("spontaneous toast");
  await expect(revealPanel).not.toContainText("hand you a drink or snack");

  // Selecting a Player with no Missions never falls back to another Player's Missions.
  await revealTabs.getByRole("tab", { name: "Eric Tsai" }).click();
  await expect(revealPanel.getByRole("status")).toContainText("No Missions available for this Player.");
  await expect(revealPanel).not.toContainText("spontaneous toast");
  await expect(revealPanel).not.toContainText("hand you a drink or snack");

  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Results" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toHaveCount(0);

  await fixture.setPhase("Results");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(page.getByText("It's you")).toBeVisible();
  const resultsTabs = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  await expect(resultsTabs.getByRole("tab", { name: "Kevin Wu" })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toContainText("hand you a drink or snack");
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
  await expect(page.getByText("Loading Missions…")).toHaveCount(0);

  // Host Reveal orders tabs by leaderboard and defaults to first-ranked Player (Ruby Lin).
  const revealTabs = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  const tabs = revealTabs.getByRole("tab");
  await expect(tabs).toHaveCount(4);
  await expect(tabs.nth(0)).toHaveText("Ruby Lin");
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toHaveText("Kevin Wu");
  await expect(tabs.nth(2)).toHaveText("Mia Chen");
  await expect(tabs.nth(3)).toHaveText("Eric Tsai");

  const panel = page.getByRole("tabpanel");
  const rubyCards = panel.getByRole("listitem");
  await expect(rubyCards).toHaveCount(3);
  await expect(rubyCards.nth(0)).toContainText("Easy · 10 pt");
  await expect(rubyCards.nth(1)).toContainText("Medium · 20 pt");
  await expect(rubyCards.nth(2)).toContainText("Hard · 30 pt");
  await expect(panel).toContainText("Compliment three different Players");
  await expect(panel).not.toContainText("Take a selfie with two Players");

  // Switching to Eric Tsai displays Eric's voided Hard Mission.
  await revealTabs.getByRole("tab", { name: "Eric Tsai" }).click();
  await expect(revealTabs.getByRole("tab", { name: "Eric Tsai" })).toHaveAttribute("aria-selected", "true");
  const ericCards = panel.getByRole("listitem");
  await expect(ericCards).toHaveCount(3);
  await expect(ericCards.nth(0)).toContainText("Easy · 10 pt");
  await expect(ericCards.nth(1)).toContainText("Medium · 20 pt");
  await expect(ericCards.nth(2)).toContainText("Voided");
  await expect(panel).toContainText("Take a selfie with two Players");
  await expect(panel).not.toContainText("Compliment three different Players");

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
  const resultsTabs = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  await expect(resultsTabs.getByRole("tab", { name: "Ruby Lin" })).toHaveAttribute("aria-selected", "true");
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

test("Player tab selection stays stable across ranking updates, falls back on removal, and handles loading Missions safely", async ({
  page,
}) => {
  const fixture = fixtureControls(page);
  await joinPlayerInLobby(page);

  // Jumping straight to Reveal before Missions are seeded exercises the empty/loading Missions state.
  await fixture.setPhase("Reveal");
  const tabs = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  const panel = page.getByRole("tabpanel");
  await expect(tabs.getByRole("tab", { name: "Kevin Wu" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("status")).toContainText("Loading Missions…");
  await tabs.getByRole("tab", { name: "Mia Chen" }).click();
  await expect(tabs.getByRole("tab", { name: "Mia Chen" })).toHaveAttribute("aria-selected", "true");
  await expect(panel.getByRole("status")).toContainText("Loading Missions…");

  // Seed Missions via InProgress, then re-enter Reveal.
  await fixture.setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
  await fixture.setPhase("Reveal");
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();

  // Select Mia Chen, then update Scores so Kevin Wu jumps to rank 1; Mia Chen must stay selected.
  await tabs.getByRole("tab", { name: "Mia Chen" }).click();
  await expect(tabs.getByRole("tab", { name: "Mia Chen" })).toHaveAttribute("aria-selected", "true");
  await fixture.click("Mixed Mission states");
  await expect(tabs.getByRole("tab").nth(0)).toHaveText("Kevin Wu");
  await expect(tabs.getByRole("tab", { name: "Mia Chen" })).toHaveAttribute("aria-selected", "true");
  await expect(panel).toContainText("spontaneous toast");

  // Switching to Kevin Wu shows Kevin's voided Hard Mission.
  await tabs.getByRole("tab", { name: "Kevin Wu" }).click();
  await expect(panel.getByText("Voided", { exact: true })).toBeVisible();

  // Removing the selected Player (Mia Chen) falls back to the default selection (Kevin Wu).
  await tabs.getByRole("tab", { name: "Mia Chen" }).click();
  await expect(tabs.getByRole("tab", { name: "Mia Chen" })).toHaveAttribute("aria-selected", "true");
  await fixture.click("Remove other Players");
  await expect(tabs.getByRole("tab")).toHaveCount(1);
  await expect(tabs.getByRole("tab", { name: "Kevin Wu" })).toHaveAttribute("aria-selected", "true");
  await expect(panel).toContainText("hand you a drink or snack");
});

test("Mobile overflowing Player tabs scroll horizontally without page overflow, support keyboard navigation, and render in 繁體中文", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = fixtureControls(page);
  await joinPlayerInLobby(page);

  for (let count = 0; count < 5; count += 1) {
    await fixture.click("Add Player");
  }

  await fixture.setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
  await fixture.setPhase("Reveal");
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();

  const tablist = page.getByRole("tablist", { name: "Revealed Missions by Player" });
  const tabItems = tablist.getByRole("tab");
  await expect(tabItems).toHaveCount(10);

  // Tab row overflows horizontally while the whole page has no horizontal overflow.
  const overflowMetrics = await tablist.evaluate((node) => ({
    tablistScrollWidth: node.scrollWidth,
    tablistClientWidth: node.clientWidth,
    pageScrollWidth: document.documentElement.scrollWidth,
    viewportWidth: window.innerWidth,
  }));
  expect(overflowMetrics.tablistScrollWidth).toBeGreaterThan(overflowMetrics.tablistClientWidth);
  expect(overflowMetrics.pageScrollWidth).toBeLessThanOrEqual(overflowMetrics.viewportWidth);

  const expectTabWithinTablist = async (tab: ReturnType<typeof tablist.getByRole>) => {
    const listBox = await tablist.boundingBox();
    const tabBox = await tab.boundingBox();
    expect(listBox).not.toBeNull();
    expect(tabBox).not.toBeNull();
    expect(tabBox!.x).toBeGreaterThanOrEqual(listBox!.x - 1);
    expect(tabBox!.x + tabBox!.width).toBeLessThanOrEqual(listBox!.x + listBox!.width + 1);
  };

  // Initially selected viewing Player tab (Kevin Wu) is visible inside the tablist.
  const kevinTab = tablist.getByRole("tab", { name: "Kevin Wu" });
  await expect(kevinTab).toHaveAttribute("aria-selected", "true");
  await expectTabWithinTablist(kevinTab);

  // Keyboard navigation updates selection, focus, tabpanel association, and scrolls offscreen tabs into view.
  await kevinTab.focus();
  await page.keyboard.press("End");
  const lastTab = tabItems.last();
  await expect(lastTab).toHaveAttribute("aria-selected", "true");
  await expect(lastTab).toBeFocused();
  await expectTabWithinTablist(lastTab);
  const lastTabId = await lastTab.getAttribute("id");
  expect(lastTabId).toBeTruthy();
  await expect(page.getByRole("tabpanel")).toHaveAttribute("aria-labelledby", lastTabId!);

  await page.keyboard.press("Home");
  const firstTab = tabItems.first();
  await expect(firstTab).toHaveAttribute("aria-selected", "true");
  await expect(firstTab).toBeFocused();
  await expectTabWithinTablist(firstTab);

  await page.keyboard.press("ArrowRight");
  await expect(tabItems.nth(1)).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("ArrowLeft");
  await expect(firstTab).toHaveAttribute("aria-selected", "true");

  // Representative Traditional Chinese rendering for tabs, Mission descriptions, and empty Player panel.
  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();

  const zhTablist = page.getByRole("tablist", { name: "依 Player 檢視已揭曉的 Mission" });
  await expect(zhTablist).toBeVisible();
  await zhTablist.getByRole("tab", { name: "Kevin Wu" }).click();
  await expect(page.getByRole("tabpanel")).toContainText("在不直接開口要求的情況下");
  await zhTablist.getByRole("tab", { name: "Eric Tsai" }).click();
  await expect(page.getByRole("tabpanel").getByRole("status")).toContainText("目前沒有這位 Player 的 Mission。");
});
