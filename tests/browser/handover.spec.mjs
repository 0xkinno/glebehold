import { expect, test } from "@playwright/test";

const step = (page, n) => page.locator(`.steps > li:nth-child(${n})[data-state=now]`);
const done = (page) => page.getByRole("heading", { name: "The roofer is paid." });

test("a finished real run is there at once, and plays in seconds", async ({ page }) => {
  await page.goto("/handover");
  await expect(page.getByText(/A real run on Stellar's test network, recorded on/)).toBeVisible();
  await expect(done(page)).toBeVisible();
  await page.getByRole("button", { name: "Play the recorded run" }).click();
  await expect(done(page)).toHaveCount(0);
  await expect(page.locator(".lines [data-ok=false]").first()).toContainText("SeatHeld");
  await expect(done(page)).toBeVisible({ timeout: 15_000 });
});

test("a live run: refused before the notice ends, refused at the grant desk, and a sheet on one page", async ({
  page,
  baseURL,
}) => {
  await page.goto("/handover");
  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(done(page)).toHaveCount(0);
  // From here our own site is gone. The page needs only the network.
  await page.route(`${baseURL}/**`, (r) => r.abort());
  await expect(page.getByText("The notice ends in").first()).toBeVisible({ timeout: 120_000 });
  const refused = page.locator(".steps .lines [data-ok=false]");
  await expect(refused.nth(0)).toContainText("SeatHeld");
  await expect(refused.nth(1)).toContainText("NobodyActing");
  await expect(done(page)).toBeVisible({ timeout: 200_000 });
  // Two contracts that never heard of us refuse the old treasurer too, and accept the new one.
  await expect(refused).toHaveCount(4);
  await expect(refused.nth(2)).toContainText("NotInOffice");
  await expect(refused.nth(3)).toContainText("NotInOffice");
  for (const line of ["Mateo issues 5 meal tokens", "Mateo uses the OpenZeppelin contract"])
    await expect(page.locator(".steps .lines [data-ok=true]", { hasText: line })).toHaveCount(1);
  await expect(page.locator(".compare .verdict")).toContainText("opBadAuth");
  await page.emulateMedia({ media: "print" });
  const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await page.emulateMedia({ media: "screen" });

  // The club made here is an ordinary club. Its new treasurer can resign.
  page.on("dialog", (d) => d.accept());
  await page.unroute(`${baseURL}/**`); // opening another page needs the site again
  await page.getByRole("link", { name: "Open this club" }).click();
  await page.locator("#acting").selectOption({ label: "Mateo, treasurer" });
  await page.getByRole("button", { name: "Resign" }).click();
  await expect(page.locator(".seat").first()).toContainText("Empty");
});

test("the network drops for a while in the middle, and the run still finishes", async ({ page }) => {
  test.setTimeout(420_000);
  await page.goto("/handover");
  await page.getByRole("button", { name: "Run it live" }).click();
  await expect(step(page, 2)).toBeVisible({ timeout: 120_000 });
  await page.route("https://soroban-testnet.stellar.org/**", (r) => r.abort());
  await page.waitForTimeout(45_000);
  await page.unroute("https://soroban-testnet.stellar.org/**");
  for (let i = 0; i < 120 && !(await done(page).isVisible()); i++) {
    const button = page.locator(".steps > li[data-state=now] button.btn");
    if (await button.isEnabled({ timeout: 500 }).catch(() => false)) await button.click().catch(() => {});
    await page.waitForTimeout(2000);
  }
  await expect(done(page)).toBeVisible();
  // Every line once: nothing was sent a second time.
  const lines = await page.locator(".steps .lines [data-ok]").allInnerTexts();
  expect(lines.length).toBeGreaterThan(9);
  expect(new Set(lines).size).toBe(lines.length);
});

test("a visitor takes the seat with a passkey, on a phone, using only the keyboard", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: {
      protocol: "ctap2",
      transport: "internal",
      hasResidentKey: true,
      hasUserVerification: true,
      isUserVerified: true,
      automaticPresenceSimulation: true,
    },
  });
  await page.goto("/handover");
  await page.getByLabel(/take the seat myself/).focus();
  await page.keyboard.press("Space");
  await expect(page.getByRole("button", { name: "Run it live" })).toBeEnabled();
  await page.getByRole("button", { name: "Run it live" }).focus();
  await page.keyboard.press("Enter");
  for (let n = 1; n <= 8; n++) {
    const button = step(page, n).locator(".btn:not([disabled])");
    await expect(button).toBeVisible({ timeout: 90_000 });
    // Reach it with Tab, as someone without a mouse would.
    for (let i = 0; i < 60 && !(await button.evaluate((b) => b === document.activeElement)); i++)
      await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(n < 8 ? step(page, n + 1) : done(page)).toBeVisible({ timeout: 90_000 });
  }
  await context.close();
});

test("when the network cannot be reached, a recorded run is shown and labelled", async ({ page }) => {
  await page.route(/stellar\.org/, (r) => r.abort());
  await page.goto("/handover");
  await expect(page.getByText("The test network is not answering.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Run it live" })).toBeDisabled();
  expect(await page.locator(".lines li").count()).toBeGreaterThan(8);
});

test("the fault switch shows the same thing without touching the network", async ({ page }) => {
  await page.goto("/handover?fault=rpc");
  await expect(page.getByText("The test network is not answering.")).toBeVisible({ timeout: 20_000 });
  await page.getByRole("button", { name: "Play the recorded run" }).click();
  await expect(done(page)).toBeVisible({ timeout: 15_000 });
});
