import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Host Setup preserves Accusation Rewards, Limit, and Prizes, then opens Lobby with Game Code and QR", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.click("Jump to Host Setup");
  await expect(page).toHaveURL(/\/host$/);

  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();
  await expect(main.getByText("Step 1 / 2")).toBeVisible();
  await expect(main.getByText("10 / 20 / 30")).toBeVisible();
  await expect(main.getByText("Accusation success Reward")).toBeVisible();
  await expect(main.getByText("Accusation failure Reward")).toBeVisible();
  await expect(main.getByText("Accusation Limit per Player")).toBeVisible();

  // Adjust rewards away from defaults, then fill required Prizes.
  await main.getByRole("button", { name: "Increase Accusation success Reward" }).click();
  await main.getByRole("button", { name: "Decrease Accusation failure Reward" }).click();
  await main.getByRole("button", { name: "Increase Accusation Limit per Player" }).click();

  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("First Sip Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Evergreen Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Cocoa Tin");

  // Scrolling keeps the global App Header sticky while the page-local Setup header scrolls away.
  await page.mouse.wheel(0, 900);
  await expect(header).toBeInViewport();
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).not.toBeInViewport();
  await expect(main.getByRole("button", { name: "Open Lobby and generate QR" })).toBeInViewport();

  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("SETUP1", { exact: true })).toBeVisible();
  await expect(main.getByRole("img", { name: /QR code for Game Code SETUP1/i })).toBeVisible();
  await expect(main.getByText(/\+6 \/ −9 \(limit 4\)/)).toBeVisible();
  await expect(main.getByRole("button", { name: /Mission Bank|Broadcast/i })).toHaveCount(0);
  await expect(main.getByRole("button", { name: "Assign Missions" })).toBeDisabled();
  await expect(main).toContainText("Need at least one Player before assigning Missions.");
});

test("Host Lobby shows joined Players, roster controls, and starts the Game into In Progress", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.click("Jump to Host Lobby");

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("XMAS26", { exact: true })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: /Joined Players \(4\)/ })).toBeVisible();
  await expect(main.getByText("Mia Chen")).toBeVisible();
  await expect(main.getByText("Ruby Lin")).toBeVisible();

  await main.getByRole("button", { name: "Manage roster" }).click();
  await expect(main.getByRole("button", { name: "Re-issue access" }).first()).toBeVisible();
  await expect(main.getByRole("button", { name: "Remove" }).first()).toBeVisible();
  await main.getByRole("button", { name: "Done" }).click();

  // Empty Lobby state via fixture control.
  await controls.click("Remove other Players");
  await expect(main.getByRole("heading", { level: 2, name: /Joined Players \(0\)/ })).toBeVisible();
  await expect(main).toContainText("Lobby is empty or waiting for Players.");
  await expect(main.getByRole("button", { name: "Assign Missions" })).toBeDisabled();

  await controls.click("Add Player");
  await expect(main.getByRole("heading", { level: 2, name: /Joined Players \(1\)/ })).toBeVisible();
  await expect(main.getByRole("button", { name: "Assign Missions" })).toBeEnabled();

  await controls.setOutcome("Host dashboard command", "hold");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("button", { name: "Assigning Missions…" })).toBeDisabled();
  await controls.releaseHeld();

  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: /Mission holders/ })).toBeVisible();

  await controls.setOutcome("Host dashboard command", "succeed");
  await expect(main.getByText("Not confirmed yet").first()).toBeVisible();
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await expect(main.getByRole("alert")).toContainText("not Confirm Missions");
  await main.getByRole("button", { name: "Start anyway" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await main.getByRole("tab", { name: /Log/ }).click();
  await expect(main.getByText("Host assigned Missions")).toBeVisible();
  await expect(main.getByText(/Host started In Progress/)).toBeVisible();
});

test("Host Setup and Lobby render in Traditional Chinese without horizontal overflow on mobile and desktop", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.click("Jump to Host Setup");

  const header = page.getByRole("banner");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "建立秘密任務遊戲" })).toBeVisible();
  await expect(main.getByText("步驟 1 / 2")).toBeVisible();

  let overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await page.setViewportSize({ width: 1280, height: 800 });
  overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await page.setViewportSize({ width: 390, height: 844 });
  await controls.click("Jump to Host Lobby");
  await expect(main.getByRole("heading", { level: 1, name: "邀請玩家加入" })).toBeVisible();
  await expect(main.getByText("等待玩家加入")).toBeVisible();
  await expect(main.getByRole("button", { name: /Mission Bank|任務庫|廣播|Broadcast/i })).toHaveCount(0);

  overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await page.setViewportSize({ width: 1280, height: 800 });
  overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await expect(main.getByText("XMAS26", { exact: true })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: /已凍結的場次規則/ })).toBeVisible();
});

test("Host Setup command busy and failure recover without leaving Setup", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.click("Jump to Host Setup");

  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Cocoa");

  await controls.setOutcome("Host dashboard command", "hold");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();
  await expect(main.getByRole("button", { name: "Opening Lobby…" })).toBeDisabled();
  await controls.releaseHeld();
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();

  await controls.click("Jump to Host Setup");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Cocoa");

  await controls.setOutcome("Host dashboard command", "fail");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  await controls.setOutcome("Host dashboard command", "succeed");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
});

test("Host creates a Game from scratch through Setup, Lobby, In Progress, Reveal with Prize override, and Results", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.click("Jump to Host Create");

  const main = page.getByRole("main");
  await expect(main.getByRole("button", { name: "Create Game" })).toBeVisible();

  // Hold Create Game to verify busy state and single in-flight command.
  await controls.setOutcome("Host dashboard command", "hold");
  await main.getByRole("button", { name: "Create Game" }).click();
  await expect(main.getByRole("button", { name: "Creating Game…" })).toBeDisabled();
  await expect(page.getByRole("complementary", { name: "Fixture controls" })).toContainText("1 held");
  await controls.releaseHeld();
  await controls.setOutcome("Host dashboard command", "succeed");

  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  await main.getByRole("button", { name: "Increase Accusation success Reward" }).click();
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Golden Star");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Description (optional)").fill("Top prize");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Silver Bell");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Pine Cone");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();
  await expect(main.getByText("SETUP1", { exact: true })).toBeVisible();
  await expect(main.getByRole("img", { name: /QR code for Game Code SETUP1/i })).toBeVisible();
  await expect(main.getByText(/\+6 \/ −10 \(limit 3\)/)).toBeVisible();

  await controls.click("Add Player");
  await controls.click("Add Player");
  await expect(main.getByRole("heading", { level: 2, name: /Joined Players \(2\)/ })).toBeVisible();

  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await main.getByRole("button", { name: "Start anyway" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();

  const bottomBar = page.getByRole("region", { name: "Host Game controls" });
  await bottomBar.getByRole("button", { name: "End & Reveal" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Secret Mission Reveal" })).toBeVisible();

  // Override Prize recipients (swap rank 1 and rank 2).
  const rank1Select = main.getByLabel(/Rank 1 — Golden Star/);
  const rank2Select = main.getByLabel(/Rank 2 — Silver Bell/);
  await rank1Select.selectOption({ label: "Holly Lee" });
  await rank2Select.selectOption({ label: "Noel Wang" });

  await main.getByRole("button", { name: "Show Results" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Final Results" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Final Score leaderboard" })).toBeVisible();
  await expect(main.getByRole("heading", { name: "Prizes" })).toBeVisible();
  await expect(main.getByText("Golden Star").first()).toBeVisible();
  await expect(main.getByText("Top prize").first()).toBeVisible();
  await expect(main.getByText("Holly Lee").first()).toBeVisible();
});

test("Host Create Game and Start Game recover cleanly from command failures", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.click("Jump to Host Create");

  const main = page.getByRole("main");
  await controls.setOutcome("Host dashboard command", "fail");
  await main.getByRole("button", { name: "Create Game" }).click();
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(main.getByRole("button", { name: "Create Game" })).toBeEnabled();

  await controls.setOutcome("Host dashboard command", "succeed");
  await main.getByRole("button", { name: "Create Game" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Create the secret-mission Game" })).toBeVisible();

  await controls.click("Jump to Host Lobby");
  await controls.setOutcome("Host dashboard command", "fail");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();

  await controls.setOutcome("Host dashboard command", "succeed");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await main.getByRole("button", { name: "Start anyway" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
});
