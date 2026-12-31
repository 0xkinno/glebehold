import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

const axe = readFileSync(
  createRequire(new URL("../../app/package.json", import.meta.url)).resolve("axe-core/axe.min.js"),
  "utf8",
);
/** On a narrow phone nothing sticks out, and there are no accessibility faults. */
async function narrow(page) {
  const before = page.viewportSize();
  await page.setViewportSize({ width: 360, height: 800 });
  await page.evaluate(axe);
  const found = await page.evaluate(async () => ({
    axe: (await globalThis.axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 100)}`),
    wide: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  }));
  expect(found).toEqual({ axe: [], wide: 0 });
  await page.setViewportSize(before);
}

// A real account that takes two of three people, from the first question to its money in a club.
test("an existing 2-of-3 account gets seats and moves its money", async ({ page }) => {
  test.setTimeout(300_000);
  await page.goto("/check");
  await page.getByRole("button", { name: /Make a test account/ }).click();
  await expect(page.locator(".answer .big")).toContainText("can lose 1 person", { timeout: 90_000 });
  const account = await page.getByLabel("Stellar account").inputValue();
  await page.getByRole("link", { name: "Give this account seats" }).click();

  await expect(page.locator(".roll li")).toHaveCount(3);
  await page.getByLabel("Name").fill("Comisión de Becas");
  await page.getByLabel("Held first by").first().selectOption({ label: "Signer 1" });
  await page.getByLabel("Held first by").nth(1).selectOption({ label: "Signer 2" });
  await page.getByRole("button", { name: "Found the club" }).click();
  await page.waitForURL(/\/move\?/, { timeout: 90_000 });

  // Everything that matters is on the screen before anyone signs.
  const club = new URL(page.url()).searchParams.get("to");
  const facts = page.locator(".move-facts");
  await expect(facts).toContainText(account);
  await expect(facts).toContainText(club);
  await expect(facts).toContainText("Stellar test network");
  await expect(facts).toContainText("1 USDC first, as a test. Then the other 49.");

  // The test payment: one signature is not enough.
  await page.getByRole("button", { name: /Prepare the test/ }).click();
  await page.getByRole("button", { name: "Sign as Signer 2" }).click();
  await expect(page.getByRole("heading", { name: "Signed: 1 of 2" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Send 1 USDC/ })).toBeDisabled();
  await narrow(page);
  await page.getByRole("button", { name: "Sign as Signer 3" }).click();
  await page.getByRole("button", { name: /^Send 1 USDC/ }).click();
  await expect(page.locator(".notice.good")).toContainText("The test arrived: 1 USDC", { timeout: 60_000 });

  // The rest: the second person signs on another device and sends their copy back.
  await page.getByRole("button", { name: /Prepare the move of 49 USDC/ }).click();
  await page.getByRole("button", { name: "Sign as Signer 1" }).click();
  await page.getByText("Someone signs on another device").click();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const copyIt = async (p) => {
    await p.getByRole("button", { name: /Copy transaction$/ }).click();
    return p.evaluate(() => navigator.clipboard.readText());
  };
  const code = await copyIt(page);

  const { TransactionBuilder, Keypair, Networks } = await import("@stellar/stellar-sdk");
  const tx = TransactionBuilder.fromXDR(code, Networks.TESTNET);
  const secrets = await page.evaluate(() => JSON.parse(localStorage.getItem("glebehold.neighbours")));
  tx.sign(Keypair.fromSecret(secrets.find((n) => n.name === "Signer 3").secret));

  // Something else signed by the same people is not accepted.
  await page.getByLabel(/Paste the signed copy/).fill("AAAA");
  await page.getByRole("button", { name: "Add their signature" }).click();
  await expect(page.locator(".problem")).toContainText("not a Stellar transaction");
  await page.getByLabel(/Paste the signed copy/).fill(tx.toXDR());
  await page.getByRole("button", { name: "Add their signature" }).click();
  await expect(page.getByRole("heading", { name: "Everyone needed has signed" })).toBeVisible();
  await page.getByRole("button", { name: /^Send 49 USDC/ }).click();

  await expect(page.getByRole("heading", { name: "The money is in the club" })).toBeVisible({ timeout: 60_000 });
  await expect(page.locator(".before-after")).toContainText("Could lose 1 person.");
  await narrow(page);
  await page.getByRole("link", { name: "Open Comisión de Becas" }).click();
  await expect(page.locator(".balance")).toContainText("50 USDC");

  // The people who shared the account are the members now, and every one of them can act alone.
  await page.locator("#acting").selectOption({ label: "Signer 1, treasurer" });
  await page.getByRole("button", { name: /Use a test supplier/ }).click();
  await page.getByLabel("Amount in USDC").first().fill("5");
  await page.getByLabel("Signer 1, treasurer").check();
  await page.locator("[data-tour=pay] form button.btn").first().click();
  await expect(page.locator(".toast")).toContainText(/: done/, { timeout: 60_000 });
  await expect(page.locator(".balance")).toContainText("45 USDC");
  await page
    .locator("details", { hasText: "Call the vote" })
    .last()
    .evaluate((d) => (d.open = true));
  await page.getByRole("combobox", { name: /^Member/ }).selectOption({ label: "Signer 3" });
  await page.getByRole("button", { name: "Call the vote" }).click();
  await expect(page.getByText(/Signer 3 for treasurer|Signer 3 as treasurer/).first()).toBeVisible({ timeout: 60_000 });

  // Two vote yes, the new treasurer takes the seat and pays, without a reload in between.
  for (const who of [/^Signer 1/, /^Signer 2/]) {
    const label = await page.locator("#acting option").filter({ hasText: who }).innerText();
    await page.locator("#acting").selectOption({ label });
    await page
      .getByRole("button", { name: /^(Yes|Vote yes)/ })
      .first()
      .click();
    await expect(page.locator(".toast")).toContainText(/: done/, { timeout: 60_000 });
    await page.getByRole("button", { name: "Close this message" }).click();
  }
  await page.locator("#acting").selectOption({ label: "Signer 3, member" });
  await page.getByRole("button", { name: /Take the seat/ }).click({ timeout: 120_000 });
  await expect(page.locator("#acting option", { hasText: "Signer 3, treasurer" })).toHaveCount(1, { timeout: 60_000 });
  await page.getByRole("button", { name: /Use a test supplier/ }).click();
  await page.getByLabel("Amount in USDC").first().fill("7");
  await page.getByLabel("Signer 3, treasurer").check();
  await page.locator("[data-tour=pay] form button.btn").first().click();
  await expect(page.locator(".balance")).toContainText("38 USDC", { timeout: 60_000 });
});
