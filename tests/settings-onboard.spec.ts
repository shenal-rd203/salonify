import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/lib/password";

nextEnv.loadEnvConfig(process.cwd());
const prisma = new PrismaClient();

const runId = randomUUID().slice(0, 8);
const superEmail = `super-${runId}@test.lk`;
const superPassword = "SuperPassword123!";
const newSlug = `onboard-test-${runId}`;
const ownerEmail = `owner-${runId}@cinnamon.lk`;
const ownerPassword = "OwnerPassword123!";

test.beforeAll(async () => {
  await prisma.adminUser.create({
    data: {
      shopId: null,
      email: superEmail,
      name: "Test Super Admin",
      role: "SUPER_ADMIN",
      passwordHash: hashPassword(superPassword),
      isActive: true,
    },
  });
});

test.afterAll(async () => {
  await prisma.shop.deleteMany({ where: { slug: newSlug } });
  await prisma.adminUser.deleteMany({ where: { email: superEmail } });
  await prisma.$disconnect();
});

test("superadmin onboards a Sri Lankan salon and owner edits settings, services, and skills live", async ({
  page,
}) => {
  test.setTimeout(120000);

  // 1. Login as SUPER_ADMIN
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(superEmail);
  await page.getByLabel("Password").fill(superPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // 2. Navigate to /superadmin/onboard and create a salon
  await page.goto("/superadmin/onboard");
  await expect(
    page.getByText("White-Glove Salon Onboarding"),
  ).toBeVisible();

  await page.getByLabel("Salon Name").fill("Cinnamon Glow Studio");
  await page.getByLabel("Booking URL Slug").fill(newSlug);
  await page.getByLabel("WhatsApp / Phone").fill("+94771234567");
  await page.getByLabel("Owner Name").fill("Nadeesha");
  await page.getByLabel("Owner Email").fill(ownerEmail);
  await page.getByLabel("Temporary Password").fill(ownerPassword);
  await page.getByLabel("Stylist 1 name").fill("Dilshan");
  await page.getByLabel("Service 1 name").fill("Classic Cut");
  await page.getByLabel("Service 1 duration").fill("30");
  await page.getByLabel("Service 1 price").fill("1800");
  await page.getByRole("button", { name: "Create Salon" }).click();

  await expect(
    page.getByRole("heading", { name: "Cinnamon Glow Studio is live!" }),
  ).toBeVisible();

  // 3. Verify public booking page immediately reflects onboarded salon
  await page.goto(`/${newSlug}`);
  await expect(
    page.getByRole("heading", { name: "Cinnamon Glow Studio" }),
  ).toBeVisible();
  await expect(page.getByText("Classic Cut")).toBeVisible();
  await expect(page.getByText("Rs. 1,800")).toBeVisible();

  // 4. Sign out superadmin & sign in as the new salon OWNER
  await page.request.post("/api/admin/auth/logout");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password").fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // 5. Role isolation: OWNER gets 403 calling /api/superadmin/onboard
  const forbidden = await page.request.post("/api/superadmin/onboard", {
    data: {},
  });
  expect(forbidden.status()).toBe(403);

  // 6. Open /admin/settings and edit profile, Maps pin, cancel cutoff
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);

  await page.getByLabel("Salon Name").fill("Cinnamon Glow Colombo");
  await page
    .getByLabel("Google Maps URL")
    .fill("https://maps.google.com/?q=6.9126,79.8562");
  await page.getByLabel("Cancel Cutoff (mins)").fill("90");
  await page.getByRole("button", { name: "Save Shop & Hours" }).click();
  await expect(page.getByText("Shop profile & operating hours saved.")).toBeVisible();

  // 7. Add "Express Trim" and archive "Classic Cut"
  await page.getByRole("button", { name: "Services & Skills" }).click();
  await page.getByLabel("Service Name").fill("Express Trim");
  await page.getByLabel("Duration (mins)").fill("15");
  await page.getByLabel("Price (LKR)").fill("900");
  await page.getByRole("button", { name: "+ Add Service" }).click();
  await expect(page.getByText('Added service "Express Trim".')).toBeVisible();

  const classicCard = page.locator("article", { hasText: "Classic Cut" });
  await classicCard.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText('Archived "Classic Cut".')).toBeVisible();

  // 8. Verify storefront reflects updated name, Maps link, new service, and hides archived service
  await page.goto(`/${newSlug}`);
  await expect(
    page.getByRole("heading", { name: "Cinnamon Glow Colombo" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: /View on Google Maps/ }),
  ).toBeVisible();
  await expect(page.getByText("Express Trim")).toBeVisible();
  await expect(page.getByText("Rs. 900")).toBeVisible();
  await expect(page.getByText("Classic Cut")).toHaveCount(0);
});
