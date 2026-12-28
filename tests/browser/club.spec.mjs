import { expect, test } from "@playwright/test";

const RECEIVER = "CDMP7KLGOSW6C4FGC36UG5KBXJNC33TQHCKBZCUHVGP7GVEVOJ4LTLME";
const worked = (page, text = "done") => expect(page.locator(`.notice.good:has-text("${text}")`).first()).toBeVisible();

test("found a club with the in-page wallet, then pay, vote, share a payment between two devices, and disconnect", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  await page.goto("/found");
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: /Test wallet/ }).click();
  await expect(page.locator(".who")).toBeVisible();
  await page.getByLabel("Name").fill("Peña Los Gavilanes");
  await page.getByRole("button", { name: /Add two test members/ }).click();
  await expect(page.locator(".roll li")).toHaveCount(3);
  for (let i = 0; i < 3; i++)
    await page
      .getByLabel("Held first by")
      .nth(i)
      .selectOption({ index: i + 1 });
  await page.getByLabel("Notice before").selectOption({ index: 0 });
  await page.getByRole("button", { name: "Found the club" }).click();
  await page.waitForURL(/\/club\//);
  await expect(page.locator(".seats")).toBeVisible();

  await page.getByLabel(/dues, USDC/).fill("20");
  await page.getByRole("button", { name: "Pay dues" }).click();
  await worked(page);

  const pay = async (amount, officers) => {
    for (let i = 0; i < 3; i++) await page.locator("fieldset .check input").nth(i).setChecked(officers.includes(i));
    await page.getByLabel("Receiver").fill(RECEIVER);
    await page.getByLabel("Amount in USDC").fill(amount);
    await page.getByRole("button", { name: /^(Pay|Sign, then pass it on)$/ }).click();
  };
  await pay("5", [0]);
  await worked(page, "5 USDC");
  await pay("1", [1]);
  await expect(page.locator(".problem").first()).toContainText("OverMandate");
  await pay("2", [1, 2]);
  await worked(page, "2 USDC");

  // Two devices. This one forgets the chair's key, the other still has it.
  const saved = await context.storageState();
  const people = saved.origins[0].localStorage.find((x) => /neigh|people|known/i.test(x.name)).name;
  const second = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 }, storageState: saved });
  const phone = await second.newPage();
  await phone.goto(page.url());
  await page.evaluate((k) => localStorage.setItem(k, "[]"), people);
  await page.reload();
  await pay("3", [0, 1]);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.locator(".notice.good .copy-btn").click();
  const code = await page.evaluate(() => navigator.clipboard.readText());
  await phone.getByText("Finish a payment someone else signed").click();
  await phone.getByLabel("Payment code").fill(code);
  await phone.getByRole("button", { name: /^Sign as/ }).click();
  await worked(phone);

  // A payment decided by vote.
  await phone.getByText("Call a vote", { exact: true }).click();
  await phone.getByLabel("What about").selectOption("Spend");
  await phone.getByLabel("Receiver").last().fill(RECEIVER);
  await phone.getByLabel("Amount in USDC").last().fill("4");
  await phone.getByRole("button", { name: "Call the vote" }).click();
  await worked(phone);
  for (const i of [0, 1]) {
    await phone.locator("#acting").selectOption({ index: i });
    await phone.locator(".motions").getByRole("button", { name: "Yes" }).first().click();
    await worked(phone);
  }
  await phone.getByRole("button", { name: "Put into effect" }).click({ timeout: 120_000 });
  await worked(phone, "effect");

  await page.locator(".power").click();
  await expect(page.getByRole("button", { name: "Connect wallet" })).toBeVisible();
  await second.close();
});
