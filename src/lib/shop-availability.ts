import type { Prisma } from "@prisma/client";
import {
  AvailabilityInputError,
  dateBounds,
  generateAvailability,
  validateDate,
} from "./availability";
import {
  getCachedShopBusyWindow,
  getCachedShopCatalog,
} from "./shop-cache";
import { shopTimeZone } from "./shop-time";

export class BookingError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

export type AvailabilitySlot = {
  startTime: string;
  endTime: string;
  staffIds: string[];
};

const MAX_AVAILABILITY_DAYS = 14;
const LOOKBACK_MS = 24 * 60 * 60_000;

function addDaysToIsoDate(date: string, deltaDays: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

export function parseAvailabilityDays(rawDays: string | null): number | null {
  if (rawDays === null || rawDays.trim() === "") return null;
  if (!/^\d+$/.test(rawDays.trim())) {
    throw new AvailabilityInputError(`days must be an integer between 1 and ${MAX_AVAILABILITY_DAYS}`);
  }
  const parsed = Number(rawDays.trim());
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_AVAILABILITY_DAYS) {
    throw new AvailabilityInputError(`days must be an integer between 1 and ${MAX_AVAILABILITY_DAYS}`);
  }
  return parsed;
}

export async function shopAvailability(
  db: Prisma.TransactionClient,
  slug: string,
  date: string,
  serviceIds: string[],
  staffId?: string,
  excludeAppointmentId?: string,
) {
  const bounds = dateBounds(date);
  const shop = await db.shop.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      address: true,
      mapsUrl: true,
      timeZone: true,
      settings: {
        select: {
          minNoticeHours: true,
          maxAdvanceDays: true,
          bufferMins: true,
          cancelCutoffMins: true,
          isBookingOpen: true,
          operatingHours: true,
        },
      },
      services: {
        where: { id: { in: serviceIds }, isActive: true },
        select: {
          id: true,
          name: true,
          price: true,
          durationMins: true,
          category: true,
        },
      },
      staff: {
        where: { isActive: true, ...(staffId ? { id: staffId } : {}) },
        select: {
          id: true,
          name: true,
          isActive: true,
          services: { select: { serviceId: true } },
          dailySchedules: {
            where: { date: new Date(date) },
            select: { isWorking: true },
          },
        },
      },
    },
  });
  if (!shop) throw new BookingError("Salon not found", 404);
  if (!shop.settings)
    throw new BookingError("Salon booking is not configured", 503);
  if (shop.services.length !== serviceIds.length || !serviceIds.length)
    throw new AvailabilityInputError("Select valid services from this salon");
  if (new Set(shop.services.map((s) => s.category)).size !== 1)
    throw new AvailabilityInputError(
      "Choose services from one category per booking",
    );
  const bufferMs = shop.settings.bufferMins * 60_000;
  const appointments = await db.appointment.findMany({
    where: {
      shopId: shop.id,
      staffId: { in: shop.staff.map((s) => s.id) },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      status: { not: "CANCELLED" },
      startTime: {
        gte: new Date(bounds.start.getTime() - LOOKBACK_MS - bufferMs),
        lt: bounds.end,
      },
      endTime: {
        gt: new Date(bounds.start.getTime() - bufferMs),
      },
    },
    select: { staffId: true, startTime: true, endTime: true, status: true },
  });
  const availability = generateAvailability({
    date,
    serviceIds,
    staffId,
    timeZone: shopTimeZone(slug, shop.timeZone),
    settings: shop.settings,
    services: shop.services,
    appointments,
    staff: shop.staff.map((s) => ({
      id: s.id,
      isActive: s.isActive,
      serviceIds: s.services.map((s) => s.serviceId),
      isWorking: s.dailySchedules[0]?.isWorking,
    })),
  });
  return { shop, availability };
}

export async function loadCachedShopAvailabilityRange({
  slug,
  startDate,
  days,
  serviceIds,
  staffId,
  excludeAppointmentId,
}: {
  slug: string;
  startDate: string;
  days: number;
  serviceIds: string[];
  staffId?: string;
  excludeAppointmentId?: string;
}) {
  validateDate(startDate);
  if (!Number.isSafeInteger(days) || days < 1 || days > MAX_AVAILABILITY_DAYS) {
    throw new AvailabilityInputError(
      `days must be an integer between 1 and ${MAX_AVAILABILITY_DAYS}`,
    );
  }

  const tTotalStart = performance.now();
  const tCatalogStart = performance.now();
  const catalog = await getCachedShopCatalog(slug);
  const catalogMs = performance.now() - tCatalogStart;
  if (!catalog) throw new BookingError("Salon not found", 404);
  if (!catalog.settings) {
    throw new BookingError("Salon booking is not configured", 503);
  }

  const selectedServices = catalog.services.filter((s) =>
    serviceIds.includes(s.id),
  );
  if (selectedServices.length !== serviceIds.length || !serviceIds.length) {
    throw new AvailabilityInputError("Select valid services from this salon");
  }
  if (new Set(selectedServices.map((s) => s.category)).size !== 1) {
    throw new AvailabilityInputError(
      "Choose services from one category per booking",
    );
  }

  const timeZone = shopTimeZone(slug, catalog.timeZone);
  const settings = catalog.settings;
  const candidateStaff = staffId
    ? catalog.staff.filter((s) => s.id === staffId)
    : catalog.staff;
  const eligibleStaff = candidateStaff.filter((s) =>
    serviceIds.every((id) => s.serviceIds.includes(id)),
  );
  const eligibleStaffIdSet = new Set(eligibleStaff.map((s) => s.id));

  const dates = Array.from({ length: days }, (_, i) =>
    addDaysToIsoDate(startDate, i),
  );
  const firstBounds = dateBounds(dates[0]);
  const lastBounds = dateBounds(dates[dates.length - 1]);
  const bufferMs = settings.bufferMins * 60_000;
  const startLowerBound = new Date(
    firstBounds.start.getTime() - LOOKBACK_MS - bufferMs,
  );
  const endAfter = new Date(firstBounds.start.getTime() - bufferMs);

  const tBusyStart = performance.now();
  const busy =
    settings.isBookingOpen && eligibleStaffIdSet.size > 0
      ? await getCachedShopBusyWindow({
          slug,
          shopId: catalog.id,
          startDate: dates[0],
          endDate: dates[dates.length - 1],
          startLowerBoundIso: startLowerBound.toISOString(),
          endUpperBoundIso: lastBounds.end.toISOString(),
          endAfterIso: endAfter.toISOString(),
        })
      : { dailySchedules: [], appointments: [] };
  const busyMs = performance.now() - tBusyStart;

  const tComputeStart = performance.now();
  const workingByStaffDate = new Map<string, boolean>();
  for (const row of busy.dailySchedules) {
    if (eligibleStaffIdSet.has(row.staffId)) {
      workingByStaffDate.set(`${row.staffId}:${row.date}`, row.isWorking);
    }
  }

  const filteredAppointments = busy.appointments
    .filter(
      (a) =>
        eligibleStaffIdSet.has(a.staffId) &&
        (!excludeAppointmentId || a.id !== excludeAppointmentId),
    )
    .map((a) => ({
      staffId: a.staffId,
      startTime: new Date(a.startTime),
      endTime: new Date(a.endTime),
      status: a.status,
    }));

  const now = new Date();
  const byDay: Record<string, AvailabilitySlot[]> = {};
  let durationMins = 0;
  let slotIntervalMins = 15;

  for (const d of dates) {
    const generated = generateAvailability({
      date: d,
      serviceIds,
      staffId,
      timeZone,
      now,
      settings,
      services: selectedServices,
      appointments: filteredAppointments,
      staff: eligibleStaff.map((s) => ({
        id: s.id,
        isActive: s.isActive,
        serviceIds: s.serviceIds,
        isWorking: workingByStaffDate.get(`${s.id}:${d}`),
      })),
    });
    byDay[d] = generated.slots;
    durationMins = generated.durationMins;
    slotIntervalMins = generated.slotIntervalMins;
  }
  const computeMs = performance.now() - tComputeStart;
  const totalMs = performance.now() - tTotalStart;

  return {
    date: dates[0],
    timeZone,
    durationMins,
    slotIntervalMins,
    slots: byDay[dates[0]] ?? [],
    days: byDay,
    timings: { catalogMs, busyMs, computeMs, totalMs },
  };
}
