import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { AvailabilityInputError, validateDate } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { revalidateAvailabilityCache } from "@/lib/shop-cache";

export const runtime = "nodejs";

export async function PUT(request: Request) {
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

    const staffId = typeof raw.staffId === "string" ? raw.staffId.trim() : "";
    const date = typeof raw.date === "string" ? raw.date.trim() : "";
    const isWorking = raw.isWorking;
    if (!staffId || typeof isWorking !== "boolean") {
      return Response.json(
        { error: "Provide staffId, date, and isWorking" },
        { status: 400, headers },
      );
    }
    validateDate(date);

    const staff = await prisma.staff.findFirst({
      where: { id: staffId, shopId },
      select: { id: true, shop: { select: { slug: true } } },
    });
    if (!staff) {
      return Response.json(
        { error: "Stylist not found" },
        { status: 404, headers },
      );
    }

    await prisma.dailyStaffSchedule.upsert({
      where: {
        staffId_date: {
          staffId,
          date: new Date(date),
        },
      },
      update: { isWorking },
      create: {
        staffId,
        date: new Date(date),
        isWorking,
      },
    });

    revalidateAvailabilityCache(staff.shop.slug);
    return Response.json({ staffId, date, isWorking }, { status: 200, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError || error instanceof SyntaxError) {
      return Response.json(
        { error: error.message },
        { status: 400, headers },
      );
    }
    console.error("Admin staff schedule update failed", error);
    return Response.json(
      { error: "Could not update attendance" },
      { status: 503, headers },
    );
  }
}
