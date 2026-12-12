import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Host Reassign updates Player Missions, clears Confirm, and logs", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = fixtureControls(page);

  await page.goto("/host");
  await controls.click("Jump to Host Setup");
  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Reassign Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Reassign Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Reassign Cocoa");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Invite Players" })).toBeVisible();

  await page.goto("/player?code=SETUP1");
  await page.getByLabel("Your party nickname").fill("Reassign Alice");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  await page.goto("/host");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await expect(main.getByText("Reassigns left: 3 / 3")).toBeVisible();

  await page.goto("/player?code=SETUP1");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions are ready" })).toBeVisible();
  const firstMissionText = (await page.locator("main li p").first().textContent())?.trim() ?? "";
  expect(firstMissionText.length).toBeGreaterThan(0);
  await page.getByRole("button", { name: "Confirm Missions" }).click();
  await expect(page.getByText("Missions confirmed. Waiting for the Host to start In Progress.")).toBeVisible();

  await page.goto("/host");
  await expect(main.getByText("Confirmed Missions")).toBeVisible();
  const reassignButton = main.getByRole("button", { name: /Reassign .* Mission for Reassign Alice/ }).first();
  await reassignButton.click();
  await expect(main.getByText("Reassigns left: 2 / 3")).toBeVisible();
  await expect(main.getByText("Not confirmed yet")).toBeVisible();

  await page.goto("/player?code=SETUP1");
  await expect(page.getByRole("button", { name: "Confirm Missions" })).toBeVisible();
  await expect(page.getByText(firstMissionText)).toHaveCount(0);

  await page.goto("/host");
  await main.getByRole("button", { name: "Start In Progress" }).click();
  await main.getByRole("button", { name: "Start anyway" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
  await main.getByRole("tab", { name: /Log/ }).click();
  await expect(main.getByText("Host reassigned a Mission for Reassign Alice")).toBeVisible();
});

test("Host Reassign fails clearly when the Mission Bank pool is exhausted", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = fixtureControls(page);

  await page.goto("/host");
  await controls.click("Jump to Host Setup");
  await controls.setExactMissionBank(true);
  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Pool Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Pool Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Pool Cocoa");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await page.goto("/player?code=SETUP1");
  await page.getByLabel("Your party nickname").fill("Pool Cara");
  await page.getByRole("radio", { name: "Reindeer", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();

  await page.goto("/host");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();
  await main
    .getByRole("button", { name: /Reassign .* Mission for Pool Cara/ })
    .first()
    .click();
  await expect(main.getByRole("alert")).toContainText(
    "No eligible replacement Mission of that Difficulty remains in the Mission Bank"
  );
});

test("Host Reassign is capped at three per Player", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const controls = fixtureControls(page);

  await page.goto("/host");
  await controls.click("Jump to Host Setup");
  const main = page.getByRole("main");
  await main.getByRole("group", { name: "Prize — rank 1" }).getByLabel("Prize name").fill("Cap Mug");
  await main.getByRole("group", { name: "Prize — rank 2" }).getByLabel("Prize name").fill("Cap Candle");
  await main.getByRole("group", { name: "Prize — rank 3" }).getByLabel("Prize name").fill("Cap Cocoa");
  await main.getByRole("button", { name: "Open Lobby and generate QR" }).click();

  await page.goto("/player?code=SETUP1");
  await page.getByLabel("Your party nickname").fill("Cap Bob");
  await page.getByRole("radio", { name: "Elf", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();

  await page.goto("/host");
  await main.getByRole("button", { name: "Assign Missions" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "Review assigned Missions" })).toBeVisible();

  for (const remaining of ["2 / 3", "1 / 3", "0 / 3"]) {
    await main
      .getByRole("button", { name: /Reassign .* Mission for Cap Bob/ })
      .first()
      .click();
    await expect(main.getByText(`Reassigns left: ${remaining}`)).toBeVisible();
  }

  await expect(main.getByRole("button", { name: /Reassign .* Mission for Cap Bob/ }).first()).toBeDisabled();
});
