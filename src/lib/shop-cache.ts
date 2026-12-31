import { revalidatePath, revalidateTag, unstable_cache } from "next/cache";
import { prisma } from "./prisma";

export type CachedShopCatalog = {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  about: string | null;
  address: string | null;
  mapsUrl: string | null;
  logoUrl: string | null;
  galleryUrls: string[];
  phoneNumber: string;
  timeZone: string;
  settings: {
    minNoticeHours: number;
    maxAdvanceDays: number;
    bufferMins: number;
    cancelCutoffMins: number;
    isBookingOpen: boolean;
    operatingHours: unknown;
  } | null;
  services: {
    id: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    durationMins: number;
    price: number;
    category: "GENTS" | "LADIES_UNISEX";
  }[];
  staff: {
    id: string;
    name: string;
    title: string | null;
    avatarUrl: string | null;
    isActive: boolean;
    serviceIds: string[];
  }[];
};

export type CachedBusyWindow = {
  dailySchedules: { staffId: string; date: string; isWorking: boolean }[];
  appointments: {
    id: string;
    staffId: string;
    startTime: string;
    endTime: string;
    status: string;
  }[];
};

export function shopCacheTag(slug: string): string {
  return `shop:${slug}`;
}

export function availabilityCacheTag(slug: string): string {
  return `availability:${slug}`;
}

export function revalidateAvailabilityCache(slug: string): void {
  revalidateTag(availabilityCacheTag(slug), { expire: 0 });
}

async function fetchShopCatalogFromDb(
  slug: string,
): Promise<CachedShopCatalog | null> {
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: {
      id: true,
      slug: true,
      name: true,
      tagline: true,
      about: true,
      address: true,
      mapsUrl: true,
      logoUrl: true,
      galleryUrls: true,
      phoneNumber: true,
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
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          imageUrl: true,
          durationMins: true,
          price: true,
          category: true,
        },
      },
      staff: {
        where: { isActive: true },
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          title: true,
          avatarUrl: true,
          isActive: true,
          services: { select: { serviceId: true } },
        },
      },
    },
  });

  if (!shop) return null;

  return {
    id: shop.id,
    slug: shop.slug,
    name: shop.name,
    tagline: shop.tagline,
    about: shop.about,
    address: shop.address,
    mapsUrl: shop.mapsUrl,
    logoUrl: shop.logoUrl,
    galleryUrls: shop.galleryUrls ?? [],
    phoneNumber: shop.phoneNumber,
    timeZone: shop.timeZone,
    settings: shop.settings
      ? {
          minNoticeHours: shop.settings.minNoticeHours,
          maxAdvanceDays: shop.settings.maxAdvanceDays,
          bufferMins: shop.settings.bufferMins,
          cancelCutoffMins: shop.settings.cancelCutoffMins,
          isBookingOpen: shop.settings.isBookingOpen,
          operatingHours: shop.settings.operatingHours,
        }
      : null,
    services: shop.services.map((s) => ({
      id: s.id,
      name: s.name,
      description: s.description,
      imageUrl: s.imageUrl,
      durationMins: s.durationMins,
      price: Number(s.price),
      category: s.category,
    })),
    staff: shop.staff.map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      avatarUrl: s.avatarUrl,
      isActive: s.isActive,
      serviceIds: s.services.map((svc) => svc.serviceId),
    })),
  };
}

export async function getCachedShopCatalog(
  slug: string,
): Promise<CachedShopCatalog | null> {
  return unstable_cache(
    () => fetchShopCatalogFromDb(slug),
    ["shop-catalog", slug],
    {
      tags: [shopCacheTag(slug)],
      revalidate: 86400,
    },
  )();
}

export async function getCachedShopBusyWindow({
  slug,
  shopId,
  startDate,
  endDate,
  startLowerBoundIso,
  endUpperBoundIso,
  endAfterIso,
}: {
  slug: string;
  shopId: string;
  startDate: string;
  endDate: string;
  startLowerBoundIso: string;
  endUpperBoundIso: string;
  endAfterIso: string;
}): Promise<CachedBusyWindow> {
  return unstable_cache(
    async (): Promise<CachedBusyWindow> => {
      const [dailySchedules, appointments] = await Promise.all([
        prisma.dailyStaffSchedule.findMany({
          where: {
            staff: { shopId, isActive: true },
            date:
              startDate === endDate
                ? new Date(startDate)
                : { gte: new Date(startDate), lte: new Date(endDate) },
          },
          select: { staffId: true, date: true, isWorking: true },
        }),
        prisma.appointment.findMany({
          where: {
            shopId,
            status: { not: "CANCELLED" },
            startTime: {
              gte: new Date(startLowerBoundIso),
              lt: new Date(endUpperBoundIso),
            },
            endTime: {
              gt: new Date(endAfterIso),
            },
          },
          select: {
            id: true,
            staffId: true,
            startTime: true,
            endTime: true,
            status: true,
          },
        }),
      ]);

      return {
        dailySchedules: dailySchedules.map((row) => ({
          staffId: row.staffId,
          date: row.date.toISOString().slice(0, 10),
          isWorking: row.isWorking,
        })),
        appointments: appointments.map((row) => ({
          id: row.id,
          staffId: row.staffId,
          startTime: row.startTime.toISOString(),
          endTime: row.endTime.toISOString(),
          status: row.status,
        })),
      };
    },
    ["shop-busy-window", slug, startDate, endDate],
    {
      tags: [availabilityCacheTag(slug)],
      revalidate: 60,
    },
  )();
}

export function revalidateShopCache(slug: string): void {
  revalidateTag(shopCacheTag(slug), { expire: 0 });
  revalidateTag(availabilityCacheTag(slug), { expire: 0 });
  revalidatePath(`/${slug}`);
  revalidatePath(`/${slug}/book`);
}
