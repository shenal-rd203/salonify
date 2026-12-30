import { AvailabilityInputError, validateDate } from "@/lib/availability";
import { prisma } from "@/lib/prisma";
import { BookingError, shopAvailability } from "@/lib/shop-availability";

export const runtime = "nodejs";

function json(body: unknown, status = 200) {
  return Response.json(body, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  try {
    const { slug } = await context.params;
    const query = new URL(request.url).searchParams;
    const date = query.get("date") ?? "";
    validateDate(date);
    const serviceIds = query.getAll("serviceId");
    const staffId = query.get("staffId") ?? undefined;
    if (
      !serviceIds.length ||
      serviceIds.length > 20 ||
      serviceIds.some((id) => !id || id.length > 100) ||
      new Set(serviceIds).size !== serviceIds.length ||
      (staffId !== undefined && (!staffId || staffId.length > 100))
    ) {
      throw new AvailabilityInputError(
        "Provide 1–20 distinct serviceId parameters and an optional staffId",
      );
    }
    const { availability } = await shopAvailability(
      prisma,
      slug,
      date,
      serviceIds,
      staffId,
    );
    return json(availability);
  } catch (error) {
    if (error instanceof AvailabilityInputError)
      return json({ error: error.message }, 400);
    if (error instanceof BookingError)
      return json({ error: error.message }, error.status);
    console.error("Availability lookup failed", error);
    return json({ error: "Availability is temporarily unavailable" }, 503);
  }
}
