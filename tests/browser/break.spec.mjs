import { expect, test } from "@playwright/test";

test("all eight attacks are refused by the network, each for its own reason", async ({ page }) => {
  await page.goto("/break");
  await page.getByRole("button", { name: "Set up a club to attack" }).click();
  await expect(page.locator(".attack .btn:not([disabled])").first()).toBeVisible({ timeout: 90_000 });
  const reasons = [
    "NotInOffice",
    "NotInOffice",
    "NotInOffice",
    "BadSignature",
    "OverMandate",
    "StandingPower",
    "NotForOfficers",
    "JoinedTooLate",
  ];
  await expect(page.locator(".attack")).toHaveCount(reasons.length);
  for (const [i, reason] of reasons.entries()) {
    const attack = page.locator(".attack").nth(i);
    await attack.locator(".btn").click();
    await expect(attack.locator(".outcome")).toContainText(reason);
  }
});
