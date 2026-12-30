import { test, expect } from "@playwright/test";
import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";
import { randomUUID } from "node:crypto";
import { hashPassword } from "../src/lib/password";
import { localDate } from "../src/lib/shop-time";

nextEnv.loadEnvConfig(process.cwd());
const prisma = new PrismaClient();

const runId = randomUUID().slice(0, 8);
const slug = `notify-test-${runId}`;
const ownerEmail = `notify-owner-${runId}@test.lk`;
const ownerPassword = "OwnerPassword123!";
const customerPhone = `+9477${String(Date.now()).slice(-7)}`;
const cronSecret = process.env.CRON_SECRET?.trim() || "dev-cron-secret";

let shopId: string;
let staffId: string;
let serviceId: string;

const tomorrow = new Date(Date.now() + 86_400_000);
const tomorrowStr = localDate(tomorrow, "Asia/Colombo");
const dayAfter = new Date(Date.now() + 2 * 86_400_000);
const dayAfterStr = localDate(dayAfter, "Asia/Colombo");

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

  const shop = await prisma.shop.create({
    data: {
      slug,
      name: "Notify Test Salon",
      phoneNumber: "+94771234567",
      address: "10 Galle Road, Colombo",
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
  shopId = shop.id;
  serviceId = shop.services[0].id;

  const staff = await prisma.staff.create({
    data: {
      shopId,
      name: "Kasun",
      displayOrder: 1,
      services: { create: [{ serviceId }] },
    },
  });
  staffId = staff.id;

  await prisma.adminUser.create({
    data: {
      shopId,
      email: ownerEmail,
      name: "Notify Owner",
      role: "OWNER",
      passwordHash: hashPassword(ownerPassword),
      isActive: true,
    },
  });
});

test.afterAll(async () => {
  if (shopId) await prisma.shop.delete({ where: { id: shopId } });
  await prisma.$disconnect();
});

test("WhatsApp mock lifecycle, idempotent 2h reminders cron, and rate limiting", async ({
  request,
}) => {
  test.setTimeout(120000);

  // 1. Booking confirmation creates 1 log; idempotent retry does NOT duplicate
  const health = await (await request.get("/api/health")).json();
  const isMockWhatsApp = health.whatsappMode === "mock";

  const avail = await (
    await request.get(
      `/api/shops/${slug}/availability?date=${tomorrowStr}&serviceId=${serviceId}`,
    )
  ).json();
  expect(avail.slots.length).toBeGreaterThan(0);

  const requestId = randomUUID();
  const bookingPayload = {
    serviceIds: [serviceId],
    staffId,
    date: tomorrowStr,
    startTime: avail.slots[0].startTime,
    phone: customerPhone,
    name: "Nimal",
    requestId,
  };
  const bookRes = await request.post(`/api/shops/${slug}/bookings`, {
    data: bookingPayload,
  });
  expect(bookRes.status()).toBe(201);
  const booked = await bookRes.json();

  const retryRes = await request.post(`/api/shops/${slug}/bookings`, {
    data: bookingPayload,
  });
  expect(retryRes.status()).toBe(201);

  expect(
    await prisma.notificationLog.count({
      where: { appointmentId: booked.id, type: "BOOKING_CONFIRMATION" },
    }),
  ).toBe(1);
  const confirmLog = await prisma.notificationLog.findFirst({
    where: { appointmentId: booked.id, type: "BOOKING_CONFIRMATION" },
  });
  if (isMockWhatsApp) {
    expect(confirmLog?.status).toBe("MOCKED");
  } else {
    expect(["SENT", "FAILED"]).toContain(confirmLog?.status);
  }

  // 2. Reschedule creates 1 BOOKING_RESCHEDULED log
  const availDay2 = await (
    await request.get(
      `/api/shops/${slug}/availability?date=${dayAfterStr}&serviceId=${serviceId}`,
    )
  ).json();
  const reschedRes = await request.post(
    `/api/bookings/manage/${booked.manageToken}/reschedule`,
    {
      data: {
        date: dayAfterStr,
        startTime: availDay2.slots[0].startTime,
        staffId,
      },
    },
  );
  expect(reschedRes.status()).toBe(200);
  expect(
    await prisma.notificationLog.count({
      where: { appointmentId: booked.id, type: "BOOKING_RESCHEDULED" },
    }),
  ).toBe(1);

  // 3. Emergency shop delay creates 1 SHOP_DELAY log
  const loginRes = await request.post("/api/admin/auth/login", {
    data: { email: ownerEmail, password: ownerPassword },
    headers: { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200) + 1}` },
  });
  expect(loginRes.status()).toBe(200);

  const delayRes = await request.post("/api/admin/delay", {
    data: { minutes: 15, date: dayAfterStr },
  });
  expect(delayRes.status()).toBe(200);
  const delayJson = await delayRes.json();
  if (isMockWhatsApp) {
    expect(delayJson.notifiedCount).toBeGreaterThanOrEqual(1);
  }
  expect(
    await prisma.notificationLog.count({
      where: { appointmentId: booked.id, type: "SHOP_DELAY" },
    }),
  ).toBe(1);

  // 4. Cancel creates 1 BOOKING_CANCELLED log; repeat cancel does NOT duplicate
  const cancelRes1 = await request.post(
    `/api/bookings/cancel/${booked.manageToken}`,
  );
  expect(cancelRes1.status()).toBe(200);
  const cancelRes2 = await request.post(
    `/api/bookings/cancel/${booked.manageToken}`,
  );
  expect(cancelRes2.status()).toBe(200);
  expect(
    await prisma.notificationLog.count({
      where: { appointmentId: booked.id, type: "BOOKING_CANCELLED" },
    }),
  ).toBe(1);

  // 5. 2-hour reminder cron requires auth and is strictly idempotent
  const unauthCron = await request.post("/api/cron/reminders");
  expect(unauthCron.status()).toBe(401);

  const customer = await prisma.customer.findUnique({
    where: { shopId_phoneNumber: { shopId, phoneNumber: customerPhone } },
  });
  const reminderStart = new Date(Date.now() + 115 * 60_000);
  const reminderAppt = await prisma.appointment.create({
    data: {
      shopId,
      staffId,
      customerId: customer!.id,
      clientName: "Reminder Client",
      startTime: reminderStart,
      endTime: new Date(reminderStart.getTime() + 30 * 60_000),
      status: "BOOKED",
      source: "WEB",
      reminderSentAt: null,
    },
  });

  const cronRes1 = await request.post("/api/cron/reminders", {
    headers: { Authorization: `Bearer ${cronSecret}` },
  });
  expect(cronRes1.status()).toBe(200);

  const afterCron1 = await prisma.appointment.findUnique({
    where: { id: reminderAppt.id },
    select: { reminderSentAt: true },
  });
  if (isMockWhatsApp) {
    expect(afterCron1?.reminderSentAt).not.toBeNull();
  }
  expect(
    await prisma.notificationLog.count({
      where: { appointmentId: reminderAppt.id, type: "REMINDER_2H" },
    }),
  ).toBe(1);

  const cronRes2 = await request.post("/api/cron/reminders", {
    headers: { Authorization: `Bearer ${cronSecret}` },
  });
  expect(cronRes2.status()).toBe(200);
  expect(
    await prisma.notificationLog.count({
      where: { appointmentId: reminderAppt.id, type: "REMINDER_2H" },
    }),
  ).toBe(afterCron1?.reminderSentAt ? 1 : 2);

  // 6. Rate limiting returns 429 + Retry-After on login flood from a unique IP
  const floodIp = `198.51.100.${Math.floor(Math.random() * 40) + 210}`;
  let saw429 = false;
  for (let i = 0; i < 16; i++) {
    const r = await request.post("/api/admin/auth/login", {
      headers: { "x-forwarded-for": floodIp },
      data: { email: "nobody@test.lk", password: "wrong" },
    });
    if (r.status() === 429) {
      expect(r.headers()["retry-after"]).toBeTruthy();
      saw429 = true;
      break;
    }
  }
  expect(saw429).toBe(true);
});
