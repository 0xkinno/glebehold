import { expect, test } from "@playwright/test";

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
  await page.getByRole("button", { name: "Sign as Signer 3" }).click();
  await page.getByRole("button", { name: /^Send 1 USDC/ }).click();
  await expect(page.locator(".notice.good")).toContainText("The test arrived: 1 USDC", { timeout: 60_000 });

  // The rest: the second person signs on another device and sends their copy back.
  await page.getByRole("button", { name: /Prepare the move of 49 USDC/ }).click();
  await page.getByRole("button", { name: "Sign as Signer 1" }).click();
  await page.getByText("Someone signs on another device").click();
  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  const copyIt = async (p) => {
    await p.getByRole("button", { name: /^Copy transaction/ }).click();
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
  await page.getByRole("link", { name: "Open Comisión de Becas" }).click();
  await expect(page.locator(".balance")).toContainText("50 USDC");

  // The people who shared the account are the members now, and can vote on this device.
  await expect(page.locator("#acting option")).toHaveCount(3);
});
