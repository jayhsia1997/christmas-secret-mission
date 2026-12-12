import { expect, fixtureControls, test } from "./support";

/**
 * Single whole-Web-App journey across Host and Player roles (#45).
 * Uses the AppServices fixture seam only — no Firebase.
 */
test.use({ locale: "en-US" });

test("cross-role journey: Home → Host Setup/Lobby → Player join → play → Host live → Reveal → Results", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const fixture = fixtureControls(page);

  // Home: primary Join, secondary Host, Rules.
  await page.goto("/");
  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();
  const home = page.getByRole("main");
  await expect(home.getByRole("heading", { level: 1, name: "Secret Mission Christmas" })).toBeVisible();
  await expect(home.getByRole("link", { name: /Join Game/i })).toBeVisible();
  await expect(home.getByRole("link", { name: /Host area/i })).toBeVisible();
  await expect(home.getByRole("link", { name: /Read the rules/i })).toBeVisible();

  // Host Email Link sign-in surface, then signed-in Setup.
  await fixture.setHostAuth("signedOut");
  await page.goto("/host");
  await expect(page.getByLabel(/email/i)).toBeVisible();
  await fixture.setHostAuth("signedIn");
  await fixture.click("Jump to Host Setup");
  await expect(page.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Journey Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Journey Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Journey Cocoa");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("SETUP1", { exact: true })).toBeVisible();
  await expect(main.getByRole("img", { name: /QR code for Game Code SETUP1/i })).toBeVisible();

  // Player joins via Game Code under the retained global App Header.
  await page.goto("/player?code=SETUP1");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();
  await page.getByLabel("Your party nickname").fill("Journey Host-seat");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  // Host adds a second Player and starts In Progress (Missions assigned).
  await page.goto("/host");
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("Journey Host-seat")).toBeVisible();
  await fixture.click("Add Player");
  await expect(main.getByRole("heading", { level: 2, name: /Joined Players \(2\)/ })).toBeVisible();
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await main.getByRole("button", { name: "Start anyway" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  // Player missions: reveal Easy and submit; Accuse automatically resolves.
  await page.goto("/player?code=SETUP1");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });
  await expect(bottomNav.getByRole("button", { name: "Missions" })).toBeVisible();
  await expect(bottomNav.getByRole("button", { name: "Accuse" })).toBeVisible();
  await expect(bottomNav.getByRole("button", { name: "Reveal" })).toBeVisible();

  const easyCard = page.getByRole("article", { name: "Easy Mission" });
  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await easyCard.getByRole("button", { name: "Submit completion" }).click();
  await expect(easyCard).toContainText("Pending Host");

  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Make an Accusation" })).toBeVisible();
  const targetGroup = page.getByRole("group", { name: "1. Choose a suspect" });
  const missionGroup = page.getByRole("group", { name: "2. Choose the Mission" });
  const firstSuspect = targetGroup.getByRole("button").first();
  const suspectName = (await firstSuspect.innerText()).trim();
  await firstSuspect.click();
  await missionGroup.getByRole("radio").first().check();
  await page.getByRole("button", { name: new RegExp(`Accuse ${suspectName}`) }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();
  await expect(page.getByRole("status")).toContainText(/Correct catch|Wrong catch/);
  await expect(page.getByRole("region", { name: "My Accusations" }).getByRole("listitem")).toHaveCount(1);

  // Host Live Dashboard: approve Submission, Activity Log Host-only, end into Reveal.
  await page.goto("/host");
  await expect(page.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  const mainTabs = page.getByRole("tablist", { name: "Live Dashboard work areas" });
  await expect(mainTabs).toBeVisible();
  await expect(page.getByRole("region", { name: "Pending Submissions" })).toBeVisible();
  await mainTabs.getByRole("tab", { name: /^Log/ }).click();
  const activityLog = page.getByRole("region", { name: "Host-only Activity Log" });
  await expect(activityLog).toBeVisible();
  await expect(activityLog).toContainText(/Auto-resolved · (Caught|Missed)/);
  await expect(activityLog).toContainText("Journey Host-seat");
  await expect(activityLog.getByRole("button")).toHaveCount(0);
  await mainTabs.getByRole("tab", { name: /^Queue/ }).click();
  const approve = page.getByRole("button", { name: "Approve" }).first();
  await expect(approve).toBeVisible();
  await approve.click();
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);

  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "All Missions revealed" })).toBeVisible();
  await expect(page.getByText("Journey Mug").first()).toBeVisible();
  await page.getByRole("button", { name: "Show Results" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Prizes" })).toBeVisible();

  // Player Results: rankings without Host controls or Activity Log.
  await page.goto("/player?code=SETUP1");
  await expect(page.getByRole("heading", { level: 1, name: "Results" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(page.getByText("Journey Mug").first()).toBeVisible();
  await expect(page.getByRole("region", { name: "Host-only Activity Log" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Show Results" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Approve" })).toHaveCount(0);
});
