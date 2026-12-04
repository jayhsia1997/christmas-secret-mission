import { expect, fixtureControls, test } from "./support";

test.use({ locale: "en-US" });

test("Home presents event title, intro, primary join, secondary Host, and Rules link with real navigation and language toggle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");

  const header = page.getByRole("banner");
  await expect(header.getByRole("link", { name: "Secret Mission Christmas" })).toBeVisible();
  await expect(header.getByRole("button", { name: "Language" })).toBeVisible();

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Secret Mission Christmas" })).toBeVisible();
  await expect(main).toContainText("One party Game. Secret Missions. Host-refereed chaos.");

  const primaryJoin = main.getByRole("link", { name: /Join Game/i });
  const secondaryHost = main.getByRole("link", { name: /Host area/i });
  const rulesLink = main.getByRole("link", { name: /Read the rules/i });

  await expect(primaryJoin).toBeVisible();
  await expect(secondaryHost).toBeVisible();
  await expect(rulesLink).toBeVisible();

  // Primary join action appears above the secondary Host action and Rules link.
  const joinBox = await primaryJoin.boundingBox();
  const hostBox = await secondaryHost.boundingBox();
  const rulesBox = await rulesLink.boundingBox();
  expect(joinBox).not.toBeNull();
  expect(hostBox).not.toBeNull();
  expect(rulesBox).not.toBeNull();
  expect(joinBox!.y).toBeLessThan(hostBox!.y);
  expect(hostBox!.y).toBeLessThan(rulesBox!.y);

  // No horizontal overflow on mobile or desktop.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(desktopOverflow).toBe(false);
  await page.setViewportSize({ width: 390, height: 844 });

  // Keyboard focus and Enter navigation works for the primary join action.
  await primaryJoin.focus();
  await expect(primaryJoin).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/player$/);
  await expect(page.getByRole("heading", { level: 1, name: "Join the party" })).toBeVisible();

  await page.goto("/");
  await main.getByRole("link", { name: /Read the rules/i }).click();
  await expect(page).toHaveURL(/\/rules$/);
  await expect(page.getByRole("heading", { level: 1, name: "Rules" })).toBeVisible();

  await page.goto("/");
  await main.getByRole("link", { name: /Host area/i }).click();
  await expect(page).toHaveURL(/\/host$/);

  // Language toggle switches Home to Traditional Chinese.
  await page.goto("/");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "聖誕秘密任務" })).toBeVisible();
  await expect(main.getByRole("link", { name: /加入 Game/i })).toBeVisible();
  await expect(main.getByRole("link", { name: /Host 區域/i })).toBeVisible();
  await expect(main.getByRole("link", { name: /閱讀規則/i })).toBeVisible();
});

test("Rules uses Stitch visual layout without a notification center, preserves gameplay rules, and scrolls page header under sticky global header", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/rules");

  const header = page.getByRole("banner");
  const main = page.getByRole("main");

  const pageHeading = main.getByRole("heading", { level: 1, name: "Rules" });
  await expect(pageHeading).toBeVisible();

  const scoringSection = main.getByRole("region", { name: "Scoring at a glance" });
  await expect(scoringSection).toBeVisible();
  await expect(scoringSection).toContainText("10 / 20 / 30");
  await expect(scoringSection).toContainText("+5");
  await expect(scoringSection).toContainText("−10");
  await expect(scoringSection).toContainText("3");
  await expect(scoringSection).toContainText("No Player notification feed");

  for (const title of ["Missions", "Submissions", "Accusations", "Score", "Phases"]) {
    await expect(main.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
  }

  // No notification center or broadcast inbox exists.
  await expect(main.getByRole("heading", { name: /Notification|Broadcast/i })).toHaveCount(0);

  // Scrolling keeps the global App Header sticky while the page-local header scrolls out of view.
  await page.mouse.wheel(0, 900);
  await expect(header).toBeInViewport();
  await expect(pageHeading).not.toBeInViewport();

  // Traditional Chinese renders cleanly without horizontal overflow on mobile and desktop.
  await page.evaluate(() => window.scrollTo(0, 0));
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(main.getByRole("heading", { level: 1, name: "規則" })).toBeVisible();
  await expect(main.getByRole("region", { name: "計分一覽" })).toBeVisible();
  await expect(main.getByRole("heading", { name: /通知中心|廣播/i })).toHaveCount(0);

  const mobileOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(mobileOverflow).toBe(false);

  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(desktopOverflow).toBe(false);
});

test("Host Email Link sign-in handles sending, busy, error recovery, and same-device return link", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.setHostAuth("signedOut");

  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 1, name: "Host" })).toBeVisible();
  await expect(main.getByRole("heading", { level: 2, name: "Sign in with Email Link" })).toBeVisible();

  const emailInput = main.getByLabel("Email");
  await emailInput.fill("host@example.com");

  // Hold Host auth to observe busy state.
  await controls.setOutcome("Host auth", "hold");
  await main.getByRole("button", { name: "Send Email Link" }).click();
  await expect(main.getByRole("button", { name: "Sending link…" })).toBeDisabled();

  await controls.releaseHeld();
  await expect(main.getByRole("status")).toContainText("Check your email for the sign-in link");

  // Error recovery: fail once, then succeed.
  await controls.setOutcome("Host auth", "fail");
  await main.getByRole("button", { name: "Send Email Link" }).click();
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");

  await controls.setOutcome("Host auth", "succeed");
  await main.getByRole("button", { name: "Send Email Link" }).click();
  await expect(main.getByRole("alert")).toHaveCount(0);
  await expect(main.getByRole("status")).toContainText("Check your email for the sign-in link");

  // Same-device return link completes sign-in automatically and cleans URL to /host.
  await page.goto("/host?hostSignInLink=1");
  await expect(page).toHaveURL(/\/host$/);
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
});

test("Host Email Link cross-device return prompts for email confirmation and recovers from failure", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  await controls.setHostAuth("signedOut");

  // Return link without stored email asks Host to confirm their email.
  await page.goto("/host?hostSignInLink=1");
  const main = page.getByRole("main");
  await expect(main.getByRole("heading", { level: 2, name: "Confirm your email" })).toBeVisible();
  await expect(main).toContainText("Confirm the email that received your sign-in link.");

  const emailInput = main.getByLabel("Email");
  await emailInput.fill("host@example.com");

  // Error recovery on return-link completion: fail once, then succeed.
  await controls.setOutcome("Host auth", "fail");
  await main.getByRole("button", { name: "Complete sign-in" }).click();
  await expect(main.getByRole("alert")).toContainText("Fixture: simulated network failure");

  // Hold completion to verify busy label, then release to complete sign-in.
  await controls.setOutcome("Host auth", "hold");
  await main.getByRole("button", { name: "Complete sign-in" }).click();
  await expect(main.getByRole("button", { name: "Completing sign-in…" })).toBeDisabled();

  await controls.releaseHeld();
  await expect(page).toHaveURL(/\/host$/);
  await expect(main.getByRole("heading", { level: 1, name: "Game In Progress" })).toBeVisible();
});

test("Host sign-in covers loading, unconfigured, Traditional Chinese, and keyboard submission", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/host");

  const controls = fixtureControls(page);
  const header = page.getByRole("banner");
  const main = page.getByRole("main");

  await controls.setHostAuth("loading");
  await expect(main.getByRole("status")).toContainText("Checking Host sign-in…");

  await controls.setHostAuth("unconfigured");
  await expect(main).toContainText("Firebase is not configured");

  await controls.setHostAuth("signedOut");
  await header.getByRole("button", { name: "Language" }).click();
  await header.getByRole("option", { name: "繁體中文" }).click();
  await expect(main.getByRole("heading", { level: 2, name: "以 Email Link 登入" })).toBeVisible();

  // Keyboard submission via Enter sends the Email Link.
  const emailInput = main.getByLabel("Email");
  await emailInput.focus();
  await expect(emailInput).toBeFocused();
  await emailInput.fill("host@example.com");
  await emailInput.press("Enter");
  await expect(main.getByRole("status")).toContainText("請到信箱開啟登入連結");

  // Desktop readability on /host sign-in has no horizontal overflow.
  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopOverflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(desktopOverflow).toBe(false);
});
