// A wallet app that signs messages but not other accounts' authorizations, like Varial 5.55.
// It answers the same page messages the extension does. The real extension is run by hand: docs/EVIDENCE.md.
import { createHash } from "node:crypto";
import { expect, test } from "@playwright/test";
import { Keypair, Networks, TransactionBuilder } from "@stellar/stellar-sdk";

const RECEIVER = "CDMP7KLGOSW6C4FGC36UG5KBXJNC33TQHCKBZCUHVGP7GVEVOJ4LTLME";

async function wallet(page) {
  const key = Keypair.random();
  const app = { address: key.publicKey(), shown: [], refuse: false };
  await page.exposeFunction("walletAnswers", (msg) => {
    const no = { apiError: { code: -4, message: "The user rejected this request." } };
    switch (msg.type) {
      case "REQUEST_CONNECTION_STATUS":
        return { isConnected: true };
      case "REQUEST_ALLOWED_STATUS":
        return { isAllowed: true };
      case "REQUEST_ACCESS":
      case "REQUEST_PUBLIC_KEY":
        return { publicKey: app.address };
      case "SUBMIT_TRANSACTION": {
        const tx = TransactionBuilder.fromXDR(msg.transactionXdr, Networks.TESTNET);
        tx.sign(key);
        app.shown.push("transaction");
        return { signedTransaction: tx.toXDR(), signerAddress: app.address };
      }
      case "SUBMIT_BLOB": {
        app.shown.push(msg.blob);
        if (app.refuse) return no;
        const digest = createHash("sha256").update(`Stellar Signed Message:\n${msg.blob}`).digest();
        return { signedBlob: Buffer.from(key.sign(digest)).toString("base64"), signerAddress: app.address };
      }
      default:
        return no;
    }
  });
  await page.addInitScript(() => {
    addEventListener("message", async ({ data }) => {
      if (data?.source !== "FREIGHTER_EXTERNAL_MSG_REQUEST") return;
      const answer = await window.walletAnswers(data);
      postMessage({ source: "FREIGHTER_EXTERNAL_MSG_RESPONSE", messagedId: data.messageId, ...answer }, "*");
    });
  });
  return app;
}
async function connect(page) {
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("button", { name: /Stellar wallet/ }).click();
  await page.getByText("Varial", { exact: true }).last().click();
  await expect(page.locator(".who")).toBeVisible();
}

test("a treasurer with only a wallet app pays from the club, and reads the payment in the wallet", async ({ page }) => {
  const app = await wallet(page);
  await page.goto("/found");
  await connect(page);
  await page.getByLabel("Name").fill("Club de la Billetera");
  await page.getByRole("button", { name: /Add two test members/ }).click();
  await expect(page.locator(".roll li")).toHaveCount(3);
  await page.getByLabel("Held first by").first().selectOption({ label: "You" });
  await expect(page.getByText("Your wallet signs for this office.")).toBeVisible();
  await page.getByLabel("Alone, per payment").first().fill("2.5");
  await page.getByRole("button", { name: "Found the club" }).click();
  await page.waitForURL(/\/club\//);
  await expect(page.locator(".seats")).toBeVisible();
  expect(app.shown).toEqual(["transaction"]); // the seat account, opened once
  const club = page.url().split("/").pop();

  // An empty club offers test money, and stops offering once it has some.
  await page.getByRole("button", { name: "Add 20 test USDC" }).click();
  await expect(page.locator(".balance strong")).toHaveText("20 USDC");
  await expect(page.getByRole("button", { name: "Add 20 test USDC" })).toHaveCount(0);

  const pay = async (amount) => {
    await page.getByLabel("Receiver").fill(RECEIVER);
    await page.getByLabel("Amount in USDC").fill(amount);
    await page.locator("fieldset .check input").first().check();
    await page.getByRole("button", { name: "Pay", exact: true }).click();
  };
  app.refuse = true;
  await pay("2");
  await expect(page.locator(".problem").first()).toContainText("rejected");
  app.refuse = false;
  await pay("2.5");
  await expect(page.locator(".notice.good")).toContainText("Pay 2.5 USDC: done");
  expect(app.shown.at(-1)).toMatch(
    new RegExp(
      `^Glebehold\n\nPay 2\\.5 USDC\nto ${RECEIVER}\nfrom ${club}\n\nSigned by seat\nC[A-Z2-7]{55}\nCode [0-9a-f]{64}$`,
    ),
  );
  // The club's own limit still holds for a wallet's signature.
  await pay("2.6");
  await expect(page.locator(".problem").first()).toContainText("OverMandate");

  // Found again after a reload, with nothing about the seat saved.
  await page.reload();
  await expect(page.locator("#acting")).toContainText("You, treasurer");
});

test("a visitor takes the seat in a live handover with their own wallet", async ({ page }) => {
  const app = await wallet(page);
  await page.goto("/handover");
  await connect(page);
  await page.getByLabel("I'll take the seat myself, with my wallet").check();
  await page.getByRole("button", { name: "Run it live" }).click();
  const step = (n) => page.locator(`.steps > li:nth-child(${n})[data-state=now]`);
  for (let n = 1; n <= 8; n++) {
    const button = step(n).locator(".btn:not([disabled])");
    await expect(button).toBeVisible({ timeout: 90_000 });
    await button.click();
    await expect(n < 8 ? step(n + 1) : page.getByRole("heading", { name: "The roofer is paid." })).toBeVisible({
      timeout: 90_000,
    });
  }
  expect(app.shown.map((t) => t.split("\n")[2] ?? t)).toEqual([
    "transaction",
    "take_office",
    "draw",
    "mint",
    "increment",
    "Pay 90 USDC",
  ]);
});
