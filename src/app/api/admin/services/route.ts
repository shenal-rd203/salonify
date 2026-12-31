import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { parseServicePayload } from "@/lib/admin-settings";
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
    const input = parseServicePayload(raw);

    const created = await prisma.$transaction(async (tx) => {
      if (input.staffIds && input.staffIds.length > 0) {
        const count = await tx.staff.count({
          where: { id: { in: input.staffIds }, shopId },
        });
        if (count !== input.staffIds.length) {
          throw new AvailabilityInputError("One or more stylists are invalid");
        }
      }
      const service = await tx.service.create({
        data: {
          shopId,
          name: input.name,
          description: input.description ?? null,
          imageUrl: input.imageUrl,
          category: input.category,
          durationMins: input.durationMins,
          price: input.price,
          isActive: input.isActive,
          staffMembers: input.staffIds?.length
            ? {
                create: input.staffIds.map((staffId) => ({ staffId })),
              }
            : undefined,
        },
        include: {
          staffMembers: { select: { staffId: true } },
          shop: { select: { slug: true } },
        },
      });
      return {
        slug: service.shop.slug,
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

    revalidateShopCache(created.slug);
    return Response.json(created.data, { status: 201, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json({ error: error.message }, { status: 400, headers });
    }
    console.error("Failed to create service", error);
    return Response.json(
      { error: "Could not add service" },
      { status: 503, headers },
    );
  }
}
