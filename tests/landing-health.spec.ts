import { test, expect } from "@playwright/test";

test("health endpoint reports db up and landing page renders responsively", async ({
  request,
  page,
}) => {
  const healthRes = await request.get("/api/health");
  expect(healthRes.status()).toBe(200);
  const health = await healthRes.json();
  expect(health.status).toBe("ok");
  expect(health.db).toBe("up");

  // Mobile 390px
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(
    page.getByRole("heading", {
      name: /Your salon’s instant booking link\. Walk-ins in five seconds\./,
    }),
  ).toBeVisible();
  await expect(page.getByText("Create Next App")).toHaveCount(0);
  await expect(
    page.getByRole("link", { name: /Build Your Salon Link/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Explore Live Demo/ }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /Explore Demo Dashboard/ }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  // Desktop 1440px
  await page.setViewportSize({ width: 1440, height: 900 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
