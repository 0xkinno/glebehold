import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

const axe = readFileSync(
  createRequire(new URL("../../app/package.json", import.meta.url)).resolve("axe-core/axe.min.js"),
  "utf8",
);
async function fits(page) {
  await page.evaluate(axe);
  const found = await page.evaluate(async () => ({
    axe: (await globalThis.axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 100)}`),
    wide: Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth),
  }));
  expect(found, page.url()).toEqual({ axe: [], wide: 0 });
}
const worked = async (page) => {
  await expect(page.locator(".toast .notice.good")).toContainText("done", { timeout: 90_000 });
  await page.getByRole("button", { name: "Close this message" }).click();
};

for (const [device, width, height] of [
  ["phone", 390, 844],
  ["tablet", 820, 1180],
  ["laptop", 1366, 768],
])
  test(`${device}: a token's one admin key becomes an office, and only a vote can give it away`, async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(420_000);
    const context = await browser.newContext({ baseURL, viewport: { width, height }, reducedMotion: "reduce" });
    const page = await context.newPage();

    await page.goto("/found");
    await page
      .getByRole("button", { name: /^Connect/ })
      .first()
      .click();
    await page.getByRole("button", { name: /Test wallet/ }).click();
    await expect(page.locator(".who")).toBeVisible();
    await page.getByLabel("Name").fill("Grupo de Prueba");
    await page.getByRole("button", { name: /Add two test members/ }).click();
    await expect(page.locator(".roll li")).toHaveCount(3);
    await page.getByLabel("Held first by").first().selectOption({ index: 1 });
    await page.getByRole("button", { name: "Found the club" }).click();
    await page.waitForURL(/\/club\//, { timeout: 90_000 });
    const club = new URL(page.url()).pathname.split("/").at(-1);

    // Who runs this contract, and how many people can that lose?
    await page.goto("/check");
    await page.getByRole("button", { name: "a test token with one admin key" }).click();
    const answer = page.locator(".answer");
    await expect(answer).toContainText("The address this contract names as its admin: One key controls this account.", {
      timeout: 90_000,
    });
    await fits(page);
    await page.getByRole("link", { name: "Give this power to an office" }).click();

    await page.getByLabel("Club address").fill(club);
    await page.getByLabel(/^Office in/).selectOption("treasurer");
    await expect(page.getByRole("checkbox", { name: "mint" })).toBeChecked();
    // What gives the power away is named, and cannot be ticked.
    for (const call of ["set_admin", "approve"]) {
      await expect(page.getByRole("checkbox", { name: call })).toHaveCount(0);
      await expect(page.locator(".never")).toContainText(call);
    }
    await fits(page);
    await page.getByRole("button", { name: "Create the office address" }).click();
    await page.getByRole("button", { name: "Sign as The token's admin" }).click({ timeout: 90_000 });
    await expect(page.getByText("This contract now obeys whoever is treasurer of Grupo de Prueba.")).toBeVisible({
      timeout: 90_000,
    });
    await fits(page);
    await page.getByRole("link", { name: "Open Grupo de Prueba" }).click();

    // On the list: the treasurer does it alone.
    const powers = page.locator(".powers");
    await expect(powers).toContainText("Alone, the treasurer may call mint", { timeout: 60_000 });
    await powers.getByText("Use this power").click();
    await powers.getByLabel("to", { exact: true }).fill(club);
    await powers.getByLabel("amount").fill("50000000");
    await powers.getByRole("button", { name: /^Do it as/ }).click();
    await worked(page);

    // Not on the list: the members vote on the exact call.
    const me = await page.locator("#acting").inputValue();
    await powers.getByRole("combobox", { name: "Call" }).selectOption("set_admin");
    await expect(powers).toContainText("may not do this alone");
    await powers.getByLabel("new admin").fill(me);
    await powers.getByRole("button", { name: "Ask the members" }).click();
    await worked(page);
    const vote = page.locator(".motions > li").first();
    await expect(vote.locator(".allowed")).toContainText("set_admin");
    await expect(vote.locator(".allowed")).toContainText(me);
    await fits(page);

    // Someone who was never told about the office address is told to vote no.
    const stranger = await (await browser.newContext({ baseURL, viewport: { width, height } })).newPage();
    await stranger.goto(`/club/${club}`);
    await expect(stranger.locator(".motions")).toContainText("Nobody has said what this allows. Vote no.", {
      timeout: 60_000,
    });
    // With the link, they see the same words.
    const office = new URL(page.url()).searchParams.get("office");
    await stranger.goto(`/club/${club}?office=${office}`);
    await expect(stranger.locator(".motions .allowed")).toContainText(me, { timeout: 60_000 });
    await stranger.context().close();

    for (const i of [0, 1]) {
      await page.locator("#acting").selectOption({ index: i });
      await vote.getByRole("button", { name: "Yes" }).click();
      await worked(page);
    }
    await vote.getByRole("button", { name: "Put into effect" }).click({ timeout: 150_000 });
    await worked(page);
    await vote.getByRole("button", { name: /^Make this call as/ }).click();
    await worked(page);
    await expect(vote).toContainText("Used. Another one needs another vote.");
    await expect(vote.getByRole("button", { name: /^Make this call as/ })).toHaveCount(0);

    // The vote gave the token to one person, and the check says so.
    await page.goto("/check?contract=" + (await token(powers)));
    await page.getByLabel("Test network").check();
    await page.getByRole("button", { name: "Check it" }).click();
    await expect(answer).toContainText("One key controls this account.");
    await context.close();
  });
/** The contract the open form is about. */
const token = (powers) => powers.getByLabel("Contract", { exact: true }).inputValue();

test("a contract that names nobody, and an office named by a contract from the recorded run", async ({ page }) => {
  const { default: recorded } = await import("../../data/recorded.json", { with: { type: "json" } });
  const { default: deployed } = await import("../../deployments/testnet.json", { with: { type: "json" } });
  const check = async (address) => {
    await page.goto(`/check?contract=${address}`);
    await page.getByLabel("Test network").check();
    await page.getByRole("button", { name: "Check it" }).click();
  };
  await check(deployed.registry);
  await expect(page.locator(".answer")).toContainText("we cannot tell who holds the power");
  await check(recorded.powers.token);
  await expect(page.locator(".answer")).toContainText("is an office: whoever is treasurer of Club San Miguel");
  await check(recorded.powers.shop);
  await expect(page.locator(".answer")).toContainText("One vote moves it");
});
