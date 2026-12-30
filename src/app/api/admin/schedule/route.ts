import { getCurrentAdmin, resolveAdminShop } from "@/lib/admin-auth";
import { loadAdminSchedule } from "@/lib/admin-schedule-data";
import { AvailabilityInputError } from "@/lib/availability";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const headers = { "Cache-Control": "no-store" };
  try {
    const admin = await getCurrentAdmin();
    if (!admin) {
      return Response.json({ error: "Unauthorized" }, { status: 401, headers });
    }
    const query = new URL(request.url).searchParams;
    const shopId = await resolveAdminShop(admin, query.get("shopId"));
    if (!shopId) {
      return Response.json(
        { error: "No salon assigned to this account" },
        { status: 403, headers },
      );
    }
    const dateParam = query.get("date");
    const schedule = await loadAdminSchedule(shopId, dateParam);
    if (!schedule) {
      return Response.json(
        { error: "Salon not found" },
        { status: 404, headers },
      );
    }
    return Response.json(schedule, { status: 200, headers });
  } catch (error) {
    if (error instanceof AvailabilityInputError) {
      return Response.json(
        { error: error.message },
        { status: 400, headers },
      );
    }
    console.error("Admin schedule load failed", error);
    return Response.json(
      { error: "Failed to load schedule" },
      { status: 503, headers },
    );
  }
}
