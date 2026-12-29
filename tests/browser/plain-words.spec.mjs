import { expect, test } from "@playwright/test";

// What a first visitor does wrong, and what the page must say about it.
const said = (page) => page.locator(".toast .problem, .form .problem, .dues .problem").first();
const REGISTRY_IS_NOT_A_CLUB = "There is no club at this address.";

test("mistakes are answered in plain words, in view, and on a phone nothing breaks", async ({ page, request }) => {
  test.setTimeout(240_000);
  await page.goto("/found");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: /Test wallet/ }).click();
  await expect(page.locator(".who")).toBeVisible();
  await page.getByLabel("Name").fill("Sociedad La Paloma");
  await page.getByRole("button", { name: /Add two test members/ }).click();
  await expect(page.locator(".roll li")).toHaveCount(3);

  // What was typed survives a reload.
  await page.reload();
  await expect(page.locator(".roll li")).toHaveCount(3);
  await expect(page.getByLabel("Name")).toHaveValue("Sociedad La Paloma");

  await page.getByRole("button", { name: "Found the club" }).click();
  await expect(page.locator(".problem")).toContainText("Choose who holds at least one office");
  await page.getByLabel("Held first by").first().selectOption({ index: 1 });
  await page.getByLabel("Alone, per payment").first().fill("1000");
  await page.getByRole("button", { name: "Found the club" }).click();
  await expect(page.locator(".problem")).toContainText("cannot be more than the total for 30 days");
  await page.getByLabel("Alone, per payment").first().fill("100");
  await page.getByRole("button", { name: "Found the club" }).click();
  await page.waitForURL(/\/club\//);
  await expect(page.locator(".seats")).toContainText("every 30 days");

  const pay = async (to, amount) => {
    await page.locator("fieldset .check input").first().check();
    await page.getByLabel("Receiver").fill(to);
    await page.getByLabel("Amount in USDC").fill(amount);
    await page.getByRole("button", { name: "Pay", exact: true }).click();
  };
  const contract = "CDMP7KLGOSW6C4FGC36UG5KBXJNC33TQHCKBZCUHVGP7GVEVOJ4LTLME";
  await pay(contract, "0");
  await expect(said(page)).toContainText("more than zero");
  await pay(contract, "9".repeat(45));
  await expect(said(page)).toContainText("too large");
  await pay(contract, "5"); // the club is still empty
  await expect(page.locator(".toast .problem")).toContainText("not enough USDC");
  await expect(page.locator(".toast").getByRole("button", { name: "Add 20 test USDC" })).toBeVisible();
  await expect(page.locator(".toast .problem")).toBeInViewport({ ratio: 1 });
  await page.getByRole("button", { name: "Close this message" }).click();
  await expect(page.locator(".toast .problem")).toHaveCount(0);

  await page.getByLabel(/dues, USDC/).fill("999999999");
  await page.getByRole("button", { name: "Pay dues" }).click();
  await expect(page.locator(".toast .problem")).toContainText("Try a smaller amount");
  await page.getByLabel(/dues, USDC/).fill("20");
  await page.getByRole("button", { name: "Pay dues" }).click();
  await expect(page.locator(".toast .good")).toBeInViewport({ ratio: 1 });
  await expect(page.locator(".toast .good")).toContainText("done");

  const noTrust = "GAKJF5WAUYP3V26XLJZVUFS7MEVVTYJGXKZNHCQZ7FSDVW4GOAUOOC3Z";
  expect((await request.get(`https://horizon-testnet.stellar.org/accounts/${noTrust}`)).ok()).toBe(true);
  await pay(noTrust, "5");
  await expect(page.locator(".toast .problem")).toContainText("not set up to hold USDC");

  // With dues in the table, a phone still fits everything.
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator("table a.tx")).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.getByRole("button", { name: "Show me around" }).click();
  for (let i = 0; i < 5; i++) await page.getByRole("button", { name: "Next" }).click();
  await page.getByRole("button", { name: "Done" }).click();
});

test("another contract's address, odd accounts, and a handover left and found again", async ({ page }) => {
  test.setTimeout(120_000);
  const { registry } = (await import("../../deployments/testnet.json", { with: { type: "json" } })).default;
  await page.goto(`/club/${registry}`);
  await expect(page.locator(".problem")).toContainText(REGISTRY_IS_NOT_A_CLUB);

  await page.goto("/check");
  await page.getByLabel("Stellar account").fill("CDEMZM");
  await page.getByRole("button", { name: "Check it" }).click();
  await expect(page.locator(".problem")).toContainText("56 characters. This has 6");

  await page.goto("/handover");
  await page.getByRole("button", { name: "Run it live" }).click();
  await page.getByRole("button", { name: "Stop after this step" }).click();
  await page.getByRole("link", { name: "Cases" }).first().click();
  await page.waitForTimeout(1000);
  await page.goBack();
  await expect(page.getByRole("button", { name: "Vote for Mateo" })).toBeVisible({ timeout: 90_000 });
});
