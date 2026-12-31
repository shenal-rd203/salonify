import { cache } from "react";
import { getCachedShopCatalog } from "./shop-cache";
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
  operatingHours: unknown;
  operatingStatus: ShopOperatingStatus;
  weeklyHours: DaySchedule[];
  services: StorefrontService[];
  staff: StorefrontStaff[];
};

export const loadShopStorefront = cache(
  async (slug: string): Promise<StorefrontShop | null> => {
    const shop = await getCachedShopCatalog(slug);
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
      operatingHours: shop.settings?.operatingHours ?? null,
      operatingStatus,
      weeklyHours,
      services: shop.services.map((s) => ({
        id: s.id,
        name: s.name,
        description: s.description,
        imageUrl: s.imageUrl,
        price: s.price,
        durationMins: s.durationMins,
        category: s.category,
      })),
      staff: shop.staff.map((s) => ({
        id: s.id,
        name: s.name,
        title: s.title,
        avatarUrl: s.avatarUrl,
        serviceIds: s.serviceIds,
      })),
    };
  },
);
