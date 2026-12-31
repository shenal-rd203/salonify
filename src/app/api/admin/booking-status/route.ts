import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { prisma } from "@/lib/prisma";
import { revalidateShopCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

export async function PATCH(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    const raw = (await request.json()) as Record<string, unknown>;
    const shopId = await resolveAdminShop(
      admin,
      typeof raw.shopId === "string" ? raw.shopId : null,
    );
    if (!shopId) {
      return Response.json(
        { error: "No salon assigned to this account" },
        { status: 403, headers },
      );
    }
    if (typeof raw.isBookingOpen !== "boolean") {
      return Response.json(
        { error: "Provide isBookingOpen boolean" },
        { status: 400, headers },
      );
    }

    const existing = await prisma.shopSettings.findUnique({
      where: { shopId },
      select: { id: true },
    });
    if (!existing) {
      return Response.json(
        { error: "Shop settings not found" },
        { status: 404, headers },
      );
    }

    const updated = await prisma.shopSettings.update({
      where: { shopId },
      data: { isBookingOpen: raw.isBookingOpen },
      select: { isBookingOpen: true, shop: { select: { slug: true } } },
    });

    revalidateShopCache(updated.shop.slug);
    return Response.json(
      { isBookingOpen: updated.isBookingOpen },
      { status: 200, headers },
    );
  } catch (error) {
    if (error instanceof SyntaxError) {
      return Response.json(
        { error: "Invalid request payload" },
        { status: 400, headers },
      );
    }
    console.error("Admin booking status toggle failed", error);
    return Response.json(
      { error: "Could not update online booking status" },
      { status: 503, headers },
    );
  }
}
