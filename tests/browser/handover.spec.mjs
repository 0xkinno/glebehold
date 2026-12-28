import { expect, test } from "@playwright/test";

const step = (page, n) => page.locator(`.steps > li:nth-child(${n})[data-state=now]`);
const done = (page) => page.getByRole("heading", { name: "The roofer is paid." });

test("every step runs by itself, two payments are refused, and the sheet prints on one page", async ({ page }) => {
  await page.goto("/handover");
  await page.getByRole("button", { name: "Run every step for me" }).click();
  await expect(done(page)).toBeVisible({ timeout: 200_000 });
  await expect(page.locator(".lines [data-ok=false]")).toHaveCount(2);
  await expect(page.locator(".compare .verdict")).toContainText("opBadAuth");
  await page.emulateMedia({ media: "print" });
  const pdf = (await page.pdf({ format: "A4" })).toString("latin1");
  expect(pdf.match(/\/Type\s*\/Page\b/g)).toHaveLength(1);
  await page.emulateMedia({ media: "screen" });

  // The club made here is an ordinary club. Its new treasurer can resign.
  page.on("dialog", (d) => d.accept());
  await page.getByRole("link", { name: "Open this club" }).click();
  await page.locator("#acting").selectOption({ label: "Mateo, treasurer" });
  await page.getByRole("button", { name: "Resign" }).click();
  await expect(page.locator(".seat").first()).toContainText("Empty");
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
  await page.getByLabel(/Take the seat yourself/).focus();
  await page.keyboard.press("Space");
  for (let n = 1; n <= 9; n++) {
    const button = step(page, n).locator(".btn:not([disabled])");
    await expect(button).toBeVisible({ timeout: 90_000 });
    // Reach it with Tab, as someone without a mouse would.
    for (let i = 0; i < 60 && !(await button.evaluate((b) => b === document.activeElement)); i++)
      await page.keyboard.press("Tab");
    await expect(button).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(n < 9 ? step(page, n + 1) : done(page)).toBeVisible({ timeout: 90_000 });
  }
  await context.close();
});

test("when the network cannot be reached, a recorded run is shown and labelled", async ({ page }) => {
  await page.route(/stellar\.org/, (r) => r.abort());
  await page.goto("/handover");
  await expect(page.getByText("The test network is not answering.")).toBeVisible();
  expect(await page.locator(".lines li").count()).toBeGreaterThan(8);
});
