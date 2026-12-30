import type { Prisma } from "@prisma/client";
import {
  AvailabilityInputError,
  dateBounds,
  generateAvailability,
} from "./availability";
import { shopTimeZone } from "./shop-time";

export class BookingError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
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
    include: {
      settings: true,
      services: { where: { id: { in: serviceIds }, isActive: true } },
      staff: {
        where: { isActive: true, ...(staffId ? { id: staffId } : {}) },
        include: {
          services: true,
          dailySchedules: { where: { date: new Date(date) } },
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
  const appointments = await db.appointment.findMany({
    where: {
      shopId: shop.id,
      staffId: { in: shop.staff.map((s) => s.id) },
      ...(excludeAppointmentId ? { id: { not: excludeAppointmentId } } : {}),
      status: { not: "CANCELLED" },
      startTime: { lt: bounds.end },
      endTime: {
        gt: new Date(
          bounds.start.getTime() - shop.settings.bufferMins * 60_000,
        ),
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
