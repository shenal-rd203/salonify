import { Prisma } from "@prisma/client";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { parseShopSettingsUpdate } from "@/lib/admin-settings";
import { loadAdminSettings } from "@/lib/admin-settings-data";
import { AvailabilityInputError } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { revalidateShopCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

function canManageSettings(role: string) {
  return role === "OWNER" || role === "SUPER_ADMIN";
}

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    if (!canManageSettings(admin.role)) {
      return Response.json({ error: "Forbidden" }, { status: 403, headers });
    }
    const query = new URL(request.url).searchParams;
    const shopId = await resolveAdminShop(admin, query.get("shopId"));
    if (!shopId) {
      return Response.json({ error: "No salon assigned" }, { status: 403, headers });
    }
    const payload = await loadAdminSettings(shopId);
    if (!payload) {
      return Response.json({ error: "Salon not found" }, { status: 404, headers });
    }
    return Response.json(payload, { status: 200, headers });
  } catch (error) {
    console.error("Failed to load settings", error);
    return Response.json(
      { error: "Could not load settings" },
      { status: 503, headers },
    );
  }
}

export async function PUT(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    if (!canManageSettings(admin.role)) {
      return Response.json({ error: "Forbidden" }, { status: 403, headers });
    }
    const raw = (await request.json()) as Record<string, unknown>;
    const shopId = await resolveAdminShop(
      admin,
      typeof raw.shopId === "string" ? raw.shopId : null,
    );
    if (!shopId) {
      return Response.json({ error: "No salon assigned" }, { status: 403, headers });
    }
    const input = parseShopSettingsUpdate(raw);

    await prisma.$transaction(async (tx) => {
      await tx.shop.update({
        where: { id: shopId },
        data: {
          name: input.name,
          ...(input.tagline !== undefined ? { tagline: input.tagline } : {}),
          ...(input.about !== undefined ? { about: input.about } : {}),
          phoneNumber: input.phoneNumber,
          address: input.address,
          mapsUrl: input.mapsUrl,
          logoUrl: input.logoUrl,
          ...(input.galleryUrls !== undefined
            ? { galleryUrls: input.galleryUrls }
            : {}),
          timeZone: input.timeZone,
        },
      });
      await tx.shopSettings.upsert({
        where: { shopId },
        update: {
          minNoticeHours: input.minNoticeHours,
          maxAdvanceDays: input.maxAdvanceDays,
          bufferMins: input.bufferMins,
          cancelCutoffMins: input.cancelCutoffMins,
          operatingHours: input.operatingHours as Prisma.InputJsonValue,
        },
        create: {
          shopId,
          minNoticeHours: input.minNoticeHours,
          maxAdvanceDays: input.maxAdvanceDays,
          bufferMins: input.bufferMins,
          cancelCutoffMins: input.cancelCutoffMins,
          isBookingOpen: true,
          operatingHours: input.operatingHours as Prisma.InputJsonValue,
        },
      });
    });

    const updated = await loadAdminSettings(shopId);
    if (updated) revalidateShopCache(updated.shop.slug);
    return Response.json(updated, { status: 200, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400, headers });
    }
    console.error("Failed to save settings", error);
    return Response.json(
      { error: "Could not save settings" },
      { status: 503, headers },
    );
  }
}
