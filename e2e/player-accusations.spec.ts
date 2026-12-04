import type { Locator, Page } from "@playwright/test";
import { expect, fixtureControls, test } from "./support";

const SELF_EASY_EN = "Get another Player to hand you a drink or snack without directly asking for it.";
const SELF_HARD_EN =
  "Get two Players standing near the tree to say 'Merry Christmas' at the exact same moment while taking a group photo.";
const MIA_EASY_EN = "Start a spontaneous toast that at least three Players join.";
const MIA_MEDIUM_EN = "Convince someone to swap seats with you without saying you want their spot.";
const MIA_HARD_EN = "Hide a green sticker under a table coaster without anyone noticing.";
const MIA_EASY_ZH = "自然發起一次舉杯慶祝，讓至少三位 Player 跟著一起碰杯。";
const SELF_EASY_ZH = "在不直接開口要求的情況下，讓另一位 Player 主動遞給你一杯飲料或一份點心。";

async function expectClearsBottomNav(page: Page, lastElement: Locator, bottomNav: Locator) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const lastBox = await lastElement.boundingBox();
  const bottomNavBox = await bottomNav.boundingBox();
  expect(lastBox).not.toBeNull();
  expect(bottomNavBox).not.toBeNull();
  expect(lastBox!.y + lastBox!.height).toBeLessThanOrEqual(bottomNavBox!.y);
}

test.use({ locale: "en-US" });

async function openAccuseScreen(page: Page, nickname = "Kevin Wu") {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill(nickname);
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
  await fixtureControls(page).setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();

  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });
  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Make an Accusation" })).toBeVisible();
}

test("enters Accuse from bottom nav, shows configured rewards without mock amounts, filters Catalog, and never discloses holders", async ({
  page,
}) => {
  await openAccuseScreen(page);

  // Configured rewards (+5 / -10) and limit (3 / 3), never Stitch mock +100 / -50.
  await expect(page.getByText("Correct +5 pt · Wrong −10 pt")).toBeVisible();
  await expect(page.getByText("3 / 3")).toBeVisible();
  await expect(page.getByText("+100")).toHaveCount(0);
  await expect(page.getByText("-50")).toHaveCount(0);

  // Suspect list contains other Players but never self.
  const targetGroup = page.getByRole("group", { name: "1. Choose a suspect" });
  await expect(targetGroup.getByRole("button", { name: "Mia Chen" })).toBeVisible();
  await expect(targetGroup.getByRole("button", { name: "Eric Tsai" })).toBeVisible();
  await expect(targetGroup.getByRole("button", { name: "Kevin Wu" })).toHaveCount(0);

  // Missing selections keep CTA disabled.
  await expect(page.getByRole("button", { name: "Review & Accuse" })).toBeDisabled();

  await targetGroup.getByRole("button", { name: "Mia Chen" }).click();
  await expect(page.getByRole("button", { name: "Accuse Mia Chen" })).toBeDisabled();

  // Searchable Mission Catalog without disclosing holder assignments.
  const missionGroup = page.getByRole("group", { name: "2. Choose the Mission" });
  const searchBox = missionGroup.getByRole("searchbox");
  await searchBox.fill("spontaneous toast");
  await expect(missionGroup.getByRole("radio", { name: MIA_EASY_EN })).toBeVisible();
  await expect(missionGroup.getByRole("radio", { name: SELF_EASY_EN })).toHaveCount(0);
  await expect(missionGroup).not.toContainText("Mia Chen");
  await expect(missionGroup).not.toContainText("Kevin Wu");

  await searchBox.fill("nonexistent mission text");
  await expect(missionGroup.getByText("No Catalog text matches that search.")).toBeVisible();

  await searchBox.fill("");
  const missionChoice = missionGroup.getByRole("radio", { name: MIA_EASY_EN });
  await missionChoice.check();
  await expect(page.getByRole("button", { name: "Accuse Mia Chen" })).toBeEnabled();

  // Suspect and Mission options suppress mobile tap highlight and text selection.
  const miaButton = targetGroup.getByRole("button", { name: "Mia Chen" });
  const missionCard = missionChoice.locator("..");
  await expect(miaButton).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
  await expect(miaButton).toHaveCSS("user-select", "none");
  await expect(missionCard).toHaveCSS("-webkit-tap-highlight-color", "rgba(0, 0, 0, 0)");
  await expect(missionCard).toHaveCSS("user-select", "none");
});

test("confirmation dialog shows configured summary, cancels cleanly without consuming a chance, and supports keyboard/focus", async ({
  page,
}) => {
  await openAccuseScreen(page);

  await page.getByRole("group", { name: "1. Choose a suspect" }).getByRole("button", { name: "Mia Chen" }).click();
  await page.getByRole("group", { name: "2. Choose the Mission" }).getByRole("radio", { name: MIA_EASY_EN }).check();

  const triggerButton = page.getByRole("button", { name: "Accuse Mia Chen" });
  await triggerButton.click();

  const dialog = page.getByRole("dialog", { name: "Confirm Accusation" });
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Mia Chen");
  await expect(dialog).toContainText(MIA_EASY_EN);
  await expect(dialog).toContainText("+5 pt");
  await expect(dialog).toContainText("−10 pt");
  await expect(dialog).toContainText("3 / 3");
  await expect(dialog).not.toContainText("+100");
  await expect(dialog).not.toContainText("-50");

  // Focus starts inside the dialog on Cancel; Escape closes and restores focus to trigger.
  const cancelButton = dialog.getByRole("button", { name: "Cancel" });
  const confirmButton = dialog.getByRole("button", { name: "Confirm Accusation" });
  await expect(cancelButton).toBeFocused();

  await page.keyboard.press("Tab");
  await expect(confirmButton).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(cancelButton).toBeFocused();

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(triggerButton).toBeFocused();
  await expect(page.getByText("3 / 3")).toBeVisible();

  // Clicking Cancel sends no command and consumes no chance.
  await triggerButton.click();
  await expect(dialog).toBeVisible();
  await cancelButton.click();
  await expect(dialog).toHaveCount(0);
  await expect(triggerButton).toBeFocused();
  await expect(page.getByText("3 / 3")).toBeVisible();
  await expect(page.getByText("Score 0 pt")).toBeVisible();
  await expect(page.getByText("You haven't made any Accusations yet.")).toBeVisible();
});

test("confirmation resolves successful and failed catches automatically and updates history on the same screen", async ({
  page,
}) => {
  await openAccuseScreen(page);

  const targetGroup = page.getByRole("group", { name: "1. Choose a suspect" });
  const missionGroup = page.getByRole("group", { name: "2. Choose the Mission" });

  // 1. Successful catch: Mia Chen holds MIA_EASY_EN -> +5 pt.
  await targetGroup.getByRole("button", { name: "Mia Chen" }).click();
  await missionGroup.getByRole("radio", { name: MIA_EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();

  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("status")).toContainText("Correct catch");
  await expect(page.getByRole("status")).toContainText("+5 pt");
  await expect(page.getByText("Score 5 pt")).toBeVisible();
  await expect(page.getByText("2 / 3")).toBeVisible();

  const historyList = page.getByRole("region", { name: "My Accusations" });
  await expect(historyList).toContainText("Mia Chen");
  await expect(historyList).toContainText(MIA_EASY_EN);
  await expect(historyList).toContainText("+5 pt");

  // 2. Failed catch: Mia Chen does NOT hold SELF_EASY_EN -> -10 pt.
  await targetGroup.getByRole("button", { name: "Mia Chen" }).click();
  await missionGroup.getByRole("radio", { name: SELF_EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();

  await expect(page.getByRole("status")).toContainText("Wrong catch");
  await expect(page.getByRole("status")).toContainText("−10 pt");
  await expect(page.getByText("Score -5 pt")).toBeVisible();
  await expect(page.getByText("1 / 3")).toBeVisible();

  const historyItems = historyList.getByRole("listitem");
  await expect(historyItems).toHaveCount(2);
  // Newest first.
  await expect(historyItems.nth(0)).toContainText(SELF_EASY_EN);
  await expect(historyItems.nth(0)).toContainText("−10 pt");
  await expect(historyItems.nth(1)).toContainText(MIA_EASY_EN);
  await expect(historyItems.nth(1)).toContainText("+5 pt");
});

test("handles busy, command errors, exhausted limit, no eligible targets, and pause without false success", async ({
  page,
}) => {
  await openAccuseScreen(page);
  const fixture = fixtureControls(page);

  const targetGroup = page.getByRole("group", { name: "1. Choose a suspect" });
  const missionGroup = page.getByRole("group", { name: "2. Choose the Mission" });

  // Command error preserves selection and does not consume a chance.
  await fixture.setOutcome("Accusation command", "fail");
  await targetGroup.getByRole("button", { name: "Mia Chen" }).click();
  await missionGroup.getByRole("radio", { name: MIA_EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();

  await expect(page.getByRole("alert")).toContainText("simulated network failure");
  await expect(page.getByText("3 / 3")).toBeVisible();
  await expect(page.getByText("Score 0 pt")).toBeVisible();
  await expect(page.getByRole("button", { name: "Accuse Mia Chen" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Accuse Mia Chen" })).toBeFocused();

  // Pause keeps context (including open dialog) while preventing submission.
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  const dialog = page.getByRole("dialog", { name: "Confirm Accusation" });
  await expect(dialog).toBeVisible();

  await fixture.setPaused(true);
  await expect(dialog).toBeVisible();
  await expect(dialog).toContainText("Host paused the Game");
  await expect(dialog.getByRole("button", { name: "Confirm Accusation" })).toBeDisabled();

  await fixture.setPaused(false);
  await expect(dialog.getByRole("button", { name: "Confirm Accusation" })).toBeEnabled();

  // Busy (held) disables actions without claiming success until released.
  await fixture.setOutcome("Accusation command", "hold");
  await dialog.getByRole("button", { name: "Confirm Accusation" }).click();
  await expect(dialog.getByRole("button", { name: "Sending Accusation…" })).toBeDisabled();
  await expect(dialog.getByRole("button", { name: "Cancel" })).toBeDisabled();
  await expect(dialog).toContainText("3 / 3");

  await fixture.setOutcome("Accusation command", "succeed");
  await fixture.releaseHeld();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByText("2 / 3")).toBeVisible();

  // Exhaust remaining 2 Accusations.
  await targetGroup.getByRole("button", { name: "Mia Chen" }).click();
  await missionGroup.getByRole("radio", { name: MIA_MEDIUM_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();
  await expect(page.getByText("1 / 3")).toBeVisible();

  await targetGroup.getByRole("button", { name: "Mia Chen" }).click();
  await missionGroup.getByRole("radio", { name: MIA_HARD_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();

  await expect(page.getByText("0 / 3")).toBeVisible();
  await expect(page.getByText("You have used all Accusations for this Game.")).toBeVisible();
  await expect(page.getByRole("group", { name: "1. Choose a suspect" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "My Accusations" }).getByRole("listitem")).toHaveCount(3);
});

test("shows empty state when no eligible targets exist", async ({ page }) => {
  await openAccuseScreen(page);
  await fixtureControls(page).click("Remove other Players");
  await expect(page.getByText("No other Players to accuse yet.")).toBeVisible();
  await expect(page.getByRole("group", { name: "1. Choose a suspect" })).toHaveCount(0);
});

test("closes open confirmation dialog on authoritative phase change and preserves validation on in-flight phase race", async ({
  page,
}) => {
  await openAccuseScreen(page);
  const fixture = fixtureControls(page);

  await page.getByRole("group", { name: "1. Choose a suspect" }).getByRole("button", { name: "Mia Chen" }).click();
  await page.getByRole("group", { name: "2. Choose the Mission" }).getByRole("radio", { name: MIA_EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await expect(page.getByRole("dialog", { name: "Confirm Accusation" })).toBeVisible();

  // Authoritative phase change closes dialog and switches to Reveal.
  await fixture.setPhase("Reveal");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Secret Mission Reveal" })).toBeVisible();

  // Phase-change race while command is in-flight: domain rejects and Score stays 0.
  await fixture.setPhase("InProgress");
  await page.getByRole("navigation", { name: "Player navigation" }).getByRole("button", { name: "Accuse" }).click();
  await page.getByRole("group", { name: "1. Choose a suspect" }).getByRole("button", { name: "Mia Chen" }).click();
  await page.getByRole("group", { name: "2. Choose the Mission" }).getByRole("radio", { name: MIA_EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();

  await fixture.setOutcome("Accusation command", "hold");
  const raceDialog = page.getByRole("dialog", { name: "Confirm Accusation" });
  await raceDialog.getByRole("button", { name: "Confirm Accusation" }).click();
  await expect(raceDialog.getByRole("button", { name: "Sending Accusation…" })).toBeDisabled();

  await fixture.setPhase("Results");
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
  await fixture.setOutcome("Accusation command", "succeed");
  await fixture.releaseHeld();

  // Returning to InProgress confirms the raced Accusation was rejected (still 3 / 3 and 0 pt).
  await fixture.setPhase("InProgress");
  await expect(page.getByText("Score 0 pt")).toBeVisible();
  await page.getByRole("navigation", { name: "Player navigation" }).getByRole("button", { name: "Accuse" }).click();
  await expect(page.getByText("3 / 3")).toBeVisible();
});

test("Accuse Mission picker hides pending, Host-approved, and voided Catalog texts without disclosing holders", async ({
  page,
}) => {
  await openAccuseScreen(page);
  const fixture = fixtureControls(page);
  const missionGroup = page.getByRole("group", { name: "2. Choose the Mission" });
  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });

  await expect(missionGroup.getByRole("radio", { name: SELF_EASY_EN })).toBeVisible();
  await expect(missionGroup.getByRole("radio", { name: SELF_HARD_EN })).toBeVisible();
  await expect(missionGroup.getByRole("radio", { name: MIA_EASY_EN })).toBeVisible();
  await expect(missionGroup).not.toContainText("Mia Chen");
  await expect(missionGroup).not.toContainText("Kevin Wu");

  // Pending Submission temporarily closes the Catalog text; Host reject reopens it.
  await bottomNav.getByRole("button", { name: "Missions" }).click();
  const easyCard = page.getByRole("article", { name: "Easy Mission" });
  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await easyCard.getByRole("button", { name: "Submit completion" }).click();
  await expect(easyCard).toContainText("Pending Host");
  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(missionGroup.getByRole("radio", { name: SELF_EASY_EN })).toHaveCount(0);
  await expect(missionGroup.getByRole("radio", { name: MIA_EASY_EN })).toBeVisible();

  await fixture.click("Reject pending Submission");
  await expect(missionGroup.getByRole("radio", { name: SELF_EASY_EN })).toBeVisible();

  // Mixed states: Easy approved (closed), Hard voided (closed); Medium rejected stays open.
  await fixture.click("Mixed Mission states");
  await expect(missionGroup.getByRole("radio", { name: SELF_EASY_EN })).toHaveCount(0);
  await expect(missionGroup.getByRole("radio", { name: SELF_HARD_EN })).toHaveCount(0);
  await expect(missionGroup.getByRole("radio", { name: MIA_EASY_EN })).toBeVisible();
  await expect(missionGroup).not.toContainText("Mia Chen");
  await expect(missionGroup).not.toContainText("Kevin Wu");

  // Successful catch voids Mia's Easy — picker drops that text; history can still name it later.
  await page.getByRole("group", { name: "1. Choose a suspect" }).getByRole("button", { name: "Mia Chen" }).click();
  await missionGroup.getByRole("radio", { name: MIA_EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();
  await expect(page.getByRole("status")).toContainText("Correct catch");
  await expect(missionGroup.getByRole("radio", { name: MIA_EASY_EN })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "My Accusations" })).toContainText(MIA_EASY_EN);
});

test.describe("Traditional Chinese", () => {
  test.use({ locale: "zh-TW" });

  test("renders Traditional Chinese Accusation flow cleanly on mobile without overflow or bottom-nav overlap", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/player?code=XMAS26");
    await page.getByLabel("你的派對暱稱").fill("聖誕小精靈 Kevin");
    await page.getByRole("radio", { name: "聖誕老人", exact: true }).check();
    await page.getByRole("button", { name: "進入 Lobby" }).click();
    await expect(page.getByRole("heading", { name: "等待 Host 開始 Game" })).toBeVisible();

    await fixtureControls(page).setPhase("InProgress");
    const bottomNav = page.getByRole("navigation", { name: "玩家導覽列" });
    await bottomNav.getByRole("button", { name: "指控玩家" }).click();

    await expect(page.getByRole("heading", { level: 1, name: "指認他人秘密任務" })).toBeVisible();
    await expect(page.getByText("指對 +5 pt・指錯 −10 pt")).toBeVisible();
    await expect(page.getByText("3 / 3")).toBeVisible();

    await page.getByRole("group", { name: "1. 選擇懷疑對象" }).getByRole("button", { name: "Mia Chen" }).click();
    await page
      .getByRole("group", { name: "2. 你認為他／她正在執行的任務" })
      .getByRole("radio", { name: MIA_EASY_ZH })
      .check();
    await page.getByRole("button", { name: "送出指控（對象：Mia Chen）" }).click();

    const dialog = page.getByRole("dialog", { name: "確認提出指控" });
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText("Mia Chen");
    await expect(dialog).toContainText(MIA_EASY_ZH);
    await expect(dialog).toContainText("+5 pt");
    await expect(dialog).toContainText("−10 pt");
    await expect(dialog).toContainText("3 / 3");
    await dialog.getByRole("button", { name: "確認送出指控" }).click();

    await expect(page.getByRole("status")).toContainText("抓對了");
    await expect(page.getByRole("status")).toContainText("+5 pt");
    await expect(page.getByText("2 / 3")).toBeVisible();

    // Also verify failed catch in zh-TW.
    await page.getByRole("group", { name: "1. 選擇懷疑對象" }).getByRole("button", { name: "Mia Chen" }).click();
    await page
      .getByRole("group", { name: "2. 你認為他／她正在執行的任務" })
      .getByRole("radio", { name: SELF_EASY_ZH })
      .check();
    await page.getByRole("button", { name: "送出指控（對象：Mia Chen）" }).click();
    await page.getByRole("dialog", { name: "確認提出指控" }).getByRole("button", { name: "確認送出指控" }).click();

    await expect(page.getByRole("status")).toContainText("抓錯了");
    await expect(page.getByRole("status")).toContainText("−10 pt");

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    const historyRegion = page.getByRole("region", { name: "我的指控紀錄" });
    await expectClearsBottomNav(page, historyRegion, bottomNav);
  });
});
