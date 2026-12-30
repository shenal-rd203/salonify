import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { localDate } from "../src/lib/shop-time";

nextEnv.loadEnvConfig(process.cwd());
const prisma = new PrismaClient();
const slug = `booking-test-${randomUUID()}`;
const phone = `+94${String(Date.now()).slice(-9)}`;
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
      phoneNumber: "+94112345678",
      settings: {
        create: {
          minNoticeHours: 0,
          bufferMins: 10,
          maxAdvanceDays: 14,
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
          },
          {
            name: "Wash and style",
            durationMins: 45,
            price: 2500,
            category: "LADIES_UNISEX",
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
  const staff = await prisma.staff.create({
    data: {
      shopId,
      name: "Alex",
      services: { create: shop.services.map((s) => ({ serviceId: s.id })) },
    },
  });
  staffId = staff.id;
});

test.afterAll(async () => {
  // Deleting the isolated test shop cascades to its customers, staff, services, and appointments.
  if (shopId) await prisma.shop.delete({ where: { id: shopId } });
  await prisma.$disconnect();
});

test("mobile booking requires explicit staff choice, optional name, confirmation and cancellation", async ({
  page,
}) => {
  await page.goto(`/${slug}`);
  await expect(
    page.getByRole("heading", { name: "Booking Test Salon" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: /Classic cut/ }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Ladies / Unisex Services" }).click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page
    .getByRole("button", { name: "Gents Services", exact: true })
    .click();
  await page.getByRole("button", { name: /Classic cut/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeDisabled();
  await page.getByRole("button", { name: /Alex/ }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.locator(".date-strip button").nth(1).click();
  await page.locator(".time-grid button").first().click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Phone number").fill(phone);
  const alert = page.waitForEvent("dialog");
  await page.getByRole("button", { name: "Confirm booking" }).click();
  const dialog = await alert;
  expect(dialog.message()).toContain("WhatsApp message preview (not sent)");
  expect(dialog.message()).toContain("Rs. 1,500");
  await dialog.accept();
  await expect(
    page.getByRole("heading", { name: "See you at the salon." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "test-results/mobile-confirmation.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: "Manage / cancel appointment" }).click();
  page.once("dialog", (d) => d.accept());
  await page
    .getByRole("button", { name: "Cancel appointment", exact: true })
    .click();
  await expect(page.getByRole("status")).toHaveText(
    "Your appointment has been cancelled.",
  );
  await page.reload();
  await expect(page.getByRole("status")).toHaveText(
    "Your appointment has been cancelled.",
  );
});

test("concurrent booking, retry safety, category validation, Any and cancellation", async ({
  request,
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
    requestId: randomUUID(),
  };
  const mixed = await request.post(url, {
    data: { ...body, serviceIds: [serviceId, otherCategoryId] },
  });
  expect(mixed.status()).toBe(400);
  expect(
    (
      await request.post(url, { data: { ...body, staffId: undefined } })
    ).status(),
  ).toBe(400);
  expect(
    (await request.post(url, { data: { ...body, phone: "" } })).status(),
  ).toBe(400);
  const attempts = [body, { ...body, requestId: randomUUID() }];
  const results = await Promise.all(
    attempts.map((data) => request.post(url, { data })),
  );
  expect(results.map((r) => r.status()).sort()).toEqual([201, 409]);
  const winner = results.findIndex((r) => r.status() === 201);
  const booked = await results[winner].json();
  const retry = await request.post(url, { data: attempts[winner] });
  expect(retry.status()).toBe(201);
  expect((await retry.json()).id).toBe(booked.id);
  expect(
    await prisma.appointment.count({ where: { shopId, status: "BOOKED" } }),
  ).toBe(1);
  const savedBooking = await prisma.appointment.findUnique({
    where: { id: booked.id },
    include: { services: true },
  });
  expect(savedBooking?.source).toBe("WEB");
  expect(Number(savedBooking?.services[0]?.priceAtBooking)).toBe(1500);
  expect(savedBooking?.services[0]?.durationAtBooking).toBe(30);
  expect(
    (await request.post(`/api/bookings/cancel/${booked.manageToken}`)).status(),
  ).toBe(200);
  expect(
    (await request.post(`/api/bookings/cancel/${booked.manageToken}`)).status(),
  ).toBe(200);
  const any = await request.post(url, {
    data: { ...body, staffId: "any", requestId: randomUUID() },
  });
  expect(any.status()).toBe(201);
  expect((await any.json()).staffName).toBe("Alex");
});

test("desktop layout and missing salon", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(`/${slug}`);
  await expect(page.locator(".booking-summary")).toBeVisible();
  await page.screenshot({
    path: "test-results/desktop-booking.png",
    fullPage: true,
  });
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
  // Streamed App Router pages can return HTTP 200 while rendering not-found UI.
  await page.goto("/salon-that-does-not-exist");
  await expect(
    page.getByRole("heading", { name: "Salon not found" }),
  ).toBeVisible();
});
