import { expect, test } from "@playwright/test";

const SIZES = [
  [1517, 717],
  [1280, 640],
  [1440, 900],
  [1920, 1080],
  [768, 1024],
  [390, 844],
  [360, 640],
];

test("on the first screen the drawing never touches the words, the buttons or the plate", async ({ page }) => {
  for (const [width, height] of SIZES) {
    await page.setViewportSize({ width, height });
    await page.goto("/");
    await expect(page.locator(".copy h1")).toBeVisible();
    for (const share of [0, 0.25, 0.5, 0.8]) {
      const gap = await page.evaluate(async (share) => {
        const track = document.querySelector(".hero-track");
        scrollTo(0, (track.offsetHeight - innerHeight) * share);
        await new Promise((r) => setTimeout(r, 300));
        const box = (e) => e.getBoundingClientRect();
        const drawn = [...document.querySelectorAll(".chairs path, .chairs circle, .chairs ellipse")]
          .map(box)
          .filter((r) => r.width);
        return {
          drawn: drawn.length,
          above: Math.min(...drawn.map((r) => r.top)) - box(document.querySelector(".cta")).bottom,
          below: box(document.querySelector(".plate")).top - Math.max(...drawn.map((r) => r.bottom)),
        };
      }, share);
      expect(gap.drawn).toBeGreaterThan(5);
      expect(gap.above, `${width}x${height}`).toBeGreaterThan(8);
      expect(gap.below, `${width}x${height}`).toBeGreaterThan(8);
    }
  }
});

test("a tab left open across a new version fetches it and opens the page", async ({ page }) => {
  await page.goto("/");
  let gone = true;
  await page.route(/assets\/ClubsPage-.*\.js/, (r) =>
    gone ? ((gone = false), r.fulfill({ status: 404, body: "" })) : r.continue(),
  );
  await page.getByRole("link", { name: "Clubs", exact: true }).first().click();
  await expect(page.getByRole("heading", { level: 1, name: "Clubs" })).toBeVisible();
  await expect(page.getByText(/stopped working|did not arrive/)).toHaveCount(0);
  await expect(page).toHaveURL(/\/clubs$/);
  expect(gone).toBe(false);
});

test("if the page's code never arrives, it says so in plain words", async ({ page }) => {
  await page.goto("/");
  await page.route(/assets\/ClubsPage-.*\.js/, (r) => r.abort());
  await page.getByRole("link", { name: "Clubs", exact: true }).first().click();
  await expect(page.getByRole("heading", { name: "Part of this page did not arrive" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Load it again" })).toBeVisible();
});
