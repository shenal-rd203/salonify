import { prisma } from "./prisma";
import { shopTimeZone } from "./shop-time";
import { formatSalonDateTime, sendWhatsAppNotification } from "./whatsapp";

const MINUTE_MS = 60_000;
const MAX_FAILED_ATTEMPTS = 3;

export function getReminderWindow(now = new Date()) {
  return {
    windowStart: new Date(now.getTime() + 90 * MINUTE_MS),
    windowEnd: new Date(now.getTime() + 135 * MINUTE_MS),
  };
}

export function isWithinReminderWindow(startTime: Date, now = new Date()): boolean {
  const { windowStart, windowEnd } = getReminderWindow(now);
  return (
    startTime.getTime() >= windowStart.getTime() &&
    startTime.getTime() <= windowEnd.getTime()
  );
}

export async function runTwoHourReminders(baseUrl: string, now = new Date()) {
  const { windowStart, windowEnd } = getReminderWindow(now);

  const candidates = await prisma.appointment.findMany({
    where: {
      status: "BOOKED",
      reminderSentAt: null,
      customerId: { not: null },
      startTime: {
        gte: windowStart,
        lte: windowEnd,
      },
    },
    include: {
      shop: { select: { id: true, slug: true, name: true, timeZone: true } },
      staff: { select: { name: true } },
      customer: { select: { name: true, phoneNumber: true } },
    },
    orderBy: { startTime: "asc" },
    take: 200,
  });

  let sent = 0;
  let mocked = 0;
  let failed = 0;
  let skipped = 0;

  for (const appt of candidates) {
    const phone = appt.customer?.phoneNumber;
    if (!phone) {
      skipped++;
      continue;
    }

    const failedCount = await prisma.notificationLog.count({
      where: {
        appointmentId: appt.id,
        type: "REMINDER_2H",
        status: "FAILED",
      },
    });
    if (failedCount >= MAX_FAILED_ATTEMPTS) {
      skipped++;
      continue;
    }

    // Atomic claim prevents duplicate reminders when cron jobs overlap.
    const claimed = await prisma.appointment.updateMany({
      where: {
        id: appt.id,
        status: "BOOKED",
        reminderSentAt: null,
      },
      data: { reminderSentAt: now },
    });
    if (claimed.count !== 1) {
      skipped++;
      continue;
    }

    const timeZone = shopTimeZone(appt.shop.slug, appt.shop.timeZone);
    const manageUrl = appt.manageToken
      ? `${baseUrl}/manage/${appt.manageToken}`
      : `${baseUrl}/${appt.shop.slug}`;

    const result = await sendWhatsAppNotification({
      shopId: appt.shopId,
      appointmentId: appt.id,
      type: "REMINDER_2H",
      recipientPhone: phone,
      params: {
        customerName: appt.clientName || appt.customer?.name || "Guest",
        shopName: appt.shop.name,
        staffName: appt.staff.name,
        dateTime: formatSalonDateTime(appt.startTime, timeZone),
        manageUrl,
      },
    });

    if (result.status === "FAILED") {
      // Release claim so the next cron run can retry (up to MAX_FAILED_ATTEMPTS).
      await prisma.appointment
        .update({
          where: { id: appt.id },
          data: { reminderSentAt: null },
        })
        .catch(() => {});
      failed++;
    } else if (result.status === "MOCKED") {
      mocked++;
    } else {
      sent++;
    }
  }

  return {
    checked: candidates.length,
    sent,
    mocked,
    failed,
    skipped,
  };
}
