import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/lib/password";
import { localDate } from "../src/lib/shop-time";

nextEnv.loadEnvConfig(process.cwd());
const prisma = new PrismaClient();

const runId = randomUUID().slice(0, 8);
const slugA = `admin-test-a-${runId}`;
const slugB = `admin-test-b-${runId}`;
const emailA = `owner-a-${runId}@test.lk`;
const passwordA = "TestPass123!";

let shopAId: string;
let shopBId: string;
let shopBApptId: string;
let staffA1Id: string;
let serviceAId: string;

const tomorrow = new Date(Date.now() + 86_400_000);
const tomorrowStr = localDate(tomorrow, "Asia/Colombo");

test.beforeAll(async () => {
  const fullWeekHours = Object.fromEntries(
    [
      "monday",
      "tuesday",
      "wednesday",
      "thursday",
      "friday",
      "saturday",
      "sunday",
    ].map((day) => [day, [{ open: "00:00", close: "24:00" }]]),
  );

  const shopA = await prisma.shop.create({
    data: {
      slug: slugA,
      name: "Admin Test Salon A",
      phoneNumber: "+94771111111",
      timeZone: "Asia/Colombo",
      settings: {
        create: {
          minNoticeHours: 0,
          bufferMins: 10,
          maxAdvanceDays: 14,
          cancelCutoffMins: 60,
          isBookingOpen: true,
          operatingHours: fullWeekHours,
        },
      },
      services: {
        create: [
          {
            name: "Haircut",
            durationMins: 30,
            price: 1500,
            category: "GENTS",
            isActive: true,
          },
        ],
      },
    },
    include: { services: true },
  });
  shopAId = shopA.id;
  serviceAId = shopA.services[0].id;

  const staff1 = await prisma.staff.create({
    data: {
      shopId: shopAId,
      name: "Ruwan",
      displayOrder: 1,
      services: { create: [{ serviceId: serviceAId }] },
    },
  });
  staffA1Id = staff1.id;

  await prisma.staff.create({
    data: {
      shopId: shopAId,
      name: "Tharushi",
      displayOrder: 2,
    },
  });

  await prisma.adminUser.create({
    data: {
      shopId: shopAId,
      email: emailA,
      name: "Ruwan Owner",
      role: "OWNER",
      passwordHash: hashPassword(passwordA),
      isActive: true,
    },
  });

  // Separate tenant shop B for isolation checks
  const shopB = await prisma.shop.create({
    data: {
      slug: slugB,
      name: "Admin Test Salon B",
      phoneNumber: "+94772222222",
      timeZone: "Asia/Colombo",
      settings: {
        create: {
          operatingHours: fullWeekHours,
        },
      },
    },
  });
  shopBId = shopB.id;
  const staffB = await prisma.staff.create({
    data: { shopId: shopBId, name: "Other Stylist" },
  });
  const apptB = await prisma.appointment.create({
    data: {
      shopId: shopBId,
      staffId: staffB.id,
      clientName: "Shop B Client",
      startTime: new Date(Date.now() + 86_400_000),
      endTime: new Date(Date.now() + 86_400_000 + 30 * 60_000),
      status: "BOOKED",
      source: "WEB",
    },
  });
  shopBApptId = apptB.id;
});

test.afterAll(async () => {
  if (shopAId) await prisma.shop.delete({ where: { id: shopAId } });
  if (shopBId) await prisma.shop.delete({ where: { id: shopBId } });
  await prisma.$disconnect();
});

test("admin auth, quick add, status & strikes, attendance, pause switch, delay, and tenant isolation", async ({
  page,
}) => {
  test.setTimeout(120000);
  // 1. Auth protection
  const unauthRes = await page.request.get("/api/admin/schedule");
  expect(unauthRes.status()).toBe(401);

  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);

  // Wrong password fails
  await page.getByLabel("Email").fill(emailA);
  await page.getByLabel("Password").fill("wrong-password");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.locator(".admin-alert")).toHaveText(
    "Invalid email or password",
  );

  // Valid login redirects to /admin
  await page.getByLabel("Password").fill(passwordA);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByText("Admin Test Salon A")).toBeVisible();

  // Switch date to tomorrow so delay/availability tests never race midnight
  await page.getByLabel("Schedule date").fill(tomorrowStr);

  // 2. Quick Add: PHONE booking at 10:00
  await page.getByRole("button", { name: "Quick Add" }).click();
  await page.getByLabel("Start Time").fill("10:00");
  await page.getByRole("button", { name: /Haircut \(30m\)/ }).click();
  await page.getByLabel("Client Name (optional)").fill("Amila");
  await page.getByLabel("WhatsApp Mobile (optional)").fill("0771234567");
  await page.getByRole("button", { name: "Save Booking" }).click();

  await expect(page.getByText("Amila")).toBeVisible();

  // Overlap conflict on same stylist/time, then allow overlap override
  await page.getByRole("button", { name: "Quick Add" }).click();
  await page.getByRole("button", { name: "Walk-In" }).click();
  await page.getByLabel("Start Time").fill("10:15");
  await page.getByLabel("Client Name (optional)").fill("Walkin Overlap");
  await page.getByRole("button", { name: "Save Booking" }).click();
  await expect(
    page.getByRole("button", { name: "Save anyway (allow overlap)" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save anyway (allow overlap)" }).click();
  await expect(page.getByText("Walkin Overlap")).toBeVisible();

  // Quick Add: Time BLOCK at 11:00 for 60m -> removes 11:00 slot from public availability
  await page.getByRole("button", { name: "Quick Add" }).click();
  await page.getByRole("button", { name: "Time Block" }).click();
  await page.getByLabel("Start Time").fill("11:00");
  await page.getByRole("button", { name: "60m" }).click();
  await page.getByLabel("Reason (optional)").fill("Lunch Break");
  await page.getByRole("button", { name: "Save Time Block" }).click();
  await expect(page.getByText("Lunch Break")).toBeVisible();

  const availWithBlock = await (
    await page.request.get(
      `/api/shops/${slugA}/availability?date=${tomorrowStr}&serviceId=${serviceAId}`,
    )
  ).json();
  // 11:00 SLST = 05:30 UTC
  expect(
    availWithBlock.slots.some(
      (s: { startTime: string }) => s.startTime === `${tomorrowStr}T05:30:00.000Z`,
    ),
  ).toBe(false);

  // 3. One-tap status progression, confirmation popups & undo / strike tracking
  const amilaCard = page.locator("article", { hasText: "Amila" });
  await amilaCard.getByRole("button", { name: "No-Show" }).click();
  await page.getByRole("button", { name: "Confirm No-Show" }).click();
  await expect(amilaCard.getByText("⚠ 1 no-show")).toBeVisible();

  const customerAfterNoShow = await prisma.customer.findUnique({
    where: {
      shopId_phoneNumber: { shopId: shopAId, phoneNumber: "+94771234567" },
    },
  });
  expect(customerAfterNoShow?.noShowStrikes).toBe(1);

  await amilaCard.getByRole("button", { name: "Undo No-Show" }).click();
  await expect(amilaCard.getByText("⚠ 1 no-show")).toHaveCount(0);

  await amilaCard.getByRole("button", { name: "In Chair" }).click();
  await expect(amilaCard.locator(".admin-badge", { hasText: "IN CHAIR" })).toBeVisible();
  await amilaCard.getByRole("button", { name: "Complete" }).click();
  await expect(amilaCard.locator(".admin-badge", { hasText: "COMPLETED" })).toBeVisible();
  await amilaCard.getByRole("button", { name: "Back to In Chair" }).click();
  await expect(amilaCard.locator(".admin-badge", { hasText: "IN CHAIR" })).toBeVisible();
  await amilaCard.getByRole("button", { name: "Complete" }).click();
  await expect(amilaCard.locator(".admin-badge", { hasText: "COMPLETED" })).toBeVisible();

  // Remove and restore time block with confirmation popup
  const blockCard = page.locator("article", { hasText: "Lunch Break" });
  await blockCard.getByRole("button", { name: "Remove Block" }).click();
  await page.getByRole("button", { name: "Confirm Remove Block" }).click();
  await expect(blockCard.locator(".admin-badge", { hasText: "CANCELLED" })).toBeVisible();
  await blockCard.getByRole("button", { name: "Restore Block" }).click();
  await expect(blockCard.locator(".admin-badge", { hasText: "BLOCKED" })).toBeVisible();

  // 4. "Who's In Today" toggle disables Ruwan's availability
  const controls = page.getByLabel("Daily operational controls");
  await controls.getByRole("button", { name: /Ruwan/ }).click();
  await expect(controls.getByRole("button", { name: /✕ Ruwan/ })).toBeVisible();
  const availOff = await (
    await page.request.get(
      `/api/shops/${slugA}/availability?date=${tomorrowStr}&serviceId=${serviceAId}`,
    )
  ).json();
  expect(availOff.slots.length).toBe(0);

  // Re-enable Ruwan
  await controls.getByRole("button", { name: /✕ Ruwan/ }).click();
  await expect(controls.getByRole("button", { name: /✓ Ruwan/ })).toBeVisible();

  // 5. Emergency Shop Delay (+15m) shifts future BOOKED appointment
  const delayApptStart = new Date(`${tomorrowStr}T09:00:00.000Z`);
  const delayAppt = await prisma.appointment.create({
    data: {
      shopId: shopAId,
      staffId: staffA1Id,
      clientName: "Delay Target",
      startTime: delayApptStart,
      endTime: new Date(delayApptStart.getTime() + 30 * 60_000),
      status: "BOOKED",
      source: "WEB",
    },
  });
  await page.getByRole("button", { name: "+15m Delay" }).click();
  await page.getByRole("button", { name: "Confirm +15m Delay" }).click();
  await expect(page.getByText(/Shifted \d+ appointment/)).toBeVisible();

  const shifted = await prisma.appointment.findUnique({
    where: { id: delayAppt.id },
    select: { startTime: true },
  });
  expect(shifted?.startTime.getTime()).toBe(
    delayApptStart.getTime() + 15 * 60_000,
  );

  // 6. Pause Online Bookings switch reflects on /[slug]
  await page.getByRole("button", { name: "Online: Open" }).click();
  await expect(page.getByRole("button", { name: "Online: Paused" })).toBeVisible();

  await page.goto(`/${slugA}`);
  await expect(
    page.getByRole("heading", { name: "Online booking is currently paused" }),
  ).toBeVisible();

  await page.goto("/admin");
  await page.getByRole("button", { name: "Online: Paused" }).click();
  await expect(page.getByRole("button", { name: "Online: Open" })).toBeVisible();

  // 7. Multi-tenant isolation: shopA owner gets 404 touching shopB appointment
  const crossTenantRes = await page.request.patch(
    `/api/admin/appointments/${shopBApptId}/status`,
    { data: { status: "CANCELLED", shopId: shopBId } },
  );
  expect(crossTenantRes.status()).toBe(404);

  // 8. Logout redirects back to login
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/login$/);
});
