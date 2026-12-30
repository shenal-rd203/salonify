import {
  DEFAULT_SL_OPERATING_HOURS,
  type OperatingHoursMap,
} from "./admin-settings";
import { prisma } from "./prisma";

export type AdminSettingsPayload = {
  shop: {
    id: string;
    slug: string;
    name: string;
    tagline: string | null;
    about: string | null;
    phoneNumber: string;
    address: string | null;
    mapsUrl: string | null;
    logoUrl: string | null;
    galleryUrls: string[];
    timeZone: string;
  };
  settings: {
    minNoticeHours: number;
    maxAdvanceDays: number;
    bufferMins: number;
    cancelCutoffMins: number;
    isBookingOpen: boolean;
    operatingHours: OperatingHoursMap;
  };
  staff: {
    id: string;
    name: string;
    title: string | null;
    avatarUrl: string | null;
    displayOrder: number;
    isActive: boolean;
    serviceIds: string[];
  }[];
  services: {
    id: string;
    name: string;
    description: string | null;
    imageUrl: string | null;
    category: "GENTS" | "LADIES_UNISEX";
    durationMins: number;
    price: number;
    isActive: boolean;
    staffIds: string[];
  }[];
};

export async function loadAdminSettings(
  shopId: string,
): Promise<AdminSettingsPayload | null> {
  const shop = await prisma.shop.findUnique({
    where: { id: shopId },
    include: {
      settings: true,
      staff: {
        orderBy: [{ displayOrder: "asc" }, { name: "asc" }],
        include: { services: { select: { serviceId: true } } },
      },
      services: {
        orderBy: [{ isActive: "desc" }, { category: "asc" }, { name: "asc" }],
        include: { staffMembers: { select: { staffId: true } } },
      },
    },
  });
  if (!shop) return null;

  return {
    shop: {
      id: shop.id,
      slug: shop.slug,
      name: shop.name,
      tagline: shop.tagline,
      about: shop.about,
      phoneNumber: shop.phoneNumber,
      address: shop.address,
      mapsUrl: shop.mapsUrl,
      logoUrl: shop.logoUrl,
      galleryUrls: shop.galleryUrls ?? [],
      timeZone: shop.timeZone,
    },
    settings: {
      minNoticeHours: shop.settings?.minNoticeHours ?? 1,
      maxAdvanceDays: shop.settings?.maxAdvanceDays ?? 14,
      bufferMins: shop.settings?.bufferMins ?? 10,
      cancelCutoffMins: shop.settings?.cancelCutoffMins ?? 60,
      isBookingOpen: shop.settings?.isBookingOpen ?? true,
      operatingHours:
        (shop.settings?.operatingHours as OperatingHoursMap | undefined) ??
        DEFAULT_SL_OPERATING_HOURS,
    },
    staff: shop.staff.map((s) => ({
      id: s.id,
      name: s.name,
      title: s.title,
      avatarUrl: s.avatarUrl,
      displayOrder: s.displayOrder,
      isActive: s.isActive,
      serviceIds: s.services.map((svc) => svc.serviceId),
    })),
    services: shop.services.map((svc) => ({
      id: svc.id,
      name: svc.name,
      description: svc.description,
      imageUrl: svc.imageUrl,
      category: svc.category,
      durationMins: svc.durationMins,
      price: Number(svc.price),
      isActive: svc.isActive,
      staffIds: svc.staffMembers.map((m) => m.staffId),
    })),
  };
}
