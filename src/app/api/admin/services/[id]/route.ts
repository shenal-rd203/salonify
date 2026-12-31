import type { ServiceCategory } from "@prisma/client";
import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { validateOptionalText, validateSafeUrl } from "@/lib/admin-settings";
import { AvailabilityInputError } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { revalidateShopCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    if (admin.role !== "OWNER" && admin.role !== "SUPER_ADMIN") {
      return Response.json({ error: "Forbidden" }, { status: 403, headers });
    }
    const { id } = await params;
    const raw = (await request.json()) as Record<string, unknown>;
    const shopId = await resolveAdminShop(
      admin,
      typeof raw.shopId === "string" ? raw.shopId : null,
    );
    if (!shopId) {
      return Response.json({ error: "No salon assigned" }, { status: 403, headers });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const existing = await tx.service.findFirst({
        where: { id, shopId },
        select: { id: true, shop: { select: { slug: true } } },
      });
      if (!existing) return null;

      const data: {
        name?: string;
        description?: string | null;
        imageUrl?: string | null;
        category?: ServiceCategory;
        durationMins?: number;
        price?: number;
        isActive?: boolean;
      } = {};
      if (raw.name !== undefined) {
        const name = typeof raw.name === "string" ? raw.name.trim() : "";
        if (!name || name.length > 100) {
          throw new AvailabilityInputError("Service name must be 1–100 characters");
        }
        data.name = name;
      }
      if (raw.description !== undefined) {
        data.description = validateOptionalText(
          raw.description,
          "Service description",
          300,
        );
      }
      if (raw.imageUrl !== undefined) {
        data.imageUrl = validateSafeUrl(raw.imageUrl, "Service image URL");
      }
      if (raw.category !== undefined) {
        if (raw.category !== "GENTS" && raw.category !== "LADIES_UNISEX") {
          throw new AvailabilityInputError('Category must be "GENTS" or "LADIES_UNISEX"');
        }
        data.category = raw.category;
      }
      if (raw.durationMins !== undefined) {
        const mins = Number(raw.durationMins);
        if (!Number.isSafeInteger(mins) || mins < 5 || mins > 480) {
          throw new AvailabilityInputError("Duration must be 5–480 minutes");
        }
        data.durationMins = mins;
      }
      if (raw.price !== undefined) {
        const price = Number(raw.price);
        if (!Number.isFinite(price) || price < 0 || price > 10_000_000) {
          throw new AvailabilityInputError("Price must be between 0 and 10,000,000 LKR");
        }
        data.price = Math.round(price * 100) / 100;
      }
      if (raw.isActive !== undefined) {
        if (typeof raw.isActive !== "boolean") {
          throw new AvailabilityInputError("isActive must be boolean");
        }
        data.isActive = raw.isActive;
      }

      if (raw.staffIds !== undefined) {
        if (!Array.isArray(raw.staffIds)) {
          throw new AvailabilityInputError("staffIds must be an array");
        }
        const staffIds = Array.from(
          new Set(
            raw.staffIds.filter(
              (s): s is string => typeof s === "string" && s.trim().length > 0,
            ),
          ),
        );
        if (staffIds.length > 0) {
          const count = await tx.staff.count({
            where: { id: { in: staffIds }, shopId },
          });
          if (count !== staffIds.length) {
            throw new AvailabilityInputError("One or more stylists are invalid");
          }
        }
        await tx.staffService.deleteMany({ where: { serviceId: id } });
        if (staffIds.length > 0) {
          await tx.staffService.createMany({
            data: staffIds.map((staffId) => ({ staffId, serviceId: id })),
          });
        }
      }

      const service = await tx.service.update({
        where: { id },
        data,
        include: { staffMembers: { select: { staffId: true } } },
      });
      return {
        slug: existing.shop.slug,
        data: {
          id: service.id,
          name: service.name,
          description: service.description,
          imageUrl: service.imageUrl,
          category: service.category,
          durationMins: service.durationMins,
          price: Number(service.price),
          isActive: service.isActive,
          staffIds: service.staffMembers.map((m) => m.staffId),
        },
      };
    });

    if (!updated) {
      return Response.json({ error: "Service not found" }, { status: 404, headers });
    }
    revalidateShopCache(updated.slug);
    return Response.json(updated.data, { status: 200, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400, headers });
    }
    console.error("Failed to update service", error);
    return Response.json(
      { error: "Could not update service" },
      { status: 503, headers },
    );
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    if (admin.role !== "OWNER" && admin.role !== "SUPER_ADMIN") {
      return Response.json({ error: "Forbidden" }, { status: 403, headers });
    }
    const { id } = await params;
    const queryShopId = new URL(request.url).searchParams.get("shopId");
    const shopId = await resolveAdminShop(admin, queryShopId);
    if (!shopId) {
      return Response.json({ error: "No salon assigned" }, { status: 403, headers });
    }

    const result = await prisma.$transaction(async (tx) => {
      const existing = await tx.service.findFirst({
        where: { id, shopId },
        select: { id: true, shop: { select: { slug: true } } },
      });
      if (!existing) return { kind: "not_found" as const };

      const usedCount = await tx.appointmentService.count({
        where: { serviceId: id },
      });
      if (usedCount > 0) return { kind: "in_use" as const };

      await tx.service.delete({ where: { id } });
      return { kind: "deleted" as const, slug: existing.shop.slug };
    });

    if (result.kind === "not_found") {
      return Response.json({ error: "Service not found" }, { status: 404, headers });
    }
    if (result.kind === "in_use") {
      return Response.json(
        {
          error:
            "This service has existing bookings and cannot be permanently deleted. Archive it instead to hide it from your storefront.",
        },
        { status: 409, headers },
      );
    }
    revalidateShopCache(result.slug);
    return Response.json({ deleted: true, id }, { status: 200, headers });
  } catch (error) {
    console.error("Failed to delete service", error);
    return Response.json(
      { error: "Could not delete service" },
      { status: 503, headers },
    );
  }
}
