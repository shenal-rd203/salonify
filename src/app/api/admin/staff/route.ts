import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { parseStaffPayload } from "@/lib/admin-settings";
import { AvailabilityInputError } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { revalidateShopCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

export async function POST(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    if (admin.role !== "OWNER" && admin.role !== "SUPER_ADMIN") {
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
    const input = parseStaffPayload(raw);

    const created = await prisma.$transaction(async (tx) => {
      if (input.serviceIds && input.serviceIds.length > 0) {
        const count = await tx.service.count({
          where: { id: { in: input.serviceIds }, shopId },
        });
        if (count !== input.serviceIds.length) {
          throw new AvailabilityInputError("One or more services are invalid");
        }
      }
      const staff = await tx.staff.create({
        data: {
          shopId,
          name: input.name,
          title: input.title ?? null,
          avatarUrl: input.avatarUrl,
          displayOrder: input.displayOrder,
          isActive: input.isActive,
          services: input.serviceIds?.length
            ? {
                create: input.serviceIds.map((serviceId) => ({ serviceId })),
              }
            : undefined,
        },
        include: {
          services: { select: { serviceId: true } },
          shop: { select: { slug: true } },
        },
      });
      return {
        slug: staff.shop.slug,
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

    revalidateShopCache(created.slug);
    return Response.json(created.data, { status: 201, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400, headers });
    }
    console.error("Failed to create staff", error);
    return Response.json(
      { error: "Could not add stylist" },
      { status: 503, headers },
    );
  }
}
