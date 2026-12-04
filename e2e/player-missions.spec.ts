import type { Locator, Page } from "@playwright/test";
import { expect, fixtureControls, test } from "./support";

async function expectClearsBottomNav(page: Page, lastCard: Locator, bottomNav: Locator) {
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const lastCardBox = await lastCard.boundingBox();
  const bottomNavBox = await bottomNav.boundingBox();
  expect(lastCardBox).not.toBeNull();
  expect(bottomNavBox).not.toBeNull();
  expect(lastCardBox!.y + lastCardBox!.height).toBeLessThanOrEqual(bottomNavBox!.y);
}

const EASY_EN = "Get another Player to hand you a drink or snack without directly asking for it.";
const MEDIUM_EN =
  "Casually weave three holiday movie titles into normal party conversation with two different Players in one round without anyone questioning why you mentioned them.";
const HARD_EN =
  "Get two Players standing near the tree to say 'Merry Christmas' at the exact same moment while taking a group photo.";
const MEDIUM_ZH =
  "在同一輪派對自然對話中，分別對兩位不同的 Player 巧妙帶入三部聖誕節經典電影的片名，且不能被任何人起疑或反問你為什麼一直提到電影。";

test.use({ locale: "en-US" });

async function startInProgress(page: Page, nickname = "Kevin Wu") {
  await page.goto("/player?code=XMAS26");
  await page.getByLabel("Your party nickname").fill(nickname);
  await page.getByRole("radio", { name: "Santa", exact: true }).check();
  await page.getByRole("button", { name: "Join the Lobby" }).click();
  await expect(page.getByRole("heading", { name: "Waiting for the Host to start" })).toBeVisible();
  await fixtureControls(page).setPhase("InProgress");
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
}

test("shows three independently concealed Mission cards with visible Difficulty, points, and state under the global header", async ({
  page,
}) => {
  await startInProgress(page);

  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Language" })).toBeVisible();
  await expect(page.getByText("Kevin Wu", { exact: true })).toBeVisible();
  await expect(page.getByText("Score 0 pt")).toBeVisible();
  await expect(page.getByText("0 / 3 approved")).toBeVisible();

  const easyCard = page.getByRole("article", { name: "Easy Mission" });
  const mediumCard = page.getByRole("article", { name: "Medium Mission" });
  const hardCard = page.getByRole("article", { name: "Hard Mission" });

  await expect(easyCard).toContainText("Easy");
  await expect(easyCard).toContainText("+10 pt");
  await expect(easyCard).toContainText("Ready to submit");
  await expect(mediumCard).toContainText("Medium");
  await expect(mediumCard).toContainText("+20 pt");
  await expect(mediumCard).toContainText("Ready to submit");
  await expect(hardCard).toContainText("Hard");
  await expect(hardCard).toContainText("+30 pt");
  await expect(hardCard).toContainText("Ready to submit");

  await expect(page.getByText(EASY_EN)).toHaveCount(0);
  await expect(page.getByText(MEDIUM_EN)).toHaveCount(0);
  await expect(page.getByText(HARD_EN)).toHaveCount(0);
});

test("supports independent reveal and manual conceal per Mission card", async ({ page }) => {
  await startInProgress(page);

  const easyCard = page.getByRole("article", { name: "Easy Mission" });
  const mediumCard = page.getByRole("article", { name: "Medium Mission" });

  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await expect(easyCard).toContainText(EASY_EN);
  await expect(page.getByText(MEDIUM_EN)).toHaveCount(0);
  await expect(page.getByText(HARD_EN)).toHaveCount(0);

  await mediumCard.getByRole("button", { name: "Reveal Mission" }).click();
  await expect(mediumCard).toContainText(MEDIUM_EN);
  await expect(page.getByText(HARD_EN)).toHaveCount(0);

  await easyCard.getByRole("button", { name: "Hide" }).click();
  await expect(page.getByText(EASY_EN)).toHaveCount(0);
  await expect(mediumCard).toContainText(MEDIUM_EN);
});

test("conceals all Mission text on bottom navigation, route navigation, and document visibility loss", async ({
  page,
}) => {
  await startInProgress(page);

  const easyCard = page.getByRole("article", { name: "Easy Mission" });
  const hardCard = page.getByRole("article", { name: "Hard Mission" });
  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });

  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await hardCard.getByRole("button", { name: "Reveal Mission" }).click();
  await expect(easyCard).toContainText(EASY_EN);
  await expect(hardCard).toContainText(HARD_EN);

  // Bottom navigation switch conceals all cards on return.
  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Make an Accusation" })).toBeVisible();
  await bottomNav.getByRole("button", { name: "Missions" }).click();
  await expect(page.getByText(EASY_EN)).toHaveCount(0);
  await expect(page.getByText(HARD_EN)).toHaveCount(0);

  // Document visibility loss conceals all cards and returning requires explicit reveal.
  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await expect(easyCard).toContainText(EASY_EN);

  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "hidden" });
    Object.defineProperty(document, "hidden", { configurable: true, value: true });
    document.dispatchEvent(new Event("visibilitychange"));
  });
  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
    Object.defineProperty(document, "hidden", { configurable: true, value: false });
    document.dispatchEvent(new Event("visibilitychange"));
  });

  await expect(page.getByText(EASY_EN)).toHaveCount(0);
  await expect(easyCard.getByRole("button", { name: "Reveal Mission" })).toBeVisible();

  // Navigating away via global header and returning also requires explicit reveal.
  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await expect(easyCard).toContainText(EASY_EN);
  await page.getByRole("banner").getByRole("button", { name: "Menu" }).click();
  await page.getByRole("banner").getByRole("link", { name: "Rules" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Rules" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("heading", { level: 1, name: "Your Missions" })).toBeVisible();
  await expect(page.getByText(EASY_EN)).toHaveCount(0);
});

test("bottom navigation exposes Missions, Accuse, and a waiting-only Reveal destination before Reveal", async ({
  page,
}) => {
  await startInProgress(page);
  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });

  await expect(bottomNav.getByRole("button", { name: "Missions" })).toHaveAttribute("aria-current", "page");

  await bottomNav.getByRole("button", { name: "Reveal" }).click();
  await expect(bottomNav.getByRole("button", { name: "Reveal" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "Reveal hasn't started yet" })).toBeVisible();
  await expect(page.getByText("Mia Chen")).toHaveCount(0);
  await expect(page.getByText("Final leaderboard")).toHaveCount(0);

  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(bottomNav.getByRole("button", { name: "Accuse" })).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: "Make an Accusation" })).toBeVisible();

  await fixtureControls(page).setPhase("Reveal");
  await expect(page.getByRole("heading", { name: "Secret Mission Reveal" })).toBeVisible();
});

test("handles busy, pending, approved, rejected/retry, error, voided, and paused Submission scenarios", async ({
  page,
}) => {
  await startInProgress(page);
  const fixture = fixtureControls(page);

  const easyCard = page.getByRole("article", { name: "Easy Mission" });
  const mediumCard = page.getByRole("article", { name: "Medium Mission" });
  const hardCard = page.getByRole("article", { name: "Hard Mission" });

  // Busy -> Pending -> Approved (+10 pt).
  await fixture.setOutcome("Submission command", "hold");
  await easyCard.getByRole("button", { name: "Reveal Mission" }).click();
  await easyCard.getByRole("button", { name: "Submit completion" }).click();
  await expect(easyCard.getByRole("button", { name: "Submitting…" })).toBeDisabled();

  await fixture.setOutcome("Submission command", "succeed");
  await fixture.releaseHeld();
  await expect(easyCard).toContainText("Pending Host");
  await expect(easyCard.getByRole("button", { name: "Submitted — waiting for Host verification" })).toBeDisabled();

  // Status remains readable even when concealed.
  await easyCard.getByRole("button", { name: "Hide" }).click();
  await expect(easyCard).toContainText("Pending Host");

  await fixture.click("Approve pending Submission");
  await expect(easyCard).toContainText("Approved");
  await expect(page.getByText("Score 10 pt")).toBeVisible();
  await expect(page.getByText("1 / 3 approved")).toBeVisible();

  // Rejected -> Retryable.
  await mediumCard.getByRole("button", { name: "Reveal Mission" }).click();
  await mediumCard.getByRole("button", { name: "Submit completion" }).click();
  await expect(mediumCard).toContainText("Pending Host");

  await fixture.click("Reject pending Submission");
  await expect(mediumCard).toContainText("Rejected");
  await expect(mediumCard).toContainText("Rejected by Host — you can try again");

  // Failed retry keeps Rejected state without premature pending feedback.
  await fixture.setOutcome("Submission command", "fail");
  await mediumCard.getByRole("button", { name: "Submit again" }).click();
  await expect(page.getByRole("alert")).toContainText("simulated network failure");
  await expect(mediumCard).toContainText("Rejected");
  await expect(mediumCard.getByRole("button", { name: "Submit again" })).toBeEnabled();

  await fixture.setOutcome("Submission command", "succeed");
  await mediumCard.getByRole("button", { name: "Submit again" }).click();
  await expect(mediumCard).toContainText("Pending Host");

  // Error keeps the Mission eligible without claiming success, and clears on destination switch.
  await fixture.setOutcome("Submission command", "fail");
  await hardCard.getByRole("button", { name: "Reveal Mission" }).click();
  await hardCard.getByRole("button", { name: "Submit completion" }).click();
  await expect(page.getByRole("alert")).toContainText("simulated network failure");
  await expect(hardCard).toContainText("Ready to submit");

  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });
  await bottomNav.getByRole("button", { name: "Reveal" }).click();
  await expect(page.getByRole("alert")).toHaveCount(0);
  await bottomNav.getByRole("button", { name: "Missions" }).click();
  await hardCard.getByRole("button", { name: "Reveal Mission" }).click();

  // Pause retains screen, explains pause, and disables submission.
  await fixture.setOutcome("Submission command", "succeed");
  await fixture.setPaused(true);
  await expect(page.getByRole("status").filter({ hasText: "Host paused the Game" })).toBeVisible();
  await expect(hardCard.getByRole("button", { name: "Submit completion" })).toBeDisabled();
  await fixture.setPaused(false);
  await expect(hardCard.getByRole("button", { name: "Submit completion" })).toBeEnabled();

  // Voided Mission cannot be submitted.
  await fixture.click("Void Hard Mission");
  await expect(hardCard).toContainText("Voided");
  await expect(hardCard).toContainText("Voided — cannot score");
  await expect(hardCard.getByRole("button", { name: "Submit completion" })).toHaveCount(0);
});

test("preserves Accusation flow via bottom nav, retains screen on pause, and follows Results phase", async ({
  page,
}) => {
  await startInProgress(page);
  const fixture = fixtureControls(page);
  const bottomNav = page.getByRole("navigation", { name: "Player navigation" });

  await bottomNav.getByRole("button", { name: "Accuse" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Make an Accusation" })).toBeVisible();
  await expect(page.getByText("3 / 3")).toBeVisible();

  await page.getByRole("group", { name: "1. Choose a suspect" }).getByRole("button", { name: "Mia Chen" }).click();
  await page.getByRole("group", { name: "2. Choose the Mission" }).getByRole("radio", { name: EASY_EN }).check();
  await page.getByRole("button", { name: "Accuse Mia Chen" }).click();
  await page
    .getByRole("dialog", { name: "Confirm Accusation" })
    .getByRole("button", { name: "Confirm Accusation" })
    .click();
  await expect(page.getByText("2 / 3")).toBeVisible();

  // Pause retains the Accuse screen, shows the pause notice, and disables Accusation controls.
  await fixture.setPaused(true);
  await expect(page.getByRole("heading", { level: 1, name: "Make an Accusation" })).toBeVisible();
  await expect(page.getByRole("status").filter({ hasText: "Host paused the Game" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Review & Accuse" })).toBeDisabled();
  await fixture.setPaused(false);

  // Authoritative transition to Results replaces the In Progress shell with final rankings.
  await bottomNav.getByRole("button", { name: "Reveal" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Reveal hasn't started yet" })).toBeVisible();
  await fixture.setPhase("Results");
  await expect(page.getByRole("heading", { name: "Results" })).toBeVisible();
});

test("mobile layout keeps long bilingual text readable and clears the fixed bottom navigation", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await startInProgress(page);

  await page.getByRole("article", { name: "Medium Mission" }).getByRole("button", { name: "Reveal Mission" }).click();
  await page.getByRole("article", { name: "Hard Mission" }).getByRole("button", { name: "Reveal Mission" }).click();
  await expect(page.getByText(MEDIUM_EN)).toBeVisible();

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > document.documentElement.clientWidth
  );
  expect(overflow).toBe(false);

  // Scroll to bottom and confirm the last Mission card clears the fixed bottom navigation bar.
  await expectClearsBottomNav(
    page,
    page.getByRole("article", { name: "Hard Mission" }),
    page.getByRole("navigation", { name: "Player navigation" })
  );

  // Only the global header stays pinned; the page-local Player header scrolls away.
  await expect(page.getByRole("banner")).toBeInViewport();
  await expect(page.getByText("Score 0 pt")).not.toBeInViewport();
});

test.describe("Traditional Chinese", () => {
  test.use({ locale: "zh-TW" });

  test("displays concealed Missions, long Chinese text, and bottom navigation on mobile", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/player?code=XMAS26");
    await page.getByLabel("你的派對暱稱").fill("聖誕小精靈 Kevin");
    await page.getByRole("radio", { name: "聖誕老人", exact: true }).check();
    await page.getByRole("button", { name: "進入 Lobby" }).click();
    await expect(page.getByRole("heading", { name: "等待 Host 開始 Game" })).toBeVisible();

    await fixtureControls(page).setPhase("InProgress");
    await expect(page.getByRole("heading", { level: 1, name: "你的秘密任務" })).toBeVisible();
    await expect(page.getByText("目前積分 0 pt")).toBeVisible();

    const mediumCard = page.getByRole("article", { name: "中等 Mission" });
    await expect(mediumCard).toContainText("秘密任務已隱藏");
    await expect(page.getByText(MEDIUM_ZH)).toHaveCount(0);

    await mediumCard.getByRole("button", { name: "點擊查看秘密任務" }).click();
    await expect(mediumCard).toContainText(MEDIUM_ZH);

    const hardCard = page.getByRole("article", { name: "困難 Mission" });
    await hardCard.getByRole("button", { name: "點擊查看秘密任務" }).click();

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflow).toBe(false);

    const bottomNav = page.getByRole("navigation", { name: "玩家導覽列" });
    await expectClearsBottomNav(page, hardCard, bottomNav);

    await bottomNav.getByRole("button", { name: "揭曉排行" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "尚未進入揭曉階段" })).toBeVisible();
  });
});
