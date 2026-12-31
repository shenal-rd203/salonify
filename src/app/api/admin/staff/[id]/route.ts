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
      const existing = await tx.staff.findFirst({
        where: { id, shopId },
        select: { id: true, shop: { select: { slug: true } } },
      });
      if (!existing) return null;

      const data: {
        name?: string;
        title?: string | null;
        avatarUrl?: string | null;
        displayOrder?: number;
        isActive?: boolean;
      } = {};
      if (raw.name !== undefined) {
        const name = typeof raw.name === "string" ? raw.name.trim() : "";
        if (!name || name.length > 100) {
          throw new AvailabilityInputError("Stylist name must be 1–100 characters");
        }
        data.name = name;
      }
      if (raw.title !== undefined) {
        data.title = validateOptionalText(raw.title, "Stylist title", 60);
      }
      if (raw.avatarUrl !== undefined) {
        data.avatarUrl = validateSafeUrl(raw.avatarUrl, "Avatar URL");
      }
      if (raw.displayOrder !== undefined) {
        const num = Number(raw.displayOrder);
        if (!Number.isSafeInteger(num) || num < 0 || num > 999) {
          throw new AvailabilityInputError("Display order must be 0–999");
        }
        data.displayOrder = num;
      }
      if (raw.isActive !== undefined) {
        if (typeof raw.isActive !== "boolean") {
          throw new AvailabilityInputError("isActive must be boolean");
        }
        data.isActive = raw.isActive;
      }

      if (raw.serviceIds !== undefined) {
        if (!Array.isArray(raw.serviceIds)) {
          throw new AvailabilityInputError("serviceIds must be an array");
        }
        const serviceIds = Array.from(
          new Set(
            raw.serviceIds.filter(
              (s): s is string => typeof s === "string" && s.trim().length > 0,
            ),
          ),
        );
        if (serviceIds.length > 0) {
          const count = await tx.service.count({
            where: { id: { in: serviceIds }, shopId },
          });
          if (count !== serviceIds.length) {
            throw new AvailabilityInputError("One or more services are invalid");
          }
        }
        await tx.staffService.deleteMany({ where: { staffId: id } });
        if (serviceIds.length > 0) {
          await tx.staffService.createMany({
            data: serviceIds.map((serviceId) => ({ staffId: id, serviceId })),
          });
        }
      }

      const staff = await tx.staff.update({
        where: { id },
        data,
        include: { services: { select: { serviceId: true } } },
      });
      return {
        slug: existing.shop.slug,
        data: {
          id: staff.id,
          name: staff.name,
          title: staff.title,
          avatarUrl: staff.avatarUrl,
          displayOrder: staff.displayOrder,
          isActive: staff.isActive,
          serviceIds: staff.services.map((s) => s.serviceId),
        },
      };
    });

    if (!updated) {
      return Response.json({ error: "Stylist not found" }, { status: 404, headers });
    }
    revalidateShopCache(updated.slug);
    return Response.json(updated.data, { status: 200, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400, headers });
    }
    console.error("Failed to update staff", error);
    return Response.json(
      { error: "Could not update stylist" },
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
      const existing = await tx.staff.findFirst({
        where: { id, shopId },
        select: { id: true, shop: { select: { slug: true } } },
      });
      if (!existing) return { kind: "not_found" as const };

      const usedCount = await tx.appointment.count({
        where: { staffId: id },
      });
      if (usedCount > 0) return { kind: "in_use" as const };

      await tx.staff.delete({ where: { id } });
      return { kind: "deleted" as const, slug: existing.shop.slug };
    });

    if (result.kind === "not_found") {
      return Response.json({ error: "Stylist not found" }, { status: 404, headers });
    }
    if (result.kind === "in_use") {
      return Response.json(
        {
          error:
            "This stylist has existing appointments and cannot be permanently deleted. Deactivate them instead to hide them from booking.",
        },
        { status: 409, headers },
      );
    }
    revalidateShopCache(result.slug);
    return Response.json({ deleted: true, id }, { status: 200, headers });
  } catch (error) {
    console.error("Failed to delete staff", error);
    return Response.json(
      { error: "Could not delete stylist" },
      { status: 503, headers },
    );
  }
}
