import { validateDate } from "./availability";
import { localDayUtcBounds } from "./admin-schedule";
import { prisma } from "./prisma";
import { localDate, shopTimeZone } from "./shop-time";

export type AdminSchedulePayload = {
  date: string;
  timeZone: string;
  today: string;
  shop: {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    logoUrl: string | null;
    phoneNumber: string;
    address: string | null;
    mapsUrl: string | null;
    isBookingOpen: boolean;
    bufferMins: number;
    minNoticeHours: number;
    cancelCutoffMins: number;
  };
  staff: {
    id: string;
    name: string;
    title: string | null;
    avatarUrl: string | null;
    isWorking: boolean;
    serviceIds: string[];
  }[];
  services: {
    id: string;
    name: string;
    durationMins: number;
    price: number;
    category: "GENTS" | "LADIES_UNISEX";
  }[];
  appointments: {
    id: string;
    staffId: string;
    staffName: string;
    staffAvatarUrl: string | null;
    clientName: string | null;
    phoneNumber: string | null;
    noShowStrikes: number;
    startTime: string;
    endTime: string;
    status: string;
    source: string;
    notes: string | null;
    totalPrice: number | null;
    services: { id: string; name: string; durationMins: number }[];
  }[];
  remainingBookedCount: number;
};

export async function loadAdminSchedule(
  shopId: string,
  requestedDate?: string | null,
): Promise<AdminSchedulePayload | null> {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    include: {
      settings: true,
      staff: {
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        include: {
          services: { select: { serviceId: true } },
        },
      },
      services: {
        where: { isActive: true },
        orderBy: [{ category: "asc" }, { name: "asc" }],
      },
    },
  });
  if (!shop) return null;

  const timeZone = shopTimeZone(shop.slug, shop.timeZone);
  const today = localDate(new Date(), timeZone);
  const date = requestedDate ? requestedDate : today;
  validateDate(date);

  const staffIds = shop.staff.map((s) => s.id);
  const { start, end } = localDayUtcBounds(date, timeZone);
  const [schedules, appointments] = await Promise.all([
    staffIds.length
      ? prisma.dailyStaffSchedule.findMany({
          where: {
            staffId: { in: staffIds },
            date: new Date(date),
          },
        })
      : Promise.resolve([]),
    prisma.appointment.findMany({
      where: {
        shopId: shop.id,
        startTime: { lt: end },
        endTime: { gt: start },
      },
      orderBy: [{ startTime: "asc" }, { createdAt: "asc" }],
      include: {
        staff: { select: { id: true, name: true, avatarUrl: true } },
        customer: {
          select: { id: true, name: true, phoneNumber: true, noShowStrikes: true },
        },
        services: {
          include: {
            service: { select: { id: true, name: true, durationMins: true } },
          },
        },
      },
    }),
  ]);
  const workingByStaff = new Map(
    schedules.map((s) => [s.staffId, s.isWorking]),
  );

  const now = new Date();
  const remainingBookedCount = appointments.filter(
    (a) => a.status === "BOOKED" && a.startTime >= now,
  ).length;

  return {
    date,
    timeZone,
    today,
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      tagline: shop.tagline,
      logoUrl: shop.logoUrl,
      phoneNumber: shop.phoneNumber,
      address: shop.address,
      mapsUrl: shop.mapsUrl,
      isBookingOpen: shop.settings?.isBookingOpen ?? false,
      bufferMins: shop.settings?.bufferMins ?? 10,
      minNoticeHours: shop.settings?.minNoticeHours ?? 1,
      cancelCutoffMins: shop.settings?.cancelCutoffMins ?? 60,
    },
    staff: shop.staff.map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      avatarUrl: s.avatarUrl,
      isWorking: workingByStaff.get(s.id) ?? true,
      serviceIds: s.services.map((svc) => svc.serviceId),
    })),
    services: shop.services.map((s) => ({
      id: s.id,
      name: s.name,
      durationMins: s.durationMins,
      price: Number(s.price),
      category: s.category,
    })),
    appointments: appointments.map((a) => ({
      id: a.id,
      staffId: a.staffId,
      staffName: a.staff.name,
      staffAvatarUrl: a.staff.avatarUrl,
      clientName: a.clientName ?? a.customer?.name ?? null,
      phoneNumber: a.customer?.phoneNumber ?? null,
      noShowStrikes: a.customer?.noShowStrikes ?? 0,
      startTime: a.startTime.toISOString(),
      endTime: a.endTime.toISOString(),
      status: a.status,
      source: a.source,
      notes: a.notes,
      totalPrice: a.totalPrice !== null ? Number(a.totalPrice) : null,
      services: a.services.map((s) => ({
        id: s.service.id,
        name: s.service.name,
        durationMins: s.durationAtBooking ?? s.service.durationMins,
      })),
    })),
    remainingBookedCount,
  };
}
