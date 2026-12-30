import { prisma } from "./prisma";
import {
  getShopOperatingStatus,
  getWeeklyHoursSchedule,
  type DaySchedule,
  type ShopOperatingStatus,
} from "./shop-status";
import { localDate, shopTimeZone } from "./shop-time";

export type StorefrontService = {
  id: string;
  name: string;
  description: string | null;
  imageUrl: string | null;
  price: number;
  durationMins: number;
  category: "GENTS" | "LADIES_UNISEX";
};

export type StorefrontStaff = {
  id: string;
  name: string;
  title: string | null;
  avatarUrl: string | null;
  serviceIds: string[];
};

export type StorefrontShop = {
  slug: string;
  name: string;
  tagline: string | null;
  about: string | null;
  address: string | null;
  mapsUrl: string | null;
  logoUrl: string | null;
  galleryUrls: string[];
  phone: string;
  timeZone: string;
  today: string;
  maxAdvanceDays: number;
  cancelCutoffMins: number;
  isOpen: boolean;
  operatingStatus: ShopOperatingStatus;
  weeklyHours: DaySchedule[];
  services: StorefrontService[];
  staff: StorefrontStaff[];
};

export async function loadShopStorefront(
  slug: string,
): Promise<StorefrontShop | null> {
  const shop = await prisma.shop.findUnique({
    where: { slug },
    select: {
      name: true,
      tagline: true,
      about: true,
      address: true,
      mapsUrl: true,
      logoUrl: true,
      galleryUrls: true,
      phoneNumber: true,
      timeZone: true,
      settings: true,
      services: {
        where: { isActive: true },
        orderBy: { name: "asc" },
        select: {
          id: true,
          name: true,
          description: true,
          imageUrl: true,
          price: true,
          durationMins: true,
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
          services: { select: { serviceId: true } },
        },
      },
    },
  });

  if (!shop) return null;

  const timeZone = shopTimeZone(slug, shop.timeZone);
  const isOpen = shop.settings?.isBookingOpen ?? false;
  const now = new Date();
  const operatingStatus = getShopOperatingStatus(
    shop.settings?.operatingHours,
    timeZone,
    isOpen,
    now,
  );
  const weeklyHours = getWeeklyHoursSchedule(
    shop.settings?.operatingHours,
    timeZone,
    now,
  );

  return {
    slug,
    name: shop.name,
    tagline: shop.tagline,
    about: shop.about,
    address: shop.address,
    mapsUrl: shop.mapsUrl,
    logoUrl: shop.logoUrl,
    galleryUrls: shop.galleryUrls ?? [],
    phone: shop.phoneNumber,
    timeZone,
    today: localDate(now, timeZone),
    maxAdvanceDays: shop.settings?.maxAdvanceDays ?? 14,
    cancelCutoffMins: shop.settings?.cancelCutoffMins ?? 60,
    isOpen,
    operatingStatus,
    weeklyHours,
    services: shop.services.map((s) => ({
      ...s,
      price: Number(s.price),
    })),
    staff: shop.staff.map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      avatarUrl: s.avatarUrl,
      serviceIds: s.services.map((svc) => svc.serviceId),
    })),
  };
}
