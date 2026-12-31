import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, test } from "@playwright/test";

const require = createRequire(new URL("../../app/package.json", import.meta.url));
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");
const pages = ["/", "/handover", "/clubs", "/check", "/give", "/cases", "/break", "/proof", "/found", "/nowhere"];

for (const width of [360, 390, 768, 1024, 1440, 1920])
  test(`${width} px: nothing overflows, nothing is too small, no accessibility faults`, async ({
    browser,
    baseURL,
  }) => {
    const context = await browser.newContext({ baseURL, viewport: { width, height: 900 }, reducedMotion: "reduce" });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    for (const path of pages) {
      await page.goto(path);
      await page.locator("h1").first().waitFor();
      await page.waitForTimeout(800);
      await page.evaluate(axe);
      const found = await page.evaluate(async () => {
        const shown = (e) => {
          const r = e.getBoundingClientRect();
          return r.width && r.height ? r : null;
        };
        const root = document.documentElement;
        return {
          axe: (await globalThis.axe.run()).violations.map((v) => `${v.id}: ${v.nodes[0].html.slice(0, 100)}`),
          sideways: Math.max(0, root.scrollWidth - root.clientWidth),
          smallText: [...document.querySelectorAll("body *")]
            .filter(
              (e) =>
                !e.children.length &&
                e.textContent.trim() &&
                !e.closest("svg, .sr") &&
                parseFloat(getComputedStyle(e).fontSize) < 13,
            )
            .map((e) => e.outerHTML.slice(0, 80)),
          smallTargets: [
            ...document.querySelectorAll(
              "button, summary, input:not([type=checkbox]):not([type=radio]), select, .btn, nav a",
            ),
          ]
            .filter((e) => shown(e)?.height < 44)
            .map((e) => e.outerHTML.slice(0, 80)),
        };
      });
      expect(found, path).toEqual({ axe: [], sideways: 0, smallText: [], smallTargets: [] });
    }
    expect(errors).toEqual([]);
    await context.close();
  });

test("if the script never arrives, the page says so", async ({ page }) => {
  await page.route(/assets\/index.*\.js/, (r) => r.abort());
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Load it again" })).toBeVisible({ timeout: 10_000 });
});
