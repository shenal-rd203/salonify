import { AvailabilityInputError, validateDate } from "@/lib/availability";
import {
  checkRateLimit,
  getClientIp,
  rateLimitExceededResponse,
} from "@/lib/rate-limit";
import {
  BookingError,
  loadCachedShopAvailabilityRange,
  parseAvailabilityDays,
} from "@/lib/shop-availability";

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
    const ip = getClientIp(request);
    const limit = await checkRateLimit(`availability:ip:${ip}`, 120, 60);
    if (!limit.allowed) return rateLimitExceededResponse(limit.retryAfterSec);

    const { slug } = await context.params;
    const query = new URL(request.url).searchParams;
    const date = query.get("date") ?? "";
    validateDate(date);
    const requestedDays = parseAvailabilityDays(query.get("days"));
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
    const result = await loadCachedShopAvailabilityRange({
      slug,
      startDate: date,
      days: requestedDays ?? 1,
      serviceIds,
      staffId,
    });
    if (requestedDays !== null) {
      return json({
        date: result.date,
        timeZone: result.timeZone,
        durationMins: result.durationMins,
        slotIntervalMins: result.slotIntervalMins,
        days: result.days,
      });
    }
    return json({
      date: result.date,
      timeZone: result.timeZone,
      durationMins: result.durationMins,
      slotIntervalMins: result.slotIntervalMins,
      slots: result.slots,
    });
  } catch (error) {
    if (error instanceof AvailabilityInputError)
      return json({ error: error.message }, 400);
    if (error instanceof BookingError)
      return json({ error: error.message }, error.status);
    console.error("Availability lookup failed", error);
    return json({ error: "Availability is temporarily unavailable" }, 503);
  }
}
