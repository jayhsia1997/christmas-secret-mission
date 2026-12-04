import type { Locator, Page } from "@playwright/test";
import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

async function expectClearsBottomBar(page: Page, lastVisible: Locator, bottomBar: Locator) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const lastBox = await lastVisible.boundingBox();
  const bottomBox = await bottomBar.boundingBox();
  expect(lastBox).not.toBeNull();
  expect(bottomBox).not.toBeNull();
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(bottomBox!.y);
}

test("mobile layout shows three work-area tabs, retained global header, scrolling page header, and fixed bottom controls", async ({
  page,
}) => {
  await page.goto("/host");

  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Language" })).toBeVisible();

  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await expect(page.getByText(/LATE42/)).toBeVisible();

  const stats = page.getByRole("region", { name: "Live Game summary" });
  await expect(stats).toContainText("Players");
  await expect(stats).toContainText("4");
  await expect(stats).toContainText("Pending");
  await expect(stats).toContainText("2");
  await expect(stats).toContainText("Approved");
  await expect(stats).toContainText("5");

  const mainTabs = page.getByRole("tablist", { name: "Live Dashboard work areas" });
  await expect(mainTabs).toBeVisible();

  // Default mobile work area is Pending Submissions.
  await expect(page.getByRole("region", { name: "Pending Submissions" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toBeHidden();
  await expect(page.getByRole("region", { name: "Players and Scores" })).toBeHidden();

  // Switch to Activity Log: automatic Accusation outcomes appear without Host adjudication controls.
  await mainTabs.getByRole("tab", { name: /^Log/ }).click();
  const logRegion = page.getByRole("region", { name: "Host-only Activity Log" });
  await expect(logRegion).toBeVisible();
  await expect(logRegion).toContainText("Auto-resolved · Caught");
  await expect(logRegion).toContainText("Ruby Lin caught Eric Tsai (+5)");
  await expect(logRegion).toContainText("Auto-resolved · Missed");
  await expect(logRegion).toContainText("Eric Tsai failed catch on Mia Chen (-10)");
  await expect(logRegion.getByRole("button")).toHaveCount(0);

  // Switch to Players & Scores, then directly to read-only Mission Catalog tab.
  await mainTabs.getByRole("tab", { name: /^Players/ }).click();
  await expect(page.getByRole("region", { name: "Players and Scores" })).toBeVisible();
  await mainTabs.getByRole("tab", { name: "Catalog" }).click();

  const catalogRegion = page.getByRole("region", { name: "Read-only Mission Catalog" });
  await expect(catalogRegion).toBeVisible();
  await expect(catalogRegion).toContainText("Read-only");
  await expect(catalogRegion.getByRole("button", { name: /Add|Edit|Shuffle/i })).toHaveCount(0);
  await catalogRegion.getByRole("button", { name: /^Hard/ }).click();
  await expect(catalogRegion.getByRole("listitem")).toHaveCount(4);

  // Fixed bottom bar has Pause and End controls (and no Broadcast button).
  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await expect(bottomBar.getByRole("button", { name: "Pause" })).toBeVisible();
  await expect(bottomBar.getByRole("button", { name: "End & Reveal" })).toBeVisible();
  await expect(page.getByRole("button", { name: /Broadcast/i })).toHaveCount(0);

  // Scrolling keeps the global App Header pinned while the Stitch page header scrolls away.
  await page.mouse.wheel(0, 1200);
  await expect(header).toBeInViewport();
  await expect(bottomBar).toBeInViewport();
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).not.toBeInViewport();
});

test("desktop layout shows all dashboard workspaces simultaneously without mobile tabs", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/host");

  await expect(page.getByRole("tablist", { name: "Live Dashboard work areas" })).toBeHidden();
  await expect(page.getByRole("region", { name: "Pending Submissions" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Players and Scores" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Read-only Mission Catalog" })).toBeVisible();
});

test("approves and rejects pending Submissions, updates Scores and Activity Log, and shows empty queue", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/host");

  const rubyCard = page.getByRole("article", { name: "Pending Submission from Ruby Lin" });
  await expect(rubyCard).toContainText("+30 pt");
  await rubyCard.getByRole("button", { name: "Approve" }).click();

  await expect(rubyCard).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Score for Ruby Lin" })).toHaveValue("65");
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toContainText(
    "Ruby Lin Mission approved (+30)"
  );

  const kevinCard = page.getByRole("article", { name: "Pending Submission from Kevin Wu" });
  await kevinCard.getByRole("button", { name: "Reject" }).click();

  await expect(kevinCard).toHaveCount(0);
  await expect(page.getByRole("textbox", { name: "Score for Kevin Wu" })).toHaveValue("20");
  await expect(page.getByRole("region", { name: "Pending Submissions" })).toContainText("No pending Submissions.");
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toContainText("Kevin Wu Mission rejected");
});

test("adjusts Player Score from the Player card and logs the adjustment", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/host");

  const miaCard = page.getByRole("article", { name: "Mia Chen" });
  const miaScore = miaCard.getByRole("textbox", { name: "Score for Mia Chen" });
  await expect(miaScore).toHaveValue("10");
  await miaCard.getByRole("button", { name: "Increase score for Mia Chen" }).click();
  await expect(miaScore).toHaveValue("11");

  await miaCard.getByRole("button", { name: "Decrease score for Mia Chen" }).click();
  await expect(miaScore).toHaveValue("10");

  await miaScore.fill("25");
  await miaScore.press("Enter");
  await expect(miaScore).toHaveValue("25");

  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toContainText(
    "Host adjusted Mia Chen by +15"
  );
});

test("pauses, resumes, warns on pending Submissions when ending, and transitions to Reveal", async ({ page }) => {
  await page.goto("/host");

  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await bottomBar.getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Game Paused" })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("Game is paused.");

  await bottomBar.getByRole("button", { name: "Resume" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  // Attempting to end while pending Submissions remain shows the warning.
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();
  const warning = bottomBar.getByRole("alert");
  await expect(warning).toContainText("2 pending Submission(s) remain.");

  // Canceling keeps the Game In Progress.
  await warning.getByRole("button", { name: "Keep playing" }).click();
  await expect(warning).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  // Confirming bulk-dismiss ends In Progress and enters Reveal.
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();
  await bottomBar.getByRole("button", { name: "Dismiss pending & end" }).click();
  await expect(page.getByRole("heading", { name: "Secret Mission Reveal" })).toBeVisible();
});

test("covers loading, busy, and error states through fixture controls", async ({ page }) => {
  const fixture = fixtureControls(page);
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  // Busy state on Host command.
  await fixture.setOutcome("Host dashboard command", "hold");
  const rubyCard = page.getByRole("article", { name: "Pending Submission from Ruby Lin" });
  await rubyCard.getByRole("button", { name: "Approve" }).click();
  await expect(rubyCard.getByRole("button", { name: "Approving…" })).toBeDisabled();
  await fixture.releaseHeld();
  await expect(rubyCard).toHaveCount(0);

  // Error state on Host command.
  await fixture.setOutcome("Host dashboard command", "fail");
  const kevinCard = page.getByRole("article", { name: "Pending Submission from Kevin Wu" });
  await kevinCard.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByRole("alert")).toContainText("simulated network failure");
  await page.getByRole("button", { name: "Dismiss error" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);

  // Loading state on Host dashboard load.
  await fixture.setOutcome("Host dashboard command", "succeed");
  await fixture.setOutcome("Host dashboard load", "hold");
  await page.reload();
  await expect(page.getByRole("status")).toContainText("Loading your Game…");
  await fixture.releaseHeld();
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  // Load error state.
  await fixture.setOutcome("Host dashboard load", "fail");
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("simulated network failure");
});

test("switches cleanly to Traditional Chinese", async ({ page }) => {
  await page.goto("/host");

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();

  await expect(page.getByRole("heading", { level: 1, name: "遊戲進行中" })).toBeVisible();
  await expect(page.getByText("HOST 控場台")).toBeVisible();
  await expect(page.getByRole("article", { name: "Ruby Lin 的待審核 Submission" })).toContainText(
    "將一張紅色聖誕貼紙悄悄貼在 Host 的杯子或手板上"
  );
  await expect(page.getByRole("button", { name: "結束並揭曉" })).toBeVisible();
});

test("shows the suggested timer and keeps fixed bottom controls clear of mobile queue content", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  await expect(page.getByLabel(/^Suggested timer /)).toBeVisible();

  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  const lastSubmission = page.getByRole("article", { name: "Pending Submission from Kevin Wu" });
  await expect(lastSubmission).toBeVisible();
  await expectClearsBottomBar(page, lastSubmission, bottomBar);
});

test("Player routes never expose the Host-only Activity Log", async ({ page }) => {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  await fixtureControls(page).setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "End & Reveal" })).toHaveCount(0);

  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });
  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
});

test("Traditional Chinese mobile dashboard keeps fixed controls clear of content", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();

  const bottomBar = page.getByRole("region", { name: "Host 場次控制列" });
  const lastSubmission = page.getByRole("article", { name: "Kevin Wu 的待審核 Submission" });
  await expect(lastSubmission).toBeVisible();
  await expectClearsBottomBar(page, lastSubmission, bottomBar);
});
