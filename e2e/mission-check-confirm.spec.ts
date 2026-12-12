import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Player Confirm / revoke Missions and Host unconfirmed start warning", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = fixtureControls(page);

  await page.goto("/host");
  await controls.click("Jump to Host Setup");
  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Confirm Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Confirm Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Confirm Cocoa");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();

  await page.goto("/player?code=SETUP1");
  await page.getByLabel("Your party nickname").fill("Confirm Alice");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  await page.goto("/host");
  await expect(main.getByText("Confirm Alice")).toBeVisible();
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await expect(main.getByText("Not confirmed yet")).toBeVisible();

  await page.goto("/player?code=SETUP1");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions are ready" })).toBeVisible();
  await page.getByRole("button", { name: "Confirm Missions" }).click();
  await expect(page.getByText("Missions confirmed. Waiting for the Host to start In Progress.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Revoke confirmation" })).toBeVisible();

  await page.goto("/host");
  await expect(main.getByText("Confirmed Missions")).toBeVisible();
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await expect(main.getByRole("button", { name: "Start anyway" })).toHaveCount(0);
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await main.getByRole("tab", { name: /Log/ }).click();
  await expect(main.getByText("Confirm Alice confirmed Missions")).toBeVisible();
  await expect(main.getByText("Host started In Progress", { exact: true })).toBeVisible();
});

test("Host start warns with unconfirmed Players after revoke", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = fixtureControls(page);

  await page.goto("/host");
  await controls.click("Jump to Host Setup");
  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Warn Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Warn Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Warn Cocoa");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await page.goto("/player?code=SETUP1");
  await page.getByLabel("Your party nickname").fill("Warn Bob");
  await page.getByRole("radio", { name: "Elf", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();

  await page.goto("/host");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();

  await page.goto("/player?code=SETUP1");
  await page.getByRole("button", { name: "Confirm Missions" }).click();
  await page.getByRole("button", { name: "Revoke confirmation" }).click();
  await expect(page.getByRole("button", { name: "Confirm Missions" })).toBeVisible();

  await page.goto("/host");
  await expect(main.getByText("Not confirmed yet")).toBeVisible();
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await expect(main.getByRole("alert")).toContainText("Warn Bob");
  await main.getByRole("button", { name: "Start anyway" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await main.getByRole("tab", { name: /Log/ }).click();
  await expect(main.getByText("Warn Bob revoked Mission confirmation")).toBeVisible();
  await expect(main.getByText(/Host started In Progress; not confirmed: Warn Bob/)).toBeVisible();
});
