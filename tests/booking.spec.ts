import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { localDate } from "../src/lib/shop-time";

nextEnv.loadEnvConfig(process.cwd());
const prisma = new PrismaClient();
const slug = `booking-test-${randomUUID()}`;
const phone = `+9477${String(Date.now()).slice(-7)}`;
let shopId: string;
let serviceId: string;
let otherCategoryId: string;
let staffId: string;
const tomorrow = new Date(Date.now() + 86400000);
const date = localDate(tomorrow, "Asia/Colombo");

test.beforeAll(async () => {
  const shop = await prisma.shop.create({
    data: {
      slug,
      name: "Booking Test Salon",
      phoneNumber: "+94771234567",
      address: "42 Flower Road, Colombo 07",
      mapsUrl: "https://maps.google.com/?q=6.9126,79.8562",
      timeZone: "Asia/Colombo",
      settings: {
        create: {
          minNoticeHours: 0,
          bufferMins: 10,
          maxAdvanceDays: 14,
          cancelCutoffMins: 60,
          operatingHours: Object.fromEntries(
            [
              "monday",
              "tuesday",
              "wednesday",
              "thursday",
              "friday",
              "saturday",
              "sunday",
            ].map((day) => [day, [{ open: "09:00", close: "17:00" }]]),
          ),
        },
      },
      services: {
        create: [
          {
            name: "Classic cut",
            durationMins: 30,
            price: 1500,
            category: "GENTS",
            isActive: true,
          },
          {
            name: "Wash and style",
            durationMins: 45,
            price: 2500,
            category: "LADIES_UNISEX",
            isActive: true,
          },
        ],
      },
    },
    include: { services: true },
  });
  shopId = shop.id;
  serviceId = shop.services.find((s) => s.category === "GENTS")!.id;
  otherCategoryId = shop.services.find(
    (s) => s.category === "LADIES_UNISEX",
  )!.id;

  // Kasun offers both Gents and Ladies; Nadeesha offers Ladies only.
  // Gents has 1 eligible stylist (tests auto-skip); Ladies has 2 (tests picker).
  const kasun = await prisma.staff.create({
    data: {
      shopId,
      name: "Kasun",
      displayOrder: 1,
      services: { create: shop.services.map((s) => ({ serviceId: s.id })) },
    },
  });
  await prisma.staff.create({
    data: {
      shopId,
      name: "Nadeesha",
      displayOrder: 2,
      services: { create: [{ serviceId: otherCategoryId }] },
    },
  });
  staffId = kasun.id;
});

test.afterAll(async () => {
  // Deleting the isolated test shop cascades to its customers, staff, services, and appointments.
  if (shopId) await prisma.shop.delete({ where: { id: shopId } });
  await prisma.$disconnect();
});

test("mobile booking auto-skips single stylist, validates inline, reschedules, redirects legacy cancel, and cancels", async ({
  page,
}) => {
  // 1. Storefront landing page at /[slug]
  await page.goto(`/${slug}`);
  await expect(
    page.getByRole("heading", { name: "Booking Test Salon" }),
  ).toBeVisible();
  await expect(page.locator(".sf-status-pill").first()).toBeVisible();
  await expect(
    page.getByRole("link", { name: /View on Google Maps/ }),
  ).toBeVisible();
  await expect(page.getByRole("heading", { name: "Opening times" })).toBeVisible();
  await expect(page.getByText("Classic cut")).toBeVisible();

  // Direct service "Book" CTA deep-links to /[slug]/book?serviceId=... and auto-skips single stylist
  const classicRow = page.locator("article.sf-service-row", { hasText: "Classic cut" });
  await classicRow.getByRole("link", { name: "Book" }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/book\\?serviceId=${serviceId}`));
  await expect(
    page.getByRole("heading", { name: "Make time for yourself." }),
  ).toBeVisible();
  await expect(
    page.locator(".booking-panel").getByText(/With Kasun/),
  ).toBeVisible();

  // 2. Navigate to clean /[slug]/book flow via storefront "Book now" button
  await page.goto(`/${slug}`);
  await page.locator(".sf-store-bottom").getByRole("link", { name: "Book now" }).click();
  await expect(page).toHaveURL(new RegExp(`/${slug}/book$`));

  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: /Classic cut/ }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Ladies / Unisex Services" }).click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page
    .getByRole("button", { name: "Gents Services", exact: true })
    .click();
  await page.getByRole("button", { name: /Classic cut/ }).click();

  // Only Kasun offers Classic cut -> jumps straight to Date & time (auto-skip!)
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Make time for yourself." }),
  ).toBeVisible();
  await expect(
    page.locator(".booking-panel").getByText(/With Kasun/),
  ).toBeVisible();

  await page.locator(".date-strip button").nth(1).click();
  await page.locator(".time-grid button").first().click();
  await page.getByRole("button", { name: "Continue" }).click();

  await page.getByLabel("Your name").fill("Nimal Perera");
  await page.getByLabel("WhatsApp number").fill("0771234567");
  await page.getByLabel("Booking note").fill("Short fade on sides");
  await page.getByRole("button", { name: "Confirm booking" }).click();

  await expect(
    page.getByRole("heading", { name: "Booking confirmed." }),
  ).toBeVisible();
  await expect(page.getByText("Note: Short fade on sides")).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/mobile-confirmation.png",
    fullPage: true,
  });

  const manageLink = page.getByRole("link", {
    name: "Manage or reschedule appointment",
  });
  const manageHref = await manageLink.getAttribute("href");
  const token = manageHref!.split("/").pop()!;

  await manageLink.click();
  await expect(page.getByText("Note: Short fade on sides")).toBeVisible();
  const beforeReschedule = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: { startTime: true },
  });

  // Reschedule to another slot on the next day
  await page.getByRole("button", { name: "Reschedule appointment" }).click();
  await page.locator(".reschedule-box .date-strip button").nth(2).click();
  await page.locator(".reschedule-box .time-grid button").first().click();
  await page.getByRole("button", { name: "Confirm new time" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Your appointment has been rescheduled.",
  );

  const afterReschedule = await prisma.appointment.findUnique({
    where: { manageToken: token },
    select: { startTime: true },
  });
  expect(afterReschedule?.startTime.toISOString()).not.toBe(
    beforeReschedule?.startTime.toISOString(),
  );

  // Legacy /cancel/[token] route redirects to /manage/[token]
  await page.goto(`/cancel/${token}`);
  await expect(page).toHaveURL(new RegExp(`/manage/${token}$`));

  // Cancel inline (no window.confirm)
  await page.getByRole("button", { name: "Cancel appointment" }).click();
  await page.getByRole("button", { name: "Yes, cancel appointment" }).click();
  await expect(page.getByRole("status")).toHaveText(
    "Your appointment has been cancelled.",
  );
  await page.reload();
  await expect(page.getByRole("status")).toHaveText(
    "Your appointment has been cancelled.",
  );
});

test("strict validation, concurrency, snapshots, cutoff enforcement, and status guards", async ({
  request,
  page,
}) => {
  const query = `/api/shops/${slug}/availability?date=${date}&serviceId=${serviceId}`;
  const availability = await (await request.get(query)).json();
  expect(availability.timeZone).toBe("Asia/Colombo");
  expect(availability.slots.length).toBeGreaterThan(0);

  const url = `/api/shops/${slug}/bookings`;
  const body = {
    serviceIds: [serviceId],
    staffId,
    date,
    startTime: availability.slots[0].startTime,
    phone,
    name: "Kavinda Silva",
    notes: "Prefer morning",
    requestId: randomUUID(),
  };

  // Strict validation checks
  for (const invalid of [
    { ...body, serviceIds: [serviceId, otherCategoryId] },
    { ...body, staffId: undefined },
    { ...body, phone: "" },
    { ...body, phone: "0112345678" },
    { ...body, phone: "+15551234567" },
    { ...body, name: "" },
    { ...body, name: "   " },
    { ...body, notes: "x".repeat(501) },
  ]) {
    expect((await request.post(url, { data: invalid })).status()).toBe(400);
  }

  // Concurrent booking collision
  const attempts = [body, { ...body, requestId: randomUUID() }];
  const results = await Promise.all(
    attempts.map((data) => request.post(url, { data })),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
  const winner = results.findIndex((r) => r.status() === 201);
  const booked = await results[winner].json();

  // Idempotent retry
  const retry = await request.post(url, { data: attempts[winner] });
  expect(retry.status()).toBe(201);
  expect((await retry.json()).id).toBe(booked.id);

  // Source, notes & snapshot assertions
  const savedBooking = await prisma.appointment.findUnique({
    where: { id: booked.id },
    include: { services: true },
  });
  expect(savedBooking?.source).toBe("WEB");
  expect(savedBooking?.notes).toBe("Prefer morning");
  expect(Number(savedBooking?.services[0]?.priceAtBooking)).toBe(1500);
  expect(savedBooking?.services[0]?.durationAtBooking).toBe(30);

  // Idempotent cancellation
  expect(
    (await request.post(`/api/bookings/cancel/${booked.manageToken}`)).status(),
  ).toBe(200);
  expect(
    (await request.post(`/api/bookings/cancel/${booked.manageToken}`)).status(),
  ).toBe(200);

  // Re-book with staffId: "any"
  const any = await request.post(url, {
    data: { ...body, staffId: "any", requestId: randomUUID() },
  });
  expect(any.status()).toBe(201);
  expect((await any.json()).staffName).toBe("Kasun");

  // Cutoff enforcement: booking starting in 30 mins (inside 60 min cutoff)
  const soonStart = new Date(Date.now() + 30 * 60_000);
  const soonEnd = new Date(soonStart.getTime() + 30 * 60_000);
  const soonAppt = await prisma.appointment.create({
    data: {
      shopId,
      staffId,
      clientName: "Soon Client",
      startTime: soonStart,
      endTime: soonEnd,
      status: "BOOKED",
      source: "WEB",
      services: { create: [{ serviceId }] },
    },
  });
  const soonCancel = await request.post(
    `/api/bookings/cancel/${soonAppt.manageToken}`,
  );
  expect(soonCancel.status()).toBe(409);
  expect((await soonCancel.json()).code).toBe("PAST_CUTOFF");

  const soonReschedule = await request.post(
    `/api/bookings/manage/${soonAppt.manageToken}/reschedule`,
    {
      data: {
        date,
        startTime: availability.slots[1].startTime,
      },
    },
  );
  expect(soonReschedule.status()).toBe(409);

  await page.goto(`/manage/${soonAppt.manageToken}`);
  await expect(page.getByText("Online changes are closed")).toBeVisible();
  await expect(page.getByRole("link", { name: /Call Booking Test Salon/ })).toBeVisible();

  // Status guard: IN_CHAIR and NO_SHOW cannot be cancelled online
  const inChair = await prisma.appointment.create({
    data: {
      shopId,
      staffId,
      startTime: new Date(Date.now() + 2 * 86400000),
      endTime: new Date(Date.now() + 2 * 86400000 + 30 * 60_000),
      status: "IN_CHAIR",
      source: "WEB",
      services: { create: [{ serviceId }] },
    },
  });
  expect(
    (await request.post(`/api/bookings/cancel/${inChair.manageToken}`)).status(),
  ).toBe(409);

  const noShow = await prisma.appointment.create({
    data: {
      shopId,
      staffId,
      startTime: new Date(Date.now() + 3 * 86400000),
      endTime: new Date(Date.now() + 3 * 86400000 + 30 * 60_000),
      status: "NO_SHOW",
      source: "WEB",
      services: { create: [{ serviceId }] },
    },
  });
  expect(
    (await request.post(`/api/bookings/cancel/${noShow.manageToken}`)).status(),
  ).toBe(409);
});

test("multi-staff picker, desktop layout, and missing salon", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/${slug}`);
  await expect(page.locator(".sf-sticky-card")).toBeVisible();
  await page.screenshot({
    path: "test-results/desktop-storefront.png",
    fullPage: true,
  });

  await page.goto(`/${slug}/book`);
  await expect(page.locator(".booking-summary")).toBeVisible();
  await page.screenshot({
    path: "test-results/desktop-booking.png",
    fullPage: true,
  });

  // Selecting Ladies service (2 eligible stylists) shows the Professional step
  await page.getByRole("button", { name: "Ladies / Unisex Services" }).click();
  await page.getByRole("button", { name: /Wash and style/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(
    page.getByRole("heading", { name: "Who would you like to see?" }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Any available professional/ }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: /Kasun/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Nadeesha/ })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "test-results/mobile-booking.png",
    fullPage: true,
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  await page.goto(`/${slug}`);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);

  // Streamed App Router pages can return HTTP 200 while rendering not-found UI.
  await page.goto("/salon-that-does-not-exist");
  await expect(
    page.getByRole("heading", { name: "Salon not found" }),
  ).toBeVisible();
});
