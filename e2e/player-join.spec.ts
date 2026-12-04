import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

async function joinLobby(page: import("@playwright/test").Page, nickname = "Kevin Wu") {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill(nickname);
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
}

test("QR link joins with nickname and preset avatar into the Lobby under the global header", async ({ page }) => {
  await page.goto("/player?code=XMAS26");

  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Language" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "Join the party" })).toBeVisible();

  const steps = page.getByRole("list", { name: "Join progress" });
  await expect(steps.getByRole("listitem").filter({ hasText: "Join Game" })).toHaveAttribute("aria-current", "step");
  await expect(page.getByText("XMAS26", { exact: true })).toBeVisible();
  await expect(page.getByText("Code verified")).toBeVisible();

  const choices = page.getByRole("group", { name: "Choose your avatar" });
  await expect(choices.getByRole("radio")).toHaveCount(20);
  await expect(choices.getByRole("radio", { name: "Gift", exact: true })).toHaveCount(0);
  await expect(choices.locator("img")).toHaveCount(20);
  await expect
    .poll(() =>
      choices
        .locator("img")
        .evaluateAll((images) =>
          images.every((image) => image instanceof HTMLImageElement && image.complete && image.naturalWidth > 0)
        )
    )
    .toBe(true);

  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();

  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
  await expect(page.getByText("Connected to Game XMAS26")).toBeVisible();
  await expect(steps.getByRole("listitem").filter({ hasText: "Lobby (5)" })).toHaveAttribute("aria-current", "step");

  const roster = page.getByRole("list", { name: "Players here (5)" });
  await expect(roster.getByRole("listitem")).toHaveCount(5);
  const ownAvatar = roster.getByRole("listitem").filter({ hasText: "Kevin Wu" }).locator("img");
  await expect(ownAvatar).toHaveAttribute("src", /santa.*\.webp/);
  // Legacy holly is rendered as reindeer without replacing the existing seat.
  await expect(roster.getByRole("listitem").filter({ hasText: "Ruby Lin" }).locator("img")).toHaveAttribute(
    "src",
    /reindeer.*\.webp/
  );

  await expect(roster.getByRole("listitem").filter({ hasText: "Kevin Wu" })).toContainText("That's you");
  await expect(roster.getByRole("listitem").filter({ hasText: "Ruby Lin" })).toContainText("Seat open to reclaim");
});

test("only the global header stays pinned while the page header scrolls away", async ({ page }) => {
  await joinLobby(page);
  for (let i = 0; i < 12; i += 1) {
    await fixtureControls(page).click("Add Player");
  }
  await page.mouse.wheel(0, 2000);

  await expect(page.getByRole("banner")).toBeInViewport();
  await expect(page.getByRole("heading", { level: 1, name: "Join the party" })).not.toBeInViewport();
});

test("Game Code entry rejects an unknown code and recovers with a valid one", async ({ page }) => {
  await page.goto("/player");

  const code = page.getByLabel("Game Code");
  await code.fill("nope99");
  await expect(code).toHaveValue("NOPE99");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toHaveText("Game Code not found.");

  await code.fill("XMAS26");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Your party nickname")).toBeVisible();
  await expect(page).toHaveURL(/\/player\?code=XMAS26$/);
});

test("an In Progress Game is not joinable from a new device", async ({ page }) => {
  await page.goto("/player?code=LATE42");
  await expect(page.getByRole("alert")).toHaveText("Lobby is not open for this Game Code.");
  await expect(page.getByLabel("Game Code")).toBeVisible();
});

test("loading, busy, and error states follow the command result", async ({ page }) => {
  const fixture = fixtureControls(page);
  await page.goto("/player");

  await fixture.setOutcome("Game Code lookup", "hold");
  await page.getByLabel("Game Code").fill("XMAS26");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Checking Game Code…" })).toBeVisible();
  await fixture.releaseHeld();
  await expect(page.getByLabel("Your party nickname")).toBeVisible();

  await fixture.setOutcome("Join command", "hold");
  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("button", { name: "Joining the Lobby…" })).toBeDisabled();
  await fixture.releaseHeld();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
});

test("a failed join keeps the form and shows the error", async ({ page }) => {
  await page.goto("/player?code=XMAS26");
  await fixtureControls(page).setOutcome("Join command", "fail");
  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("button", { name: "Join the Lobby" }).click();

  await expect(page.getByRole("alert")).toContainText("simulated network failure");
  await expect(page.getByRole("button", { name: "Join the Lobby" })).toBeEnabled();
});

test("a failed Game Code lookup shows an error and retries the same code", async ({ page }) => {
  const fixture = fixtureControls(page);
  await page.goto("/player");

  await fixture.setOutcome("Game Code lookup", "fail");
  await page.getByLabel("Game Code").fill("XMAS26");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("alert")).toHaveText("Could not join right now. Try again.");

  await fixture.setOutcome("Game Code lookup", "succeed");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByLabel("Your party nickname")).toBeVisible();
});

test("switching Player in Lobby handles busy, error recovery, and joining as another Player", async ({ page }) => {
  const fixture = fixtureControls(page);
  await joinLobby(page, "Kevin Wu");

  await fixture.setOutcome("Join command", "fail");
  await page.getByRole("button", { name: "Not you? Join as another Player" }).click();
  await expect(page.getByRole("alert")).toContainText("simulated network failure");
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  await fixture.setOutcome("Join command", "hold");
  await page.getByRole("button", { name: "Not you? Join as another Player" }).click();
  await expect(page.getByRole("button", { name: "Not you? Join as another Player" })).toBeDisabled();
  await fixture.setOutcome("Join command", "succeed");
  await fixture.releaseHeld();

  await expect(page.getByLabel("Your party nickname")).toBeVisible();
  await page.getByLabel("Your party nickname").fill("Chloe Lin");
  await page.getByRole("radio", { name: "Penguin", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();

  const roster = page.getByRole("list", { name: "Players here (6)" });
  await expect(roster.getByRole("listitem").filter({ hasText: "Chloe Lin" })).toContainText("That's you");
  await expect(roster.getByRole("listitem").filter({ hasText: "Kevin Wu" })).toContainText("Joined");
});

test("removed and reissued seats in Lobby return to profile for rejoin or reclaim", async ({ page }) => {
  const fixture = fixtureControls(page);
  await joinLobby(page, "Kevin Wu");

  await fixture.click("Remove my seat");
  await expect(page.getByLabel("Your party nickname")).toBeVisible();

  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("radio", { name: "Penguin", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();

  await fixture.click("Reissue my seat");
  await expect(page.getByLabel("Your party nickname")).toBeVisible();

  await page.getByLabel("Your party nickname").fill("Kevin Wu");
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  const roster = page.getByRole("list", { name: "Players here (5)" });
  const ownRow = roster.getByRole("listitem").filter({ hasText: "Kevin Wu" });
  await expect(ownRow).toContainText("That's you");
  await expect(ownRow.locator("img")).toHaveAttribute("src", /penguin.*\.webp/);
});

test("losing a seat after the Game starts transitions to the not-joinable state", async ({ page }) => {
  const fixture = fixtureControls(page);
  await joinLobby(page, "Kevin Wu");
  await fixture.setPhase("InProgress");
  await expect(page.getByText("Your Missions", { exact: true })).toBeVisible();

  await fixture.click("Reissue my seat");
  await expect(page.getByRole("alert")).toHaveText("Lobby is not open for this Game Code.");
  await expect(page.getByLabel("Game Code")).toBeVisible();
});

test("a taken nickname is rejected while an open seat can be reclaimed", async ({ page }) => {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill("Mia Chen");
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("alert")).toContainText("Nickname is already taken");

  await page.getByLabel("Your party nickname").fill("Ruby Lin");
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  const roster = page.getByRole("list", { name: /Players here/ });
  await expect(roster.getByRole("listitem").filter({ hasText: "Ruby Lin" })).toContainText("That's you");
});

test("same-device reload rejoins the seat; a new device must join again", async ({ page }) => {
  await joinLobby(page);

  await page.reload();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
  await expect(
    page
      .getByRole("list", { name: /Players here/ })
      .getByRole("listitem")
      .filter({ hasText: "Kevin Wu" })
  ).toContainText("That's you");

  await fixtureControls(page).openAsNewDevice();
  await expect(page.getByLabel("Your party nickname")).toBeVisible();
});

test("an empty Lobby says nobody else has joined yet", async ({ page }) => {
  await joinLobby(page);
  await fixtureControls(page).click("Remove other Players");

  await expect(page.getByText("No one else yet. Ask friends to scan the Host's QR code.")).toBeVisible();
  await expect(page.getByRole("list", { name: "Players here (1)" }).getByRole("listitem")).toHaveCount(1);
});

test("the Lobby follows the Host starting the Game", async ({ page }) => {
  await joinLobby(page);
  await fixtureControls(page).setPhase("InProgress");

  await expect(page.getByText("Your Missions", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toHaveCount(0);
});

test("a seat survives reload after the Host starts the Game", async ({ page }) => {
  await joinLobby(page);
  await fixtureControls(page).setPhase("InProgress");
  await expect(page.getByText("Your Missions", { exact: true })).toBeVisible();

  await page.reload();
  await expect(page.getByText("Your Missions", { exact: true })).toBeVisible();
});

test("scoring rules use the configured Accusation Rewards and Limit", async ({ page }) => {
  await joinLobby(page);
  await page.getByRole("button", { name: "Show scoring rules" }).click();

  const rules = page.getByRole("region", { name: "Scoring & secrecy" });
  await expect(rules).toContainText("+5");
  await expect(rules).toContainText("−10 (limit 3 per Player)");
});

test.describe("Traditional Chinese", () => {
  test.use({ locale: "zh-TW" });

  test("joins and waits in the Lobby", async ({ page }) => {
    await page.goto("/player?code=XMAS26");
    await expect(page.getByRole("heading", { level: 1, name: "加入派對" })).toBeVisible();

    await page.getByLabel("你的派對暱稱").fill("聖誕小精靈 Kevin");
    await page.getByRole("radio", { name: "企鵝", exact: true }).check();
    await page.getByRole("button", { name: "進入 Lobby" }).click();

    await expect(page.getByRole("heading", { name: "等待 Host 開始 Game" })).toBeVisible();
    await expect(
      page
        .getByRole("list", { name: "目前在場 Players（5）" })
        .getByRole("listitem")
        .filter({ hasText: "聖誕小精靈 Kevin" })
    ).toContainText("就是你");
  });

  test("shows invalid-code, checking, busy, empty Lobby, and rejoin states", async ({ page }) => {
    const fixture = fixtureControls(page);
    await page.goto("/player");

    await page.getByLabel("Game Code").fill("NOPE99");
    await page.getByRole("button", { name: "繼續" }).click();
    await expect(page.getByRole("alert")).toHaveText("找不到這個 Game Code。");

    await fixture.setOutcome("Game Code lookup", "hold");
    await page.getByLabel("Game Code").fill("XMAS26");
    await page.getByRole("button", { name: "繼續" }).click();
    await expect(page.getByRole("status").filter({ hasText: "正在確認 Game Code…" })).toBeVisible();
    await fixture.setOutcome("Game Code lookup", "succeed");
    await fixture.releaseHeld();

    await fixture.setOutcome("Join command", "hold");
    await page.getByLabel("你的派對暱稱").fill("Kevin Wu");
    await page.getByRole("button", { name: "進入 Lobby" }).click();
    await expect(page.getByRole("button", { name: "正在進入 Lobby…" })).toBeDisabled();
    await fixture.releaseHeld();
    await expect(page.getByRole("heading", { name: "等待 Host 開始 Game" })).toBeVisible();

    await fixture.click("Remove other Players");
    await expect(page.getByText("還沒有其他人。請朋友掃描 Host 的 QR Code 加入。")).toBeVisible();

    await page.reload();
    await expect(
      page.getByRole("list", { name: "目前在場 Players（1）" }).getByRole("listitem").filter({ hasText: "Kevin Wu" })
    ).toContainText("就是你");
  });

  test("switching language in the global header updates the page", async ({ page }) => {
    await page.goto("/player?code=XMAS26");
    await page.getByRole("banner").getByRole("button", { name: "語言" }).click();
    await page.getByRole("option", { name: "English" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Join the party" })).toBeVisible();
  });
});

test("avatar choices avoid native highlighting and show one selected border", async ({ page }) => {
  await page.goto("/player?code=XMAS26");
  const choice = page.getByRole("radio", { name: "Penguin", exact: true });
  await choice.tap();
  await expect(choice).toBeChecked();
  const circle = choice.locator("..");
  await expect.soft(circle).toHaveCSS("box-shadow", "none");
  await expect.soft(circle).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
  await expect.soft(circle).toHaveCSS("user-select", "none");
  await expect(circle).toHaveCSS("border-top-width", "3px");
  await expect(circle.locator("img")).toHaveAttribute("draggable", "false");
});
