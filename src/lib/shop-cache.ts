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

export function shopCacheTag(slug: string): string {
  return `shop:${slug}`;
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
      revalidate: 300,
    },
  )();
}

export function revalidateShopCache(slug: string): void {
  revalidateTag(shopCacheTag(slug), { expire: 0 });
  revalidatePath(`/${slug}`);
  revalidatePath(`/${slug}/book`);
}
