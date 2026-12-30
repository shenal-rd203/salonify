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

test("superadmin lands on /superadmin, switches salons via ?shopId, onboards, and owner edits settings live", async ({
  page,
}) => {
  test.setTimeout(120000);

  // 1. Login as SUPER_ADMIN -> lands on /superadmin (not salon #1)
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(superEmail);
  await page.getByLabel("Password").fill(superPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/superadmin$/);
  await expect(page.getByText("Salonify · Super Admin")).toBeVisible();

  // Visiting /admin without ?shopId= as SUPER_ADMIN redirects back to /superadmin
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/superadmin$/);

  // 2. Click "+ Onboard Salon" from /superadmin and create a salon
  await page.getByRole("link", { name: "+ Onboard Salon" }).click();
  await expect(page).toHaveURL(/\/superadmin\/onboard$/);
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

  // 3. Return to /superadmin, search the new salon, open its dashboard & settings via ?shopId=
  await page.getByRole("link", { name: "All Salons", exact: true }).click();
  await expect(page).toHaveURL(/\/superadmin$/);
  await page.getByLabel("Search salons").fill("Cinnamon Glow Studio");
  const salonCard = page.locator("article", { hasText: "Cinnamon Glow Studio" });
  await expect(salonCard).toBeVisible();
  await salonCard.getByRole("link", { name: "Open Dashboard" }).click();
  await expect(page).toHaveURL(/\/admin\?shopId=/);
  await expect(page.getByText("Cinnamon Glow Studio")).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/admin\/settings\?shopId=/);
  await expect(page.getByText("Cinnamon Glow Studio · Settings")).toBeVisible();

  // 4. Verify public booking page immediately reflects onboarded salon
  await page.goto(`/${newSlug}`);
  await expect(
    page.getByRole("heading", { name: "Cinnamon Glow Studio" }),
  ).toBeVisible();
  await expect(page.getByText("Classic Cut")).toBeVisible();
  await expect(page.getByText("Rs. 1,800")).toBeVisible();

  // 5. Sign out superadmin & sign in as the new salon OWNER -> lands directly on their /admin
  await page.request.post("/api/admin/auth/logout");
  await page.goto("/admin/login");
  await page.getByLabel("Email").fill(ownerEmail);
  await page.getByLabel("Password").fill(ownerPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);

  // 6. Role isolation: OWNER sees "Super Admin Only" on /superadmin and gets 403 on onboard API
  await page.goto("/superadmin");
  await expect(page.getByRole("heading", { name: "Super Admin Only" })).toBeVisible();
  const forbidden = await page.request.post("/api/superadmin/onboard", {
    data: {},
  });
  expect(forbidden.status()).toBe(403);

  // 7. Open /admin/settings and edit profile, Maps pin, cancel cutoff
  await page.goto("/admin");
  await page.getByRole("link", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/admin\/settings$/);

  await page.getByLabel("Salon Name").fill("Cinnamon Glow Colombo");
  await page
    .getByLabel("Google Maps URL")
    .fill("https://maps.google.com/?q=6.9126,79.8562");
  await page.getByLabel("Cancel Cutoff (mins)").fill("90");
  await page.getByRole("button", { name: "Save Shop & Hours" }).click();
  await expect(page.getByText("Shop profile & operating hours saved.")).toBeVisible();

  // Add, edit, and remove a gallery photo immediately
  const galleryUrl1 = "https://images.unsplash.com/photo-1585747860715-2ba37e788b70?auto=format&fit=crop&w=800&q=80";
  const galleryUrl2 = "https://images.unsplash.com/photo-1560066984-138dadb4c035?auto=format&fit=crop&w=800&q=80";
  await page.getByLabel("Add gallery photo URL").fill(galleryUrl1);
  await page.getByRole("button", { name: "+ Add", exact: true }).click();
  await expect(page.getByText("Gallery photo added.")).toBeVisible();

  const galleryInput = page.getByLabel("Gallery photo 1 URL");
  await galleryInput.fill(galleryUrl2);
  await page.locator(".settings-gallery-row").getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Gallery photo updated.")).toBeVisible();

  await page.locator(".settings-gallery-row").getByRole("button", { name: "Remove" }).click();
  await expect(page.getByText("Gallery photo removed.")).toBeVisible();

  // 8. Add "Express Trim", edit it & remove its image, archive "Classic Cut", and delete a temp service
  await page.getByRole("button", { name: "Services & Skills" }).click();
  await page.getByLabel("Service Name").fill("Express Trim");
  await page.getByLabel("Duration (mins)").fill("15");
  await page.getByLabel("Price (LKR)").fill("900");
  await page.getByLabel("Image URL (optional)").fill(galleryUrl1);
  await page.getByRole("button", { name: "+ Add Service" }).click();
  await expect(page.getByText('Added service "Express Trim".')).toBeVisible();

  const expressCard = page.locator("article", { hasText: "Express Trim" });
  await expressCard.getByRole("button", { name: "Edit" }).click();
  await expressCard.getByLabel("Description (optional)").fill("Quick tidy cut");
  await expressCard.getByRole("button", { name: "Remove image" }).click();
  await expressCard.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText('Saved changes to "Express Trim".')).toBeVisible();
  await expect(expressCard.getByText("Quick tidy cut")).toBeVisible();
  await expect(expressCard.locator("img")).toHaveCount(0);

  // Add & delete an unused service
  await page.getByLabel("Service Name").fill("Temp Service");
  await page.getByRole("button", { name: "+ Add Service" }).click();
  await expect(page.getByText('Added service "Temp Service".')).toBeVisible();
  const tempSvcCard = page.locator("article", { hasText: "Temp Service" });
  await tempSvcCard.getByRole("button", { name: "Delete" }).click();
  await tempSvcCard.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.getByText('Deleted service "Temp Service".')).toBeVisible();
  await expect(tempSvcCard).toHaveCount(0);

  const classicCard = page.locator("article", { hasText: "Classic Cut" });
  await classicCard.getByRole("button", { name: "Archive" }).click();
  await expect(page.getByText('Archived "Classic Cut".')).toBeVisible();

  // Edit & delete an unused stylist
  await page.getByRole("button", { name: "Staff" }).click();
  await page.getByLabel("Name", { exact: true }).fill("Temp Stylist");
  await page.getByLabel("Role / Title (optional)").fill("Junior Barber");
  await page.getByLabel("Avatar URL (optional)").fill(galleryUrl2);
  await page.getByRole("button", { name: "+ Add Stylist" }).click();
  await expect(page.getByText('Added stylist "Temp Stylist".')).toBeVisible();
  const tempStaffCard = page.locator("article", { hasText: "Temp Stylist" });
  await tempStaffCard.getByRole("button", { name: "Edit" }).click();
  await tempStaffCard.getByLabel("Role / Title (optional)").fill("Senior Barber");
  await tempStaffCard.getByRole("button", { name: "Remove photo" }).click();
  await tempStaffCard.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText('Saved changes to "Temp Stylist".')).toBeVisible();
  await expect(tempStaffCard.getByText(/Senior Barber/)).toBeVisible();
  await tempStaffCard.getByRole("button", { name: "Delete" }).click();
  await tempStaffCard.getByRole("button", { name: "Confirm delete" }).click();
  await expect(page.getByText('Deleted stylist "Temp Stylist".')).toBeVisible();
  await expect(tempStaffCard).toHaveCount(0);

  // 9. Verify storefront reflects updated name, Maps link, new service, and hides archived service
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
